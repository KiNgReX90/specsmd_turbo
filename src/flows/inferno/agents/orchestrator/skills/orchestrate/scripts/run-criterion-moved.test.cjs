const assert = require("node:assert/strict");
const test = require("node:test");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const { INTENT_TREE, git, nextReviewer, run, worktree, write } = require("./review-fixture.cjs");
const {
  A_EDITABLE, A_ONE, CAUGHT_ONE, INTENT_REVIEW, REVIEW, STRONG_TWO, SURVIVES_TWO, itemReview, itemSpec, mutantRepo, proposal, read, record, runs,
  withMutants,
} = require("./run-review-mutants-fixture.cjs");
const { itemProofs, mutantGaps, retaken } = require("./run-mutant-coverage.cjs");
const { carryItem, withWords } = require("./run-criterion-moved.cjs");
const { agree, opened } = require("./run-criterion-says.cjs");
const { parseYaml } = require("./run-lib.cjs");

// A recorded entry that repeats its criterion's words under `says` counts for the one criterion
// those words open as the spec stands, never for its number alone. A commit of the spec that
// inserts or removes a criterion then credits nothing to a neighbour, and the next record writes
// each entry under the number its words open.

const SPEC = ".specs-inferno/intents/alpha/work-items/a-one.md";
const DIR = ".specs-inferno/intents/alpha";
const X = "the page shows the total in cents";
const EDITABLE = [...A_EDITABLE, "checks/a2.expect", "src/notice.html", "checks/notice.test.cjs"];
const COPY = "Gift cards never expire at all.";
const CENTS = "Every total is shown in cents.";
const PIN = `pins:\n  - criterion: 2\n    says: a2 reads two\n    file: src/notice.html\n    test: checks/notice.test.cjs\n    text: "${COPY}"\n`;
const FINDING = "findings:\n  - criterion: a-one:1\n    file: src/a.ts\n    line: 1\n    evidence: read it\n    fix: test it\n    severity: minor\n    owner: a-one\n";
const shown = (result) => result.out + result.err;
const owes = (...pairs) => [`a-one owes a caught mutant or a checked pin for criteria ${pairs.map(([n, text]) => `${n} "${text}"`).join(", ")}`];
const doc = (tree, rel) => parseYaml(read(tree, rel));
const numbers = (list) => (list || []).map((entry) => [entry.criterion, entry.says, entry.caught]);

/** A caught item mutant recorded under criterion `n` with the words `says`. */
const entry = (n, says) => ({ criterion: String(n), says, file: "src/a.ts", line: "1", find: "x", replace: "y", test: "node --test", caught: "yes" });

const [A, B, C, D] = ["`a` passes: the first thing holds", "`b` passes: the second thing holds", "`c` passes: the third thing holds", "`d` passes: the fourth thing holds"];
const four = (text) => text.split(" ").slice(0, 4).join(" ");
const RECORDED = [A, B, C].map((text, index) => entry(index + 1, four(text)));
const gaps = (criteria, { mutants = RECORDED, pins = [], intent = [], intentPins = [] } = {}) =>
  mutantGaps([{ id: "a-one", criteria, mutants, pins, tested: true }], intent, intentPins);

test("an entry with says holds the one criterion its words open, wherever a spec change put it", () => {
  const again = `${A}, and again`;
  for (const [criteria, expected, why] of [
    [[A, B, C], [], "as recorded"],
    [[A, `${B}, with more words`, C], [], "words appended keep the mutant"],
    [[A, X, B, C], owes([2, X]), "a criterion inserted mid-list is owed"],
    [[C, B, A], [], "reordered"],
    [[A, C, D], owes([3, D]), "the mutant of a removed criterion holds none"],
    [[A, B, C, again], owes([1, A], [4, again]), "words two criteria open hold neither"],
  ]) assert.deepEqual(gaps(criteria), expected, why);
});

test("words that are the whole of one criterion name that one, and an entry without says goes by its number", () => {
  const again = `${A}, and again`;
  assert.deepEqual(opened([again, A, B], A), [1]);
  assert.deepEqual(opened([again, A, B], four(A)), [0, 1]);
  assert.deepEqual(opened([A, B], "**"), [], "no word opens nothing");
  assert.deepEqual(gaps([again, A, B], { mutants: [entry(1, A), entry(2, four(B))] }), owes([1, again]));
  assert.deepEqual(gaps([X, A], { mutants: [entry(1, undefined)] }), owes([2, A]), "a released flow's entry");
});

