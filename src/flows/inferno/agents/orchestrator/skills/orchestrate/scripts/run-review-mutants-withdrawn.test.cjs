const assert = require("node:assert/strict");
const test = require("node:test");

const { INTENT_TREE, git, run, worktree, write } = require("./review-fixture.cjs");
const {
  A_EDITABLE, A_ONE, CAUGHT_ONE, INTENT_REVIEW, REVIEW, SURVIVES_TWO, itemReview, itemSpec, mutantRepo, proposal, read, record, recordedByHand, runs, withMutants,
} = require("./run-review-mutants-fixture.cjs");
const { parseItemReview } = require("./run-review-file.cjs");
const { itemProofs, mutantGaps, owedProposals } = require("./run-mutant-coverage.cjs");

// An item's delta review may withdraw a mutant its first review filed by mistake, such as one under
// a criterion whose command should not read the line it breaks: the reviewer copies the entry as
// recorded under `withdrawn`, with a reason. The runner stops running it and writes no finding, every
// later record carries the list over, and it never counts for its criterion, so the intent review
// owes that criterion a caught mutant or a checked pin.

const SPEC = ".specs-inferno/intents/alpha/work-items/a-one.md";
const REASON = "    reason: the test of criterion 1 reads that line, and this command should not\n";
const WITHDRAWN = `withdrawn:\n${SURVIVES_TWO}    caught: no\n${REASON}`;
const OWED_TWO = /^MUTANT 2 \(src\/a\.ts:2, find "a2 = 2"\) is withdrawn; the intent review owes criterion 2 a caught mutant or a checked pin$/m;
const shown = (result) => result.out + result.err;
const recorded = (tree) => parseItemReview(tree, REVIEW, "a-one", { recorded: true });
const gaps = (tree) => mutantGaps(itemProofs(tree, "alpha", ["a-one"]), []);

/** Commit a correction that leaves src/a.ts alone. */
function corrected(tree, text) {
  write(tree, "checks/one.expect", `src/a.ts a = 1\nsrc/a.ts ${text}\n`);
  git(tree, ["commit", "-qam", `a correction: ${text}`]);
}

/** The intent worktree with its scan, a-one's first review `body` recorded with criterion 2 a survivor, and a correction. */
function survivor(body = withMutants(CAUGHT_ONE, SURVIVES_TWO), spec = null, files = {}) {
  const fixture = mutantRepo({ files });
  const tree = worktree(fixture, INTENT_TREE);
  write(tree, ".specs-inferno/intents/alpha/scan.yaml", "lines: []\n");
  if (spec) write(tree, SPEC, spec);
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", "scan"]);
  write(tree, REVIEW, body);
  const first = record(fixture, [], tree);
  assert.equal(first.code, 2, shown(first));
  runs(fixture);
  corrected(tree, "export");
  return { fixture, tree };
}

function delta(fixture, tree, body) {
  write(tree, REVIEW, itemReview(body));
  return record(fixture, [], tree);
}

