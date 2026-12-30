const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync, spawnSync } = require("node:child_process");

const { archiveIntent, check, claimIntent, main } = require("./state-transition.cjs");
const { multisetDifference, sandbox, NOW } = require("./state-transition-fixture.cjs");
const { tempDir } = require("./test-temp.cjs");
const { writeFile } = require("./test-write.cjs");

// --- archive-intent ------------------------------------------------------

// A ledger shaped like the real ones: a completed intent carrying a comment block, a
// pending intent that depends on it, and a second completed intent for the sweep.
const ARCHIVABLE = `project:
  name: demo
intents:
  - id: foundation
    title: "Foundation"
    status: completed
    completed_at: 2026-07-01T10:00:00Z
    created: 2026-07-01
    base_branch: main
    depends_on_intents: []
    comment: |
      Capture rationale that must survive the move byte for byte.
    work_items:
      - id: fdn-scaffold
        title: "Scaffold"
        status: completed
        depends_on: []
  - id: second-shipped
    title: "Second shipped"
    status: completed
    completed_at: 2026-07-02T10:00:00Z
    depends_on_intents: [foundation]
    work_items:
      - id: snd-item
        title: "Item"
        status: completed
        depends_on: []
  - id: still-open
    title: "Still open"
    status: pending
    created: 2026-07-03
    depends_on_intents: [foundation, second-shipped]
    comment: |
      Source: the planner. This block is where the freed note lands.
    work_items:
      - id: open-item
        title: "Open item"
        status: pending
        depends_on: []
`;

test("archive-intent moves a completed intent out of the live ledger", () => {
  const { file } = sandbox(ARCHIVABLE);
  const result = archiveIntent({ file, intent: "foundation", now: NOW });

  assert.equal(result.changed, true);
  assert.deepEqual(result.archived, ["foundation"]);
  assert.doesNotMatch(fs.readFileSync(file, "utf8"), /- id: foundation$/m);
});

test("archive-intent carries the block into the archive byte for byte", () => {
  const { file, dir } = sandbox(ARCHIVABLE);
  archiveIntent({ file, intent: "foundation", now: NOW });
  const archive = fs.readFileSync(path.join(dir, "archive", "state.yaml"), "utf8");

  assert.match(
    archive,
    / {2}- id: foundation\n {4}title: "Foundation"\n {4}status: completed\n {4}completed_at: 2026-07-01T10:00:00Z\n/
  );
  assert.match(archive, /Capture rationale that must survive the move byte for byte\./);
  assert.match(archive, / {6}- id: fdn-scaffold\n {8}title: "Scaffold"\n {8}status: completed\n/);
});