test("two entries may be one mutant only while the words of one open the other's, or one repeats none", () => {
  for (const [one, other, expected] of [["a2 reads", "a2 reads two", true], ["a2 reads two", "a2 reads two", true], [undefined, "a2 reads", true], ["a2 reads", "a reads", false]]) {
    assert.deepEqual([agree({ says: one }, { says: other }), agree({ says: other }, { says: one })], [expected, expected], `${one}, ${other}`);
  }
});

test("a pin and an entry of the intent review that repeat their words count the same way", () => {
  assert.deepEqual(gaps([X, A], { mutants: [], pins: [entry(1, four(A))] }), owes([1, X]));
  const named = (n, says) => ({ ...entry(n, says), criterion: n });
  assert.deepEqual(gaps([X, A], { mutants: [], intent: [named("a-one:1", four(A))] }), owes([1, X]));
  assert.deepEqual(gaps([X, A], { mutants: [], intentPins: [named("a-one:1", four(A))] }), owes([1, X]));
  assert.deepEqual(gaps([X, A], { mutants: [], intent: [named("a-one:1", undefined)] }), owes([2, A]), "without says its number counts");
  assert.deepEqual(gaps([X, A], { mutants: [], intent: [named("a-two:2", four(A))] }), owes([1, X], [2, A]), "another item's never counts");
});

/** The intent worktree with a-one's criteria and copy, its scan collected, and a-one's first review `body` recorded over `dirty`. */
function reviewed(body, dirty = {}) {
  const fixture = mutantRepo({ files: {
    "src/notice.html": `<p>${COPY}</p>\n<p>${CENTS}</p>\n`, "checks/notice.test.cjs": `says("${COPY}");\nsays("${CENTS}");\n`,
    "checks/moved.expect": "src/notice.html a2 = 2\n",
    "checks/again.expect": "src/a.ts a2 = 2\n",
  } });
  const tree = worktree(fixture, INTENT_TREE);
  write(tree, SPEC, itemSpec("a-one", A_ONE, EDITABLE));
  write(tree, `${DIR}/scan.yaml`, "lines: []\n");
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", "the plan and the scan"]);
  for (const [rel, text] of Object.entries(dirty)) write(tree, rel, text);
  write(tree, REVIEW, body);
  const first = record(fixture, [], tree);
  const busy = Object.keys(dirty).length > 0;
  assert.equal(first.code, !busy && body.includes(SURVIVES_TWO) ? 2 : 0, shown(first));
  if (busy) git(tree, ["checkout", "--", ...Object.keys(dirty)]);
  runs(fixture);
  return { fixture, tree };
}

/** Commit the spec alone with these criteria. */
function respelled(tree, criteria) {
  write(tree, SPEC, itemSpec("a-one", criteria, EDITABLE));
  git(tree, ["commit", "-qm", "the criteria of a-one", "--", SPEC]);
}

let touched = 0;
/** Commit a change of a-one's code, by default one that moves no line, so its review is owed again. */
function touch(tree, two = "export const a2 = 2;") {
  touched += 1;
  write(tree, "src/a.ts", `export const a = 1;\n${two}\n// ${touched}\n`);
  git(tree, ["commit", "-qam", `a correction ${touched}`]);
}

/** a-one's delta review after a correction, both lenses clean, with `body` as its reviewer wrote it. */
function delta(fixture, tree, body = "", two = undefined) {
  touch(tree, two);
  assert.equal(run(fixture, ["review", "--item", "a-one", "--tree", tree]).code, 3);
  write(tree, REVIEW, itemReview(body));
  write(tree, `${DIR}/reviews/quality/a-one.yaml`, "item: a-one\nverdict: clean\nfiles: [src/a.ts]\n");
  return record(fixture, ["--quality-reviewer", `${nextReviewer(tree)}-q`], tree);
}

/** Dispatch the intent review, write what its reviewer wrote, and record it. */
function intentReview(fixture, tree, body) {
  assert.equal(run(fixture, ["review", "--tree", tree]).code, 3);
  write(tree, INTENT_REVIEW, body);
  return run(fixture, ["review", "--tree", tree, "--reviewer", nextReviewer(tree)]);
}

const ownOne = (n, extra = {}) => proposal(`a-one:${n}`, { find: "const a =", replace: "const b =", expect: "checks/one.expect", ...extra });

