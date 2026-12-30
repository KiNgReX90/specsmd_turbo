const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { codexStub } = require("./review-fixture.cjs");
const { tempDir } = require("./test-temp.cjs");
const { writeFile } = require("./test-write.cjs");
const { buildsOn } = require("./state-holds-fixture.cjs");

const RUN = path.join(__dirname, "run.cjs");

// The wiring check: a work item that consumes a command, table or event is refused at the
// frontier unless an item of its intent provides it or the host registry names it.

function state(provider) {
  return `project:
  name: demo
intents:
  - id: alpha
    title: "Alpha"
    status: in_progress
    base_branch: main
    depends_on_intents: []
    work_items:
      - id: p-cmd
        title: "Provider"
        kind: behavior
        complexity: low
        status: ${provider}
        integrated_sha: abc1234
        review: clean
        depends_on: []
      - id: c-screen
        title: "Consumer"
        kind: behavior
        complexity: low
        status: pending
        depends_on: []
`;
}

function item(id, wiring, intent = "alpha") {
  return `---
id: ${id}
title: "${id}"
intent: ${intent}
kind: behavior
complexity: low
status: pending
depends_on: []
---

# Work Item: ${id}

## Description

The save button calls the backend.

## Execution Manifest

context:
  required:
    - path: src/save.ts
      reason: target
  patterns:
    - path: src/save.ts
      reason: pattern
  tests:
    - path: src/save.test.ts
      reason: test
ownership:
  editable:
    - src/${id}.ts
${wiring}
## Technical Notes

(none)
`;
}

const PROVIDES = "provides:\n  - kind: command\n    name: save_dossier\n";
const CONSUMES = "consumes:\n  - kind: command\n    name: save_dossier\n    seam: e2e/save.spec.ts\n";
const WIRING = `wiring:
  command:
    file: src-tauri/src/commands/mod.rs
    within: 'generate_handler!\\[([\\s\\S]*?)\\]'
    name: '(?:\\w+::)*(\\w+)'
`;
const MOD_RS = "fn run() {\n  tauri::generate_handler![\n    commands::dossier::save_dossier,\n    open_project,\n  ];\n}\n";

function fixture({ provider = "pending", provides = "", config, codex, modRs = MOD_RS } = {}) {
  const dir = tempDir("inferno-wiring-");
  const root = path.join(dir, "app");
  const write = (rel, body) => {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFile(path.join(root, rel), body, "utf8");
  };
  write("src/save.ts", "export const save = 1;\n");
  write("src/save.test.ts", "save;\n");
  write("src-tauri/src/commands/mod.rs", modRs);
  write(".specs-inferno/state.yaml", state(provider));
  write(".specs-inferno/intents/alpha/work-items/p-cmd.md", item("p-cmd", provides));
  write(".specs-inferno/intents/alpha/work-items/c-screen.md", item("c-screen", CONSUMES));
  if (config !== undefined) write(".specs-inferno/config.yaml", config);
  if (codex !== undefined) write(".specs-inferno/config.codex.yaml", codex);
  return { dir, root };
}

function frontier(tree, extra = [], intent = "alpha") {
  // CLAUDE_BUILD_WRAPPED is claude-build's nested-call marker: a fake command runs as is and never queues on the machine-wide build lock.
  const result = spawnSync(process.execPath, [RUN, "frontier", intent, "--tree", tree.root, ...extra], {
    cwd: tree.root,
    encoding: "utf8",
    env: { ...process.env, CLAUDE_BUILD_WRAPPED: "1", XDG_CACHE_HOME: path.join(tree.dir, "cache"), SPECSMD_CODEX: codexStub(path.join(tree.dir, "cache")) },
  });
  return { code: result.status, out: `${result.stdout || ""}${result.stderr || ""}` };
}

const REFUSED =
  /INVALID c-screen: consumes command save_dossier: no item in alpha or in an intent it depends on provides it and src-tauri\/src\/commands\/mod\.rs does not register it\. /;

test("a consumed command nobody provides and the host does not register refuses the frontier", () => {
  const modRs = "#[tauri::command]\npub fn save_dossier() {}\ntauri::generate_handler![open_project];\n";
  const result = frontier(fixture({ config: WIRING, modRs }));
  assert.equal(result.code, 2);
  assert.match(result.out, REFUSED);
  assert.match(result.out, /Add it to the provides of the item that builds it, name the intent of that item under depends_on_intents, or register it in that file/);
});

