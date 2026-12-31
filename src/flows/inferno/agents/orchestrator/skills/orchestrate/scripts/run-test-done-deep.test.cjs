'use strict';

// What is read for an answer has an end (run-test-done.cjs): a function that calls itself, or that calls others which call it, is read once more on its own way
// down, whatever it is given there, and what grows with each level all the same ends in words, `too large to judge`, and never in a process that dies.

const assert = require('node:assert/strict');
const test = require('node:test');

const steps = require('./run-test-steps.cjs');

/** What a read has to weigh before it begins, as if its files were that much larger. */
let before = 0;
/** All that was weighed. */
let weight = 0;
const { weigh } = steps;
// Before those that read take it.
steps.weigh = (load, more) => {
  weight += more;
  return weigh(load, load.weight === undefined ? before + more : more);
};
const { JS, answeredOver, offOver } = require('./run-test-changes-fixture.cjs');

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

test('an answer is judged in files that are too large to judge what is gone without one, and up to a bound as well', (t) => {
  t.after(() => { before = 0; });
  const sells = [...over("test('sells', ()", 'opens(1);', LAST), ...over("test('counts', ()", 'counts(9);', 'lends(9);')];
  const item = { main: { [JS]: over("test.skip('the Dutch list', ()", 'read();') }, start: { [JS]: sells }, now: { [JS]: [...over("test('sells two', ()", 'opens(1);', LAST), ...over("test.skip('the Dutch list', ()", 'read();')] } };
  /** Why each test that is gone is held where no answer is given, and what comes of one. */
  const read = (many) => {
    before = many;
    const { off, guarded } = answeredOver(item, [[`${JS}: the Dutch list`, 'held side by side']]);
    return [offOver(item).said[1].replace(/^.*"counts\": /, ''), off[0]?.unanswered ?? guarded.length];
  };
  const [half, large] = ['no test of its file runs on with more than half of its steps', 'its files are too large to judge'];
  assert.deepEqual([0, 26e6, 38e6, 41e6].map(read), [[half, 1], [large, 1], [large, 1], [large, `${large} within 40 million, so what stands under that skip cannot be told`]]);
});

test('an answer is refused in words where what the tests do grows with each function that they call', () => {
  const levels = [...times(11, (at) => made(`level${at}(page, label)`, ...times(3, (by) => `level${at + 1}(page, \`\${label} ${by}\`);`))).flat(), ...made('level11(page, label)', 'page.press(label);')];
  assert.deepEqual(answered('level0', levels, [...levels, ''], ['waits(2);'], 1), { refused: 'its files are too large to judge within 40 million' });
});

test('a commit adds to what is read for an answer only what it changes of what the tests do', () => {
  const parts = times(30, (at) => made(`part${at}(page, label)`, `if (page.wide${at}) page.press(label, ${at});`, `page.waits(${at});`)).flat();
  const harness = [...parts, ...made('drives(page, label)', ...times(30, (at) => `part${at}(page, label);`)), 'module.exports = { drives };'];
  const files = (at, tests, more = []) => ({
    'web/app.js': ["const { sells } = require('./cart');", 'sells(1);'], 'web/cart.js': [...made('sells(shop)', `return shop.lines(${at});`), 'module.exports = { sells };'],
    'web/tidy-helpers.js': [...made('tidies(page)', `page.sweeps(${at});`), 'module.exports = { tidies };'], [HELP]: harness,
    [JS]: ["const { sells } = require('./cart');", "const { tidies } = require('./tidy-helpers');", "const { drives } = require('./helpers');", ...times(tests, (one) => over(`test('sells ${one}', ()`, `drives(shop, 'Till ${one}');`, 'tidies(shop);', 'sells(shop);')).flat(), ...more],
  });
  const gone = over("test('counts', ()", 'counts(9);', 'lends(9);');
  const skip = (...rows) => over("test.skip('the Dutch list', ()", 'read();', ...rows);
  /** What is weighed for an item of so `many` commits, each of which changes the product, a small part of the harness and the file of the tests. */
  const read = (many) => {
    weight = 0;
    const { off, guarded } = answeredOver({ main: files(0, 0, skip()), start: files(0, 12, gone), since: times(many, (at) => [files(at + 1, 13 + at)]), now: files(many + 1, 14 + many, skip('asks(1);')) }, [[`${JS}: the Dutch list`, 'held side by side']]);
    assert.deepEqual([off.map(({ unanswered }) => unanswered), guarded.length], [[], 1]);
    return weight;
  };
  const [one, six] = [1, 6].map(read);
  assert.ok(six < one * 2, `${one} for one commit, ${six} for six`);
});
