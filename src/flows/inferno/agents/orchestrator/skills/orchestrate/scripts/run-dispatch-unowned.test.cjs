'use strict';

// A change at a path no item owns, which dispatch-log refuses like any other change no dispatch
// made. The refusal names the ways such a line does come in: committed on the base and folded in
// once a dispatch began over the put-back, or written here after the last verify-item. Both are run
// here to their end, and neither is printed for a path some item owns.

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { fixture, printedCalls } = require('./run-attribution-fixture.cjs');
const { INTENT_TREE, git, repo, reviewed, run, worktree, write } = require('./review-fixture.cjs');

const log = (f, item) => f.call('dispatch-log', 'alpha', '--item', item, '--tier', 'strong', '--agent', 'builder', '--tree', f.root);

/** The refusal of the dispatch-log of `item`. */
function refused(f, item) {
  const result = log(f, item);
  assert.equal(result.code, 2, result.out);
  assert.match(result.out, /DISPATCH_PROOF\] dispatch-log /);
  return result.out;
}

/** Item `id` dispatched, each of `files` written with its bytes, accepted and landed. */
function built(f, id, files) {
  const dispatch = f.start('--item', id);
  for (const [file, body] of Object.entries(files)) f.write(file, body);
  f.accepted(dispatch, Object.keys(files));
  f.land(...Object.keys(files));
}

function verified(f, ...items) {
  for (const item of items) {
    const result = f.verify(item);
    assert.equal(result.code, 0, `${item}: ${result.out}`);
  }
}

/** Items a and b with a landed, and `file`, which no item owns, written with a line, committed when `landed`. */
function withLine(t, file, landed) {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs'] });
  built(f, 'a', { 'a.cjs': 'a\n' });
  f.write(file, 'a line of the project\n');
  if (landed) f.land(file);
  return f;
}

test('a line no item owns comes in by a fold of the base as the refusal says, and no item answers for it', (t) => {
  for (const [file, landed] of [['other.cjs', false], ['other.cjs', true], ['notes.md', false], ['notes.md', true]]) {
    const f = withLine(t, file, landed);
    const out = refused(f, 'b');
    const said = `No item owns ${file}, so no dispatch has to make that change: ${landed ? 'commit the put-back, ' : ''}log this dispatch, ` +
      'then commit that change on main and fold main in, or write it here after the last verify-item of alpha';
    assert.ok(out.includes(said), out);
    assert.deepEqual(printedCalls(out), []);
    const back = / and put it back: (.+?)\. (?=Then log)/.exec(out)[1].replace(/^delete /, 'rm -- ');
    assert.equal(spawnSync('sh', ['-c', back], { cwd: f.root }).status, 0, back);
    if (landed) {
      f.git('add', '-A');
      f.git('commit', '-qm', 'the put-back');
    }
    const dispatch = f.start('--item', 'b');
    f.moveBase(file, 'a line of the project\n');
    f.git('merge', '-q', '--no-edit', 'main');
    f.write('b.cjs', 'b\n');
    f.accepted(dispatch, ['b.cjs']);
    f.land('b.cjs');
    verified(f, 'a', 'b');
    built(f, 'a', { 'a.cjs': 'corrected late\n' });
    verified(f, 'a', 'b');
    assert.equal(fs.readFileSync(path.join(f.root, file), 'utf8'), 'a line of the project\n');
  }
});

test('a line no item owns written after the last verify-item leaves the item to land', () => {
  const f = repo();
  const tree = worktree(f, INTENT_TREE);
  const passed = (...args) => {
    const result = run(f, [...args, '--tree', tree]);
    assert.equal(result.code, 0, result.out + result.err);
    return result.out;
  };
  const { dispatch_id: id } = JSON.parse(passed('dispatch-log', 'alpha', '--item', 'a-one', '--tier', 'strong', '--agent', 'builder', '--json'));
  write(tree, 'src/a.ts', 'export const a = 4;\n');
  passed('accept-dispatch', id, '--changed-paths', '["src/a.ts"]');
  git(tree, ['commit', '-qam', 'a-one landed', '-m', 'Item: a-one']);
  passed('verify-item', 'a-one');
  write(tree, 'NOTES.md', 'a line of the project\n');
  git(tree, ['add', 'NOTES.md']);
  git(tree, ['commit', '-qm', 'a line of the project']);
  reviewed(run, f, tree, ['a-one']);
  assert.match(passed('integrate', '--item', 'a-one'), /completed a-one/);
});

test('the sentence names only the paths no item owns, by a spec, a dispatch on record or a grant', (t) => {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs'], c: ['lib/'] });
  const dispatch = f.start('--item', 'a');
  assert.equal(f.call('grant', dispatch, '--path', 'granted.cjs', '--reason', 'the item needs it', '--tree', f.root).code, 0);
  f.write('granted.cjs', 'granted\n');
  f.accepted(dispatch, ['granted.cjs']);
  for (const file of ['a.cjs', 'b.cjs', 'granted.cjs', 'lib/new.cjs']) f.write(file, 'by hand\n');
  assert.doesNotMatch(refused(f, 'b'), /No item owns/);
  f.write('other.cjs', 'by hand\n');
  f.write('notes.md', 'by hand\n');
  assert.match(refused(f, 'b'), /No item owns notes\.md, other\.cjs, so no dispatch/);
});

test('on the base itself there is no fold to bring the line in, so only the other way is named', (t) => {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs'] });
  f.git('checkout', '-q', 'main');
  built(f, 'a', { 'a.cjs': 'a\n' });
  f.write('other.cjs', 'by hand\n');
  assert.match(refused(f, 'b'), /No item owns other\.cjs, so no dispatch has to make that change: write it here after the last verify-item of alpha/);
});
