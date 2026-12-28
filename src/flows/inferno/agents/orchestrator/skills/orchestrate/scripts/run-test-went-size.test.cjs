'use strict';

// How much is asked of a long test and of a file with many tests where one is put back under a skip (run-test-went.cjs), told by the
// number of questions and by no clock.

const assert = require('node:assert/strict');
const test = require('node:test');

const often = require('./run-test-often.cjs');

let asked = 0;
const { asOften } = often;
// Before run-test-went.cjs takes it.
often.asOften = (...given) => { asked += 1; return asOften(...given); };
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

test('four times the tests of a file are asked four times as much', () => {
  const [few, many] = [10, 40].map((count) => askedOf(beside(count, 'sells'), beside(count, 'sells two', ', 1'), 'waits(1);'));
  assert.ok(few[0] > 0);
  assert.deepEqual(many, [few[0] * 4, 0]);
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
