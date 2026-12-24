'use strict';
// A mutant whose test the host never ran, since its session did not open or its wrapper refused the
// run, keeps no caught and stays owed. One that ran without a verdict reads none, and the reviewer
// that wrote it may answer it in the next record of the item.
const test = require('node:test');
const assert = require('node:assert/strict');

const { INTENT_TREE, git, run, worktree, write } = require('./review-fixture.cjs');
const { CONFIG, CAUGHT_ONE, INTENT_REVIEW, REVIEW, STRONG_TWO, SURVIVES_TWO, itemReview, mutantRepo, proposal, read, record, recordedByHand, runs, withMutants } = require('./run-review-mutants-fixture.cjs');
const { parseItemReview } = require('./run-review-file.cjs');

// HOST makes the host fail: `lost` lets no session open, `refused` refuses every run, and `plain` ends
// each run with the same exit and no refusal line.
const RUN = "bash -c '[ \"$HOST\" = refused ] && { echo \"wrapper: REFUSED no machine is free\"; exit 75; }; [ \"$HOST\" = plain ] && exit 75; eval \"$INFERNO_TEST\"'";
const HOST = `mutate:\n  session:\n    match: '^via '\n    open: 'test "$HOST" != lost'\n    send: 'true'\n    run: ${JSON.stringify(RUN)}\n    close: 'true'\n`;
const config = CONFIG.replace('verification:\n', `${HOST}verification:\n  refused: '^wrapper: REFUSED '\n  refused_exit: 75\n`);
const via = (entry) => entry.replace('test: node', 'test: via node');

function on(host, call) {
  process.env.HOST = host;
  try {
    return call();
  } finally {
    delete process.env.HOST;
  }
}

const shown = (result) => result.out + result.err;
const caughtIn = (tree) => parseItemReview(tree, REVIEW, 'a-one', { recorded: true }).mutants.map((m) => m.caught);

/** The intent worktree, its scan collected, before any review. */
function intentTree() {
  const fixture = mutantRepo({ config });
  const tree = worktree(fixture, INTENT_TREE);
  write(tree, '.specs-inferno/intents/alpha/scan.yaml', 'lines: []\n');
  git(tree, ['add', '-A']);
  git(tree, ['commit', '-qm', 'scan']);
  return { fixture, tree };
}

for (const host of ['lost', 'refused']) {
  test(`mutants whose host ${host === 'lost' ? 'opened no session' : 'refused the run'} stay owed, and the intent record runs them`, () => {
    const { fixture, tree } = intentTree();
    write(tree, REVIEW, withMutants(via(CAUGHT_ONE), via(STRONG_TWO)));
    const item = on(host, () => record(fixture, [], tree));
    assert.equal(item.code, 0, shown(item));
    assert.match(item.out, /^mutants: 0 ran, 0 caught, 0 survived, 0 without a verdict$/m);
    assert.match(item.out, /^MUTANT 1 .*, so it stays owed/m);
    assert.deepEqual(caughtIn(tree), [undefined, undefined]);
    assert.deepEqual(runs(fixture), []);

    assert.equal(run(fixture, ['review', '--tree', tree]).code, 3);
    write(tree, INTENT_REVIEW, 'verdict: clean\n');
    const intent = () => run(fixture, ['review', '--tree', tree, '--reviewer', 'rev-2']);
    const again = on(host, intent);
    assert.equal(again.code, 2, shown(again));
    assert.match(again.err, /the host ran no test for a-one:1, a-one:2: .*Nothing is recorded: run the same command again/);
    assert.doesNotMatch(again.err, /propose/i);
    const closing = intent();
    assert.equal(closing.code, 0, shown(closing));
    assert.match(closing.out, /mutants: 2 ran, 2 caught/);
  });
}

