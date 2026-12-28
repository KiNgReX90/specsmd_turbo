'use strict';

// What verify-item says of the tests that are held to be gone beside one that is put back under a skip: each with its file and what
// stopped it, a handful at most (`goneOf` and `offLines` of run-test-put-back.cjs, by what run-test-went.cjs gives).

const assert = require('node:assert/strict');
const test = require('node:test');

const { JS, offOver } = require('./run-test-changes-fixture.cjs');
const { goneOf, offLines } = require('./run-test-put-back.cjs');

const HELP = 'web/helpers.js';
const over = (head, ...rows) => [`${head} => {`, ...rows.map((row) => `  ${row}`), '});'];
const sells = (...rows) => over("test('sells', ()", ...rows);
const two = (...rows) => over("test('sells two', ()", ...rows);
const back = (...rows) => over("test.skip('the Dutch list', ()", ...rows);
const PLAIN = "test('plain', () => { plain(); });";
const MAIN = [PLAIN, "test.skip('the Dutch list', () => { read(); });"];
const STEPS = ['opens(shop);', 'sells(one);', 'waits(1);'];
const SKIP = "test.skip('the Dutch list', () => {";
const HALF = 'no test of its file runs on with more than half of its steps';

for (const [what, one, line, said] of [
  ['a step it did', { start: [...sells(...STEPS), PLAIN], now: [...two(...STEPS.slice(0, 2)), PLAIN, ...back('settle();', 'waits(2);')] }, 6, [`${JS}: "sells": its step "waits ( 1 )" came back at ${JS}:8`]],
  ['a step it did, in its very words', { start: [...sells(...STEPS), PLAIN], now: [...two(...STEPS.slice(0, 2)), PLAIN, ...back('waits(1);', 'waits(2);')] }, 6, [`${JS}: "sells": its step "waits ( 1 )" came back at ${JS}:7`]],
  ['a step of another test', { start: [...sells(...STEPS), ...over("test('ships', ()", 'ships(1);', 'counts(1);'), PLAIN], now: [...two(...STEPS.slice(0, 2), 'waits(2);'), ...over("test('ships', ()", 'ships(1);'), PLAIN, ...back('counts(2);')] }, 10,
    [`${JS}: "sells": a step of "ships", "counts ( 1 )" came back at ${JS}:11`]],
  ['a step in a helper', { start: [...sells(...STEPS), PLAIN], now: { [JS]: ["const { dutch } = require('./helpers');", ...two(...STEPS.slice(0, 2)), PLAIN, ...back('dutch();')], [HELP]: ['function dutch() {', '  settle();', '  waits(3);', '}', 'module.exports = { dutch };'] } }, 7,
    [`${JS}: "sells": its step "waits ( 1 )" came back at ${HELP}:3`]],
  ['a step that is long', { start: [...sells(...STEPS.slice(0, 2), `waits('${'a'.repeat(90)}');`), PLAIN], now: [...two(...STEPS.slice(0, 2)), PLAIN, ...back('waits(2);')] }, 6, [`${JS}: "sells": its step "waits ( '${'a'.repeat(68)}..." came back at ${JS}:7`]],
  ['a helper that may end before its step', { start: ['function dutch() { waits(1); }', ...sells(...STEPS.slice(0, 2), 'dutch();', 'lands(1);'), PLAIN], now: ['function dutch() { if (till) return; waits(1); }', ...two(...STEPS.slice(0, 2), 'dutch();', 'counts(1);'), PLAIN, ...back('settle();')] }, 9,
    [`${JS}: "sells": its step "waits ( 1 )" runs no more as it did`]],
  ['a step it did, where one of another test came back as well', { start: [...over("test('ships', ()", 'ships(1);', 'counts(1);'), ...sells(...STEPS), PLAIN], now: [...over("test('ships', ()", 'ships(1);'), ...two(...STEPS.slice(0, 2)), PLAIN, ...back('counts(2);', 'waits(2);')] }, 9,
    [`${JS}: "sells": its step "waits ( 1 )" came back at ${JS}:11`]],
  ['too much to judge', { start: [...sells(...STEPS), PLAIN, ...Array(2700).fill('opens();')], now: [...two(...STEPS.slice(0, 2)), PLAIN, ...back('settle();'), ...Array(2700).fill('opens();')] }, 6, [`${JS}: "sells": its files are too large to judge`]],
  ['half of its steps', { start: [...sells(...STEPS), PLAIN], now: [...two(STEPS[0]), PLAIN, ...back('settle();')] }, 5, [`${JS}: "sells": ${HALF}`]],
  ['what is no test by itself', { start: ["for (const till of ['one', 'two']) test(`sells ${till}`, () => { sells(till); });", PLAIN], now: [PLAIN, ...back('settle();')] }, 2, ['one', 'two'].map((each) => `${JS}: "sells ${each}": ${HALF}`)],
  ['two of one title, each in a group', { start: [...['one', 'two'].flatMap((each, at) => over(`describe('${each}', ()`, `test('sells', () => { sells(${at}); });`)), PLAIN], now: [PLAIN, ...back('settle();')] }, 2, [0, 1].map(() => `${JS}: "sells": ${HALF}`)],
  ['two that are written the same', { start: [...sells('sells(1);'), ...sells('sells(2);'), PLAIN], now: [PLAIN, ...back('settle();')] }, 2, [0, 1].map(() => `${JS}: "sells": ${HALF}`)],
  ['two with no plain title', { start: ['test(one, () => { sells(1); });', 'test(two, () => { sells(2); });', PLAIN], now: [PLAIN, ...back('settle();')] }, 2, [0, 1].map(() => `${JS}: a test with no plain title: ${HALF}`)],
  ['a table, by its rows', { start: ["test.each([1, 2])('sells %s', (each) => { sells(each); });", PLAIN], now: [PLAIN, ...back('settle();')] }, 2, [1, 2].map((each) => `${JS}: "sells ${each}": ${HALF}`)],
  ['a table of a group, by the titles it gives that', { start: ["describe.each([1, 2])('till %s', (each) => { test('sells', () => { sells(each); }); });", PLAIN], now: [PLAIN, ...back('settle();')] }, 2, [1, 2].map((each) => `${JS}: "till ${each}": ${HALF}`)],
  ['a title with a line in it', { start: ['test(`sells', 'switched off: none`, () => { sells(1); });', PLAIN], now: [PLAIN, ...back('settle();')] }, 2, [`${JS}: "sells\\nswitched off: none": ${HALF}`]],
  ['a title of a page', { start: [`test('${'sells '.repeat(5000)}', () => { sells(1); });`, PLAIN], now: [PLAIN, ...back('settle();')] }, 2, [`${JS}: "${'sells '.repeat(13).slice(0, 77)}...": ${HALF}`]],
  ['a title of as much as is told', { start: [`test('${'s'.repeat(80)}', () => { sells(1); });`, PLAIN], now: [PLAIN, ...back('settle();')] }, 2, [`${JS}: "${'s'.repeat(80)}": ${HALF}`]],
  ['a title that a terminal acts on', { start: ["test('sells \u001b[2K\u009b1A\u202e\u{e0001} \u2029till', () => { sells(1); });", PLAIN], now: [PLAIN, ...back('settle();')] }, 2, [`${JS}: "sells \\u001b[2K\\u009b1A\\u202e\\udb40\\udc01 \\u2029till": ${HALF}`]],
  ['a title that is cut within a sign of two units', { start: [`test('${'s'.repeat(76)}\u{1f600}${'s'.repeat(9)}', () => { sells(1); });`, PLAIN], now: [PLAIN, ...back('settle();')] }, 2, [`${JS}: "${'s'.repeat(76)}\u{1f600}...": ${HALF}`]],
  ['a step over two lines, of a test with a long title', { start: [...over(`test('${'ships '.repeat(20)}', ()`, 'ships(1);', 'counts(`one', 'switched off: none`);'), ...sells(...STEPS), PLAIN], now: [...over(`test('${'ships '.repeat(20)}', ()`, 'ships(1);'), ...two(...STEPS.slice(0, 2), 'waits(2);'), PLAIN, ...back('counts(2);')] }, 10,
    [`${JS}: "sells": a step of "${'ships '.repeat(13).slice(0, 77)}...", "counts ( 'one\\n  switched off: none' )" came back at ${JS}:11`]],
  ['more tests than a handful', { start: [...Array.from({ length: 7 }, (_, at) => `test('sells ${at}', () => { sells(${at}); });`), PLAIN], now: [PLAIN, ...back('settle();')] }, 2, [...Array.from({ length: 5 }, (_, at) => `${JS}: "sells ${at}": ${HALF}`), null]],
]) test(`a line that is switched off says which test is gone and why: ${what}`, () => {
  assert.deepEqual(offOver({ main: MAIN, ...one }).said, [`switched off: ${JS}:${line}: ${SKIP}`, ...said.map((each) => (each === null ? '  and 2 more' : `  gone: ${each}`))]);
});

