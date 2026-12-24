'use strict';

// Every dispatch of a reviewer names a copy of the tree that the runner made: a detached worktree at
// the end of the range, beside the intent tree, with worktree.bootstrap run in it. The reviewer reads,
// breaks and runs there, so a line it breaks by hand never lands under a check that runs on the intent
// tree, which stands in the dispatch's `write` line alone.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { CONFIG, INTENT_TREE, git, repo, run, worktree, write } = require('./review-fixture.cjs');
const { copyPath } = require('./run-review-copy.cjs');
const { writeFile } = require('./test-write.cjs');

const shown = (result) => result.out + result.err;
const REVIEW = '.specs-inferno/intents/alpha/reviews/a-one.yaml';
const QUALITY = '.specs-inferno/intents/alpha/reviews/quality/a-one.yaml';
const CLEAN = 'item: a-one\nverdict: clean\nfiles: [src/a.ts]\n';
const LENSES = ['contract', 'quality'];

/** An intent worktree with a-one committed, on a host whose bootstrap is `bootstrap` and that names its real-app helpers. */
function host(bootstrap = ['echo installed >> ../installs; echo yes > installed.txt']) {
  const list = bootstrap.map((command) => `    - ${JSON.stringify(command)}\n`).join('');
  const f = repo({ config: `${CONFIG}worktree:\n  bootstrap:\n${list}real_app:\n  paths: ["e2e/**"]\n`, files: { '.gitignore': 'installed.txt\n' } });
  const tree = worktree(f, INTENT_TREE);
  write(tree, 'src/a.ts', 'export const a = 2;\n');
  git(tree, ['commit', '-qam', 'a-one built']);
  const review = (...args) => run(f, ['review', '--item', 'a-one', '--tree', tree, ...args]);
  const installs = () => fs.readFileSync(path.join(path.dirname(f.root), 'installs'), 'utf8').split('\n').filter(Boolean).length;
  return { f, tree, review, installs, copies: LENSES.map((lens) => copyPath(tree, `a-one-${lens}`)) };
}

const detached = (tree) => git(tree, ['worktree', 'list', '--porcelain']).split('\n\n').filter((entry) => /^detached$/m.test(entry)).map((entry) => /^worktree (.*)$/m.exec(entry)[1]);

test('the first dispatch of an item names one copy per lens at the range\'s end, bootstrapped, and the live tree in the write lines alone; the record removes both', () => {
  const { f, tree, review, installs, copies } = host();
  const dispatch = review();
  assert.equal(dispatch.code, 3, shown(dispatch));
  const lines = dispatch.out.split('\n');
  assert.deepEqual(lines.filter((line) => line.startsWith('  copy ')).map((line) => /^ {2}copy (\S+): read, break and run in this folder alone; /.exec(line)[1]), copies);
  assert.deepEqual(detached(tree).sort(), [...copies].sort());
  for (const copy of copies) {
    assert.equal(path.dirname(copy), path.dirname(tree), 'beside the intent tree, so on its filesystem');
    assert.equal(git(copy, ['rev-parse', 'HEAD']), git(tree, ['rev-parse', 'HEAD']));
    assert.equal(fs.readFileSync(path.join(copy, 'installed.txt'), 'utf8'), 'yes\n');
  }
  assert.equal(installs(), 2);
  const named = lines.filter((line) => line.startsWith('  ') && new RegExp(`${tree}(?!-review-)`).test(line));
  assert.deepEqual(named, [`  write ${path.join(tree, REVIEW)}`, `  write ${path.join(tree, QUALITY)}`]);
  assert.match(dispatch.out, new RegExp(`^ {2}real-app .* --tree ${copies[0]}$`, 'm'), 'the check of the dispatch reads the copy');

  const other = copyPath(tree, 'a-two-contract');
  git(tree, ['worktree', 'add', '-q', '--detach', other]);
  for (const rel of [REVIEW, QUALITY]) write(tree, rel, CLEAN);
  const recorded = review('--reviewer', 'rev-1', '--quality-reviewer', 'rev-q');
  assert.equal(recorded.code, 0, shown(recorded));
  assert.deepEqual(detached(tree), [other], 'another reviewer still reads in its own');
  for (const copy of copies) assert.ok(!fs.existsSync(copy));
  assert.equal(git(f.root, ['status', '--porcelain']), '');
});