test("a delta record writes each mutant and pin under the number its words open, says so, and leaves the inserted criterion to the intent review", () => {
  const { fixture, tree } = reviewed(`${withMutants(CAUGHT_ONE, STRONG_TWO)}${PIN}`);
  respelled(tree, [A_ONE[0], X, A_ONE[1]]);

  const result = delta(fixture, tree);

  assert.equal(result.code, 0, shown(result));
  assert.deepEqual(runs(fixture), [], "a caught entry is carried, never run again");
  assert.deepEqual(result.out.split("\n").filter((line) => /^(MUTANT|PIN) /.test(line)),
    ["MUTANT 2 is criterion 3 now: the spec moved it", "PIN 2 is criterion 3 now: the spec moved it"]);
  assert.deepEqual(numbers(doc(tree, REVIEW).mutants), [["1", "a reads one", "yes"], ["3", "a2 reads two", "yes"]]);
  assert.deepEqual(doc(tree, REVIEW).pins.map((pin) => [pin.criterion, pin.says]), [["3", "a2 reads two"]]);

  const refused = intentReview(fixture, tree, "verdict: clean\n");
  assert.match(refused.err, new RegExp(`verdict clean while ${owes([2, X])[0]}\\. Propose`), shown(refused));
  write(tree, INTENT_REVIEW, `verdict: clean\nmutants:\n${ownOne(2)}`);
  const recorded = run(fixture, ["review", "--tree", tree, "--reviewer", nextReviewer(tree)]);
  assert.equal(recorded.code, 0, shown(recorded));
  assert.deepEqual(runs(fixture), ["checks/one.expect"]);
});

test("a delta record keeps an entry whose words open no criterion or several, and says what the intent review owes", () => {
  const { fixture, tree } = reviewed(`${withMutants(CAUGHT_ONE, STRONG_TWO)}${PIN}`);
  respelled(tree, ["a reads one", X, "a reads one, and again"]);

  // The line mutant 2 broke is rewritten too: it holds no criterion, so nothing more is said of it.
  const result = delta(fixture, tree, "", "export const a2 = 1 + 1;");

  assert.equal(result.code, 0, shown(result));
  assert.deepEqual(result.out.split("\n").filter((line) => /^(MUTANT|PIN) /.test(line)), [
    'MUTANT 2 holds no criterion as the spec stands: its says "a2 reads two" opens no criterion of a-one; ' +
      "the intent review owes criteria 2 a caught mutant or a checked pin",
    'PIN 2 holds no criterion as the spec stands: its says "a2 reads two" opens no criterion of a-one; ' +
      "the intent review owes criteria 2 a caught mutant or a checked pin",
  ], "the whole text of criterion 1 still names it");
  assert.deepEqual(numbers(doc(tree, REVIEW).mutants), [["1", "a reads one", "yes"], ["2", "a2 reads two", "yes"]], "the entry stays as recorded");

  respelled(tree, ["a reads one, by hand", "a2 reads two", "a reads one, and again"]);
  const alike = delta(fixture, tree);
  assert.deepEqual(alike.out.split("\n").filter((line) => /^(MUTANT|PIN) /.test(line)), [
    'MUTANT 1 holds no criterion as the spec stands: its says "a reads one" opens criteria 1 and 3 alike; ' +
      "the intent review owes criteria 1, 3 a caught mutant or a checked pin",
  ], shown(alike));
  assert.deepEqual(mutantGaps(itemProofs(tree, "alpha", ["a-one"]), []), owes([1, "a reads one, by hand"], [3, "a reads one, and again"]));
});

test("a survivor the reviewer gives another test under its recorded number runs under the number its words open", () => {
  const { fixture, tree } = reviewed(withMutants(CAUGHT_ONE, SURVIVES_TWO));
  respelled(tree, [A_ONE[0], X, A_ONE[1]]);

  const result = delta(fixture, tree, `mutants:\n${STRONG_TWO}`);

  assert.equal(result.code, 0, shown(result));
  assert.deepEqual(runs(fixture), ["checks/a2.expect"]);
  assert.deepEqual(numbers(doc(tree, REVIEW).mutants), [["1", "a reads one", "yes"], ["3", "a2 reads two", "yes"]]);
});

const words = (list) => (list || []).map((entry) => [entry.criterion, entry.says]);
const withdrawnLines = (result) => result.out.split("\n").filter((line) => /is withdrawn/.test(line));

