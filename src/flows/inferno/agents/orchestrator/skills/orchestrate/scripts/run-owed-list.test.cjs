'use strict';

/**
 * The list of the lines that wait on a run (run-owed-list.cjs): what `accept-dispatch --owed-runs` takes and refuses, what the
 * signed record keeps, and how it goes along to the next dispatch and to another machine.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { BUILT, CUT, UPPER, expects, handedBack, lines, owing, passed, shop } = require('./run-owed-runs-fixture.cjs');
const { OLD } = require('./run-correction-fixture.cjs');
const { git, write } = require('./review-fixture.cjs');
const dispatch = require('./run-dispatch.cjs');
const { beyondList, keyOf, linesOf, withMore } = require('./run-owed-list.cjs');
const { carriedOut, first, on, second } = require('./run-carry-fixture.cjs');

/** `act` on the dispatch records of the host `h`. */
function records(h, act) {
  const kept = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = h.fixture.cache;
  try {
    return act(h.tree);
  } finally {
    if (kept === undefined) delete process.env.XDG_CACHE_HOME; else process.env.XDG_CACHE_HOME = kept;
  }
}
const recordOf = (h, id = h.first.id) => records(h, (tree) => dispatch.readRecord(tree, id));
const lastOf = (h, item = 'a-one') => records(h, (tree) => dispatch.lastRecord(tree, 'alpha', item));
const numbered = (record, item = 'a-one') => linesOf(record, item).map(({ n, entry }) => [n, entry.says, entry.test]);
const again = (h, ...entries) => h.accept(h.first.id, Object.keys(BUILT), ...owing(...entries));

test('the accept puts each entry on the list under a number, says so, and none is no list', () => {
  const h = handedBack({ owes: null });
  assert.equal(Object.hasOwn(recordOf(h), 'owedRuns'), false, 'without the flag');
  const none = passed(again(h));
  assert.deepEqual([none.out.trim().split('\n').length, Object.hasOwn(recordOf(h), 'owedRuns')], [1, false], 'with no line in it');
  const before = recordOf(h).completion;
  const said = passed(again(h, { ...CUT, says: ' a name of more  than 30 letters is cut ' }, { ...UPPER, item: undefined, check: true }));
  assert.deepEqual(lines(said, 'owed run'), ['owed run 1 of a-one: a name of more than 30 letters is cut', 'owed run 2 of a-one: a name keeps its capitals']);
  assert.deepEqual(recordOf(h).owedRuns, [CUT, { ...UPPER, check: true }], 'the item is the one of the dispatch where the entry leaves it out');
  assert.deepEqual(recordOf(h).completion, before, 'and what was accepted is not touched');
});

test('an entry given again holds under its number, and the same one once more adds nothing', () => {
  const h = handedBack();
  passed(again(h, UPPER, CUT));
  assert.equal(recordOf(h).owedRuns.length, 2);
  const mended = { ...CUT, test: expects('shown') };
  assert.deepEqual(lines(passed(again(h, mended)), 'owed run'), ['owed run 1 of a-one: a name of more than 30 letters is cut']);
  assert.deepEqual(numbered(recordOf(h)), [[1, CUT.says, mended.test], [2, UPPER.says, UPPER.test]]);
  assert.equal(recordOf(h).owedRuns.length, 3, 'and the one before it stays readable');
});

test('a run counts for the entry it ran alone', () => {
  const run = { run: keyOf(CUT), item: 'a-one', holds: 'yes' };
  const held = withMore({ owedRuns: [CUT, UPPER] }, [run]);
  assert.deepEqual(linesOf(held, 'a-one').map((line) => line.run), [run, null]);
  const mended = { ...CUT, test: expects('shown') };
  assert.deepEqual(linesOf(withMore(held, [mended]), 'a-one').map((line) => line.run), [null, null], 'a run of an entry that was replaced closes nothing');
  assert.deepEqual(linesOf(held, 'a-two'), []);
});

