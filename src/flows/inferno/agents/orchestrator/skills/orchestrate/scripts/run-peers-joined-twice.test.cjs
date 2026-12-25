'use strict';

// verify-item on a dispatch that joins a batch which itself joined earlier histories: every join
// keeps the histories it joined apart, not only the last one. A peer overlaps only beside an
// attempt of a history that claims or owns the file it changed.

const assert = require('node:assert/strict');
const test = require('node:test');

const { fixture } = require('./run-attribution-fixture.cjs');

const ITEMS = { a: ['a.cjs'], b: ['shared.cjs', 'b.cjs'], c: ['shared.cjs', 'c.cjs'], e: ['e.cjs'] };

/** Item b completed on shared.cjs, then item a beside a peer c that changed shared.cjs after b ended. */
function peerBesideA(f) {
  const b = f.start('--item', 'b');
  f.write('shared.cjs', 'b\n');
  f.write('b.cjs', 'module.exports = 2;\n');
  f.accepted(b, ['shared.cjs', 'b.cjs']);
  assert.equal(f.verify('b').code, 0);
  const a = f.start('--item', 'a');
  const peer = f.start('--item', 'c');
  f.write('a.cjs', 'module.exports = 2;\n');
  f.write('shared.cjs', 'b\nc\n');
  f.write('c.cjs', 'module.exports = 2;\n');
  f.accepted(a, ['a.cjs']);
  f.accepted(peer, ['shared.cjs', 'c.cjs']);
  assert.equal(f.verify('a').code, 0);
  return peer;
}

test('a second join keeps apart the histories the first join kept apart', (t) => {
  const f = fixture(t, ITEMS);
  const peer = peerBesideA(f);
  const first = f.start('--items', 'a,b');
  f.write('a.cjs', 'module.exports = 3;\n');
  f.accepted(first, ['a.cjs']);
  assert.equal(f.verify('--items', 'a,b').code, 0, 'the first join alone passes, as before');
  const e = f.start('--item', 'e');
  f.write('e.cjs', 'module.exports = 2;\n');
  f.accepted(e, ['e.cjs']);
  const second = f.start('--items', 'a,b,e');
  f.write('a.cjs', 'module.exports = 4;\n');
  f.accepted(second, ['a.cjs']);
  const result = f.verify('--items', 'a,b,e');
  assert.doesNotMatch(result.out, new RegExp(`overlaps at shared\\.cjs with dispatch ${peer}`),
    'peer c ran beside item a alone, and a never owned or changed shared.cjs');
  assert.equal(result.code, 0, result.out);
  assert.deepEqual(result.data.outside, []);
  assert.deepEqual(result.data.unreported, []);
});

test('after two joins, the same peer beside the attempt of the item that owns the file is still refused', (t) => {
  const f = fixture(t, ITEMS);
  const b = f.start('--item', 'b');
  const peer = f.startOverlapping('c');
  f.write('shared.cjs', 'b\n');
  f.write('b.cjs', 'module.exports = 2;\n');
  f.accepted(b, ['shared.cjs', 'b.cjs']);
  f.write('shared.cjs', 'b\nc\n');
  f.write('c.cjs', 'module.exports = 2;\n');
  f.accepted(peer, ['shared.cjs', 'c.cjs']);
  const a = f.start('--item', 'a');
  f.write('a.cjs', 'module.exports = 2;\n');
  f.accepted(a, ['a.cjs']);
  const first = f.start('--items', 'a,b');
  f.write('a.cjs', 'module.exports = 3;\n');
  f.accepted(first, ['a.cjs']);
  const e = f.start('--item', 'e');
  f.write('e.cjs', 'module.exports = 2;\n');
  f.accepted(e, ['e.cjs']);
  const second = f.start('--items', 'a,b,e');
  f.write('a.cjs', 'module.exports = 4;\n');
  f.accepted(second, ['a.cjs']);
  const result = f.verify('--items', 'a,b,e');
  assert.equal(result.code, 2, result.out);
  assert.match(result.out, new RegExp(`overlaps at shared\\.cjs with dispatch ${peer}`));
});

test('after two joins, a peer beside the first join\'s own attempt is refused at a file one of its items claimed outside its ownership', (t) => {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs'], c: ['extra.cjs'], e: ['e.cjs'] });
  f.accepted(f.start('--item', 'a'), []);
  const b = f.start('--item', 'b');
  f.write('b.cjs', 'module.exports = 2;\n');
  f.write('extra.cjs', 'b\n');
  f.acceptedPast(b, ['b.cjs', 'extra.cjs']);
  const first = f.start('--items', 'a,b');
  const peer = f.start('--item', 'c');
  f.write('a.cjs', 'module.exports = 2;\n');
  f.write('extra.cjs', 'b\nc\n');
  f.accepted(first, ['a.cjs']);
  f.accepted(peer, ['extra.cjs']);
  f.accepted(f.start('--item', 'e'), []);
  const second = f.start('--items', 'a,b,e');
  f.write('a.cjs', 'module.exports = 3;\n');
  f.accepted(second, ['a.cjs']);
  const result = f.verify('--items', 'a,b,e');
  assert.equal(result.code, 2, result.out);
  assert.match(result.out, new RegExp(`overlaps at extra\\.cjs with dispatch ${peer}`));
});