test("a mutant an item's delta review withdrew stays withdrawn when the spec moves its criterion, and names no neighbour", () => {
  const { fixture, tree } = reviewed(withMutants(CAUGHT_ONE, SURVIVES_TWO));
  // The survivor's criterion moves first: its copy as recorded, its words left out, still names it.
  respelled(tree, [A_ONE[0], X, A_ONE[1]]);
  const copy = SURVIVES_TWO.replace("    says: a2 reads two\n", "");
  const first = delta(fixture, tree, `withdrawn:\n${copy}    reason: a mistake\n`);
  assert.equal(first.code, 0, shown(first));
  assert.deepEqual(words(doc(tree, REVIEW).withdrawn), [["3", "a2 reads two"]]);
  const owed = (n) => [`MUTANT ${n} (src/a.ts:2, find "a2 = 2") is withdrawn; the intent review owes criterion ${n} a caught mutant or a checked pin`];
  assert.deepEqual(withdrawnLines(first), owed(3));

  respelled(tree, [A_ONE[0], X, "the notes read docs", A_ONE[1]]);
  const repeated = SURVIVES_TWO.replace("criterion: 2", "criterion: 4");
  const moved = delta(fixture, tree, `withdrawn:\n${repeated}    reason: a mistake\n`);
  assert.equal(moved.code, 0, shown(moved));
  assert.deepEqual(words(doc(tree, REVIEW).withdrawn), [["4", "a2 reads two"]]);
  assert.deepEqual(withdrawnLines(moved), owed(4));

  // The same mistake for a new criterion at the withdrawn one's recorded number is another mutant.
  respelled(tree, [A_ONE[0], X, "the notes read docs", "the count reads a2", A_ONE[1]]);
  const other = SURVIVES_TWO.replace("criterion: 2\n    says: a2 reads two\n", "criterion: 4\n    says: the count reads a2\n");
  assert.deepEqual(runs(fixture), [], "it never runs again");
  const neighbour = delta(fixture, tree, `mutants:\n${other}`, "export const a2 = 2; // the count");
  assert.equal(neighbour.code, 2, shown(neighbour));
  assert.deepEqual(runs(fixture), ["checks/two.expect"]);
  assert.deepEqual(numbers(doc(tree, REVIEW).mutants), [["1", "a reads one", "yes"], ["4", "the count reads a2", "no"]]);
  assert.deepEqual(words(doc(tree, REVIEW).withdrawn), [["5", "a2 reads two"]]);
});

test("a withdrawn mutant whose words open no criterion any more is owed at no number", () => {
  const { fixture, tree } = reviewed(withMutants(CAUGHT_ONE, SURVIVES_TWO));
  assert.equal(delta(fixture, tree, `withdrawn:\n${SURVIVES_TWO}    reason: a mistake\n`).code, 0);
  respelled(tree, [A_ONE[0], X]);

  const result = delta(fixture, tree);

  assert.equal(result.code, 0, shown(result));
  assert.deepEqual(withdrawnLines(result), []);
  assert.deepEqual(words(doc(tree, REVIEW).withdrawn), [["2", "a2 reads two"]], "it stays as recorded");
});

test("an entry an item's delta review gave another test keeps its words and its first test through every move of its criterion", () => {
  const { fixture, tree } = reviewed(withMutants(CAUGHT_ONE, SURVIVES_TWO));
  respelled(tree, [A_ONE[0], X, A_ONE[1]]);
  // The correction moved the line into another file, so the copy names that file and, still, the recorded number.
  write(tree, "src/notice.html", `<p>${COPY}</p>\nexport const a2 = 2;\n`);
  const copy = SURVIVES_TWO.replace("file: src/a.ts", "file: src/notice.html").replace("checks/two.expect", "checks/moved.expect");
  const first = delta(fixture, tree, `mutants:\n${copy}`, "");
  assert.equal(first.code, 0, shown(first));
  assert.deepEqual(runs(fixture), ["checks/moved.expect"]);
  const held = () => doc(tree, REVIEW).mutants.map((one) => [one.criterion, one.says, one.file, one.caught, one.was]);
  const two = (n) => [n, "a2 reads two", "src/notice.html", "yes", "node checks/has.cjs checks/two.expect ../runs.log"];
  assert.deepEqual(held()[1], two("3"));

  respelled(tree, A_ONE);
  const again = delta(fixture, tree, "", "");
  assert.equal(again.code, 0, shown(again));
  assert.deepEqual(runs(fixture), [], "it is carried, never run again");
  assert.deepEqual(held()[1], two("2"));
});

