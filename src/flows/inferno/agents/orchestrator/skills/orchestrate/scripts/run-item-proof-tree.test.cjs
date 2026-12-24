'use strict';

// A dispatch folder is one tree's own, and an item's proof is the one file of the repository. So a
// verify-item in another tree than the intent's would read no grant of the item, walk every check, and
// leave a proof the intent's tree reads stale at the same commit. It refuses there, --since or not,
// before it runs anything, and names the intent's tree. dispatch-log, grant and accept-dispatch refuse
// too: the intent's tree never reads a record written in another one. Where no tree stands on the
// intent's run branch nothing is refused.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const attribution = require('./run-attribution-fixture.cjs');
const dispatch = require('./run-dispatch.cjs');
const { git, repo, run, opened, write } = require('./run-fixture.cjs');
const { proofAtHead, proofPath } = require('./run-item-proof.cjs');
const { refuseOtherTree } = require('./run-worktrees.cjs');

const head = (tree) => git(tree, ['rev-parse', 'HEAD']).trim();
const LOG = ['--item', 'a-one', '--tier', 'strong', '--agent', 'builder'];

/** The open intent alpha with a-one built under a grant in its own tree, and a detached `copy` of the tree at the same commit. */
function granted(t) {
  const fixture = repo();
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = fixture.cache;
  t.after(() => {
    if (before === undefined) delete process.env.XDG_CACHE_HOME; else process.env.XDG_CACHE_HOME = before;
    fs.rmSync(fixture.dir, { recursive: true, force: true });
  });
  const { tree, branch } = opened(fixture);
  const at = (dir, ...args) => run(fixture, [...args, '--tree', dir], { cwd: dir });
  const done = (result) => assert.equal(result.code, 0, result.out + result.err);
  const baseline = head(tree);
  done(at(tree, 'dispatch-log', 'alpha', ...LOG, '--dispatch-id', 'd-1'));
  write(tree, 'src/a.ts', 'export const a = 2;\n');
  write(tree, 'src/a-split.ts', 'export const split = 1;\n');
  done(at(tree, 'grant', 'd-1', '--path', 'src/a-split.ts'));
  done(at(tree, 'accept-dispatch', 'd-1', '--changed-paths', '["src/a.ts","src/a-split.ts"]'));
  git(tree, ['add', '-A']);
  git(tree, ['commit', '-qm', 'the work of a-one']);
  const copy = path.join(fixture.dir, 'copy');
  git(tree, ['worktree', 'add', '-q', '--detach', copy, 'HEAD']);
  return { fixture, tree, branch, copy, baseline, at };
}

/** The refusal `result` holds: exit 2, INTENT_TREE, the intent's tree by path and branch, and no check run. */
function refused(result, { tree, branch }, said) {
  assert.equal(result.code, 2, result.out + result.err);
  assert.ok(result.err.startsWith(`ERROR [INTENT_TREE] ${said}: alpha's tree is ${tree} (${branch}), which holds its dispatch records`), result.err);
  assert.ok(result.err.trim().endsWith(`Run it with --tree ${tree}`), result.err);
  assert.equal(result.out, '');
}

test('in the intent\'s tree the item proves current, its grant inside the proof, also through a link to the tree', (t) => {
  const g = granted(t);
  for (const dir of [g.tree, path.join(g.fixture.dir, 'link')]) {
    if (dir !== g.tree) fs.symlinkSync(g.tree, dir);
    const own = g.at(dir, 'verify-item', 'a-one');
    assert.equal(own.code, 0, own.out + own.err);
  }
  const read = proofAtHead(g.tree, 'alpha', 'a-one');
  assert.equal(read.state, 'current');
  assert.deepEqual(read.paths, ['src/a-split.ts', 'src/a.ts']);
});

