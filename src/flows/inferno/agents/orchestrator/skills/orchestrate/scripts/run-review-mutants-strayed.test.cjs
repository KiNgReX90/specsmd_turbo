const assert = require("node:assert/strict");
const test = require("node:test");

const { git, nextReviewer, run, write } = require("./review-fixture.cjs");
const {
  A_EDITABLE, A_ONE, CAUGHT_ONE, INTENT_REVIEW, REVIEW, STRONG_TWO, caughtTree, itemReview, itemSpec, proposal, read, record, recordedByHand, runs,
  withMutants,
} = require("./run-review-mutants-fixture.cjs");
const { itemProofs, mutantGaps } = require("./run-mutant-coverage.cjs");
const { mutantsDue } = require("./run-review-due.cjs");
const { parseYaml } = require("./run-yaml.cjs");

// A caught mutant counts on the line it ran on, carried to HEAD by the diff since. Where its find
// stands on any other line, in its own file or another, no run judged that place: it counts for
// nothing there, and the next record, the item's or the intent's, runs it there with its own test.
// The intent review's own entries are held to the same.
//
// a-one owns checks/one.expect, so where a line moves that file names it by `= 1;` and never holds the find itself.

const SPEC = ".specs-inferno/intents/alpha/work-items/a-one.md";
const QUALITY = ".specs-inferno/intents/alpha/reviews/quality/a-one.yaml";
const LEDGER = "notes/ledger.jsonl";
const SECOND = "export const a2 = 2;\n";
const shown = (result) => result.out + result.err;
const GAP_ONE = 'a-one owes a caught mutant or a checked pin for criteria 1 "a reads one"';
const strayed = (from, to) => `${GAP_ONE} (its mutant was caught at ${from} and its find stands now at ${to}, where no run judged it: the next record runs it there)`;
const gaps = (tree, own = []) => mutantGaps(itemProofs(tree, "alpha", ["a-one"]), own);
const said = (criterion, to, from = "src/a.ts:1", find = "a = 1", when = "this") =>
  `MUTANT ${criterion} (${from}, find ${JSON.stringify(find)}) is followed to ${to}, where no run judged it: it runs again at ${when} record`;
const lines = (result) => result.out.split("\n");
/** The commit the entry of a-one's review for criterion `n` was read at. */
const atOf = (tree, n) => new RegExp(`criterion: ${n}\\n(?:.*\\n){7,9}? {4}at: ([0-9a-f]{40})\\n`).exec(read(tree, REVIEW))[1];

/** Commit a correction of a-one: `files` as given, and its spec owning `owned` besides its own paths. */
function corrected(tree, files, owned = []) {
  for (const [rel, body] of Object.entries(files)) write(tree, rel, body);
  if (owned.length > 0) write(tree, SPEC, itemSpec("a-one", A_ONE, [...A_EDITABLE, ...owned]));
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", "the correction"]);
}

/** a-one's delta review after its correction, both lenses clean, its body `body`. */
function deltaReview(fixture, tree, body = "") {
  const owed = run(fixture, ["review", "--item", "a-one", "--tree", tree]);
  assert.equal(owed.code, 3, shown(owed));
  write(tree, REVIEW, itemReview(body));
  write(tree, QUALITY, "item: a-one\nverdict: clean\nfiles: [src/a.ts]\n");
  return record(fixture, ["--quality-reviewer", `rev-q-${git(tree, ["rev-list", "--count", "HEAD"])}`], tree);
}

/** Write what the intent reviewer wrote and record it: `again` on the dispatch that is open, else on a fresh one. */
function intentReview(fixture, tree, body, again = false) {
  if (!again) assert.equal(run(fixture, ["review", "--tree", tree]).code, 3);
  write(tree, INTENT_REVIEW, body);
  return run(fixture, ["review", "--tree", tree, "--reviewer", nextReviewer(tree)]);
}

