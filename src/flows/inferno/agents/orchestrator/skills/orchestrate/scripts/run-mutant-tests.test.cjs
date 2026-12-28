'use strict';

// A caught mutant's verdict is about the test that caught it. The entry stood while its own line did, so a
// test weakened or removed since, by a correction, a sibling after the item landed or a fold of the base, went
// on proving its criterion at every later review. It runs again now at the next record once a file its command
// names lost or changed a line since its run, and counts for nothing until then.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { git, nextReviewer, repo, run, write } = require('./review-fixture.cjs');
const { INTENT_REVIEW, REVIEW, STRONG_TWO, caughtTree, itemReview, proposal, read, record, runs, withMutants } = require('./run-review-mutants-fixture.cjs');
const { itemProofs, mutantGaps } = require('./run-mutant-coverage.cjs');
const { testsChanged } = require('./run-mutant-tests.cjs');
const { mutantsDue } = require('./run-review-due.cjs');
const { writeFile } = require('./test-write.cjs');

const QUALITY = '.specs-inferno/intents/alpha/reviews/quality/a-one.yaml';
const ONE = 'checks/one.expect';
const WEAK = { [ONE]: 'src/a.ts export\n' };
const shown = (result) => result.out + result.err;
const gaps = (tree) => mutantGaps(itemProofs(tree, 'alpha', ['a-one']), []);
const GAP_ONE = 'a-one owes a caught mutant or a checked pin for criteria 1 "a reads one"';
const OWED = `${GAP_ONE} (its mutant was caught at src/a.ts:1 by a test that lost or changed a line since, in ${ONE}: the next record runs it again)`;
const said = (criterion, when = 'this') =>
  `MUTANT ${criterion} (src/a.ts:1, find "a = 1") was caught by a test that lost or changed a line since, in ${ONE}: it runs again at ${when} record`;

function commit(tree, files, message = 'a change') {
  for (const [rel, body] of Object.entries(files)) {
    if (body === null) fs.rmSync(path.join(tree, rel));
    else write(tree, rel, body);
  }
  git(tree, ['add', '-A']);
  git(tree, ['commit', '-qm', message]);
}

/** a-one's delta review after its correction, both lenses clean. */
function deltaReview(fixture, tree) {
  const owed = run(fixture, ['review', '--item', 'a-one', '--tree', tree]);
  assert.equal(owed.code, 3, shown(owed));
  write(tree, REVIEW, itemReview(''));
  write(tree, QUALITY, 'item: a-one\nverdict: clean\nfiles: [src/a.ts]\n');
  return record(fixture, ['--quality-reviewer', `rev-q-${git(tree, ['rev-list', '--count', 'HEAD'])}`], tree);
}

/** The intent review dispatched with the flags `args`, its file written and recorded; `sent` is the dispatch. */
function intentReview(fixture, tree, body = 'verdict: clean\n', args = []) {
  const sent = run(fixture, ['review', '--tree', tree, ...args]);
  assert.equal(sent.code, 3, shown(sent));
  write(tree, INTENT_REVIEW, body);
  return { sent, due: mutantsDue(tree, {}), result: run(fixture, ['review', '--tree', tree, '--reviewer', nextReviewer(tree)]) };
}

test('a correction that weakened the test of a caught mutant runs it again, and its survivor is a finding', () => {
  const { fixture, tree } = caughtTree();
  commit(tree, WEAK, 'the correction');
  assert.deepEqual(gaps(tree), [OWED]);

  const delta = deltaReview(fixture, tree);

  assert.equal(delta.code, 2, shown(delta));
  assert.ok(delta.out.split('\n').includes(said(1)), shown(delta));
  assert.match(delta.out, /^mutants: 1 ran, 0 caught, 1 survived, 0 without a verdict$/m);
  assert.deepEqual(runs(fixture), [ONE], 'the mutant whose test stands as it was ran no more');
  assert.match(read(tree, REVIEW), /^verdict: fix$/m);
});