test("a consumed kind with no registry configured names the config block to add", () => {
  const result = frontier(fixture({}));
  assert.equal(result.code, 2);
  assert.match(result.out, /consumes command save_dossier: no item in alpha or in an intent it depends on provides it and no wiring\.command file is configured to register it\. /);
});

test("an open item of the intent that provides the command counts", () => {
  const result = frontier(fixture({ provides: PROVIDES }));
  assert.doesNotMatch(result.out, /INVALID/);
  assert.match(result.out, /ready c-screen/);
});

test("a completed item that provides the command counts", () => {
  const result = frontier(fixture({ provider: "completed", provides: PROVIDES }));
  assert.equal(result.code, 0, result.out);
  assert.match(result.out, /ready c-screen/);
});

test("a command the host registers counts", () => {
  const result = frontier(fixture({ config: WIRING }));
  assert.equal(result.code, 0, result.out);
  assert.match(result.out, /ready c-screen/);
});

test("a --config file inherits the registry from config.yaml", () => {
  const tree = fixture({ config: WIRING, codex: "host: codex\n" });
  const result = frontier(tree, ["--config", ".specs-inferno/config.codex.yaml"]);
  assert.equal(result.code, 0, result.out);
  assert.match(result.out, /ready c-screen/);
});

test("a wiring block whose pattern does not compile is refused with its fix", () => {
  const bad = "wiring:\n  command:\n    file: src-tauri/src/commands/mod.rs\n    within: 'generate_handler!\\[('\n    name: '(\\w+)'\n";
  const result = frontier(fixture({ config: bad }));
  assert.equal(result.code, 2);
  assert.match(result.out, /wiring\.command\.within in .*config\.yaml is not a valid regular expression/);
});

test("a wiring block for an unknown kind is refused with its fix", () => {
  const result = frontier(fixture({ config: "wiring:\n  query:\n    file: a.rs\n    within: 'x'\n    name: 'y'\n" }));
  assert.equal(result.code, 2);
  assert.match(result.out, /wiring\.query in .*config\.yaml: the kind must be command, table or event/);
});

test("a registry file that does not exist refuses with the path to fix", () => {
  const tree = fixture({ config: WIRING });
  fs.rmSync(path.join(tree.root, "src-tauri/src/commands/mod.rs"));
  const result = frontier(tree);
  assert.equal(result.code, 2);
  assert.match(result.out, /wiring\.command\.file src-tauri\/src\/commands\/mod\.rs does not exist/);
});

test("a provider of another kind does not wire the consumed command", () => {
  const result = frontier(fixture({ provides: "provides:\n  - kind: table\n    name: save_dossier\n" }));
  assert.equal(result.code, 2);
  assert.match(result.out, /INVALID c-screen: consumes command save_dossier: no item in alpha or in an intent it depends on provides it/);
});

test("a bad wiring block inherited from config.yaml is refused against config.yaml", () => {
  const bad = "wiring:\n  command:\n    file: src-tauri/src/commands/mod.rs\n    within: 'x('\n    name: '(\\w+)'\n";
  const tree = fixture({ config: bad, codex: "host: codex\n" });
  const result = frontier(tree, ["--config", ".specs-inferno/config.codex.yaml"]);
  assert.equal(result.code, 2);
  assert.match(result.out, /wiring\.command\.within in \S*\.specs-inferno\/config\.yaml is not a valid regular expression/);
});

// --- a provider in an intent the consumer's intent depends on ---------------------------------

const EVENT = "provides:\n  - kind: event\n    name: card:changed\n";
const LISTENS = "consumes:\n  - kind: event\n    name: card:changed\n    seam: e2e/balance.spec.ts\n";

/** One intent of the ledger with one item, `edges` as its keys that name other intents. */
const entry = (id, status, itemId, itemStatus, edges) => `  - id: ${id}
    title: "${id}"
    status: ${status}
    base_branch: main
${Object.entries(edges).map(([key, ids]) => `    ${key}: [${ids.join(", ")}]\n`).join("")}    work_items:
      - id: ${itemId}
        title: "${itemId}"
        kind: behavior
        complexity: low
        status: ${itemStatus}
        depends_on: []
`;

