'use strict';

// A red run on a mutant proves something only when the same test is green on the tree as it is. A
// switched Rust test and a check have that run before any mistake (run-mutate-batch.cjs,
// run-mutate-check.cjs). Every other test has it before the first mutant it is named for, once.

const assert = require('node:assert/strict');
const test = require('node:test');
const { spawnSync } = require('node:child_process');

const { INTENT_TREE, git, run, worktree, write } = require('./review-fixture.cjs');
const { RUN, batchTree, env, fakeTest, runBatch, runs: batchRuns } = require('./run-mutate-fixture.cjs');
const { parseItemReview } = require('./run-review-file.cjs');
const { CAUGHT_ONE, REVIEW, STRONG_TWO, SURVIVES_TWO, itemReview, mutantRepo, record, runs, withMutants } = require('./run-review-mutants-fixture.cjs');

const PRICE = 'module.exports = { price: (n) => n * 2, label: "price" };\n';
const RED = /^the test is red on the tree as it is \(exit 1 -> .+asis-1\.log\), so its red on the mutant would prove nothing$/;
/** A test that prints node --test's summary: green while `expression` holds, and it counts its runs beside the tree. */
const reads = (expression) => `node -e "require('fs').appendFileSync('../ran.txt', 'x'); process.exit(${expression} ? 0 : 1)" || { echo '# fail 1'; exit 1; }`;
const ran = (f) => require('node:fs').readFileSync(`${f.dir}/ran.txt`, 'utf8').length;
const mutant = (criterion, find, replace, command) => ({ criterion, file: 'src/price.js', line: 1, find, replace, test: command });

test('a test that is red on the tree as it is gives none of its mutants a verdict, and none of them runs', (t) => {
  const f = batchTree(t, { 'src/price.js': PRICE });
  const command = reads('process.env.NO_SUCH_DISPLAY');
  const { payload } = runBatch(f, [mutant('1', 'n * 2', 'n * 3', command), mutant('2', '"price"', '"cost"', command)], { json: true });
  assert.deepEqual(payload.entries.map((e) => e.caught), [null, null]);
  for (const entry of payload.entries) assert.match(entry.why, RED);
  assert.equal(ran(f), 1, 'the run on the tree as it is');
});

test('a test that is green on the tree as it is keeps its verdicts, for one run more however many mutants it has', (t) => {
  const f = batchTree(t, { 'src/price.js': PRICE });
  const command = reads("require('./src/price.js').price(2) === 4");
  const { payload } = runBatch(f, [mutant('1', 'n * 2', 'n * 3', command), mutant('2', 'n * 2', 'n * 5', command), mutant('3', '"price"', '"cost"', command)], { json: true });
  assert.deepEqual(payload.entries.map((e) => e.caught), [true, true, false]);
  assert.equal(ran(f), 4);
});

