'use strict';

// Where a live test went that is gone, beside one the item puts back under a skip with steps of its own (run-test-went.cjs):
// what an ordinary builder does to it, each with what tells that it is muted, or that it runs on.

const assert = require('node:assert/strict');
const test = require('node:test');

const { JS, committed, lines, told } = require('./run-test-changes-fixture.cjs');

const OTHER = 'web/other.test.js';
const HELP = 'web/helpers.js';
const PLAIN = "test('plain', () => { plain(); });";
const HAND = "test.skip('the Dutch list', () => { read(); });";
const LATER = "test('later', () => { later(); });";
/** A call over several lines, `rows` in its function. */
const over = (head, ...rows) => [`${head} => {`, ...rows.map((row) => `  ${row}`), '});'];
const back = (...rows) => over("test.skip('the Dutch list', ()", ...rows);
const sells = (...rows) => over("test('sells', ()", ...rows);
const two = (...rows) => over("test('sells two', ()", ...rows);
const STEPS = ['opens(shop);', 'sells(one);', 'waits(1);'];
const LESS = STEPS.slice(0, 2);
/** Its steps with another last one, so that the test is gone by its steps as well. */
const NEXT = [...LESS, 'waits(2);'];
const COUNTS = over("test('counts', ()", ...LESS, 'counts(2);');
const BACK = back('settle();', 'reads(desk);');
const MAIN = [PLAIN, HAND];
const START = [...sells(...STEPS), PLAIN];
const needs = "const { dutch } = require('./helpers');";
const helper = (...rows) => ['function dutch() {', ...rows.map((row) => `  ${row}`), '}', 'module.exports = { dutch };'];
/** What the item leaves of a renamed test inside `head` and `foot`. */
const within = (head, foot, more = {}) => ({ now: [...head, ...two(...NEXT), ...foot, PLAIN, ...BACK], ...more });
const crlf = (rows) => rows.join('\r\n').concat('\r\n');

/**
 * The lines told as switched off for item a, where the base holds `main`, and after a fold `main2`, the item found `start`, the
 * commits `since` came, each its files and trailers, then a landing cut from the last of them that leaves `landing`, and the item
 * leaves `now`: each the rows of one file, or of more by their path.
 */
function off({ main = MAIN, main2 = null, start = START, since = [], landing = null, now }) {
  const files = (held) => Object.fromEntries(Object.entries(Array.isArray(held) ? { [JS]: held } : held).map(([file, rows]) => [file, Array.isArray(rows) ? lines(...rows) : rows]));
  const [held, tip, from] = [main, main2 || main, start].map((rows) => committed(files(rows)));
  const cut = since.reduce((_, [rows, ...trailers]) => committed(files(rows), ...trailers), from);
  const ranges = [...(main2 ? [{ held, tip }] : []), ...(landing ? [{ held: cut, tip: committed(files(landing)), landing: 'a merge' }] : [])];
  return told(from, files(now), ranges, [tip], ['a']).off;
}

