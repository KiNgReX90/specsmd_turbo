'use strict';

/**
 * The list of the lines that wait on a run (run-owed-list.cjs): what `accept-dispatch --owed-runs` takes and refuses, what the
 * signed record keeps, and how it goes along to the next dispatch and to another machine.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { BUILT, CUT, UPPER, expects, handedBack, lastOf, lines, owing, passed, recordOf, shop, within } = require('./run-owed-runs-fixture.cjs');
const { OLD } = require('./run-correction-fixture.cjs');
const { git, write } = require('./review-fixture.cjs');
const dispatch = require('./run-dispatch.cjs');
const { beyondList, keyOf, linesOf, withMore, withRuns } = require('./run-owed-list.cjs');
const { carriedOut, first, on, second } = require('./run-carry-fixture.cjs');
const { writeFile } = require('./test-write.cjs');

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
  within(h, (tree) => dispatch.saveDispatch(tree, withMore(dispatch.readRecord(tree, h.first.id), [run])));
  passed(h.send());
  assert.notEqual(lastOf(h).dispatchId, h.first.id);
  assert.deepEqual(lastOf(h).owedRuns, [CUT, UPPER, run]);
});

test('an old intent refuses the flag, and --stays too, before anything is written, and its plain accept goes on', () => {
  const h = handedBack({ state: OLD, owes: null });
  const accepted = recordOf(h);
  const [, id] = /^dispatch (\S+)$/m.exec(passed(h.send()).out);
  write(h.tree, 'src/a.ts', 'export const a = 2;\n');
  const open = recordOf(h, id);
  const refused = (flags, named, belong, of = id) => {
    const said = h.accept(of, ['src/a.ts'], ...flags);
    assert.equal(said.code, 2, said.all);
    assert.ok(said.all.includes(`[OLD_RULES] accept-dispatch ${of} takes no ${named}: alpha runs rules: old, those from before 0.1.86, and ${belong} to intents planned after the install that brought them. ` +
      'Nothing is recorded: run the call again without\n'), said.all);
  };
  const stays = ['--stays', JSON.stringify({ 'docs/b.md': { lines: 1, why: 'it names them' } })];
  for (const text of ['{', '[]', JSON.stringify([CUT])]) refused(['--owed-runs', text], '--owed-runs', 'that flag belongs');
  refused(stays, '--stays', 'that flag belongs');
  refused([...stays, '--owed-runs', '[]'], '--stays and no --owed-runs', 'those flags belong');
  refused(['--owed-runs', '[]'], '--owed-runs', 'that flag belongs', h.first.id);
  assert.deepEqual([recordOf(h, id), recordOf(h)], [open, accepted], 'neither the open one nor the one accepted before');
  passed(h.accept(id, ['src/a.ts']));
  assert.equal(recordOf(h, id).phase, 'accepted');
});

/** A machine of a new intent that sent its item a out, which then wrote its file. */
function sentOut(t) {
  const f = first(t, { a: ['a.cjs'] });
  const state = path.join(f.root, '.specs-inferno/state.yaml');
  f.write('.specs-inferno/state.yaml', fs.readFileSync(state, 'utf8').replace('  - id: alpha\n', '  - id: alpha\n    flow: 0.1.86\n'));
  f.git('commit', '-qam', 'planned under the new rules');
  const id = f.start('--item', 'a');
  f.write('a.cjs', 'module.exports = 2;\n');
  return { f, id };
}

test('a carry brings the list, goes on over one that began here, and refuses by name a file that lacks a line of it', (t) => {
  const { f, id } = sentOut(t);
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
  assert.match(lacking.out, /holds an owed run here that the file does not: the value is two, so taking the file in would lose/);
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
  assert.equal(beyondList(list(one, { item: 'a', run: keyOf(one), holds: 'no' }, two), list(one, two)), null, 'what a run said is no entry');
  assert.equal(beyondList(list(one, three), list(one, two, three)), null, 'whatever stands between them there');
  assert.equal(beyondList(list(one, two, one), list(one, two)), 'one', 'one that was given again counts again');
});

test('a list that comes in takes the verdicts of the one here along, by their time, and any verdict stands over a run that read none', () => {
  const [one, two] = ['one', 'two'].map((says) => ({ item: 'a', says }));
  const ran = (of, holds, hour) => ({ item: 'a', run: keyOf(of), holds, ...(hour ? { time: `2027-01-02T0${hour}:00:00.000Z` } : {}) });
  const joined = (theirs, mine) => withRuns({ owedRuns: theirs }, mine).owedRuns;
  const last = (theirs, mine) => linesOf({ owedRuns: joined(theirs, mine) }, 'a').map(({ run }) => run && [run.holds, run.time.slice(11, 13)]);
  assert.deepEqual(last([one, two, ran(one, 'yes', 3)], [ran(one, 'no', 2), ran(two, 'yes', 1)]), [['yes', '03'], ['yes', '01']]);
  assert.deepEqual(last([one, ran(one, 'yes', 3)], [ran(one, 'no', 4)]), [['no', '04']], 'the newest of two holds');
  assert.deepEqual(last([one, ran(one, null, 5)], [ran(one, 'yes', 4)]), [['yes', '04']]);
  assert.equal(joined([one], [ran(one, 'yes', 3), ran(one, 'yes', 3)]).length, 2, 'a run that two dispatches here hold goes along once');
  const theirs = [one, ran(one, 'yes', 3)];
  assert.equal(joined(theirs, [ran(one, null, 4), ran(two, 'yes', 4), theirs[1]]), theirs, 'nothing of a run without a verdict, of an entry it lacks, and of one it holds');
});

