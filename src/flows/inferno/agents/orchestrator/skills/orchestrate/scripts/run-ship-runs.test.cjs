const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { CONFIG, closed, git, repo, run, write } = require("./run-fixture.cjs");
const { intentReviewed } = require("./review-fixture.cjs");
const { writeFile } = require("./test-write.cjs");
const lib = require("./run-lib.cjs");
const busy = require("./run-busy.cjs");
const slot = require("./run-slot.cjs");
const { answerFold, beforeFold } = require("./run-ship-runs.cjs");

// verification.ship_runs names the paths whose fold ship answers itself. A base that moved by only
// such paths since the gate used to cost a whole gate round, since the fold moves the proof of every
// command that reads the whole tree. Ship now runs what that fold left without a proof, on the
// folded tree and before the merge. No command reads less: a red still stops the merge.

const SCAN = "node scan.cjs";
const SCOPED = "node scoped.cjs";
const OUTSIDE = 'review:\n  outside: ["kb/**"]\n';

/** A finalize command that logs its name and folder beside the tree, then does what the mode file outside the tree says. */
const command = (fixture, name) => `const fs = require("node:fs");
const { execFileSync, spawnSync } = require("node:child_process");
const { writeFile } = require(${JSON.stringify(require.resolve("./test-write.cjs"))});
fs.appendFileSync(${JSON.stringify(fixture.runs)}, "${name} " + process.cwd() + "\\n");
const mode = fs.existsSync(${JSON.stringify(fixture.mode)}) ? fs.readFileSync(${JSON.stringify(fixture.mode)}, "utf8") : "";
const commit = (cwd, file) => {
  writeFile(cwd + "/" + file, "late\\n");
  execFileSync("git", ["add", file], { cwd });
  execFileSync("git", ["commit", "-qm", "late " + file], { cwd });
};
const fails = { "${name} red": "a secret in kb", "${name} refused": "the wrapper refused" }[mode];
if (fails) { writeFile("report.txt", "left behind\\n"); console.log(fails); process.exit(1); }
if (mode === "${name} moves the base") commit(${JSON.stringify(fixture.root)}, "kb/late.md");
if (mode === "${name} sees a push") {
  const other = ${JSON.stringify(path.join(fixture.dir, "other"))};
  execFileSync("git", ["clone", "-q", "-b", "main", ${JSON.stringify(fixture.remote)}, other]);
  for (const [key, value] of [["user.email", "test@example.com"], ["user.name", "Test"]]) execFileSync("git", ["config", key, value], { cwd: other });
  commit(other, "kb/late.md");
  execFileSync("git", ["push", "-q", "origin", "main"], { cwd: other });
}
if (mode === "${name} commits here") commit(process.cwd(), "src/late.ts");
if (mode.startsWith("${name} mutates")) {
  const call = ["mutate", "--tree", process.cwd(), "--file", "src/a.ts", "--line", "1", "--replace", "export const a = 8;", "--test", "true"];
  const { status, stdout, stderr } = spawnSync(process.execPath, [${JSON.stringify(require.resolve("./run.cjs"))}, ...call], { encoding: "utf8" });
  writeFile(${JSON.stringify(path.join(fixture.dir, "mutate"))}, status + " " + stdout + stderr);
  if (mode.endsWith("fails")) process.exit(1);
}
`;

/**
 * A repo whose main carries an unscoped finalize command and one that reads only src/, with
 * `ship_runs` naming kb/ and the intent review held through a fold of kb/. `verification` adds
 * lines to that section, `review` replaces the review section, `key` the ship_runs line.
 */
function hosted({ verification = "", review = OUTSIDE, key = '  ship_runs: ["kb/**"]\n', scoped = "src/**" } = {}) {
  const config = review + CONFIG.replace("    - echo always\n    - echo scoped\n", `    - ${SCAN}\n    - ${SCOPED}\n`)
    .replace('"echo scoped": ["docs/**"]', `"${SCOPED}": ["${scoped}"]`)
    .replace("verification:\n", () => `verification:\n${key}${verification}`);
  const fixture = repo({ config });
  fixture.mode = path.join(fixture.dir, "mode");
  fixture.runs = path.join(fixture.dir, "runs");
  write(fixture.root, "scan.cjs", command(fixture, "scan"));
  write(fixture.root, "scoped.cjs", command(fixture, "scoped"));
  write(fixture.root, "kb/page.md", "a page about gift cards and how the shop sells them\n");
  landed(fixture, "the checks");
  return fixture;
}

