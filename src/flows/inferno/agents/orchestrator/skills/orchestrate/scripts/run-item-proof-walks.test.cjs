'use strict';

// proofAtHead reads each proven item's files once: a batch proof over many paths walks the
// signed lineage of each item once, never once per path. After a join every walk reads every
// attempt of the intent, so a walk per path made one review print take minutes.

const assert = require('node:assert/strict');
const test = require('node:test');

const { fixture } = require('./run-attribution-fixture.cjs');
const dispatch = require('./run-dispatch.cjs');
const { proofAtHead } = require('./run-item-proof.cjs');

const PATHS = 20;
const files = (id) => Array.from({ length: PATHS }, (_, n) => `${id}/f${n}.cjs`);
const ITEMS = { a: { editable: ['a/'], check: 'node -e "0"' }, b: { editable: ['b/'], check: 'node -e "0"' } };

test('a batch proof over many paths walks each item\'s lineage once, whatever its path count', (t) => {
  const f = fixture(t, ITEMS);
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  t.after(() => { if (before === undefined) delete process.env.XDG_CACHE_HOME; else process.env.XDG_CACHE_HOME = before; });
  const chain = f.start('--items', 'a,b');
  const written = [...files('a'), ...files('b')];
  for (const file of written) f.write(file, 'module.exports = 1;\n');
  f.accepted(chain, written);
  assert.equal(f.verify('--items', 'a,b').code, 0);
  f.land(...written);

  const walk = dispatch.lineage;
  let walks = 0;
  dispatch.lineage = (...args) => { walks += 1; return walk(...args); };
  const current = dispatch.currentRecords;
  let reads = 0;
  dispatch.currentRecords = (...args) => { reads += 1; return current(...args); };
  t.after(() => { dispatch.lineage = walk; dispatch.currentRecords = current; });
  const proof = proofAtHead(f.root, 'alpha', 'a');
  assert.equal(proof.state, 'current');
  assert.equal(proof.paths.length, PATHS);
  assert.ok(reads <= 2, `proofAtHead read the tree's current records ${reads} times for 2 items and ${2 * PATHS} paths`);
  assert.ok(walks <= 1, `proofAtHead walked the lineage ${walks} times for 2 items and ${2 * PATHS} paths`);
});