/** The value changes on a's line, and the note of the old one stands once in a file a-one owns and no test reads. */
function valueMoved(tree) {
  corrected(tree, {
    "src/a.ts": `export const a = 0 + 1;\n${SECOND}`, "checks/one.expect": "src/a.ts 0 + 1\n", [LEDGER]: '{"was":"a = 1"}\n',
  }, [LEDGER]);
}

const NEW_ONE = { find: "0 + 1", replace: "0 + 7" };

test("a line the diff only shifted counts as caught, runs no more and keeps the commit its run read it at", () => {
  const { fixture, tree } = caughtTree();
  const at = atOf(tree, 1);
  assert.equal(at, git(tree, ["rev-parse", "HEAD~1"]), "the record's own commit comes after its run");
  // The number it had holds the same words now, in a comment.
  corrected(tree, { "src/a.ts": `// a = 1\n// two\n// three\nexport const a = 1;\n${SECOND}` });

  const delta = deltaReview(fixture, tree);

  assert.equal(delta.code, 0, shown(delta));
  assert.doesNotMatch(delta.out, /^MUTANT/m);
  assert.deepEqual(runs(fixture), []);
  assert.equal(atOf(tree, 1), at);
  assert.deepEqual(gaps(tree), []);
});

test("a find that stands in a file its test never reads runs there, survives, and leaves its criterion to the line that holds the value", () => {
  const { fixture, tree } = caughtTree();
  valueMoved(tree);
  assert.deepEqual(gaps(tree), [strayed("src/a.ts:1", `${LEDGER}:1`)]);

  const delta = deltaReview(fixture, tree, `mutants:\n${proposal(1, NEW_ONE)}`);

  assert.equal(delta.code, 2, shown(delta));
  assert.ok(lines(delta).includes(said(1, `${LEDGER}:1`)), shown(delta));
  assert.match(delta.out, /^mutants: 2 ran, 1 caught, 1 survived, 0 without a verdict$/m);
  assert.deepEqual(runs(fixture), ["checks/one.expect", "checks/one.expect"]);
  assert.match(read(tree, REVIEW), new RegExp(`file: ${LEDGER}\\n {4}line: 1\\n(?:.*\\n){3} {4}caught: no\\n {4}at: ${git(tree, ["rev-parse", "HEAD~1"])}\\n`));
  assert.deepEqual(gaps(tree), [], "the mutant on the line that holds the value counts");
});

const row = (of) => `  { of: '${of}', box: 'small' },\n`;
const NONE = "console.log('running 0 tests\\n\\ntest result: ok. 0 passed; 0 failed; 1 filtered out');";
/** A test that reads the card's row alone, and selects no case once that row is gone. */
const CARD_TEST = `const rows = require('fs').readFileSync('src/rows.ts', 'utf8');\nif (!rows.includes("'card'")) ${NONE}\n` +
  "else if (rows.includes(\"'card', box: 'small'\")) console.log('# pass 1');\nelse { console.log('# fail 1'); process.exit(1); }\n";
const CARD = { file: "src/rows.ts", line: 2, find: "box: 'small'", replace: "box: 'none'" };
const cardProposal = (changes = {}, name = "card") => proposal(1, { ...CARD, ...changes }).replace(/test: .*\n/, `test: node checks/${name}.cjs\n`);

/** a-one's mutant for criterion 1 caught on the card's row of two that hold its find; with `old`, as a flow before the key recorded it. */
function cardCaught(old = false) {
  const files = { "src/rows.ts": `const rows = [\n${row("card")}${row("board")}];\n`, "checks/card.cjs": CARD_TEST, "checks/renamed.cjs": CARD_TEST };
  const { fixture, tree } = caughtTree({ files }, withMutants(cardProposal(), STRONG_TWO));
  if (old) {
    write(tree, REVIEW, read(tree, REVIEW).replace(/ {4}at: .*\n/g, ""));
    git(tree, ["commit", "-qam", "as the released flow recorded it"]);
  }
  return { fixture, tree };
}

