const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const { completeItem, closeIntent, check } = require("./state-transition.cjs");
const { FIXTURE, sandbox, NOW } = require("./state-transition-fixture.cjs");
const { git, opened, repo, run, write } = require("./run-fixture.cjs");
const { writeFile } = require("./test-write.cjs");

// --- close-intent --------------------------------------------------------

test("close-intent refuses while any work item is open", () => {
  const { file } = sandbox();
  assert.throws(
    () => closeIntent({ file, intent: "tools-menu", now: NOW }),
    (error) => error.code === "ITEMS_OUTSTANDING" && /menu-shell \(pending\), menu-wiring \(pending\)/.test(error.message)
  );
  assert.match(fs.readFileSync(file, "utf8"), /status: in_progress/);
});

test("close-intent completes the intent and drops claimed_by once every item is done", () => {
  const { file } = sandbox();
  completeItem({ file, intent: "tools-menu", item: "menu-shell", proof: "abc1234", now: NOW });
  completeItem({ file, intent: "tools-menu", item: "menu-wiring", proof: "abc1234", now: NOW });

  const result = closeIntent({ file, intent: "tools-menu", now: NOW });

  assert.equal(result.changed, true);
  assert.equal(result.items, 2);
  const out = fs.readFileSync(file, "utf8");
  assert.match(out, /- id: tools-menu\n {4}title: "Global tools menu"\n {4}status: completed\n {4}completed_at: 2026-07-14T12:00:00Z\n/);
  assert.doesNotMatch(out, /claimed_by:/);
  assert.match(out, /claimed_at: 2026-07-13T06:44:12Z/, "claimed_at is history and stays");
});

test("close-intent is idempotent", () => {
  const { file } = sandbox();
  const result = closeIntent({ file, intent: "already-shipped", now: NOW });
  assert.equal(result.changed, false);
});

// --- check ---------------------------------------------------------------

test("check flags an open intent whose items are all completed (the reported bug)", () => {
  const { file } = sandbox();
  completeItem({ file, intent: "tools-menu", item: "menu-shell", proof: "abc1234", now: NOW });
  completeItem({ file, intent: "tools-menu", item: "menu-wiring", proof: "abc1234", now: NOW });

  const result = check({ file });

  assert.equal(result.drift.length, 1);
  assert.equal(result.drift[0].intent, "tools-menu");
  assert.equal(result.drift[0].kind, "all-items-completed-intent-open");
});

test("check flags an intent closed over still-open items", () => {
  const { file } = sandbox(FIXTURE.replace("    status: in_progress\n", "    status: completed\n"));
  const result = check({ file });

  assert.equal(result.drift.length, 1);
  assert.equal(result.drift[0].kind, "intent-completed-over-open-items");
  assert.match(result.drift[0].detail, /menu-shell \(pending\), menu-wiring \(pending\)/);
});

test("check is silent on a consistent ledger", () => {
  const { file } = sandbox();
  const result = check({ file, intent: "already-shipped" });
  assert.deepEqual(result.drift, []);
});

// A ledger holds more than pending/completed. Real projects carry deliberately parked
// states (superseded, on_hold, awaiting-manual). Reporting those as drift is a false
// positive, and finalize step 1b blocks on a non-zero check, so noise here stalls closes.

test("check does not flag a superseded intent whose items are all completed", () => {
  const { file } = sandbox(`intents:
  - id: dropped
    title: "Replaced by another approach"
    status: superseded
    work_items:
      - id: item-1
        title: "Item"
        status: completed
        depends_on: []
`);
  assert.deepEqual(check({ file }).drift, []);
});

test("check does not flag a parked intent that is deliberately open", () => {
  for (const parked of ["on_hold", "awaiting-manual"]) {
    const { file } = sandbox(`intents:
  - id: parked
    title: "Parked"
    status: ${parked}
    work_items:
      - id: item-1
        title: "Item"
        status: completed
        depends_on: []
`);
    assert.deepEqual(check({ file }).drift, [], `${parked} must not read as drift`);
  }
});

test("check does not flag a completed intent whose remaining item is parked", () => {
  const { file } = sandbox(`intents:
  - id: shipped
    title: "Shipped, one item parked for a human"
    status: completed
    work_items:
      - id: item-1
        title: "Built"
        status: completed
        depends_on: []
      - id: item-2
        title: "Manual ops step"
        status: on_hold
        depends_on: []
`);
  assert.deepEqual(check({ file }).drift, []);
});