/** Commit what the primary checkout holds on main, and push it. */
function landed(fixture, message) {
  git(fixture.root, ["add", "-A"]);
  git(fixture.root, ["commit", "-qm", message]);
  git(fixture.root, ["push", "-q", "origin", "main"]);
}

/** A commit on main that touches only `rel`. */
function baseCommits(fixture, rel) {
  write(fixture.root, rel, `${rel} on main\n`);
  landed(fixture, `main changed ${rel}`);
}

/** Alpha closed, with an intent review recorded under the fixture's own config. */
function reviewed(fixture) {
  const made = closed(fixture);
  intentReviewed(made.tree, "alpha", "verdict: clean\n", lib.readConfig(made.tree));
  return made;
}

/** Alpha closed, reviewed and gated green; the runs log starts empty after it. */
function gated(options) {
  const fixture = hosted(options);
  const made = reviewed(fixture);
  fixture.tree = made.tree;
  const gate = run(fixture, ["gate", "--tree", made.tree]);
  assert.equal(gate.code, 0, gate.out + gate.err);
  assert.deepEqual(ranSince(fixture), [`scan ${fs.realpathSync(made.tree)}`, `scoped ${fs.realpathSync(made.tree)}`]);
  return { fixture, ...made };
}

/** What the finalize commands logged since the last call of this. */
function ranSince(fixture) {
  const text = fs.existsSync(fixture.runs) ? fs.readFileSync(fixture.runs, "utf8") : "";
  fs.rmSync(fixture.runs, { force: true });
  if (fixture.tree) fs.rmSync(path.join(fixture.tree, "report.txt"), { force: true });
  return text.split("\n").filter(Boolean);
}

const ship = (fixture, tree) => run(fixture, ["ship", "alpha", "--tree", tree]);
const main = (fixture) => git(fixture.root, ["rev-parse", "main"]).trim();

/** The green proofs of the unscoped command in the cache. */
function scanProofs(fixture) {
  const dir = path.join(fixture.cache, "specsmd-inferno", "app", "green-commands");
  return fs.readdirSync(dir).filter((name) => !name.includes("."))
    .map((name) => JSON.parse(fs.readFileSync(path.join(dir, name), "utf8"))).filter((record) => record.command === SCAN);
}

/** Ship ends owing the gate, and the review only when `review` says so: exit 3, nothing merged, the worktree and main as they stood. */
function owesGate(fixture, tree, before, review = false) {
  const result = ship(fixture, tree);
  assert.equal(result.code, 3, result.out + result.err);
  assert.equal(result.out.includes("intent review owed"), review, result.out);
  assert.match(result.out, /^run gate first$/m);
  assert.equal(main(fixture), before, "main stands where it was");
  assert.equal(fs.existsSync(tree), true);
  return result;
}

test("ship runs the one command a fold of ship_runs paths left without a proof, mints its proof and merges", () => {
  const { fixture, tree, branch } = gated();
  // A name git quotes in a plain listing is still read as the path it is.
  baseCommits(fixture, "kb/caf\u00e9 notes.md");
  const at = fs.realpathSync(tree);
  assert.equal(scanProofs(fixture).length, 1);

  const result = ship(fixture, tree);

  assert.equal(result.code, 0, result.out + result.err);
  assert.deepEqual(ranSince(fixture), [`scan ${at}`], "the scan once, in the tree; the scoped command's proof holds");
  assert.match(result.out, new RegExp(`^PASS \\d+s ${SCAN}$`, "m"));
  assert.match(result.out, /^shipped$/m);
  assert.equal(fs.existsSync(slot.slotPath(fixture.root)), false, "no merge slot, no ticket");
  assert.match(git(fixture.root, ["log", "-1", "--pretty=%s"]), new RegExp(`Merge branch '${branch}'`));
  assert.equal(new Set(scanProofs(fixture).map((record) => record.hash)).size, 2, "the gate's proof and the one ship minted");
  assert.equal(git(fixture.root, ["rev-parse", "main"]), git(fixture.root, ["rev-parse", "origin/main"]));
});

