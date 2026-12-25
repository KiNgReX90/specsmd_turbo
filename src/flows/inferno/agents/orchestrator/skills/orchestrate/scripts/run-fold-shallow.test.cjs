'use strict';

// A clone without the whole history lacks the commits a fold is read from. verify-item cannot tell there what the
// base brought in, so each of its two refusals ends with the fetch that clears it, and no other clone hears of one.

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const test = require('node:test');

const { builtItem, carriedOut, first, second } = require('./run-carry-fixture.cjs');

const FETCH = /This clone is shallow and lacks the commits before its edge, which a fold is read from: run git fetch --unshallow, then this step again$/m;

/** Item a landed, then the base folded in with a change of other.cjs, then one commit more. */
function folded(t) {
  const f = first(t, { a: ['a.cjs'], b: ['b.cjs'] });
  builtItem(f, 'a', { 'a.cjs': 'module.exports = 2;\n' });
  f.moveBase('older.cjs', 'one\n');
  f.moveBase('other.cjs', 'the base changed it\n');
  f.git('merge', '-q', '--no-edit', 'main');
  f.git('commit', '-q', '--allow-empty', '-m', 'one more');
  return f;
}

test('verify-item in a shallow clone ends both its refusals with the fetch that clears them, and once fetched it passes', (t) => {
  const f = folded(t);
  const { file, digest } = carriedOut(f);
  for (const [depth, says] of [[2, /^outside a ownership\.editable: older\.cjs, other\.cjs/m], [3, /^ERROR \[GIT\] git diff /m]]) {
    const m = second(t, f);
    fs.rmSync(m.root, { recursive: true });
    execFileSync('git', ['clone', '-q', '--depth', String(depth), '--no-single-branch', '-b', 'intent', `file://${f.root}`, m.root], { stdio: 'pipe' });
    m.git('branch', 'main', 'origin/main');
    m.git('fetch', '-q', '--depth', '1', 'origin', JSON.parse(fs.readFileSync(file, 'utf8')).records[0].beforeSnapshot.head_sha);
    const taken = m.take(file, digest);
    assert.equal(taken.code, 0, taken.out);
    const refused = m.told('verify-item', 'a');
    assert.equal(refused.code, 2, refused.out);
    assert.match(refused.out, says);
    assert.match(refused.out, FETCH);
    assert.doesNotMatch(refused.out, /\.\. This clone/);
    m.git('fetch', '-q', '--unshallow');
    const whole = m.verify('a');
    assert.deepEqual([whole.code, whole.data.outside], [0, []], whole.out);
  }
});

test('a whole clone hears of no fetch', (t) => {
  const f = folded(t);
  f.write('other.cjs', 'an escape\n');
  const refused = f.human('verify-item', 'a', '--tree', f.root);
  assert.equal(refused.code, 2, refused.out);
  assert.match(refused.out, /^outside a ownership\.editable: other\.cjs$/m);
});
