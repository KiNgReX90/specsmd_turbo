'use strict';

// What an answer for a test put back is told with beside what stands under its skip (run-test-weighed.cjs): which tests whose title is no plain text
// are gone for who compares them, and where the product's code may hold a step of one.

const assert = require('node:assert/strict');
const test = require('node:test');

const { answeredLines, readerLines } = require('./run-test-answer.cjs');
const { JS, answeredOver } = require('./run-test-changes-fixture.cjs');

const over = (head, ...rows) => [`${head} => {`, ...rows.map((row) => `  ${row}`), '});'];
const PLAIN = "test('plain', () => { plain(); });";
const back = (...rows) => over("test.skip('the Dutch list', ()", ...rows);
const MAIN = [PLAIN, ...back('read();')];
const [TITLE, WHY] = [`${JS}: the Dutch list`, 'each was held against the test in its place'];
const answered = (item, given = [[TITLE, WHY]], ...proofs) => answeredOver(item, given, proofs);
const proofOf = ({ off, guarded }) => ({ tests_changed: { switched_off: off, guarded } });
/** The answer that was taken. */
const taken = ({ off, guarded }) => {
  assert.deepEqual(off.map(({ unanswered }) => unanswered), []);
  return guarded[0].answer;
};

const NAMED = '`sells ${kind}`';
/** A test in a loop over what does not show, by the title `title`, with the steps `rows`. */
const loop = (rows, { title = NAMED, head = 'for (const kind of kinds) {', call = 'test' } = {}) => [head, ...over(`${call}(${title}, ()`, ...rows).map((row) => `  ${row}`), '}'];
const STEPS = ['opens(shop);', 'waits(1);'];
const OTHER = ['opens(shop);', 'waits(2);'];
const item = (start, now, more = {}) => ({ main: MAIN, start: [PLAIN, ...start], now: [PLAIN, ...now, ...back('reads(desk);')], ...more });
const told = ({ title, written, row, by }) => [title ?? written, ...(row === undefined ? [] : [row]), by];

test('a test whose title is no plain text is held as gone without an answer, and runs on for one where the item only said a step of it in other words', () => {
  const some = item(loop(STEPS), loop(OTHER));
  assert.deepEqual(answered(some, []).off.map(({ gone }) => gone.map(told)), [[[NAMED, 'half']]]);
  const { off, guarded } = answered(some);
  const { gone, rest } = taken({ off, guarded });
  assert.deepEqual([gone, rest], [[], 1]);
  assert.deepEqual(answeredLines(guarded[0]), [`  answered: "${WHY}", for 0 tests told as gone`]);
  assert.match(readerLines(guarded[0]).join('\n'), /No test is told as gone$/);
});

const TWO = [...loop(STEPS, { title: 'kind' }), ...loop(['lands(shop);', 'counts(1);'], { title: 'kind' })];
const table = (rows, steps) => ['for (const each of [', ...rows.map((row) => `  ${row},`), ']) test(each, () => {', ...steps, '});'];
for (const [what, start, now, gone, rest] of [
  ['its title is written in other words', loop(STEPS), loop(OTHER, { title: '`sells the ${kind}`' }), [[NAMED, 'half']]],
  ['its title is a plain one now', loop(STEPS), over("test('sells two', ()", ...OTHER), [[NAMED, 'half']]],
  ['it is taken out', loop(STEPS), [], [[NAMED, 'half']]],
  ['one of two that are written alike is taken out', TWO, loop(OTHER, { title: 'kind' }), [['kind', 'half'], ['kind', 'half']]],
  ['two that are written alike say a step in other words', TWO, [...loop(OTHER, { title: 'kind' }), ...loop(['lands(shop);', 'counts(2);'], { title: 'kind' })], [], 1],
  ['one of the group around it has another title', over("describe('one', ()", ...loop(STEPS)), over("describe('two', ()", ...loop(OTHER)), [[NAMED, 'half']]],
  ['it stands behind a condition that is new', loop(STEPS), ['if (till) {', ...loop(OTHER), '}'], [[NAMED, 'half']]],
  ['one of two that are written alike stands behind a condition that is new', TWO, [...loop(OTHER, { title: 'kind' }), 'if (till) {', ...loop(['lands(shop);', 'counts(2);'], { title: 'kind' }), '}'], [['kind', 'half'], ['kind', 'half']]],
  ['its loop is another one', loop(STEPS), loop(OTHER, { head: 'for (const kind of []) {' }), [[NAMED, 'half']]],
  ['a hook before it says a step in other words', over("describe('one', ()", 'beforeEach(() => { lands(1); });', ...loop(STEPS)), over("describe('one', ()", 'beforeEach(() => { lands(2); });', ...loop(OTHER)), [], 1],
  ['a hook before it throws', over("describe('one', ()", ...loop(STEPS)), over("describe('one', ()", "beforeEach(() => { throw new Error('no'); });", ...loop(OTHER)), [[NAMED, 'half']]],
  ['a row of its table is taken out', table(['till', 'desk'], STEPS), table(['till'], OTHER), [['each', 'desk', 'half']]],
]) test(`a test whose title is no plain text is told by its title as its code writes it, and where it stands: ${what}`, () => {
  const answer = taken(answered(item(start, now)));
  assert.deepEqual([answer.gone.map(told), answer.rest], [gone, rest]);
});

