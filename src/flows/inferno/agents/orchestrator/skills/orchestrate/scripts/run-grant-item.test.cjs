'use strict';

// A grant on a dispatch of several items that names the one it is for (`run.cjs grant --item`): the path is that
// item's as if its spec held it, for every reader of a grant, and stays so through a correction, a join, a narrowed
// attempt and a split. What a joined lineage claims with no item named: run-review-joined-claims.test.cjs. The same
// grant taken to another machine: run-carry.test.cjs.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');

const { fixture, printedCalls, spec } = require('./run-attribution-fixture.cjs');
const dispatch = require('./run-dispatch.cjs');
const { grantCalls, grantsOf } = require('./run-grant.cjs');
const lib = require('./run-lib.cjs');
const { proveOwed } = require('./run-prove-owed.cjs');
const { HOST, PATHS, configure, setup } = require('./run-real-app-prove-fixture.cjs');
const { dispatchClaims } = require('./run-review-span.cjs');

const WALK = 'walk.test.cjs';
const ITEMS = { a: ['a.cjs'], b: ['b.cjs'], c: ['c.cjs'] };

/** The items of `ITEMS`, or `items`, and the cache where this process reads it. */
function chain(t, items = ITEMS) {
  const f = fixture(t, items);
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  t.after(() => { if (before === undefined) delete process.env.XDG_CACHE_HOME; else process.env.XDG_CACHE_HOME = before; });
  const grant = (id, file, ...more) => f.human('grant', id, '--path', file, ...more, '--tree', f.root);
  return {
    ...f,
    grant,
    granted: (id, file, ...more) => {
      const result = grant(id, file, ...more);
      assert.equal(result.code, 0, result.out);
      return result.out.trim();
    },
    /** The items that claim `file`. */
    claim: (file) => Object.keys(items).filter((id) => dispatchClaims(f.root, 'alpha', id).includes(file)),
    entries: (id) => grantsOf(dispatch.readRecord(f.root, id)).map(({ path, item, owned }) => [path, item || null, Boolean(owned)]),
    spec: (id, editable) => f.write(`.specs-inferno/intents/alpha/work-items/${id}.md`, spec(id, editable)),
  };
}

test('a grant says which items of the dispatch the path counts for, and says nothing more on a dispatch of one', (t) => {
  const f = chain(t);
  const id = f.start('--items', 'a,b,c');
  const named = `dispatch ${id} for a, b, c`;
  assert.equal(f.granted(id, WALK, '--item', 'b'), `granted ${WALK} to ${named}, for b alone`);
  assert.equal(f.granted(id, 'all.cjs'), `granted all.cjs to ${named}, for each of its items: a path for one of them takes --item <id>`);
  assert.deepEqual(f.entries(id), [[WALK, 'b', false], ['all.cjs', null, false]]);
  const alone = f.start('--item', 'a', '--dispatch-id', 'd-one');
  assert.match(f.granted(alone, 'one.cjs'), /^granted one\.cjs to dispatch d-one for a, b, c, /, 'its current dispatch covers the chain');
  const g = chain(t);
  const one = g.start('--item', 'a');
  assert.equal(g.granted(one, WALK), `granted ${WALK} to dispatch ${one} for a`);
  assert.equal(g.granted(one, WALK, '--item', 'a'), `dispatch ${one} for a already owns ${WALK}`);
});

test('an item the dispatch does not cover is refused by name, and a spelling that names no one item grants nothing', (t) => {
  const f = chain(t);
  const id = f.start('--items', 'a,b');
  const refused = f.grant(id, WALK, '--item', 'c');
  assert.equal(refused.code, 2, refused.out);
  assert.match(refused.out, new RegExp(`grant ${WALK} --item c: dispatch ${id} for a, b does not cover it, so name one of its items`));
  // A path the dispatch owns already is held to the same.
  for (const [file, item] of [['a.cjs', 'c'], [WALK, 'a,b'], [WALK, '']]) assert.equal(f.grant(id, file, '--item', item).code, 2, `${file} ${item}`);
  const several = f.grant(id, WALK, '--items', 'a,b');
  assert.equal(several.code, 1, several.out);
  assert.match(several.out, /usage: node run\.cjs grant <dispatch-id> --path <file> \[--item <id>\] --tree <dir>/);
  assert.deepEqual(f.entries(id), []);
});