test('a changed test that still catches its mutant counts from the record that ran it, and that record is known before it starts', () => {
  const { fixture, tree } = caughtTree();
  const pending = () => {
    write(tree, REVIEW, itemReview(''));
    const due = mutantsDue(tree, { item: 'a-one' });
    git(tree, ['checkout', '--', REVIEW]);
    return due;
  };
  assert.equal(pending(), false);
  commit(tree, { [ONE]: 'src/a.ts const a = 1;\n' }, 'the correction');
  assert.equal(pending(), true);
  const delta = deltaReview(fixture, tree);
  assert.equal(delta.code, 0, shown(delta));
  assert.match(delta.out, /^mutants: 1 ran, 1 caught, 0 survived, 0 without a verdict$/m);
  assert.deepEqual(runs(fixture), [ONE]);
  assert.deepEqual(gaps(tree), []);
  assert.equal(pending(), false);
});

test('a test file that only gained lines runs nothing again, for the item and for the intent', () => {
  const { fixture, tree } = caughtTree();
  commit(tree, { [ONE]: 'src/a.ts a = 1\nsrc/a.ts a2 = 2\n' }, 'a sibling adds a case\n\nItem: a-two');
  assert.deepEqual(gaps(tree), []);
  assert.equal(deltaReview(fixture, tree).code, 0);
  const { sent, due, result } = intentReview(fixture, tree);
  assert.doesNotMatch(sent.out, /^ {2}caught /m);
  assert.equal(due, false);
  assert.equal(result.code, 0, shown(result));
  assert.deepEqual(runs(fixture), []);
});

test('beside a sibling\'s uncommitted work the mutant whose test changed stays owed to the next record', () => {
  const { fixture, tree } = caughtTree();
  commit(tree, { [ONE]: 'src/a.ts const a = 1;\n' }, 'the correction');
  write(tree, 'docs/b.md', 'a-two is mid-build\n');
  const delta = deltaReview(fixture, tree);
  assert.equal(delta.code, 0, shown(delta));
  assert.ok(delta.out.split('\n').includes(said(1, 'the next')), shown(delta));
  assert.deepEqual(runs(fixture), []);
});

for (const [what, change, ended] of [
  ['weakened', WEAK, /^mutants: 1 ran, 0 caught, 1 survived, 0 without a verdict$/m],
  ['removed', { [ONE]: null }, /verdict clean while a-one owes a caught mutant or a checked pin for criteria 1 "a reads one"/],
]) {
  test(`the intent review names a mutant whose test a sibling ${what} after the item was reviewed, and its record runs it again`, () => {
    const { fixture, tree } = caughtTree();
    commit(tree, change, 'a sibling\n\nItem: a-two');

    const { sent, due, result } = intentReview(fixture, tree);

    assert.match(sent.out, /^ {2}caught a-one:1 src\/a\.ts:1 by checks\/one\.expect, which lost or changed a line since: it runs again at this record$/m);
    assert.doesNotMatch(sent.out, /^ {2}followed /m);
    assert.equal(due, true);
    assert.equal(result.code, 2, shown(result));
    assert.match(shown(result), ended);
  });
}

/** The intent worktree whose intent review holds a mutant of its own for criterion 1. */
function ownCaught() {
  const { fixture, tree } = caughtTree({}, withMutants(STRONG_TWO));
  const { result } = intentReview(fixture, tree, `verdict: clean\nmutants:\n${proposal('a-one:1')}`);
  assert.equal(result.code, 0, shown(result));
  runs(fixture);
  return { fixture, tree };
}

test('after a fold of the base that changed the test, the intent review\'s own mutant and an item\'s run again, once', () => {
  for (const { fixture, tree } of [ownCaught(), caughtTree()]) {
    commit(fixture.root, { [ONE]: 'src/a.ts const a = 1;\n' }, 'main rewrites the test');
    const { sent, result } = intentReview(fixture, tree, undefined, ['--fold']);
    assert.match(sent.out, /^folded main into /m);
    assert.match(sent.out, /^ {2}caught a-one:1 src\/a\.ts:1 by checks\/one\.expect, /m);
    assert.equal(result.code, 0, shown(result));
    assert.ok(result.out.split('\n').includes(said('a-one:1')), shown(result));
    assert.deepEqual(runs(fixture), [ONE]);

    // What ran is the intent review's own now, read at the test as it stands.
    commit(tree, { 'docs/b.md': 'a-two is done\n' });
    const next = intentReview(fixture, tree);
    assert.doesNotMatch(next.sent.out, /^ {2}caught /m);
    assert.equal(next.result.code, 0, shown(next.result));
    assert.deepEqual(runs(fixture), []);
  }
});

// --- which files a command names -----------------------------------------------------------------

