'use strict';

// What is read for an answer has an end (run-test-done.cjs): a function that calls itself, or that calls others which call it, is read once more on its own way
// down, whatever it is given there, and what grows with each level all the same ends in words, `too large to judge`, and never in a process that dies.

const assert = require('node:assert/strict');
const test = require('node:test');

const { JS, answeredOver } = require('./run-test-changes-fixture.cjs');

const HELP = 'web/helpers.js';
const over = (head, ...rows) => [`${head} => {`, ...rows.map((row) => `  ${row}`), '});'];
const made = (head, ...rows) => [`function ${head} {`, ...rows.map((row) => `  ${row}`), '}'];
const times = (many, make) => Array.from({ length: many }, (_, at) => make(at));
/**
 * What an item is answered with whose three tests drive `drives` of the harness `was`, which is `now` at the end, where the skip holds `rows`:
 * `refused`, or that it is `told`.
 */
const answered = (drives, was, now, rows, tests = 3) => {
  const files = (helper, ...some) => ({ [HELP]: [...helper, 'module.exports = { drives };'].map((row) => row.replace('drives', drives)), [JS]: [`const { ${drives} } = require('./helpers');`, ...some] });
  const running = times(tests, (at) => over(`test('sells ${at}', ()`, `opens('${at}');`, `${drives}(shop, 'Till');`)).flat();
  const back = (...said) => over("test.skip('the Dutch list', ()", ...said);
  const { off, guarded } = answeredOver({ main: files(was, ...back('read();')), start: files(was, ...running, ...over("test('counts', ()", 'counts(9);', 'lends(9);')), now: files(now, ...running, ...back('read();', ...rows)) }, [[`${JS}: the Dutch list`, 'held side by side']]);
  return off.length > 0 ? { refused: /stands under that very skip at [^,]+|^its files[^,]+/.exec(off[0].unanswered)?.[0] } : { told: (guarded[0].answer.may ?? []).map(({ at }) => at.line) };
};
const LAST = 'waits(1);';

// One that calls itself for each part of what it is given, those in a ring that each call two others, and two that call each other with a text.
for (const [what, drives, harness] of [
  ['calls itself for each part of what it is given', 'matches', (...last) => made('matches(page, value)', ...times(9, (at) => `if (is${at}(value)) matches(page, value.part${at});`), ...last)],
  ['hands back what it gives for each part', 'matches', (...last) => made('matches(page, value)', ...last, ...times(9, (at) => `if (value.kind === 'k${at}') return matches(page, value.part${at});`))],
  ['calls two of a ring that call it', 'ring0', (...last) => times(9, (at) => made(`ring${at}(page, value)`, `if (page.a${at}) ring${(at + 1) % 9}(page, value.a);`, `if (page.b${at}) ring${(at + 3) % 9}(page, value.b);`, ...(at === 0 ? last : []))).flat()],
  ['calls another that calls it with a text', 'clicks', (...last) => [...made('clicks(page, label)', "if (page.dialog) hushes(page, 'Close');", ...last, 'page.press(label);'), ...made('hushes(page, by)', 'clicks(page, by);', "if (by === 'Later') clicks(page, 'Later');")]],
]) test(`an answer is given where a function ${what}, and refused for a step that it does no more`, () => {
  assert.deepEqual(answered(drives, harness(LAST), harness(LAST), [LAST]), { told: [] });
  assert.deepEqual(answered(drives, harness(LAST), harness(), [LAST]), { refused: `stands under that very skip at ${JS}:16` });
});

test('an answer is refused in words where what the tests do grows with each function that they call', () => {
  const levels = [...times(11, (at) => made(`level${at}(page, label)`, ...times(3, (by) => `level${at + 1}(page, \`\${label} ${by}\`);`))).flat(), ...made('level11(page, label)', 'page.press(label);')];
  assert.deepEqual(answered('level0', levels, [...levels, ''], ['waits(2);'], 1), { refused: 'its files are too large to judge' });
});
