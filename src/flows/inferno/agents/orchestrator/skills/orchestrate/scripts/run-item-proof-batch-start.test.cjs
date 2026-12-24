'use strict';

// verify-item --items over items that were dispatched apart: the one proof it writes starts at the
// oldest first baseline among them, whatever the order they are named in, so each item's first
// review reads its whole diff.

const assert = require('node:assert/strict');
const test = require('node:test');

const { fixture } = require('./run-attribution-fixture.cjs');
const { proofAtHead } = require('./run-item-proof.cjs');

for (const order of ['a,b', 'b,a']) {
  test(`the proof of ${order}, dispatched apart, holds the change of the older item`, (t) => {
    const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs'] });
    const before = process.env.XDG_CACHE_HOME;
    process.env.XDG_CACHE_HOME = f.cache;
    t.after(() => { if (before === undefined) delete process.env.XDG_CACHE_HOME; else process.env.XDG_CACHE_HOME = before; });
    for (const item of ['a', 'b']) {
      const id = f.start('--item', item);
      f.write(`${item}.cjs`, `${item}\n`);
      f.accepted(id, [`${item}.cjs`]);
      f.land(`${item}.cjs`);
    }
    const result = f.verify('--items', order);
    assert.equal(result.code, 0, result.out);
    const proof = proofAtHead(f.root, 'alpha', 'a');
    assert.equal(proof.state, 'current');
    assert.deepEqual(proof.paths, ['a.cjs']);
    assert.match(f.git('diff', '--name-only', proof.from, 'HEAD'), /^a\.cjs$/m);
  });
}
