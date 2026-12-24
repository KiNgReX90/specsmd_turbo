const assert = require("node:assert/strict");
const test = require("node:test");

const { git, nextReviewer, run, write } = require("./review-fixture.cjs");
const {
  A_EDITABLE, A_ONE, CAUGHT_ONE, INTENT_REVIEW, REVIEW, caughtTree, itemReview, itemSpec, proposal, read, record, runs, withMutants,
} = require("./run-review-mutants-fixture.cjs");
const { archived } = require("./run-criterion-marks-fixture.cjs");
const { itemProofs, mutantGaps, rewrittenNames } = require("./run-mutant-coverage.cjs");

// An item's caught mutant and its pin were judged on the words its last review read. A criterion
// rewritten since, in a commit of the spec alone, leaves that review clean, but its entries count
// for the new words no more: the intent review's dispatch names the criterion, and its reviewer
// proposes for it. A mark, its full stop and a ticked box are no words of the criterion.

const SPEC = ".specs-inferno/intents/alpha/work-items/a-one.md";
const COPY = "Gift cards never expire at all.";
const PIN = `pins:\n  - criterion: 2\n    says: a2 reads two\n    file: src/notice.html\n    test: checks/notice.test.cjs\n    text: "${COPY}"\n`;
const MORE = "a2 reads two, and b reads nine";
const WHY = "(no item review read these words, so no mutant or pin of its item's review counts for it)";
const shown = (result) => result.out + result.err;
const gaps = (tree) => mutantGaps(itemProofs(tree, "alpha", ["a-one"]), []);
const owes = (n, text) => [`a-one owes a caught mutant or a checked pin for criteria ${n} "${text}" ${WHY}`];

/** Commit the spec alone with these criteria. */
function respelled(tree, criteria) {
  write(tree, SPEC, itemSpec("a-one", criteria, A_EDITABLE));
  git(tree, ["commit", "-qm", "the criteria of a-one", "--", SPEC]);
}

const OWN_TWO = proposal("a-one:2", { line: 2, find: "a2 = 2", replace: "a2 = 8", expect: "checks/a2.expect" });

test("a criterion rewritten after its item's clean review is named by the intent dispatch, owed, and takes a proposal", () => {
  const { fixture, tree } = caughtTree();
  respelled(tree, [A_ONE[0], MORE]);
  const item = run(fixture, ["review", "--item", "a-one", "--tree", tree]);
  assert.match(item.out, /review a-one clean for the current files/, "no item review becomes owed by it");

  const dispatch = run(fixture, ["review", "--tree", tree, "--json"]);
  assert.deepEqual(JSON.parse(dispatch.out).rewritten, ["a-one:2"]);
  const printed = run(fixture, ["review", "--tree", tree]);
  assert.match(printed.out, /^ {2}rewritten a-one:2$/m);
  assert.doesNotMatch(printed.out, /rewritten a-one:1|rewritten a-two/);

  write(tree, INTENT_REVIEW, "verdict: clean\n");
  const refused = run(fixture, ["review", "--tree", tree, "--reviewer", nextReviewer(tree)]);
  assert.equal(refused.code, 2, shown(refused));
  assert.ok(refused.err.includes(`verdict clean while ${owes(2, MORE)[0]}. Propose one mutant`), shown(refused));

  write(tree, INTENT_REVIEW, `verdict: clean\nmutants:\n${OWN_TWO}`);
  const recorded = run(fixture, ["review", "--tree", tree, "--reviewer", nextReviewer(tree)]);
  assert.equal(recorded.code, 0, shown(recorded));
  assert.deepEqual(runs(fixture), ["checks/a2.expect"]);
});

test("a mark, its full stop, a full stop of the sentence and a ticked box rewrite nothing, and another word or case does", () => {
  const { tree } = caughtTree();
  for (const [second, fresh] of [
    ["a2 reads two (gate: echo ran)", []], ["a2 reads two (gate: echo ran).", []], ["a2 reads two (proof: code).", []], ["a2 reads two.", []],
    ["a2  reads two", []], [MORE, ["a-one:2"]], ["a2 reads Two", ["a-one:2"]], ["a2 reads two (see the notes)", ["a-one:2"]],
    ["~~a2 reads two~~", ["a-one:2"]],
  ]) {
    write(tree, SPEC, itemSpec("a-one", [A_ONE[0], second], A_EDITABLE));
    assert.deepEqual(rewrittenNames(tree, "alpha", ["a-one"]), fresh, second);
  }
  write(tree, SPEC, itemSpec("a-one", A_ONE, A_EDITABLE).replace(/- \[ \] /g, "- [x] "));
  assert.deepEqual(gaps(tree), []);
});

