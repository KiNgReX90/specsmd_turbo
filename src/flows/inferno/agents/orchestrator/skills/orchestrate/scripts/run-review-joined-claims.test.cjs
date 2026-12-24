'use strict';

// Two items built apart and joined afterwards. Every attempt before the join was one item's alone,
// so its claims and the grants signed on it stay that item's: the review of the other is not sent
// them, and a file the item changed under a grant stays in its own review though the other owns it.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');

const { fixture } = require('./run-attribution-fixture.cjs');
const dispatch = require('./run-dispatch.cjs');
const { grant } = require('./run-grant.cjs');
const { proofAtHead } = require('./run-item-proof.cjs');
const { dispatchClaims } = require('./run-review-span.cjs');

/** Items a and b, `shared.cjs` b's by its spec, and the cache where this process reads it. */
function pair(t) {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs', 'shared.cjs'] });
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  t.after(() => { if (before === undefined) delete process.env.XDG_CACHE_HOME; else process.env.XDG_CACHE_HOME = before; });
  return f;
}

test('the review of an item of a joined chain is sent what its own attempts claimed', (t) => {
  const f = pair(t);
  const build = (item, files, granted) => {
    const id = f.start('--item', item);
    for (const file of granted) assert.equal(f.call('grant', id, '--path', `${f.root}/${file}`, '--tree', f.root).code, 0);
    for (const file of files) f.write(file, `${item}\n`);
    f.accepted(id, files);
    f.land(...files);
  };
  build('a', ['a.cjs', 'helper-a.cjs', 'shared.cjs'], ['helper-a.cjs', 'shared.cjs']);
  build('b', ['b.cjs', 'helper-b.cjs'], ['helper-b.cjs']);
  f.accepted(f.start('--items', 'a,b'), []);
  const result = f.verify('--items', 'a,b');
  assert.equal(result.code, 0, result.out);
  const sent = (item) => proofAtHead(f.root, 'alpha', item).paths;
  assert.deepEqual(sent('a'), ['a.cjs', 'helper-a.cjs', 'shared.cjs']);
  assert.deepEqual(sent('b'), ['b.cjs', 'helper-b.cjs', 'shared.cjs']);
});

test('a grant whose own attempt left the cache is claimed where a later record carries it', (t) => {
  const f = pair(t);
  const first = f.start('--item', 'a');
  assert.equal(f.call('grant', first, '--path', `${f.root}/helper-a.cjs`, '--tree', f.root).code, 0);
  f.start('--item', 'a');
  fs.rmSync(dispatch.recordFile(f.root, first));
  assert.deepEqual(dispatchClaims(f.root, 'alpha', 'a'), ['helper-a.cjs']);
});

test('a record that changed is read again by the process that read it before', (t) => {
  const f = pair(t);
  const id = f.start('--item', 'a');
  assert.deepEqual(dispatchClaims(f.root, 'alpha', 'a'), []);
  grant(id, { path: `${f.root}/helper-a.cjs`, tree: f.root });
  assert.deepEqual(dispatchClaims(f.root, 'alpha', 'a'), ['helper-a.cjs']);
  f.write('a.cjs', 'a\n');
  dispatch.acceptDispatch(f.root, { dispatch_id: id, changed_paths: ['a.cjs'] });
  assert.deepEqual(dispatchClaims(f.root, 'alpha', 'a'), ['a.cjs', 'helper-a.cjs']);
});

test('a path two items of a chain own by their specs is claimed for each of them', (t) => {
  const f = fixture(t, { a: ['a.cjs', 'both.cjs'], b: ['b.cjs', 'both.cjs'] });
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  t.after(() => { if (before === undefined) delete process.env.XDG_CACHE_HOME; else process.env.XDG_CACHE_HOME = before; });
  const id = f.start('--items', 'a,b');
  for (const file of ['a.cjs', 'b.cjs', 'both.cjs']) f.write(file, 'the work of the chain\n');
  f.accepted(id, ['a.cjs', 'b.cjs', 'both.cjs']);
  assert.deepEqual(dispatchClaims(f.root, 'alpha', 'a'), ['a.cjs', 'both.cjs']);
  assert.deepEqual(dispatchClaims(f.root, 'alpha', 'b'), ['b.cjs', 'both.cjs']);
});