test('the accept refuses an entry that could not run, by its number, and keeps nothing of that call', () => {
  const h = handedBack({ owes: null, built: { 'src/twice.ts': 'twice twice\n' }, editable: ['src/**', 'checks/**'] });
  const say = (...entries) => h.accept(h.first.id, [...Object.keys(BUILT), 'src/twice.ts'], '--owed-runs', typeof entries[0] === 'string' ? entries[0] : JSON.stringify(entries));
  const usage = /--owed-runs is a JSON array with one entry for each line that cannot run now/;
  for (const text of ['{', '{}', 'null', '"a"']) assert.match(passed(say(text), 1).all, new RegExp(`\\[BAD_ARGS\\] ${usage.source}`), text);
  for (const [entry, text] of [
    [null, 'entry 2 is no object'], [[CUT], 'entry 2 is no object'],
    [{ ...CUT, why: 'later' }, 'entry 2 holds why, and an entry holds item, says, file, line, find, replace, test, check alone'],
    [{ ...CUT, says: ' ' }, 'entry 2 has no says'], [{ ...CUT, says: undefined }, 'entry 2 has no says'], [{ ...CUT, says: 'one\ntwo' }, 'entry 2 has more than one line in its says'],
    [{ ...CUT, test: '<command>' }, 'entry 2 has no test'], [{ ...CUT, replace: 300 }, 'entry 2 has no replace'], [{ ...CUT, replace: 'a\nb' }, 'entry 2 has more than one line in its replace'],
    [{ ...CUT, check: 'yes' }, 'entry 2 has a check that is not true'],
    [{ ...CUT, item: 'a-two' }, 'entry 2 names the item a-two, and the dispatch covers a-one'],
    [{ ...CUT, file: '.specs-inferno/state.yaml' }, 'entry 2 breaks .specs-inferno/state.yaml, a file of the plan'],
    [{ ...CUT, file: 'checks/has.test.cjs' }, 'entry 2 breaks checks/has.test.cjs, a test file'],
    [{ ...CUT, file: 'src/none.ts' }, 'entry 2 breaks src/none.ts, which is no file of this tree'], [{ ...CUT, file: '../cache' }, 'which is no file of this tree'], [{ ...CUT, file: 'src' }, 'which is no file of this tree'],
    [{ ...CUT, line: 5 }, 'entry 2 breaks line 5 of src/a.ts, which has 4 lines'], [{ ...CUT, line: 0 }, 'entry 2 breaks line 0 of'], [{ ...CUT, line: '3' }, 'entry 2 breaks line 3 of'],
    [{ ...CUT, line: 2 }, 'entry 2 has a find that stands nowhere on src/a.ts:2'],
    [{ ...CUT, file: 'src/twice.ts', line: 1, find: 'twice', replace: 'once' }, 'entry 2 has a find that stands 2 times on src/twice.ts:1'],
    [{ ...CUT, replace: CUT.find }, 'entry 2 has a replace that changes nothing'],
    [{ ...CUT, test: `cd ${h.tree} && ${CUT.test}` }, 'entry 2 has a test that names the tree by its path: write . in its place'],
    [{ ...CUT, test: `cd ${h.tree}-review-a-one-contract && ${CUT.test}` }, 'entry 2 has a test that names the tree by its path'],
    [{ ...UPPER, test: 'true' }, 'entry 2 says the same line of a-one again: a name keeps its capitals'],
  ]) {
    const refused = passed(say(UPPER, entry), 1);
    assert.match(refused.all, /\[BAD_ARGS\] --owed-runs: entry 2 /);
    assert.ok(refused.all.includes(text), `${text} in ${refused.all}`);
  }
  assert.equal(Object.hasOwn(recordOf(h), 'owedRuns'), false);
  passed(say({ ...CUT, replace: '' }), 0);
});

test('a dispatch of two items needs the item of each entry, and each takes its own along when they go apart', () => {
  const h = shop({ editable: ['src/a.ts'] });
  const sent = passed(h.at(['dispatch-log', 'alpha', '--items', 'a-one,a-two', '--tier', 'strong', '--agent', 'specsmd-inferno-builder']));
  const [, id] = /^dispatch (\S+)$/m.exec(sent.out);
  write(h.tree, 'src/a.ts', BUILT['src/a.ts']);
  const theirs = { ...UPPER, item: 'a-two' };
  assert.match(passed(h.accept(id, ['src/a.ts'], ...owing({ ...CUT, item: undefined })), 1).all, /entry 1 names no item, and the dispatch covers a-one, a-two/);
  const said = passed(h.accept(id, ['src/a.ts'], ...owing(theirs, CUT)));
  assert.deepEqual(lines(said, 'owed run'), ['owed run 1 of a-two: a name keeps its capitals', 'owed run 1 of a-one: a name of more than 30 letters is cut'], 'each counts from one');
  git(h.tree, ['add', '-A']);
  git(h.tree, ['commit', '-qm', 'the chain\n\nItem: a-one\nItem: a-two']);
  const next = passed(h.at(['dispatch-log', 'alpha', '--items', 'a-two,a-one', '--tier', 'strong', '--agent', 'specsmd-inferno-builder']));
  const [, later] = /^dispatch (\S+)$/m.exec(next.out);
  assert.notEqual(later, id);
  assert.deepEqual([numbered(recordOf(h, later)), numbered(recordOf(h, later), 'a-two')], [[[1, CUT.says, CUT.test]], [[1, theirs.says, theirs.test]]]);
});

