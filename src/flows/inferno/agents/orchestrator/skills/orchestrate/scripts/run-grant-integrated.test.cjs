'use strict';

// A path the item takes after a sibling that changed it was integrated. The sibling ran beside the
// item's earlier attempts, but none of them owned the path, so neither the grant nor verify-item
// reads its change as made beside the item (integratedBefore in run-sibling.cjs). A change that is
// not integrated, or that an attempt of the item was at work on too, is refused as before.

const assert = require('node:assert/strict');
const test = require('node:test');

const { fixture, spec } = require('./run-attribution-fixture.cjs');

const ITEMS = { a: ['a.cjs'], b: ['b.cjs', 'shared.cjs'], c: ['c.cjs', 'shared.cjs'] };

function landFor(f, item, ...files) {
  f.git('add', ...files);
  f.git('commit', '-qm', `${item} lands\n\nItem: ${item}`);
}

/** Items a and b dispatched side by side; b changes shared.cjs and is accepted. Returns both dispatch ids. */
function beside(f) {
  const one = f.start('--item', 'a');
  const two = f.start('--item', 'b');
  f.write('shared.cjs', 'changed by b\n');
  f.accepted(two, ['shared.cjs']);
  return { one, two };
}

/** Item a's edit written, accepted by the `accept` given, and landed. */
function acceptAndLand(f, one, accept = f.accepted) {
  f.write('a.cjs', 'module.exports = 2;\n');
  accept(one, ['a.cjs']);
  landFor(f, 'a', 'a.cjs');
}

/** The planner adds `file` to what a's spec owns. */
function widen(f, file) {
  f.write('.specs-inferno/intents/alpha/work-items/a.md', spec('a', ['a.cjs', file]));
  f.git('commit', '-qam', 'the planner widens a');
}

const grant = (f, dispatch) => f.call('grant', dispatch, '--path', 'shared.cjs', '--tree', f.root);

/** A correction of a changes shared.cjs and a.cjs verifies with nothing outside. */
function corrects(f, fix) {
  f.write('shared.cjs', 'changed by b\nthen by a\n');
  f.accepted(fix, ['shared.cjs']);
  const result = f.verify('a');
  assert.equal(result.code, 0, result.out);
  assert.deepEqual([result.data.outside, result.data.unreported], [[], []]);
}

function refused(f, dispatch, ...names) {
  const result = grant(f, dispatch);
  assert.equal(result.code, 2, result.out);
  assert.match(result.out, /DISPATCH_PROOF\] grant shared\.cjs: /);
  for (const name of names) assert.ok(result.out.includes(name), `${name}: ${result.out}`);
}

test('a grant on a correction takes a path a sibling changed beside the item and landed before it, and verify-item agrees', (t) => {
  const f = fixture(t, ITEMS);
  const { one } = beside(f);
  landFor(f, 'b', 'shared.cjs');
  acceptAndLand(f, one);
  const fix = f.start('--item', 'a');
  const granted = grant(f, fix);
  assert.equal(granted.code, 0, granted.out);
  corrects(f, fix);
});

test('the same path owned by the spec from the correction on is no overlap at verify-item', (t) => {
  const f = fixture(t, ITEMS);
  const { one } = beside(f);
  landFor(f, 'b', 'shared.cjs');
  acceptAndLand(f, one);
  widen(f, 'shared.cjs');
  corrects(f, f.start('--item', 'a'));
});

test('a grant is refused while the sibling\'s change is not committed, and a fresh dispatch after it landed clears it, as the refusal says', (t) => {
  const f = fixture(t, ITEMS);
  const { one, two } = beside(f);
  acceptAndLand(f, one);
  const again = f.start('--item', 'b');
  f.write('b.cjs', 'module.exports = 2;\n');
  f.accepted(again, ['b.cjs']);
  const fix = f.start('--item', 'a');
  refused(f, fix, `dispatch ${again} for b changed it beside this item (its attempt ${two}, seq 2 to 3)`,
    'let the change wait until b is integrated and dispatch a again');
  landFor(f, 'b', 'b.cjs', 'shared.cjs');
  refused(f, fix, 'changed it beside this item');
  f.accepted(fix, []);
  const fresh = f.start('--item', 'a');
  assert.equal(grant(f, fresh).code, 0);
  corrects(f, fresh);
});