test("check still flags a genuinely open intent whose items are all done", () => {
  // The BOX. line keeps this fixture down to its own subject: one item, exit named.
  const { file } = sandbox(`intents:
  - id: stuck
    title: "The reported bug"
    status: in_progress
    comment: |
      BOX. in flight: the file is owned by another run.
    work_items:
      - id: item-1
        title: "Item"
        status: completed
        depends_on: []
`);
  const result = check({ file });
  assert.equal(result.drift.length, 1);
  assert.equal(result.drift[0].kind, "all-items-completed-intent-open");
});

// The test is the builder's context: a small change is built directly and anything larger is an
// intent. Every intent waiting to be claimed says on an INTENT. line what makes it more than one
// compact change, and a reason that only restates size or file count says nothing: two mechanisms
// and six files do not name the batch. The reason opens with the letter of the
// triage criterion that holds, and state-check-criterion.test.cjs holds that rule and its cutover.

const ONE_ITEM = `intents:
  - id: title-bar-ink
    title: "The mark takes the mood's ink"
    status: pending
    created: 2026-08-18
    depends_on_intents: []
    comment: |
      Captured 2026-08-18. One attribute in TitleBar.svelte plus a test.
    work_items:
      - id: ink-attr
        title: "Pass ink-bright instead of accent"
        kind: ui
        complexity: medium
        mode: autopilot
        status: pending
        depends_on: []
`;

// The same intent with its exit named. One added line is the whole difference.
const ONE_ITEM_BOXED = ONE_ITEM.replace(
  "      Captured 2026-08-18. One attribute in TitleBar.svelte plus a test.\n",
  "      Captured 2026-08-18. One attribute in TitleBar.svelte plus a test.\n" +
    "      BOX. (c) in flight: TitleBar.svelte cannot change before the-mood-ink/ink-attr lands\n"
);

test("check reports an intent waiting to be claimed with no reason line", () => {
  const { file } = sandbox(ONE_ITEM);
  const result = check({ file });

  assert.equal(result.drift.length, 1);
  assert.equal(result.drift[0].intent, "title-bar-ink");
  assert.equal(result.drift[0].kind, "intent-without-exception-reason");
});

test("check accepts a one-item intent that names its exit from the fix-now box", () => {
  const { file } = sandbox(ONE_ITEM_BOXED);
  assert.deepEqual(check({ file }).drift, []);
});

test("check accepts an INTENT line, the name the BOX line took on 2026-09-06", () => {
  const { file } = sandbox(ONE_ITEM_BOXED.replace("BOX. (c) in flight: TitleBar.svelte cannot change before the-mood-ink/ink-attr lands", "INTENT. (e) the change must not reach main before the full gate proves it whole"));
  assert.deepEqual(check({ file }).drift, []);
});

// The line is the reason, so the keyword on its own is the same postponement the
// check exists to catch: an entry that says INTENT. and nothing else names no exit.
test("check reports an INTENT line with nothing after it", () => {
  const { file } = sandbox(
    ONE_ITEM_BOXED.replace("BOX. (c) in flight: TitleBar.svelte cannot change before the-mood-ink/ink-attr lands", "INTENT.")
  );
  const result = check({ file });

  assert.equal(result.drift.length, 1);
  assert.equal(result.drift[0].kind, "intent-without-exception-reason");
  assert.match(result.drift[0].detail, /reason after it/);
});

test("check accepts an INTENT line that carries its reason", () => {
  const { file } = sandbox(
    ONE_ITEM_BOXED.replace(
      "BOX. (c) in flight: TitleBar.svelte cannot change before the-mood-ink/ink-attr lands",
      "INTENT. (e) one migration the gate must prove whole"
    )
  );
  assert.deepEqual(check({ file }).drift, []);
});

test("check accepts a BOX line written as a YAML comment", () => {
  const hashed = ONE_ITEM.replace(
    "      Captured 2026-08-18. One attribute in TitleBar.svelte plus a test.\n",
    "      Captured 2026-08-18. One attribute in TitleBar.svelte plus a test.\n" +
      "    # BOX. (c) in flight: TitleBar.svelte cannot change before the-mood-ink/ink-attr lands\n"
  );
  const { file } = sandbox(hashed);

  assert.deepEqual(check({ file }).drift, []);
});

test("check reports a quick-fixes.md beside the ledger as drift", () => {
  const { dir, file } = sandbox(ONE_ITEM_BOXED);
  writeFile(path.join(dir, "quick-fixes.md"), "# Quick fixes\n\n## parked\n\nstatus: open\n", "utf8");
  const result = check({ file });
  assert.equal(result.drift.length, 1);
  assert.equal(result.drift[0].kind, "quick-fixes-file-present");
  assert.match(result.drift[0].detail, /builder directly/);
});

test("check scoped to one intent still reports the parking file", () => {
  const { dir, file } = sandbox(ONE_ITEM_BOXED);
  writeFile(path.join(dir, "quick-fixes.md"), "# Quick fixes\n", "utf8");
  assert.equal(check({ file, intent: "title-bar-ink" }).drift[0].kind, "quick-fixes-file-present");
});