test('the list that comes in keeps its own order whatever a clock says, and a verdict of this machine goes by its time only against one it never met', () => {
  const [one, two] = ['one', 'two'].map((says) => ({ item: 'a', says }));
  const ran = (of, holds, hour) => ({ item: 'a', run: keyOf(of), holds, time: `2027-01-02T0${hour}:00:00.000Z` });
  const joined = (theirs, mine) => withRuns({ owedRuns: theirs }, mine);
  const last = (...lists) => linesOf(joined(...lists), 'a').map(({ run }) => run && run.holds);
  // The no was read here, where the clock runs ahead; its correction went to the other machine, which read the yes behind it.
  const theirs = [one, two, ran(one, 'no', 6), ran(one, 'yes', 5)];
  assert.deepEqual(last(theirs, [ran(one, 'no', 6), ran(two, 'yes', 7)]), ['yes', 'yes']);
  assert.deepEqual(joined(theirs, [ran(two, 'yes', 7)]).owedRuns, [...theirs, ran(two, 'yes', 7)]);
  assert.deepEqual(last(theirs, [ran(one, 'no', 3), ran(one, 'no', 6)]), ['yes', null], 'nor does an older one from before it');
  assert.deepEqual(last([one, ran(one, 'no', 6)], [ran(one, 'no', 6), ran(one, 'yes', 5)]), ['yes'], 'read here behind the one that comes in');
});

/** Two machines of one intent whose item a owes `entry`, the second with the records of the first: `carried(from, to)` takes what one holds to the other. */
function twoMachines(t, entry) {
  const { f, id } = sentOut(t);
  assert.equal(f.call('accept-dispatch', id, '--changed-paths', '["a.cjs"]', ...owing(entry), '--tree', f.root).code, 0);
  f.land('a.cjs');
  const there = second(t, f);
  let count = 0;
  const carried = (from, to) => {
    count += 1;
    const out = carriedOut(from, `carry-${count}.json`);
    const took = to.take(out.file, out.digest);
    assert.equal(took.code, 0, took.out);
    return took.data.dispatches.length;
  };
  carried(f, there);
  return { f, there, id, carried, runs: (m) => m.call('review', '--item', 'a', '--run-owed', '--tree', m.root), listOf: (m) => on(m, () => dispatch.readRecord(m.root, id)).owedRuns };
}
const TWO = { item: 'a', says: 'the value is two', file: 'a.cjs', line: 1, find: '= 2', replace: '= 3', check: true };

test('a run that read nothing here keeps no verdict of the other machine out', (t) => {
  const { f, there, runs, carried, listOf } = twoMachines(t, { ...TWO, test: 'test -f "$XDG_CACHE_HOME/browser" || exit 127; grep -q "= 2" a.cjs' });
  writeFile(path.join(there.cache, 'browser'), '');
  assert.equal(runs(f).code, 3);
  assert.equal(runs(there).code, 0);
  assert.equal(carried(there, f), 1);
  assert.deepEqual(runs(f).data, { ok: true, item: 'a', runs: [] }, 'the line is closed here too');
  assert.equal(carried(there, f), 0, 'the same file once more writes nothing');
  assert.deepEqual(listOf(f), listOf(there));
});

test('two verdicts on one line, one on each machine, both go along, and the newest holds on either', (t) => {
  const { f, there, runs, carried, listOf } = twoMachines(t, { ...TWO, test: 'test -f "$XDG_CACHE_HOME/blind" || grep -q "= 2" a.cjs' });
  writeFile(path.join(f.cache, 'blind'), '');
  assert.equal(runs(f).code, 2, 'its check sees no break here');
  assert.equal(runs(there).code, 0);
  assert.equal(carried(there, f), 1);
  assert.deepEqual(listOf(f).filter(({ run }) => run).map(({ holds }) => holds), ['no', 'yes']);
  assert.equal(carried(f, there), 1);
  assert.deepEqual(listOf(there), listOf(f));
  assert.deepEqual([runs(f).data.runs, runs(there).data.runs], [[], []]);
});

test('a line given anew on both machines refuses either file, until one of them was given both', (t) => {
  const { f, there, id, runs, carried, listOf } = twoMachines(t, { ...TWO, test: 'no-such-command' });
  const give = (m, command) => assert.equal(m.call('accept-dispatch', id, '--changed-paths', '["a.cjs"]', ...owing({ ...TWO, test: command }), '--tree', m.root).code, 0);
  const [HERE, THERE] = ['grep -q "= 2" a.cjs', 'grep -qF "= 2" a.cjs'];
  give(f, HERE);
  give(there, THERE);
  for (const [from, to] of [[f, there], [there, f]]) {
    const out = carriedOut(from, `one-${from === f}.json`);
    assert.match(to.take(out.file, out.digest).out, /holds an owed run here that the file does not: the value is two/);
  }
  give(f, THERE);
  assert.equal(carried(f, there), 1);
  assert.deepEqual(listOf(there), listOf(f));
  assert.equal(runs(there).code, 0);
  assert.equal(carried(there, f), 1);
  assert.deepEqual(runs(f).data.runs, []);
});

test('a dispatch that came after the carry holds what ran here on the one before it', (t) => {
  const { f, there, runs, carried, id } = twoMachines(t, { ...TWO, test: 'grep -q "= 2" a.cjs' });
  const next = there.start('--item', 'a', '--why', 'one more');
  assert.notEqual(next, id);
  there.accepted(next, []);
  assert.equal(runs(f).code, 0);
  carried(there, f);
  assert.deepEqual(on(f, () => dispatch.lastRecord(f.root, 'alpha', 'a')).owedRuns.slice(1).map(({ holds }) => holds), ['yes']);
});