test("a mutant a delta review adds on its correction's line names the spec as it stands, whatever a recorded one was numbered", () => {
  const moved = [[A_ONE[0], X, A_ONE[1]], "3"];
  const gone = [[A_ONE[0], X], "2"];
  for (const [[criteria, kept], expect, line] of [[moved, "a2", 2], [gone, "a2", 2], [gone, "again", 2], [gone, "again", 1]]) {
    const { fixture, tree } = reviewed(withMutants(CAUGHT_ONE, STRONG_TWO));
    respelled(tree, criteria);
    // The mistake recorded for criterion 2, with its test or another, now for the criterion at that number.
    const added = STRONG_TWO.replace("says: a2 reads two", "says: the page shows the total").replace("line: 2", `line: ${line}`).replace("checks/a2", `checks/${expect}`);
    const result = delta(fixture, tree, `mutants:\n${added}`, "export const a2 = 2; // in cents");

    assert.equal(result.code, 0, shown(result));
    // The correction rewrote the line of the recorded one in place, so while its words open a criterion it runs again too.
    assert.deepEqual(runs(fixture), [...(kept === "3" ? ["checks/a2.expect"] : []), `checks/${expect}.expect`], kept);
    assert.deepEqual(numbers(doc(tree, REVIEW).mutants), [["1", "a reads one", "yes"], [kept, "a2 reads two", "yes"], ["2", "the page shows the total", "yes"]]);
    const closed = intentReview(fixture, tree, "verdict: clean\n");
    assert.equal(closed.code, 0, shown(closed));
    assert.deepEqual(runs(fixture), []);
  }
});

test("a proposal still owed runs under the number its words open, once, and the intent review's own entries follow a later change", () => {
  const { fixture, tree } = reviewed(withMutants(CAUGHT_ONE, STRONG_TWO), { "docs/b.md": "a-two is mid-build\n" });
  respelled(tree, [A_ONE[0], X, A_ONE[1]]);
  const refused = intentReview(fixture, tree, "verdict: clean\n");
  assert.match(refused.err, new RegExp(`verdict clean while a-one owes a caught mutant or a checked pin for criteria 2 "${X}" \\(no item review read`), shown(refused));
  assert.deepEqual(runs(fixture), []);
  write(tree, INTENT_REVIEW, `verdict: fix\n${FINDING}mutants:\n${ownOne(2, { says: "the page shows the total" })}`);

  assert.equal(run(fixture, ["review", "--tree", tree, "--reviewer", nextReviewer(tree)]).code, 2);
  assert.deepEqual(runs(fixture).sort(), ["checks/a2.expect", "checks/one.expect", "checks/one.expect"]);
  assert.deepEqual(numbers(doc(tree, INTENT_REVIEW).mutants),
    [["a-one:1", "a reads one", "yes"], ["a-one:3", "a2 reads two", "yes"], ["a-one:2", "the page shows the total", "yes"]]);

  respelled(tree, ["the notes read docs", A_ONE[0], X, A_ONE[1]]);
  touch(tree);
  // The mistake recorded for a-one:1, proposed for the criterion now at that number: its words tell the two apart.
  const next = intentReview(fixture, tree, `verdict: clean\nmutants:\n${proposal("a-one:1", { says: "the notes read docs" })}`);
  assert.equal(next.code, 0, shown(next));
  assert.deepEqual(runs(fixture), ["checks/one.expect"], "only the new criterion's proposal runs: no recorded one is owed again");
  assert.deepEqual(doc(tree, INTENT_REVIEW).mutants.map((one) => one.criterion), ["a-one:2", "a-one:4", "a-one:3", "a-one:1"]);
});

test("a proposal still owed whose criterion is gone is run by no record", () => {
  const { fixture, tree } = reviewed(withMutants(CAUGHT_ONE, STRONG_TWO), { "docs/b.md": "a-two is mid-build\n" });
  respelled(tree, [A_ONE[0]]);

  const again = delta(fixture, tree);
  assert.equal(again.code, 0, shown(again));
  assert.match(again.out, /^MUTANT 2 holds no criterion as the spec stands: its says "a2 reads two" opens no criterion of a-one$/m);
  assert.deepEqual(runs(fixture), ["checks/one.expect"]);
  assert.deepEqual(numbers(doc(tree, REVIEW).mutants), [["1", "a reads one", "yes"], ["2", "a2 reads two", undefined]]);

  const result = intentReview(fixture, tree, "verdict: clean\n");
  assert.equal(result.code, 0, shown(result));
  assert.deepEqual(runs(fixture), []);
});