/** A correction that rewrites src/rows.ts, which a-one owns from now on, beside a line of src/a.ts. */
const rowsNow = (tree, rows) => corrected(tree, { "src/a.ts": `export const a = 1; // read\n${SECOND}`, "src/rows.ts": rows }, ["src/rows.ts"]);

test("the find removed with its row stands on another row, where its test selects no case, so its criterion is owed and takes a proposal", () => {
  for (const old of [false, true]) {
    const { fixture, tree } = cardCaught(old);
    rowsNow(tree, `const rows = [\n${row("board")}];\n`);
    assert.deepEqual(gaps(tree), [strayed("src/rows.ts:2", "src/rows.ts:2, rewritten since its run")]);

    const delta = deltaReview(fixture, tree);

    assert.equal(delta.code, 0, shown(delta));
    assert.ok(lines(delta).includes(said(1, "src/rows.ts:2, rewritten since its run", "src/rows.ts:2", "box: 'small'")), shown(delta));
    assert.match(delta.out, /^MUTANT 1 no verdict: its test selects no test; the intent review owes criterion 1 a caught mutant or a checked pin$/m);
    assert.deepEqual(gaps(tree), [GAP_ONE]);
    const result = intentReview(fixture, tree, `verdict: clean\nmutants:\n${proposal("a-one:1")}`);
    assert.equal(result.code, 0, shown(result));
    assert.deepEqual(runs(fixture), ["checks/one.expect"]);
  }
});

test("the intent record that ran a strayed mutant and read no verdict promises no other run of it", () => {
  const { fixture, tree } = cardCaught();
  rowsNow(tree, `const rows = [\n${row("board")}];\n`);
  const result = intentReview(fixture, tree, "verdict: clean\n");
  assert.equal(result.code, 2, shown(result));
  assert.ok(result.err.includes(`verdict clean while ${GAP_ONE}. Propose one mutant`), shown(result));
});

test("given another test on the line it shifted to, a mutant runs on that line and not on the next row, which holds its find too", () => {
  const { fixture, tree } = cardCaught();
  rowsNow(tree, `// the rows\nconst rows = [\n${row("card")}${row("board")}];\n`);

  const delta = deltaReview(fixture, tree, `mutants:\n${cardProposal({ line: 3 }, "renamed")}`);

  assert.equal(delta.code, 0, shown(delta));
  assert.match(delta.out, /^mutants: 1 ran, 1 caught, 0 survived, 0 without a verdict$/m);
  assert.match(read(tree, REVIEW), /line: 3\n(?:.*\n){2} {4}test: node checks\/renamed\.cjs\n {4}was: node checks\/card\.cjs\n {4}caught: yes\n/);
});

test("a record that will run a strayed mutant is known before it starts, and one that only carries shifted ones has none to run", () => {
  const { tree } = caughtTree();
  const pending = () => {
    write(tree, REVIEW, itemReview(""));
    const due = mutantsDue(tree, { item: "a-one" });
    git(tree, ["checkout", "--", REVIEW]);
    return due;
  };
  corrected(tree, { "src/a.ts": `// the values\nexport const a = 1;\n${SECOND}` });
  assert.equal(pending(), false);
  corrected(tree, { "src/a.ts": `export { a } from './c';\n${SECOND}`, "src/c.ts": "export const a = 1;\n" }, ["src/c.ts"]);
  assert.equal(pending(), true);
});

