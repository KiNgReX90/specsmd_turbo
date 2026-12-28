'use strict';

// A changed path that came in with a commit of an item another machine built, whose records are not
// here. A dispatch logged here first refuses the carry of those records, so verify-item names the
// carry before its calls, and never has such a path of another item put back: dispatch-log refuses
// it then and says what to do. A commit that landed what a dispatch here holds brought nothing in.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { printedCalls } = require('./run-attribution-fixture.cjs');
const { builtItem, carriedOut, first, landItem, second } = require('./run-carry-fixture.cjs');

/** Item a landed on machine one and carried to machine two, which builds `item` with `files`, pulled back to one without its records. */
function away(t, item, files) {
  const one = first(t, { a: ['a.cjs', 'a two.cjs'], b: ['b.cjs'], c: ['c.cjs'] });
  builtItem(one, 'a', { 'a.cjs': 'a\n' });
  const there = carriedOut(one);
  const two = second(t, one);
  assert.equal(two.take(there.file, there.digest).code, 0);
  builtItem(two, item, files);
  one.git('pull', '-q', '--ff-only', two.root, 'intent');
  return { one, two };
}

function refused(f, item) {
  const result = f.verify(item);
  assert.equal(result.code, 2, result.out);
  assert.match(result.out, /DISPATCH_PROOF\] accepted dispatch bytes changed at a\.cjs: /);
  return result.out;
}

/** The records of `two` taken in on `one`, and each of `items` verified there. */
function carriedIn(one, two, ...items) {
  const back = carriedOut(two, 'back.json');
  const taken = one.take(back.file, back.digest);
  assert.equal(taken.code, 0, taken.out);
  for (const item of items) assert.equal(one.verify(item).code, 0, item);
}

test('beside work of another machine the carry is named and nothing of it is put back, so no call here shuts the carry out', (t) => {
  const { one, two } = away(t, 'c', { 'c.cjs': 'the work of c\n' });
  one.write('a.cjs', 'late\n');
  one.write('other.cjs', 'of nobody\n');
  const text = refused(one, 'a');
  const sha = one.git('rev-parse', '--short', 'HEAD');
  assert.ok(text.includes(`c.cjs came in with commit ${sha} of c. When another machine dispatched it, run there: `), text);
  assert.match(text, /; that goes before any dispatch-log here, which refuses the carry once it is recorded, and verify-item again after it\. When none did, dispatch-log refuses c\.cjs and says how to set it aside\n/);
  assert.match(text, /\ndispatch-log refuses other\.cjs as well, changed since /);
  assert.doesNotMatch(text, /-- c\.cjs/);
  assert.ok(text.indexOf('carry alpha --in') < text.indexOf('dispatch-log alpha'), 'the carry comes first');
  // Followed past the carry, the first call refuses and records nothing.
  one.git('checkout', 'HEAD', '--', 'a.cjs', 'other.cjs');
  const log = one.asPrinted(printedCalls(text).find((line) => line.startsWith('dispatch-log')));
  assert.equal(log.code, 2, log.out);
  assert.match(log.out, /c\.cjs came in with commit/);
  carriedIn(one, two, 'a', 'c');
});

test('an item\'s own file that another machine corrected gets the carry before its put-back', (t) => {
  for (const [item, extra] of [['a', {}], ['c', { 'c.cjs': 'c\n' }]]) {
    const { one, two } = away(t, 'a', { 'a.cjs': 'corrected there\n' });
    if (item === 'c') {
      builtItem(two, 'c', extra);
      one.git('pull', '-q', '--ff-only', two.root, 'intent');
    }
    const text = refused(one, 'a');
    assert.match(text, /a\.cjs(, c\.cjs)? came in with commit [0-9a-f]+ of a(, commit [0-9a-f]+ of c)?\. When another machine dispatched it/);
    assert.match(text, item === 'a' ? /When none did, the calls here hold\n/ : /When none did, the calls here hold, and dispatch-log refuses c\.cjs and says how to set it aside\n/);
    assert.ok(text.indexOf('carry alpha --in') < text.indexOf('A correction already made is set aside first'), 'the carry comes first');
    carriedIn(one, two, 'a');
  }
});

test('a file of the item another machine wrote first does not go along here, since its dispatch is there', (t) => {
  const { one, two } = away(t, 'a', { 'a two.cjs': 'written there\n' });
  one.write('a.cjs', 'late\n');
  const text = refused(one, 'a');
  assert.match(text, /a two\.cjs came in with commit [0-9a-f]+ of a\. .* When none did, dispatch-log refuses a two\.cjs and says how to set it aside\n/);
  assert.match(text, /--changed-paths '\["a\.cjs"\]'/);
  one.git('checkout', 'HEAD', '--', 'a.cjs');
  carriedIn(one, two, 'a');
});

test('an item landed here from the bytes its dispatch holds is no work of another machine', (t) => {
  const f = first(t, { a: ['a.cjs'], b: ['b.cjs'], c: ['c.cjs'] });
  builtItem(f, 'a', { 'a.cjs': 'a\n' });
  builtItem(f, 'b', { 'b.cjs': 'b\n' });
  f.write('a.cjs', 'late a\n');
  f.write('b.cjs', 'late b\n');
  const text = refused(f, 'a');
  assert.doesNotMatch(text, /came in with|carry /);
  assert.match(text, /dispatch-log refuses b\.cjs as well, .*: git checkout [0-9a-f]{40} -- b\.cjs\n/);
  const log = f.call('dispatch-log', 'alpha', '--item', 'c', '--tier', 'strong', '--agent', 'builder', '--tree', f.root);
  assert.equal(log.code, 2, log.out);
  assert.doesNotMatch(log.out, /came in with|carry /);
});

test('what another intent shipped to the base and a fold brought in is named with no carry, and work beside it still is', (t) => {
  const f = first(t, { a: ['a.cjs'], b: ['b.cjs'] });
  const state = '.specs-inferno/state.yaml';
  f.write(state, `${fs.readFileSync(path.join(f.root, state), 'utf8')}  - id: beta\n    status: completed\n    work_items:\n      - id: z\n        status: completed\n`);
  f.git('commit', '-qam', 'beta');
  builtItem(f, 'a', { 'a.cjs': 'a\n' });
  f.moveBase('other.cjs', 'one\n2\n3\nby z\n');
  f.git('-C', path.join(f.dir, 'base'), 'commit', '-q', '--amend', '-m', 'z landed', '-m', 'Item: z');
  f.moveBase('more.cjs', 'by the base\n');
  f.git('merge', '-q', '--no-edit', 'main');
  f.write('other.cjs', 'by hand\n2\n3\nby z\n');
  const log = () => f.call('dispatch-log', 'alpha', '--item', 'b', '--tier', 'strong', '--agent', 'builder', '--tree', f.root).out;
  const door = log();
  assert.doesNotMatch(door, /came in with|carry /);
  assert.match(door, /\. No item of an open intent owns other\.cjs, so no dispatch has to make that change: log this dispatch, then commit that change on main and fold main in/);
  f.write('a.cjs', 'late\n');
  assert.doesNotMatch(refused(f, 'a'), /came in with|carry /);

  f.write('b.cjs', 'b, from another machine\n');
  landItem(f, 'b', 'b.cjs');
  const sha = f.git('rev-parse', '--short', 'HEAD');
  for (const text of [refused(f, 'a'), log()]) assert.match(text, new RegExp(`b\\.cjs came in with commit ${sha} of b\\. `));
  for (const text of [refused(f, 'a'), log()]) assert.doesNotMatch(text, /of z\b/);
});
