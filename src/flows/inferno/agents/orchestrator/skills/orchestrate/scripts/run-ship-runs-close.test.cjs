const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const { closed, git, run, write } = require("./run-fixture.cjs");
const { intentReviewed } = require("./review-fixture.cjs");
const { writeFile } = require("./test-write.cjs");
const lib = require("./run-lib.cjs");
const { beforeFold } = require("./run-ship-runs.cjs");
const { SCOPED, baseCommits, hosted, main, owesGate, ranSince, reviewed, ship } = require("./run-ship-runs-fixture.cjs");

// The close of an intent comes behind its gate and writes the ledger, so a finalize command whose scope names the ledger
// has no proof of the closed tree. With verification.ship_runs ship runs that command itself, before the merge.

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
