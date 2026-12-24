const assert = require("node:assert/strict");
const test = require("node:test");

const { git, write } = require("./review-fixture.cjs");
const { GATE, MARKED, SPEC, UNMARKED, aOne, intentReview, itemReviewed, lint, planned, shown } = require("./run-criterion-marks-fixture.cjs");
const { gateMark, proofMark, unread } = require("./run-criterion-marks.cjs");
const { mutantGaps } = require("./run-mutant-coverage.cjs");

// A criterion is a sentence, so its mark is read with one full stop after it. Any other gate or
// proof mark a criterion holds that no reader takes is named: by the plan lint while the item is
// open, and by the owed line of the intent review once it is past the lint.

const findings = (result) => result.out.split("\n").filter((line) => line.startsWith("FINDING "));
const GATE_FINDING = "FINDING a-one: acceptance criterion 2 holds a gate mark that does not end its line: end the line with (gate: <name>)";
const PROOF_FINDING = "FINDING a-one: acceptance criterion 2 holds a proof mark the runner does not read: " +
  "end the line with (proof: external) or (proof: code)";

test("a mark is read with one full stop after it, and with nothing else after it", () => {
  assert.equal(gateMark("a lint passes (gate: npm run check)."), "npm run check");
  assert.equal(gateMark("a lint passes (gate: `npm run check` )."), "npm run check");
  assert.equal(gateMark("a lint passes (gate: npm run check).."), null);
  assert.equal(gateMark("a lint passes (gate: npm run check) and more"), null);
  assert.equal(gateMark("a lint passes (gate: )."), null);
  assert.equal(proofMark("prints 0 (proof: code)."), "code");
  assert.equal(proofMark("the walk shows it (proof: external)."), "external");
  assert.equal(proofMark("prints 0 (proof: code).."), null);
  assert.equal(proofMark("prints 0 (proof: walk)."), null);
});

test("a gate or proof mark no reader takes is told from a sentence that only speaks of one", () => {
  for (const [kinds, text] of [
    [[], "a lint passes (gate: npm run check)"],
    [[], "a lint passes (gate: npm run check)."],
    [[], "the walk shows it (proof: external)"],
    [[], "the walk shows it (proof: code)."],
    [["gate"], "a lint passes (gate: npm run check).."],
    [["gate"], "compiles (gate: windows), and `cargo test` passes on Linux."],
    [["gate"], "a lint passes (gate npm run check)"],
    [["gate"], "a lint passes ( Gate : npm run check)"],
    [["gate"], "a lint passes (gate: )"],
    [["proof"], "the walk shows it (proof: walk)"],
    [["proof"], "prints 0 (proof: code) and more"],
    [["proof"], "prints 0 (proof code)."],
    [["proof"], "prints 0 (proof: code) (gate: npm run check)"],
    [[], "the page prints `(gate: npm run check) and more` and ``(proof: walk) ` `` as written"],
    [[], "the guard closes (gate keeper first), then opens"],
    [[], "the count stands (proofread by the shop)"],
  ]) assert.deepEqual(unread(text), kinds, text);
});

test("the plan lint refuses a gate or proof mark no reader takes, and passes one a full stop follows", () => {
  const { fixture, tree } = planned(`the size cap holds on every file under \`src/\` (gate: ${GATE}).`);
  const clean = lint(fixture, tree);
  assert.equal(clean.code, 0, shown(clean));

  for (const [text, expected] of [
    [`the size cap holds on every file under \`src/\` (gate: ${GATE}), on every platform`, [GATE_FINDING]],
    [`the size cap holds on every file under \`src/\` (gate ${GATE})`, [GATE_FINDING]],
    ["the size cap holds on every file under `src/` (proof: walk)", [PROOF_FINDING]],
    ["the size cap holds on every file under `src/` (proof: code) and more", [PROOF_FINDING]],
    ["the size cap holds on every file under `src/` (proof: code).", []],
    ["the page shows `(gate: npm run check) and more`", []],
    ["the guard under `src/` closes (gate keeper first), then opens", []],
  ]) {
    write(tree, SPEC, aOne(text));
    const result = lint(fixture, tree);
    assert.deepEqual(findings(result), expected, text);
    assert.equal(result.code, expected.length > 0 ? 2 : 0, shown(result));
  }

  write(tree, SPEC, aOne("the size cap holds on every file (gate: echo nothing)."));
  assert.match(findings(lint(fixture, tree)).join("\n"), /^FINDING a-one: acceptance criterion 2 is marked \(gate: echo nothing\), which the config's verification block does not hold/);
});

test("the intent review owes nothing for a mark a full stop follows", () => {
  const { fixture, tree } = planned(`${MARKED}.`);
  itemReviewed(fixture, tree);
  const result = intentReview(fixture, tree);
  assert.equal(result.code, 0, shown(result));
});

test("the owed line of a criterion past the lint says which mark was not read, and ending the line on it is the way out", () => {
  const { fixture, tree } = planned(UNMARKED);
  itemReviewed(fixture, tree);
  write(tree, SPEC, aOne(`${MARKED}, on every platform`));
  git(tree, ["commit", "-qm", "criterion 2 speaks of its gate", "--", SPEC]);

  const refused = intentReview(fixture, tree);

  assert.equal(refused.code, 2, shown(refused));
  assert.ok(refused.err.includes(`criteria 2 "${MARKED}, on every platform" (its line holds a gate mark that does not end it: ` +
    "end the line on the mark in a commit of its intent's specs alone)."), shown(refused));

  const owed = (text, extra = {}) => mutantGaps([{ id: "a-one", tested: true, criteria: [text], mutants: [], pins: [], ...extra }], []);
  assert.deepEqual(owed("prints 0 (proof: walk)"), ['a-one owes a caught mutant or a checked pin for criteria 1 "prints 0 (proof: walk)" ' +
    "(its line holds a proof mark that does not end it: end the line on the mark, (proof: external) or (proof: code), in a commit of its intent's specs alone)"]);
  assert.deepEqual(owed("prints 0"), ['a-one owes a caught mutant or a checked pin for criteria 1 "prints 0"']);
});