test('a new dispatch of the item takes the whole list along, with what its runs said', () => {
  const h = handedBack();
  const run = { run: keyOf(CUT), item: 'a-one', holds: 'yes', files: {} };
  records(h, (tree) => dispatch.saveDispatch(tree, withMore(dispatch.readRecord(tree, h.first.id), [run])));
  passed(h.send());
  assert.notEqual(lastOf(h).dispatchId, h.first.id);
  assert.deepEqual(lastOf(h).owedRuns, [CUT, UPPER, run]);
});

test('an old intent reads the flag past, as it does --stays', () => {
  const h = handedBack({ state: OLD, owes: null });
  const plain = passed(h.accept(h.first.id, Object.keys(BUILT)));
  const record = recordOf(h);
  for (const text of ['{', JSON.stringify([CUT])]) {
    const said = passed(h.accept(h.first.id, Object.keys(BUILT), '--owed-runs', text));
    assert.equal(said.all, plain.all);
    assert.deepEqual(recordOf(h), record);
  }
});

test('a carry brings the list, goes on over one that began here, and refuses by name a file that lacks a line of it', (t) => {
  const f = first(t, { a: ['a.cjs'] });
  const state = path.join(f.root, '.specs-inferno/state.yaml');
  f.write('.specs-inferno/state.yaml', fs.readFileSync(state, 'utf8').replace('  - id: alpha\n', '  - id: alpha\n    flow: 0.1.86\n'));
  f.git('commit', '-qam', 'planned under the new rules');
  const id = f.start('--item', 'a');
  f.write('a.cjs', 'module.exports = 2;\n');
  const entry = { item: 'a', says: 'the value is two', file: 'a.cjs', line: 1, find: '= 2', replace: '= 3', test: 'node -e 0' };
  const accepting = (...owes) => assert.equal(f.call('accept-dispatch', id, '--changed-paths', '["a.cjs"]', ...(owes.length > 0 ? owing(...owes) : []), '--tree', f.root).code, 0);
  const listOf = (m) => on(m, () => dispatch.readRecord(m.root, id)).owedRuns;
  accepting();
  f.land('a.cjs');
  const bare = carriedOut(f, 'bare.json');
  accepting(entry);
  const more = carriedOut(f);
  const there = second(t, f);
  assert.equal(there.take(more.file, more.digest).code, 0);
  assert.deepEqual(listOf(there), [entry]);
  const lacking = there.take(bare.file, bare.digest);
  assert.equal(lacking.code, 2, lacking.out);
  assert.match(lacking.out, /holds an owed run here that the file does not, or what its run said: the value is two, so taking the file in would lose/);
  assert.deepEqual(listOf(there), [entry], 'and it stays');
  const fresh = second(t, f);
  assert.equal(fresh.take(bare.file, bare.digest).code, 0);
  assert.equal(listOf(fresh), undefined);
  const went = fresh.take(more.file, more.digest);
  assert.equal(went.code, 0, went.out);
  assert.deepEqual(listOf(fresh), [entry]);
  assert.deepEqual(fresh.take(more.file, more.digest).data.dispatches, [], 'the same file once more writes nothing');
});

test('what one list holds beyond another is its first line the other does not go on from', () => {
  const [one, two, three] = ['one', 'two', 'three'].map((says) => ({ item: 'a', says }));
  const list = (...owedRuns) => ({ owedRuns });
  assert.equal(beyondList({}, {}), null);
  assert.equal(beyondList(list(one), list(one, two)), null);
  assert.equal(beyondList(list(one, two), list(one)), 'two');
  assert.equal(beyondList(list(one, two), list(one, three)), 'two');
  assert.equal(beyondList(list(one, { item: 'a', run: keyOf(one), holds: 'no' }), list(one)), 'one', 'a run by the words of its line');
});
