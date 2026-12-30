const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const { fixture, run } = require("./run-frontier-fixture.cjs");
const { writeFile } = require("./test-write.cjs");

// The existence check of an item's `context.required` and `reads` holds the item until a builder
// took it: a builder line in the dispatch log, a recorded review, or a written review file. From
// then until its integrate its tree is the tree after its own build, so a file its own commit
// deleted is no plan finding. plan-lint and the frontier ask the same question
// (run-manifest-paths.cjs). A plan in the new form, for an Acme Shop that sells gift cards:
// fold-harness moves a test harness into its own test and deletes the harness; show-balance
// is independent of it.

const HARNESS = "test/harness.ts";
const BRIEF = "# Intent: Gift cards\n\n## Success Criteria\n\n" +
  "- SC-1: `node --test test/checkout.test.ts` reports 0 fail\n- SC-2: `node --test test/cards.test.ts` reports 0 fail\n\n" +
  "## Item Map\n\n| Criterion | Items |\n| --- | --- |\n| SC-1 | fold-harness |\n| SC-2 | show-balance |\n";

const rows = (entries) => entries.map((entry) => `    - path: ${entry}\n      reason: why ${entry}`).join("\n");
const readRows = (entries) => entries.map((entry) => `    - path: ${entry}\n      source: the card row\n      when: on every open\n      stale: the old balance stays`).join("\n");

/** One open item in the planner's full form. */
function spec(id, { delivers, test: proof, required, reads = [], editable }) {
  const manifest = `context:\n  required:\n${rows(required)}\n  patterns:\n${rows(["src/money.ts"])}\n  tests:\n${rows([proof])}\n` +
    `ownership:\n  editable:\n${editable.map((entry) => `    - ${entry}`).join("\n")}\n${reads.length ? `reads:\n${readRows(reads)}\n` : ""}`;
  return `---\nid: ${id}\ntitle: "${id}"\nintent: gift\nkind: behavior\ncomplexity: low\nstatus: pending\ndepends_on: []\n` +
    `delivers: [${delivers}]\n---\n\n# Work Item: ${id}\n\n## Description\n\nThe card page shows the balance.\n\n` +
    `## Acceptance Criteria\n\n- [ ] A card of 25 shows 25 (\`${proof}\` :: shows the balance)\n\n## Edge Cases\n\nNone.\n\n` +
    `## Out of Scope\n\nNone.\n\n## Test Plan\n\n- Adds: \`${proof}\` :: shows the balance\n- Integration: none\n- Breaks: none\n\n` +
    `## Reuse\n\nNone.\n\n## Execution Manifest\n\n${manifest}\n## Technical Notes\n\nNone.\n\n## Dependencies\n\nNone.\n`;
}

const folder = (field) => spec("fold-harness", {
  delivers: "SC-1",
  test: "test/checkout.test.ts",
  required: field === "required" ? [HARNESS] : ["test/checkout.test.ts"],
  reads: field === "reads" ? [HARNESS] : [],
  editable: [HARNESS, "test/checkout.test.ts"],
});
const SHOW = spec("show-balance", { delivers: "SC-2", test: "test/cards.test.ts", required: ["src/cards.ts"], editable: ["src/cards.ts", "test/cards.test.ts"] });

const STATE = (extra = "", status = "pending") => `project:\n  name: demo\nintents:\n  - id: gift\n    title: "Gift"\n    status: pending\n` +
  "    base_branch: main\n    depends_on_intents: []\n    work_items:\n" +
  `      - id: fold-harness\n        title: "Fold harness"\n        kind: behavior\n        complexity: low\n        status: ${status}\n        depends_on: []${extra}\n` +
  "      - id: show-balance\n        title: \"Show balance\"\n        kind: behavior\n        complexity: low\n        status: pending\n        depends_on: []\n";
const COMPLETED = "\n        completed_at: 2026-11-10T08:00:00Z\n        integrated_sha: abc1234\n        review: clean";

const git = (root, args) => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

const SOURCES = {
  "src/money.ts": "export {};\n", "src/cards.ts": "export {};\n", "test/cards.test.ts": "export {};\n",
  "test/checkout.test.ts": "export {};\n", [HARNESS]: "export const harness = 1;\n", ".specs-inferno/intents/gift/brief.md": BRIEF,
};

/** The plan, committed; `before` runs while the harness exists, then fold-harness's commit deletes it. */
function folded(field, { state = STATE(), before = () => {} } = {}) {
  const tree = fixture({ sources: SOURCES, state, items: { "gift/fold-harness": folder(field), "gift/show-balance": SHOW } });
  before(tree);
  git(tree.root, ["rm", "-q", HARNESS]);
  git(tree.root, ["commit", "-qm", "fold-harness folds the harness into its test"]);
  return tree;
}