test('in another tree at the same commit verify-item refuses, with --since too, runs no check and leaves the proof as it was', (t) => {
  const g = granted(t);
  assert.equal(g.at(g.tree, 'verify-item', 'a-one').code, 0);
  const file = proofPath(g.tree, 'alpha', 'a-one');
  const proof = fs.readFileSync(file);
  assert.equal(head(g.copy), head(g.tree));
  refused(g.at(g.copy, 'verify-item', 'a-one'), g, 'verify-item a-one');
  refused(g.at(g.copy, 'verify-item', 'a-one', '--since', g.baseline), g, 'verify-item a-one');
  refused(g.at(g.copy, 'verify-item', '--items', 'a-one,a-two', '--since', g.baseline), g, 'verify-item a-one, a-two');
  assert.deepEqual(fs.readFileSync(file), proof);
  assert.equal(proofAtHead(g.tree, 'alpha', 'a-one').state, 'current');
});

test('dispatch-log in another tree writes no record and no log line, and grant and accept-dispatch leave a record there as it was', (t) => {
  const g = granted(t);
  const log = path.join(g.fixture.cache, 'specsmd-inferno', 'app', 'dispatch', 'alpha.log');
  const logged = fs.readFileSync(log, 'utf8');
  refused(g.at(g.copy, 'dispatch-log', 'alpha', ...LOG, '--dispatch-id', 'd-2'), g, 'dispatch-log alpha for a-one');
  assert.equal(fs.readFileSync(log, 'utf8'), logged);
  assert.equal(fs.existsSync(dispatch.recordFile(g.copy, 'd-2')), false);
  // A record an earlier runner wrote there.
  dispatch.recordDispatch(g.copy, { intent: 'alpha', items: ['a-one'], dispatch_id: 'd-2', editable: ['src/a.ts'] });
  const record = fs.readFileSync(dispatch.recordFile(g.copy, 'd-2'));
  write(g.copy, 'src/a.ts', 'export const a = 3;\n');
  refused(g.at(g.copy, 'grant', 'd-2', '--path', 'src/a-split.ts'), g, 'grant on d-2');
  refused(g.at(g.copy, 'accept-dispatch', 'd-2', '--changed-paths', '["src/a.ts"]'), g, 'accept-dispatch d-2');
  assert.deepEqual(fs.readFileSync(dispatch.recordFile(g.copy, 'd-2')), record);
});

test('nothing is refused where no tree stands on the intent\'s own run branch', (t) => {
  const g = granted(t);
  const outside = (intent, tree = g.copy) => () => refuseOtherTree(tree, intent, 'a step', 'why');
  assert.throws(outside('alpha'), { code: 'INTENT_TREE' });
  // The tree of beta-two is not beta's, whose name it starts with, and a branch without a run stamp is no run's.
  git(g.tree, ['worktree', 'add', '-q', '-b', 'inferno-intent/beta-two-20260101T000000Z', path.join(g.fixture.dir, 'two')]);
  git(g.tree, ['worktree', 'add', '-q', '-b', 'inferno-intent/gamma', path.join(g.fixture.dir, 'gamma')]);
  assert.throws(outside('beta-two'), { code: 'INTENT_TREE' });
  assert.doesNotThrow(outside('beta'));
  assert.doesNotThrow(outside('gamma'));
  // A second tree of the intent is the intent's too.
  const second = path.join(g.fixture.dir, 'second');
  git(g.tree, ['worktree', 'add', '-q', '-b', 'inferno-intent/alpha-20260101T000000Z', second]);
  assert.doesNotThrow(outside('alpha', second));
  assert.doesNotThrow(outside('alpha', g.tree));
  git(g.tree, ['worktree', 'remove', '--force', second]);
  // git still lists a tree somebody deleted by hand.
  fs.rmSync(g.tree, { recursive: true, force: true });
  assert.match(git(g.copy, ['worktree', 'list']), /inferno-intent\/alpha-/);
  assert.doesNotThrow(outside('alpha'));
});

test('verify-item in a tree on a branch no run stamped runs as it did', (t) => {
  const f = attribution.fixture(t, { a: { editable: ['a.cjs'], check: 'node -e "0"' } });
  const id = f.start('--item', 'a');
  f.write('a.cjs', 'module.exports = 2;\n');
  f.accepted(id, ['a.cjs']);
  f.land('a.cjs');
  const result = f.verify('a');
  assert.equal(result.code, 0, result.out);
});
