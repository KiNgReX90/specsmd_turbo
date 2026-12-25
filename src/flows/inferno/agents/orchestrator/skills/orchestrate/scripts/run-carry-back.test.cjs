'use strict';

// An intent that comes back to a tree that went on without it. A dispatch-log there names the carry before it
// has a landed item put back, records of another intent refuse the carry only where nothing says which ran first,
// and each call either prints runs as printed.

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { printedCalls, spec } = require('./run-attribution-fixture.cjs');
const { builtItem, carriedOut, first, landItem, second, stateOf } = require('./run-carry-fixture.cjs');
const { writeFile } = require('./test-write.cjs');

const RUN = path.join(__dirname, 'run.cjs');
const two = (value) => `module.exports = ${value};\n`;
const logged = (m, item, intent = 'alpha') => m.call('dispatch-log', intent, '--item', item, '--tier', 'strong', '--agent', 'builder', '--tree', m.root);

/** `line` run by a shell in `cwd`, on the cache of the machine `m`. */
function shell(m, cwd, line) {
  const result = spawnSync('sh', ['-c', line], { cwd, encoding: 'utf8', env: { ...process.env, CLAUDE_BUILD_WRAPPED: '1', XDG_CACHE_HOME: m.cache } });
  return { code: result.status, out: result.stdout + result.stderr };
}

/** Intent beta in the ledger of `f` with the item `id`, which owns z.cjs. */
function withBeta(f, id = 'z') {
  const state = path.join(f.root, '.specs-inferno/state.yaml');
  writeFile(state, `${fs.readFileSync(state, 'utf8')}  - id: beta\n    status: in_progress\n    work_items:\n      - id: ${id}\n        status: pending\n`);
  f.write(`.specs-inferno/intents/beta/work-items/${id}.md`, spec(id, ['z.cjs']).replace('intent: alpha', 'intent: beta'));
  f.git('add', '-A');
  f.git('commit', '-qm', 'two intents');
}

/** Item z of beta built and landed in the tree of `f`. Returns the dispatch id. */
function builtBeta(f, value = 1) {
  const started = logged(f, 'z', 'beta');
  assert.equal(started.code, 0, started.out);
  f.write('z.cjs', two(value));
  f.accepted(started.data.dispatch_id, ['z.cjs']);
  landItem(f, 'z', 'z.cjs');
  return started.data.dispatch_id;
}

/** Alpha dispatched in the tree of `f`, carried to a second machine that builds item b, and the branch pulled back without the records, `meanwhile` done here before that. */
function away(t, f, meanwhile = () => {}) {
  builtItem(f, 'a', { 'a.cjs': two(2) });
  const m = second(t, f);
  const there = carriedOut(f);
  assert.equal(m.take(there.file, there.digest).code, 0);
  const b = builtItem(m, 'b', { 'b.cjs': two(2) });
  meanwhile();
  f.git('pull', '-q', '--no-rebase', m.root, 'intent');
  return { m, b };
}

test('a dispatch-log over an item another machine landed names the commit and the carry before the way to put it back', (t) => {
  const f = first(t, { a: ['a.cjs'], b: ['b.cjs'], c: ['c.cjs'] });
  const { m, b } = away(t, f);
  const again = builtItem(m, 'b', { 'b.cjs': two(3) });
  f.git('pull', '-q', '--no-rebase', m.root, 'intent');
  const refused = logged(f, 'c');
  assert.equal(refused.code, 2, refused.out);
  const text = refused.out;
  const [one, other] = ['HEAD~1', 'HEAD'].map((commit) => f.git('rev-parse', '--short', commit));
  assert.match(text, new RegExp(`b\\.cjs came in with commit ${one} of b, commit ${other} of b\\. When another machine dispatched it`));
  assert.deepEqual(printedCalls(text), ['carry alpha --out <file> --tree <its tree>', `carry alpha --in <file> --digest <sha256> --tree ${f.root}`]);
  assert.ok(text.indexOf('carry alpha --in') < text.indexOf('put it back: git checkout'), 'the carry comes first');
  assert.match(text, /goes before this dispatch-log, which refuses the carry once it is recorded\. When none did, set the change aside/);
  const back = carriedOut(m, 'back.json');
  const taken = f.take(back.file, back.digest);
  assert.deepEqual([taken.code, taken.data.dispatches], [0, [b, again]], taken.out);
  const next = logged(f, 'c');
  assert.equal(next.code, 0, next.out);
});

