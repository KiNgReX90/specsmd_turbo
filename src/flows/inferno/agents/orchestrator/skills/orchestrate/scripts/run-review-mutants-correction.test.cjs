const assert = require("node:assert/strict");
const test = require("node:test");

const { git, write } = require("./review-fixture.cjs");
const { CAUGHT_ONE, REVIEW, STRONG_TWO, itemReview, mutantRepo, proposal, read, record, runs, withMutants } = require("./run-review-mutants-fixture.cjs");
const { correctedLines } = require("./run-review-delta.cjs");
const { parseItemReview } = require("./run-review-file.cjs");
const { itemProofs, mutantGaps } = require("./run-mutant-coverage.cjs");

// An item's delta review may put a new mutant where its correction worked: on a line the range
// changed, or on the line a finding of the last review names, which a correction may answer with a
// test alone. The record runs it beside the survivors, and it counts for its criterion as a first
// review's does. A new entry on any other line stays refused.

const LEDGER = ".specs-inferno/state.yaml";
const LINES = ["export const a = 1;", "export const a2 = 2;", "// the rest", "export const rest = 0;", "export const last = 9;"];
const A3 = { line: 6, find: "a3 = 3", replace: "a3 = 4", expect: "checks/a3.expect" };
const REST = { line: 4, find: "rest = 0", replace: "rest = 5", expect: "checks/rest.expect" };
const shown = (result) => result.out + result.err;
const recorded = (fixture) => parseItemReview(fixture.root, REVIEW, "a-one", { recorded: true });
const FINDING = "findings:\n  - criterion: 1\n    file: src/a.ts\n    line: 4\n    evidence: no test reads what rest holds\n" +
  "    fix: test it\n    severity: major\n";

/** a-one's first review recorded with both mutants caught and `findings` of its own, then a correction of `files`. */
function corrected(files, findings = "") {
  const fixture = mutantRepo({ files: { "checks/rest.expect": "src/a.ts rest = 0\n", "src/[a].ts": `${LINES.join("\n")}\n` } });
  write(fixture.root, "src/a.ts", `${LINES.join("\n")}\n`);
  git(fixture.root, ["commit", "-qam", "a-one built"]);
  const body = withMutants(CAUGHT_ONE, STRONG_TWO);
  write(fixture.root, REVIEW, findings ? `${body.replace("verdict: clean", "verdict: fix")}${findings}` : body);
  const first = record(fixture);
  assert.equal(first.code, findings ? 2 : 0, shown(first));
  runs(fixture);
  for (const [rel, text] of Object.entries(files)) write(fixture.root, rel, text);
  git(fixture.root, ["add", "-A"]);
  git(fixture.root, ["commit", "-qm", "the correction"]);
  return fixture;
}

/** A correction that adds a line of its own at the end, and the test that reads it. */
const branch = (findings) => corrected({ "src/a.ts": `${LINES.join("\n")}\nexport const a3 = 3;\n`, "checks/a3.expect": "src/a.ts a3 = 3\n" }, findings);

function delta(fixture, ...entries) {
  write(fixture.root, REVIEW, itemReview(`mutants:\n${entries.join("")}`));
  return record(fixture);
}

function refused(fixture, pattern, ...entries) {
  const before = read(fixture.root, LEDGER);
  const result = delta(fixture, ...entries);
  assert.equal(result.code, 2, shown(result));
  assert.match(result.err, pattern);
  assert.equal(read(fixture.root, LEDGER), before, "nothing is recorded");
  assert.deepEqual(runs(fixture), [], "nothing ran");
}

const ELSEWHERE = /BAD_REVIEW.*mutants entry 1 is new: a delta review proposes no mutant but on a line its correction changed, or on the line a finding of the last review names/;

test("a new entry on a line the correction changed runs, and counts for its criterion", () => {
  const fixture = branch();

  const result = delta(fixture, proposal(1, A3));

  assert.equal(result.code, 0, shown(result));
  assert.deepEqual(runs(fixture), ["checks/a3.expect"], "the caught entries are carried and do not run");
  assert.match(result.out, /mutants: 1 ran, 1 caught, 0 survived/);
  assert.deepEqual(recorded(fixture).mutants.map((m) => [m.criterion, m.says, m.line, m.caught]),
    [["1", "a reads one", "1", "yes"], ["2", "a2 reads two", "2", "yes"], ["1", "a reads one", "6", "yes"]]);
  // The first entry's line goes, and the correction's own mutant still holds criterion 1.
  write(fixture.root, "src/a.ts", read(fixture.root, "src/a.ts").replace("a = 1", "a = 0 + 1"));
  git(fixture.root, ["commit", "-qam", "the first line rewritten"]);
  assert.deepEqual(mutantGaps(itemProofs(fixture.root, "alpha", ["a-one"]), []), []);
});