test("a survivor copied under withdrawn stops running, the item records clean and its criterion goes to the intent review", () => {
  const { fixture, tree } = survivor();

  const result = delta(fixture, tree, WITHDRAWN);

  assert.equal(result.code, 0, shown(result));
  assert.deepEqual(runs(fixture), [], "nothing ran");
  assert.match(result.out, OWED_TWO);
  const review = recorded(tree);
  assert.equal(review.verdict, "clean");
  assert.deepEqual(review.findings, []);
  assert.deepEqual(review.mutants.map((m) => [m.criterion, m.caught]), [["1", "yes"]], "it left mutants");
  assert.match(read(tree, REVIEW), /^withdrawn:\n {2}- criterion: 2\n(?:.*\n){6} {4}caught: no\n {4}reason: "the test of criterion 1 reads that line/m);
  assert.deepEqual(owedProposals(tree, "alpha", ["a-one"]), [], "it is no proposal the intent review runs");
  assert.deepEqual(gaps(tree), ['a-one owes a caught mutant or a checked pin for criteria 2 "a2 reads two"']);

  assert.equal(run(fixture, ["review", "--tree", tree]).code, 3);
  write(tree, INTENT_REVIEW, "verdict: clean\n");
  const intent = run(fixture, ["review", "--tree", tree, "--reviewer", "rev-1"]);
  assert.equal(intent.code, 2, shown(intent));
  assert.match(intent.err, /a-one owes a caught mutant or a checked pin for criteria 2 "a2 reads two"/);
  assert.deepEqual(runs(fixture), [], "the intent review runs no withdrawn mutant either");
});

test("every later record of the item carries the withdrawal over, once, whether its reviewer repeats it or leaves it out", () => {
  const { fixture, tree } = survivor();
  assert.equal(delta(fixture, tree, WITHDRAWN).code, 0);
  for (const [index, body] of ["", WITHDRAWN].entries()) {
    corrected(tree, ["a2", "= 2"][index]);
    const next = delta(fixture, tree, body);
    assert.equal(next.code, 0, shown(next));
    assert.deepEqual(runs(fixture), []);
    assert.match(next.out, OWED_TWO);
    assert.equal(read(tree, REVIEW).split("    reason: ").length - 1, 1, "it is held once");
  }
});

test("the withdrawal is carried where it was the item's only mutant", () => {
  const { fixture, tree } = survivor(withMutants(SURVIVES_TWO));
  assert.equal(delta(fixture, tree, WITHDRAWN).code, 0);
  corrected(tree, "a2");
  const next = delta(fixture, tree, "");
  assert.equal(next.code, 0, shown(next));
  assert.match(next.out, OWED_TWO);
  assert.match(read(tree, REVIEW), /^withdrawn:\n {2}- criterion: 2$/m);
});

test("a withdrawal names a mutant of the item, carries its reason and leaves mutants, or nothing is recorded", () => {
  const { fixture, tree } = survivor();
  const before = read(tree, ".specs-inferno/state.yaml");
  for (const [body, pattern] of [
    [`withdrawn:\n${SURVIVES_TWO.replace("a2 = 8", "a2 = 9")}${REASON}`, /withdrawn entry 1 names no mutant of this item: copy one as its last review recorded it, then add reason/],
    [`withdrawn:\n${SURVIVES_TWO}`, /withdrawn entry 1 has no reason/],
    [`mutants:\n${SURVIVES_TWO}${WITHDRAWN}`, /mutants entry 1 is withdrawn: leave it out of mutants/],
    [`withdrawn:\n${CAUGHT_ONE}    caught: yes\n${REASON}`, /withdrawn entry 1 names a mutant its item review caught, which is never withdrawn: .*under mutants with only test changed/],
  ]) {
    const result = delta(fixture, tree, body);
    assert.equal(result.code, 2, shown(result));
    assert.match(result.err, pattern);
    assert.deepEqual(runs(fixture), []);
    assert.equal(read(tree, ".specs-inferno/state.yaml"), before);
  }
  assert.equal(delta(fixture, tree, WITHDRAWN).code, 0);
  corrected(tree, "a2");
  const again = delta(fixture, tree, `mutants:\n${SURVIVES_TWO}`);
  assert.equal(again.code, 2, shown(again));
  assert.match(again.err, /mutants entry 1 is withdrawn: leave it out of mutants/, "one the last record withdrew stays out too");
});

test("a first review withdraws nothing: there is no recorded mutant to name", () => {
  const fixture = mutantRepo();
  write(fixture.root, REVIEW, `${withMutants(CAUGHT_ONE)}${WITHDRAWN}`);
  const result = record(fixture);
  assert.equal(result.code, 2, shown(result));
  assert.match(result.err, /withdrawn entry 1 names no mutant of this item/);
  assert.deepEqual(runs(fixture), []);
});

test("a survivor that took another test is withdrawn by its copy as recorded, its first test under was", () => {
  const { fixture, tree } = survivor();
  write(tree, "checks/new.expect", "src/a.ts const\n");
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", "a case under a new name"]);
  const second = delta(fixture, tree, `mutants:\n${proposal(2, { line: 2, find: "a2 = 2", replace: "a2 = 8", expect: "checks/new.expect" })}`);
  assert.equal(second.code, 2, shown(second));
  runs(fixture);
  corrected(tree, "a2");
  const copy = /^ {2}- criterion: 2\n {4}says: (?:.*\n){6} {4}was: .*\n {4}caught: no\n/m.exec(read(tree, REVIEW).split("mutants:")[1]);
  assert.ok(copy, read(tree, REVIEW));

  const result = delta(fixture, tree, `withdrawn:\n${copy[0]}${REASON}`);

  assert.equal(result.code, 0, shown(result));
  assert.deepEqual(runs(fixture), []);
  assert.match(result.out, OWED_TWO);
});

test("a withdrawn mutant whose criterion a caught mutant answers is owed to nobody", () => {
  const { fixture, tree } = survivor();
  write(tree, "src/a.ts", "export const a = 1;\nexport const a2 = 2;\nexport const a3 = 3;\n");
  write(tree, "checks/a3.expect", "src/a.ts a3 = 3\n");
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", "a line of its own for criterion 2"]);
  const own = proposal(2, { line: 3, find: "a3 = 3", replace: "a3 = 4", expect: "checks/a3.expect" });
  const result = delta(fixture, tree, `mutants:\n${own}${WITHDRAWN}`);
  assert.equal(result.code, 0, shown(result));
  assert.deepEqual(runs(fixture), ["checks/a3.expect"]);
  assert.doesNotMatch(result.out, /withdrawn/);
  assert.deepEqual(gaps(tree), []);

  // Once a correction rewrote that mutant's line, the criterion is owed again and the record says so.
  write(tree, "src/a.ts", "export const a = 1;\nexport const a2 = 2;\nexport const a3 = 1 + 2;\n");
  git(tree, ["commit", "-qam", "the line rewritten"]);
  assert.match(delta(fixture, tree, "").out, OWED_TWO);
});

test("a withdrawn mutant is owed where the criterion's one caught mutant is a check that is red on the tree as it is", () => {
  const { fixture, tree } = survivor();
  const check = proposal(2, { line: 2, find: "a2 = 2", replace: "a2 = 5" }).replace(/test: .*\n/, "test: test ! -e checks/later.expect\n    check: true\n    caught: yes\n");
  recordedByHand(tree, itemReview(`findings: []\nmutants:\n${CAUGHT_ONE}    caught: yes\n${check}${SURVIVES_TWO}    caught: no\n`));
  const green = delta(fixture, tree, WITHDRAWN);
  assert.equal(green.code, 0, shown(green));
  assert.doesNotMatch(green.out, /withdrawn|no longer stands/);

  write(tree, "checks/later.expect", "src/a.ts a\n");
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", "a later file"]);
  const red = delta(fixture, tree, "");
  assert.equal(red.code, 0, shown(red));
  assert.match(red.out, /^MUTANT 2 \(src\/a\.ts:2, find "a2 = 2"\) no longer stands: the check is red on the tree as it is/m);
  assert.match(red.out, OWED_TWO);
});

test("a withdrawn mutant whose criterion a checked pin answers is owed to nobody", () => {
  const copy = "Gift cards never expire and keep their full value.";
  const pin = `pins:\n  - criterion: 2\n    says: a2 reads two\n    file: src/notice.html\n    test: checks/notice.test.cjs\n    text: "${copy}"\n`;
  const { fixture, tree } = survivor(`${withMutants(CAUGHT_ONE, SURVIVES_TWO)}${pin}`, null,
    { "src/notice.html": `<p>${copy}</p>\n`, "checks/notice.test.cjs": `says('${copy}');\n` });
  const result = delta(fixture, tree, WITHDRAWN);
  assert.equal(result.code, 0, shown(result));
  assert.doesNotMatch(result.out, /withdrawn/);
  assert.deepEqual(gaps(tree), []);
});

test("an item with no test path owes the criterion of a withdrawn mutant, and no other", () => {
  const spec = itemSpec("a-one", A_ONE, A_EDITABLE).replace(/ {2}tests:\n.*\n.*\n/, "  tests: []\n");
  const { fixture, tree } = survivor(withMutants(SURVIVES_TWO), spec);
  assert.deepEqual(gaps(tree), [], "without a test path the item owes nothing");
  assert.equal(delta(fixture, tree, WITHDRAWN).code, 0);
  assert.deepEqual(gaps(tree), ['a-one owes a caught mutant or a checked pin for criteria 2 "a2 reads two"'], "a withdrawal never closes a gap");
});