const LEDGER = ".specs-inferno/state.yaml";

/** Alpha gated green while its ledger is still open, then closed and archived, the order the orchestrator's steps have; SCOPED reads the ledger. */
function closedAfterGate(options) {
  const fixture = hosted({ scoped: LEDGER, ...options });
  const made = closed(fixture, ({ tree }) => {
    intentReviewed(tree, "alpha", "verdict: clean\n", lib.readConfig(tree));
    fixture.tree = tree;
    const gate = run(fixture, ["gate", "--tree", tree]);
    assert.equal(gate.code, 0, gate.out + gate.err);
  });
  ranSince(fixture);
  return { fixture, ...made };
}

/** The commands a ship would hold for moved by the close, read from the cache the fixture's own runs wrote to. */
function movedByClose(fixture, tree) {
  const home = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = fixture.cache;
  try {
    return beforeFold(tree).closed.commands;
  } finally {
    if (home === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = home;
  }
}

test("ship runs the command that reads the ledger after the intent's own close, which comes behind the gate", () => {
  const { fixture, tree } = closedAfterGate();
  const at = fs.realpathSync(tree);

  const result = ship(fixture, tree);

  assert.equal(result.code, 0, result.out + result.err);
  assert.deepEqual(ranSince(fixture), [`scoped ${at}`], "that one alone, on the closed tree");
  assert.match(result.out, new RegExp(`^the close changed the ledger after the gate, and ${SCOPED} reads it, so ship ran what that left without a proof:$`, "m"));
  assert.match(result.out, /^shipped$/m);
});

test("a red on the closed ledger merges nothing, and no later ship runs it again", () => {
  const { fixture, tree } = closedAfterGate();
  const before = main(fixture);
  writeFile(fixture.mode, "scoped red");
  assert.match(owesGate(fixture, tree, before).out, new RegExp(`^FAIL \\d+s ${SCOPED} -> \\S+\\.log$`, "m"));
  assert.equal(ranSince(fixture).length, 1);

  writeFile(fixture.mode, "");
  owesGate(fixture, tree, before);
  assert.deepEqual(ranSince(fixture), [], "a rerun of a red is a gate's, which asks for its cause");
});

test("the close and a fold of ship_runs paths are answered in one ship, and any other change behind the gate is the gate's", () => {
  const both = closedAfterGate();
  baseCommits(both.fixture, "kb/note.md");
  const shipped = ship(both.fixture, both.tree);
  assert.equal(shipped.code, 0, shipped.out + shipped.err);
  assert.deepEqual(ranSince(both.fixture).map((line) => line.split(" ")[0]), ["scan", "scoped"]);

  const edited = closedAfterGate();
  assert.deepEqual(movedByClose(edited.fixture, edited.tree), [SCOPED]);
  write(edited.tree, "kb/own.md", "a page of this branch, behind its close\n");
  git(edited.tree, ["add", "-A"]);
  git(edited.tree, ["commit", "-qm", "an edit behind the close"]);
  assert.deepEqual(movedByClose(edited.fixture, edited.tree), [], "the close is not what moved them now");
  owesGate(edited.fixture, edited.tree, main(edited.fixture), true);
  assert.deepEqual(ranSince(edited.fixture), []);

  const without = closedAfterGate({ key: "" });
  owesGate(without.fixture, without.tree, main(without.fixture));
  assert.deepEqual(ranSince(without.fixture), [], "a host without the key runs nothing at its ship");
});

test("a command no gate proved before the close is the gate's", () => {
  const fixture = hosted({ scoped: LEDGER });
  const { tree } = reviewed(fixture);
  owesGate(fixture, tree, main(fixture));
  assert.deepEqual(ranSince(fixture), []);
});

test("without the key the same fold owes the gate and ship runs nothing", () => {
  const { fixture, tree } = gated({ key: "" });
  assert.equal(beforeFold(tree), null, "nor does it read a proof before the fold");
  baseCommits(fixture, "kb/note.md");
  owesGate(fixture, tree, main(fixture));
  assert.deepEqual(ranSince(fixture), []);
});

test("a red command ends ship at once with exit 3 and no merge, and the gate after it asks for the rerun's cause", () => {
  // Both commands read kb/ here, and the one after the red does not run.
  const { fixture, tree } = gated({ scoped: "kb/**" });
  baseCommits(fixture, "kb/note.md");
  const before = main(fixture);
  writeFile(fixture.mode, "scan red");
  const red = owesGate(fixture, tree, before);
  assert.match(red.out, new RegExp(`^FAIL \\d+s ${SCAN} -> \\S+\\.log$`, "m"));
  assert.match(red.out, /^a secret in kb$/m);
  assert.match(red.out, /gate the same code again with its cause: /);
  assert.deepEqual(ranSince(fixture), [`scan ${fs.realpathSync(tree)}`]);

  // The fold is in, so a second ship brings in nothing: the rerun is a gate's, also when the command would pass now.
  writeFile(fixture.mode, "");
  owesGate(fixture, tree, before);
  assert.deepEqual(ranSince(fixture), []);

  const gate = run(fixture, ["gate", "--tree", tree]);
  assert.equal(gate.code, 0, gate.out + gate.err);
  assert.match(gate.out, new RegExp(`^no --cause on a rerun of the red ${SCAN} on unchanged code`, "m"));
});

test("a command with no proof before the fold is the gate's: a red is not run again by a newer fold, nor is a tree no gate passed", () => {
  const { fixture, tree } = gated();
  baseCommits(fixture, "kb/note.md");
  writeFile(fixture.mode, "scan red");
  owesGate(fixture, tree, main(fixture));
  ranSince(fixture);
  writeFile(fixture.mode, "");
  baseCommits(fixture, "kb/other.md");
  owesGate(fixture, tree, main(fixture));
  assert.deepEqual(ranSince(fixture), []);

  const fresh = hosted();
  const { tree: ungated } = reviewed(fresh);
  baseCommits(fresh, "kb/note.md");
  owesGate(fresh, ungated, main(fresh));
  assert.deepEqual(ranSince(fresh), []);
});

test("a fold that also brought in another path exits 3 as before and runs nothing", () => {
  const { fixture, tree } = gated({ review: 'review:\n  outside: ["**"]\n' });
  write(fixture.root, "src/x.ts", "export const x = 1;\n");
  baseCommits(fixture, "kb/note.md");
  owesGate(fixture, tree, main(fixture));
  assert.deepEqual(ranSince(fixture), []);
});

test("a fold that brought in no path is the gate's, also when it moved the merge base a command reads", () => {
  const { fixture, tree } = gated({ verification: `  base_scoped: ["${SCAN}"]\n` });
  git(fixture.root, ["commit", "-q", "--allow-empty", "-m", "an empty commit"]);
  git(fixture.root, ["push", "-q", "origin", "main"]);
  owesGate(fixture, tree, main(fixture));
  assert.deepEqual(ranSince(fixture), []);
});

test("a page moved into ship_runs names both its paths, so ship runs nothing", () => {
  const { fixture, tree } = gated({ review: 'review:\n  outside: ["**"]\n' });
  // With renames detected only the new path would be named.
  git(fixture.root, ["mv", "docs/b.md", "kb/b.md"]);
  landed(fixture, "a page moves");
  owesGate(fixture, tree, main(fixture));
  assert.deepEqual(ranSince(fixture), []);
});

/** Another intent claimed on main: a commit of the ledger alone, or one with `rel` beside it. */
function baseClaims(fixture, rel) {
  const state = ".specs-inferno/state.yaml";
  write(fixture.root, state, `${fs.readFileSync(path.join(fixture.root, state), "utf8").trimEnd()}
  - id: delta
    title: "Delta"
    status: in_progress
    depends_on_intents: []
    work_items: []
`);
  if (rel) write(fixture.root, rel, `${rel} on main\n`);
  landed(fixture, "another intent claimed");
}

test("a ledger path no check names is left out of the fold: a page beside another intent's claim ships as either does alone", () => {
  // The lane's glob matches the ledger file too, and its proof never reads one: only a glob inside .specs-inferno/ takes it there.
  const lane = '  windows:\n    command: node lane.cjs\n    scope: ["src/**", "**/*.yaml"]\n';
  for (const [verification, rel, ran] of [["", "kb/note.md", 1], [lane, "kb/note.md", 1], ["", null, 0]]) {
    const { fixture, tree } = gated({ verification });
    baseClaims(fixture, rel);
    const result = ship(fixture, tree);
    assert.equal(result.code, 0, result.out + result.err);
    assert.match(result.out, /^shipped$/m);
    assert.equal(ranSince(fixture).length, ran);
    assert.equal(result.out.includes("no path a check reads but those of verification.ship_runs"), ran === 1, result.out);
  }
});

test("a ledger path a check or a lane names is read, so its fold is the gate's until ship_runs covers it", () => {
  const STATE_FILE = ".specs-inferno/state.yaml";
  const lane = `  windows:\n    command: node lane.cjs\n    scope: ["src/**", "${STATE_FILE}"]\n`;
  const both = `  ship_runs: ["kb/**", "${STATE_FILE}"]\n`;
  for (const options of [{ scoped: STATE_FILE }, { verification: lane }]) {
    const { fixture, tree } = gated(options);
    baseClaims(fixture, "kb/note.md");
    const owed = owesGate(fixture, tree, main(fixture));
    assert.doesNotMatch(owed.out, /so ship ran/);
    assert.deepEqual(ranSince(fixture), []);
  }

  const covered = gated({ scoped: STATE_FILE, key: both });
  baseClaims(covered.fixture, "kb/note.md");
  const shipped = ship(covered.fixture, covered.tree);
  assert.equal(shipped.code, 0, shipped.out + shipped.err);
  assert.equal(ranSince(covered.fixture).length, 2, "the scan and the command that reads the ledger file");

  // Covered or not, a lane that reads it is walked by a gate.
  const walked = gated({ verification: lane, key: both });
  baseClaims(walked.fixture, "kb/note.md");
  assert.match(owesGate(walked.fixture, walked.tree, main(walked.fixture)).out, /the fold changed what the windows lane reads, so ship ran nothing/);
  assert.deepEqual(ranSince(walked.fixture), []);
});

test("the ledger alone is no fold ship answers, and a rule file under .specs-inferno/standards/ is product", () => {
  const moved = gated({ verification: `  base_scoped: ["${SCAN}"]\n` });
  baseClaims(moved.fixture);
  owesGate(moved.fixture, moved.tree, main(moved.fixture));
  assert.deepEqual(ranSince(moved.fixture), []);

  const ruled = gated({ review: 'review:\n  outside: ["**"]\n' });
  write(ruled.fixture.root, "kb/note.md", "a note\n");
  baseCommits(ruled.fixture, ".specs-inferno/standards/rules.md");
  owesGate(ruled.fixture, ruled.tree, main(ruled.fixture));
  assert.deepEqual(ranSince(ruled.fixture), []);
});

test("a review the fold leaves owed is no ship's to answer", () => {
  const { fixture, tree } = gated({ review: "" });
  baseCommits(fixture, "kb/note.md");
  owesGate(fixture, tree, main(fixture), true);
  assert.deepEqual(ranSince(fixture), []);
});

test("a fold into the scope of a lane the branch touched is the gate's, since green does not read the Windows lane", () => {
  const lane = (scope) => `  windows:\n    command: node lane.cjs\n    scope: ${JSON.stringify(scope)}\n`;
  const read = gated({ verification: lane(["src/**", "kb/**"]) });
  baseCommits(read.fixture, "kb/note.md");
  const owed = owesGate(read.fixture, read.tree, main(read.fixture));
  assert.match(owed.out, /the fold changed what the windows lane reads/);
  assert.deepEqual(ranSince(read.fixture), []);

  // One whose scope the fold did not reach holds, and so does one the branch never touched.
  for (const scope of [["src/**"], ["kb/**"]]) {
    const { fixture, tree } = gated({ verification: lane(scope) });
    baseCommits(fixture, "kb/note.md");
    const shipped = ship(fixture, tree);
    assert.equal(shipped.code, 0, shipped.out + shipped.err);
  }
});

test("a command the host's wrapper refuses twice ends ship with exit 3 and no merge", () => {
  const { fixture, tree } = gated({ verification: "  refused: '^the wrapper refused$'\n" });
  baseCommits(fixture, "kb/note.md");
  writeFile(fixture.mode, "scan refused");
  const result = owesGate(fixture, tree, main(fixture));
  assert.equal(ranSince(fixture).length, 2, "once more, as in the gate");
  assert.match(result.out, new RegExp(`^NO VERDICT ${SCAN} -> `, "m"));
  assert.match(result.out, /1 of 1 finalize check\(s\) got no verdict/);
  // No verdict is no red: the next gate is no rerun.
  writeFile(fixture.mode, "");
  const gate = run(fixture, ["gate", "--tree", tree]);
  assert.equal(gate.code, 0, gate.out + gate.err);
  assert.doesNotMatch(gate.out, /rerun of the red/);
});

for (const how of ["moves the base", "sees a push"]) {
  test(`a base that moved while the commands ran is folded and answered by the next ship, never merged unread: the scan ${how}`, () => {
    const { fixture, tree, branch } = gated();
    baseCommits(fixture, "kb/note.md");
    writeFile(fixture.mode, `scan ${how}`);
    const result = ship(fixture, tree);
    assert.equal(result.code, 3, result.out + result.err);
    assert.match(result.out, /main moved while ship ran them, so nothing is merged: run ship again/);
    assert.doesNotMatch(result.out, /run gate first/);
    assert.equal(git(fixture.root, ["log", "--merges", "--pretty=%s", "main"]), "");
    assert.equal(ranSince(fixture).length, 1);

    writeFile(fixture.mode, "");
    const again = ship(fixture, tree);
    assert.equal(again.code, 0, again.out + again.err);
    assert.equal(ranSince(fixture).length, 1);
    assert.match(git(fixture.root, ["log", "-1", "--pretty=%s"]), new RegExp(`Merge branch '${branch}'`));
  });
}

test("a host without a remote ships the same fold", () => {
  const { fixture, tree } = gated();
  git(fixture.root, ["remote", "remove", "origin"]);
  write(fixture.root, "kb/note.md", "a note\n");
  git(fixture.root, ["add", "-A"]);
  git(fixture.root, ["commit", "-qm", "main changed kb"]);
  const result = ship(fixture, tree);
  assert.equal(result.code, 0, result.out + result.err);
  assert.equal(ranSince(fixture).length, 1);
});

test("ship reads green again after the commands: one that changed the tree another had read stops the merge", () => {
  const { fixture, tree } = gated({ scoped: "kb/**" });
  baseCommits(fixture, "kb/note.md");
  writeFile(fixture.mode, "scoped commits here");
  const before = main(fixture);
  const result = run(fixture, ["ship", "alpha", "--tree", tree, "--json"]);
  assert.equal(result.code, 3, result.out + result.err);
  assert.deepEqual(JSON.parse(result.out).results.map((entry) => [entry.command, entry.result]), [[SCAN, "pass"], [SCOPED, "pass"]]);
  assert.equal(main(fixture), before);
  assert.equal(ranSince(fixture).length, 2, "both passed, and the scan read a tree without the late file");
});

test("ship marks the tree while it runs the commands, so a mutate started then plants nothing, and takes the mark away on a green and on a red", () => {
  for (const [mode, code] of [["scan mutates", 0], ["scan mutates and fails", 3]]) {
    const { fixture, tree, branch } = gated();
    baseCommits(fixture, "kb/note.md");
    writeFile(fixture.mode, mode);
    const result = ship(fixture, tree);
    assert.equal(result.code, code, result.out + result.err);
    assert.match(fs.readFileSync(path.join(fixture.dir, "mutate"), "utf8"),
      /^2 ERROR \[TREE_BUSY\] a ship \(pid \d+, started \S+\) reads this tree now, .* so nothing was planted: wait until that process has ended, then run this again$/m);
    const left = fs.readdirSync(path.join(fixture.cache, "specsmd-inferno", "app", branch));
    assert.ok(left.some((name) => name.startsWith("ship-")), "the folder ship wrote its logs in");
    assert.deepEqual(left.filter((name) => /-run-\d+\.json$/.test(name)), []);
  }
  assert.deepEqual(busy.KEEPS_OUT.ship, ["record", "mutate"]);
});

test("a record that runs keeps ship out before the fold, and one that starts during it before a command runs, with no mark left", (t) => {
  const { fixture, tree, branch } = gated();
  baseCommits(fixture, "kb/note.md");
  const dir = path.join(fixture.cache, "specsmd-inferno", "app", branch);
  const job = path.join(dir, "review-item-a-one-job.json");
  const record = spawn(process.execPath, ["-e", "setTimeout(() => {}, 120000)", require.resolve("./run.cjs")], { stdio: "ignore" });
  t.after(() => record.kill());
  const starts = () => writeFile(job, JSON.stringify({ pid: record.pid, item: "a-one", started: "just now" }));
  const stood = [main(fixture), git(tree, ["rev-parse", "HEAD"])];
  starts();
  const refused = ship(fixture, tree);
  assert.equal(refused.code, 2, refused.out + refused.err);
  assert.match(refused.err, /^ERROR \[RECORD_RUNNING\] a record of item a-one is running in this tree \(pid \d+, started just now\); wait for it: /m);
  assert.deepEqual([main(fixture), git(tree, ["rev-parse", "HEAD"])], stood, "the base is not folded, so the ship after the record answers it");

  const cache = process.env.XDG_CACHE_HOME;
  t.after(() => (cache === undefined ? delete process.env.XDG_CACHE_HOME : Object.assign(process.env, { XDG_CACHE_HOME: cache })));
  process.env.XDG_CACHE_HOME = fixture.cache;
  fs.rmSync(job);
  const before = beforeFold(tree);
  git(tree, ["merge", "-q", "--no-edit", "main"]);
  starts();
  assert.throws(() => answerFold("main", { tree, intent: "alpha" }, before), { code: "RECORD_RUNNING" });
  assert.deepEqual(ranSince(fixture), []);
  assert.deepEqual(fs.readdirSync(dir).filter((name) => /-run-\d+\.json$/.test(name)), []);
});

test("with the merge slot on ship runs them only at its head, and a red gives the ticket up", () => {
  const { fixture, tree, branch } = gated({ verification: "  merge_slot: true\n" });
  const holders = () => slot.queue(fixture.root).tickets.map((ticket) => ticket.holder);
  baseCommits(fixture, "kb/note.md");
  slot.take(fixture.root, { holder: "another-intent" });
  const behind = owesGate(fixture, tree, main(fixture));
  assert.match(behind.out, /queued behind another-intent \(1 ahead\), so ship ran nothing/);
  assert.deepEqual(ranSince(fixture), []);
  slot.release(fixture.root, "another-intent");

  // The gate's fixture would record the review with no config, which a fold of kb/ voids.
  intentReviewed(tree, "alpha", "verdict: clean\n", lib.readConfig(tree));
  const gate = run(fixture, ["gate", "--tree", tree]);
  assert.equal(gate.code, 0, gate.out + gate.err);
  ranSince(fixture);
  assert.deepEqual(holders(), [branch]);
  baseCommits(fixture, "kb/other.md");
  slot.release(fixture.root, branch);
  slot.take(fixture.root, { holder: "gone-intent" }, Date.now() - 2 * slot.IDLE_MS);
  writeFile(fixture.mode, "scan red");
  const red = owesGate(fixture, tree, main(fixture));
  assert.match(red.out, /^evicted gone-intent: /m);
  assert.equal(ranSince(fixture).length, 1);
  assert.deepEqual(holders(), []);
});

test("verification.ship_runs is a list of globs, refused as BAD_CONFIG otherwise, and a --config file inherits it", () => {
  const fixture = hosted();
  write(fixture.root, ".specs-inferno/config.codex.yaml", "delivery:\n  base_branch: main\n");
  assert.deepEqual(lib.readConfig(fixture.root, ".specs-inferno/config.codex.yaml").verification.ship_runs, ["kb/**"]);
  for (const bad of ['"kb/**"', '["kb/**", " "]', "[]"]) {
    write(fixture.root, ".specs-inferno/config.bad.yaml", `verification:\n  ship_runs: ${bad}\n`);
    assert.throws(() => lib.readConfig(fixture.root, ".specs-inferno/config.bad.yaml"),
      (error) => error.code === "BAD_CONFIG" && /verification\.ship_runs in \S+config\.bad\.yaml must be a list of path globs/.test(error.message), bad);
  }
});
