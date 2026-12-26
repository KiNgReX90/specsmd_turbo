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
const { review } = require('./run-review.cjs');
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

test('one review step reads what a joined lineage claims and whether a builder of it answered in one walk', (t) => {
  const f = pair(t);
  const build = (...items) => {
    const id = f.start('--items', items.join(','));
    for (const item of items) f.write(`${item}.cjs`, `${items.join(' and ')}\n`);
    f.accepted(id, items.map((item) => `${item}.cjs`));
    f.land(...items.map((item) => `${item}.cjs`));
  };
  build('a');
  build('b');
  build('a', 'b');
  assert.equal(f.verify('--items', 'a,b').code, 0);
  assert.equal(f.call('review', '--item', 'a', '--tree', f.root).code, 3);
  const reviews = '.specs-inferno/intents/alpha/reviews';
  f.write(`${reviews}/a.yaml`, 'item: a\nverdict: fix\nfiles: [a.cjs]\nfindings:\n  - criterion: AC1 the card is sold\n    file: a.cjs\n    line: 1\n' +
    '    evidence: read a.cjs, it sells no card\n    fix: sell the card\n    severity: major\n');
  f.write(`${reviews}/quality/a.yaml`, 'item: a\nverdict: clean\nfiles: [a.cjs]\n');
  assert.equal(f.call('review', '--item', 'a', '--reviewer', 'rev-1', '--quality-reviewer', 'rev-2', '--tree', f.root).code, 2);
  f.write('a.cjs', 'a peer\n');
  f.git('commit', '-qam', 'a peer', '-m', 'Item: b');

  const walk = dispatch.lineage;
  let walks = 0;
  dispatch.lineage = (...args) => { walks += 1; return walk(...args); };
  t.after(() => { dispatch.lineage = walk; });
  const open = review({ item: 'a', tree: f.root });
  assert.match(open.out[0], /: no correction of its findings since$/);
  assert.equal(walks, 1);
});

test('a path granted for one item of a joined dispatch is claimed by that item alone, and one granted for none by each', (t) => {
  const f = pair(t);
  const id = f.start('--items', 'a,b');
  const granted = f.call('grant', id, '--path', `${f.root}/walk.test.cjs`, '--item', 'b', '--tree', f.root);
  assert.equal(granted.code, 0, granted.out);
  assert.equal(f.call('grant', id, '--path', `${f.root}/both.cjs`, '--tree', f.root).code, 0);
  for (const file of ['a.cjs', 'b.cjs', 'walk.test.cjs', 'both.cjs']) f.write(file, 'once\n');
  f.accepted(id, ['a.cjs', 'b.cjs', 'walk.test.cjs', 'both.cjs']);
  assert.deepEqual(dispatchClaims(f.root, 'alpha', 'a'), ['a.cjs', 'both.cjs']);
  assert.deepEqual(dispatchClaims(f.root, 'alpha', 'b'), ['b.cjs', 'both.cjs', 'walk.test.cjs']);
  // A correction carries the grant and the item it is for.
  const next = f.start('--items', 'a,b');
  f.write('walk.test.cjs', 'twice\n');
  f.accepted(next, ['walk.test.cjs']);
  assert.deepEqual(dispatchClaims(f.root, 'alpha', 'a'), ['a.cjs', 'both.cjs']);
  assert.deepEqual(dispatchClaims(f.root, 'alpha', 'b'), ['b.cjs', 'both.cjs', 'walk.test.cjs']);
  const refused = f.call('grant', f.start('--items', 'a,b'), '--path', `${f.root}/late.cjs`, '--item', 'c', '--tree', f.root);
  assert.equal(refused.code, 2, refused.out);
  assert.match(refused.out, /--item c: dispatch \S+ for a, b does not cover it/);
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
