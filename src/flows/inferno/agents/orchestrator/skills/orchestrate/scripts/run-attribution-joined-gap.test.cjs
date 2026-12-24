'use strict';

// A join takes the oldest first baseline of the items it joins. A change no dispatch made, between
// two dispatches of a third item, then lies in the joined timeline though neither joined item was at
// work, and no later record can claim it. verify-item names it and fails nothing. What nobody claims
// while a joined item was at work, or after the last attempt, is outside as before.

const assert = require('node:assert/strict');
const test = require('node:test');

const { fixture } = require('./run-attribution-fixture.cjs');

const ITEMS = { old: ['p/'], repair: ['p/', 'q.cjs'], other: ['i.cjs'] };

/** Item `old`, then `other`, whose files the orchestrator puts back between its two dispatches. */
function putBack(t) {
  const f = fixture(t, ITEMS);
  const build = (item, files, value) => {
    const id = f.startOverlapping(item);
    for (const file of files) f.write(file, value);
    f.accepted(id, files);
  };
  build('old', ['p/one.cjs'], 'old\n');
  build('other', ['i.cjs'], 'built\n');
  f.write('i.cjs', 'module.exports = 1;\n');
  build('other', ['i.cjs'], 'built\n');
  const join = () => f.accepted(f.start('--items', 'old,repair'), []);
  return { f, build, join, verify: () => f.verify('--items', 'old,repair') };
}

test('a join is not held to a put-back between two dispatches of an item it does not cover', (t) => {
  const { f, build, join, verify } = putBack(t);
  build('repair', ['p/one.cjs'], 'repaired\n');
  assert.equal(f.verify('repair').code, 0, 'the younger item alone passes');
  join();
  const result = verify();
  assert.deepEqual(result.data.outside, []);
  assert.equal(result.code, 0, result.out);
  assert.deepEqual(result.data.dispatches[0].between, ['i.cjs']);
  assert.match(f.human('verify-item', '--items', 'old,repair', '--tree', f.root).out, /changed between dispatches of .*, no dispatch claims: i\.cjs/);
});

test('a path nobody claims that changed while a joined item was at work is still outside', (t) => {
  const { f, join, verify } = putBack(t);
  const id = f.start('--item', 'repair');
  f.write('p/one.cjs', 'repaired\n');
  f.write('i.cjs', 'an escape\n');
  f.accepted(id, ['p/one.cjs']);
  join();
  const result = verify();
  assert.equal(result.code, 2, result.out);
  assert.deepEqual(result.data.outside, ['i.cjs']);
});

test('a path nobody claims that changed after the join is still outside', (t) => {
  const { f, build, join, verify } = putBack(t);
  build('repair', ['p/one.cjs'], 'repaired\n');
  join();
  f.write('i.cjs', 'late\n');
  const result = verify();
  assert.equal(result.code, 2, result.out);
  assert.deepEqual(result.data.outside, ['i.cjs']);
});

test('a path a joined item owns, changed between its attempts by no dispatch, is still unreported', (t) => {
  const { f, build, join, verify } = putBack(t);
  f.write('q.cjs', 'by hand\n');
  build('repair', ['p/one.cjs'], 'repaired\n');
  join();
  assert.deepEqual(verify().data.unreported, ['q.cjs']);
});