test("an entry recorded before the key is read at the record whose tree holds its line: a shift counts and runs nothing", () => {
  const { fixture, tree } = caughtTree();
  recordedByHand(tree, itemReview(`findings: []\nmutants:\n${[CAUGHT_ONE, STRONG_TWO].map((one) => `${one}    caught: yes\n`).join("")}`));
  const at = git(tree, ["rev-parse", "HEAD"]);
  corrected(tree, { "src/a.ts": `// a = 1\n// two\n// three\nexport const a = 1;\n${SECOND}` });
  assert.deepEqual(gaps(tree), []);

  const delta = deltaReview(fixture, tree);

  assert.equal(delta.code, 0, shown(delta));
  assert.doesNotMatch(delta.out, /^MUTANT/m);
  assert.deepEqual(runs(fixture), []);
  assert.deepEqual(gaps(tree), []);
  assert.equal(atOf(tree, 1), at, "the record that carries it keeps the commit beside it from now on");
});

test("a find only the item's own test still holds is no place: nothing runs in the test, and a proposal on the product line counts", () => {
  const { fixture, tree } = caughtTree();
  // The product line leaves for a file a-one does not own.
  corrected(tree, {
    "src/a.ts": `export { a } from './moved';\n${SECOND}`, "src/moved.ts": "export const a = 1;\n", "src/a.test.ts": 'ok(html.includes("a = 1"));\n',
    "checks/one.expect": "src/moved.ts = 1;\n",
  }, ["src/a.test.ts"]);

  const delta = deltaReview(fixture, tree);

  assert.equal(delta.code, 0, shown(delta));
  assert.ok(lines(delta).includes('MUTANT 1 (src/a.ts:1, find "a = 1") no longer stands: src/a.ts:1 changed, and find no longer marks one line of it; ' +
    "src/a.test.ts:1 of a test file holds it, where a run breaks the test and not the code; the intent review owes criterion 1 a caught mutant or a checked pin"),
  shown(delta));
  assert.deepEqual(runs(fixture), []);
  assert.deepEqual(gaps(tree), [GAP_ONE]);
  const result = intentReview(fixture, tree, `verdict: clean\nmutants:\n${proposal("a-one:1", { file: "src/moved.ts" })}`);
  assert.equal(result.code, 0, shown(result));
  assert.deepEqual(runs(fixture), ["checks/one.expect"]);
});

test("beside a sibling's uncommitted work nothing is judged, so the mutant stays owed and the intent review runs it where it stands", () => {
  const { fixture, tree } = caughtTree();
  corrected(tree, { "src/a.ts": `export { a } from './c';\n${SECOND}`, "src/c.ts": "export const a = 1;\n", "checks/one.expect": "src/c.ts = 1;\n" }, ["src/c.ts"]);
  write(tree, "docs/b.md", "a-two is mid-build\n");

  const delta = deltaReview(fixture, tree);

  assert.equal(delta.code, 0, shown(delta));
  assert.ok(lines(delta).includes(said(1, "src/c.ts:1", undefined, undefined, "the next")), shown(delta));
  assert.match(delta.out, /^no mutant ran: .* so 1 proposal stays owed to the intent review/m);
  git(tree, ["checkout", "--", "docs/b.md"]);
  const result = intentReview(fixture, tree, "verdict: clean\n");
  assert.equal(result.code, 0, shown(result));
  assert.deepEqual(runs(fixture), ["checks/one.expect"]);
});

