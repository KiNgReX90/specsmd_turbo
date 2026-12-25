'use strict';

// verify-item reads each peer's frozen ownership from the disk once for the whole timeline. Once per path of
// every snapshot made the attribution of a long intent spend its time in the file system.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { fixture } = require('./run-attribution-fixture.cjs');
const { attribute } = require('./run-attribute.cjs');

const files = (id) => Array.from({ length: 20 }, (_, n) => `${id}/f${n}.cjs`);

test('a peer\'s ownership is resolved as often for twenty changed paths as for one', (t) => {
  const f = fixture(t, { a: { editable: ['a/'] }, b: { editable: ['b/'] } });
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  t.after(() => { if (before === undefined) delete process.env.XDG_CACHE_HOME; else process.env.XDG_CACHE_HOME = before; });
  const own = f.start('--item', 'a');
  f.write('a/f0.cjs', 'module.exports = 1;\n');
  for (const changed of [files('b').slice(0, 1), files('b')]) {
    const peer = f.start('--item', 'b');
    for (const file of changed) f.write(file, `module.exports = ${changed.length};\n`);
    f.accepted(peer, changed);
  }
  f.accepted(own, ['a/f0.cjs']);

  const { realpathSync } = fs;
  const entry = path.join(realpathSync(f.root), 'b');
  let resolved = 0;
  fs.realpathSync = (file, ...rest) => {
    if (file === entry) resolved += 1;
    return realpathSync(file, ...rest);
  };
  t.after(() => { fs.realpathSync = realpathSync; });
  const read = attribute(f.root, [{ intent: 'alpha', id: 'a' }], { base: 'main' });
  assert.deepEqual([read.outside, read.unreported], [[], []]);
  assert.ok(resolved >= 1 && resolved <= 2, `b's ownership was resolved ${resolved} times over two dispatches of it`);
});
