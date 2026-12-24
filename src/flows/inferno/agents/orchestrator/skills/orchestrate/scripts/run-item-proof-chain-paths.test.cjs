'use strict';

// A chain's dispatch claims for every item it built, and the proof of one of its items, taken with
// verify-item <id>, holds that item's paths: the ones the chain's proof cuts to it. A path no item's
// spec owns stays with each. So its first review reads no other item's files, a commit on another
// item's file leaves its proof current, and verify-item runs no other item's journeys.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');

const { fixture } = require('./run-attribution-fixture.cjs');
const { proofAtHead, proofPath } = require('./run-item-proof.cjs');

const WRITTEN = ['a/one.cjs', 'b/one.cjs', 'b/two.cjs', 'shared.cjs'];

/** Items a and b built and landed as one chain, with the proof of a as its review reads it. */
function chain(t) {
  const f = fixture(t, { a: { editable: ['a/'], check: 'node -e "0"' }, b: { editable: ['b/'], check: 'node -e "0"' } });
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  t.after(() => { if (before === undefined) delete process.env.XDG_CACHE_HOME; else process.env.XDG_CACHE_HOME = before; });
  const turn = (files, value) => {
    const id = f.start('--items', 'a,b');
    // A path no spec owns goes in under a grant, as an orchestrator lets it in.
    if (files.includes('shared.cjs')) assert.equal(f.call('grant', id, '--path', `${f.root}/shared.cjs`, '--tree', f.root).code, 0);
    for (const file of files) f.write(file, `module.exports = ${value};\n`);
    f.accepted(id, files);
    f.land(...files);
  };
  turn(WRITTEN, 1);
  return { f, turn, proof: () => proofAtHead(f.root, 'alpha', 'a') };
}

test('the proof of one item of a chain names the paths the proof of the chain gives it', (t) => {
  const { f, proof } = chain(t);
  f.verify('--items', 'a,b');
  assert.deepEqual(proof().paths, ['a/one.cjs', 'shared.cjs']);
  f.verify('a');
  assert.equal(proof().state, 'current');
  assert.deepEqual(proof().paths, ['a/one.cjs', 'shared.cjs']);
});

test('a commit on another item\'s file leaves the proof of one item of the chain current', (t) => {
  const { f, turn, proof } = chain(t);
  f.verify('a');
  turn(['b/one.cjs'], 2);
  assert.equal(proof().state, 'current');
  turn(['shared.cjs'], 2);
  assert.equal(proof().state, 'stale');
});

test('verify-item of one item of a chain runs no journey of another item on the real app', (t) => {
  const { f } = chain(t);
  f.write('.specs-inferno/config.yaml', 'delivery:\n  base_branch: main\nreal_app:\n  paths: ["b/**"]\n  prove: "true"\n');
  f.land('.specs-inferno/config.yaml');
  const real = (item) => { f.verify(item); return JSON.parse(fs.readFileSync(proofPath(f.root, 'alpha', item), 'utf8')).real_app; };
  assert.deepEqual(real('b').journeys, ['b/one.cjs', 'b/two.cjs']);
  assert.equal(real('a'), null);
});