test("a withdrawn mutant stays withdrawn when the spec moves its criterion", () => {
  const { fixture, tree } = reviewed(withMutants(CAUGHT_ONE, STRONG_TWO), { "docs/b.md": "a-two is mid-build\n" });
  const withdrawn = `withdrawn:\n${STRONG_TWO.replace("criterion: 2\n    says: a2 reads two\n", "criterion: a-one:2\n")}    reason: a mistake\n`;
  const first = intentReview(fixture, tree, `verdict: fix\n${FINDING}${withdrawn}`);
  assert.equal(first.code, 2, shown(first));
  assert.deepEqual(runs(fixture), ["checks/one.expect"]);
  assert.deepEqual(doc(tree, INTENT_REVIEW).withdrawn.map((one) => [one.criterion, one.says]), [["a-one:2", "a2 reads two"]], "the runner keeps its words");
  respelled(tree, [A_ONE[0], X, A_ONE[1]]);
  touch(tree);

  const proposed = intentReview(fixture, tree, `verdict: fix\n${FINDING}mutants:\n${STRONG_TWO.replace("criterion: 2\n    says: a2 reads two\n", "criterion: a-one:3\n")}`);
  assert.match(proposed.err, /mutants entry 1 is withdrawn: leave it out of mutants/, shown(proposed));
  write(tree, INTENT_REVIEW, `verdict: fix\n${FINDING}`);
  const next = run(fixture, ["review", "--tree", tree, "--reviewer", nextReviewer(tree)]);

  assert.equal(next.code, 2, shown(next));
  assert.deepEqual(runs(fixture), [], "it never runs again");
  assert.deepEqual(numbers(doc(tree, INTENT_REVIEW).mutants), [["a-one:1", "a reads one", "yes"]]);
});

test("a proposal still owed is withdrawn as its item review recorded it, after the spec moved its criterion", () => {
  const { fixture, tree } = reviewed(withMutants(CAUGHT_ONE, STRONG_TWO), { "docs/b.md": "a-two is mid-build\n" });
  respelled(tree, [A_ONE[0], X, A_ONE[1]]);
  const result = intentReview(fixture, tree,
    `verdict: fix\n${FINDING}withdrawn:\n${STRONG_TWO.replace("criterion: 2\n", "criterion: a-one:2\n")}    reason: a mistake\n`);
  assert.equal(result.code, 2, shown(result));
  assert.match(result.out, /intent review fix, recorded/);
  assert.deepEqual(runs(fixture), ["checks/one.expect"]);
});

test("a recorded survivor is withdrawn by its copy without the words, under its recorded number, after the spec moved its criterion", () => {
  const { fixture, tree } = reviewed(withMutants(CAUGHT_ONE, SURVIVES_TWO), { "docs/b.md": "a-two is mid-build\n" });
  const first = intentReview(fixture, tree, `verdict: fix\n${FINDING}`);
  assert.equal(first.code, 2, shown(first));
  respelled(tree, [A_ONE[0], X, A_ONE[1]]);
  touch(tree);
  runs(fixture);

  const copy = SURVIVES_TWO.replace("criterion: 2\n    says: a2 reads two\n", "criterion: a-one:2\n");
  const result = intentReview(fixture, tree, `verdict: fix\n${FINDING}withdrawn:\n${copy}    reason: a mistake\n`);

  assert.equal(result.code, 2, shown(result));
  assert.match(result.out, /intent review fix, recorded/, shown(result));
  assert.deepEqual(runs(fixture), [], "it never runs again");
  assert.deepEqual(numbers(doc(tree, INTENT_REVIEW).mutants), [["a-one:1", "a reads one", "yes"]]);
  assert.deepEqual(doc(tree, INTENT_REVIEW).withdrawn.map((one) => one.says), ["a2 reads two"], "the runner gives it the words on record");
});

test("a deferred survivor stays deferred when the spec moves its criterion, and answers that criterion alone", () => {
  const { fixture, tree } = reviewed(withMutants(CAUGHT_ONE, SURVIVES_TWO), { "docs/b.md": "a-two is mid-build\n" });
  write(tree, `${DIR}/later.md`, "- src/a.ts:2 waits\n");
  write(tree, ".specs-inferno/standards/defer-findings.yaml", "survivors: true\n");
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", "the findings after the release"]);
  const first = intentReview(fixture, tree, "verdict: clean\n");
  assert.equal(first.code, 2, shown(first));
  const defer = spawnSync(process.execPath, [path.join(__dirname, "state-transition.cjs"), "defer-finding", "--intent", "alpha", "--entry", "1",
    "--to", "later.md", "--reason", "after the release"], { cwd: tree, encoding: "utf8", env: { ...process.env, XDG_CACHE_HOME: fixture.cache } });
  assert.equal(defer.status, 0, defer.stdout + defer.stderr);
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", "the survivor waits"]);
  respelled(tree, [A_ONE[0], X, A_ONE[1]]);
  touch(tree);
  runs(fixture);

  const refused = intentReview(fixture, tree, "verdict: clean\n");
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, new RegExp(`for criteria 2 "${X}" \\([^)]*\\)\\. Propose`), "criterion 3 is answered, the one at its old number is not");
  write(tree, INTENT_REVIEW, `verdict: clean\nmutants:\n${ownOne(2)}`);
  const recorded = run(fixture, ["review", "--tree", tree, "--reviewer", nextReviewer(tree)]);
  assert.equal(recorded.code, 0, shown(recorded));
  assert.deepEqual(runs(fixture), ["checks/one.expect"], "the deferred one never runs again");
});