test('a sibling that landed its change and then changed the path again, not committed, still refuses the grant', (t) => {
  const f = fixture(t, ITEMS);
  const one = f.start('--item', 'a');
  for (const body of ['changed by b\n', 'changed by b again\n']) {
    const two = f.start('--item', 'b');
    f.write('shared.cjs', body);
    f.accepted(two, ['shared.cjs']);
    if (body === 'changed by b\n') landFor(f, 'b', 'shared.cjs');
  }
  acceptAndLand(f, one);
  refused(f, f.start('--item', 'a'), 'changed it beside this item');
});

test('a second change of the sibling that somebody commits without naming the sibling still refuses the grant', (t) => {
  const f = fixture(t, ITEMS);
  const one = f.start('--item', 'a');
  const two = f.start('--item', 'b');
  f.write('shared.cjs', 'changed by b\n');
  f.accepted(two, ['shared.cjs']);
  landFor(f, 'b', 'shared.cjs');
  const again = f.start('--item', 'b');
  f.write('shared.cjs', 'changed by b again\n');
  f.accepted(again, ['shared.cjs']);
  f.land('shared.cjs');
  acceptAndLand(f, one);
  refused(f, f.start('--item', 'a'), 'changed it beside this item');
});

test('a commit of the sibling before the item\'s first dispatch does not hold what the same run changed after it', (t) => {
  const f = fixture(t, ITEMS);
  const two = f.start('--item', 'b');
  f.write('shared.cjs', 'changed by b\n');
  landFor(f, 'b', 'shared.cjs');
  const one = f.start('--item', 'a');
  f.write('shared.cjs', 'changed by b again\n');
  f.accepted(two, ['shared.cjs']);
  f.land('shared.cjs');
  acceptAndLand(f, one);
  refused(f, f.start('--item', 'a'), `dispatch ${two} for b changed it beside this item (seq 1 to 3)`);
});

test('of two siblings at work on the path at once, the one that is not integrated is refused, by the grant and by verify-item', (t) => {
  for (const [integrated, open] of [['b', 'c'], ['c', 'b']]) {
    const f = fixture(t, ITEMS);
    const one = f.start('--item', 'a');
    const ids = { b: f.start('--item', 'b'), c: f.startOverlapping('c') };
    f.write('shared.cjs', 'changed by b and c\n');
    for (const item of ['b', 'c']) f.accepted(ids[item], ['shared.cjs']);
    landFor(f, integrated, 'shared.cjs');
    acceptAndLand(f, one);
    refused(f, f.start('--item', 'a'), `dispatch ${ids[open]} for ${open} changed it beside this item`);
    widen(f, 'shared.cjs');
    const fix = f.start('--item', 'a');
    f.write('shared.cjs', 'then by a\n');
    f.accepted(fix, ['shared.cjs']);
    for (const peers of [[ids.b, ids.c], [ids.c, ids.b]]) {
      const result = f.verify('a', '--peers', JSON.stringify(peers));
      assert.equal(result.code, 2, result.out);
      assert.match(result.out, new RegExp(`overlaps at shared\\.cjs with dispatch ${ids[open]}`));
    }
  }
});

test('a landed path whose name reads as a pattern is read as itself', (t) => {
  const page = 'pages/[id].cjs';
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs', page] });
  const one = f.start('--item', 'a');
  const two = f.start('--item', 'b');
  f.write(page, 'changed by b\n');
  f.accepted(two, [page]);
  landFor(f, 'b', '.');
  acceptAndLand(f, one);
  widen(f, page);
  const fix = f.start('--item', 'a');
  f.write(page, 'changed by b\nthen by a\n');
  f.accepted(fix, [page]);
  const result = f.verify('a');
  assert.equal(result.code, 0, result.out);
});

