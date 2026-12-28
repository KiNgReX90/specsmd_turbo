'use strict';

// A path an item takes on later without changing it, as the item that changed it long before reads it (`lent` in
// run-peers.cjs). The claim of an earlier attempt that neither reported nor owned the path yields to the item whose own
// accepted attempt changed it there, and to nobody else. Each other shape of that history is held as before.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { fixture, spec } = require('./run-attribution-fixture.cjs');

const OVERLAPS = /DISPATCH_PROOF\] dispatch ownership overlaps at /;

/** Item `id` owns `files` from here on, by its spec. */
const own = (f, id, ...files) => f.write(`.specs-inferno/intents/alpha/work-items/${id}.md`, spec(id, files));

/** Everything in the tree committed for `item`. */
function landed(f, item) {
  f.git('add', '-A');
  f.git('commit', '-qm', `${item} lands\n\nItem: ${item}`);
}

/** A dispatch of `item` no builder takes, accepted with `files`, which it leaves as they are. */
function carry(f, item, ...files) {
  const logged = f.call('dispatch-log', 'alpha', '--items', item, '--no-builder', '--tree', f.root);
  assert.equal(logged.code, 0, logged.out);
  f.accepted(logged.data.dispatch_id, files);
}

/** `item` corrected in its own file, `more` written beside it, and accepted past the door with `report`. */
function correct(f, item, more = {}, report = [`${item}.cjs`]) {
  const id = f.startOverlapping(item);
  for (const [file, body] of Object.entries({ [`${item}.cjs`]: `${item} once more\n`, ...more })) f.write(file, body);
  f.acceptedPast(id, report);
  return id;
}

/** a changes `files` by `act` beside the first attempt of b, which changes b.cjs, and lands. */
function beside(t, { items = { a: ['a.cjs', 'shared.cjs'], b: ['b.cjs'] }, act = (f) => f.write('shared.cjs', 'by a\n'), files = ['shared.cjs'], accept = true } = {}) {
  const f = fixture(t, items);
  const [one, two] = [f.startOverlapping('a'), f.startOverlapping('b')];
  f.write('b.cjs', 'b\n');
  act(f);
  f.acceptedPast(one, files);
  if (accept) f.acceptedPast(two, ['b.cjs']);
  landed(f, 'a');
  return f;
}

function clean(f, ...selector) {
  const result = f.verify(...selector);
  assert.equal(result.code, 0, `${selector.join(' ')}: ${result.out}`);
  assert.deepEqual([result.data.outside, result.data.unreported], [[], []]);
}

test('whatever a did to the path, and however many attempts b made before and after it carried it, both verify, in either order and as one batch', (t) => {
  const at = (f, file) => path.join(f.root, file);
  const shapes = {
    written: {},
    deleted: { act: (f) => fs.rmSync(at(f, 'shared.cjs')) },
    'made executable': { act: (f) => fs.chmodSync(at(f, 'shared.cjs'), 0o755) },
    moved: {
      items: { a: ['a.cjs', 'shared.cjs', 'new name.cjs'], b: ['b.cjs'] }, files: ['shared.cjs', 'new name.cjs'],
      act: (f) => { f.git('mv', '-f', 'shared.cjs', 'new name.cjs'); f.write('new name.cjs', 'moved\n'); },
    },
  };
  for (const [name, shape] of Object.entries(shapes)) {
    const f = beside(t, shape);
    correct(f, 'b');
    landed(f, 'b');
    own(f, 'b', 'b.cjs', ...(shape.files || ['shared.cjs']));
    carry(f, 'b', ...(shape.files || ['shared.cjs']));
    if (name === 'written') carry(f, 'b', 'shared.cjs');
    for (const selector of [['a'], ['b'], ['--items', 'a,b'], ['--items', 'b,a']]) clean(f, ...selector);
  }
});

test('an attempt nobody accepted and one that owned the path through a glob keep their claim on it', (t) => {
  const open = beside(t, { accept: false });
  correct(open, 'b');
  own(open, 'b', 'b.cjs', 'shared.cjs');
  carry(open, 'b', 'shared.cjs');
  assert.match(open.verify('a').out, OVERLAPS);
  // The folder is gone since, and the glob covers what was in it all the same.
  for (const entry of ['lib/*.cjs', 'lib/']) {
    const f = beside(t, { items: { a: ['a.cjs', 'lib/shared.cjs'], b: ['b.cjs', entry] }, act: (g) => fs.rmSync(path.join(g.root, 'lib'), { recursive: true }), files: ['lib/shared.cjs'] });
    carry(f, 'b', 'lib/shared.cjs');
    for (const item of ['a', 'b']) assert.match(f.verify(item).out, OVERLAPS, entry);
  }
});