test('the same exit without the refusal line is a run without a verdict, and reads none', () => {
  const { fixture, tree } = intentTree();
  write(tree, REVIEW, withMutants(via(CAUGHT_ONE), via(STRONG_TWO)));
  const item = on('plain', () => record(fixture, [], tree));
  assert.equal(item.code, 0, shown(item));
  assert.deepEqual(caughtIn(tree), ['none', 'none']);
});

test('the reviewer answers an entry that ran without a verdict, and only that one, in the next record', () => {
  const { fixture, tree } = intentTree();
  const broken = CAUGHT_ONE.replace(/test: .*\n/, 'test: node checks/none.cjs\n');
  write(tree, REVIEW, withMutants(broken, STRONG_TWO));
  const first = record(fixture, [], tree);
  assert.equal(first.code, 0, shown(first));
  assert.match(first.out, /^the reviewer that wrote this file may answer criterion 1 now: /m);
  assert.deepEqual(caughtIn(tree), ['none', 'yes']);
  runs(fixture);

  const second = read(tree, REVIEW);
  write(tree, REVIEW, second.replace(/mutants:\n/, `mutants:\n${proposal(2, { line: 2, find: 'a2', replace: 'a3' })}`));
  const refused = record(fixture, [], tree);
  assert.match(refused.err, /mutants entry 1 is new/, 'criterion 2 is caught');

  write(tree, REVIEW, second.replace(/mutants:\n/, `mutants:\n${CAUGHT_ONE}`));
  const answered = record(fixture, [], tree);
  assert.equal(answered.code, 0, shown(answered));
  assert.match(answered.out, /mutants: 1 ran, 1 caught/);
  assert.deepEqual(caughtIn(tree), ['yes', 'yes']);
  assert.deepEqual([...new Set(runs(fixture))], ['checks/one.expect'], 'criterion 2 ran nothing');
  assert.doesNotMatch(read(tree, REVIEW), /^ +was: /m, 'an answer replaces the entry, whose broken test is no first test');
});

test('a criterion that holds a caught mutant beside one without a verdict takes no new one', () => {
  const { fixture, tree } = intentTree();
  const none = `${STRONG_TWO}    caught: none\n    why: did not build\n`;
  recordedByHand(tree, itemReview(`findings: []\nmutants:\n${STRONG_TWO}    caught: yes\n${none.replace('a2 = 8', 'a2 = 9')}`));
  write(tree, REVIEW, itemReview(`mutants:\n${proposal(2, { line: 2, find: 'a2 = 2', replace: 'a2 = 5', expect: 'checks/a2.expect' })}`));
  const refused = record(fixture, [], tree);
  assert.match(refused.err, /mutants entry 1 is new/, shown(refused));
  git(tree, ['checkout', '--', REVIEW]);
  const owed = none.replace('a2 = 8', 'a2 = 9').replace(/ +caught: none\n +why: .*\n/, '').replace(/test: .*\n/, 'test: node checks/none.cjs\n');
  recordedByHand(tree, itemReview(`findings: []\nmutants:\n${STRONG_TWO}    caught: yes\n${owed}`));
  write(tree, REVIEW, itemReview(''));
  const second = record(fixture, [], tree);
  assert.match(second.out, /1 ran, 0 caught, 0 survived, 1 without a verdict/, shown(second));
  assert.doesNotMatch(second.out, /may answer criterion/, 'no line leads into that refusal');
});