/** A tree with test files, and what the test of an entry that ran before `change` is held to after it. */
function changing(change) {
  const { root } = repo({ files: {
    'src/a.test.ts': 'one\ntwo\n', 'src/b.test.ts': 'one\ntwo\n', 'web/src/c.test.ts': 'one\ntwo\n', 'web/d e.test.ts': 'one\ntwo\n', 'web/bin.dat': 'a\0b\n',
  } });
  const at = git(root, ['rev-parse', 'HEAD']);
  commit(root, change);
  const files = testsChanged(root);
  return { root, at, reads: (command) => files({ at, test: command }) };
}

test('a test command names its files by path, alone or under the folder it runs in, with the case it selects left off', () => {
  const all = { 'src/a.test.ts': 'one\n', 'web/src/c.test.ts': 'one\nthree\n', 'web/d e.test.ts': null, 'web/bin.dat': 'a\0c\n' };
  const { root, at, reads } = changing(all);
  for (const [command, files] of [
    ['npx vitest run src/a.test.ts -t "the total"', ['src/a.test.ts']],
    ['npx vitest run ./src/a.test.ts:12', ['src/a.test.ts']],
    ['pytest src/a.test.ts::TestTotal::test_two', ['src/a.test.ts']],
    ['SPEC=src/a.test.ts make test', ['src/a.test.ts']],
    ['tool --file=src/a.test.ts', ['src/a.test.ts']],
    ['cd web && npx vitest run src/c.test.ts', ['web/src/c.test.ts']],
    ['cd web && node ../src/a.test.ts', ['src/a.test.ts']],
    ["bash -c 'cd web && npx vitest run src/c.test.ts'", ['web/src/c.test.ts']],
    ['pnpm --dir web test "d e.test.ts" bin.dat', ['web/bin.dat', 'web/d e.test.ts']],
    ['npx vitest run src/a.test.ts web/src/c.test.ts', ['src/a.test.ts', 'web/src/c.test.ts']],
    // Not one of these names a file of the tree that changed: another file, a folder, a case by its name, and a path outside it.
    ['npx vitest run src/b.test.ts', []],
    ['go test ./web/...', []],
    ['npx vitest run web/', []],
    ['cargo test a_test', []],
    ['node /src/a.test.ts', []],
  ]) assert.deepEqual(reads(command), files, command);
  assert.deepEqual(testsChanged(root)({ test: 'npx vitest run src/a.test.ts' }), [], 'an entry whose commit is not known');
  const check = { at, file: './src/a.test.ts', test: 'grep -q one src/a.test.ts && ! grep -q one web/src/c.test.ts' };
  assert.deepEqual(testsChanged(root)(check), ['web/src/c.test.ts'], 'the file the mutant breaks is not what caught it');
});

test('git is asked once for each commit and set of changed files, not once for each mutant', () => {
  const { root, at } = changing({ 'src/a.test.ts': 'one\n', 'src/b.test.ts': 'two\n' });
  const bin = path.join(path.dirname(root), 'bin');
  const log = path.join(path.dirname(root), 'calls.log');
  fs.mkdirSync(bin);
  const real = process.env.PATH.split(path.delimiter).map((dir) => path.join(dir, 'git')).find((file) => fs.existsSync(file));
  writeFile(path.join(bin, 'git'), `#!/bin/sh\necho "$*" >> '${log}'\nexec '${real}' "$@"\n`, { mode: 0o755 });
  const before = process.env.PATH;
  process.env.PATH = `${bin}${path.delimiter}${before}`;
  const later = git(root, ['commit-tree', `${at}^{tree}`, '-p', at, '-m', 'the same tree']);
  try {
    // Two reviews of one process, each with mutants of other cases in the same files.
    for (const files of [testsChanged(root), testsChanged(root)]) {
      for (let n = 0; n < 6; n += 1) {
        assert.deepEqual(files({ at, test: `npx vitest run src/a.test.ts -t "case ${n}"` }), ['src/a.test.ts']);
        assert.deepEqual(files({ at: later, test: `npx vitest run src/b.test.ts -t "case ${n}"` }), ['src/b.test.ts']);
      }
    }
  } finally {
    process.env.PATH = before;
  }
  const calls = fs.readFileSync(log, 'utf8').split('\n').filter((line) => / diff /.test(line));
  assert.equal(calls.length, 4, calls.join('\n'));
});