test('a change no commit of an item explains is put back as before', (t) => {
  const f = first(t, { a: ['a.cjs'], b: ['b.cjs'] });
  builtItem(f, 'a', { 'a.cjs': two(2) });
  const plain = (says) => {
    const refused = logged(f, 'b');
    assert.equal(refused.code, 2, refused.out);
    assert.match(refused.out, says);
    assert.doesNotMatch(refused.out, /carry/);
    assert.match(refused.out, /for it\. Set the change aside and put it back: git checkout /);
  };
  f.write('other.cjs', 'an edit nobody committed\n');
  // A commit of an item that left the changed path alone explains nothing of it.
  f.git('commit', '-q', '--allow-empty', '-m', 'an item landed', '-m', 'Item: b');
  plain(/other\.cjs changed/);
  f.git('commit', '-qam', 'a commit that names no item');
  plain(/other\.cjs changed/);
  f.git('commit', '-q', '--amend', '-m', 'one that names an item of no intent', '-m', 'Item: elsewhere');
  plain(/other\.cjs changed/);
});

test('the carry a dispatch-log names is of the intent whose item landed, and of its own where two intents hold the id', (t) => {
  for (const [id, intents] of [['z', ['beta']], ['b', ['alpha']]]) {
    const f = first(t, { a: ['a.cjs'], b: ['b.cjs'] });
    withBeta(f, id);
    builtItem(f, 'a', { 'a.cjs': two(2) });
    f.write('z.cjs', two(1));
    landItem(f, id, 'z.cjs');
    const refused = logged(f, 'a');
    assert.equal(refused.code, 2, refused.out);
    assert.deepEqual([...refused.out.matchAll(/carry (\S+) --in/g)].map(([, intent]) => intent), intents);
  }
});

test('records of another intent that ran before all the file brings are passed over', (t) => {
  const f = first(t, { a: ['a.cjs'], b: ['b.cjs'], c: ['c.cjs'] });
  withBeta(f);
  builtBeta(f);
  const { m, b } = away(t, f);
  const back = carriedOut(m, 'back.json');
  const taken = f.take(back.file, back.digest);
  assert.deepEqual([taken.code, taken.data.dispatches], [0, [b]], taken.out);
  for (const item of ['a', 'b']) {
    const verified = f.verify(item);
    assert.deepEqual([verified.code, verified.data.outside], [0, []], verified.out);
  }
  assert.equal(logged(f, 'c').code, 0);
});

test('a file whose every record is here already is taken beside another intent that went on', (t) => {
  const f = first(t, { a: ['a.cjs'] });
  withBeta(f);
  builtItem(f, 'a', { 'a.cjs': two(2) });
  const { file, digest } = carriedOut(f);
  builtBeta(f);
  const again = f.take(file, digest);
  assert.deepEqual([again.code, again.data.dispatches], [0, []], again.out);
});

