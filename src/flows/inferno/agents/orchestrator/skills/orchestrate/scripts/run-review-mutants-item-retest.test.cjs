const assert = require("node:assert/strict");
const test = require("node:test");

const { git, write } = require("./review-fixture.cjs");
const {
  A_EDITABLE, A_ONE, CAUGHT_ONE, REVIEW, SURVIVES_TWO, itemReview, itemSpec, mutantRepo, proposal, read, record, runs, withMutants,
} = require("./run-review-mutants-fixture.cjs");
const { parseItemReview } = require("./run-review-file.cjs");

// An item's delta review may give a survivor another test, as the intent review may: a correction
// that renames or moves the case a survivor's test selects leaves that test green on code the
// corrected case catches. The reviewer writes the entry again with only `test` changed, on the line
// its find stands on now, and the record runs it with that test and keeps the old one as `was`. An
// entry no run has judged and a caught one (run-review-mutants-caught.test.cjs) take one the same way. A record with a survivor to run again
// refuses a busy tree, where the survivor would lose its verdict and leave the record.

const LEDGER = ".specs-inferno/state.yaml";
const SPEC = ".specs-inferno/intents/alpha/work-items/a-one.md";
const OLD_TEST = "node checks/has.cjs checks/two.expect ../runs.log";
const NEW_TEST = "node checks/has.cjs checks/new.expect ../runs.log";
const ONE_TEST = "node checks/has.cjs checks/one.expect ../runs.log";
const TWO = { line: 2, find: "a2 = 2", replace: "a2 = 8" };
const shown = (result) => result.out + result.err;
const recorded = (fixture) => parseItemReview(fixture.root, REVIEW, "a-one", { recorded: true });

/** Criterion 2's entry again, by default with only its test changed. */
const again = (changes = {}) => proposal(2, { ...TWO, expect: "checks/new.expect", ...changes });

/** Commit a correction: `files` as given, beside a case under a new name that reads the value of a2. */
function corrected(fixture, files = {}) {
  for (const [rel, body] of Object.entries({ "checks/new.expect": "src/a.ts a2 = 2\n", ...files })) write(fixture.root, rel, body);
  git(fixture.root, ["add", "-A"]);
  git(fixture.root, ["commit", "-qm", "the correction renames the case"]);
}

/** a-one's first review recorded with criterion 2 a survivor, then a correction. */
function survivor(files = {}) {
  const fixture = mutantRepo();
  write(fixture.root, REVIEW, withMutants(CAUGHT_ONE, SURVIVES_TWO));
  const first = record(fixture);
  assert.equal(first.code, 2, shown(first));
  assert.match(first.out, /mutants: 2 ran, 1 caught, 1 survived/);
  runs(fixture);
  corrected(fixture, files);
  return fixture;
}

/** a-one's first review recorded beside a sibling's uncommitted work, so no run judged its entries; the tree is clean again. */
function unjudged() {
  const fixture = mutantRepo();
  write(fixture.root, "docs/b.md", "a-two is mid-build\n");
  write(fixture.root, REVIEW, withMutants(CAUGHT_ONE, SURVIVES_TWO));
  const first = record(fixture);
  assert.equal(first.code, 0, shown(first));
  assert.match(first.out, /no mutant ran: .*docs\/b\.md, so 2 proposals stay owed to the intent review only once this item records no more: its next record runs them$/m);
  git(fixture.root, ["checkout", "--", "docs/b.md"]);
  return fixture;
}

function delta(fixture, ...entries) {
  write(fixture.root, REVIEW, itemReview(`mutants:\n${entries.join("")}`));
  return record(fixture);
}

/** The delta's `entry` is refused as new with `pattern`, and nothing ran or was recorded. */
function refused(fixture, entry, pattern) {
  const before = read(fixture.root, LEDGER);
  const result = delta(fixture, entry);
  assert.equal(result.code, 2, shown(result));
  assert.match(result.err, /BAD_REVIEW.*mutants entry 1 is new/);
  assert.match(result.err, pattern);
  assert.equal(read(fixture.root, LEDGER), before);
  assert.deepEqual(runs(fixture), []);
  return result;
}

const ROUTE = (line, whose) => new RegExp(`To give its ${whose} another test, write that entry again \\(src/a\\.ts:${line}, find "a2 = 2", replace "a2 = 8"\\) with only test changed`);

for (const [name, was] of [["", ""], [", its old one written under was", `    was: ${OLD_TEST}\n`]]) {
  test(`a survivor written again with only its test changed${name} runs with it in an item's delta review`, () => {
    const fixture = survivor();

    const result = delta(fixture, `${again()}${was}`);

    assert.equal(result.code, 0, shown(result));
    assert.deepEqual(runs(fixture), ["checks/new.expect"], "only the survivor ran, with its new test");
    assert.match(result.out, /mutants: 1 ran, 1 caught, 0 survived/);
    const review = recorded(fixture);
    assert.equal(review.verdict, "clean");
    assert.deepEqual(review.findings, []);
    assert.deepEqual(review.mutants.map((m) => [m.criterion, m.says, m.test, m.was, m.caught]), [
      ["1", "a reads one", "node checks/has.cjs checks/one.expect ../runs.log", undefined, "yes"],
      ["2", "a2 reads two", NEW_TEST, OLD_TEST, "yes"],
    ]);
  });
}