test('grants of one path add up: a second item, then each, and no later grant takes it from an item that has it', (t) => {
  const f = chain(t);
  const id = f.start('--items', 'a,b,c');
  f.granted(id, WALK, '--item', 'b');
  assert.match(f.granted(id, WALK, '--item', 'b'), / already owns walk\.test\.cjs, for b alone$/);
  assert.match(f.granted(id, WALK, '--item', 'c'), /^granted walk\.test\.cjs to .*, for b, c alone$/);
  assert.deepEqual(f.claim(WALK), ['b', 'c']);
  assert.match(f.granted(id, WALK), /^granted walk\.test\.cjs to .*, for each of its items: /);
  assert.deepEqual(f.claim(WALK), ['a', 'b', 'c']);
  assert.match(f.granted(id, WALK), / already owns walk\.test\.cjs, for each of its items: /);
  assert.match(f.granted(id, WALK, '--item', 'a'), / already owns walk\.test\.cjs, for each of its items$/);
  assert.deepEqual(f.entries(id), [[WALK, 'b', false], [WALK, 'c', false], [WALK, null, false]]);

  // The other way round, and on a correction, which holds the first grant as one of its own.
  f.granted(id, 'all.cjs');
  f.write(WALK, 'once\n');
  f.write('all.cjs', 'once\n');
  f.accepted(id, [WALK, 'all.cjs']);
  const next = f.start('--items', 'a,b,c');
  assert.match(f.granted(next, 'all.cjs', '--item', 'b'), /, for each of its items$/);
  f.accepted(next, []);
  assert.deepEqual(f.claim('all.cjs'), ['a', 'b', 'c']);
  const verified = f.verify('--items', 'a,b,c');
  assert.equal(verified.code, 0, verified.out);
  assert.deepEqual(verified.data.dispatches[0].granted, [WALK, 'all.cjs']);
});

test('a grant that names an item takes nothing from what an attempt before it claimed, and names whose a path is before the next one does', (t) => {
  for (const early of [true, false]) {
    const f = chain(t);
    const one = f.start('--item', 'a');
    f.granted(one, WALK);
    f.accepted(one, []);
    f.accepted(f.start('--item', 'b'), []);
    f.accepted(f.start('--item', 'c'), []);
    const joined = f.start('--items', 'a,b,c');
    if (early) assert.match(f.granted(joined, WALK, '--item', 'a'), /, for a alone$/);
    f.write(WALK, 'by the joined builder\n');
    f.accepted(joined, [WALK]);
    const claimed = early ? ['a'] : ['a', 'b', 'c'];
    assert.deepEqual(f.claim(WALK), claimed);
    const next = f.start('--items', 'a,b,c');
    f.granted(next, WALK, '--item', 'b');
    assert.deepEqual(f.claim(WALK), early ? ['a', 'b'] : claimed);
  }
});

test('a path the spec of another item owns is the named item\'s as well, through a correction and a spec that drops it', (t) => {
  const f = chain(t);
  const id = f.start('--items', 'a,b,c', '--dispatch-id', 'd-fixed');
  assert.match(f.granted(id, 'a.cjs'), / already owns a\.cjs, for a alone$/);
  assert.match(f.granted(id, 'a.cjs', '--item', 'b'), /^granted a\.cjs to .*, for a, b alone$/);
  assert.match(f.granted(id, 'a.cjs', '--item', 'a'), / already owns a\.cjs, for a, b alone$/);
  assert.match(f.granted(id, 'a.cjs'), / already owns a\.cjs, for a, b alone$/, 'its spec owns it, so a grant for each is none');
  assert.deepEqual(f.entries(id), [['a.cjs', 'b', true]]);
  // The same dispatch-log again reads the ownership it was signed with, which the grant added nothing to.
  assert.equal(f.start('--items', 'a,b,c', '--dispatch-id', id), id);
  f.write('a.cjs', 'for both\n');
  f.accepted(id, ['a.cjs']);
  assert.deepEqual(f.claim('a.cjs'), ['a', 'b']);
  const next = f.start('--items', 'a,b,c');
  assert.deepEqual(f.entries(next), [['a.cjs', 'b', true]]);
  f.accepted(next, []);
  f.spec('a', ['a2.cjs']);
  const last = f.start('--items', 'a,b,c');
  assert.deepEqual(f.entries(last), [['a.cjs', 'b', false]], 'now the grant alone makes it the dispatch\'s');
  assert.equal(f.start('--items', 'a,b,c', '--dispatch-id', last), last);
  assert.deepEqual(f.claim('a.cjs'), ['b']);
});