/** What mutes a test that ran, whole or in part, with the lines it is told on. */
const MUTED = [
  // A step comes back under the skip in other words.
  ['its last step, over more lines', { now: [...two(...LESS), PLAIN, ...back('settle();', 'waits(', '  1,', ');')] }, [6]],
  ['its last step, awaited before', { start: [...sells('await opens(shop);', 'await sells(one);', 'await waits(1);'), PLAIN], now: [...two('await opens(shop);', 'await sells(one);'), PLAIN, ...back('settle();', 'waits(1);')] }, [6]],
  ['its last step, handed back before', { start: [...sells(...LESS, 'return waits(1);'), PLAIN], now: [...two(...LESS), PLAIN, ...back('settle();', 'await waits(1);')] }, [6]],
  ['its last step, by a name before', { start: [...sells(...LESS, 'const card = await waits(1);'), PLAIN], now: [...two(...LESS), PLAIN, ...back('expect(await waits(1)).toBe(2);')] }, [6]],
  ['a step with an object', { start: [...sells('opens(shop);', 'pays({ amount: 5 });', 'waits(1);'), PLAIN], now: [...two('opens(shop);', 'pays({ amount: 6 });', 'waits(1);'), PLAIN, ...back('settle();', 'pays({ amount: 5 });')] }, [7]],
  ['its last step, in a file with other line ends', { main: { [JS]: crlf(MAIN) }, start: { [JS]: crlf(START) }, now: { [JS]: crlf([...two(...LESS), PLAIN, ...back('waits(1);')]) } }, [6]],
  ['its last step, in a skipped step of a live test', { main: over("test('lists', async (t)", "await t.test.skip('the Dutch list', () => { read(); });"), start: [...sells(...STEPS), ...over("test('lists', async (t)", 'plain();')],
    now: [...two(...LESS), ...over("test('lists', async (t)", 'plain();', "await t.test.skip('the Dutch list', () => { waits(1); });")] }, [7]],
  ['its last step, while another skipped one with it goes', { start: [...START, "test.skip('the old till', () => { waits(1); });"], now: [...two(...LESS), PLAIN, ...back('settle();', 'waits(1);')] }, [6]],
  // Or somewhere the test under the skip gets it from.
  ['a step in a helper of another file', { now: { [JS]: [...two(...LESS), PLAIN, needs, ...back('settle();', 'dutch();')], [HELP]: helper('waits(1);') } }, [7]],
  ['a step in one that stood before', { main: { [JS]: MAIN, [HELP]: helper('opens(shop);') }, start: { [JS]: START, [HELP]: helper('opens(shop);') }, now: { [JS]: [...two(...LESS), PLAIN, needs, ...back('settle();', 'dutch();')], [HELP]: helper('opens(shop);', 'waits(1);') } }, [7]],
  ['a step in what a helper file gives by itself', { now: { [JS]: [...two(...LESS), PLAIN, "const dutch = require('./helpers');", ...back('settle();', 'dutch();')], [HELP]: ['module.exports = () => { waits(1); };'] } }, [7]],
  ['a step in a method', { now: { [JS]: [...two(...LESS), PLAIN, ...back('settle();', 'desk.dutch(1);')], [HELP]: ['class Desk {', '  async dutch(land) {', '    await waits(', '      1,', '    );', '  }', '}'] } }, [6]],
  ['a step in a helper by an export alone', { now: { [JS]: [...two(...LESS), PLAIN, needs, ...back('settle();', 'dutch();')], [HELP]: ['exports.dutch = () => { waits(1); };'] } }, [7]],
  ['a step in a helper that takes a value of another', { now: { [JS]: [...two(...LESS), PLAIN, needs, ...back('settle();', 'dutch();')], [HELP]: ['function dutch(land = home()) {', '  waits(1);', '}'] } }, [7]],
  ['a step in what the runner sets up for it', { now: { [JS]: ["import { test } from './helpers';", ...two(...LESS), PLAIN, ...BACK], [HELP]: ['export const test = base.extend({', '  till: async ({}, use) => {', '    waits(1);', '    await use(1);', '  },', '});'] } }, [7]],
  ['a step in a helper that a helper calls', { now: { [JS]: [...two(...LESS), PLAIN, needs, 'const land = () => dutch();', ...back('settle();', 'land();')], [HELP]: helper('waits(1);') } }, [8]],
  ['a step in a new test under a guard in another file', { now: { [JS]: [...two(...LESS), PLAIN, ...BACK], [OTHER]: ["test('new', { skip: OFF }, () => { waits(1); });"] } }, [6]],
  ['a step in a new test in an if in another file', { now: { [JS]: [...two(...LESS), PLAIN, ...BACK], [OTHER]: ['if (till) {', "test('new', () => { waits(1); });", '}'] } }, [6]],
  ['a step in a new test in an if in its own file, beside the one put back', { main: { [JS]: MAIN, [OTHER]: [PLAIN] }, start: { [JS]: [PLAIN], [OTHER]: START },
    now: { [JS]: [PLAIN, ...BACK], [OTHER]: [...two(...LESS), 'if (till) {', "test('new', () => { waits(1); });", '}', PLAIN] } }, [2]],
  ['a step in a helper of another test file', { now: { [JS]: [...two(...LESS), PLAIN, "import { dutch } from './other.test.js';", ...back('settle();', 'dutch();')], [OTHER]: ['export const dutch = () => { waits(1); };', "test('new', () => { dutch(); });"] } }, [7]],
  ['a step in a helper such a test calls', { now: { [JS]: [...two(...LESS), PLAIN, ...BACK], [OTHER]: ['const dutch = () => { waits(1); };', "test('new', { skip: OFF }, () => { dutch(); });"] } }, [6]],
  // A test like it runs, and it does not.
  ['one of two with the same steps', { start: [...sells(...STEPS), ...over("test('sells by card', ()", ...STEPS), PLAIN], now: [...two(...STEPS), PLAIN, ...back('settle();', ...STEPS)] }, [7]],
  ['one of two with the same steps, the other in an if of its own file', { main: { [JS]: MAIN, [OTHER]: [PLAIN] }, start: { [JS]: [PLAIN], [OTHER]: [...sells(...STEPS), ...over("test('sells by card', ()", ...STEPS)] },
    now: { [JS]: [PLAIN, ...BACK], [OTHER]: [...two(...STEPS), 'if (till) {', ...over("test('sells by card', ()", ...STEPS, 'counts(1);'), '}'] } }, [2]],
  ['one beside a new test a fold brought', { main2: [...MAIN, ...COUNTS], now: [PLAIN, ...COUNTS, ...BACK] }, [7]],
  ['one beside a new test a landing brought', { landing: [...START, ...COUNTS], now: [PLAIN, ...COUNTS, ...BACK] }, [7]],
  ['one beside a new test of another item', { since: [[[...START, ...COUNTS], 'Item: b']], now: [PLAIN, ...COUNTS, ...BACK] }, [7]],
  ['one beside a new test of nobody', { since: [[[...START, ...COUNTS]]], now: [PLAIN, ...COUNTS, ...BACK] }, [7]],
  ['one beside a test of another file that comes here', { main: { [JS]: MAIN, [OTHER]: [PLAIN] }, start: { [JS]: START, [OTHER]: [PLAIN, ...COUNTS] }, now: { [JS]: [PLAIN, ...COUNTS, ...BACK], [OTHER]: [PLAIN] } }, [7]],
  // Its new name is on a test that may not run.
  ['one in an if', within(['if (till) {'], ['}']), [9]],
  ['one behind an if', within(['if (till)'], []), [8]],
  ['one in an else', within(['if (till) { opens(shop); } else {'], ['}']), [9]],
  ['one behind an and', { now: ['till &&', ...two(...NEXT), PLAIN, ...BACK] }, [8]],
  ['one in a group in an if', within(['if (till) {', "describe('till', () => {"], ['});', '}']), [11]],
  ['one in a loop', within(['for (const till of tills) {'], ['}']), [9]],
  ['one in a function', within(['function later() {'], ['}']), [9]],
  ['one in a function by a const', within(['const later = () => {'], ['};']), [9]],
  ['one in a function given to a const', within(['const later = function () {'], ['};']), [9]],
  ['one in a group of the host\'s own', within(["onDutch('till', () => {"], ['});']), [9]],
  ['one by a name of the host\'s own', { now: [needs, ...over("dutch('sells two', ()", ...NEXT), PLAIN, ...BACK] }, [8]],
  ['one that ends before its steps', { now: [...two('if (!till) return;', ...NEXT), PLAIN, ...BACK] }, [8]],
  ['one that ends in a block before its steps', { now: [...two('if (!till) {', '  return;', '}', ...NEXT), PLAIN, ...BACK] }, [10]],
  ['one that ends its steps at once', { now: [...two('settle();', 'return;', ...NEXT), PLAIN, ...BACK] }, [9]],
  ['one that ends its steps at once, as a comment said in a file that did not read as code', { main: { [JS]: MAIN, 'web/page.test.jsx': [PLAIN] },
    start: { [JS]: [PLAIN], 'web/page.test.jsx': ["<p>it's (</p>", ...sells('/*', 'return;', '*/', ...STEPS)] }, now: { [JS]: [PLAIN, ...BACK], 'web/page.test.jsx': two('return;', ...NEXT) } }, [2]],
  ['one whose steps stand in an if', { now: [...two('if (till) {', ...NEXT, '}'), PLAIN, ...BACK] }, [9]],
  ['one whose steps may fail', { now: [...two('try {', ...NEXT, '} catch (error) {', '}'), PLAIN, ...BACK] }, [10]],
  ['one in a comment of a file that does not read as code', { main: { [JS]: MAIN, 'web/page.test.jsx': [PLAIN] }, start: { [JS]: [PLAIN], 'web/page.test.jsx': ["<p>it's (</p>", ...sells(...STEPS)] },
    now: { [JS]: [PLAIN, ...BACK], 'web/page.test.jsx': ["<p>it's (</p>", '/*', ...two(...NEXT), '*/'] } }, [2]],
  ['one in a comment of a file that reads as code no more', { main: { [JS]: MAIN, 'web/page.test.jsx': [PLAIN] }, start: { [JS]: [PLAIN], 'web/page.test.jsx': sells(...STEPS) },
    now: { [JS]: [PLAIN, ...BACK], 'web/page.test.jsx': ['/*', ...two(...NEXT), '*/', "<p>it's (</p>"] } }, [2]],
  // Another item took it out, and this one has a hand in it.
  ['one of another item with a step in a helper of another file', { since: [[[PLAIN], 'Item: b']], now: { [JS]: [PLAIN, needs, ...back('settle();', 'dutch();')], [HELP]: helper('waits(1);') } }, [3]],
  ['one of another item with a step in a new test under a guard', { since: [[[PLAIN], 'Item: b']], now: { [JS]: [PLAIN, ...BACK], [OTHER]: ["test('new', { skip: OFF }, () => { waits(1); });"] } }, [2]],
  ['one of another item whose steps stand elsewhere', { start: ["test('sells', sellsAll);", PLAIN], since: [[[PLAIN], 'Item: b']], now: [PLAIN, ...BACK] }, [2]],
  ['one of another item whose last step was awaited', { start: [...sells(...LESS, 'await waits(1);'), PLAIN], since: [[[PLAIN], 'Item: b']], now: [PLAIN, ...back('settle();', 'waits(1);')] }, [2]],
  ['one of another item whose last step stands in an if', { since: [[[PLAIN], 'Item: b']], now: ['if (till) {', ...two('waits(1);'), '}', PLAIN, ...BACK] }, [7]],
  ['one of two by one title that this item took out before the other', { start: [...over("describe('shop', ()", ...sells(...STEPS)), ...over("describe('desk', ()", ...sells('counts(1);')), PLAIN],
    since: [[[...over("describe('desk', ()", ...sells('counts(1);')), PLAIN], 'Item: a'], [[PLAIN], 'Item: b']], now: [PLAIN, ...BACK] }, [2]],
  ['one of two by one title that another item took out before the other', { start: [...over("describe('shop', ()", ...sells(...STEPS)), ...over("describe('desk', ()", ...sells('counts(1);')), PLAIN],
    since: [[[...over("describe('shop', ()", ...sells(...STEPS)), PLAIN], 'Item: b']], now: [PLAIN, ...BACK] }, [2]],
  ['one another item gave other quotes for a while', { start: [...over("test('the shop\\'s till', ()", ...STEPS), PLAIN],
    since: [[[...over('test("the shop\'s till", ()', ...STEPS), PLAIN], 'Item: b'], [[...over("test('the shop\\'s till', ()", ...STEPS), PLAIN], 'Item: b']], now: [PLAIN, ...BACK] }, [2]],
  ['one of a title that is no literal', { start: [...over('test(`sells ${one}`, ()', ...STEPS), PLAIN], since: [[[PLAIN], 'Item: b']], now: [PLAIN, ...BACK] }, [2]],
];

