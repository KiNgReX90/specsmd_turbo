'use strict';
// A caught mutant may take another test, as when a correction renamed the case its test selects: its
// entry written again with only `test` changed runs once more, in an item's delta review and in the
// intent review, and counts only once the new test caught it. A caught check runs again alone at every
// record, and one that is red on the tree as it is counts for nothing.
const assert = require('node:assert/strict');
const test = require('node:test');

const { git, nextReviewer, run, write } = require('./review-fixture.cjs');
const {
  CAUGHT_ONE, INTENT_REVIEW, REVIEW, STRONG_TWO, SURVIVES_TWO, caughtTree, itemReview, mutantRepo, proposal, read, record, recordedByHand, runs,
  withMutants,
} = require('./run-review-mutants-fixture.cjs');

const shown = (result) => result.out + result.err;
const OLD = 'node checks/has.cjs checks/one.expect ../runs.log';
const NEW = 'node checks/has.cjs checks/renamed.expect ../runs.log';
const renamed = (criterion = 1, changes = {}) => proposal(criterion, { expect: 'checks/renamed.expect', ...changes });
/** A test whose filter selects nothing: it exits 0 and says so the way cargo does. */
const NONE = 'node checks/none.cjs';
const SELECTS_NONE = "console.log('running 0 tests\\n\\ntest result: ok. 0 passed; 0 failed; 1 filtered out');\n";
const none = (entry) => entry.replace(/test: .*\n/, `test: ${NONE}\n`);

/** Put the case that reads the line under another name, whose test finds `expect`. */
function rename(tree, expect = 'src/a.ts a = 1\n') {
  write(tree, 'checks/renamed.expect', expect);
  git(tree, ['add', '-A']);
  git(tree, ['commit', '-qm', 'a correction that renames the case']);
}

/** a-one's first review recorded with criterion 1 caught and criterion 2 a survivor, then the correction, its delta dispatched. */
function corrected(expect) {
  const fixture = mutantRepo({ files: { 'checks/none.cjs': SELECTS_NONE } });
  write(fixture.root, REVIEW, withMutants(CAUGHT_ONE, SURVIVES_TWO));
  assert.equal(record(fixture).code, 2);
  write(fixture.root, 'checks/two.expect', 'src/a.ts a2 = 2\n');
  rename(fixture.root, expect);
  assert.equal(run(fixture, ['review', '--item', 'a-one', '--tree', fixture.root]).code, 3);
  runs(fixture);
  return fixture;
}

/** Write what the intent reviewer wrote and record it: `again` on the dispatch that is open, else on a fresh one. */
function intentReview(fixture, tree, body, again = false) {
  if (!again) assert.equal(run(fixture, ['review', '--tree', tree]).code, 3);
  write(tree, INTENT_REVIEW, body);
  return run(fixture, ['review', '--tree', tree, '--reviewer', nextReviewer(tree)]);
}

test("an item's delta review gives a caught mutant the renamed test: it runs, reads caught yes and keeps its first test as was", () => {
  const fixture = corrected();
  write(fixture.root, REVIEW, itemReview(`mutants:\n${renamed()}`));
  const result = record(fixture);
  assert.equal(result.code, 0, shown(result));
  assert.deepEqual(runs(fixture).sort(), ['checks/renamed.expect', 'checks/two.expect']);
  assert.match(result.out, /mutants: 2 ran, 2 caught/);
  assert.match(read(fixture.root, REVIEW), new RegExp(`criterion: 1\\n(?:.*\\n){5} {4}test: ${NEW}\\n {4}was: ${OLD}\\n {4}caught: yes\\n`));
});