test('a narrowed attempt holds the grant back with its item, its accept names that item, and the next attempt carries it', (t) => {
  const f = chain(t);
  const first = f.start('--items', 'a,b,c');
  f.granted(first, WALK, '--item', 'b');
  f.granted(first, 'a.cjs', '--item', 'b');
  f.accepted(first, []);
  const narrow = f.start('--items', 'a,b,c', '--owns', 'a.cjs', '--dispatch-id', 'd-narrow');
  assert.deepEqual(f.entries(narrow), [['a.cjs', 'b', true]]);
  f.write(WALK, 'by its builder\n');
  const refused = f.accept(narrow, [WALK]);
  assert.equal(refused.code, 2, refused.out);
  const calls = printedCalls(refused.out);
  assert.equal(calls[0], `grant ${narrow} --path ${WALK} --item b --tree ${f.root}`);
  for (const call of calls) assert.equal(f.asPrinted(call).code, 0, call);
  assert.equal(f.start('--items', 'a,b,c', '--owns', 'a.cjs', '--dispatch-id', narrow), narrow);
  assert.deepEqual(f.claim(WALK), ['b']);
  const next = f.start('--items', 'a,b,c');
  assert.deepEqual(f.entries(next).sort(), [['a.cjs', 'b', true], [WALK, 'b', false]]);
});

test('a grant for each on a narrowed attempt that holds the path for one leaves the same dispatch-log as it was', (t) => {
  const f = chain(t);
  const first = f.start('--items', 'a,b');
  f.granted(first, WALK, '--item', 'b');
  f.accepted(first, []);
  const narrow = f.start('--items', 'a,b', '--owns', `a.cjs,${WALK}`, '--dispatch-id', 'd-narrow');
  f.granted(narrow, WALK);
  assert.equal(f.start('--items', 'a,b', '--owns', `a.cjs,${WALK}`, '--dispatch-id', narrow), narrow);
  assert.deepEqual(f.claim(WALK), ['a', 'b']);
});

test('a grant for one item before a join is that item\'s after it, also at a path the joined builder changes again', (t) => {
  const f = chain(t);
  const one = f.start('--item', 'b');
  f.granted(one, WALK, '--item', 'b');
  f.write(WALK, 'once\n');
  f.accepted(one, [WALK]);
  f.land(WALK);
  f.accepted(f.start('--item', 'a'), []);
  f.accepted(f.start('--item', 'c'), []);
  const joined = f.start('--items', 'a,b,c');
  f.write(WALK, 'twice\n');
  f.accepted(joined, [WALK]);
  assert.deepEqual(f.claim(WALK), ['b']);
  assert.equal(f.verify('--items', 'a,b,c').code, 0);
  // With the first attempt gone from the cache the later records carry the item too.
  fs.rmSync(dispatch.recordFile(f.root, one));
  assert.deepEqual(f.claim(WALK), ['b']);
});

test('the calls that move a claimed path into a joined dispatch name the item whose own attempt took it, and no item when the chain did', (t) => {
  const f = chain(t);
  const one = f.start('--item', 'a');
  f.write('extra.cjs', 'by a\n');
  f.acceptedPast(one, ['extra.cjs']);
  f.accepted(f.start('--item', 'b'), []);
  const joined = f.start('--items', 'a,b', '--accept-outside');
  f.write('both.cjs', 'by the builder of the chain\n');
  f.acceptedPast(joined, ['both.cjs']);
  const { out } = f.human('verify-item', '--items', 'a,b', '--tree', f.root);
  const calls = printedCalls(out.split('\n').find((line) => line.startsWith('outside ')));
  assert.deepEqual(calls.filter((call) => call.startsWith('grant ')), [
    `grant <dispatch_id> --path both.cjs --tree ${f.root}`, `grant <dispatch_id> --path extra.cjs --item a --tree ${f.root}`]);
  const logged = f.asPrinted(calls[0]);
  for (const call of calls.slice(1)) {
    const done = f.asPrinted(call.replace('<dispatch_id>', logged.data.dispatch_id));
    assert.equal(done.code, 0, `${call}: ${done.out}`);
  }
  assert.deepEqual([f.claim('extra.cjs'), f.claim('both.cjs')], [['a'], ['a', 'b']]);
});

test('a refusal over a path one item of a joined sibling took names that item in the grant it prints', (t) => {
  const f = chain(t);
  f.accepted(f.start('--item', 'a'), []);
  const one = f.start('--item', 'b');
  f.write('x.patch', 'by b\n');
  f.acceptedPast(one, ['x.patch']);
  f.accepted(f.start('--item', 'c'), []);
  f.accepted(f.start('--items', 'b,c', '--accept-outside'), []);
  const refused = f.verify('a');
  assert.equal(refused.code, 2, refused.out);
  assert.equal(printedCalls(refused.out)[1], `grant <dispatch_id> --path x.patch --item b --tree ${f.root}`);
});