test("a survivor whose new test misses too stays one, and costs its miss", () => {
  const fixture = survivor({ "checks/new.expect": "src/a.ts const\n" });

  const result = delta(fixture, again());

  assert.equal(result.code, 2, shown(result));
  assert.deepEqual(runs(fixture), ["checks/new.expect"]);
  assert.match(result.out, /^FINDING 2 src\/a\.ts:2: .*new\.expect.* stayed green.*the next review gives the mutant that test$/m);
  assert.match(read(fixture.root, LEDGER), /review_misses: 2/);
});

test("an entry that changes anything but the test of a survivor is new, and the refusal names the route", () => {
  const fixture = survivor();
  for (const changes of [{ line: 1 }, { find: "= 2" }, { replace: "a2 = 9" }, { file: "src/b.ts", line: 1 }]) {
    refused(fixture, again(changes), ROUTE(2, "survivor"));
  }
  refused(fixture, proposal(1, { ...TWO, expect: "checks/new.expect" }).replace("line: 2", "line: 1"), /is new/);
});

test("a caught entry takes another test on the line its find stands on now, and the refusal of its old line names that one", () => {
  const fixture = survivor({ "src/a.ts": "// the values\nexport const a = 1;\nexport const a2 = 2;\n", "checks/renamed.expect": "src/a.ts a = 1\n" });
  const renamed = (line) => proposal(1, { line, expect: "checks/renamed.expect" });
  refused(fixture, renamed(1), /To give a carried mutant another test, write that entry again \(src\/a\.ts:2, find "a = 1", replace "a = 7"\) with only test changed, as when a correction renamed the case its test selects/);

  const result = delta(fixture, renamed(2), again({ line: 3 }));

  assert.equal(result.code, 0, shown(result));
  assert.deepEqual(runs(fixture), ["checks/renamed.expect", "checks/new.expect"], "both run, each with its new test");
  assert.deepEqual(recorded(fixture).mutants.map((m) => [m.line, m.test, m.was, m.caught]), [
    ["2", ONE_TEST.replace("one", "renamed"), ONE_TEST, "yes"], ["3", NEW_TEST, OLD_TEST, "yes"],
  ]);
});

test("a caught entry given another test beside a sibling's work loses its catch and stays owed", () => {
  const fixture = unjudged();
  assert.equal(delta(fixture, again({ expect: "checks/a2.expect" })).code, 0);
  assert.equal(recorded(fixture).mutants[0].caught, "yes");
  runs(fixture);
  corrected(fixture, { "checks/renamed.expect": "src/a.ts a = 1\n" });
  write(fixture.root, "docs/b.md", "a-two is mid-build\n");

  const result = delta(fixture, proposal(1, { expect: "checks/renamed.expect" }));

  assert.equal(result.code, 0, shown(result));
  assert.match(result.out, /no mutant ran: .*so 1 proposal stays owed to the intent review only once this item records no more: its next record runs it$/m);
  assert.deepEqual(recorded(fixture).mutants.map((m) => [m.was, m.caught]), [[ONE_TEST, undefined], [OLD_TEST, "yes"]]);
});

test("a survivor given a test that is red on the tree as it is keeps its finding, and nothing is recorded", () => {
  const fixture = survivor({ "checks/new.expect": "src/a.ts a2 = 3\n" });
  const before = read(fixture.root, LEDGER);
  const result = delta(fixture, again());
  assert.equal(result.code, 2, shown(result));
  assert.match(result.err, /the rerun of the survivor for 2 read nothing: the test is red on the tree as it is.*Its finding stands and nothing is recorded/);
  assert.equal(read(fixture.root, LEDGER), before);
});

test("an entry no run has judged takes another test on the line its find stands on now", () => {
  const fixture = unjudged();
  corrected(fixture, { "src/a.ts": "// the values\nexport const a = 1;\nexport const a2 = 2;\n" });
  refused(fixture, again(), ROUTE(3, "entry no run has judged"));
  refused(fixture, again({ line: 3, replace: "a2 = 9" }), ROUTE(3, "entry no run has judged"));

  const result = delta(fixture, again({ line: 3 }));

  assert.equal(result.code, 0, shown(result));
  assert.deepEqual(runs(fixture), ["checks/one.expect", "checks/new.expect"]);
  assert.match(result.out, /mutants: 2 ran, 2 caught, 0 survived/);
  const review = recorded(fixture);
  assert.equal(review.verdict, "clean");
  assert.deepEqual(review.mutants.map((m) => [m.criterion, m.line, m.test, m.was, m.caught])[1], ["2", "3", NEW_TEST, OLD_TEST, "yes"]);
});

