'use strict';

// A record names its snapshots and an item's current file names its record. A tree that was at work when
// the runner was updated holds both whole, and is read on as it stands. Whatever of either form is gone or
// was changed is refused with what to do about it, and a run killed anywhere leaves a tree that goes on.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const dispatch = require('./run-dispatch.cjs');
const { fixture, printedCalls } = require('./run-attribution-fixture.cjs');
const { signedCopy } = require('./run-dispatch-sign.cjs');
const { RECORD, plain, read, turnOld } = require('./run-dispatch-forms-fixture.cjs');
const { verifyDispatch } = require('./run-attribute.cjs');
const { dispatchClaims } = require('./run-review-span.cjs');
const { writeFile } = require('./test-write.cjs');

const FILES = { 'a.ts': 'a', 'b.ts': 'b', 'c.ts': 'c' };
const WAY_ON = /Put it back from a copy of the cache\. With no copy .*remove .*\/dispatch\/[a-f0-9]{64}, after which dispatch-log starts afresh/;
const outsideOf = (f, id, editable) => verifyDispatch(f.tree, dispatch.loadDispatch(f.tree, { intent: 'alpha', item: id }), editable).outside;

/** `fn` refused with `DISPATCH_PROOF`, what `says` and, unless `way` is another, the way back to a cache that reads. */
function refused(fn, says, way = WAY_ON) {
  assert.throws(fn, (error) => {
    assert.equal(error.code, 'DISPATCH_PROOF', error.stack);
    assert.match(error.message, says);
    assert.match(error.message, way);
    return true;
  });
}

/** Items a and b of one chain dispatched, corrected once and accepted, beside the accepted item c. */
function chain(t) {
  const f = plain(t, FILES);
  f.start('c-1', ['c'], ['c.ts']);
  f.write('c.ts', 'C');
  f.accept('c-1', ['c.ts']);
  f.start('ab-1', ['a', 'b'], ['a.ts', 'b.ts']);
  f.write('a.ts', 'A');
  f.accept('ab-1', ['a.ts']);
  f.start('ab-2', ['a', 'b'], ['a.ts', 'b.ts']);
  f.write('b.ts', 'B');
  f.accept('ab-2', ['b.ts']);
  return f;
}

test('a record names its two snapshots, and each current file its record, signed and no copy', (t) => {
  const f = chain(t);
  const record = read(dispatch.recordFile(f.tree, 'ab-2'));
  assert.equal(record.version, 3);
  assert.deepEqual(record.previous, ['ab-1']);
  assert.deepEqual([record.beforeSnapshot, record.acceptedSnapshot].map(Object.keys), [['seq', 'head_sha', 'digest'], ['seq', 'head_sha', 'digest']]);
  assert.deepEqual([record.beforeSnapshot.seq, record.acceptedSnapshot.seq], [5, 6]);
  for (const item of ['a', 'b']) {
    const { signature, ...current } = read(f.current(item));
    assert.deepEqual(current, { version: 3, intent: 'alpha', item, dispatchId: 'ab-2' });
    assert.match(signature, /^[a-f0-9]{64}$/);
  }
  assert.deepEqual(dispatch.currentRecords(f.tree).map(({ dispatchId }) => dispatchId).sort(), ['ab-2', 'c-1']);
  assert.deepEqual(outsideOf(f, 'a', ['a.ts', 'b.ts']), []);
  assert.deepEqual(outsideOf(f, 'c', ['c.ts']), []);
});

