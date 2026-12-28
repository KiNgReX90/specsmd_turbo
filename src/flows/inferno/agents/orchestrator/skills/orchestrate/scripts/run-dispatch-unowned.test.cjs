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

const { fixture, printedCalls, spec } = require('./run-attribution-fixture.cjs');
const { builtItem, carriedOut, first, landItem, second } = require('./run-carry-fixture.cjs');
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
    const said = `No item of an open intent owns ${file}, so no dispatch has to make that change: ${landed ? 'commit the put-back, ' : ''}log this dispatch, ` +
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
  assert.doesNotMatch(refused(f, 'b'), /No item of an open intent owns/);
  f.write('other.cjs', 'by hand\n');
  f.write('notes.md', 'by hand\n');
  assert.match(refused(f, 'b'), /No item of an open intent owns notes\.md, other\.cjs, so no dispatch/);
});

test('on the base itself there is no fold to bring the line in, so only the other way is named', (t) => {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs'] });
  f.git('checkout', '-q', 'main');
  built(f, 'a', { 'a.cjs': 'a\n' });
  f.write('other.cjs', 'by hand\n');
  assert.match(refused(f, 'b'), /No item of an open intent owns other\.cjs, so no dispatch has to make that change: write it here after the last verify-item of alpha/);
});

test('a path of an item of another intent is not nobody\'s while that intent is open, and one of a completed intent is', (t) => {
  for (const [status, said] of [['in_progress', false], ['pending', false], ['completed', true]]) {
    const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs'] });
    f.write('.specs-inferno/state.yaml', `${fs.readFileSync(path.join(f.root, '.specs-inferno/state.yaml'), 'utf8')}  - id: beta\n` +
      `    status: ${status}\n    work_items:\n      - id: z\n        status: pending\n`);
    f.write('.specs-inferno/intents/beta/work-items/z.md', spec('z', ['z.cjs']).replace('intent: alpha', 'intent: beta'));
    f.git('add', '-A');
    f.git('commit', '-qm', 'two intents');
    built(f, 'a', { 'a.cjs': 'a\n' });
    f.write('z.cjs', 'by hand\n');
    assert.equal(/No item of an open intent owns z\.cjs/.test(refused(f, 'b')), said, status);
  }
});

test('a path that came in with an item another machine landed is not called nobody\'s beside its carry', (t) => {
  const one = first(t, { a: ['a.cjs'], b: ['b.cjs'], c: ['c.cjs'] });
  builtItem(one, 'a', { 'a.cjs': 'a\n' });
  const { file, digest } = carriedOut(one);
  const two = second(t, one);
  assert.equal(two.take(file, digest).code, 0);
  const id = two.start('--item', 'c');
  assert.equal(two.call('grant', id, '--path', 'granted.cjs', '--reason', 'the item needs it', '--tree', two.root).code, 0);
  two.write('c.cjs', 'c\n');
  two.write('granted.cjs', 'granted\n');
  two.accepted(id, ['c.cjs', 'granted.cjs']);
  landItem(two, 'c', 'c.cjs', 'granted.cjs');
  one.git('pull', '-q', '--ff-only', two.root, 'intent');
  const alone = refused(one, 'b');
  assert.match(alone, /c\.cjs, granted\.cjs came in with commit [0-9a-f]+ of c\. When another machine dispatched it/);
  assert.doesNotMatch(alone, /No item of an open intent owns/);
  one.write('notes.md', 'by hand\n');
  assert.match(refused(one, 'b'), /No item of an open intent owns notes\.md, so/);
});

/** `other.cjs`, which no item owns, with the base's change of its last line folded in, and a line by hand, committed when `landed`. */
function overFold(t, landed) {
  const lines = (one, nine) => `${one}\n2\n3\n4\n5\n6\n7\n8\n${nine}\n`;
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs'] });
  f.moveBase('other.cjs', lines('one', 'nine'));
  f.git('merge', '-q', '--no-edit', 'main');
  built(f, 'a', { 'a.cjs': 'a\n' });
  f.moveBase('other.cjs', lines('one', 'by the base'));
  f.git('merge', '-q', '--no-edit', 'main');
  f.write('other.cjs', lines('by hand', 'by the base'));
  if (landed) f.land('other.cjs');
  return { f, lines };
}

test('a line written over a fold goes back to what the fold left, and comes in by the base with the base\'s own line standing', (t) => {
  const { f, lines } = overFold(t, false);
  const out = refused(f, 'b');
  const head = f.git('rev-parse', 'HEAD');
  assert.ok(out.includes(` and put it back: git checkout ${head} -- other.cjs. Then log the dispatch, make the change again while it is open, from a copy kept before that put-back, and list`), out);
  assert.match(out, /owns other\.cjs, so no dispatch has to make that change: log this dispatch, then commit that change on main and fold main in, or write it here/);
  f.git('checkout', head, '--', 'other.cjs');
  const dispatch = f.start('--item', 'b');
  f.moveBase('other.cjs', lines('by hand', 'by the base'));
  f.git('merge', '-q', '--no-edit', 'main');
  f.write('b.cjs', 'b\n');
  f.accepted(dispatch, ['b.cjs']);
  f.land('b.cjs');
  verified(f, 'a', 'b');
  assert.equal(fs.readFileSync(path.join(f.root, 'other.cjs'), 'utf8'), lines('by hand', 'by the base'));
});

test('no put-back that would take a line of the base off the branch is to be committed, so only the other way is named', (t) => {
  const { f } = overFold(t, true);
  const out = refused(f, 'b');
  assert.match(out, /owns other\.cjs, so no dispatch has to make that change: write it here after the last verify-item of alpha/);
  assert.doesNotMatch(out, /commit the put-back/);
});
