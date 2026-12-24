/**
 * The `Case-words:` claims of a range reach the reviewers who judge them: the item's contract
 * dispatch and the intent dispatch name each one, which no diff shows (run-case-words.cjs).
 */
const assert = require("node:assert/strict");
const test = require("node:test");
const { git, write } = require("./review-fixture.cjs");
const { caseWords } = require("./run-case-words.cjs");
const { CLEAN, QCLEAN, QUALITY, REVIEW, block, host, shown } = require("./run-review-quality-fixture.cjs");

const LINE = '  case-words TC-104 "Skip it": claims this case names nothing the range removed; read that block, a false claim is a finding';
const claim = (dir, id, label = "Skip it") => git(dir, ["commit", "-q", "--allow-empty", "-m", "the answer", "-m", `Cases: ${id}\nCase-words: ${id} "${label}"\nItem: a-one`]);
const named = (lines) => lines.filter((line) => /^\s*case-words/.test(line));

test("the item's contract dispatch names the claims of its range, and the quality dispatch none", () => {
  const h = host();
  claim(h.tree, "TC-104");
  const sent = h.review();
  assert.equal(sent.code, 3, shown(sent));
  assert.deepEqual(named(block(sent.out, "specsmd-inferno-reviewer")), [LINE]);
  assert.deepEqual(named(block(sent.out, "specsmd-inferno-reviewer-quality")), []);

  // A delta reads from the commit the review before it read, so it names only what came after.
  write(h.tree, REVIEW, CLEAN);
  write(h.tree, QUALITY, QCLEAN);
  assert.equal(h.review().code, 0);
  claim(h.tree, "TC-105", 'Say "no" now');
  write(h.tree, "src/a.ts", "export const a = 9;\n");
  git(h.tree, ["commit", "-qam", "changed after the review"]);
  const delta = h.review();
  assert.equal(delta.code, 3, shown(delta));
  assert.deepEqual(named(block(delta.out, "specsmd-inferno-reviewer")), [LINE.replace('TC-104 "Skip it"', 'TC-105 "Say "no" now"')]);
});

test("a range with no claim, or with one only a fold of the base brought, names none in either dispatch", () => {
  const h = host();
  assert.deepEqual(named(h.review().out.split("\n")), []);
  claim(h.fixture.root, "TC-7");
  git(h.tree, ["merge", "-q", "--no-ff", "--no-edit", "main"]);
  const folded = h.review();
  assert.equal(folded.code, 3, shown(folded));
  assert.deepEqual(named(folded.out.split("\n")), []);

  write(h.tree, ".specs-inferno/intents/alpha/scan.yaml", "lines: []\n");
  git(h.tree, ["add", "-A"]);
  git(h.tree, ["commit", "-qm", "scan"]);
  const intent = h.at(["review"]);
  assert.equal(intent.code, 3, shown(intent));
  assert.deepEqual(named(intent.out.split("\n")), []);
  claim(h.tree, "TC-104");
  assert.deepEqual(named(h.at(["review"]).out.split("\n")), [LINE]);
});

test("a claim counts from a commit on, and every claim of the branch does when that commit is gone", () => {
  const h = host();
  claim(h.tree, "TC-104");
  const read = git(h.tree, ["rev-parse", "HEAD"]);
  claim(h.tree, "TC-105");
  const ids = (from) => caseWords(h.tree, "main", from).map(([id]) => id).sort();
  assert.deepEqual(ids(read), ["TC-105"]);
  for (const gone of ["0123456789abcdef0123456789abcdef01234567", undefined]) assert.deepEqual(ids(gone), ["TC-104", "TC-105"]);
});