test('a caught mutant given a test that misses the change is a survivor, and one given a test that selects none is owed, with no finding', () => {
  const weak = corrected('src/a.ts export\n');
  write(weak.root, REVIEW, itemReview(`mutants:\n${renamed()}`));
  const missed = record(weak);
  assert.equal(missed.code, 2, shown(missed));
  assert.match(missed.out, /mutants: 2 ran, 1 caught, 1 survived/);
  assert.match(read(weak.root, REVIEW), /mutant: 1/);

  const fixture = corrected();
  write(fixture.root, REVIEW, itemReview(`mutants:\n${none(CAUGHT_ONE)}`));
  const result = record(fixture);
  assert.equal(result.code, 0, shown(result));
  assert.match(result.out, /^MUTANT 1 no verdict: its test selects no test; the intent review owes criterion 1 a caught mutant or a checked pin$/m);
  const written = read(fixture.root, REVIEW);
  assert.match(written, /^findings: \[\]$/m);
  assert.match(written, new RegExp(`test: ${NONE}\\n {4}was: ${OLD}\\n {4}caught: none\\n {4}why: its test selects no test\\n`));

  write(fixture.root, REVIEW, itemReview(`mutants:\n${renamed()}`));
  const answered = record(fixture);
  assert.equal(answered.code, 0, shown(answered));
  assert.match(answered.out, /mutants: 1 ran, 1 caught/);
  assert.match(read(fixture.root, REVIEW), new RegExp(`test: ${NEW}\\n {4}was: ${OLD}\\n {4}caught: yes\\n`));
});

test('a caught entry that changes anything beside its test stays a new one, and the refusal names the route', () => {
  const fixture = corrected();
  for (const entry of [renamed(1, { line: 2 }), renamed(1, { replace: 'a = 9' })]) {
    write(fixture.root, REVIEW, itemReview(`mutants:\n${entry}`));
    const refused = record(fixture);
    assert.match(refused.err, /mutants entry 1 is new: a delta review proposes no mutant.*To give a carried mutant another test.*with only test changed/, shown(refused));
  }
  assert.deepEqual(runs(fixture), []);
});

test("the intent review gives an item's caught mutant another test, which counts in its place", () => {
  const { fixture, tree } = caughtTree({ files: { 'checks/none.cjs': SELECTS_NONE } });
  rename(tree);
  assert.equal(run(fixture, ['review', '--tree', tree]).code, 3);
  for (const changes of [{ replace: 'a = 9' }, { line: 2 }]) {
    const other = intentReview(fixture, tree, `verdict: clean\nmutants:\n${renamed('a-one:1', changes)}`, true);
    assert.match(other.err, /mutants proposes one for a-one:1, which has a mutant its item review caught; .*To give that mutant another test, write that entry again \(src\/a\.ts:1, find "a = 1", replace "a = 7"\) with only test changed/, shown(other));
  }
  const empty = intentReview(fixture, tree, `verdict: clean\nmutants:\n${none(renamed('a-one:1'))}`, true);
  assert.equal(empty.code, 2, shown(empty));
  assert.match(empty.err, /a-one owes a caught mutant or a checked pin for criteria 1 "a reads one"\./, 'its first catch counts no more');
  runs(fixture);

  const result = intentReview(fixture, tree, `verdict: clean\nmutants:\n${renamed('a-one:1')}`, true);
  assert.equal(result.code, 0, shown(result));
  assert.deepEqual([...new Set(runs(fixture))], ['checks/renamed.expect']);
  assert.match(read(tree, INTENT_REVIEW), new RegExp(`criterion: a-one:1\\n {4}says: a reads one\\n(?:.*\\n){4} {4}test: ${NEW}\\n {4}was: ${OLD}\\n {4}caught: yes\\n`));
  write(tree, 'docs/b.md', 'a-two is done\n');
  git(tree, ['commit', '-qam', 'a-two built']);
  const later = intentReview(fixture, tree, 'verdict: clean\n');
  assert.equal(later.code, 0, shown(later));
  assert.deepEqual(runs(fixture), [], 'nothing runs a third time');
});

test("the second of two mutants an item caught for one criterion takes another test, and the first counts on", () => {
  const { fixture, tree } = caughtTree();
  const second = { line: 2, find: 'a2', replace: 'b2' };
  recordedByHand(tree, itemReview(`findings: []\nmutants:\n${[CAUGHT_ONE, proposal(1, second), STRONG_TWO].map((one) => `${one}    caught: yes\n`).join('')}`));
  rename(tree, 'src/a.ts a2\n');
  const result = intentReview(fixture, tree, `verdict: clean\nmutants:\n${renamed('a-one:1', second)}`);
  assert.equal(result.code, 0, shown(result));
  assert.deepEqual(runs(fixture), ['checks/renamed.expect']);
  assert.match(read(tree, INTENT_REVIEW), new RegExp(`find: a2\\n(?:.*\\n) {4}test: ${NEW}\\n {4}was: ${OLD}\\n {4}caught: yes\\n`));
});