test('another intent dispatched while this one was away refuses the file by name, for a new record and for an accept alone', (t) => {
  const f = first(t, { a: ['a.cjs'], b: ['b.cjs'] });
  withBeta(f);
  let z = null;
  const { m } = away(t, f, () => { z = builtBeta(f); });
  const back = carriedOut(m, 'back.json');
  const held = stateOf(f);
  const refused = f.take(back.file, back.digest);
  assert.equal(refused.code, 2, refused.out);
  assert.match(refused.out, new RegExp(`dispatch ${z} for z is of beta and was recorded in ${f.root} after alpha left it`));
  assert.deepEqual(stateOf(f), held, 'a refused carry wrote nothing');

  // Started here and accepted on the second machine alone: the accept is all the file brings, under the number beta took.
  const g = first(t, { a: ['a.cjs'], b: ['b.cjs'] });
  withBeta(g);
  const a = g.start('--item', 'a');
  const n = second(t, g);
  const there = carriedOut(g);
  assert.equal(n.take(there.file, there.digest).code, 0);
  n.write('a.cjs', two(2));
  n.accepted(a, ['a.cjs']);
  landItem(n, 'a', 'a.cjs');
  const own = logged(g, 'z', 'beta');
  assert.equal(own.code, 0, own.out);
  g.git('pull', '-q', '--no-rebase', n.root, 'intent');
  const accepted = carriedOut(n, 'back.json');
  assert.match(g.take(accepted.file, accepted.digest).out, new RegExp(`dispatch ${own.data.dispatch_id} for z is of beta`));
});

test('the tree of its own such a refusal prints takes the file, and the intent goes on there', (t) => {
  const origin = first(t, { a: ['a.cjs'], b: ['b.cjs'], c: ['c.cjs'] });
  withBeta(origin);
  const f = second(t, origin, [], 'my repo');
  const { m } = away(t, f, () => builtBeta(f));
  const back = carriedOut(m, 'the way back.json');
  const refused = f.told('carry', 'alpha', '--in', back.file, '--digest', back.digest);
  const [, made, call] = /Give alpha a tree of its own and take the file in there: (git worktree add .+), then run\.cjs (.+)$/m.exec(refused.out) || [];
  assert.ok(made, refused.out);
  const add = shell(f, f.root, made);
  assert.equal(add.code, 0, add.out);
  const took = shell(f, f.root, `node '${RUN}' ${call}`);
  assert.equal(took.code, 0, took.out);
  const own = { ...f, root: path.join(f.dir, 'my repo-inferno-alpha') };
  const proven = (item) => {
    const verified = f.call('verify-item', item, '--tree', own.root);
    assert.deepEqual([verified.code, verified.data.outside], [0, []], verified.out);
  };
  for (const item of ['a', 'b']) proven(item);
  const next = logged(own, 'c');
  assert.equal(next.code, 0, next.out);
  writeFile(path.join(own.root, 'c.cjs'), two(2));
  assert.equal(f.call('accept-dispatch', next.data.dispatch_id, '--changed-paths', '["c.cjs"]', '--tree', own.root).code, 0);
  proven('c');
  assert.match(logged(f, 'c').out, /\[INTENT_TREE\]/, 'the records of the intent go into its own tree from then on');
});

test('the calls a carry prints run as printed in a tree whose path holds a space', (t) => {
  const f = first(t, { a: ['a.cjs'] });
  builtItem(f, 'a', { 'a.cjs': two(2) });
  const m = second(t, f, [], 'my repo');
  const { file, digest } = carriedOut(f);
  const [, taking] = printedCalls(m.told('verify-item', 'a').out);
  assert.match(taking, /^carry alpha --in <file> --digest <sha256> --tree '/);
  const took = shell(m, m.dir, `node '${RUN}' ${taking.replace('<file>', file).replace('<sha256>', digest)}`);
  assert.equal(took.code, 0, took.out);
});

test('a tree that is no repository is refused as one, whichever way the carry goes', (t) => {
  const f = first(t, { a: ['a.cjs'] });
  builtItem(f, 'a', { 'a.cjs': two(2) });
  const { file, digest } = carriedOut(f);
  for (const tree of [f.dir, path.join(f.dir, 'nowhere')]) {
    for (const way of [['--in', file, '--digest', digest], ['--out', path.join(f.dir, 'more.json')]]) {
      const refused = f.call('carry', 'alpha', ...way, '--tree', tree);
      assert.equal(refused.code, 2, refused.out);
      assert.match(refused.out, new RegExp(`^ERROR \\[NO_REPO\\] not inside a git repository: ${tree}`));
    }
  }
});
