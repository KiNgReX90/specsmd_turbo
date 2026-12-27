'use strict';

// proofAtHead reads each proven item's files once: a batch proof over many paths walks the
// signed lineage of each item once, never once per path. After a join every walk reads every
// attempt of the intent, so a walk per path made one review print take minutes. Nor does it resolve
// a path the items own once per changed path, which made each read of a long intent's proof take forty seconds.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { fixture } = require('./run-attribution-fixture.cjs');
const lib = require('./run-lib.cjs');
const dispatch = require('./run-dispatch.cjs');
const { proofAtHead } = require('./run-item-proof.cjs');
const { refuseUnproven } = require('./run-prove-owed.cjs');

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
  const { realpathSync } = fs;
  const resolved = {};
  fs.realpathSync = (file, ...rest) => {
    resolved[file] = (resolved[file] || 0) + 1;
    return realpathSync(file, ...rest);
  };
  t.after(() => { dispatch.lineage = walk; dispatch.currentRecords = current; fs.realpathSync = realpathSync; });
  const proof = proofAtHead(f.root, 'alpha', 'a');
  assert.equal(proof.state, 'current');
  assert.equal(proof.paths.length, PATHS);
  assert.ok(reads <= 2, `proofAtHead read the tree's current records ${reads} times for 2 items and ${2 * PATHS} paths`);
  // Once as a changed path and once as an owned one, against the items of the proof and against the item asked for.
  for (const file of files('a')) {
    const times = Object.entries(resolved).filter(([name]) => name.endsWith(`${path.sep}${file}`)).reduce((sum, [, count]) => sum + count, 0);
    assert.ok(times >= 1 && times <= 4, `proofAtHead resolved ${file} ${times} times for ${2 * PATHS} paths`);
  }
  assert.ok(walks <= 1, `proofAtHead walked the lineage ${walks} times for 2 items and ${2 * PATHS} paths`);
});

test('one pass over the items of a joint proof holds it to HEAD once, and asks who owns a path only where its bytes stand', (t) => {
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
  const { gitLines } = lib;
  const current = dispatch.currentRecords;
  let [diffs, reads] = [0, 0];
  lib.gitLines = (tree, args, ...rest) => { if (args[0] === 'diff') diffs += 1; return gitLines(tree, args, ...rest); };
  dispatch.currentRecords = (...args) => { reads += 1; return current(...args); };
  t.after(() => { lib.gitLines = gitLines; dispatch.currentRecords = current; });
  const asked = (seen) => { [diffs, reads] = [0, 0]; return ['a', 'b'].map((id) => proofAtHead(f.root, 'alpha', id, null, seen)); };
  const apart = asked();
  assert.deepEqual(apart.map(({ state }) => state), ['current', 'current']);
  assert.equal(diffs, 2);
  assert.deepEqual(asked(new Map()).map(({ state, paths }) => [state, paths]), apart.map(({ state, paths }) => [state, paths]));
  assert.equal(diffs, 1, 'what changed since the baseline was listed once for the two items');
  f.write('a/f0.cjs', 'module.exports = 2;\n');
  f.land('a/f0.cjs');
  assert.deepEqual(asked(new Map()).map(({ state, beyond }) => [state, beyond]), [['stale', undefined], ['stale', undefined]]);
  assert.deepEqual([diffs, reads], [0, 0], 'a proof of other bytes is told by its hash');
});

test('a landing is refused on the proofs whose bytes are gone before any other is asked, and names those it did not ask', (t) => {
  const f = fixture(t, ITEMS);
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  t.after(() => { if (before === undefined) delete process.env.XDG_CACHE_HOME; else process.env.XDG_CACHE_HOME = before; });
  for (const id of ['a', 'b']) {
    const dispatchId = f.start('--item', id);
    f.write(`${id}/f0.cjs`, 'module.exports = 1;\n');
    f.accepted(dispatchId, [`${id}/f0.cjs`]);
    assert.equal(f.verify(id).code, 0);
    f.land(`${id}/f0.cjs`);
  }
  const config = { ...lib.readConfig(f.root), real_app: { prove: 'node walk.cjs', paths: ['a/**', 'b/**'] } };
  const refused = () => { try { refuseUnproven(f.root, ['a', 'b'], {}, config); } catch (error) { return error; } return null; };
  const both = refused();
  assert.equal(both.code, 'ITEM_PROOF_OWED');
  assert.match(both.message, /nothing integrated: a: [^;]*; b: [^;]*; then /);
  f.write('b/f0.cjs', 'module.exports = 2;\n');
  f.land('b/f0.cjs');
  const { code, exit, message } = refused();
  assert.deepEqual([code, exit], ['ITEM_PROOF_OWED', 3]);
  assert.match(message, /nothing integrated: b: its proof \S+ was taken over an older state of its paths, run [^;]*; not asked yet: a; then /);
});