test("check does not report the intent it is scoped away from", () => {
  const finished = ONE_ITEM.replace("        status: pending\n", "        status: completed\n");
  const { file } = sandbox(FIXTURE.replace("runs:\n", finished.replace("intents:\n", "") + "runs:\n"));
  assert.deepEqual(check({ file, intent: "already-shipped" }).drift, []);
  assert.equal(check({ file, intent: "title-bar-ink" }).drift[0].kind, "all-items-completed-intent-open");
});

test("check does not ask a parked one-item intent for a BOX line", () => {
  // Parked is a resting place, not work in flight, so there is no exit to name.
  const { file } = sandbox(ONE_ITEM.replace(/^    status: pending$/m, "    status: on_hold"));
  assert.deepEqual(check({ file }).drift, []);
});

test("check asks a two-item intent for its reason too, since size is no reason", () => {
  const { file } = sandbox(`intents:
  - id: two-items
    title: "Two items"
    status: pending
    work_items:
      - id: item-1
        title: "First"
        status: pending
        depends_on: []
      - id: item-2
        title: "Second"
        status: pending
        depends_on: []
`);
  assert.equal(check({ file }).drift[0].kind, "intent-without-exception-reason");
});

test("check rejects a reason that only restates size or file count", () => {
  for (const reason of ["INTENT. (d) six files and two mechanisms", "INTENT. (c) past the item ceiling, about thirty builder rounds"]) {
    const { file } = sandbox(ONE_ITEM_BOXED.replace("BOX. (c) in flight: TitleBar.svelte cannot change before the-mood-ink/ink-attr lands", reason));
    const drift = check({ file }).drift;
    assert.equal(drift.length, 1, `"${reason}" is size, not an exception`);
    assert.match(drift[0].detail, /only restates size/);
  }
});

test("check accepts a reason that names what one builder could not do", () => {
  const { file } = sandbox(ONE_ITEM_BOXED.replace(
    "BOX. (c) in flight: TitleBar.svelte cannot change before the-mood-ink/ink-attr lands",
    "INTENT. (e) a persisted format migration the cheap checks cannot prove piecemeal"
  ));
  assert.deepEqual(check({ file }).drift, []);
});

test("check leaves an intent a run already holds alone", () => {
  // The reason is a capture-time gate. An intent in flight is being built, and reporting it
  // now would only block its own close.
  const { file } = sandbox(ONE_ITEM.replace("    status: pending", "    status: in_progress"));
  assert.deepEqual(check({ file }).drift, []);
});

test("close-intent still refuses over a parked item", () => {
  const { file } = sandbox(`intents:
  - id: parked-item
    title: "Has a parked item"
    status: in_progress
    work_items:
      - id: item-1
        title: "Parked"
        status: on_hold
        depends_on: []
`);
  assert.throws(
    () => closeIntent({ file, intent: "parked-item", now: NOW }),
    (error) => error.code === "ITEMS_OUTSTANDING" && /item-1 \(on_hold\)/.test(error.message)
  );
});

// --- the halt notes a resume starts from -----------------------------------

const NOTES = ".specs-inferno/halt-notes";

/** `state-transition.cjs check` as a session runs it, from the primary checkout unless `cwd` names another tree. */
function checked(fixture, args, cwd = fixture.root) {
  const result = spawnSync(process.execPath, [path.join(__dirname, "state-transition.cjs"), "check", ...args], {
    cwd, encoding: "utf8", env: { ...process.env, XDG_CACHE_HOME: fixture.cache },
  });
  return { code: result.status, out: result.stdout, err: result.stderr };
}

/** Alpha halted in its worktree: the intent's own note and one builder's, neither committed. */
function halted(options) {
  const fixture = repo(options);
  const { tree } = opened(fixture);
  write(tree, `${NOTES}/_intent-alpha.md`, "frontier: a-one\n");
  write(tree, `${NOTES}/a-one.md`, "half done\n");
  return { fixture, tree };
}