test('a printed grant names an item only when the dispatch covers it and every attempt that took the path was its own', () => {
  const record = (...items) => ({ assignment: { items, ownership: { editable: [] } } });
  const named = (held, ...takers) => grantCalls('/w', 'd-1', held, WALK, takers).map((call) => (/ --item (\S+)/.exec(call) || [])[1] || null);
  const both = record('a', 'b');
  assert.deepEqual(named(both, record('a')), ['a']);
  assert.deepEqual(named(both, record('a'), record('b')), [null]);
  assert.deepEqual(named(both, record('a'), both), [null]);
  assert.deepEqual(named(both), [null]);
  assert.deepEqual(named(record('a'), record('b')), [null], 'the item that took it left the dispatch');
  const back = (...entries) => ({ assignment: { items: ['a', 'b'], ownership: { editable: [], withheld: entries } } });
  assert.deepEqual(named(back({ path: WALK, item: 'a' }, { path: WALK, item: 'b' }, { path: 'x', item: 'c' }), both), ['a', 'b']);
  assert.deepEqual(named(back({ path: WALK }, { path: WALK, item: 'b' }), both), [null]);
});

test('an accept of a dispatch of several items prints a grant that names none, since nothing says whose the path is', (t) => {
  const f = chain(t);
  const id = f.start('--items', 'a,b');
  f.write(WALK, 'new\n');
  const refused = f.accept(id, [WALK]);
  assert.equal(printedCalls(refused.out)[0], `grant ${id} --path ${WALK} --tree ${f.root}`);
});

test('a commit of another item of the chain at a path granted for one is nobody\'s, and a commit of that one is its own', (t) => {
  for (const [item, code] of [['a', 2], ['b', 0]]) {
    const f = chain(t, { ...ITEMS, d: ['d.cjs'] });
    const first = f.start('--item', 'c');
    f.granted(first, WALK);
    f.write(WALK, 'by c\n');
    f.accepted(first, [WALK]);
    f.git('add', '-A');
    f.git('commit', '-qm', 'c lands', '-m', 'Item: c');
    const from = f.git('rev-parse', 'HEAD');
    const pair = f.start('--items', 'a,b');
    f.granted(pair, WALK, '--item', 'b');
    f.write(WALK, 'by c\nthen by b\n');
    f.accepted(pair, [WALK]);
    f.git('add', '-A');
    f.git('commit', '-qm', 'the chain lands', '-m', `Item: ${item}`);
    assert.equal(f.verify('c').code, code, item);
    assert.deepEqual(f.verify('d', '--since', from).data.outside, code === 0 ? [] : [WALK], item);
  }
});

test('a grant for one item is no answer for another that took the path outside its own ownership', (t) => {
  const f = chain(t);
  const from = f.git('rev-parse', 'HEAD');
  const one = f.start('--item', 'a');
  f.write(WALK, 'by a\n');
  f.acceptedPast(one, [WALK]);
  f.accepted(f.start('--item', 'b'), []);
  f.granted(f.start('--items', 'a,b', '--accept-outside'), WALK, '--item', 'b');
  assert.deepEqual(f.verify('a', '--since', from).data.outside, [WALK]);
  assert.deepEqual(f.verify('b', '--since', from).data.explained.granted, [WALK]);
});

test('only the item a journey was granted for owes the real-app prove of it', (t) => {
  const check = 'node -e "0"';
  const f = setup(t, HOST, { a: { editable: ['a.cjs'], check }, b: { editable: ['b.cjs'], check } });
  configure(f, `${HOST}${PATHS}  ${f.prove(0)}`);
  const id = f.start('--items', 'a,b');
  for (const file of ['a.cjs', 'b.cjs', 'integration/one.journey.mjs']) f.write(file, 'one line\n');
  assert.equal(f.call('grant', id, '--path', 'integration/one.journey.mjs', '--item', 'b', '--tree', f.root).code, 0);
  f.accepted(id, ['a.cjs', 'b.cjs', 'integration/one.journey.mjs']);
  f.land('a.cjs', 'b.cjs', 'integration/one.journey.mjs');
  const owed = (item) => proveOwed(f.root, 'alpha', item, lib.readConfig(f.root));
  assert.equal(owed('a'), null);
  assert.match(owed('b').why, /owns journeys under real_app\.paths/);
  assert.equal(f.verify('a').code, 0);
  assert.equal(f.ran(), null, 'the walk is not a\'s');
  assert.equal(owed('a'), null);
  assert.equal(f.verify('b').code, 0);
  assert.equal(f.ran(), 'integration/one.journey.mjs\n');
  assert.equal(owed('b'), null);
});