/** The provider's intent alpha, any `mid` one, and beta, whose window listens to alpha's event and names `builds` under builds_on. */
function pair({ alpha = "pending", beta = "pending", provider = alpha, provides = EVENT, edges = { depends_on_intents: ["alpha"] }, mid = "", alphaEdges = { depends_on_intents: [] }, builds = [] } = {}) {
  const tree = fixture({});
  const write = (rel, body) => {
    fs.mkdirSync(path.dirname(path.join(tree.root, rel)), { recursive: true });
    writeFile(path.join(tree.root, rel), body, "utf8");
  };
  fs.rmSync(path.join(tree.root, ".specs-inferno/intents"), { recursive: true });
  write(".specs-inferno/state.yaml", `project:\n  name: demo\nintents:\n${entry("alpha", alpha, "p-event", provider, alphaEdges)}${mid}` +
    entry("beta", beta, "c-window", "pending", edges));
  write(".specs-inferno/intents/alpha/work-items/p-event.md", item("p-event", provides));
  if (mid) write(".specs-inferno/intents/mid/work-items/m-one.md", item("m-one", "", "mid"));
  write(".specs-inferno/intents/beta/work-items/c-window.md", item("c-window", `${LISTENS}${buildsOn(builds.map((intent) => ({ intent, item: "p-event", path: "src/p-event.ts" })))}`, "beta"));
  return { ...tree, write };
}

const archive = (tree, args) => {
  const result = spawnSync(process.execPath, [path.join(__dirname, "state-transition.cjs"), "archive-intent", ...args],
    { cwd: tree.root, encoding: "utf8", env: { ...process.env, SPECSMD_INFERNO_JOURNAL: "off" } });
  assert.equal(result.status, 0, result.stdout + result.stderr);
};
const listOf = (tree, key) => new RegExp(`- id: beta\\n[\\s\\S]*?    ${key}: (.*)`).exec(fs.readFileSync(path.join(tree.root, ".specs-inferno/state.yaml"), "utf8"));

function assertWired(tree, when) {
  const result = frontier(tree, [], "beta");
  assert.equal(result.code, 0, `${when}: ${result.out}`);
  assert.match(result.out, /^ready c-window/m, when);
}

function assertRefused(tree, when) {
  const result = frontier(tree, [], "beta");
  assert.equal(result.code, 2, `${when}: ${result.out}`);
  assert.match(result.out, /INVALID c-window: consumes event card:changed: no item in beta or in an intent it depends on provides it and no wiring\.event file is configured to register it\. Add it to the provides of the item that builds it, name the intent of that item under depends_on_intents, or name the registering file under wiring\.event in the config/, when);
}

/** The consumer is wired and waits for the intent that provides what it consumes. */
function assertHeld(tree, on, when) {
  const result = frontier(tree, [], "beta");
  assert.equal(result.code, 0, `${when}: ${result.out}`);
  assert.match(result.out, new RegExp(`^waiting c-window on intent ${on}$`, "m"), when);
  assert.doesNotMatch(result.out, /^until then /m, "a plan nobody claimed has no run to end");
}

/** The consumer would be built before the intent that provides what it consumes has shipped. */
function assertEarly(tree, when) {
  const result = frontier(tree, [], "beta");
  assert.equal(result.code, 2, `${when}: ${result.out}`);
  assert.match(result.out, /INVALID c-window: consumes event card:changed, which intent alpha provides, and alpha has not shipped\. Name what c-window reads of it under its builds_on \(intent, item, path, symbol\), so it waits for alpha/, when);
}

test("an event an item of a prerequisite intent provides counts for the item that waits on that intent, and for any once it is complete or archived", () => {
  assertHeld(pair({ builds: ["alpha"] }), "alpha", "alpha pending");
  // Outside git there is no commit to be owed and no dispatch on record.
  const claimed = frontier(pair({ builds: ["alpha"], beta: "in_progress" }), [], "beta");
  assert.match(claimed.out, /^until then nothing of beta is left to do: end the run here\nwaiting c-window on intent alpha$/m);
  assertEarly(pair({ beta: "in_progress" }), "nothing holds the consumer of a claimed intent until alpha has shipped");
  assertWired(pair(), "no item names the edge, as in a plan from before builds_on, so the claim waits for alpha");
  const tree = pair({ alpha: "completed" });
  assertWired(tree, "alpha completed");
  archive(tree, ["--intent", "alpha"]);
  assert.equal(listOf(tree, "depends_on_intents")[1], "[]");
  assert.equal(listOf(tree, "shipped_prerequisites")[1], "[alpha]");
  assertWired(tree, "alpha archived");
});