test('a test whose title is no plain text is told as gone where a hook that a helper gives may skip it', () => {
  const some = item(over("describe('one', ()", ...loop(STEPS)), over("describe('one', ()", 'beforeEach(slow);', ...loop(OTHER)));
  const now = { [JS]: ["const { slow } = require('./support/slow');", ...some.now], 'web/support/slow.js': ['const slow = (context) => { context.skip(); };', 'module.exports = { slow };'] };
  assert.deepEqual(taken(answered({ ...some, now })).gone.map(told), [[NAMED, 'half']]);
});

test('a test whose title is no plain text and that runs on is counted with the others that do', () => {
  // The helper that all of them drive does what it did through another, and what it did stands under another skip.
  const pages = [1, 2, 3].flatMap((at) => over(`test('page ${at}', ({ page })`, 'opens(shop);', 'lists(page);'));
  const old = over("test.skip('the old till', ({ page })", "page.clicks('all');");
  const start = ["function lists(page) { page.reads('all'); page.clicks('all'); }", PLAIN, ...pages, ...old, ...loop(STEPS)];
  const now = ["function lists(page) { picks(page, 'all'); }", 'function picks(page, what) { page.reads(what); page.clicks(what); }', PLAIN, ...pages, ...old, ...loop(OTHER), ...back('read();', 'reads(two);')];
  const { gone, rest } = taken(answered({ main: [PLAIN, ...old, ...back('read();')], start, now }));
  assert.deepEqual([gone, rest], [[], 4]);
});

for (const [what, now, line] of [
  ['by itself', loop(OTHER, { call: 'test.skip' }), 4], ['by a hook', loop(OTHER, { head: 'beforeEach((context) => { context.skip(); }); for (const kind of kinds) {' }), 3],
]) test(`a test whose title is no plain text and that the item skips is told as gone, beside the line that says so: ${what}`, () => {
  const { off, guarded } = answered(item(over("describe('one', ()", ...loop(STEPS)), over("describe('one', ()", ...now)));
  assert.deepEqual([off.map((one) => one.line), guarded.flatMap(({ answer }) => (answer ? [answer.gone.map(told)] : []))], [[line], [[[NAMED, 'half']]]]);
});

test('a test whose title is no plain text runs on in a file that the item gave another name, and is gone where that has it no more', () => {
  const [TILL, DESK] = ['web/till.test.js', 'web/desk.test.js'];
  const rest = Array.from({ length: 6 }, (_, at) => `test('till ${at}', () => { tills(${at}); });`);
  const files = (file, ...rows) => ({ [file]: [...rows, ...rest] });
  const moved = (...rows) => ({ main: { [JS]: MAIN, ...files(TILL, ...loop(STEPS)) }, start: { [JS]: [PLAIN], ...files(TILL, ...loop(STEPS)) }, now: { [JS]: [PLAIN, ...back('reads(desk);')], ...files(DESK, ...rows) } });
  assert.deepEqual([moved(...loop(OTHER)), moved()].map((each) => taken(answered(each))).map(({ gone, rest: more }) => [gone.map(told), more]), [[[], 1], [[[NAMED, 'half']], undefined]]);
});

const BACK = item(loop(['opens(shop);', 'waits(1);', 'counts(3);']), loop(['opens(shop);', 'waits(1);', 'if (till) counts(3);']));
test('a test whose title is no plain text and that lost a step which came back is told by that step', () => {
  const { gone, rest } = taken(answered(BACK));
  assert.deepEqual([gone.map(({ written, by, step, at }) => [written, by, step, at]), rest], [[[NAMED, 'step', 'counts ( 3 )', { file: JS, line: 6 }]], undefined]);
});

test('an answer that was given with such a test told as gone is not asked again', () => {
  const { answer } = answered(BACK).guarded[0];
  // As the version before told it: by the test alone.
  const old = { ...answer, gone: answer.gone.map(({ file, title, read }) => ({ file, title, by: 'half', read })) };
  const line = answered(BACK).guarded[0].line;
  const kept = taken(answered(BACK, [], proofOf({ off: [], guarded: [{ file: JS, line, answer: old }] })));
  assert.deepEqual([kept.because, kept.gone.map(told)], [WHY, [[NAMED, 'step']]]);
});