test('a tree at work when the runner was updated goes on: a dispatch logged before is accepted after, corrected, and read beside a peer of either form', (t) => {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs'], c: ['c.cjs'] });
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  t.after(() => { if (before === undefined) delete process.env.XDG_CACHE_HOME; else process.env.XDG_CACHE_HOME = before; });
  const a = f.start('--item', 'a');
  f.write('a.cjs', 'module.exports = 2;\n');
  f.accepted(a, ['a.cjs']);
  const b = f.start('--item', 'b');
  turnOld(f.root);
  const old = read(dispatch.recordFile(f.root, a));
  assert.deepEqual([old.version, Object.hasOwn(old.acceptedSnapshot.files, 'a.cjs')], [2, true]);
  assert.equal(f.verify('a').code, 0, 'read beside a disjoint dispatch that is still open, both in the old form');

  const granted = f.call('grant', b, '--path', path.join(f.root, 'helper.cjs'), '--tree', f.root);
  assert.equal(granted.code, 0, granted.out);
  assert.deepEqual([read(dispatch.recordFile(f.root, b)).version, dispatch.loadDispatch(f.root, { dispatch_id: a }).version], [2, 2], 'a record stays what it is');
  f.write('b.cjs', 'module.exports = 2;\n');
  f.write('helper.cjs', 'granted\n');
  f.accepted(b, ['b.cjs', 'helper.cjs']);
  const mixed = read(dispatch.recordFile(f.root, b));
  assert.deepEqual([mixed.version, Object.hasOwn(mixed.beforeSnapshot, 'files'), Object.keys(mixed.acceptedSnapshot)], [3, true, ['seq', 'head_sha', 'digest']]);
  assert.equal(f.verify('b').code, 0);
  assert.equal(f.verify('a').code, 0, 'the old record beside a peer accepted in the new form');

  const again = f.start('--item', 'a');
  f.write('a.cjs', 'module.exports = 3;\n');
  f.accepted(again, ['a.cjs']);
  f.write('other.cjs', 'escaped\n');
  const escaped = f.verify('a');
  assert.equal(escaped.code, 2, escaped.out);
  assert.deepEqual(escaped.data.outside, ['other.cjs']);
  f.write('other.cjs', 'other\n');
  const clean = f.verify('a');
  assert.equal(clean.code, 0, clean.out);
  assert.deepEqual([clean.data.dispatches[0].seq, clean.data.dispatches[0].changed], [1, ['a.cjs']], 'the correction is read from the old record\'s baseline');
  const c = f.start('--item', 'c');
  f.write('c.cjs', 'module.exports = 2;\n');
  f.accepted(c, ['c.cjs']);
  for (const item of ['a', 'b', 'c']) assert.equal(f.verify(item).code, 0, item);
});

test('an old current file that holds its record whole answers as that record, and one changed by hand is refused', (t) => {
  const f = chain(t);
  turnOld(f.tree);
  assert.deepEqual(read(f.current('a')), read(dispatch.recordFile(f.tree, 'ab-2')));
  assert.deepEqual(dispatch.currentRecords(f.tree).map(({ dispatchId, version }) => [dispatchId, version]).sort(), [['ab-2', 2], ['c-1', 2]]);
  assert.deepEqual(outsideOf(f, 'a', ['a.ts', 'b.ts']), []);
  const old = read(f.current('a'));
  old.acceptedSnapshot.files['b.ts'] = old.beforeSnapshot.files['b.ts'];
  writeFile(f.current('a'), JSON.stringify(old));
  refused(() => dispatch.loadDispatch(f.tree, { intent: 'alpha', item: 'a' }), /signature or tree identity is invalid: the record of dispatch ab-2 was changed/);
  writeFile(f.current('a'), JSON.stringify(old).slice(0, 200));
  refused(() => dispatch.currentRecords(f.tree), /current file of an item was changed/);
});