test("a criterion that lost its mark since the review keeps its entry", () => {
  const { fixture, tree } = caughtTree();
  respelled(tree, [A_ONE[0], "a2 reads two (gate: echo ran)."]);
  write(tree, "src/a.ts", "export const a = 1;\nexport const a2 = 2;\n// moved\n");
  git(tree, ["commit", "-qam", "a correction"]);
  assert.equal(run(fixture, ["review", "--item", "a-one", "--tree", tree]).code, 3);
  write(tree, REVIEW, itemReview(""));
  write(tree, ".specs-inferno/intents/alpha/reviews/quality/a-one.yaml", "item: a-one\nverdict: clean\nfiles: [src/a.ts]\n");
  const delta = record(fixture, ["--quality-reviewer", `${nextReviewer(tree)}-q`], tree);
  assert.equal(delta.code, 0, shown(delta));

  respelled(tree, A_ONE);
  assert.deepEqual(gaps(tree), []);
});

test("a pin on a rewritten criterion counts for nothing, before the archive and after it", () => {
  const { tree } = caughtTree({ files: { "src/notice.html": `<p>${COPY}</p>\n`, "checks/notice.test.cjs": `says("${COPY}");\n` } }, `${withMutants(CAUGHT_ONE)}${PIN}`);
  assert.deepEqual(gaps(tree), []);
  respelled(tree, [A_ONE[0], MORE]);
  assert.deepEqual(gaps(tree), owes(2, MORE));
  archived(tree);
  assert.deepEqual(gaps(tree), owes(2, MORE));
});

test("an archived intent whose criteria nobody rewrote reads as it did before the archive", () => {
  const { tree } = caughtTree();
  archived(tree);
  assert.deepEqual(itemProofs(tree, "alpha", ["a-one"])[0].rewritten, []);
  assert.deepEqual(gaps(tree), []);
});

test("the last recorded review decides, not the first: one that read the new words lets the entry stand", () => {
  const { fixture, tree } = caughtTree();
  respelled(tree, [A_ONE[0], MORE]);
  assert.deepEqual(gaps(tree), owes(2, MORE));
  write(tree, "src/a.ts", "export const a = 1;\nexport const a2 = 2;\n// moved\n");
  git(tree, ["commit", "-qam", "a correction"]);
  assert.equal(run(fixture, ["review", "--item", "a-one", "--tree", tree]).code, 3);
  write(tree, REVIEW, itemReview(""));
  write(tree, ".specs-inferno/intents/alpha/reviews/quality/a-one.yaml", "item: a-one\nverdict: clean\nfiles: [src/a.ts]\n");
  const delta = record(fixture, ["--quality-reviewer", `${nextReviewer(tree)}-q`], tree);
  assert.equal(delta.code, 0, shown(delta));
  assert.deepEqual(gaps(tree), []);
});

test("a proposal left owed for a rewritten criterion is not run for the new words", () => {
  const { fixture, tree } = caughtTree();
  write(tree, REVIEW, read(tree, REVIEW).replace(/( {4}test: .*a2\.expect.*\n) {4}caught: yes\n/, "$1"));
  git(tree, ["commit", "-qam", "criterion 2's proposal never ran"]);
  respelled(tree, [A_ONE[0], MORE]);
  assert.equal(run(fixture, ["review", "--tree", tree]).code, 3);
  write(tree, INTENT_REVIEW, "verdict: clean\n");
  const refused = run(fixture, ["review", "--tree", tree, "--reviewer", nextReviewer(tree)]);
  assert.ok(refused.err.includes(owes(2, MORE)[0]), shown(refused));
  assert.deepEqual(runs(fixture), []);
  write(tree, INTENT_REVIEW, `verdict: clean\nmutants:\n${OWN_TWO}`);
  const recorded = run(fixture, ["review", "--tree", tree, "--reviewer", nextReviewer(tree)]);
  assert.equal(recorded.code, 0, shown(recorded));
  assert.deepEqual(runs(fixture), ["checks/a2.expect"]);
});

test("without a recorded review, or with one of a commit this clone does not hold, no criterion is rewritten", () => {
  const { tree } = caughtTree();
  const recorded = read(tree, REVIEW);
  respelled(tree, [A_ONE[0], MORE]);
  for (const body of [recorded.replace(/^commit: .*$/m, "commit: 0123456789012345678901234567890123456789"), recorded.replace(/^commit: .*\n/m, "")]) {
    write(tree, REVIEW, body);
    assert.deepEqual(rewrittenNames(tree, "alpha", ["a-one"]), []);
    assert.deepEqual(gaps(tree), []);
  }
});