test('an attempt that carried the path itself, unowned, keeps its claim on it', (t) => {
  const f = beside(t);
  // a writes the file and takes that back again, all while b runs, and b's accept lists it.
  const two = f.startOverlapping('b');
  correct(f, 'a', { 'shared.cjs': 'by a, again\n' }, ['a.cjs', 'shared.cjs']);
  correct(f, 'a', { 'a.cjs': 'a a third time\n', 'shared.cjs': 'by a\n' }, ['a.cjs', 'shared.cjs']);
  f.acceptedPast(two, ['shared.cjs']);
  landed(f, 'a');
  own(f, 'b', 'b.cjs', 'shared.cjs');
  carry(f, 'b', 'shared.cjs');
  assert.match(f.verify('a').out, OVERLAPS);
});

test('the claim yields only to an accepted attempt of the item that ran there and lists the path', (t) => {
  // a changed the path before b began, and b wrote in it beside an attempt of a that does not list it.
  const f = fixture(t, { a: ['a.cjs', 'shared.cjs'], b: ['b.cjs'] });
  correct(f, 'a', { 'shared.cjs': 'by a\n' }, ['a.cjs', 'shared.cjs']);
  const [two, three] = [f.startOverlapping('a'), f.startOverlapping('b')];
  for (const file of ['b.cjs', 'shared.cjs']) f.write(file, 'by b\n');
  f.write('a.cjs', 'a, corrected\n');
  f.acceptedPast(three, ['b.cjs']);
  f.acceptedPast(two, ['a.cjs']);
  landed(f, 'b');
  own(f, 'b', 'b.cjs', 'shared.cjs');
  carry(f, 'b', 'shared.cjs');
  assert.match(f.verify('a').out, OVERLAPS);
  // The attempt of a that ran there was never accepted, and the next one lists the path for it.
  const g = fixture(t, { a: ['a.cjs', 'shared.cjs'], b: ['b.cjs'] });
  g.startOverlapping('a');
  correct(g, 'b', { 'shared.cjs': 'by a\n' });
  correct(g, 'a', {}, ['a.cjs', 'shared.cjs']);
  landed(g, 'a');
  own(g, 'b', 'b.cjs', 'shared.cjs');
  carry(g, 'b', 'shared.cjs');
  assert.match(g.verify('a').out, OVERLAPS);
});

test('a grant of the path on a narrowed attempt of the item that changed it reads the claim as verify-item does', (t) => {
  const f = beside(t);
  own(f, 'b', 'b.cjs', 'shared.cjs');
  carry(f, 'b', 'shared.cjs');
  const logged = f.call('dispatch-log', 'alpha', '--item', 'a', '--owns', 'a.cjs', '--tier', 'strong', '--agent', 'builder', '--tree', f.root);
  assert.equal(logged.code, 0, logged.out);
  const granted = f.call('grant', logged.data.dispatch_id, '--path', 'shared.cjs', '--tree', f.root);
  assert.equal(granted.code, 0, granted.out);
  f.write('shared.cjs', 'corrected by a\n');
  f.accepted(logged.data.dispatch_id, ['shared.cjs']);
  clean(f, 'a');
});

test('a third item that could write the path is told of the dispatch that reported the change, not of the one that took it on', (t) => {
  const f = fixture(t, { a: ['a.cjs', 'shared.cjs'], b: ['b.cjs'], c: ['c.cjs', 'shared.cjs'] });
  const ids = ['a', 'b', 'c'].map((item) => f.startOverlapping(item));
  for (const file of ['a.cjs', 'b.cjs', 'c.cjs', 'shared.cjs']) f.write(file, 'module.exports = 2;\n');
  ['a.cjs', 'b.cjs', 'c.cjs'].forEach((file, at) => f.acceptedPast(ids[at], at === 0 ? [file, 'shared.cjs'] : [file]));
  landed(f, 'a');
  own(f, 'b', 'b.cjs', 'shared.cjs');
  const logged = f.call('dispatch-log', 'alpha', '--items', 'b', '--no-builder', '--tree', f.root);
  f.accepted(logged.data.dispatch_id, ['shared.cjs']);
  for (const peers of [[ids[0], logged.data.dispatch_id], [logged.data.dispatch_id, ids[0]]]) {
    assert.ok(f.verify('c', '--peers', JSON.stringify(peers)).out.includes(`overlaps at shared.cjs with dispatch ${ids[0]} `), peers.join(' '));
  }
  // Without the one that reported it, the one that took it on still tells.
  assert.ok(f.verify('c', '--peers', JSON.stringify([logged.data.dispatch_id])).out.includes(`overlaps at shared.cjs with dispatch ${logged.data.dispatch_id} `));
});