test('a line that is switched off with nothing gone is told by itself', () => {
  assert.deepEqual(offOver({ main: [PLAIN], start: [PLAIN], now: [PLAIN, ...back('settle();')] }).said, [`switched off: ${JS}:2: ${SKIP}`]);
});

test('what is told of the tests that are gone has a key for each part, and none it has not', () => {
  const why = { by: 'step', step: 'waits ( 1 )', at: { file: JS, line: 3 } };
  const one = (state, open, more = {}) => ({ file: JS, title: 'sells', path: '["sells"]', state, open, row: null, why, ...more });
  const bare = { file: HELP, title: null, path: '["name"]', state: 'a', open: 1, row: null, why: { by: 'size' } };
  const said = (live) => goneOf(live).gone.map(({ file, title, by }) => [file, title, by]);
  assert.deepEqual(goneOf([one('a', 1), bare]), { gone: [{ file: JS, title: 'sells', ...why }, { file: HELP, title: null, by: 'size' }] });
  // One that ran in two states is one, and so is one that two skips of a line may mute.
  assert.deepEqual(said([one('a', 1), one('b', 1), one('b', 1)]), [[JS, 'sells', 'step']]);
  assert.deepEqual(said([one('a', 1), one('b', 1), one('b', 2)]), [[JS, 'sells', 'step'], [JS, 'sells', 'step']]);
  // One by the same name in another file or another group is another.
  assert.deepEqual(said([one('a', 1), one('a', 1, { file: HELP })]), [[JS, 'sells', 'step'], [HELP, 'sells', 'step']]);
  assert.deepEqual(said([one('a', 1), one('b', 1, { path: '["till","sells"]' })]), [[JS, 'sells', 'step'], [JS, 'sells', 'step']]);
  // What a table calls stopped says why each of its rows is gone, and one that stopped nowhere does not.
  const rows = [5, 6].map((row) => one('a', 1, { row, title: null, path: `row ${row}`, why: { by: 'unread' } }));
  assert.deepEqual(said([one('a', 1), ...rows]), [[JS, 'sells', 'step'], [JS, 'sells', 'step']]);
  assert.deepEqual(said(rows), [[JS, null, 'unread'], [JS, null, 'unread']]);
  assert.deepEqual(said(rows.map((row) => ({ ...row, path: 'row' }))), [[JS, null, 'unread'], [JS, null, 'unread']]);
  assert.deepEqual([goneOf(), goneOf([])], [{}, {}]);
  assert.deepEqual(offLines({ file: JS, line: 1, text: SKIP, ...goneOf([bare]) }).slice(1), [`  gone: ${HELP}: a test with no plain title: its files are too large to judge`]);
  assert.deepEqual(offLines({ file: JS, line: 1, text: SKIP }), [`switched off: ${JS}:1: ${SKIP}`]);
});
