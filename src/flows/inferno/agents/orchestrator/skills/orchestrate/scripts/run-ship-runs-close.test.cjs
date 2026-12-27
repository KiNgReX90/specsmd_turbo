const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { closed, git, run, write } = require("./run-fixture.cjs");
const { intentReviewed } = require("./review-fixture.cjs");
const { writeFile } = require("./test-write.cjs");
const lib = require("./run-lib.cjs");
const proofs = require("./run-proofs.cjs");
const slot = require("./run-slot.cjs");
const { beforeFold } = require("./run-ship-runs.cjs");
const { SCAN, SCOPED, baseClaims, baseCommits, hosted, main, owesGate, ranSince, reviewed, ship } = require("./run-ship-runs-fixture.cjs");

// The close of an intent comes behind its gate and writes the ledger, so a finalize command whose scope names the ledger
// has no proof of the closed tree. With verification.ship_runs ship runs that command itself, before the merge.

const LEDGER = ".specs-inferno/state.yaml";

/**
 * Alpha gated green while its ledger is still open, then closed and archived, the order the orchestrator's steps have; SCOPED reads
 * the ledger. `walks` walks the lanes too, and is the exit that gate --wait then ends with.
 */
function closedAfterGate({ walks = null, ...options } = {}) {
  const fixture = hosted({ scoped: LEDGER, ...options });
  const made = closed(fixture, ({ tree }) => {
    intentReviewed(tree, "alpha", "verdict: clean\n", lib.readConfig(tree));
    fixture.tree = tree;
    const gate = run(fixture, ["gate", "--tree", tree]);
    assert.equal(gate.code, 0, gate.out + gate.err);
    if (walks === null) return;
    assert.equal(run(fixture, ["gate", "--tree", tree, "--detach"]).code, 0);
    const walked = run(fixture, ["gate", "--tree", tree, "--wait", "--minutes", "2"]);
    assert.equal(walked.code, walks, walked.out + walked.err);
  });
  ranSince(fixture);
  return { fixture, ...made };
}