for (const [what, changed] of [['needs no second quality file', false], ['that changed since waits for the quality lens', true],
  ['whose review commit is gone waits for it too', 'gone'], ['that lists another file waits for it too', 'files']]) {
  test(`an answer on a clean item ${what}`, () => {
    const { fixture, tree } = intentTree();
    const quality = REVIEW.replace('a-one', 'quality/a-one');
    const lens = ['--quality-reviewer', 'rev-q'];
    write(tree, 'src/a.ts', `${read(tree, 'src/a.ts')}export const a3 = 3;\n`);
    git(tree, ['commit', '-qam', 'the build']);
    assert.match(run(fixture, ['review', '--item', 'a-one', '--tree', tree]).out, /send both dispatches/);
    write(tree, REVIEW, withMutants(CAUGHT_ONE.replace(/test: .*\n/, 'test: node checks/none.cjs\n'), STRONG_TWO));
    write(tree, quality, 'item: a-one\nverdict: clean\nfiles: [src/a.ts]\n');
    assert.equal(record(fixture, lens, tree).code, 0);
    const signed = read(tree, quality);
    const state = '.specs-inferno/state.yaml';
    if (changed === true) write(tree, 'checks/two.expect', 'src/a.ts a2\n');
    if (changed === 'gone') write(tree, state, read(tree, state).replace(/review_commit: \w+/, `review_commit: ${'d'.repeat(40)}`));
    if (changed && changed !== 'files') git(tree, ['commit', '-qam', 'a change since the review']);
    write(tree, REVIEW, read(tree, REVIEW).replace(/mutants:\n/, `mutants:\n${CAUGHT_ONE}`)
      .replace(/files:\n/, changed === 'files' ? 'files:\n  - src/b.ts\n' : 'files:\n'));
    const answered = record(fixture, lens, tree);
    assert.equal(answered.code, changed ? 3 : 0, shown(answered));
    assert.match(answered.out, changed ? /reviews\/quality\/a-one\.yaml is not written/ : /mutants: 1 ran, 1 caught/);
    assert.equal(read(tree, quality), signed);
  });
}

test('an item without a test path whose mutants no host ran twice records nothing at the intent review', () => {
  const { fixture, tree } = intentTree();
  const spec = '.specs-inferno/intents/alpha/work-items/a-one.md';
  write(tree, spec, read(tree, spec).replace(/  tests:\n    - path: checks\/has\.cjs\n      reason: proof\n/, '  tests: []\n'));
  git(tree, ['commit', '-qam', 'no test path']);
  write(tree, REVIEW, withMutants(via(CAUGHT_ONE)));
  assert.equal(on('refused', () => record(fixture, [], tree)).code, 0);
  assert.equal(run(fixture, ['review', '--tree', tree]).code, 3);
  write(tree, INTENT_REVIEW, 'verdict: clean\n');
  const again = on('refused', () => run(fixture, ['review', '--tree', tree, '--reviewer', 'rev-2']));
  assert.equal(again.code, 2, shown(again));
  assert.match(again.err, /the host ran no test for a-one:1: .*run the same command again/);
});

test('a survivor whose rerun the host never started stays a survivor: nothing is recorded', () => {
  const { fixture, tree } = intentTree();
  write(tree, REVIEW, withMutants(via(CAUGHT_ONE), via(SURVIVES_TWO)));
  assert.equal(record(fixture, [], tree).code, 2);
  write(tree, 'checks/two.expect', 'src/a.ts a2 = 2\n');
  git(tree, ['commit', '-qam', 'the fix']);
  assert.equal(run(fixture, ['review', '--item', 'a-one', '--tree', tree]).code, 3);
  write(tree, REVIEW, itemReview(''));
  write(tree, REVIEW.replace('a-one', 'quality/a-one'), 'item: a-one\nverdict: clean\nfiles: [src/a.ts]\n');
  const lens = ['--quality-reviewer', 'rev-q'];
  const head = git(tree, ['rev-parse', 'HEAD']);
  const lost = on('refused', () => record(fixture, lens, tree));
  assert.equal(lost.code, 2, shown(lost));
  assert.match(lost.err, /the rerun of the survivor for 2 read nothing: refused by the host's wrapper .*run the same command again/);
  assert.equal(git(tree, ['rev-parse', 'HEAD']), head);
  const again = record(fixture, lens, tree);
  assert.equal(again.code, 0, shown(again));
  assert.deepEqual(caughtIn(tree), ['yes', 'yes']);
});
