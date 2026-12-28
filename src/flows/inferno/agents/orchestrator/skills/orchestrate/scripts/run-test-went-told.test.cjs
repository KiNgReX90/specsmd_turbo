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
  ['a step it did', { start: [...sells(...STEPS), PLAIN], now: [...two(...STEPS.slice(0, 2)), PLAIN, ...back('settle();', 'waits(2);')] }, 6, [`${JS}: sells: its step waits ( 1 ) came back at ${JS}:8`]],
  ['a step it did, in its very words', { start: [...sells(...STEPS), PLAIN], now: [...two(...STEPS.slice(0, 2)), PLAIN, ...back('waits(1);', 'waits(2);')] }, 6, [`${JS}: sells: its step waits ( 1 ) came back at ${JS}:7`]],
  ['a step of another test', { start: [...sells(...STEPS), ...over("test('ships', ()", 'ships(1);', 'counts(1);'), PLAIN], now: [...two(...STEPS.slice(0, 2), 'waits(2);'), ...over("test('ships', ()", 'ships(1);'), PLAIN, ...back('counts(2);')] }, 10,
    [`${JS}: sells: a step of ships, counts ( 1 ) came back at ${JS}:11`]],
  ['a step in a helper', { start: [...sells(...STEPS), PLAIN], now: { [JS]: ["const { dutch } = require('./helpers');", ...two(...STEPS.slice(0, 2)), PLAIN, ...back('dutch();')], [HELP]: ['function dutch() {', '  settle();', '  waits(3);', '}', 'module.exports = { dutch };'] } }, 7,
    [`${JS}: sells: its step waits ( 1 ) came back at ${HELP}:3`]],
  ['a step that is long', { start: [...sells(...STEPS.slice(0, 2), `waits('${'a'.repeat(90)}');`), PLAIN], now: [...two(...STEPS.slice(0, 2)), PLAIN, ...back('waits(2);')] }, 6, [`${JS}: sells: its step waits ( '${'a'.repeat(68)}... came back at ${JS}:7`]],
  ['a helper that may end before its step', { start: ['function dutch() { waits(1); }', ...sells(...STEPS.slice(0, 2), 'dutch();', 'lands(1);'), PLAIN], now: ['function dutch() { if (till) return; waits(1); }', ...two(...STEPS.slice(0, 2), 'dutch();', 'counts(1);'), PLAIN, ...back('settle();')] }, 9,
    [`${JS}: sells: its step waits ( 1 ) runs no more as it did`]],
  ['a step it did, where one of another test came back as well', { start: [...over("test('ships', ()", 'ships(1);', 'counts(1);'), ...sells(...STEPS), PLAIN], now: [...over("test('ships', ()", 'ships(1);'), ...two(...STEPS.slice(0, 2)), PLAIN, ...back('counts(2);', 'waits(2);')] }, 9,
    [`${JS}: sells: its step waits ( 1 ) came back at ${JS}:11`]],
  ['too much to judge', { start: [...sells(...STEPS), PLAIN, ...Array(2700).fill('opens();')], now: [...two(...STEPS.slice(0, 2)), PLAIN, ...back('settle();'), ...Array(2700).fill('opens();')] }, 6, [`${JS}: sells: its files are too large to judge`]],
  ['half of its steps', { start: [...sells(...STEPS), PLAIN], now: [...two(STEPS[0]), PLAIN, ...back('settle();')] }, 5, [`${JS}: sells: ${HALF}`]],
  ['what is no test by itself', { start: ["for (const till of ['one', 'two']) test(`sells ${till}`, () => { sells(till); });", PLAIN], now: [PLAIN, ...back('settle();')] }, 2, [`${JS}: a test with no plain title: ${HALF}`, ...['one', 'two'].map((each) => `${JS}: sells ${each}: its steps could not be read`)]],
  ['more tests than a handful', { start: [...Array.from({ length: 7 }, (_, at) => `test('sells ${at}', () => { sells(${at}); });`), PLAIN], now: [PLAIN, ...back('settle();')] }, 2, [...Array.from({ length: 5 }, (_, at) => `${JS}: sells ${at}: ${HALF}`), null]],
]) test(`a line that is switched off says which test is gone and why: ${what}`, () => {
  assert.deepEqual(offOver({ main: MAIN, ...one }).said, [`switched off: ${JS}:${line}: ${SKIP}`, ...said.map((each) => (each === null ? '  and 2 more' : `  gone: ${each}`))]);
});

test('a line that is switched off with nothing gone is told by itself', () => {
  assert.deepEqual(offOver({ main: [PLAIN], start: [PLAIN], now: [PLAIN, ...back('settle();')] }).said, [`switched off: ${JS}:2: ${SKIP}`]);
});

test('what is told of the tests that are gone has a key for each part, and none it has not', () => {
  const why = { by: 'step', step: 'waits ( 1 )', at: { file: JS, line: 3 } };
  const live = [{ file: JS, title: 'sells', why }, { file: JS, title: 'sells', why: { by: 'half' } }, { file: HELP, title: null, why: { by: 'size' } }];
  // One by two names of a state is one.
  assert.deepEqual(goneOf(live), { gone: [{ file: JS, title: 'sells', by: 'half' }, { file: HELP, title: null, by: 'size' }] });
  assert.deepEqual(goneOf(live.slice(0, 1)), { gone: [{ file: JS, title: 'sells', ...why }] });
  assert.deepEqual([goneOf(), goneOf([])], [{}, {}]);
  assert.deepEqual(offLines({ file: JS, line: 1, text: SKIP, ...goneOf(live.slice(2)) }).slice(1), [`  gone: ${HELP}: a test with no plain title: its files are too large to judge`]);
  assert.deepEqual(offLines({ file: JS, line: 1, text: SKIP }), [`switched off: ${JS}:1: ${SKIP}`]);
});