test('a path an earlier attempt of the item reported beside the sibling is refused, integrated or not', (t) => {
  const f = fixture(t, ITEMS);
  const { one } = beside(f);
  f.write('a.cjs', 'module.exports = 2;\n');
  f.acceptedPast(one, ['a.cjs', 'shared.cjs']);
  landFor(f, 'b', 'shared.cjs');
  landFor(f, 'a', 'a.cjs');
  refused(f, f.start('--item', 'a'), 'changed it beside this item');
});

/** verify-item of a refuses the overlap at `file` with `dispatch`. */
function overlaps(f, file, dispatch) {
  const result = f.verify('a');
  assert.equal(result.code, 2, result.out);
  assert.ok(result.out.includes(`overlaps at ${file} with dispatch ${dispatch}`), result.out);
}

test('a path an earlier attempt of the item owned beside the sibling is an overlap, though that attempt did not report it', (t) => {
  const f = fixture(t, { a: ['a.cjs', 'shared.cjs'], b: ['b.cjs', 'shared.cjs'] });
  const one = f.start('--item', 'a');
  const two = f.startOverlapping('b');
  f.write('shared.cjs', 'changed by b\n');
  f.accepted(two, ['shared.cjs']);
  landFor(f, 'b', 'shared.cjs');
  acceptAndLand(f, one, f.acceptedPast);
  const fix = f.start('--item', 'a');
  f.write('shared.cjs', 'changed by b\nthen by a\n');
  f.accepted(fix, ['shared.cjs']);
  overlaps(f, 'shared.cjs', two);
});

test('a path only the spec came to own, that no attempt of the item took, stays an overlap', (t) => {
  const f = fixture(t, ITEMS);
  const { one, two } = beside(f);
  landFor(f, 'b', 'shared.cjs');
  acceptAndLand(f, one);
  widen(f, 'shared.cjs');
  overlaps(f, 'shared.cjs', two);
});

test('a sibling still at work when the correction began refuses the grant, though its change had landed', (t) => {
  const f = fixture(t, ITEMS);
  const one = f.start('--item', 'a');
  const two = f.start('--item', 'b');
  f.write('shared.cjs', 'changed by b\n');
  landFor(f, 'b', 'shared.cjs');
  acceptAndLand(f, one);
  const fix = f.start('--item', 'a');
  f.accepted(two, ['shared.cjs']);
  refused(f, fix, `dispatch ${two} for b changed it beside this item`);
});

test('a sibling that landed the path and changed it once more in the same run refuses the grant', (t) => {
  const f = fixture(t, ITEMS);
  const one = f.start('--item', 'a');
  const two = f.start('--item', 'b');
  f.write('shared.cjs', 'changed by b\n');
  landFor(f, 'b', 'shared.cjs');
  f.write('shared.cjs', 'changed by b again\n');
  f.accepted(two, ['shared.cjs']);
  acceptAndLand(f, one);
  refused(f, f.start('--item', 'a'), `dispatch ${two} for b changed it beside this item`);
});

test('a commit of the sibling at another path does not integrate this one, also where the name reads as a pattern of the other', (t) => {
  for (const [file, other] of [['shared.cjs', 'b.cjs'], ['pages/[id].cjs', 'pages/i.cjs']]) {
    const f = fixture(t, { a: ['a.cjs'], b: [other, file] });
    const one = f.start('--item', 'a');
    const two = f.start('--item', 'b');
    for (const path of [file, other]) f.write(path, 'changed by b\n');
    f.accepted(two, [file, other]);
    landFor(f, 'b', other);
    f.land(file);
    acceptAndLand(f, one);
    widen(f, file);
    const fix = f.start('--item', 'a');
    f.write(file, 'changed by b\nthen by a\n');
    f.accepted(fix, [file]);
    overlaps(f, file, two);
  }
});
