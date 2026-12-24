'use strict';

// verify-item over an item's own check whose `git grep` reads nothing: a build may move or delete the
// path the plan named, and `! git grep` and a count of zero are green over a path that is gone. The
// check is not run, the item is red, and the line says that the spec's check is what needs correcting.
// Which lines are read this way: run-check-form.test.cjs. At plan time: run-plan-lint-check.test.cjs.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const lib = require('./run-lib.cjs');
const { fixture } = require('./run-attribution-fixture.cjs');
const { proveOwed } = require('./run-prove-owed.cjs');
const { CHECK, configOf, hostOf, placed, wrapCalls } = require('./run-item-check-fixture.cjs');
const { HOST, ITEMS, JOURNEY, PATHS, configure, setup, work } = require('./run-real-app-prove-fixture.cjs');

/** Item a on the host `config` describes, built: its module moved from src/old to src/new with the name its check says is gone. */
function moved(t, check, config = null) {
  const f = hostOf(fixture(t, { a: { editable: ['src/old/a.cjs', 'src/new/a.cjs'], check: JSON.stringify(check) } }));
  if (config) {
    f.write('.specs-inferno/config.yaml', config);
    f.land('.specs-inferno/config.yaml');
  }
  const dispatch = f.start('--item', 'a');
  fs.rmSync(path.join(f.root, 'src/old'), { recursive: true });
  f.write('src/new/a.cjs', 'module.exports = OldName;\n');
  f.accepted(dispatch, ['src/old/a.cjs', 'src/new/a.cjs']);
  return f;
}

const proofOf = (f) => JSON.parse(fs.readFileSync(path.join(f.cache, 'specsmd-inferno', 'repo', 'item-proofs', 'alpha', 'a.json'), 'utf8'));
const human = (f) => f.human('verify-item', 'a', '--tree', f.root);
const LOST = 'FAIL a: its own finalize_check, not one of the host\'s verification.item_checks, has a git grep on src/old, where git reads no file, so it was not run: ' +
  'it finds nothing there whatever the code says. The line in the item\'s spec needs correcting, not the build: name the path the code went to, ' +
  'or write `test ! -e <path>` for a path that must be gone';

test('verify-item does not run a check whose git grep names a path the build moved, and is red with the path to correct', (t) => {
  for (const check of ['! git grep -n OldName -- src/old', 'test $(git grep -n OldName -- src/old | wc -l) -eq 0']) {
    const f = moved(t, `touch ../ran && ${check}`);
    const shown = human(f);
    assert.equal(shown.code, 2, shown.out);
    assert.ok(shown.out.split('\n').includes(LOST), shown.out);
    assert.doesNotMatch(shown.out, /^PASS |carries no finalize_check/m);
    assert.ok(!fs.existsSync(path.join(path.dirname(f.root), 'ran')), 'the check never ran');
  }
});

test('the red of a check that was not run stops the item as a failed check does, in the proof and in the payload', (t) => {
  const f = moved(t, '! git grep -n OldName -- src/old');
  const result = f.verify('a');
  assert.equal(result.code, 2, result.out);
  assert.deepEqual(result.data.checks, [{ item: 'a', code: null, signal: null, seconds: 0, log: null, lost: ['src/old'], command: '! git grep -n OldName -- src/old' }]);
  const proof = proofOf(f);
  assert.equal(proof.passed, false);
  assert.equal(proof.void, 'the check of a failed');
  assert.deepEqual(proof.commands, [{ item: 'a', command: '! git grep -n OldName -- src/old', exit: null, seconds: 0, counts: null, tail: [], log: null, lost: ['src/old'] }]);
});

test('the check corrected in the spec runs at the next verify-item and says what the code holds', (t) => {
  const f = moved(t, '! git grep -n OldName -- src/old');
  assert.equal(f.verify('a').code, 2);
  const spec = '.specs-inferno/intents/alpha/work-items/a.md';
  const text = fs.readFileSync(path.join(f.root, spec), 'utf8');
  f.write(spec, text.replace('! git grep -n OldName -- src/old', '! git grep --untracked -n OldName -- src/new'));
  const red = human(f);
  assert.equal(red.code, 2, red.out);
  assert.match(red.out, /^FAIL \d+s ! git grep --untracked -n OldName -- src\/new -> \S+\nsrc\/new\/a\.cjs:1:module\.exports = OldName;$/m);
  f.write(spec, text.replace('! git grep -n OldName -- src/old', 'test ! -e src/old && ! git grep --untracked -n Nowhere -- src/old src/new'));
  assert.equal(human(f).code, 0, 'a path the check itself says is gone');
});

test('a check whose paths hold files runs, a new one git does not track yet among them', (t) => {
  assert.equal(moved(t, '! git grep -n Nowhere -- src/new').verify('a').code, 0);
  assert.equal(moved(t, '! git grep -n Nowhere -- src').verify('a').code, 0);
  assert.equal(moved(t, '! git grep --untracked -n OldName -- src').verify('a').code, 2);
});

test('a check the host gives per path runs as the host wrote it, whatever its git grep names', (t) => {
  const guard = '! git grep -n OldName -- src/old';
  const f = moved(t, 'true', `delivery:\n  base_branch: main\nverification:\n  item_checks:\n    - paths: ["src/**"]\n      check: "${guard}"\n`);
  const shown = human(f);
  assert.equal(shown.code, 0, shown.out);
  assert.match(shown.out, /^PASS \d+s ! git grep -n OldName -- src\/old$/m);
});

test('of a batch only the check that lost its path is held back, and the others go through the host\'s wrapper as before', (t) => {
  const f = hostOf(fixture(t, { a: { editable: ['src/a.cjs'], check: '"! git grep -n OldName -- src/gone"' }, b: { editable: ['src/b.cjs'], check: CHECK } }));
  f.write('.specs-inferno/config.yaml', configOf());
  const dispatch = f.start('--items', 'a,b');
  for (const id of ['a', 'b']) f.write(`src/${id}.cjs`, 'module.exports = 2;\n');
  f.accepted(dispatch, ['src/a.cjs', 'src/b.cjs']);
  const shown = f.human('verify-item', '--items', 'a,b', '--tree', f.root);
  assert.equal(shown.code, 2, shown.out);
  assert.match(shown.out, /^FAIL a: its own finalize_check, .* has a git grep on src\/gone, /m);
  assert.ok(shown.out.includes(`s ${placed(f.root, CHECK)}\n`), shown.out);
  assert.deepEqual(wrapCalls(f).map((call) => call.test), [CHECK]);
  assert.deepEqual(proofOf(f).commands.map((entry) => [entry.item, entry.exit]), [['a', null], ['b', 0]]);
});

test('on a host that proves an item on the real app, a check that was not run leaves the prove unwalked, and the landing names it', (t) => {
  const check = '! git grep -n OldName -- src/gone';
  const f = setup(t, HOST, { a: { ...ITEMS.a, check: JSON.stringify(check) } });
  configure(f, `${HOST}${PATHS}  ${f.prove(0)}`);
  work(f, JOURNEY);
  const shown = human(f);
  assert.equal(shown.code, 2, shown.out);
  assert.match(shown.out, /^SKIP real_app\.prove: the check of a failed, so this proof is red whatever the prove says$/m);
  assert.deepEqual(f.heads(), [], 'the prove never ran');
  const owed = proveOwed(f.root, 'alpha', 'a', lib.readConfig(f.root));
  assert.equal(owed.red, true);
  assert.match(owed.why, /^! git grep -n OldName -- src\/gone was not run, since git reads no file on src\/gone, at [0-9a-f]{7}$/);
});