test("a provider in an intent the consumer's does not depend on is refused, live, and archived with no edge on record", () => {
  assertRefused(pair({ edges: { depends_on_intents: [] } }), "alpha live, no edge");
  const tree = pair({ alpha: "completed", edges: { depends_on_intents: [] } });
  archive(tree, ["--intent", "alpha"]);
  assertRefused(tree, "alpha archived, no edge, as an archive before this list left it");
  assert.equal(listOf(tree, "shipped_prerequisites"), null);
});

test("a prerequisite that provides the name as another kind, or whose provider is deferred or gone, does not count", () => {
  assertRefused(pair({ alpha: "superseded" }), "an intent nobody will build");
  assertRefused(pair({ provides: EVENT.replace("event", "command") }), "a command of that name");
  const deferred = pair({ alpha: "completed", provider: "deferred" });
  assertRefused(deferred, "deferred");
  archive(deferred, ["--intent", "alpha"]);
  assertRefused(deferred, "deferred and archived");
  const gone = pair({ builds: ["alpha"] });
  fs.rmSync(path.join(gone.root, ".specs-inferno/intents/alpha/work-items/p-event.md"));
  assertRefused(gone, "its spec is gone");
});

test("a prerequisite's own prerequisite counts, live and by either edge the archive kept, and a loop of edges ends", () => {
  const mid = (status) => entry("mid", status, "m-one", status, { depends_on_intents: ["alpha"] });
  const through = { depends_on_intents: ["mid"] };
  assertHeld(pair({ mid: mid("pending"), edges: through, builds: ["mid"] }), "mid", "both live, and mid ships after alpha");
  assertEarly(pair({ beta: "in_progress", mid: mid("pending"), edges: through }), "both live, and nothing holds the consumer");
  assertWired(pair({ mid: mid("pending"), edges: through }), "both live, and the claim waits for mid");
  assertEarly(pair({ mid: mid("completed"), edges: through }), "mid shipped without the item that waited on alpha");
  const together = pair({ alpha: "completed", mid: mid("completed"), edges: through });
  archive(together, ["--sweep"]);
  assertWired(together, "archived together, so mid's record still names alpha under depends_on_intents");
  const inTurn = pair({ alpha: "completed", mid: mid("completed"), edges: through });
  for (const id of ["alpha", "mid"]) archive(inTurn, ["--intent", id]);
  assertWired(inTurn, "archived in turn, so mid's record names alpha under shipped_prerequisites");
  assertRefused(pair({ provides: "", alphaEdges: { depends_on_intents: ["beta"] } }), "a loop with no provider");
});

test("what an unshipped intent provides counts for the item behind the one that waits on it, and not for the item that waits on another", () => {
  const tree = pair({ builds: ["alpha"], mid: entry("mid", "pending", "m-one", "pending", { depends_on_intents: [] }), edges: { depends_on_intents: ["alpha", "mid"] } });
  const spec = ".specs-inferno/intents/beta/work-items";
  const state = path.join(tree.root, ".specs-inferno/state.yaml");
  const more = (id, after) => `      - id: ${id}\n        title: "${id}"\n        kind: behavior\n        complexity: low\n        status: pending\n        depends_on: [${after}]\n`;
  writeFile(state, `${fs.readFileSync(state, "utf8")}${more("d-behind", "c-window")}${more("e-other", "")}`);
  tree.write(`${spec}/d-behind.md`, item("d-behind", LISTENS, "beta"));
  tree.write(`${spec}/e-other.md`, item("e-other", `${LISTENS}${buildsOn([{ intent: "mid", item: "m-one", path: "src/m-one.ts" }])}`, "beta"));
  const early = () => {
    const result = frontier(tree, [], "beta");
    assert.equal(result.code, 2, result.out);
    return [...result.out.matchAll(/^INVALID (\S+): consumes event card:changed, which intent alpha provides/gm)].map((hit) => hit[1]);
  };
  assert.deepEqual(early(), ["e-other"]);
  // An edge no item names holds the claim until mid shipped, and e-other then waits for nothing.
  tree.write(`${spec}/e-other.md`, item("e-other", LISTENS, "beta"));
  assert.deepEqual(early(), ["e-other"], "the claim waits for mid alone");
});

test("an archive the script cannot read provides nothing, and the frontier still answers", () => {
  const tree = pair({ alpha: "completed" });
  archive(tree, ["--intent", "alpha"]);
  tree.write(".specs-inferno/archive/state.yaml", "# no ledger in here\n");
  assertRefused(tree, "no intents key");
});