/** Run `work` in this process on the cache the fixture's own runs write to. */
function cached(fixture, work) {
  const home = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = fixture.cache;
  try {
    return work();
  } finally {
    if (home === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = home;
  }
}

/** The commands a ship would hold for moved by the close. */
const movedByClose = (fixture, tree) => cached(fixture, () => beforeFold("main", tree).closed.commands);

/** Commit all the tree holds. */
function commits(tree, message, ...how) {
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", message, ...how]);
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

/** `closedAfterGate` with the live ledger and the archive each in a commit of its own, and each read by one command. */
function closedInSteps(options) {
  const made = closedAfterGate({ scan: ".specs-inferno/archive/**", ...options });
  git(made.tree, ["reset", "-q", "HEAD~1"]);
  git(made.tree, ["commit", "-qm", "the live ledger", "--", LEDGER]);
  commits(made.tree, "the archive");
  return made;
}

test("a close committed in two steps is answered as one, also when each step moved another command", () => {
  const { fixture, tree } = closedInSteps();
  const result = ship(fixture, tree);
  assert.equal(result.code, 0, result.out + result.err);
  assert.deepEqual(ranSince(fixture).map((line) => line.split(" ")[0]), ["scan", "scoped"]);
  assert.match(result.out, new RegExp(`^the close changed the ledger after the gate, and ${SCAN}, ${SCOPED} read it, so ship ran `, "m"));
});

test("a ledger path the base brought in is no close, also for the ship after the one that folded it", () => {
  const { fixture, tree } = closedAfterGate();
  baseClaims(fixture);
  owesGate(fixture, tree, main(fixture));
  // The fold is in, a merge commit that changed the ledger alone.
  owesGate(fixture, tree, main(fixture));
  assert.deepEqual(ranSince(fixture), []);
});

test("a commit that changed the ledger's config beside the close is the gate's, though no command reads that file", () => {
  const { fixture, tree } = closedAfterGate();
  write(tree, ".specs-inferno/config.yaml", `${fs.readFileSync(path.join(tree, ".specs-inferno/config.yaml"), "utf8")}# a note\n`);
  commits(tree, "specsmd(alpha): close and archive", "--amend");
  owesGate(fixture, tree, main(fixture));
  assert.deepEqual(ranSince(fixture), []);
});

test("a source commit between the gate and the close is the gate's for a command that reads both", () => {
  const { fixture, tree } = closedAfterGate({ scoped: `src/**", "${LEDGER}` });
  assert.deepEqual(movedByClose(fixture, tree), [SCOPED]);
  git(tree, ["reset", "-q", "--soft", "HEAD~1"]);
  git(tree, ["stash", "-q"]);
  write(tree, "src/late.ts", "export const late = 1;\n");
  commits(tree, "source behind the gate");
  git(tree, ["stash", "pop", "-q"]);
  commits(tree, "specsmd(alpha): close and archive");
  assert.deepEqual(movedByClose(fixture, tree), []);
  owesGate(fixture, tree, main(fixture), true);
  assert.deepEqual(ranSince(fixture), []);
});

test("a proof the base's own commits left is none of this branch's: an intent no gate ran on is the gate's", () => {
  const fixture = hosted({ scoped: LEDGER });
  const { tree } = reviewed(fixture);
  // On the commit the branch starts from, the claim.
  cached(fixture, () => {
    const config = lib.readConfig(fixture.root);
    for (const command of [SCAN, SCOPED]) proofs.runCommand(fixture.root, config, undefined, command, path.join(fixture.dir, "base.log"));
  });
  ranSince(fixture);
  // One commit on the base that changes the ledger alone, so every command but the one that reads it stands proven.
  git(tree, ["reset", "-q", "--soft", "main"]);
  git(tree, ["checkout", "-q", "main", "--", "src/a.ts"]);
  commits(tree, "specsmd(alpha): close and archive");
  intentReviewed(tree, "alpha", "verdict: clean\n", lib.readConfig(tree));
  const owed = owesGate(fixture, tree, main(fixture));
  assert.match(owed.out, new RegExp(`^without a proof on this tree: ${SCOPED}$`, "m"));
  assert.deepEqual(ranSince(fixture), []);
});

/** A lane beside smoke that reads the source of the branch and what `glob` names, its command `exit`. */
const windows = (glob, exit = 0) => ({ verification: `  windows:\n    command: exit ${exit}\n    scope: ["src/**", "${glob}"]\n` });

test("a lane the branch touched that is red, or that no gate walked, is the gate's, and the close alone ships nothing over it", () => {
  for (const [exit, walks] of [[1, 3], [0, null]]) {
    const { fixture, tree } = closedAfterGate({ ...windows("lib/**", exit), walks });
    const owed = owesGate(fixture, tree, main(fixture));
    assert.match(owed.out, /^the windows lane has no green or accepted run for this tree, so ship ran nothing$/m);
    assert.deepEqual(ranSince(fixture), []);
  }
});

test("a review the close commit took along changed, or a lane that reads the ledger, is no ship's to answer", () => {
  const review = closedAfterGate();
  const rel = ".specs-inferno/archive/intents/alpha/review.yaml";
  write(review.tree, rel, `${fs.readFileSync(path.join(review.tree, rel), "utf8")}notes: kept for later\n`);
  commits(review.tree, "specsmd(alpha): close and archive", "--amend");
  owesGate(review.fixture, review.tree, main(review.fixture), true);
  assert.deepEqual(ranSince(review.fixture), []);

  // The step that moved the ledger is the older one, and a fold beside it reached no lane.
  const lane = closedInSteps(windows(LEDGER));
  baseCommits(lane.fixture, "kb/note.md");
  const owed = owesGate(lane.fixture, lane.tree, main(lane.fixture));
  assert.match(owed.out, /^the close changed what the windows lane reads, so ship ran nothing$/m);
  assert.deepEqual(ranSince(lane.fixture), []);

  // A glob that only happens to match the ledger is in no lane's proof, so the close moved none.
  const wide = closedAfterGate({ ...windows("**/*.yaml"), walks: 0 });
  const shipped = ship(wide.fixture, wide.tree);
  assert.equal(shipped.code, 0, shipped.out + shipped.err);
});

test("behind another intent on the merge slot ship runs nothing, and the close is still its to answer at the head", () => {
  const { fixture, tree } = closedAfterGate({ verification: "  merge_slot: true\n" });
  slot.take(fixture.root, { holder: "another-intent" });
  assert.match(owesGate(fixture, tree, main(fixture)).out, /queued behind another-intent \(1 ahead\), so ship ran nothing/);
  assert.deepEqual(ranSince(fixture), []);
  slot.release(fixture.root, "another-intent");
  const result = ship(fixture, tree);
  assert.equal(result.code, 0, result.out + result.err);
  assert.equal(ranSince(fixture).length, 1);
  assert.deepEqual(slot.queue(fixture.root).tickets, []);
});

test("the ledger written by hand in the close commit is read by the command that runs at ship, which stops the merge on it", () => {
  const { fixture, tree } = closedAfterGate();
  const before = main(fixture);
  write(tree, LEDGER, `${fs.readFileSync(path.join(tree, LEDGER), "utf8")}# by hand\n`);
  commits(tree, "specsmd(alpha): close and archive", "--amend");
  writeFile(fixture.mode, "scoped refuses by hand");
  const red = owesGate(fixture, tree, before);
  assert.match(red.out, new RegExp(`^FAIL \\d+s ${SCOPED} -> `, "m"));

  // Put right, the ledger is another input than the one it was red on.
  write(tree, LEDGER, fs.readFileSync(path.join(tree, LEDGER), "utf8").replace("# by hand\n", ""));
  commits(tree, "the ledger put right");
  const result = ship(fixture, tree);
  assert.equal(result.code, 0, result.out + result.err);
  assert.equal(ranSince(fixture).length, 2);
});