test("check takes a halted intent's notes out of its worktree, so its review and its gate meet no dirt", () => {
  const { fixture, tree } = halted();
  run(fixture, ["select"]);
  assert.equal(fs.readdirSync(path.join(tree, NOTES)).length, 2, "select reads the ledger of a recovery and moves nothing");

  const result = checked(fixture, ["--intent", "alpha", "--json"]);

  assert.equal(result.code, 0, result.out + result.err);
  const { notes } = JSON.parse(result.out);
  assert.deepEqual(notes.map((file) => [path.basename(file), fs.readFileSync(file, "utf8")]),
    [["_intent-alpha.md", "frontier: a-one\n"], ["a-one.md", "half done\n"]]);
  const kept = path.resolve(tree, git(tree, ["rev-parse", "--git-path", "inferno-halt-notes"]).trim());
  assert.ok(notes.every((file) => file.startsWith(`${kept}${path.sep}`)), notes.join(", "));
  assert.equal(git(tree, ["status", "--porcelain"]), "");
  assert.equal(run(fixture, ["review", "--tree", tree]).code, 3, "the intent review is owed, and no dirt stops it");
  const gate = run(fixture, ["gate", "--tree", tree]);
  assert.equal(gate.code, 0, gate.out + gate.err);
  assert.doesNotMatch(checked(fixture, ["--intent", "alpha"]).out, /halt note/, "the next resume finds no older halt");
});

test("check takes the notes of the ledger's own tree too and prints each new path, whatever the drift says", () => {
  const { fixture, tree } = halted();
  const state = path.join(tree, ".specs-inferno/state.yaml");
  writeFile(state, fs.readFileSync(state, "utf8").replace(/status: pending/g, "status: completed"));
  write(fixture.root, `${NOTES}/_intent-alpha.md`, "written in the primary checkout\n");
  const clean = checked(fixture, ["--intent", "alpha"]);
  assert.equal(clean.code, 0, clean.out + clean.err);
  const paths = [...clean.out.matchAll(/^halt note, out of the tree now: (.+)$/gm)].map((match) => fs.readFileSync(match[1], "utf8"));
  assert.deepEqual(paths, ["written in the primary checkout\n", "frontier: a-one\n", "half done\n"]);

  write(tree, `${NOTES}/a-two.md`, "a later halt\n");
  const drifted = checked(fixture, ["--intent", "alpha"], tree);
  assert.equal(drifted.code, 1, drifted.out + drifted.err);
  assert.match(drifted.out, /^DRIFT alpha: .*\nhalt note, out of the tree now: .*a-two\.md$/m);
});

test("check leaves the notes of another intent and moves none without --intent, and two halts in one second keep both notes", () => {
  const { fixture, tree } = halted();
  write(tree, `${NOTES}/_intent-beta.md`, "beta\n");
  write(tree, `${NOTES}/b-one.md`, "beta's builder\n");
  assert.equal(JSON.parse(checked(fixture, ["--json"], tree).out).notes.length, 0);
  // Another intent's builder may work on an item of the same name, in a worktree of its own.
  const other = path.join(fixture.dir, "other");
  git(fixture.root, ["worktree", "add", "-q", other, "-b", "inferno-intent/alpha-two-20261202T000000Z"]);
  write(other, `${NOTES}/a-one.md`, "alpha-two's builder\n");
  const now = ["--now", "2026-12-02T12:00:00Z", "--json"];
  const [first] = JSON.parse(checked(fixture, ["--intent", "alpha", ...now]).out).notes;
  assert.match(first, /\/inferno-halt-notes\/20261202T120000Z\/_intent-alpha\.md$/);
  assert.deepEqual(fs.readdirSync(path.join(tree, NOTES)).sort(), ["_intent-beta.md", "b-one.md"]);
  assert.ok(fs.existsSync(path.join(other, NOTES, "a-one.md")));

  write(tree, `${NOTES}/_intent-alpha.md`, "halted again\n");
  const [second] = JSON.parse(checked(fixture, ["--intent", "alpha", ...now]).out).notes;
  assert.deepEqual([first, second].map((file) => fs.readFileSync(file, "utf8")), ["frontier: a-one\n", "halted again\n"]);
  // The gate names the intent whose notes are left, with a call that takes them out of this tree.
  const gate = run(fixture, ["gate", "--tree", tree]);
  assert.equal(gate.code, 2, gate.out + gate.err);
  const [, call] = /run state-transition\.cjs check (.+?), then this command again/.exec(gate.err);
  assert.equal(call, `--intent beta --tree ${tree}`);
  assert.equal(checked(fixture, call.split(" ")).code, 1, "beta names no triage criterion, and its notes go all the same");
  assert.equal(git(tree, ["status", "--porcelain"]), "");
});

test("check outside a git repository leaves the notes where they are", () => {
  const { dir, file } = sandbox();
  fs.mkdirSync(path.join(dir, "halt-notes"));
  writeFile(path.join(dir, "halt-notes", "menu-shell.md"), "half done\n");
  const result = checked({ root: dir, cache: path.join(dir, "cache") }, ["--intent", "tools-menu", "--file", file, "--json"]);
  assert.deepEqual(JSON.parse(result.out).notes, []);
  assert.ok(fs.existsSync(path.join(dir, "halt-notes", "menu-shell.md")));
});