test("a new entry that counted its line wrong is recorded on the one line that holds its find", () => {
  const fixture = branch();
  const result = delta(fixture, proposal(1, { ...A3, line: 5 }));
  assert.equal(result.code, 0, shown(result));
  assert.equal(recorded(fixture).mutants[2].line, "6");
});

test("a new entry whose test stays green is a survivor like any other", () => {
  const fixture = branch();
  const result = delta(fixture, proposal(1, { ...A3, expect: "checks/one.expect" }));
  assert.equal(result.code, 2, shown(result));
  assert.match(result.out, /^FINDING 1 src\/a\.ts:6: the runner broke src\/a\.ts:6 /m);
  assert.equal(recorded(fixture).verdict, "fix");
  runs(fixture);
  // Beside the caught entry of its criterion, the refusal of a wrong line names the survivor.
  refused(fixture, /To give its survivor another test, write that entry again \(src\/a\.ts:6, /, proposal(1, { ...A3, line: 2 }));
});

test("a new entry on a line neither the correction changed nor a finding names is refused", () => {
  const fixture = branch(FINDING);
  refused(fixture, ELSEWHERE, proposal(1, { line: 5, find: "last = 9", replace: "last = 8" }));
  refused(fixture, ELSEWHERE, proposal(1, { file: "src/b.ts", find: "b = 2", replace: "b = 3" }));
  refused(fixture, ELSEWHERE, proposal(1, { ...REST, file: "src/[a].ts" }));
});

test("a changed file never lends its lines to one whose name reads as a pattern that matches it", () => {
  const fixture = branch();
  refused(fixture, ELSEWHERE, proposal(1, { file: "src/[a].ts", line: 5, find: "last = 9", replace: "last = 8" }));
  assert.equal(correctedLines(fixture.root, REVIEW)("src/[a].ts", 6), false);
});

test("a new entry on the line a finding of the last review names runs where the correction added a test alone", () => {
  const fixture = corrected({ "checks/more.expect": "src/a.ts rest = 0\n" }, FINDING);
  const result = delta(fixture, proposal(1, { ...REST, expect: "checks/more.expect" }));
  assert.equal(result.code, 0, shown(result));
  assert.deepEqual(runs(fixture), ["checks/more.expect"]);
});

test("the line a finding names is followed to where the correction moved it", () => {
  const fixture = corrected({ "src/a.ts": `// one\n// two\n${LINES.join("\n")}\n` }, FINDING);
  refused(fixture, ELSEWHERE, proposal(2, { line: 4, find: "a2 = 2", replace: "a2 = 7", expect: "checks/a2.expect" }));
  const result = delta(fixture, proposal(1, { ...REST, line: 6 }));
  assert.equal(result.code, 0, shown(result));
  assert.deepEqual(runs(fixture), ["checks/rest.expect"]);
});

test("a new entry is held to what a first review's is: its criterion's words, one per criterion, a line that runs", () => {
  const fixture = corrected({ "src/a.ts": `${LINES.join("\n")}\nexport const a3 = 3;\n// a note\n`, "checks/a3.expect": "src/a.ts a3 = 3\n" });
  refused(fixture, /mutants entry 2 has no says/, CAUGHT_ONE, proposal(1, { ...A3, says: null }));
  refused(fixture, /mutants entry 1 names criterion 1, and its says is how criterion 2 opens/, proposal(1, { ...A3, says: "a2 reads two" }));
  refused(fixture, /criterion 1 has 2 mutants; propose one per criterion/, proposal(1, A3), proposal(1, { ...A3, replace: "a3 = 5" }));
  refused(fixture, /breaks src\/a\.ts:7, a line that opens with the comment marker/, proposal(1, { ...A3, line: 7, find: "note", replace: "word" }));
  refused(fixture, /find occurs 0 times on src\/a\.ts:6/, proposal(1, { ...A3, find: "a3 = 33" }));
});

test("a new entry beside a sibling's uncommitted work stays owed, as a first review's does", () => {
  const fixture = branch();
  write(fixture.root, "docs/b.md", "a-two is mid-build\n");
  const result = delta(fixture, proposal(1, A3));
  assert.equal(result.code, 0, shown(result));
  assert.match(result.out, /no mutant ran: .*so 1 proposal stays owed to the intent review only once this item records no more: its next record runs it$/m);
  assert.equal(recorded(fixture).mutants[2].caught, undefined);
});

test("where history no longer holds the commit the last review read, every line may be one the correction changed", () => {
  const fixture = branch();
  write(fixture.root, REVIEW, read(fixture.root, REVIEW).replace(/^commit: .*$/m, "commit: 1111111111111111111111111111111111111111"));
  git(fixture.root, ["commit", "-qam", "a record whose commit is gone"]);
  assert.equal(correctedLines(fixture.root, REVIEW)("src/a.ts", 5), true);
  assert.equal(correctedLines(fixture.root, ".specs-inferno/intents/alpha/reviews/a-two.yaml")("src/a.ts", 6), false, "no review on record corrects nothing");
});

test("the same words broken on a line the correction added are a mutant of their own, beside the one that holds them elsewhere", () => {
  const fixture = corrected({ "src/a.ts": `${LINES.join("\n")}\nexport const b1 = { a = 1 };\n` });

  const result = delta(fixture, proposal(1, { line: 6 }));

  assert.deepEqual(runs(fixture), ["checks/one.expect"], shown(result));
  assert.deepEqual(recorded(fixture).mutants.map((m) => [m.criterion, m.line, m.caught]), [["1", "1", "yes"], ["2", "2", "yes"], ["1", "6", "no"]]);
});

test("a caught mutant copied as recorded stays the carried one where the correction moved its line", () => {
  const fixture = corrected({ "src/a.ts": `${[...LINES.slice(1), LINES[0]].join("\n")}\n` });
  assert.equal(correctedLines(fixture.root, REVIEW)("src/a.ts", 5), true, "the line it moved to is one the correction changed");

  refused(fixture, /To give a carried mutant another test, write that entry again \(src\/a\.ts:5, /, proposal(1, { expect: "checks/rest.expect" }));

  const result = delta(fixture, CAUGHT_ONE);

  assert.equal(result.code, 0, shown(result));
  assert.deepEqual(runs(fixture), ["checks/one.expect"], "the diff does not carry it there, so the one entry runs again, once");
  assert.deepEqual(recorded(fixture).mutants.map((m) => [m.criterion, m.caught]), [["1", "yes"], ["2", "yes"]]);
});

test("an answer to an entry without a verdict takes its place on any line, and an entry for another criterion on the correction's line stands beside", () => {
  const fixture = mutantRepo();
  write(fixture.root, REVIEW, withMutants(CAUGHT_ONE.replace(/test: .*\n/, "test: node checks/none.cjs\n"), STRONG_TWO));
  assert.equal(record(fixture).code, 0);
  assert.deepEqual(recorded(fixture).mutants.map((m) => m.caught), ["none", "yes"]);
  write(fixture.root, "src/a.ts", `${read(fixture.root, "src/a.ts")}export const a3 = 3;\n`);
  write(fixture.root, "checks/a3.expect", "src/a.ts a3 = 3\n");
  git(fixture.root, ["add", "-A"]);
  git(fixture.root, ["commit", "-qm", "the correction"]);
  const line = read(fixture.root, "src/a.ts").split("\n").indexOf("export const a3 = 3;") + 1;
  runs(fixture);

  const result = delta(fixture, `${CAUGHT_ONE}    was: node checks/none.cjs\n`, proposal(2, { ...A3, line }));

  assert.equal(result.code, 0, shown(result));
  assert.deepEqual(runs(fixture), ["checks/one.expect", "checks/a3.expect"]);
  assert.deepEqual(recorded(fixture).mutants.map((m) => [m.criterion, m.replace, m.was, m.caught]),
    [["2", "a2 = 8", undefined, "yes"], ["1", "a = 7", undefined, "yes"], ["2", "a3 = 4", undefined, "yes"]], "a test that judged nothing is no first test");

  // On the correction's own line an answer is one entry too, never an answer and a new entry.
  const again = mutantRepo({ files: { "checks/a3.expect": "src/a.ts a3 = 3\n" } });
  write(again.root, REVIEW, withMutants(CAUGHT_ONE.replace(/test: .*\n/, "test: node checks/none.cjs\n"), STRONG_TWO));
  assert.equal(record(again).code, 0);
  write(again.root, "src/a.ts", `${read(again.root, "src/a.ts")}export const a3 = 3;\n`);
  git(again.root, ["commit", "-qam", "the correction"]);
  runs(again);
  const own = delta(again, proposal(1, { ...A3, line }));
  assert.equal(own.code, 0, shown(own));
  assert.deepEqual(runs(again), ["checks/a3.expect"]);
  assert.deepEqual(recorded(again).mutants.map((m) => [m.criterion, m.caught]), [["2", "yes"], ["1", "yes"]]);
});
