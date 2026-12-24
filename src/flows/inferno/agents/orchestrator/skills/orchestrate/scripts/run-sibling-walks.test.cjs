'use strict';

// verify-item names, for each sibling commit it read at a chain's file, the items whose review
// reads that file. It reads each item's claims once for all of those lines: every reading walks the
// item's signed lineage, so one per line made a verify-item without a check take minutes.

const assert = require('node:assert/strict');
const test = require('node:test');

const { fixture } = require('./run-attribution-fixture.cjs');
const dispatch = require('./run-dispatch.cjs');
const { verifyItem } = require('./run-item-proof.cjs');
const { siblingLines } = require('./run-sibling.cjs');

const SHARED = 12;
const shared = Array.from({ length: SHARED }, (_, n) => `a/f${n}.cjs`);

test('verify-item over a chain walks each item\'s lineage a fixed number of times, whatever its sibling lines', (t) => {
  const f = fixture(t, { a: { editable: ['a/'] }, b: { editable: ['b/'] }, c: { editable: ['a/', 'c/'] } });
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  t.after(() => { if (before === undefined) delete process.env.XDG_CACHE_HOME; else process.env.XDG_CACHE_HOME = before; });
  const chain = f.start('--items', 'a,b');
  for (const file of [...shared, 'b/f.cjs']) f.write(file, 'module.exports = 1;\n');
  f.accepted(chain, [...shared, 'b/f.cjs']);
  f.land('a', 'b');
  const sibling = f.start('--item', 'c');
  for (const file of shared) f.write(file, 'module.exports = 2;\n');
  f.accepted(sibling, shared);
  f.git('add', 'a');
  f.git('commit', '-qm', 'c landed', '-m', 'Item: c');

  const walk = dispatch.lineage;
  let walks = 0;
  dispatch.lineage = (...args) => { walks += 1; return walk(...args); };
  t.after(() => { dispatch.lineage = walk; });
  const result = verifyItem(undefined, { tree: f.root, items: 'a,b' });
  const lines = result.out.filter((line) => /changed it after the accepted dispatch of a, b, /.test(line));
  assert.equal(lines.length, SHARED, result.out.join('\n'));
  assert.ok(lines.every((line) => /the review of a is owed for /.test(line)), lines[0]);
  assert.ok(walks <= 2, `verify-item walked the lineage ${walks} times for 2 items and ${SHARED} sibling lines`);

  // A lineage walked once still leaves each reading of the claims the tree's current records to read.
  const record = dispatch.loadDispatch(f.root, { intent: 'alpha', item: 'a' });
  const commit = f.git('rev-parse', 'HEAD');
  const current = dispatch.currentRecords;
  let reads = 0;
  dispatch.currentRecords = (...args) => { reads += 1; return current(...args); };
  t.after(() => { dispatch.currentRecords = current; });
  assert.deepEqual(siblingLines(f.root, record, []), []);
  assert.equal(reads, 0, 'no line, no claim read');
  assert.equal(siblingLines(f.root, record, shared.map((file) => ({ file, items: ['c'], commit, from: `${commit}^` }))).length, SHARED);
  assert.equal(reads, 2, 'one reading an item');
});