const dispatched = (tree, intent = "gift", item = "fold-harness", how = ["--tier", "strong", "--agent", "builder"]) =>
  assert.equal(run(tree, ["dispatch-log", intent, "--item", item, ...how]).code, 0);
const ORACLE = ["--tier", "oracle"];
const lines = (out) => out.split("\n").filter(Boolean);
// The built item is offered or held by the rules it has, and no line tells the plan to change.
const kind = (line) => line.split(" ")[0];

/** plan-lint has no finding, and the frontier offers show-balance; the lines it prints of fold-harness. */
function assertOffered(tree, open = 2) {
  const lint = run(tree, ["plan-lint", "gift"]);
  assert.equal(lint.code, 0, lint.out + lint.err);
  assert.deepEqual(lines(lint.out), [`clean gift: ${open} open items, 2 criteria`]);
  const frontier = run(tree, ["frontier", "gift"]);
  assert.equal(frontier.code, 0, frontier.out + frontier.err);
  assert.match(frontier.out, /^ready show-balance /m);
  assert.doesNotMatch(frontier.out, /INVALID|FINDING/);
  return lines(frontier.out).filter((line) => line.includes("fold-harness"));
}

for (const field of ["required", "reads"]) {
  const label = field === "required" ? "context.required" : "reads";
  const refusal = `fold-harness: ${label} path does not exist: test/harness.ts, and no item fold-harness depends on owns it`;

  test(`a dispatched item whose own commit deleted the file its ${label} names is no plan finding, at plan-lint and at frontier`, () => {
    const named = assertOffered(folded(field, { before: (tree) => dispatched(tree) }));
    assert.deepEqual(named.map(kind), ["dispatched"], named.join("\n"));
  });

  test(`the same ${label} with no dispatch line and no review is a finding, at plan-lint and at frontier`, () => {
    const tree = folded(field);
    const lint = run(tree, ["plan-lint", "gift"]);
    assert.equal(lint.code, 2, lint.out + lint.err);
    assert.deepEqual(lines(lint.out), [`FINDING ${refusal}`]);
    const frontier = run(tree, ["frontier", "gift"]);
    assert.equal(frontier.code, 2, frontier.out + frontier.err);
    assert.deepEqual(lines(frontier.out), [`FINDING ${refusal}`]);
  });
}

test("a recorded review starts the item as a dispatch line does, and the frontier prints only what the review owes", () => {
  const named = assertOffered(folded("required", { state: STATE("\n        review: fix") }));
  assert.deepEqual(named.map(kind), ["first,", "next"], named.join("\n"));
});

/** fold-harness's review file, written and not yet recorded. */
const reviewFile = (tree) => {
  const file = path.join(tree.root, ".specs-inferno/intents/gift/reviews/fold-harness.yaml");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writeFile(file, "verdict: fix\n", "utf8");
};

test("a review file written and not yet recorded starts the item too", () => {
  assertOffered(folded("reads", { before: reviewFile }));
});

// Each sign starts its own item only: fold-harness, the first item of the intent, is started and
// its file is gone; show-balance, which nobody took, names a file that does not exist.
const SIGNS = [
  ["a dispatch line", {}, (tree) => dispatched(tree)],
  ["a review field", { state: STATE("\n        review: fix") }, () => {}],
  ["a review file", {}, reviewFile],
];

for (const [sign, options, mark] of SIGNS) {
  test(`${sign} starts its own item only: a later item nobody took is still a finding, at plan-lint and at frontier`, () => {
    const tree = folded("required", { ...options, before: (one) => { mark(one); fs.rmSync(path.join(one.root, "src/cards.ts")); } });
    const finding = "FINDING show-balance: context.required path does not exist: src/cards.ts, and no item show-balance depends on owns it";
    for (const step of ["plan-lint", "frontier"]) {
      const result = run(tree, [step, "gift"]);
      assert.equal(result.code, 2, `${step}: ${result.out}${result.err}`);
      assert.deepEqual(lines(result.out), [finding], step);
    }
  });
}

test("an oracle ask on the item starts nothing: plan-lint still finds the missing path", () => {
  const tree = folded("required", { before: (one) => dispatched(one, "gift", "fold-harness", ORACLE) });
  const lint = run(tree, ["plan-lint", "gift"]);
  assert.equal(lint.code, 2, lint.out + lint.err);
  assert.match(lint.out, /^FINDING fold-harness: context\.required path does not exist: test\/harness\.ts/m);
});

test("a completed item is not read at all: its deleted file changes nothing", () => {
  assert.deepEqual(assertOffered(folded("required", { state: STATE(COMPLETED, "completed") }), 1), []);
});

