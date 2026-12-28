'use strict';

// How much is asked of a long test and of a file with many tests where one is put back under a skip (run-test-went.cjs), told by the
// number of questions and by no clock.

const assert = require('node:assert/strict');
const test = require('node:test');

const often = require('./run-test-often.cjs');
const states = require('./run-test-states.cjs');

let asked = 0;
/** How often each of these was called: a step of a function is held against those it has now, and its names are read. */
const called = { opens: 0, wordsOf: 0 };
const { asOften } = often;
// Before run-test-went.cjs takes them.
often.asOften = (...given) => { asked += 1; return asOften(...given); };
for (const name of Object.keys(called)) {
  const own = states[name];
  states[name] = (...given) => { called[name] += 1; return own(...given); };
}
const { readTests } = require('./run-test-calls.cjs');
const { JS, offOver } = require('./run-test-changes-fixture.cjs');
const { wentOf } = require('./run-test-signs.cjs');
const { stepsOfFile } = require('./run-test-steps.cjs');

const PLAIN = "test('plain', () => { plain(); });";
const MAIN = [PLAIN, "test.skip('the Dutch list', () => { read(); });"];
const back = (step) => `test.skip('the Dutch list', () => { ${step} });`;
/** A test of so many steps by one name, each behind a way out of its own. */
const long = (title, many, more = '') => [`test('${title}', async () => {`, ...Array.from({ length: many }, (_, at) => `  await clicks(${at}${more}); if (tills.at(${at})) throw later;`), '  counts(1);', '});'];
/** So many tests of a few steps, a value that a call gives before each. */
const beside = (many, title, more = '') => Array.from({ length: many }, (_, at) => [`const card${at} = lists(${at});`, `test('${title} ${at}', () => { opens(card${at}); clicks(${at}${more}); counts(${at}); });`]).flat();
/** How often it is asked whether a name is said as often, where the item leaves `now` of `start`, and how many lines that switches off. */
const askedOf = (start, now, step) => {
  asked = 0;
  const { off } = offOver({ main: MAIN, start: { [JS]: [...start, PLAIN] }, now: { [JS]: [...now, PLAIN, back(step)] } });
  return [asked, off.length];
};

for (const [what, step, off] of [['that stays as sure', 'waits(1);', 0], ['of which one comes back', 'clicks(3);', 1]]) {
  test(`a long test ${what} is asked no more than a short one`, () => {
    const [few, many] = [10, 40].map((count) => askedOf(long('sells', count), long('sells two', count, ', 1'), step));
    assert.ok(few[0] > 0);
    assert.deepEqual(many, few);
    assert.equal(few[1], off);
  });
}

test('a function that calls one name in many steps is asked once whether it does so as often', () => {
  /** A line that nobody wrote by hand, which the test names. */
  const packed = (many, more = '') => `const lib = function () { ${Array.from({ length: many }, (_, at) => `a${at}.forEach((one) => { calls(one, ${at}${more}); });`).join(' ')} return a0; }();`;
  const sells = (title, look) => [`test('${title}', () => {`, '  opens(shop);', '  if (lib.on) sells(lib);', `  waits(${look});`, '  ends(1);', '});'];
  const [few, many] = [10, 40].map((count) => askedOf([packed(count), ...sells('sells', 1)], [packed(count, ', 1'), ...sells('sells two', 2)], 'settles(9);'));
  assert.ok(few[0] > 0);
  assert.deepEqual(many, few);
});

test('four times the tests of a file are asked four times as much', () => {
  const [few, many] = [10, 40].map((count) => askedOf(beside(count, 'sells'), beside(count, 'sells two', ', 1'), 'waits(1);'));
  assert.ok(few[0] > 0);
  assert.deepEqual(many, [few[0] * 4, 0]);
});

/** So many tests that drive a harness which calls what a file of the product does, and each looks at another value now. */
const driven = (many, title, more = '') => ["const { pays } = require('../src/desk');", 'function openDesk(name) {', '  const log = [];', '  pays(log, name);', '  return { log };', '}', ...Array.from({ length: many }, (_, at) => [
  `const card${at} = lists(${at});`, `test('${title}${at}', () => {`, '  const { log } = openDesk();', `  pays(log, '${at}${more}');`, `  counts(card${at}, ${at}${more});`, '});']).flat()];
/** A file of the product with so many functions, each of which calls the one before it. */
const product = (long, more) => [...Array.from({ length: long }, (_, at) => [`function pays${at}(log, name) {`, `  if (name) log.push('${at}${more}');`, at > 0 ? `  pays${at - 1}(log, name);` : '  settles(log);', '}']).flat(), `const pays = pays${long - 1};`, 'module.exports = { pays };'];
const SRC = 'src/desk.js';
const ships = (title, last) => [`test('${title}', () => {`, '  ships(1);', '  ships(2);', `  ships(${last});`, '});'];
/** How often each was called where the item leaves 20 tests that look at another value, over a file of the product with so many functions. */
const calledOver = (long) => {
  Object.keys(called).forEach((name) => { called[name] = 0; });
  const [start, now] = [driven(20, 'sells '), driven(20, 'sells ', '00')];
  const { said } = offOver({ main: MAIN, start: { [JS]: [...start, PLAIN, ...ships('ships', 3)], [SRC]: product(long, '') }, now: { [JS]: [...now, PLAIN, ...ships('ships two', 4), back('waits(1);')], [SRC]: product(long, ' on') } });
  assert.deepEqual(said, []);
  return { ...called };
};

test('what the tests of a file drive is read once for all of them', () => {
  const [few, many] = [10, 40].map(calledOver);
  // Asked of each test anew, one function more was read some 120 times and its names 270 times.
  const more = Object.fromEntries(Object.keys(called).map((name) => [name, (many[name] - few[name]) / 30]));
  assert.ok(more.opens <= 10 && more.wordsOf <= 100, JSON.stringify(more));
});

test('what a long test says is read once, however many of its steps are looked for in it', () => {
  const [few, many] = [10, 40].map((count) => {
    let read = 0;
    const [then, now] = ['', ', 1'].map((more) => stepsOfFile(readTests(`${long('sells', count, more).join('\n')}\n`)).tests[0].steps);
    const counted = now.map((step) => Object.defineProperty({ ...step }, 'key', { get: () => { read += 1; return step.key; } }));
    // Each step has its value still.
    for (const step of then) assert.deepEqual(wentOf(step, then, counted), []);
    return read / now.length;
  });
  assert.ok(few > 0);
  assert.equal(many, few);
});