test("the intent review's own caught mutant takes another test on the line a correction moved it to, and its refusal names that line", () => {
  const { fixture, tree } = caughtTree({}, withMutants(STRONG_TWO));
  const first = intentReview(fixture, tree, `verdict: clean\nmutants:\n${proposal('a-one:1')}`);
  assert.equal(first.code, 0, shown(first));
  write(tree, 'src/a.ts', `// moved\n${read(tree, 'src/a.ts')}`);
  rename(tree);
  runs(fixture);
  const old = intentReview(fixture, tree, `verdict: clean\nmutants:\n${renamed('a-one:1')}`);
  assert.match(old.err, /which has a mutant this record runs; .*To give that mutant another test, write that entry again \(src\/a\.ts:2, find "a = 1", replace "a = 7"\) with only test changed/, shown(old));
  const result = intentReview(fixture, tree, `verdict: clean\nmutants:\n${renamed('a-one:1', { line: 2 })}`, true);
  assert.equal(result.code, 0, shown(result));
  assert.deepEqual(runs(fixture), ['checks/renamed.expect']);
});

test("a withdrawal neither sets an item's caught mutant aside nor brings back one that took another test", () => {
  const { fixture, tree } = caughtTree();
  rename(tree, 'src/a.ts export\n');
  const caught = `${proposal('a-one:1')}    reason: it breaks the wrong line\n`;
  const refused = intentReview(fixture, tree, `verdict: clean\nwithdrawn:\n${caught}`);
  assert.match(refused.err, /withdrawn entry 1 names a mutant its item review caught, which is never withdrawn: .*with only test changed/, shown(refused));
  const missed = intentReview(fixture, tree, `verdict: clean\nmutants:\n${renamed('a-one:1')}`, true);
  assert.equal(missed.code, 2, shown(missed));
  assert.match(missed.out, /1 ran, 0 caught, 1 survived/);
  write(tree, 'docs/b.md', 'a docs change\n');
  git(tree, ['commit', '-qam', 'a docs change']);
  const withdrawn = `withdrawn:\n${renamed('a-one:1')}    reason: its test reads too little\n`;
  const gone = intentReview(fixture, tree, `verdict: clean\n${withdrawn}`);
  assert.equal(gone.code, 2, shown(gone));
  assert.match(gone.err, /a-one owes a caught mutant or a checked pin for criteria 1 "a reads one"\./);
  runs(fixture);
  const other = proposal('a-one:2', { line: 2, find: 'a2 = 2', replace: 'a2 = 8', expect: 'checks/two.expect' });
  const beside = intentReview(fixture, tree, `verdict: clean\nmutants:\n${other}${withdrawn}`, true);
  assert.match(beside.err, /a-one owes a caught mutant or a checked pin for criteria 1 "a reads one"\./, shown(beside));
  assert.deepEqual(runs(fixture), [], 'the gap is told before another mutant runs');
});

// --- a caught check ---------------------------------------------------------------------------

// Green while src/ holds as many exported names as it is told; it prints no runner's summary.
const counts = (n, code = '') => `test "$(git grep -c export -- src/a.ts | cut -d: -f2)" -eq ${n}${code}`;
const checked = (criterion, n, code) => proposal(criterion, { find: 'export const a = 1', replace: 'const a = 1' })
  .replace(/test: .*\n/, `test: ${JSON.stringify(counts(n, code))}\n    check: true\n`);
/** The intent worktree with a-one's criterion 1 caught by a check, and a later commit that moves what it counts. */
function movedCheck(code) {
  const { fixture, tree } = caughtTree({ files: { 'checks/none.cjs': SELECTS_NONE } }, withMutants(checked(1, 2, code), STRONG_TWO));
  write(tree, 'src/a.ts', `${read(tree, 'src/a.ts')}export const a3 = 3;\n`);
  git(tree, ['commit', '-qam', 'a later item adds a name']);
  return { fixture, tree };
}
const FALLEN = /MUTANT (?:a-one:)?1 \(src\/a\.ts:1, find "export const a = 1"\) no longer stands: the check is red on the tree as it is \(exit 1 -> \S+\)/;