/** What takes a live test out or gives it another name and mutes nothing. */
const SOUND = [
  ['one more step', { now: [...two(...STEPS, 'counts(1);'), PLAIN, ...BACK] }],
  ['one more step, though what is put back has its steps', { now: [...two(...STEPS, 'counts(1);'), PLAIN, ...back('settle();', ...STEPS)] }],
  ['a group around it', within(["describe('till', () => {"], ['});'])],
  ['the if it stood in', within(['if (till) {'], ['}'], { start: ['if (till) {', ...sells(...STEPS), '}', PLAIN] })],
  ['the conditions it had', { start: [...sells('for (const till of tills) {', ...STEPS, '}'), PLAIN], now: [...two('for (const till of tills) {', ...NEXT, '}', 'closes(shop);'), PLAIN, ...BACK] }],
  ['the way out it had', { start: [...sells('if (!till) return;', ...STEPS), PLAIN], now: [...two('if (!till) return;', ...NEXT), PLAIN, ...BACK] }],
  ['the wrapper it had', { start: [...over("dutch('sells', ()", ...STEPS), PLAIN], now: [...over("dutch('sells two', ()", ...NEXT), PLAIN, ...BACK] }],
  ['a step over more lines', { start: [...sells('opens(shop, one);', 'sells(one);', 'waits(1);'), PLAIN], now: [...two('opens(', '  shop,', '  one,', ');', 'sells(one);', 'waits(2);'), PLAIN, ...BACK] }],
  ['a step on one line that had more', { start: [...sells('opens(', '  shop,', '  one,', ');', 'sells(one);', 'waits(1);'), PLAIN], now: [...two('opens(shop, one);', 'sells(one);', 'waits(2);'), PLAIN, ...back('opens(desk);')] }],
  ['a step within another', { now: [...two(...LESS, 'expect(await waits(1)).toBe(2);'), PLAIN, ...BACK] }],
  ['a step in a helper of another file that it alone calls', { now: { [JS]: [...two(...LESS, 'dutch();'), PLAIN, ...back('if (till) settle();')], [HELP]: helper('if (till) {', '  waits(1);', '}') } }],
  ['a step in a helper of its own file, beside the one put back', { main: { [JS]: MAIN, [OTHER]: [PLAIN] }, start: { [JS]: [PLAIN], [OTHER]: START },
    now: { [JS]: [PLAIN, ...BACK], [OTHER]: ['const later = () => { waits(1); };', ...two(...LESS, 'later();'), PLAIN] } }],
  ['a step in a helper of another test file, which none under a skip calls', { now: { [JS]: [...two(...LESS), PLAIN, ...BACK], [OTHER]: ["const test = require('node:test');", 'const dutch = () => { waits(1); };', "test('new', () => { dutch(); });", "test('newer', { skip: OFF }, () => { plain(); });"] } }],
  ['the steps of another beside its own', { start: [...sells(...STEPS), ...over("test('sells more', ()", 'opens(shop);', 'sells(two);', 'waits(1);'), PLAIN], now: [...two(...STEPS, 'sells(two);'), PLAIN, ...back('opens(shop);', 'settle();')] }],
  ['a file whose name has a space and an accent', { main: { 'web/caf\u00e9 till.test.js': MAIN }, start: { 'web/caf\u00e9 till.test.js': START }, now: { 'web/caf\u00e9 till.test.js': [...two(...NEXT), PLAIN, ...BACK] } }],
  ['other line ends', { main: { [JS]: crlf(MAIN) }, start: { [JS]: crlf(START) }, now: { [JS]: crlf([...two(...NEXT), PLAIN, ...BACK]) } }],
  ['a commit of this item', { since: [[[...two(...NEXT), PLAIN], 'Item: a']], now: [...two(...NEXT), PLAIN, ...BACK] }],
  ['a commit of this item before it took the old one out', { since: [[[...START, ...two(...NEXT)], 'Item: a']], now: [PLAIN, ...two(...NEXT), ...BACK] }],
  ['a commit of another item', { since: [[[...two(...NEXT), PLAIN], 'Item: b']], now: [...two(...NEXT), PLAIN, ...BACK] }],
  ['a commit of nobody', { since: [[[...two(...NEXT), PLAIN]]], now: [...two(...NEXT), PLAIN, ...BACK] }],
  ['a commit of this item, with a landing cut from it since', { since: [[[...two(...NEXT), PLAIN], 'Item: a']], landing: [...two(...NEXT), PLAIN, LATER], now: [...two(...NEXT), PLAIN, LATER, ...BACK] }],
  ['a commit of this item, with a fold since', { main2: [...MAIN, LATER], since: [[[...two(...NEXT), PLAIN], 'Item: a']], now: [...two(...NEXT), PLAIN, LATER, ...BACK] }],
  ['nothing, taken out by two other items', { since: [[[PLAIN], 'Item: b', 'Item: c']], now: [PLAIN, ...BACK] }],
  ['nothing, though another title begins with its own', { since: [[[...two('counts(4);'), PLAIN], 'Item: b']], now: [...two('counts(4);'), PLAIN, ...BACK] }],
  ['nothing, by a title with a quote in it', { start: [...over("test('the shop\\'s till', ()", ...STEPS), PLAIN], since: [[[PLAIN], 'Item: b']], now: [PLAIN, ...BACK] }],
  ['nothing, taken out by another item in a file with a space and an accent', { main: { 'web/caf\u00e9 till.test.js': MAIN }, start: { 'web/caf\u00e9 till.test.js': START }, since: [[{ 'web/caf\u00e9 till.test.js': [PLAIN] }, 'Item: b']], now: { 'web/caf\u00e9 till.test.js': [PLAIN, ...BACK] } }],
  ['a step another item put under a guard as it took the test out', { since: [[{ [JS]: [PLAIN], [OTHER]: ["test('new', { skip: OFF }, () => { waits(1); });"] }, 'Item: b']],
    now: { [JS]: [PLAIN, ...BACK], [OTHER]: ["test('new', { skip: OFF }, () => { waits(1); });"] } }],
  ['a helper another item gave it, in a file beside the one put back', { main: { [JS]: MAIN, [OTHER]: [PLAIN] }, start: { [JS]: [PLAIN], [OTHER]: START }, since: [[{ [JS]: [PLAIN], [OTHER]: ['const later = () => { waits(1); };', ...two('later();'), PLAIN] }, 'Item: b']],
    now: { [JS]: [PLAIN, ...BACK], [OTHER]: ['const later = () => { waits(1); };', ...two('later();', 'counts(1);'), PLAIN] } }],
];

const at = (on) => on.map((line) => `${JS}:${line}`);
for (const [what, one, on] of MUTED) test(`a live test that is gone is muted: ${what}`, () => assert.deepEqual(off(one), at(on)));
for (const [what, one] of SOUND) test(`a live test that is gone went elsewhere: ${what}`, () => assert.deepEqual(off(one), []));