test("the intent review names an item's strayed mutant in its dispatch, and its record runs it as an owed one", () => {
  const { fixture, tree } = caughtTree();
  corrected(tree, { "src/a.ts": `export { a } from './c';\n${SECOND}`, "src/c.ts": "export const a = 1;\n", "checks/one.expect": "src/c.ts = 1;\n" }, ["src/c.ts"]);

  const dispatch = run(fixture, ["review", "--tree", tree, "--json"]);
  assert.deepEqual(JSON.parse(dispatch.out).strayed, ["a-one:1 src/a.ts:1 to src/c.ts:1"]);
  const printed = run(fixture, ["review", "--tree", tree]);
  assert.match(printed.out, /^ {2}followed a-one:1 src\/a\.ts:1 to src\/c\.ts:1, where no run judged it: it runs again at this record$/m);
  assert.equal(mutantsDue(tree, {}), false, "nothing is written yet");
  write(tree, INTENT_REVIEW, "verdict: clean\n");
  assert.equal(mutantsDue(tree, {}), true, "a record that plants it is kept out of a tree a check reads");

  const result = intentReview(fixture, tree, "verdict: clean\n", true);

  assert.equal(result.code, 0, shown(result));
  assert.ok(lines(result).includes(said("a-one:1", "src/c.ts:1")), shown(result));
  assert.deepEqual(runs(fixture), ["checks/one.expect"]);
  assert.match(read(tree, INTENT_REVIEW), /criterion: a-one:1\n {4}says: a reads one\n {4}file: src\/c\.ts\n {4}line: 1\n(?:.*\n){3} {4}caught: yes\n {4}at: [0-9a-f]{40}\n/);

  // Run once, it is the intent review's own: the next one neither names it nor runs it.
  write(tree, "docs/b.md", "a-two is done\n");
  git(tree, ["commit", "-qam", "a-two built"]);
  const next = run(fixture, ["review", "--tree", tree]);
  assert.doesNotMatch(next.out, /^ {2}followed /m);
  const later = intentReview(fixture, tree, "verdict: clean\n", true);
  assert.equal(later.code, 0, shown(later));
  assert.deepEqual(runs(fixture), []);
});

test("a proposal for the criterion of a strayed mutant is taken in the same record, and the strayed one is withdrawn before it ever runs there", () => {
  const { fixture, tree } = caughtTree();
  valueMoved(tree);
  const own = proposal("a-one:1", NEW_ONE);

  const both = intentReview(fixture, tree, `verdict: clean\nmutants:\n${own}`);
  assert.equal(both.code, 2, shown(both));
  assert.match(both.out, /^mutants: 2 ran, 1 caught, 1 survived, 0 without a verdict$/m);

  const other = caughtTree();
  valueMoved(other.tree);
  // Copied as its item review recorded it, the runner's keys included.
  const copy = `${proposal("a-one:1")}    caught: yes\n    at: ${atOf(other.tree, 1)}\n    reason: the note of the old value is read by no test\n`;
  const alone = intentReview(other.fixture, other.tree, `verdict: clean\nwithdrawn:\n${copy}`);
  assert.equal(alone.code, 2, shown(alone));
  assert.ok(alone.err.includes(`verdict clean while ${GAP_ONE}. Propose one mutant`), "a withdrawn one runs at no next record");
  const result = intentReview(other.fixture, other.tree, `verdict: clean\nmutants:\n${own}withdrawn:\n${copy}`, true);
  assert.equal(result.code, 0, shown(result));
  assert.deepEqual(runs(other.fixture), ["checks/one.expect"]);
});

test("the intent reviewer gives an item's strayed mutant another test where it stands, and it runs once, with that test", () => {
  const { fixture, tree } = caughtTree();
  corrected(tree, {
    "src/a.ts": `export { a } from './c';\n${SECOND}`, "src/c.ts": "export const a = 1;\n", "checks/one.expect": "src/a.ts export\n", "checks/c.expect": "src/c.ts a = 1\n",
  }, ["src/c.ts"]);

  const result = intentReview(fixture, tree, `verdict: clean\nmutants:\n${proposal("a-one:1", { file: "src/c.ts", expect: "checks/c.expect" })}`);

  assert.equal(result.code, 0, shown(result));
  assert.deepEqual(runs(fixture), ["checks/c.expect"]);
  const [one] = parseYaml(read(tree, INTENT_REVIEW)).mutants;
  assert.deepEqual([one.file, one.test, one.was, one.caught],
    ["src/c.ts", "node checks/has.cjs checks/c.expect ../runs.log", "node checks/has.cjs checks/one.expect ../runs.log", "yes"]);
});

/** The intent worktree whose intent review holds a mutant of its own for criterion 1, caught on the first line of src/a.ts. */
function ownCaught() {
  const { fixture, tree } = caughtTree({}, withMutants(STRONG_TWO));
  const first = intentReview(fixture, tree, `verdict: clean\nmutants:\n${proposal("a-one:1")}`);
  assert.equal(first.code, 0, shown(first));
  runs(fixture);
  return { fixture, tree };
}