// What the product does by a name that the harness calls on a page.
const [DESK, SHELF, SHOP] = ['web/support/desk.js', 'src/shelf.js', 'src/shop.js'];
const shelf = (...rows) => ['const shelf = {', '  close(page) {', ...rows.map((row) => `    ${row}`), '  },', '};', 'module.exports = { shelf };'];
/** An item that takes a test out and lets the test put back drive the harness, which closes a page. The product has a `shelf` that is closed too, with the rows `then`, or none, and `now`. */
const product = (then, now, more = {}) => {
  const files = (rows, does) => ({ [JS]: ["const { lands } = require('./support/desk');", ...rows], [DESK]: ['function lands(page) {', '  page.close();', '}', 'module.exports = { lands };'], ...(does && { [SHELF]: shelf(...does) }), [SHOP]: ["const { shelf } = require('./shelf');", 'shelf.close(1);'], ...more });
  const buys = over("test('buys', (page)", 'pays(page);', "clicks(page, 'Cart of two');", 'waits(1);');
  return { main: files([PLAIN, ...back('lands(shop);')], then), start: files([...buys, PLAIN], then), now: files([PLAIN, ...back('lands(shop);', 'reads(desk);')], now) };
};
/** Where a step of the test that is gone may stand. */
const placesOf = (some) => {
  const { gone, may = [] } = taken(answered(some));
  assert.deepEqual(gone.map(told), [['buys', 'half']]);
  return may.map(({ at, tests }) => [at.file, at.line, tests.map(({ title }) => title)]);
};
const [OWN, SAID, MOVED] = ['clicks(page, `${name} in ${two}`);', 'clicks(page, `${name} of ${two}`);', "clicks(page, 'Cart of two');"];

test('what the product says in other words is no place of a lost step, though the harness calls a method by the name of one that the product has', () => {
  assert.deepEqual(placesOf(product([OWN], [SAID])), []);
});

test('another file by the name of that one, which a test takes, makes it no helper', () => {
  const NAMESAKE = 'src/old/shelf.js';
  const more = { [NAMESAKE]: ['exports.shelf = 1;'], 'web/shelf.test.js': ["const { shelf } = require('../src/old/shelf');", "test('has one', () => { counts(shelf); });"], [SHOP]: ['shop(1);'] };
  assert.deepEqual(placesOf(product([OWN], [SAID], more)), []);
});

for (const [what, then, now, line] of [
  ['beside what it did', ['counts(page);'], ['counts(page);', MOVED], 4], ['in the place of what it did', [OWN], [MOVED], 3], ['in a file of its own', null, [MOVED], 3],
]) test(`a step that the item moved into the product is told where it stands there: ${what}`, () => {
  assert.deepEqual(placesOf(product(then, now)), [[SHELF, line, ['buys']]]);
});

// What the product does that the test put back runs by its name.
const SOLD = 'src/sold.js';
/** An item that takes a test out and lets the test put back call the product, which does `rows` by now and did `then`, also in the file `was` if that is another. */
const runs = (then, now, was = SOLD) => {
  const sold = (rows) => ['function sold(page) {', ...rows.map((row) => `  ${row}`), '}', 'module.exports = { sold };'];
  const files = (rows, file, does) => ({ [JS]: [`const { sold } = require('../${file}');`, ...rows], [file]: sold(does), [SHOP]: [`const { sold } = require('../${file}');`, 'sold(1);'] });
  const buys = over("test('buys', (page)", 'pays(page);', "clicks(page, 'Cart of two');", 'waits(1);');
  return { main: files([PLAIN, ...back('read();')], was, then), start: files([...buys, PLAIN], was, then), now: files([PLAIN, ...back('sold(shop);')], SOLD, now) };
};
const ALIKE = 'clicks(page, `Cart of ${two}`);';
for (const [what, some] of [
  ['in its very words', runs([MOVED, 'counts(1);'], [MOVED, 'counts(2);'])], ['as a part of it', runs([ALIKE, 'counts(1);'], [ALIKE, 'counts(2);'])], ['in a file the item did not change', runs([MOVED], [MOVED])],
  ['by a call that it made of another thing', runs(['clicks(page, one);'], ['clicks(page, one);', ALIKE])], ['in words that no test said', runs(['counts(1);'], ['counts(1);', 'sells(`Cart of ${two}`);'])],
  ['in a file that the item gave another name', runs([MOVED, ALIKE, 'counts(1);'], [MOVED, ALIKE, 'counts(1);'], 'src/bought.js')],
]) test(`what the product does for itself is no place of a lost step, where the test put back runs it: ${what}`, () => {
  assert.deepEqual(placesOf(some), []);
});

test('a step that a fold of the base brought into the product is none that the item moved there', () => {
  const some = runs(['counts(1);'], ['counts(1);', ALIKE]);
  assert.deepEqual([some, { ...some, main2: { ...some.main, [SOLD]: some.now[SOLD] } }].map((each) => placesOf(each).length), [1, 0]);
});

const named = (value) => [`const what = '${value}';`, 'clicks(page, what);'];
for (const [what, then, now] of [['in its very words', [], [MOVED]], ['as a part of it', [], [ALIKE]], ['by a name that means another text now', named('Shop'), named('Cart of two')]]) test(`a check that the item moved into the product is told where the test put back runs it: ${what}`, () => {
  assert.deepEqual(placesOf(runs(['counts(1);', ...then], ['counts(1);', ...now])), [[SOLD, 2 + now.length, ['buys']]]);
});