test('a dispatch printed again takes the copy it made, put back to HEAD as committed, and pays the bootstrap once', () => {
  const { tree, review, installs, copies } = host();
  assert.equal(review().code, 3);
  write(copies[0], 'src/a.ts', 'broken by hand\n');
  write(copies[0], 'scratch.txt', 'left behind\n');
  write(tree, 'src/a.ts', 'export const a = 3;\n');
  git(tree, ['commit', '-qam', 'a correction']);
  assert.equal(review().code, 3);
  assert.equal(git(copies[0], ['rev-parse', 'HEAD']), git(tree, ['rev-parse', 'HEAD']));
  assert.equal(fs.readFileSync(path.join(copies[0], 'src/a.ts'), 'utf8'), 'export const a = 3;\n');
  assert.equal(git(copies[0], ['status', '--porcelain']), '');
  assert.equal(installs(), 2);
});

test('a copy that cannot be made, or whose bootstrap fails, stops no review: its line says so', () => {
  const failing = host(['echo no network; exit 4']);
  const dispatch = failing.review();
  assert.equal(dispatch.code, 3, shown(dispatch));
  assert.match(dispatch.out, new RegExp(`^ {2}copy ${failing.copies[0]}: read, break and run in this folder alone, though its worktree\\.bootstrap failed -> \\S+\\.log; `, 'm'));

  const taken = host();
  write(taken.copies[0], 'mine.txt', 'a folder of somebody else\n');
  const none = taken.review();
  assert.equal(none.code, 3, shown(none));
  assert.match(none.out, new RegExp(`^ {2}copy none: ${taken.copies[0]} exists and is no copy of this tree\\. Read here, and break and run nothing in this tree: `, 'm'));
  assert.match(none.out, new RegExp(`^ {2}real-app .* --tree ${taken.tree}$`, 'm'));
  assert.equal(fs.readFileSync(path.join(taken.copies[0], 'mine.txt'), 'utf8'), 'a folder of somebody else\n');
});

test('the intent review gets a copy too, its record removes it, and teardown removes every copy the tree still has', () => {
  const { f, tree, review } = host();
  write(tree, '.specs-inferno/intents/alpha/scan.yaml', 'lines: []\n');
  git(tree, ['add', '-A']);
  git(tree, ['commit', '-qm', 'the scan']);
  const copy = copyPath(tree, 'intent');
  const dispatch = run(f, ['review', '--tree', tree]);
  assert.equal(dispatch.code, 3, shown(dispatch));
  assert.match(dispatch.out, new RegExp(`^ {2}copy ${copy}: `, 'm'));
  assert.match(dispatch.out, new RegExp(`^ {2}write ${tree}/\\.specs-inferno/intents/alpha/review\\.yaml$`, 'm'));
  assert.deepEqual(detached(tree), [copy]);
  write(tree, '.specs-inferno/intents/alpha/review.yaml', 'verdict: clean\n');
  const recorded = run(f, ['review', '--tree', tree, '--reviewer', 'rev-1']);
  assert.equal(recorded.code, 0, shown(recorded));
  assert.deepEqual(detached(tree), []);

  // A dispatch whose review was never recorded leaves its copies to the end of the worktree.
  assert.equal(review().code, 3);
  assert.equal(detached(tree).length, 2);
  git(f.root, ['merge', '-q', `inferno-intent/${INTENT_TREE}`]);
  const state = path.join(f.root, '.specs-inferno/state.yaml');
  writeFile(state, fs.readFileSync(state, 'utf8').replace('status: in_progress', 'status: completed'));
  const down = run(f, ['teardown', '--tree', tree]);
  assert.equal(down.code, 0, shown(down));
  assert.deepEqual(git(f.root, ['worktree', 'list', '--porcelain']).match(/^worktree .*$/gm), [`worktree ${f.root}`]);
});