test("an oracle ask is no dispatch for the probe replay either: the item's stale probe is still caught", () => {
  const tree = fixture();
  dispatched(tree, "kappa", "k-built", ORACLE);
  const payload = JSON.parse(run(tree, ["frontier", "kappa", "--json"]).out);
  assert.deepEqual([payload.ready, payload.built].map((items) => items.map((item) => item.id)), [["k-fresh"], ["k-reviewed"]]);
  assert.match(payload.invalid[0], /^k-built: diagnosis probe/);
});

test("a dispatch log the runner cannot read stops the run: it never reads as nobody started", () => {
  const tree = folded("required");
  fs.mkdirSync(path.join(tree.dir, "cache/specsmd-inferno/app/dispatch/gift.log"), { recursive: true });
  const result = run(tree, ["plan-lint", "gift"]);
  assert.notEqual(result.code, 0);
  assert.match(result.err, /EISDIR/);
  assert.doesNotMatch(result.out, /^clean /m);
});

// --- a path into the folder of an intent that is archived since --------------------------------

const PRICES = ".specs-inferno/intents/prices/oracle.md";
const PRICES_NOW = ".specs-inferno/archive/intents/prices/oracle.md";
const SHIPPED = "  - id: prices\n    title: \"Prices\"\n    status: completed\n    base_branch: main\n    depends_on_intents: []\n    work_items:\n" +
  "      - id: price-list\n        title: \"Price list\"\n        kind: behavior\n        complexity: low\n        status: completed\n        depends_on: []\n";

/** show-balance reads a file of the prices intent, which `archive-intent` then moves; what it printed. */
function archived(field) {
  const show = spec("show-balance", {
    delivers: "SC-2", test: "test/cards.test.ts", editable: ["src/cards.ts", "test/cards.test.ts"],
    required: field === "required" ? ["src/cards.ts", PRICES] : ["src/cards.ts"], reads: field === "reads" ? [PRICES] : [],
  });
  const tree = fixture({
    sources: { ...SOURCES, [PRICES]: "A card holds 25.\n" }, state: STATE() + SHIPPED,
    items: { "gift/fold-harness": folder("required"), "gift/show-balance": show },
  });
  const said = execFileSync(process.execPath, [path.join(__dirname, "state-transition.cjs"), "archive-intent", "--intent", "prices"],
    { cwd: tree.root, encoding: "utf8", env: { ...process.env, SPECSMD_INFERNO_JOURNAL: "off" } });
  return { tree, said, at: show.split("\n").flatMap((text, index) => (text.includes(PRICES) ? [index + 1] : [])) };
}

for (const field of ["required", "reads"]) {
  test(`a file of an archived intent that ${field} names is found where the archive put it, and probes tells the builder where`, () => {
    const { tree, said, at } = archived(field);
    assert.deepEqual(lines(said).slice(1), at.map((line) => `  still named by .specs-inferno/intents/gift/work-items/show-balance.md:${line}`));
    assertOffered(tree);
    const probed = run(tree, ["probes", "show-balance"]);
    assert.equal(probed.code, 2, probed.out + probed.err);
    assert.match(probed.out, new RegExp(`^drift show-balance ${PRICES} now stands at ${PRICES_NOW}$`, "m"));
    assert.deepEqual(JSON.parse(run(tree, ["probes", "show-balance", "--json"]).out).moved, [{ from: PRICES, to: PRICES_NOW }]);
  });

  test(`a file that ${field} names in an archived intent whose archive does not hold it is still a finding`, () => {
    const { tree } = archived(field);
    fs.rmSync(path.join(tree.root, PRICES_NOW));
    const lint = run(tree, ["plan-lint", "gift"]);
    assert.equal(lint.code, 2, lint.out + lint.err);
    assert.match(lint.out, new RegExp(`^FINDING show-balance: ${field === "required" ? "context\\.required" : "reads"} path does not exist: ${PRICES}, and no item`, "m"));
    assert.equal(run(tree, ["frontier", "gift"]).code, 2);
    assert.doesNotMatch(run(tree, ["probes", "show-balance"]).out, /^drift /m);
  });
}

test("a live file wins over an archived one of the same name, so nothing is told to move", () => {
  const { tree } = archived("required");
  fs.mkdirSync(path.join(tree.root, path.dirname(PRICES)), { recursive: true });
  writeFile(path.join(tree.root, PRICES), "A card holds 50.\n", "utf8");
  const probed = run(tree, ["probes", "show-balance"]);
  assert.equal(probed.code, 0, probed.out + probed.err);
  assert.doesNotMatch(probed.out, /drift/);
});