test("the intent review's own mutant counts on a line the diff shifted, and where its find stands elsewhere it runs again", () => {
  const { fixture, tree } = ownCaught();
  corrected(tree, { "src/a.ts": `// a = 1\nexport const a = 1;\n${SECOND}` });
  const shifted = intentReview(fixture, tree, "verdict: clean\n");
  assert.equal(shifted.code, 0, shown(shifted));
  assert.doesNotMatch(shifted.out, /^MUTANT/m);
  assert.deepEqual(runs(fixture), []);

  corrected(tree, { "src/a.ts": `export { a } from './c';\n${SECOND}`, "src/c.ts": "export const a = 1;\n", "checks/one.expect": "src/c.ts = 1;\n" }, ["src/c.ts"]);
  const owed = run(fixture, ["review", "--tree", tree]);
  assert.match(owed.out, /^ {2}followed a-one:1 src\/a\.ts:1 to src\/c\.ts:1, where no run judged it: it runs again at this record$/m);
  write(tree, INTENT_REVIEW, "verdict: clean\n");
  assert.equal(mutantsDue(tree, {}), true);
  const moved = intentReview(fixture, tree, "verdict: clean\n", true);
  assert.equal(moved.code, 0, shown(moved));
  assert.ok(lines(moved).includes(said("a-one:1", "src/c.ts:1")), shown(moved));
  assert.deepEqual(runs(fixture), ["checks/one.expect"]);
});

test("the intent review's own strayed mutant, written again where it stands, is that one and runs once, with the test its reviewer gave it", () => {
  for (const [expect, was] of [["checks/one.expect", undefined], ["checks/c.expect", "node checks/has.cjs checks/one.expect ../runs.log"]]) {
    const { fixture, tree } = ownCaught();
    corrected(tree, {
      "src/a.ts": `export { a } from './c';\n${SECOND}`, "src/c.ts": "export const a = 1;\n", "checks/one.expect": "src/c.ts = 1;\n", "checks/c.expect": "src/c.ts a = 1\n",
    }, ["src/c.ts"]);

    const result = intentReview(fixture, tree, `verdict: clean\nmutants:\n${proposal("a-one:1", { file: "src/c.ts", expect })}`);

    assert.equal(result.code, 0, shown(result));
    assert.deepEqual(runs(fixture), [expect]);
    const { mutants } = parseYaml(read(tree, INTENT_REVIEW));
    assert.deepEqual(mutants.map((one) => [one.criterion, one.file, one.was, one.caught]), [["a-one:1", "src/c.ts", was, "yes"]]);
  }
});

test("a recorded review is no longer clean once its own mutant's line is gone, and its record says why", () => {
  const { fixture, tree } = ownCaught();
  corrected(tree, { "src/a.ts": `export const a = 0 + 1;\n${SECOND}`, "checks/one.expect": "src/a.ts 0 + 1\n" });
  const gated = run(fixture, ["review", "--tree", tree]);
  assert.equal(gated.code, 3, shown(gated));
  assert.ok(gated.out.includes(`verdict clean while ${GAP_ONE}.`), shown(gated));
  const refused = intentReview(fixture, tree, "verdict: clean\n", true);
  assert.equal(refused.code, 2, shown(refused));
  assert.ok(refused.err.includes('MUTANT a-one:1 (src/a.ts:1, find "a = 1") no longer stands: src/a.ts:1 changed, and find no longer marks one line of it'), shown(refused));
  const result = intentReview(fixture, tree, `verdict: clean\nmutants:\n${proposal("a-one:1", NEW_ONE)}`, true);
  assert.equal(result.code, 0, shown(result));
  assert.deepEqual(runs(fixture), ["checks/one.expect"]);
});