test("archive-intent creates the archive file with its header when there is none", () => {
  const { file, dir } = sandbox(ARCHIVABLE);
  archiveIntent({ file, intent: "foundation", now: NOW });
  const archive = fs.readFileSync(path.join(dir, "archive", "state.yaml"), "utf8");

  assert.match(archive, /^# Archived INFERNO intents/);
  assert.match(archive, /^intents:$/m);
});

test("archive-intent refuses an intent that is not completed", () => {
  const { file } = sandbox(ARCHIVABLE);
  assert.throws(() => archiveIntent({ file, intent: "still-open", now: NOW }), /NOT_COMPLETE|not completed/);
  assert.match(fs.readFileSync(file, "utf8"), /- id: still-open/);
});

test("archive-intent frees the archived id from a remaining intent's dependencies", () => {
  const { file } = sandbox(ARCHIVABLE);
  archiveIntent({ file, intent: "foundation", now: NOW });
  const out = fs.readFileSync(file, "utf8");

  assert.match(out, /- id: still-open\n[\s\S]*?depends_on_intents: \[second-shipped\]/);
});

test("archive-intent notes the freed prerequisite in the dependent's comment block", () => {
  const { file } = sandbox(ARCHIVABLE);
  archiveIntent({ file, intent: "foundation", now: NOW });
  const out = fs.readFileSync(file, "utf8");

  assert.match(out, /This block is where the freed note lands\.\n {6}Prerequisite foundation completed; record moved to archive\/state\.yaml on 2026-07-14\./);
});

test("archive-intent leaves an archived intent's own dependencies untouched", () => {
  const { file, dir } = sandbox(ARCHIVABLE);
  archiveIntent({ file, sweep: true, now: NOW });
  const archive = fs.readFileSync(path.join(dir, "archive", "state.yaml"), "utf8");

  // The archive is a historical record: second-shipped shipped depending on foundation
  // and that stays true forever, even though foundation is archived beside it.
  assert.match(archive, /- id: second-shipped\n[\s\S]*?depends_on_intents: \[foundation\]/);
});

test("archive-intent sweeps every completed intent in one pass", () => {
  const { file } = sandbox(ARCHIVABLE);
  const result = archiveIntent({ file, sweep: true, now: NOW });

  assert.deepEqual(result.archived, ["foundation", "second-shipped"]);
  const out = fs.readFileSync(file, "utf8");
  assert.match(out, /- id: still-open/);
  assert.doesNotMatch(out, /- id: foundation$/m);
  assert.doesNotMatch(out, /- id: second-shipped$/m);
  assert.match(out, /depends_on_intents: \[\]/);
});

test("archive-intent moves the intent directory under archive/intents", () => {
  const { file, dir } = sandbox(ARCHIVABLE);
  const brief = path.join(dir, "intents", "foundation", "brief.md");
  fs.mkdirSync(path.dirname(brief), { recursive: true });
  writeFile(brief, "# brief", "utf8");

  archiveIntent({ file, intent: "foundation", now: NOW });

  assert.equal(fs.existsSync(path.join(dir, "archive", "intents", "foundation", "brief.md")), true);
  assert.equal(fs.existsSync(path.join(dir, "intents", "foundation")), false);
});

test("archive-intent is idempotent: a second run changes nothing", () => {
  const { file, dir } = sandbox(ARCHIVABLE);
  archiveIntent({ file, intent: "foundation", now: NOW });
  const afterFirst = fs.readFileSync(path.join(dir, "archive", "state.yaml"), "utf8");

  const again = archiveIntent({ file, intent: "foundation", now: NOW });

  assert.equal(again.changed, false);
  assert.equal(fs.readFileSync(path.join(dir, "archive", "state.yaml"), "utf8"), afterFirst);
});

test("archive-intent leaves a ledger with nothing completed alone", () => {
  const { file } = sandbox(ARCHIVABLE);
  archiveIntent({ file, sweep: true, now: NOW });
  const before = fs.readFileSync(file, "utf8");

  const result = archiveIntent({ file, sweep: true, now: NOW });

  assert.equal(result.changed, false);
  assert.equal(fs.readFileSync(file, "utf8"), before);
});

test("archive-intent loses no line of the ledger: every archived line lands in the archive", () => {
  const { file, dir } = sandbox(ARCHIVABLE);
  const before = fs.readFileSync(file, "utf8").split("\n");
  archiveIntent({ file, sweep: true, now: NOW });
  const after = fs.readFileSync(file, "utf8").split("\n");
  const archive = fs.readFileSync(path.join(dir, "archive", "state.yaml"), "utf8").split("\n");

  // Everything that left the live file must be findable in the archive, except the one
  // dependency line the freeing rewrote and the note it added.
  const gone = multisetDifference(before, after).filter(
    (line) => !/depends_on_intents: \[foundation, second-shipped\]/.test(line)
  );
  assert.deepEqual(multisetDifference(gone, archive), []);
});

test("archive-intent frees a block-sequence dependency", () => {
  const blockForm = `intents:
  - id: done-one
    title: "Done"
    status: completed
    work_items:
      - id: only
        title: "Only"
        status: completed
        depends_on: []
  - id: dependent
    title: "Dependent"
    status: pending
    depends_on_intents:
      - done-one
    work_items:
      - id: item
        title: "Item"
        status: pending
        depends_on: []
`;
  const { file } = sandbox(blockForm);
  assert.deepEqual(archiveIntent({ file, sweep: true, now: NOW }).freed, [
    { intent: "dependent", freed: ["done-one"] },
  ]);
  assert.match(fs.readFileSync(file, "utf8"), /depends_on_intents: \[\]/);
});

test("archive-intent --sweep parses as a flag, not as a key expecting a value", () => {
  const { file } = sandbox(ARCHIVABLE);
  // The orchestrator reaches this through the CLI, never through require(), so the flag
  // has to survive parseArgs. It did not: --sweep read as a key and demanded a value.
  assert.equal(main(["archive-intent", "--sweep", "--file", file, "--now", NOW]), 0);
  assert.doesNotMatch(fs.readFileSync(file, "utf8"), /- id: foundation$/m);
});

test("archive-intent through the CLI refuses with neither --intent nor --sweep", () => {
  const { file } = sandbox(ARCHIVABLE);
  assert.throws(() => main(["archive-intent", "--file", file]), (error) => error.code === "BAD_ARGS");
});

test("archive-intent notes the freed prerequisite in a hash-comment entry too", () => {
  // Half the real ledgers write their rationale as `#` lines rather than a `comment: |`
  // block. Freeing a dependency there left no trace of why the list shrank.
  const hashComments = `intents:
  - id: pipeline
    title: "Pipeline"
    status: completed
    work_items:
      - id: only
        title: "Only"
        status: completed
        depends_on: []
  - id: guard
    title: "Guard"
    status: pending
    depends_on_intents: [pipeline]
    # Source: the 2026-07-29 investigation.
    # Problem: the delete path never consults the protected list.
    work_items:
      - id: item
        title: "Item"
        status: pending
        depends_on: []
`;
  const { file } = sandbox(hashComments);
  archiveIntent({ file, sweep: true, now: NOW });
  const out = fs.readFileSync(file, "utf8");

  assert.match(
    out,
    /# Problem: the delete path never consults the protected list\.\n {4}# Prerequisite pipeline completed; record moved to archive\/state\.yaml on 2026-07-14\.\n {4}work_items:/
  );
});

// --- what the archive leaves for the intents that stay ---------------------
const keys = (file, id) => new RegExp(`- id: ${id}\\n(?: {4}.*\\n)*`).exec(fs.readFileSync(file, "utf8"))[0];

test("archive-intent keeps each edge it frees under shipped_prerequisites, beside the sentence, one archive after another", () => {
  const { file } = sandbox(ARCHIVABLE);
  archiveIntent({ file, intent: "foundation", now: NOW });
  assert.match(keys(file, "still-open"), /^ {4}shipped_prerequisites: \[foundation\]$/m);
  archiveIntent({ file, intent: "second-shipped", now: NOW });
  const open = keys(file, "still-open");
  assert.match(open, /^ {4}shipped_prerequisites: \[foundation, second-shipped\]$/m);
  assert.equal(open.match(/shipped_prerequisites/g).length, 1);
  assert.match(open, /^ {4}depends_on_intents: \[\]$/m);
  assert.equal(open.match(/^ {6}Prerequisite /gm).length, 2);
});

// It stood directly under status, where a claim writes its two lines, so a claim made on the base between the archive and
// its ship conflicted with that ship, and the side that kept the freed edge dropped the claim.
test("a new shipped_prerequisites stands under depends_on_intents, so the claim another run lands meanwhile merges with it", () => {
  for (const [form, edges] of Object.entries({
    inline: "depends_on_intents: [foundation, second-shipped]",
    "inline with a comment": "depends_on_intents: [foundation, second-shipped] # both make tables",
    block: "depends_on_intents:\n      - foundation\n      - second-shipped",
    "block at the key's own indent": "depends_on_intents:\n    - foundation\n    - second-shipped",
  })) {
    const ledger = ARCHIVABLE.replace("depends_on_intents: [foundation, second-shipped]", edges);
    const [base, archived, claimed] = [sandbox(ledger), sandbox(ledger), sandbox(ledger)];
    archiveIntent({ file: archived.file, intent: "foundation", now: NOW });
    const at = keys(archived.file, "still-open").split("\n").map((line) => line.trim());
    const freed = at.indexOf("shipped_prerequisites: [foundation]");
    assert.ok(freed > 0, `${form}: ${at.join("\n")}`);
    assert.match(at[freed - 1], form.startsWith("block") ? /^- second-shipped$/ : /^depends_on_intents: \[second-shipped\]/, form);

    claimIntent({ file: claimed.file, intent: "still-open", run: "inferno-intent/still-open-20260714T120000Z", now: NOW });
    const merged = execFileSync("git", ["merge-file", "-p", archived.file, base.file, claimed.file], { encoding: "utf8" });
    assert.match(merged, /status: in_progress\n {4}claimed_at: .*\n {4}claimed_by: /, form);
    assert.match(merged, /^ {4}shipped_prerequisites: \[foundation\]$/m, form);
  }
});

test("the prose under an entry's edges gets each archive's sentence at its end, below the list of freed ids, wherever that stands", () => {
  const prose = "    # Source: the planner.\n";
  for (const [when, old] of [["no list yet", ""], ["a list of an earlier archive under the status", "    shipped_prerequisites: [older]\n"]]) {
    const ledger = ARCHIVABLE.replace("    status: pending\n    created: 2026-07-03\n", `    status: pending\n${old}    created: 2026-07-03\n`)
      .replace("[foundation, second-shipped]\n    comment: |\n      Source: the planner. This block is where the freed note lands.\n", `[foundation, second-shipped]\n${prose}`);
    const { file } = sandbox(ledger);
    for (const intent of ["foundation", "second-shipped"]) archiveIntent({ file, intent, now: NOW });
    const said = (id) => `    # Prerequisite ${id} completed; record moved to archive/state.yaml on 2026-07-14.\n`;
    assert.ok(keys(file, "still-open").includes(`${prose}${said("foundation")}${said("second-shipped")}    work_items:`), `${when}: ${keys(file, "still-open")}`);
  }
});

test("a shipped_prerequisites an earlier archive wrote under the status is added to where it stands", () => {
  const old = ARCHIVABLE.replace("    status: pending\n    created: 2026-07-03\n", "    status: pending\n    shipped_prerequisites: [older] # before 2026\n    created: 2026-07-03\n");
  const { file } = sandbox(old);
  archiveIntent({ file, intent: "foundation", now: NOW });
  const entry = keys(file, "still-open");
  assert.match(entry, /^ {4}status: pending\n {4}shipped_prerequisites: \[older, foundation\] # before 2026\n {4}created: /m);
  assert.equal(entry.match(/shipped_prerequisites/g).length, 1);
});

test("an intent the archive frees of nothing gets no shipped_prerequisites", () => {
  const { file } = sandbox(ARCHIVABLE.replace("depends_on_intents: [foundation, second-shipped]", "depends_on_intents: []"));
  archiveIntent({ file, sweep: true, now: NOW });
  assert.doesNotMatch(fs.readFileSync(file, "utf8"), /shipped_prerequisites/);
});

test("archive-intent refuses a shipped_prerequisites list it cannot read before it writes anything", () => {
  const { file, dir } = sandbox(ARCHIVABLE.replace("depends_on_intents: [foundation, second-shipped]", "depends_on_intents: [foundation]\n    shipped_prerequisites: older"));
  const before = fs.readFileSync(file, "utf8");
  assert.throws(() => archiveIntent({ file, intent: "foundation", now: NOW }), (error) => error.code === "DEPENDS_FORM");
  assert.equal(fs.readFileSync(file, "utf8"), before);
  assert.equal(fs.existsSync(path.join(dir, "archive")), false);
});

test("archive-intent names every line of an open plan that still points into the moved folder, and refuses nothing", () => {
  const { file, dir } = sandbox(ARCHIVABLE.replace("    work_items:\n      - id: open-item\n", "    work_items:\n      - id: built-item\n        status: completed\n      - id: open-item\n"));
  const put = (rel, body) => {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    writeFile(path.join(dir, rel), body, "utf8");
  };
  const into = ".specs-inferno/intents/foundation";
  put("intents/foundation/brief.md", `${into}/oracle.md\n`);
  put("intents/second-shipped/brief.md", `${into}/oracle.md\n`);
  put("intents/still-open/brief.md", `# Intent\n\nSee ${into}/oracle.md.\n${into}-two/brief.md\n`);
  put("intents/still-open/work-items/built-item.md", `${into}/oracle.md\n`);
  put("intents/still-open/work-items/open-item.md", `context:\n  required:\n    - path: ${into}/oracle.md\n    - path: ${into}\n`);
  const at = path.basename(dir);
  assert.deepEqual(archiveIntent({ file, intent: "foundation", now: NOW }).named, [
    { file: `${at}/intents/still-open/brief.md`, line: 3 },
    { file: `${at}/intents/still-open/work-items/open-item.md`, line: 3 },
    { file: `${at}/intents/still-open/work-items/open-item.md`, line: 4 },
  ]);
});

test("a second archive call that only finishes the move names those lines too, through the CLI", () => {
  const { file, dir } = sandbox(ARCHIVABLE);
  archiveIntent({ file, intent: "foundation", now: NOW });
  for (const [rel, body] of [["foundation/oracle.md", "the answer"], ["still-open/brief.md", ".specs-inferno/intents/foundation/oracle.md\n"]]) {
    fs.mkdirSync(path.join(dir, "intents", path.dirname(rel)), { recursive: true });
    writeFile(path.join(dir, "intents", rel), body, "utf8");
  }
  const said = execFileSync(process.execPath, [path.join(__dirname, "state-transition.cjs"), "archive-intent", "--intent", "foundation", "--file", file],
    { encoding: "utf8", env: { ...process.env, SPECSMD_INFERNO_JOURNAL: "off" } });
  assert.match(said, /^ {2}still named by \S+still-open\/brief\.md:1$/m);
});

// --- the sweep beside standing branches --------------------------------------
// The sweep leaves an intent whose branch stands to the session that ships it. That session itself has
// to name its own. The two stamps are the ones a run branch carries, today's and the older one.
const FOUNDATION = "inferno-intent/foundation-20260701-100000";
const SECOND = "inferno-intent/second-shipped-20260702T100000Z";

/** A repository on main holding `ledger`, with the branches of `stand`; `sweep(args, tree)` archives in one of its trees as a session does. */
function shippingRepo(stand, ledger = ARCHIVABLE) {
  const root = tempDir("inferno-shipping-");
  fs.mkdirSync(path.join(root, ".specs-inferno"));
  writeFile(path.join(root, ".specs-inferno", "state.yaml"), ledger, "utf8");
  const git = (...args) => execFileSync("git", ["-C", root, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { encoding: "utf8" });
  git("init", "-q", "-b", "main");
  git("add", "-A");
  git("commit", "-qm", "base");
  for (const branch of stand) git("branch", branch);
  const sweep = (args, tree = root) => spawnSync(process.execPath, [path.join(__dirname, "state-transition.cjs"), "archive-intent", ...args],
    { cwd: tree, encoding: "utf8", env: { ...process.env, SPECSMD_INFERNO_JOURNAL: "off" } });
  const treeOf = (branch) => {
    const tree = path.join(tempDir("inferno-shipping-tree-"), "tree");
    git("worktree", "add", "-q", tree, branch);
    return tree;
  };
  return { root, git, sweep, treeOf };
}

/** A bare sweep in `tree` is refused over `own`, moves nothing, and prints the call that names it, as its arguments. */
function assertRefusesOwn(repo, tree, own) {
  const ledger = path.join(tree, ".specs-inferno", "state.yaml");
  const before = fs.readFileSync(ledger, "utf8");
  const bare = repo.sweep(["--sweep"], tree);
  assert.equal(bare.status, 2, bare.stdout + bare.stderr);
  assert.match(bare.stderr, /^ERROR \[OWN_INTENT\] /);
  assert.equal(fs.readFileSync(ledger, "utf8"), before);
  assert.deepEqual(fs.readdirSync(path.dirname(ledger)), ["state.yaml"]);
  const call = /state-transition\.cjs archive-intent (.+)$/m.exec(bare.stderr);
  assert.ok(call, bare.stderr);
  assert.equal(call[1], `--sweep --intent ${own}`);
  return { bare, call: call[1].split(" ") };
}

/** A sweep that goes on: exit 0, what it archived, and what it says it left alone. */
function assertSwept(result, archived, left) {
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const took = /^archived \d+ intent\(s\) to \S+: (.+)$/m.exec(result.stdout);
  if (!took) assert.match(result.stdout, /^nothing to archive - no change$/m);
  assert.deepEqual(took ? took[1].split(", ").sort() : [], archived);
  const alone = /^ {2}left alone \(still shipping\): (.+)$/m.exec(result.stdout);
  assert.deepEqual(alone ? alone[1].split(", ") : [], left);
}

test("archive-intent names each intent the sweep leaves to another session, also when it takes none", () => {
  const repo = shippingRepo([SECOND]);
  assertSwept(repo.sweep(["--sweep"]), ["foundation"], ["second-shipped"]);
  assertSwept(repo.sweep(["--sweep"]), [], ["second-shipped"]);
});

test("archive-intent refuses a bare sweep in the tree of a closed intent, moves nothing, and its printed call archives", () => {
  const repo = shippingRepo([SECOND]);
  repo.git("checkout", "-q", SECOND);
  const { bare, call } = assertRefusesOwn(repo, repo.root, "second-shipped");
  const json = repo.sweep(["--sweep", "--json"]);
  assert.deepEqual([json.status, json.stdout, json.stderr], [2, "", bare.stderr]);
  assertSwept(repo.sweep(call), ["foundation", "second-shipped"], []);
  // Archived, its branch still standing until the ship: nothing of it is left to name.
  assertSwept(repo.sweep(["--sweep"]), [], []);
});

test("archive-intent refuses each tree its own intent alone, whatever colours and columns git lists branches in", () => {
  const repo = shippingRepo([FOUNDATION, SECOND]);
  for (const key of ["color.ui", "column.ui"]) repo.git("config", key, "always");
  const [first, second] = [FOUNDATION, SECOND].map(repo.treeOf);
  assertRefusesOwn(repo, second, "second-shipped");
  const { call } = assertRefusesOwn(repo, first, "foundation");
  assertSwept(repo.sweep(call, first), ["foundation"], ["second-shipped"]);
  // The primary checkout stands on no intent's branch, so it passes by both.
  assertSwept(repo.sweep(["--sweep"]), [], ["foundation", "second-shipped"]);
});

test("archive-intent says in which tree to run the call where --file names the ledger from another folder", () => {
  const repo = shippingRepo([SECOND]);
  const tree = repo.treeOf(SECOND);
  const refused = repo.sweep(["--sweep", "--file", path.join(tree, ".specs-inferno", "state.yaml")]);
  const [, dir, call] = /Name it, run in (\S+): state-transition\.cjs archive-intent (.+)$/m.exec(refused.stderr) || assert.fail(refused.stderr);
  assert.equal(dir, tree);
  assertSwept(repo.sweep(call.split(" "), dir), ["foundation", "second-shipped"], []);
  // Named from the tree itself, by its full path too, the call runs where the caller stands.
  const again = shippingRepo([SECOND]);
  const own = again.treeOf(SECOND);
  const here = again.sweep(["--sweep", "--file", path.join(own, ".specs-inferno", "state.yaml")], own);
  assert.match(here.stderr, /Nothing was archived\. Name it: state-transition\.cjs /);
});

test("archive-intent goes on where the sweep is not bare, the tree's own intent is open, or the tree stands on no branch", () => {
  const named = shippingRepo([SECOND]);
  assertSwept(named.sweep(["--intent", "foundation", "--sweep"], named.treeOf(SECOND)), ["foundation"], ["second-shipped"]);
  const open = shippingRepo(["inferno-intent/still-open-20260703T100000Z"]);
  assertSwept(open.sweep(["--sweep"], open.treeOf("inferno-intent/still-open-20260703T100000Z")), ["foundation", "second-shipped"], []);
  const detached = shippingRepo([SECOND]);
  detached.git("checkout", "-q", "--detach", SECOND);
  assertSwept(detached.sweep(["--sweep"]), ["foundation"], ["second-shipped"]);
});

test("archive-intent --json lists what the sweep left alone, whether or not it took one", () => {
  const repo = shippingRepo([SECOND]);
  for (const archived of [["foundation"], []]) {
    const result = JSON.parse(repo.sweep(["--sweep", "--json"]).stdout);
    assert.deepEqual([result.archived, result.skipped], [archived, ["second-shipped"]]);
  }
});

test("archive-intent reads an intent id that ends in a date whole, beside one that is its first part", () => {
  const dated = "foundation-20260101";
  const branch = `inferno-intent/${dated}-20260702T100000Z`;
  const repo = shippingRepo([branch], ARCHIVABLE.replaceAll("second-shipped", dated));
  assertRefusesOwn(repo, repo.treeOf(branch), dated);
  assertSwept(repo.sweep(["--sweep"]), ["foundation"], [dated]);
});

// --- check after archive ---------------------------------------------------
test("check scoped to an archived intent answers archived with no drift", () => {
  const { file } = sandbox(ARCHIVABLE);
  archiveIntent({ file, intent: "foundation", now: NOW });
  const result = check({ file, intent: "foundation" });
  assert.deepEqual(result.drift, []);
  assert.equal(result.archived, "foundation");
  assert.equal(main(["check", "--intent", "foundation", "--file", file]), 0);
});

test("check scoped to an intent nobody knows still refuses", () => {
  const { file } = sandbox(ARCHIVABLE);
  assert.throws(() => check({ file, intent: "never-existed" }), (error) => error.code === "INTENT_NOT_FOUND");
});