test("a mutant moved by the intent review follows the words of its move", () => {
  const { fixture, tree } = reviewed(withMutants(CAUGHT_ONE, STRONG_TWO));
  const released = read(tree, REVIEW).replace(/ {4}says: .*\n/g, "").replace("criterion: 2", "criterion: 9");
  write(tree, REVIEW, released.replace("criterion: 1", "criterion: 2").replace("criterion: 9", "criterion: 1"));
  write(tree, INTENT_REVIEW, "verdict: clean\nmoved:\n  - from: a-one:1\n    criterion: a-one:2\n    says: a2 reads two\n" +
    "  - from: a-one:2\n    criterion: a-one:1\n    says: a reads one\n");
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", "reviews of a released flow, their numbers swapped"]);
  const held = () => itemProofs(tree, "alpha", ["a-one"])[0].mutants.map((one) => [one.criterion, one.find]).sort();
  assert.deepEqual(held(), [["1", "a = 1"], ["2", "a2 = 2"]]);

  respelled(tree, [A_ONE[0], X, A_ONE[1]]);

  assert.deepEqual(held(), [["1", "a = 1"], ["3", "a2 = 2"]]);
});

test("an earlier intent review's run of a mutant moved since keeps the words of the move", () => {
  const swapped = withMutants(CAUGHT_ONE, STRONG_TWO).replace(/ {4}says: .*\n/g, "")
    .replace("criterion: 2", "criterion: 9").replace("criterion: 1", "criterion: 2").replace("criterion: 9", "criterion: 1");
  const { fixture, tree } = reviewed(withMutants(CAUGHT_ONE, STRONG_TWO), { "docs/b.md": "a-two is mid-build\n" });
  write(tree, REVIEW, read(tree, REVIEW).replace(/mutants:\n[\s\S]*?(?=tree: )/, swapped.slice(swapped.indexOf("mutants:\n"))));
  git(tree, ["commit", "-qam", "a review of a released flow, its numbers swapped"]);
  assert.equal(intentReview(fixture, tree, `verdict: fix\n${FINDING}`).code, 2);
  assert.equal(runs(fixture).length, 2);
  touch(tree);
  const moves = "moved:\n  - from: a-one:1\n    criterion: a-one:2\n    says: a2 reads two\n  - from: a-one:2\n    criterion: a-one:1\n    says: a reads one\n";
  const moved = intentReview(fixture, tree, `verdict: clean\n${moves}`);
  assert.equal(moved.code, 0, shown(moved));
  assert.deepEqual(numbers(doc(tree, INTENT_REVIEW).mutants).sort(), [["a-one:1", "a reads one", "yes"], ["a-one:2", "a2 reads two", "yes"]]);

  respelled(tree, [A_ONE[0], X, A_ONE[1]]);
  touch(tree);
  const next = intentReview(fixture, tree, `verdict: clean\nmutants:\n${ownOne(2)}`);

  assert.equal(next.code, 0, shown(next));
  assert.deepEqual(runs(fixture), ["checks/one.expect"], "only the inserted criterion's proposal runs");
  assert.deepEqual(doc(tree, INTENT_REVIEW).mutants.map((one) => [one.criterion, one.find]).sort(),
    [["a-one:1", "a = 1"], ["a-one:2", "const a ="], ["a-one:3", "a2 = 2"]]);
});

test("a move of an entry whose words were checked stays refused after the spec moved its criterion", () => {
  const { fixture, tree } = reviewed(withMutants(CAUGHT_ONE, STRONG_TWO));
  respelled(tree, [A_ONE[0], X, A_ONE[1]]);
  const result = intentReview(fixture, tree, `verdict: clean\nmoved:\n  - from: a-one:2\n    criterion: a-one:1\n    says: a reads one\n`);
  assert.equal(result.code, 2, shown(result));
  assert.match(result.err, /moves a-one:2, whose words the review of a-one checked when it recorded it; it holds the criterion they open/);
});

test("a pin of the intent review that repeats its words is carried under the number they open", () => {
  const { fixture, tree } = reviewed(withMutants(CAUGHT_ONE));
  const first = intentReview(fixture, tree, `verdict: clean\n${PIN.replace("criterion: 2", "criterion: a-one:2")}`);
  assert.equal(first.code, 0, shown(first));
  respelled(tree, [A_ONE[0], X, A_ONE[1]]);
  touch(tree);

  const next = intentReview(fixture, tree, `verdict: clean\nmutants:\n${ownOne(2)}`);

  assert.equal(next.code, 0, shown(next));
  assert.deepEqual(doc(tree, INTENT_REVIEW).pins.map((pin) => [pin.criterion, pin.says]), [["a-one:3", "a2 reads two"]]);
});