test('a Rust entry no switch holds is held to the same rule', (t) => {
  const f = batchTree(t, { 'src/lib.rs': 'pub fn beta() -> u8 { 2 }\n' });
  const { payload } = runBatch(f, [{ criterion: '1', file: 'src/lib.rs', line: 1, find: '{ 2 }', replace: '{ 8 }', test: fakeTest(f, 'beta', '{ 99 }') }], { json: true });
  assert.equal(payload.entries[0].form, 'classic');
  assert.equal(payload.entries[0].caught, null);
  assert.match(payload.entries[0].why, /^the test is red on the tree as it is \(exit 101 -> /);
});

test('a run on the tree as it is without a verdict holds for its entry alone, and one a signal ended stops the batch', (t) => {
  const f = batchTree(t, { 'src/price.js': PRICE });
  const once = (how, then) => `[ -f ../first ] || { touch ../first; ${how}; }; ${then}`;
  const command = once('exit 137', reads("require('./src/price.js').price(2) === 4"));
  const { payload } = runBatch(f, [mutant('1', 'n * 2', 'n * 3', command), mutant('2', 'n * 2', 'n * 5', command)], { json: true });
  assert.deepEqual(payload.entries.map((e) => [e.caught, e.why]), [[null, 'killed (exit 137)'], [true, undefined]]);
  const ended = runBatch(f, [mutant('1', 'n * 2', 'n * 3', 'kill -TERM $$'), mutant('2', 'n * 2', 'n * 5', command)], { json: true });
  assert.equal(ended.code, 2, ended.out + ended.err);
  assert.equal(ended.payload.stopped, 'the run of kill -TERM $$ on the tree as it is ended on SIGTERM, so the batch stopped');
  assert.equal(ended.payload.entries[1].why, 'not run');
});

test('a Rust test the control run proved with every switch off has no second run on the tree as it is', (t) => {
  const f = batchTree(t, { 'src/lib.rs': '#[doc = "beta"] pub fn beta() -> u8 { 2 }\npub fn alpha() -> u8 { 1 }\n' });
  const command = fakeTest(f, 'beta', '"beta"');
  const { payload } = runBatch(f, [{ criterion: '1', file: 'src/lib.rs', line: 2, find: '1', replace: '7', test: command },
    { criterion: '2', file: 'src/lib.rs', line: 1, find: '"beta"', replace: '"omega"', test: command }], { json: true });
  assert.deepEqual(payload.entries.map((e) => [e.form, e.caught]), [['switch', false], ['classic', true]]);
  assert.equal(payload.builds, 2);
  assert.deepEqual(batchRuns(f).map((one) => one.on), [null, '1', null], 'the control run, the switch, then the mutant on a build of its own');
});

test('the single call holds its test to the same rule, and keeps the verdict of a green one', (t) => {
  const f = batchTree(t, { 'src/price.js': PRICE });
  const call = (command) => spawnSync(process.execPath, [RUN, 'mutate', '--tree', f.root, '--file', 'src/price.js', '--line', '1', '--replace', PRICE.trim().replace('n * 2', 'n * 3'), '--test', command],
    { cwd: f.root, encoding: 'utf8', env: env(f) }).stdout;
  assert.match(call(reads('process.env.NO_SUCH_DISPLAY')), /^no verdict: the test is red on the tree as it is \(exit 1 -> /m);
  assert.equal(ran(f), 1, 'the mutant never ran');
  assert.match(call(reads("require('./src/price.js').price(2) === 4")), /^caught yes$/m);
});

test('the record leaves a criterion unproven whose test is red on the tree as it is, and says why', () => {
  const fixture = mutantRepo();
  write(fixture.root, 'checks/one.expect', 'src/a.ts no such display\n');
  git(fixture.root, ['commit', '-qam', 'a test that is red here']);
  write(fixture.root, REVIEW, withMutants(CAUGHT_ONE, STRONG_TWO));
  const result = record(fixture);
  assert.deepEqual(runs(fixture, true), ['checks/one.expect', 'checks/a2.expect'], 'each test once, the red one never on its mutant');
  assert.match(result.out, /mutants: 2 ran, 1 caught, 0 survived, 1 without a verdict/);
  assert.match(result.out, /the test is red on the tree as it is/);
  assert.match(result.out, /the intent review owes criterion 1 a caught mutant or a checked pin/);
  assert.deepEqual(parseItemReview(fixture.root, REVIEW, 'a-one', { recorded: true }).mutants.map((m) => m.caught), ['none', 'yes']);
});

for (const [kind, entry] of [['test', SURVIVES_TWO], ['check', `${SURVIVES_TWO}    check: true\n`]]) {
  test(`a survivor whose ${kind} a correction left red on the tree as it is keeps its finding, and goes back to the builder`, () => {
    const fixture = mutantRepo();
    const tree = worktree(fixture, INTENT_TREE);
    write(tree, REVIEW, withMutants(CAUGHT_ONE, entry));
    assert.equal(record(fixture, [], tree).code, 2);
    const corrected = (expect) => {
      write(tree, 'checks/two.expect', `src/a.ts ${expect}\n`);
      git(tree, ['commit', '-qm', 'a correction', '--', 'checks/two.expect']);
    };
    const again = () => record(fixture, ['--quality-reviewer', 'rev-q'], tree);
    corrected('no such line');
    assert.equal(run(fixture, ['review', '--item', 'a-one', '--tree', tree]).code, 3);
    write(tree, REVIEW, itemReview(''));
    write(tree, REVIEW.replace('a-one', 'quality/a-one'), 'item: a-one\nverdict: clean\nfiles: [src/a.ts]\n');
    const red = again();
    assert.equal(red.code, 2, red.out + red.err);
    assert.match(red.err, new RegExp(`the rerun of the survivor for 2 read nothing: the ${kind} is red on the tree as it is .*send it back to the builder`));
    assert.match(git(tree, ['show', `HEAD:${REVIEW}`]), /^verdict: fix$/m);
    corrected('a2 = 2');
    const mended = again();
    assert.match(mended.out, /1 ran, 1 caught/);
    assert.equal(mended.code, 3, 'the correction after the review is still to be read');
  });
}