test('a current file or a record that was changed, is another\'s or is gone is refused wherever it is read', (t) => {
  const f = chain(t);
  const [a, b, c] = ['a', 'b', 'c'].map(f.current);
  const [first, second, beside] = ['ab-1', 'ab-2', 'c-1'].map((id) => dispatch.recordFile(f.tree, id));
  const readers = {
    records: () => dispatch.currentRecords(f.tree),
    item: () => dispatch.loadDispatch(f.tree, { intent: 'alpha', item: 'a' }),
    lineage: () => dispatch.effective(f.tree, dispatch.loadDispatch(f.tree, { intent: 'alpha', item: 'b' })),
    planned: () => dispatch.planned(f.tree, 'alpha', ['a'], ['a.ts']),
    covered: () => dispatch.coveredItems(f.tree, 'alpha', ['a']),
    grant: () => dispatch.readRecord(f.tree, 'ab-2'),
  };
  const edited = (file, change) => () => { const held = read(file); change(held); writeFile(file, JSON.stringify(held)); };
  const cases = [
    [a, edited(a, (held) => { held.dispatchId = 'ab-1'; }), /current file of an item was changed/, ['records', 'item', 'planned', 'covered', 'lineage']],
    [a, () => writeFile(a, fs.readFileSync(c)), /or is another item's/, ['records', 'item', 'planned', 'covered']],
    [a, () => writeFile(a, ''), /current file of an item was changed/, ['records', 'item', 'planned', 'covered']],
    [second, edited(second, (held) => { held.completion.filesModified = ['a.ts', 'b.ts']; }), /the record of dispatch ab-2 was changed/, ['records', 'item', 'planned', 'covered', 'lineage']],
    [second, edited(second, (held) => { held.acceptedSnapshot.seq = 4; }), /the record of dispatch ab-2 was changed/, ['records', 'item']],
    [second, () => writeFile(second, fs.readFileSync(first)), /the record of dispatch ab-2 does not read/, ['records', 'item', 'grant']],
    [second, () => writeFile(second, '{'), /the record of dispatch ab-2 does not read/, ['records', 'item', 'grant']],
    [second, () => fs.rmSync(second), /the record of dispatch ab-2, which answers for [ab], is missing/, ['records', 'item', 'planned', 'covered']],
    [beside, () => fs.rmSync(beside), /the record of dispatch c-1, which answers for c, is missing/, ['records']],
    [first, () => fs.rmSync(first), /earlier dispatch ab-1 of a, b is missing from the cache/, ['lineage']],
    [first, edited(first, (held) => { held.phase = 'started'; }), /the record of dispatch ab-1 was changed/, ['lineage']],
  ];
  for (const [file, damage, says, seen] of cases) {
    const kept = fs.readFileSync(file);
    damage();
    for (const name of seen) refused(readers[name], says);
    writeFile(file, kept);
  }
  for (const reader of Object.values(readers)) reader();
  // One signed for this item in another tree, on a dispatch id this tree gave to other items.
  const kept = fs.readFileSync(b);
  writeFile(b, JSON.stringify(signedCopy(f.tree, { version: 3, intent: 'alpha', item: 'b', dispatchId: 'c-1' })));
  refused(readers.records, /current file of b names dispatch c-1, which does not cover it/);
  writeFile(b, kept);
  readers.records();
  writeFile(second, JSON.stringify(signedCopy(f.tree, { ...read(second), version: 4 })));
  refused(readers.records, /signature or tree identity is invalid/);
});

test('a tree\'s folder is found in the cache of the call, whichever the process asked before', (t) => {
  const f = plain(t, FILES);
  const first = f.folder();
  const kept = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = path.join(f.dir, 'another');
  try {
    assert.equal(f.folder(), first.replace(kept, path.join(f.dir, 'another')));
  } finally {
    process.env.XDG_CACHE_HOME = kept;
  }
  assert.equal(f.folder(), first);
});

test('a record that lost the current file of one item still holds its files, and asked for it names the dispatch-log that clears it', (t) => {
  const f = chain(t);
  fs.rmSync(f.current('b'));
  assert.deepEqual(dispatch.currentRecords(f.tree).map(({ dispatchId }) => dispatchId).sort(), ['ab-2', 'c-1']);
  const way = /Run run\.cjs dispatch-log alpha --items a,b /;
  refused(() => dispatch.loadDispatch(f.tree, { intent: 'alpha', item: 'a' }), /dispatch ab-2 covers b and no current file says so/, way);
  refused(() => outsideOf(f, 'c', ['c.ts']), /dispatch ab-2 covers b and no current file says so/, way);
  f.start('ab-3', ['a', 'b'], ['a.ts', 'b.ts']);
  f.accept('ab-3', ['a.ts', 'b.ts']);
  assert.deepEqual(dispatch.lineage(f.tree, dispatch.loadDispatch(f.tree, { intent: 'alpha', item: 'b' })).map(({ dispatchId }) => dispatchId), ['ab-3', 'ab-2', 'ab-1']);
  assert.deepEqual([outsideOf(f, 'a', ['a.ts', 'b.ts']), outsideOf(f, 'c', ['c.ts'])], [[], []]);
});

test('a record of two items stops being current once a newer dispatch answers for one of them, in either form', (t) => {
  const f = chain(t);
  f.start('a-3', ['a'], ['a.ts']);
  const holds = () => {
    assert.deepEqual(dispatch.currentRecords(f.tree).map(({ dispatchId }) => dispatchId).sort(), ['a-3', 'c-1']);
    assert.throws(() => dispatch.loadDispatch(f.tree, { intent: 'alpha', item: 'b' }), /superseded by a newer item attempt/);
  };
  holds();
  turnOld(f.tree);
  holds();
});

test('dispatch-log refuses an item whose current file is gone while its record stands, and starts afresh once the folder is removed as told', (t) => {
  const f = fixture(t, { a: ['a.cjs'] });
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  t.after(() => { if (before === undefined) delete process.env.XDG_CACHE_HOME; else process.env.XDG_CACHE_HOME = before; });
  const from = f.git('rev-parse', 'HEAD');
  const first = f.start('--item', 'a');
  f.write('a.cjs', 'module.exports = 2;\n');
  f.write('other.cjs', 'escaped\n');
  f.accepted(first, ['a.cjs']);
  const folder = dispatch.dispatchDirectory(f.root);
  fs.rmSync(path.join(folder, `current-${dispatch.hash(['alpha', 'a'])}.json`));
  const log = () => f.call('dispatch-log', 'alpha', '--item', 'a', '--tier', 'strong', '--agent', 'builder', '--tree', f.root);
  const refusal = log();
  assert.equal(refusal.code, 2, refusal.out);
  assert.match(refusal.out, new RegExp(`DISPATCH_PROOF.*the current file of a is missing, though its dispatch ${first} is on record`));
  assert.match(refusal.out, WAY_ON);
  assert.deepEqual(printedCalls(refusal.out), []);
  assert.match(f.verify('a').out, /DISPATCH_PROOF/);
  fs.rmSync(folder, { recursive: true });
  const known = f.verify('a', '--since', from);
  assert.deepEqual([known.code, known.data.outside], [2, ['other.cjs']]);
  assert.equal(log().code, 0);
});

test('a run killed at any write leaves a tree the same step finishes on its second try, over old records too', (t) => {
  const f = plain(t, FILES);
  const rename = fs.renameSync;
  /** `act` with the process gone at its `at`-th rename; whether it came that far. */
  const killedAt = (at, act) => {
    let count = 0;
    fs.renameSync = (...args) => { count += 1; if (count >= at) throw new Error('killed'); return rename(...args); };
    try { act(); return false; } catch (error) { assert.equal(error.message, 'killed', error.stack); return true; } finally { fs.renameSync = rename; }
  };
  const rounds = { start: 0, accept: 0 };
  for (const old of [false, true]) {
    for (let at = 1, more = true; more; at += 1) {
      const id = `${old ? 'old' : 'new'}-${at}`;
      const files = ['a.ts', 'b.ts'];
      const cut = killedAt(at, () => f.start(`${id}-cut`, ['a', 'b'], files));
      f.start(id, ['a', 'b'], files);
      for (const file of files) f.write(file, `${id} ${file}`);
      if (old) turnOld(f.tree);
      const stopped = killedAt(at, () => f.accept(id, files));
      f.accept(id, files);
      assert.deepEqual(outsideOf(f, 'a', files), [], id);
      assert.deepEqual(dispatch.currentRecords(f.tree).map(({ dispatchId, phase }) => [dispatchId, phase]), [[id, 'accepted']], id);
      rounds.start += cut ? 1 : 0;
      rounds.accept += stopped ? 1 : 0;
      more = cut || stopped;
    }
  }
  // The counter, the index, the listing, the record and two current files, in both forms.
  assert.deepEqual(rounds, { start: 12, accept: 12 });
});

test('what a process kept of a record it read goes stale with the record, whose listing stands apart from it', (t) => {
  const f = fixture(t, { a: ['a.cjs'] });
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  t.after(() => { if (before === undefined) delete process.env.XDG_CACHE_HOME; else process.env.XDG_CACHE_HOME = before; });
  const id = f.start('--item', 'a');
  f.write('a.cjs', 'module.exports = 2;\n');
  assert.deepEqual(dispatchClaims(f.root, 'alpha', 'a'), []);
  dispatch.acceptDispatch(f.root, { dispatch_id: id, changed_paths: ['a.cjs'] });
  assert.deepEqual(dispatchClaims(f.root, 'alpha', 'a'), ['a.cjs']);
  const record = dispatch.loadDispatch(f.root, { intent: 'alpha', item: 'a' });
  assert.deepEqual(verifyDispatch(f.root, record, ['a.cjs']).outside, []);
  const file = path.join(dispatch.dispatchDirectory(f.root), 'listings/2.json');
  const link = read(file);
  link.files = {};
  writeFile(file, JSON.stringify(link));
  refused(() => verifyDispatch(f.root, record, ['a.cjs']), /listing of dispatch snapshot 2 was changed/);
});

test('the listings of a tree are no records of it', (t) => {
  const f = chain(t);
  const names = fs.readdirSync(f.folder());
  assert.equal(names.filter((name) => RECORD.test(name)).length, 3);
  assert.deepEqual(fs.readdirSync(path.join(f.folder(), 'listings')).filter((name) => RECORD.test(name) || name.startsWith('current-')), []);
});