test("an item's caught check that a later item turned red counts for nothing at the intent record, until the corrected check takes its place", () => {
  const { fixture, tree } = movedCheck();
  const refused = intentReview(fixture, tree, 'verdict: clean\n');
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, FALLEN);
  assert.match(refused.err, /a-one owes a caught mutant or a checked pin for criteria 1 "a reads one"\./);
  const result = intentReview(fixture, tree, `verdict: clean\nmutants:\n${checked('a-one:1', 3)}`, true);
  assert.equal(result.code, 0, shown(result));
  assert.match(result.out, FALLEN);
  assert.match(result.out, /mutants: 1 ran, 1 caught/);
  assert.match(read(tree, INTENT_REVIEW), /-eq 3"\n {4}check: true\n {4}was: "test .* -eq 2"\n {4}caught: yes\n/, 'the first check stays beside it');
  write(tree, 'docs/b.md', 'a-two is done\n');
  git(tree, ['commit', '-qam', 'a-two built']);
  const later = intentReview(fixture, tree, 'verdict: clean\n');
  assert.equal(later.code, 0, shown(later));
  assert.doesNotMatch(later.out, /no longer stands/, 'the check it gave up runs no more');
  write(tree, 'src/a.ts', read(tree, 'src/a.ts').replace('export const a3', 'const a3'));
  git(tree, ['commit', '-qam', 'and one name fewer']);
  const again = intentReview(fixture, tree, 'verdict: clean\n');
  assert.equal(again.code, 2, shown(again));
  assert.match(again.err, FALLEN, "the intent review's own caught check is held to the same");
  const empty = intentReview(fixture, tree, `verdict: clean\nmutants:\n${none(proposal('a-one:1'))}`, true);
  assert.equal(empty.code, 2, shown(empty));
  assert.match(empty.err, /a-one owes a caught mutant or a checked pin for criteria 1 "a reads one"\./, 'a mutant without a verdict leaves the red check uncounted');
  const other = proposal('a-one:1');
  assert.equal(intentReview(fixture, tree, `verdict: clean\nmutants:\n${other}`, true).code, 0, 'its criterion takes another mutant');
});

test("an item's delta record says that its caught check is red on the tree as it is, and beside uncommitted work it leaves the check to the intent review", () => {
  const { fixture, tree } = movedCheck();
  const delta = () => {
    assert.equal(run(fixture, ['review', '--item', 'a-one', '--tree', tree]).code, 3);
    write(tree, REVIEW, itemReview(''));
    write(tree, REVIEW.replace('a-one', 'quality/a-one'), 'item: a-one\nverdict: clean\nfiles: [src/a.ts]\n');
    return record(fixture, ['--quality-reviewer', `${nextReviewer(tree)}-q`], tree);
  };
  const first = delta();
  assert.equal(first.code, 0, shown(first));
  assert.match(first.out, new RegExp(`^${FALLEN.source}, so its red on the mutant would prove nothing; the intent review owes criterion 1 a caught mutant`, 'm'));
  write(tree, 'src/a.ts', `${read(tree, 'src/a.ts')}export const a4 = 4;\n`);
  git(tree, ['commit', '-qam', 'one more']);
  write(tree, 'docs/b.md', 'a-two is mid-build\n');
  const beside = delta();
  assert.equal(beside.code, 0, shown(beside));
  assert.doesNotMatch(beside.out, /no longer stands/);
});

test("a caught check whose run the machine ended records nothing, and one that starts a runner is left as recorded", () => {
  const { fixture, tree } = movedCheck(' || exit "${ENDED:-1}"');
  process.env.ENDED = '137';
  const ended = intentReview(fixture, tree, 'verdict: clean\n');
  delete process.env.ENDED;
  assert.equal(ended.code, 2, shown(ended));
  assert.match(ended.err, /a caught mutant's check could not be read again: the unmutated run of the check was killed \(exit 137 .*run the same command again/);

  const old = caughtTree();
  const runner = proposal(1).replace(/test: .*\n/, 'test: node --test checks/gone.test.cjs; exit 1\n    check: true\n    caught: yes\n');
  recordedByHand(old.tree, itemReview(`findings: []\nmutants:\n${runner}${STRONG_TWO}    caught: yes\n`));
  const result = intentReview(old.fixture, old.tree, 'verdict: clean\n');
  assert.equal(result.code, 0, shown(result));
  assert.doesNotMatch(result.out, /no longer stands/);
});