test("a pin the intent review writes for the criterion now at a recorded pin's number is another pin", () => {
  const pin = PIN.replace("criterion: 2\n    says: a2 reads two\n", "criterion: a-one:2\n");
  // On other copy it needs no words; on the same copy its words tell it from the recorded one.
  for (const [added, text] of [[pin.replace(COPY, CENTS), CENTS], [pin.replace("a-one:2\n", "a-one:2\n    says: the page shows the total\n"), COPY]]) {
    const { fixture, tree } = reviewed(withMutants(CAUGHT_ONE));
    assert.equal(intentReview(fixture, tree, `verdict: clean\n${pin}`).code, 0);
    respelled(tree, [A_ONE[0], X, A_ONE[1]]);
    touch(tree);

    const next = intentReview(fixture, tree, `verdict: clean\n${added}`);

    assert.equal(next.code, 0, shown(next));
    assert.deepEqual(doc(tree, INTENT_REVIEW).pins.map((one) => [one.criterion, one.text]), [["a-one:2", text], ["a-one:3", COPY]]);
  }
});

test("the line of an entry that holds no criterion names only what nothing else holds", () => {
  const lines = (criteria, mutants, pins = []) => carryItem({}, { mutants, pins }, "a-one", criteria).lines;
  const none = (n, text) => `MUTANT ${n} holds no criterion as the spec stands: its says ${JSON.stringify(four(text))} opens no criterion of a-one`;
  assert.deepEqual(lines([A, X, C], RECORDED), [`${none(2, B)}; the intent review owes criteria 2 a caught mutant or a checked pin`]);
  assert.deepEqual(lines([A, C], RECORDED), [none(2, B), "MUTANT 3 is criterion 2 now: the spec moved it"], "criterion 2 is held by the mutant moved to it");
  assert.deepEqual(lines([A, C], [RECORDED[0], RECORDED[1]], [entry(3, four(C))]), [none(2, B), "PIN 3 is criterion 2 now: the spec moved it"], "or by a pin");
  assert.deepEqual(lines([A, `${X} (gate: npm run check)`, C], RECORDED), [none(2, B)], "or by the gate");
  assert.deepEqual(lines([A, B], RECORDED), [none(3, C)], "or gone");
  assert.deepEqual(lines([A, X, C], RECORDED.map((one) => ({ ...one, says: undefined }))), [], "an entry without says is not judged");
});

test("the intent review's record writes the words of the criterion each of its own mutants and pins names, so a later change of the spec moves none", () => {
  const { fixture, tree } = reviewed(withMutants(CAUGHT_ONE));
  const pin = PIN.replace("criterion: 2\n    says: a2 reads two\n", "criterion: a-one:2\n");
  // The item's caught mutant given another test, as its reviewer writes it: with no words of its own.
  const again = CAUGHT_ONE.replace("criterion: 1\n    says: a reads one\n", "criterion: a-one:1\n").replace("../runs.log", "../runs.log again");
  const first = intentReview(fixture, tree, `verdict: clean\nmutants:\n${again}${pin}`);
  assert.equal(first.code, 0, shown(first));
  const recorded = doc(tree, INTENT_REVIEW);
  assert.deepEqual([...recorded.mutants, ...recorded.pins].map((one) => [one.criterion, one.says]), [["a-one:1", "a reads one"], ["a-one:2", "a2 reads two"]]);

  respelled(tree, [X, ...A_ONE]);

  const now = doc(tree, INTENT_REVIEW);
  const proofs = itemProofs(tree, "alpha", ["a-one"]);
  assert.match(mutantGaps(proofs, now.mutants, now.pins).join("\n"), new RegExp(`^a-one owes a caught mutant or a checked pin for criteria 1 "${X}" \\([^)]*\\)$`));
  assert.equal(retaken({ id: "a-one", criteria: proofs[0].criteria }, proofs[0].mutants[0], now.mutants), true, "the item's entry counts by its new test alone");
  const dispatched = run(fixture, ["review", "--tree", tree]);
  assert.equal(dispatched.code, 3, shown(dispatched));
});

test("two criteria of one text keep an entry of the intent review by its number", () => {
  const twins = [{ id: "a-one", criteria: [A, A, B] }];
  const list = [{ criterion: "a-one:2" }, { criterion: "a-one:3" }, { criterion: "a-one:3", says: "mine" }];
  assert.deepEqual(withWords(twins, list).map((one) => one.says), [undefined, B.split(" ").slice(0, 6).join(" "), "mine"]);
});