test("a survivor whose line a correction moved into another file of the item takes another test there", () => {
  const fixture = survivor({
    [SPEC]: itemSpec("a-one", A_ONE, [...A_EDITABLE, "src/c.ts"]),
    "src/a.ts": "export const a = 1;\nexport { a2 } from './c';\n", "src/c.ts": "export const a2 = 2;\n", "checks/new.expect": "src/c.ts a2 = 2\n",
  });

  refused(fixture, again(), /another test, write that entry again \(src\/c\.ts:1, find "a2 = 2"/);

  const result = delta(fixture, again({ file: "src/c.ts", line: 1 }));

  assert.equal(result.code, 0, shown(result));
  assert.deepEqual(runs(fixture), ["checks/new.expect"]);
  assert.deepEqual(recorded(fixture).mutants.map((m) => [m.criterion, m.file, m.line, m.caught])[1], ["2", "src/c.ts", "1", "yes"]);
});

test("a delta record with a survivor to run refuses a busy tree, and records once the tree is clean", () => {
  const fixture = survivor();
  const [ledger, head] = [read(fixture.root, LEDGER), git(fixture.root, ["rev-parse", "HEAD"])];
  const body = itemReview("");
  write(fixture.root, REVIEW, body);
  write(fixture.root, "docs/b.md", "a-two is mid-build\n");

  const busy = record(fixture);

  assert.equal(busy.code, 2, shown(busy));
  assert.match(busy.err, /ERROR \[DIRTY\] no mutant could run: the tree holds uncommitted work in docs\/b\.md, and the survivor of criterion 2 runs again in this record\. Nothing is recorded/);
  assert.deepEqual(runs(fixture), []);
  assert.equal(read(fixture.root, LEDGER), ledger, "the verdict and its misses stand");
  assert.equal(git(fixture.root, ["rev-parse", "HEAD"]), head);
  assert.equal(read(fixture.root, REVIEW), body, "the reviewer's file is as it wrote it");

  git(fixture.root, ["checkout", "--", "docs/b.md"]);
  const clean = delta(fixture, again());
  assert.equal(clean.code, 0, shown(clean));
  assert.deepEqual(runs(fixture), ["checks/new.expect"]);
});

test("a delta record whose carried entries no run has judged records beside a sibling's work and leaves them owed", () => {
  const fixture = unjudged();
  corrected(fixture);
  write(fixture.root, "docs/b.md", "a-two is mid-build\n");

  const result = delta(fixture, again());

  assert.equal(result.code, 0, shown(result));
  assert.match(result.out, /no mutant ran: .*so 2 proposals stay owed to the intent review only once this item records no more/);
  assert.deepEqual(runs(fixture), []);
  assert.deepEqual(recorded(fixture).mutants.map((m) => [m.test, m.was, m.caught])[1], [NEW_TEST, OLD_TEST, undefined]);
});

test("a copy of a survivor as recorded stays the carried one where a correction moved its line into another file", () => {
  const fixture = survivor({
    [SPEC]: itemSpec("a-one", A_ONE, [...A_EDITABLE, "src/c.ts"]),
    "src/a.ts": "export const a = 1;\nexport { a2 } from './c';\n", "src/c.ts": "export const a2 = 2;\n",
  });
  const result = delta(fixture, SURVIVES_TWO);
  assert.deepEqual(runs(fixture), ["checks/two.expect"], shown(result));
  assert.deepEqual(recorded(fixture).mutants.map((m) => [m.criterion, m.file, m.was])[1], ["2", "src/c.ts", undefined]);
});

test("an entry that carries its old test under was is refused on a wrong line, and gives a caught mutant its new test too", () => {
  const fixture = survivor({ "checks/renamed.expect": "src/a.ts a = 1\n" });
  refused(fixture, `${again({ line: 1 })}    was: ${OLD_TEST}\n`, ROUTE(2, "survivor"));

  const result = delta(fixture, `${proposal(1, { expect: "checks/renamed.expect" })}    was: ${ONE_TEST}\n`, again());

  assert.equal(result.code, 0, shown(result));
  assert.deepEqual(runs(fixture), ["checks/renamed.expect", "checks/new.expect"]);
  assert.deepEqual(recorded(fixture).mutants.map((m) => [m.was, m.caught]), [[ONE_TEST, "yes"], [OLD_TEST, "yes"]]);
});

test("on a line the correction changed too, a survivor's retest that names a wrong line is refused, and its copy stays the carried one", () => {
  const fixture = survivor({ "src/a.ts": "export const a = 1;\n// two\nexport const a2 = 2; // the total\n" });
  refused(fixture, again(), ROUTE(3, "survivor"));

  const copied = delta(fixture, SURVIVES_TWO.replace("line: 2", "line: 3"));

  assert.equal(copied.code, 2, shown(copied));
  assert.deepEqual(runs(fixture), ["checks/two.expect"], "the copy is no second mutant");
  assert.equal(recorded(fixture).mutants.length, 2);
});

test("a survivor's first entry, copied after it took another test, keeps the test it took", () => {
  const fixture = survivor({ "checks/new.expect": "src/a.ts const\n" });
  assert.equal(delta(fixture, again()).code, 2);
  runs(fixture);
  corrected(fixture);

  const result = delta(fixture, SURVIVES_TWO);

  assert.equal(result.code, 0, shown(result));
  assert.deepEqual(runs(fixture), ["checks/new.expect"]);
});
