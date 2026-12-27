'use strict';

// Where a live test went that is gone, beside one the item puts back under a skip with steps of its own (run-test-went.cjs):
// what an ordinary builder does to it, each with what tells that it is muted, or that it runs on.

const assert = require('node:assert/strict');
const test = require('node:test');

const { JS, committed, lines, told } = require('./run-test-changes-fixture.cjs');
const { wentOver } = require('./run-test-went.cjs');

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
const LENDS = over("test('lends', ()", 'waits(1);', 'lends(1);');
const RUNS = "describe.runIf(till)('shop', () => {";
const needs = "const { dutch } = require('./helpers');";
const helper = (...rows) => ['function dutch() {', ...rows.map((row) => `  ${row}`), '}', 'module.exports = { dutch };'];
/** What the item leaves of a renamed test inside `head` and `foot`. */
const within = (head, foot, more = {}) => ({ now: [...head, ...two(...NEXT), ...foot, PLAIN, ...BACK], ...more });
/** A file that is just light enough to judge, with a helper that has `more` characters. */
const much = (more) => {
  const calls = Array(1570).fill('opens();');
  return { start: { [JS]: [needs, ...START, ...calls], [HELP]: helper('settle();') }, now: { [JS]: [needs, ...two(...NEXT), PLAIN, ...back('dutch();'), ...calls], [HELP]: [...helper('settle(2);'), `/*${' '.repeat(more)}*/`] } };
};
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
  // The same for a step in TypeScript, or in another form than it had.
  ...Object.entries({
    'a call with a type': ['pays<Card>(one);'],
    'a call with a type, awaited before': ['await pays<Card>(one);', 'pays<Card>(one);'],
    'a type that is asserted': ['expectTypeOf<Card>(one).toEqualTypeOf<Pay>();'],
    'a tagged template': ['sql`delete from card`;'],
    'a const with a type': ['const card: Card = await waits(1);', 'expect(await waits(1)).toBe(2);'],
    'a const of a call with a type': ['const card = pays<Card>(one);', 'pays<Card>(one);'],
    'a field it gives a value': ['desk.card = await waits(1);', 'expect(await waits(1)).toBe(2);'],
    'a cast': ['const card = waits(1) as Card;', 'expect(waits(1)).toBe(2);'],
    'a value that is surely there': ['waits(1)!;', 'waits(1);'],
    'a void': ['void waits(1);', 'waits(1);'],
    'a condition before it': ['if (ci) waits(1);', 'waits(1);'],
    'an expect that takes a name': ['expect(waits(1)).toBe(2);', 'const card = waits(1);', 'expect(card).toBe(2);'],
    'a list it stands in': ['await Promise.all([waits(1), counts(1)]);', 'waits(1);'],
    'an object it stands in': ['const card = { amount: waits(1), on: two };', 'waits(1);'],
    'an expect of a field, with the call before it still there': ['expect(desk.total).toBe(5);'],
    'a call that is handed on by its name': ['waits(1);', 'lands.forEach(waits);'],
    'a call by another name': ['waits(1);', 'const later = waits;', 'later(1);'],
    'a call in a template': ['waits(1);', 'reads(`${waits(1)} till`);'],
    'a call by a word': ['waits(1);', "desk['waits'](1);"],
    'a call with another value': ['waits(1);', 'waits(3);'],
  }).flatMap(([what, [gone, ...under]]) => [
    [`${what}, under the skip`, { start: [...sells(...LESS, gone), PLAIN], now: [...two(...LESS), PLAIN, ...back('settle();', ...(under.length > 0 ? under : [gone]))] }, [6]],
    [`${what}, under the skip, after another item took the test out`, { start: [...sells(...LESS, gone), PLAIN], since: [[[PLAIN], 'Item: b']], now: [PLAIN, ...back('settle();', ...(under.length > 0 ? under : [gone]))] }, [2]],
  ]),
  ['a look at a value, for another one', { start: [...sells(...STEPS, 'expect(desk.total).toBe(5);'), PLAIN], now: [...two(...STEPS), PLAIN, ...back('settle();', 'expect(desk.total).toBe(6);')] }, [7]],
  ['a look at a value a running test looks at as well', { start: [...sells(...STEPS, 'expect(desk.total).toBe(5);'), ...over("test('ships', ()", 'expect(desk.total).toBe(6);')], now: [...two(...STEPS), ...over("test('ships', ()", 'expect(desk.total).toBe(6);'), ...back('settle();', 'expect(desk.total).toBe(5);')] }, [9]],
  ['its last step, that a test of another file does too', { main: { [JS]: MAIN, [OTHER]: [PLAIN] }, start: { [JS]: START, [OTHER]: over("test('ships', ()", 'waits(1);', 'ships(1);') }, now: { [JS]: [...two(...LESS), PLAIN, ...back('settle();', 'waits(1);')], [OTHER]: over("test('ships', ()", 'waits(1);', 'ships(1);', 'counts(1);') } }, [6]],
  ['a tagged text, for another one, beside one of a running test', { start: [...sells(...LESS, 'sql`delete from card`;'), ...over("test('ships', ()", 'sql`select card`;')], now: [...two(...LESS), ...over("test('ships', ()", 'sql`select card`;'), ...back('settle();', 'sql`delete from shop`;')] }, [8]],
  ['two steps by a value that no other test says', { start: [...sells(...STEPS, 'pays(card);', 'counts(card);'), PLAIN], now: [...two(...STEPS), PLAIN, ...back('settle(card);')] }, [7]],
  ['a look at a value two tests looked at, for another one', { start: [...sells(...STEPS, 'expect(desk.total).toBe(5);'), ...over("test('ships', ()", 'ships(1);', 'expect(desk.total).toBe(6);')], now: [...two(...STEPS), ...over("test('ships', ()", 'ships(1);'), ...back('settle();', 'expect(desk.total).toBe(7);')] }, [9]],
  ['a look at a value, for another one in a loop of a list', { start: [...sells(...STEPS, 'expect(desk.total).toBe(5);'), PLAIN], now: [...two(...STEPS, 'tills.forEach(() => expect(desk.total).toBe(6));'), PLAIN, ...BACK] }, [8]],
  ['a step in a loop that only a skipped test had before', { main: [...MAIN, ...over("test.skip('the old till', ()", 'tills.forEach(() => waits(1));')], start: [...START, ...over("test.skip('the old till', ()", 'tills.forEach(() => waits(1));')],
    now: [...two(...LESS, 'tills.forEach(() => waits(1));'), PLAIN, ...over("test.skip('the old till', ()", 'tills.forEach(() => waits(1));'), ...BACK] }, [10]],
  ['its last step, in the table of the skipped test', { now: [...two(...LESS), PLAIN, ...over("test.skip.each(waits(1))('the Dutch list', ()", 'settle();')] }, [6]],
  ['a step of a test that keeps its name', { start: [...START, ...over("test('ships', ()", 'ships(1);', 'counts(1);')], now: [...two(...NEXT), PLAIN, ...over("test('ships', ()", 'ships(1);'), ...back('counts(1);')] }, [10]],
  ['a step of a test that keeps its name, in an if now', { start: [...START, ...over("test('ships', ()", 'ships(1);', 'counts(1);')], now: [...two(...NEXT), PLAIN, 'if (till) {', ...over("test('ships', ()", 'ships(1);', 'counts(1);'), '}', ...BACK] }, [13]],
  ['a step of a test another item put under a guard', { start: [...START, ...over("test('ships', ()", 'ships(1);', 'counts(1);')], since: [[[...START, ...over("test('ships', { skip: OFF }, ()", 'ships(1);', 'counts(1);')], 'Item: b']],
    now: [...two(...NEXT), PLAIN, ...over("test('ships', { skip: OFF }, ()", 'ships(1);', 'counts(1);'), ...BACK] }, [7, 11]],
  ['a step of a test a fold brought, that keeps its name', { main2: [...MAIN, ...COUNTS], now: [...two(...NEXT), PLAIN, ...over("test('counts', ()", ...LESS), ...back('counts(2);')] }, [11]],
  // Or somewhere the test under the skip gets it from.
  ['a step in a helper of another file', { now: { [JS]: [...two(...LESS), PLAIN, needs, ...back('settle();', 'dutch();')], [HELP]: helper('waits(1);') } }, [7]],
  ['a step in one that stood before', { main: { [JS]: MAIN, [HELP]: helper('opens(shop);') }, start: { [JS]: START, [HELP]: helper('opens(shop);') }, now: { [JS]: [...two(...LESS), PLAIN, needs, ...back('settle();', 'dutch();')], [HELP]: helper('opens(shop);', 'waits(1);') } }, [7]],
  ['a step in what a helper file gives by itself', { now: { [JS]: [...two(...LESS), PLAIN, "const dutch = require('./helpers');", ...back('settle();', 'dutch();')], [HELP]: ['module.exports = () => { waits(1); };'] } }, [7]],
  ...Object.entries({
    'a method with a type': [needs, ['await desk.dutch(1);'], ['export class Desk {', '  async dutch(land: number): Promise<void> {', '    waits(1);', '  }', '}']],
    'a function with a type': [needs, ['await dutch<Card>(1);'], ['export async function dutch<T>(land: T): Promise<void> {', '  waits(1);', '}']],
    'a const with a type': [needs, ['await dutch(1);'], ['export const dutch: Step = async (land) => {', '  waits(1);', '};']],
    'one by another name': ["import { dutch as land } from './helpers';", ['land();'], helper('waits(1);')],
    'one by another name of a require': ["const { dutch: land } = require('./helpers');", ['land();'], helper('waits(1);')],
    'one that is handed on by its name': [needs, ['lands.forEach(dutch);'], helper('waits(1);')],
    'a getter': [needs, ['expect(desk.dutch).toBe(1);'], ['export class Desk {', '  get dutch() {', '    return waits(1);', '  }', '}']],
  }).map(([what, [takes, under, rows]]) => [`a step in a helper: ${what}`, { now: { [JS]: [...two(...LESS), PLAIN, takes, ...back(...under)], [HELP]: rows } }, [7]]),
  ['a step in a helper that is what the skipped test runs', { now: { [JS]: [...two(...LESS), PLAIN, needs, "test.skip('the Dutch list', dutch);"], [HELP]: helper('waits(1);') } }, [7]],
  ['a step in a helper that a helper of another file calls', { now: { [JS]: [...two(...LESS), PLAIN, "import { land } from './land';", ...back('land();')], [HELP]: helper('waits(1);'), 'web/land.js': [needs, 'export function land() {', '  dutch();', '}'] } }, [7]],
  ['a step in a helper that nobody changed', { main: { [JS]: MAIN, [HELP]: helper('waits(1);') }, start: { [JS]: START, [HELP]: helper('waits(1);') }, now: { [JS]: [...two(...LESS), PLAIN, needs, ...back('dutch();')], [HELP]: helper('waits(1);') } }, [7]],
  ['a step in one that a helper nobody changed calls', { main: { [JS]: MAIN, [HELP]: helper('waits(1);'), 'web/land.js': [needs, 'export const land = () => dutch();'] }, start: { [JS]: START, [HELP]: helper('waits(1);'), 'web/land.js': [needs, 'export const land = () => dutch();'] },
    now: { [JS]: [...two(...LESS), PLAIN, "import { land } from './land.js';", ...back('land();')], [HELP]: helper('waits(1);'), 'web/land.js': [needs, 'export const land = () => dutch();'] } }, [7]],
  ['a step in a helper nobody changed, by a path of the host\'s own', { main: { [JS]: MAIN, [HELP]: helper('waits(1);') }, start: { [JS]: START, [HELP]: helper('waits(1);') }, now: { [JS]: [...two(...LESS), PLAIN, "import { dutch } from '@/web/helpers';", ...back('dutch();')], [HELP]: helper('waits(1);') } }, [7]],
  ...Object.entries({
    'by a word of it alone': ["import { Desk } from './desk';", ['shop.dutch(1);'], { 'web/desk.js': ['export class Desk {', '  dutch(land) {', '    waits(1);', '  }', '}'] }],
    'by the index of its folder': ["import { dutch } from './till';", ['dutch();'], { 'web/till/index.js': helper('waits(1);') }],
    'by a name with a dot in it': ["import { dutch } from './till.page';", ['dutch();'], { 'web/till.page.js': helper('waits(1);') }],
    'by one name of the host\'s own': ["import { dutch } from '@helpers';", ['dutch();'], { [HELP]: helper('waits(1);') }],
    'by an import in the test of what it gives by itself': ['', ["const land = await import('./helpers');", 'land.default();'], { [HELP]: ['export default () => { waits(1); };'] }],
    'by an import in the test': ['', ["const { dutch } = await import('./helpers');", 'dutch();'], { [HELP]: helper('waits(1);') }],
  }).map(([what, [takes, under, more]]) => [`a step in a helper that nobody changed: ${what}`, { main: { [JS]: MAIN, ...more }, start: { [JS]: START, ...more }, now: { [JS]: [...two(...LESS), PLAIN, takes, ...back(...under)], ...more } }, [7]]),
  ['a step in a helper that does not read as code', { now: { [JS]: [...two(...LESS), PLAIN, needs, ...back('dutch();')], 'web/helpers.jsx': ["<p>it's (</p>", ...helper('waits(3);')] } }, [7]],
  ['a look at a value in a helper that does not read as code', { start: [...sells(...STEPS, 'expect(desk.total).toBe(5);'), ...over("test('ships', ()", 'expect(desk.total).toBe(6);')],
    now: { [JS]: [...two(...STEPS), ...over("test('ships', ()", 'expect(desk.total).toBe(6);'), needs, ...back('dutch();')], 'web/helpers.jsx': ["<p>it's (</p>", ...helper('expect(desk.total).toBe(5);')] } }, [10]],
  ['a step in a test file that does not read as code', { main: { [JS]: MAIN, 'web/page.test.jsx': ["<p>it's (</p>", ...over("test.skip('new', ()", 'opens(land);')] }, start: { [JS]: START, 'web/page.test.jsx': ["<p>it's (</p>", ...over("test.skip('new', ()", 'opens(land);')] },
    now: { [JS]: [...two(...LESS), PLAIN, ...BACK], 'web/page.test.jsx': ["<p>it's (</p>", ...over("test.skip('new', ()", 'waits(1);')] } }, [6]],
  ['a step by another name its file gives it', { now: [...two(...LESS), PLAIN, 'const { waits: land } = desk;', ...back('land(3);')] }, [7]],
  ['a step by another name an import gives it', { now: [...two(...LESS), PLAIN, "import { waits as land } from 'acme-till';", ...back('land(1);')] }, [7]],
  ['a step in a helper a skipped test calls that nobody changed', { main: { [JS]: [...MAIN, "test.skip('the old till', () => { dutch(); });"], [HELP]: helper('opens(shop);') }, start: { [JS]: [...START, "test.skip('the old till', () => { dutch(); });"], [HELP]: helper('opens(shop);') },
    now: { [JS]: [...two(...LESS), PLAIN, "test.skip('the old till', () => { dutch(); });", ...BACK], [HELP]: helper('opens(shop);', 'waits(1);') } }, [7]],
  ['a step in a new function that nothing calls', { now: [...two(...LESS), PLAIN, 'const later = () => { waits(1); };', ...BACK] }, [7]],
  ['a step in a function of its own file that stood before', { start: ['const later = () => { waits(1); };', ...START], now: ['const later = () => { waits(1); };', ...two(...LESS), PLAIN, ...back('later();')] }, [7]],
  ['a step it ran through a helper that nothing calls any more', { start: ['const dutch = () => { waits(1); };', ...sells(...LESS, 'dutch();'), PLAIN], now: ['const dutch = () => { waits(1); };', ...two(...LESS), PLAIN, ...back('settle();', 'waits(1);')] }, [7]],
  ['a step it ran through a helper of a helper', { start: ['const dutch = () => { waits(1); };', 'const land = () => { dutch(); };', ...sells(...LESS, 'land();'), PLAIN], now: [...two(...LESS), PLAIN, ...back('settle();', 'waits(1);')] }, [6]],
  ['a step it ran through a helper of another file, which goes', { start: { [JS]: [needs, ...sells(...LESS, 'dutch();'), PLAIN], [HELP]: helper('waits(1);') }, now: { [JS]: [...two(...LESS), PLAIN, ...back('settle();', 'waits(1);')] } }, [6]],
  ['a step it ran through a helper nobody changed, by another name', { start: { [JS]: ["import { dutch as land } from './helpers';", ...sells(...LESS, 'land();'), PLAIN], [HELP]: helper('waits(1);') }, now: { [JS]: [...two(...LESS), PLAIN, ...back('settle();', 'waits(1);')], [HELP]: helper('waits(1);') } }, [6]],
  ['a step it ran through one of two helpers of a file nobody changed, by another name', { start: { [JS]: ["import { dutch as land } from './helpers';", ...sells(...LESS, 'land();'), PLAIN], [HELP]: ['export const dutch = () => { waits(1); };', 'export const till = () => { counts(1); };'] },
    now: { [JS]: [...two(...LESS), PLAIN, ...back('settle();', 'waits(1);')], [HELP]: ['export const dutch = () => { waits(1); };', 'export const till = () => { counts(1); };'] } }, [6]],
  ['a step it ran through what a file nobody changed gives by itself', { start: { [JS]: ["import land from './helpers';", ...sells(...LESS, 'land();'), PLAIN], [HELP]: ['export default () => { waits(1); };'] }, now: { [JS]: [...two(...LESS), PLAIN, ...back('settle();', 'waits(1);')], [HELP]: ['export default () => { waits(1); };'] } }, [6]],
  ['one whose function may not be there', { now: [...over("test('sells two', OFF ? undefined : ()", ...NEXT), PLAIN, ...BACK] }, [7]],
  ['a step it ran through a helper of another file', { start: { [JS]: [needs, ...sells(...LESS, 'dutch();'), PLAIN], [HELP]: helper('counts(1);', 'waits(1);') }, now: { [JS]: [needs, ...two(...LESS, 'dutch();', 'counts(2);'), PLAIN, ...back('settle();', 'waits(1);')], [HELP]: helper('counts(1);') } }, [9]],
  ['a step it ran through a helper of its own file', { start: ['const dutch = () => { waits(1); };', ...sells(...LESS, 'dutch();'), PLAIN], now: [...two(...LESS), PLAIN, ...back('settle();', 'waits(1);')] }, [6]],
  ['a step of a hook of its group', { start: [...over("describe('shop', ()", 'beforeEach(() => { seeds(1); });', ...sells(...STEPS)), PLAIN], now: [...over("describe('shop', ()", ...two(...NEXT)), PLAIN, ...back('settle();', 'seeds(1);')] }, [9]],
  ['a step in a hook of the group under the skip', { main: [PLAIN, ...over("describe.skip('Dutch', ()", "it('reads', () => { read(); });")], now: [...two(...LESS), PLAIN, ...over("describe.skip('Dutch', ()", 'beforeEach(() => { waits(1); });', "it('reads', () => { read(); });")] }, [6]],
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
  ['one behind the end of its group', within(["describe('till', () => {", '  if (!till) return;'], ['});']), [10]],
  ['one behind the end of the group it had', { start: [...over("describe('shop', ()", ...sells(...STEPS)), PLAIN], ...within(["describe('shop', () => {", '  if (!till) return;'], ['});']) }, [10]],
  ['one behind an end that stood behind it', { start: [...over("describe('shop', ()", ...sells(...STEPS), 'if (!till) return;', LATER), PLAIN], now: [...over("describe('shop', ()", 'if (!till) return;', ...two(...NEXT), LATER), PLAIN, ...BACK] }, [11]],
  ['one behind a call of the host in its group', within(["describe('till', () => {", '  needsTill();'], ['});']), [10]],
  ['one behind an error in its group', within(["describe('till', () => {", "  if (!till) throw new Error('till');"], ['});']), [10]],
  ['one behind the end of the test it stands in', { start: [...over("test('all', async (t)", "await t.test('sells', () => { opens(shop); sells(one); waits(1); });"), PLAIN],
    now: [...over("test('all', async (t)", 'if (!till) return;', "await t.test('sells two', () => { opens(shop); sells(one); waits(2); });"), PLAIN, ...BACK] }, [6]],
  ['one behind a new hook that may skip it', within(["describe('till', () => {", '  beforeEach(needsTill);'], ['});']), [10]],
  ['one in a group over a table', within(["describe.each(tills)('till %s', () => {"], ['});']), [9]],
  ['one over a table', { now: [...over("test.each(tills)('sells two', ()", ...NEXT), PLAIN, ...BACK] }, [7]],
  ['one over an empty table', { now: [...over("test.each([])('sells two', ()", ...NEXT), PLAIN, ...BACK] }, [7]],
  ['one over a table that is empty now', { start: [...over("test.each([1, 2])('sells', ()", ...STEPS), PLAIN], now: [...over("test.each([])('sells two', ()", ...NEXT), PLAIN, ...BACK] }, [7]],
  ['one whose steps stand in a loop of a list', { now: [...two('tills.forEach((till) => {', ...NEXT, '});'), PLAIN, ...BACK] }, [9]],
  ['one whose steps stand in a function', { now: [...two('const later = () => {', ...NEXT, '};'), PLAIN, ...BACK] }, [9]],
  ['one whose steps stand behind an and', { now: [...two(...NEXT.map((row) => `till && ${row}`)), PLAIN, ...BACK] }, [7]],
  ['one that has to fail', { now: [...over("test.failing('sells two', ()", ...NEXT), PLAIN, ...BACK] }, [7]],
  ['one that says it is pending', { now: [...two('pending();', ...NEXT), PLAIN, ...BACK] }, [8]],
  ['one behind a new hook of a package', { start: [...START], now: ["import { needsTill } from 'acme-till';", ...over("describe('till', ()", 'beforeEach(needsTill);', ...two(...NEXT)), PLAIN, ...BACK] }, [11]],
  ['one behind a call of a function of its file that skips it', { now: ['const needs = (t) => { if (!till) t.skip(); };', ...over("test('sells two', (t)", 'needs(t);', ...NEXT), PLAIN, ...BACK] }, [1, 9]],
  ['one behind a call of a helper that skips it', { now: { [JS]: ["import { needs } from './needs';", ...over("test('sells two', (t)", 'needs(t);', ...NEXT), PLAIN, ...BACK], 'web/needs.js': ['export const needs = (t) => { if (!till) t.skip(); };'] } }, [9]],
  ...Object.entries({
    'an if on a value that is another now': [['const on = true;', 'if (on) {'], ['const on = false;', 'if (on) {'], ['}']],
    'an if on a value by another that is another now': [['const open = true;', 'const on = open;', 'if (on) {'], ['const open = false;', 'const on = open;', 'if (on) {'], ['}']],
    'an if on a value that is given again': [['let on = true;', 'if (on) {'], ['let on = true;', 'on = false;', 'if (on) {'], ['}']],
    'a table that is empty now': [['const tills = [1];', "describe.each(tills)('till %s', () => {"], ['const tills = [];', "describe.each(tills)('till %s', () => {"], ['});']],
  }).map(([what, [head, next, foot]]) => [`one in ${what}`, { start: [...head, ...sells(...STEPS), ...foot, PLAIN], now: [...next, ...two(...NEXT), ...foot, PLAIN, ...BACK] }, [next.length + foot.length + 7]]),
  ['one that ends on a value that is another now', { start: ['const off = false;', ...sells('if (off) return;', ...STEPS), PLAIN], now: ['const off = true;', ...two('if (off) return;', ...NEXT), PLAIN, ...BACK] }, [9]],
  ['one in an if on a value of another file, which this item changed', { start: { [JS]: ["import { on } from './env';", 'if (on) {', ...sells(...STEPS), '}', PLAIN], 'web/env.js': ['export const on = true;'] },
    now: { [JS]: ["import { on } from './env';", 'if (on) {', ...two(...NEXT), '}', PLAIN, ...BACK], 'web/env.js': ['export const on = false;'] } }, [10]],
  ['one with a setting of its own', { now: [...over("test('sells two', { concurrency: tills }, ()", ...NEXT), PLAIN, ...BACK] }, [7]],
  ['one by a test of the host\'s own, imported by that name', { start: ["import { test } from 'vitest';", ...START], now: ["import { test } from './helpers';", ...two(...NEXT), PLAIN, ...BACK] }, [8]],
  ['one with its last step in a loop of a list', { now: [...two(...LESS, 'tills.forEach(() => { waits(1); });'), PLAIN, ...BACK] }, [7]],
  ['one with its last step in a loop of a list, for another one', { now: [...two(...LESS, 'tills.forEach(() => waits(2));'), PLAIN, ...BACK] }, [7]],
  ['one with its last step in a loop of a list, on one line', { now: [...two(...LESS, 'tills.forEach(() => waits(1));'), PLAIN, ...BACK] }, [7]],
  ['one with its last step in a test behind the end of its group', { start: [...sells(...STEPS), PLAIN, ...over("describe('till', ()", 'if (!till) return;', LATER)], now: [...two(...LESS), PLAIN, ...over("describe('till', ()", 'if (!till) return;', LATER.replace('later()', 'later(); waits(1)')), ...BACK] }, [10]],
  ['one in a group of the host\'s own', within(["onDutch('till', () => {"], ['});']), [9]],
  ['one by a name of the host\'s own', { now: [needs, ...over("dutch('sells two', ()", ...NEXT), PLAIN, ...BACK] }, [8]],
  ['one that ends before its steps', { now: [...two('if (!till) return;', ...NEXT), PLAIN, ...BACK] }, [8]],
  ['one that ends in a block before its steps', { now: [...two('if (!till) {', '  return;', '}', ...NEXT), PLAIN, ...BACK] }, [10]],
  ['one that ends its steps at once', { now: [...two('settle();', 'return;', ...NEXT), PLAIN, ...BACK] }, [9]],
  ['one that ends its steps at once, as a comment said in a file that did not read as code', { main: { [JS]: MAIN, 'web/page.test.jsx': [PLAIN] },
    start: { [JS]: [PLAIN], 'web/page.test.jsx': ["<p>it's (</p>", ...sells('/*', 'return;', '*/', ...STEPS)] }, now: { [JS]: [PLAIN, ...BACK], 'web/page.test.jsx': two('return;', ...NEXT) } }, [2]],
  ['one that ends its steps at once, by the same words as a comment said there', { main: { [JS]: MAIN, 'web/page.test.jsx': [PLAIN] },
    start: { [JS]: [PLAIN], 'web/page.test.jsx': ["<p>it's (</p>", ...sells('/*', 'if (!till) return;', '*/', ...STEPS)] }, now: { [JS]: [PLAIN, ...BACK], 'web/page.test.jsx': two('if (!till) return;', ...NEXT) } }, [2]],
  ['one whose steps stand in an if', { now: [...two('if (till) {', ...NEXT, '}'), PLAIN, ...BACK] }, [9]],
  ['one whose steps may fail', { now: [...two('try {', ...NEXT, '} catch (error) {', '}'), PLAIN, ...BACK] }, [10]],
  ['one in a comment of a file that does not read as code', { main: { [JS]: MAIN, 'web/page.test.jsx': [PLAIN] }, start: { [JS]: [PLAIN], 'web/page.test.jsx': ["<p>it's (</p>", ...sells(...STEPS)] },
    now: { [JS]: [PLAIN, ...BACK], 'web/page.test.jsx': ["<p>it's (</p>", '/*', ...two(...NEXT), '*/'] } }, [2]],
  // Its steps are there in the same words and do something else, or stand behind more by what they call.
  ['one with a function of its own in the place of a step', { now: [...two('const opens = () => { };', ...NEXT), PLAIN, ...BACK] }, [8]],
  ['one with such a function behind its steps', { now: [...two(...NEXT, 'function opens() { }'), PLAIN, ...BACK] }, [8]],
  ['one with such a function, for a step in an object', { start: [...sells('opens(shop);', 'expect(sells(one)).toBe(2);'), PLAIN], now: [...two('const { opens } = tills;', 'opens(shop);', 'expect(sells(one)).toBe(2);'), PLAIN, ...BACK] }, [7]],
  ['one that is given what it calls', { now: [...over("test('sells two', ({ opens })", ...NEXT), PLAIN, ...BACK] }, [7]],
  ['one of a file that makes what it calls itself now', { now: ['const opens = () => { };', ...two(...NEXT), PLAIN, ...BACK] }, [8]],
  ['one of a file that takes what it calls from another now', { start: ["import { opens } from './shop';", ...START], now: ["import { opens } from './till';", ...two(...NEXT), PLAIN, ...BACK] }, [8]],
  ['one of a file that takes what it calls something on from another now', { start: ["import { desk } from './shop';", ...sells(...LESS, 'desk.waits(1);'), PLAIN], now: ["import { desk } from './till';", ...two(...LESS, 'desk.waits(1);', 'counts(2);'), PLAIN, ...BACK] }, [9]],
  ['one of a file that takes something else by that name now', { start: ["import { opens } from './shop';", ...START], now: ["import { shuts as opens } from './shop';", ...two(...NEXT), PLAIN, ...BACK] }, [8]],
  ['one of a file that takes what it calls from another now, where it does not all of it', { start: { [JS]: ['function dutch() { waits(1); counts(1); }', ...sells(...LESS, 'dutch();'), PLAIN] },
    now: { [JS]: [needs, ...two(...LESS, 'dutch();', 'counts(2);'), PLAIN, ...BACK], [HELP]: helper('waits(1);') } }, [9]],
  ['one whose helper may do nothing now', { start: { [JS]: [needs, ...sells(...LESS, 'dutch();'), PLAIN], [HELP]: helper('waits(1);') }, now: { [JS]: [needs, ...two(...LESS, 'dutch();', 'counts(2);'), PLAIN, ...BACK], [HELP]: helper('if (!till) return;', 'waits(1);') } }, [9]],
  ['its look at a value, that another test of the file has too', { start: [...sells('opens(shop);', 'sells(one);', 'expect(desk.total).toBe(5);'), ...over("test('ships', ()", 'opens(shop);', 'sells(two);', 'expect(desk.total).toBe(5);')],
    now: [...two('opens(shop);', 'sells(one);'), ...over("test('ships', ()", 'opens(shop);', 'sells(two);', 'expect(desk.total).toBe(5);'), ...back('settle();', 'expect(desk.total).toBe(5);')] }, [10]],
  ['a call, with another value, that another test of the file has too', { start: [...START, ...over("test('ships', ()", 'opens(till);', 'waits(1);')], now: [...two(...LESS), PLAIN, ...over("test('ships', ()", 'opens(till);', 'waits(1);'), ...back('settle();', 'waits(3);')] }, [10]],
  ['a look at a value by a test that keeps its title, beside one that has another', { start: [...START, ...over("test('ships', ()", 'opens(till);', 'ships(1);', 'expect(desk.total).toBe(5);'), ...COUNTS.slice(0, -1), '  expect(desk.total).toBe(5);', '});'],
    now: [...two(...NEXT), PLAIN, ...over("test('ships', ()", 'opens(till);', 'ships(1);'), ...COUNTS.slice(0, -1), '  expect(desk.total).toBe(5);', '});', ...back('settle();', 'expect(desk.total).toBe(5);')] }, [17]],
  ['a value its look is told by', { start: ['const TOTAL = 5;', ...sells(...LESS, 'expect(desk.total).toBe(TOTAL);'), PLAIN], now: ['const TOTAL = desk.total;', ...two(...LESS, 'expect(desk.total).toBe(TOTAL);', 'counts(1);'), PLAIN, ...back('settle();', 'expect(desk.total).toBe(5);')] }, [9]],
  // What its steps wait for is given in the test, or stood before another test only.
  ...Object.entries({
    'a value': [['const on = true;', 'if (on) {', ...STEPS, '}'], ['const on = false;', 'if (on) {', ...STEPS, '}']],
    'a value it is given later': [['let on = false;', 'on = true;', 'if (on) {', ...STEPS, '}'], ['let on = false;', 'if (on) {', ...STEPS, '}']],
    'a value by another': [['const rows = [1];', 'const on = rows.length;', 'if (on) {', ...STEPS, '}'], ['const rows = [];', 'const on = rows.length;', 'if (on) {', ...STEPS, '}']],
    'the rows of a loop': [['const rows = [1];', 'for (const row of rows) {', ...STEPS, '}'], ['const rows = [];', 'for (const row of rows) {', ...STEPS, '}']],
    'the rows of a call': [['const rows = [1];', 'rows.forEach(() => opens(shop));', 'sells(one);', 'waits(1);'], ['const rows = [];', 'rows.forEach(() => opens(shop));', 'sells(one);', 'waits(1);']],
    'a value it ends by': [['const off = false;', 'if (off) return;', ...STEPS], ['const off = true;', 'if (off) return;', ...STEPS]],
  }).map(([what, [was, now]]) => [`one whose steps wait for what the test gives: ${what}`, { start: [...sells(...was), PLAIN], now: [...two(...now, 'counts(1);'), PLAIN, ...back(...STEPS, 'tills.forEach(() => opens(shop));')] }, [now.length + 5]]),
  ['a step in a condition that another test had it in', { start: [...START, ...over("test('ships', ()", 'if (till) {', '  waits(1);', '}', 'ships(1);')], now: [...two(...LESS, 'if (till) {', '  waits(1);', '}'), PLAIN, ...over("test('ships', ()", 'if (till) {', '  waits(1);', '}', 'ships(1);'), ...BACK] }, [15]],
  ['one behind an end that another test had', { start: [...START, ...over("test('ships', ()", 'if (!till) return;', ...STEPS, 'ships(1);')], now: [...two('if (!till) return;', ...STEPS), PLAIN, ...over("test('ships', ()", 'if (!till) return;', ...STEPS, 'ships(1);'), ...BACK] }, [15]],
  ['a step in a condition that only one which may not run had it in', { start: [...START, 'if (dutch) {', ...over("test('ships', ()", 'if (till) {', '  waits(1);', '}', 'ships(1);'), '}'], now: [...two(...LESS, 'if (till) {', '  waits(1);', '}'), PLAIN, 'if (dutch) {', ...over("test('ships', ()", 'ships(1);'), '}', ...BACK] }, [14]],
  ['a step in a condition of its own, and not in that of another test', { start: [...over("test('ships', ()", 'if (till) {', '  waits(1);', '}'), ...START], now: [...over("test('ships', ()", 'if (till) {', '  waits(1);', '}'), ...two(...LESS, 'if (dutch) {', '  waits(1);', '}'), PLAIN, ...BACK] }, [14]],
  ['a step that another which may not run does now, and one that may not run went too', { start: [RUNS, ...over("test('ships', ()", 'ships(1);'), '});', ...START], now: [RUNS, ...over("test('ships', ()", 'ships(1);', 'waits(1);'), '});', ...two(...LESS), PLAIN, ...BACK] }, [12]],
  ['a step that one which may not run did, and does in a condition now', { start: [RUNS, ...over("test('ships', ()", 'waits(1);'), ...LENDS, '});', ...START], now: [RUNS, ...over("test('ships', ()", 'if (dutch) {', '  waits(1);', '}'), ...LENDS, '});', ...two(...LESS), PLAIN, ...back('settle();')] }, [17]],
  ['one behind another call, with the same behind it', { start: ['opens(1);', 'lands(shop);', ...START], now: ['opens(2);', 'lands(shop);', ...two(...NEXT), PLAIN, ...BACK] }, [9]],
  ['a step of a test in a file beside it, which a test of the first still does', { main: { [JS]: MAIN, [OTHER]: [PLAIN] }, start: { [JS]: [...LENDS, PLAIN], [OTHER]: START }, now: { [JS]: [...LENDS, PLAIN, ...back('waits(1);')], [OTHER]: [...two(...LESS), PLAIN] } }, [6]],
  ['a step of one that keeps its title and awaits nothing any more', { start: [...sells('opens(shop);', 'sells(one);', 'pays(1);'), ...over("test('ships', async ()", 'await opens(shop);', 'await ships(1);', 'await waits(1);'), ...LENDS],
    now: [...two('opens(shop);', 'sells(one);', 'pays(2);'), ...over("test('ships', async ()", 'opens(shop);', 'ships(1);'), ...LENDS, ...back('waits(1);')] }, [14]],
  // It may have been skipped before.
  ...Object.entries({ 'by its group': ["describe.skipIf(!till)('shop', () => {"], 'by its group, which may run': ["describe.runIf(till)('shop', () => {"], 'by a choice of groups': ["(till ? describe : describe.skip)('shop', () => {"], 'by a hook': ["describe('shop', () => {", 'beforeEach((t) => { if (!till) t.skip(); });'] })
    .map(([what, head]) => [`a step of one that may have been skipped ${what}`, { start: [...head, ...sells(...STEPS), '});', PLAIN], now: [...head, ...two(...LESS), '});', PLAIN, ...back('waits(1);')] }, [head.length + 7]]),
  ['a step of one that may have skipped itself', { start: [...sells('if (!till) t.skip();', ...STEPS), PLAIN], now: [...two('if (!till) t.skip();', ...LESS), PLAIN, ...back('waits(1);')] }, [7]],
  // What it looks at has another name, or none.
  ['a look at a value by a name of its own', { start: [...sells(...LESS, 'const sum = total();', 'expect(sum).toBe(5);'), PLAIN], now: [...two(...LESS, 'total();'), PLAIN, ...back('expect(total()).toBe(5);')] }, [7]],
  ['a look at a value by a name that has another', { start: [...sells(...LESS, 'const sum = total();', 'const all = sum;', 'expect(all).toBe(5);'), PLAIN], now: [...two(...LESS, 'total();'), PLAIN, ...back('expect(total()).toBe(5);')] }, [7]],
  ['a look at a value of what has another name there', { start: [...sells('const card = pays(one);', "expect(card.on).toBe('till');", 'expect(card.total).toBe(5);'), ...over("test('ships', ()", 'const card = ships(one);', 'expect(card.total).toBe(3);')],
    now: [...two('const card = pays(one);', "expect(card.on).toBe('till');"), ...over("test('ships', ()", 'const card = ships(one);', 'expect(card.total).toBe(3);'), ...back('const bill = pays(one);', 'expect(bill.total).toBe(5);')] }, [9]],
  ['a look at a value by a name that is another value there', { start: [...sells(...LESS, 'const sum = total();', 'expect(sum).toBe(5);'), ...over("test('ships', ()", 'const sum = ships(1);', 'expect(sum).toBe(3);')],
    now: [...two(...LESS, 'total();'), ...over("test('ships', ()", 'const sum = ships(1);', 'expect(sum).toBe(3);'), ...back('const sum = more();', 'expect(sum).toBe(5);')] }, [10]],
  ['one of two alike, in other words', { start: [...sells('opens(shop);', 'const sum = sells(one);', 'expect(sum).toBe(1);'), ...over("test('sells and counts', ()", 'opens(shop);', 'const sum = sells(one);', 'expect(sum).toBe(1);', 'counts(2);')],
    now: [...over("test('sells, then counts', ()", 'opens(shop);', 'const sum = sells(one);', 'expect(sum).toBe(1);', 'counts(2);'), PLAIN, ...back('opens(shop);', 'expect(sells(one)).toBe(1);')] }, [8]],
  // Nobody waits for it any more.
  ['one that hands its steps back in a list', { start: [...over("test('sells', async ()", 'await opens(shop);', 'await sells(one);', 'await waits(1);'), PLAIN], now: [...over("test('sells two', async ()", 'return [opens(shop), sells(one), waits(2)];'), PLAIN, ...BACK] }, [5]],
  ['one that awaits none of its steps', { start: [...over("test('sells', async ()", 'await opens(shop);', 'await sells(one);', 'await waits(1);'), PLAIN], now: [...over("test('sells two', async ()", ...STEPS), PLAIN, ...BACK] }, [7]],
  // It is told to fail, or skipped by a helper of a helper.
  ['one that is to fail', { now: [...two('test.fail();', ...NEXT), PLAIN, ...BACK] }, [8]],
  ['one that is to fail, by its info', { now: [...two('test.info().fail();', ...NEXT), PLAIN, ...BACK] }, [8]],
  ...Object.entries({ 'of the file': [[], []], 'of its group': [["describe('shop', () => {"], ['});']] }).map(([what, [head, foot]]) => {
    const kept = [...head, 'const off = (t) => { if (!till) t.skip(); };', 'function needs(t) { off(t); }', ...over("test('ships', (t)", 'needs(t);', 'ships(1);')];
    return [`one that calls a helper ${what} which calls one that skips`, { start: [...kept, ...sells(...STEPS), ...foot], now: [...kept, ...over("test('sells two', (t)", 'needs(t);', ...STEPS), ...foot, ...BACK] }, [13 + 2 * head.length]];
  }),
  ['one this item took out, in a trailer that goes on', { since: [[[PLAIN], 'Item: b,\n a']], now: [PLAIN, ...BACK] }, [2]],
  // It is not judged, so it is not proven.
  ['one of a file with too much in it to judge', { start: [...START, ...Array(1700).fill('opens();')], now: [...two(...NEXT), PLAIN, ...BACK, ...Array(1700).fill('opens();')] }, [7]],
  ['one of a file that takes a helper with too much in it to judge', much(200000), [8]],
  ['one of a file that takes a hook which may skip', { now: { [JS]: ["import './helpers';", ...two(...NEXT), PLAIN, ...BACK], [HELP]: ['beforeEach((t) => { if (OFF) t.skip(); });'] } }, [8]],
  ['a step in what its runner gives it, over one file more', { start: { [JS]: ["import { test } from './till';", ...START], 'web/till.js': ["import { Cart } from './cart';", 'export const test = base.extend({ cart: (use) => use(new Cart()) });'], 'web/cart.js': ['export class Cart {', '  pays() { waits(1); }', '}'] },
    now: { [JS]: ["import { test } from './till';", ...two(...LESS), PLAIN, ...over("test.skip('the Dutch list', ({ cart })", 'cart.pays();')], 'web/till.js': ["import { Cart } from './cart';", 'export const test = base.extend({ cart: (use) => use(new Cart()) });'], 'web/cart.js': ['export class Cart {', '  pays() { waits(1); }', '}'] } }, [7]],
  ['a step in what a file the item changed takes of another', { start: { [JS]: START, 'web/cart.js': ['export const pays = () => waits(1);'] }, now: { [JS]: [...two(...LESS), PLAIN, ...back('dutch();')], 'web/cart.js': ['export const pays = () => waits(1);'], [HELP]: ["import { pays } from './cart';", 'globalThis.dutch = () => pays();'] } }, [6]],
  ['a step told in a file of data', { now: { [JS]: ["import rows from './rows.json';", ...two(...LESS), PLAIN, ...back('rows.forEach(run);')], 'web/rows.json': ['["waits", 1]'] } }, [7]],
  ['one in a text of a file that reads as code no more', { main: { [JS]: MAIN, 'web/page.test.jsx': [PLAIN] }, start: { [JS]: [PLAIN], 'web/page.test.jsx': sells(...STEPS) },
    now: { [JS]: [PLAIN, ...BACK], 'web/page.test.jsx': ['const OLD = `', ...two(...STEPS), '`;', "<p>it's (</p>"] } }, [2]],
  ['one in a comment of a file that reads as code no more', { main: { [JS]: MAIN, 'web/page.test.jsx': [PLAIN] }, start: { [JS]: [PLAIN], 'web/page.test.jsx': sells(...STEPS) },
    now: { [JS]: [PLAIN, ...BACK], 'web/page.test.jsx': ['/*', ...two(...NEXT), '*/', "<p>it's (</p>"] } }, [2]],
  // Another item took it out, and this one has a hand in it.
  ['one of another item with a step that a test of another file does too', { main: { [JS]: MAIN, [OTHER]: [PLAIN] }, start: { [JS]: START, [OTHER]: over("test('ships', ()", 'waits(1);', 'ships(1);') },
    since: [[{ [JS]: [PLAIN], [OTHER]: over("test('ships', ()", 'waits(1);', 'ships(1);') }, 'Item: b']], now: { [JS]: [PLAIN, ...back('settle();', 'waits(1);')], [OTHER]: over("test('ships', ()", 'waits(1);', 'ships(1);', 'counts(1);') } }, [2]],
  ['one of another item with a step in a helper of another file', { since: [[[PLAIN], 'Item: b']], now: { [JS]: [PLAIN, needs, ...back('settle();', 'dutch();')], [HELP]: helper('waits(1);') } }, [3]],
  ['one of another item with a step in a new test under a guard', { since: [[[PLAIN], 'Item: b']], now: { [JS]: [PLAIN, ...BACK], [OTHER]: ["test('new', { skip: OFF }, () => { waits(1); });"] } }, [2]],
  ['a test another item brought, whose steps this one puts under the skip', { since: [[[...over("test('sells by card', ()", 'pays(card);', 'counts(2);'), PLAIN], 'Item: b']], now: [PLAIN, ...back('settle();', 'pays(card);', 'counts(2);')] }, [2]],
  ['a step another item brought as it gave the test another name', { since: [[[...over("test('sells by card', ()", ...NEXT), PLAIN], 'Item: b']], now: [...over("test('sells by card', ()", ...LESS), PLAIN, ...back('settle();', 'waits(2);')] }, [6]],
  ['a step of a test that keeps its name, beside one another item took out', { start: [...START, ...over("test('ships', ()", 'ships(1);', 'counts(1);')], since: [[[PLAIN, ...over("test('ships', ()", 'ships(1);', 'counts(1);')], 'Item: b']], now: [PLAIN, ...over("test('ships', ()", 'ships(1);'), ...back('settle();', 'counts(1);')] }, [5]],
  ['one of another item, which put a step under a guard as it took the test out', { since: [[{ [JS]: [PLAIN], [OTHER]: ["test('new', { skip: OFF }, () => { waits(1); });"] }, 'Item: b']],
    now: { [JS]: [PLAIN, ...BACK], [OTHER]: ["test('new', { skip: OFF }, () => { waits(1); });"] } }, [2]],
  ['one a commit of nobody took out', { since: [[[PLAIN]]], now: [PLAIN, ...BACK] }, [2]],
  ['one beside a new test that looks at other values', { start: [...sells('expect(desk.total).toBe(5);', 'expect(desk.land).toBe(6);'), PLAIN], now: [...two('expect(card.on).toBe(1);', 'expect(card.off).toBe(2);'), PLAIN, ...back('settle();')] }, [6]],
  ['one beside a new test with other tagged texts', { start: [...sells('sql`delete from card`;', 'sql`delete from shop`;'), PLAIN], now: [...two('sql`select card`;', 'sql`select shop`;'), PLAIN, ...BACK] }, [6]],
  ['one this item took out, with another by a comma in its commit', { since: [[[PLAIN], 'Item: a,b']], now: [PLAIN, ...BACK] }, [2]],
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
  ['a step in a helper of another file that it alone calls', { now: { [JS]: [...two(...LESS, 'dutch();'), PLAIN, ...back('if (till) settle();')], [HELP]: helper('if (land) {', '  waits(1);', '}') } }],
  ['a step in a helper of its own file, beside the one put back', { main: { [JS]: MAIN, [OTHER]: [PLAIN] }, start: { [JS]: [PLAIN], [OTHER]: START },
    now: { [JS]: [PLAIN, ...BACK], [OTHER]: ['const later = () => { waits(1); };', ...two(...LESS, 'later();'), PLAIN] } }],
  ['a step in a helper of another test file, which none under a skip calls', { now: { [JS]: [...two(...LESS), PLAIN, ...BACK], [OTHER]: ['const dutch = () => { waits(1); };', "test('new', () => { dutch(); });", "test('newer', { skip: OFF }, () => { plain(); });"] } }],
  ['the steps of another beside its own', { start: [...sells(...STEPS), ...over("test('sells more', ()", 'opens(shop);', 'sells(two);', 'waits(1);'), PLAIN], now: [...two(...STEPS, 'sells(two);'), PLAIN, ...back('opens(shop);', 'settle();')] }],
  ['steps that are waited for in another way', { start: [...sells('await opens(shop);', 'await sells(one);', 'await waits(1);'), PLAIN], now: [...two('await Promise.all([opens(shop), sells(one)]);', 'return waits(2);'), PLAIN, ...BACK] }],
  ['a step that an arrow hands back', { start: [...over("test('sells', async ()", 'await opens(shop);'), PLAIN], now: ["test('sells two', async () => opens(shop).then(settled));", PLAIN, ...BACK] }],
  ['steps that were not waited for', { now: [...two('await opens(shop);', 'await sells(one);', 'return [waits(2)];'), PLAIN, ...BACK] }],
  ...Object.entries({ 'a require': "const { land } = require('./till');", 'an import it waits for': "const fs = await import('node:fs');" })
    .map(([what, row]) => [`${what} in the group around it`, within(["describe('shop', () => {", row], ['});'], { start: ["describe('shop', () => {", row, ...sells(...STEPS), '});', PLAIN] })]),
  ['nothing it stands behind but one call, which is gone', { start: ['opens(1);', 'lands(shop);', ...START], now: ['lands(shop);', ...two(...NEXT), PLAIN, ...BACK] }],
  ['a step of its own that names what the test in its place still names', { start: [...sells(...LESS, 'waits(one);'), PLAIN], now: [...two(...LESS, 'counts(1);'), PLAIN, ...back('settle(one);')] }],
  ['steps of a file that takes a helper, with as much in them as is judged', much(10)],
  ['a condition another test has no more', { start: [...sells('if (till) {', ...STEPS, '}'), ...over("test('ships', ()", 'if (till) {', ...STEPS, '}', 'ships(1);')], now: [...two('if (till) {', ...STEPS, '}', 'counts(1);'), ...over("test('ships', ()", 'if (till) {', ...LESS, '}', 'waits(1);', 'ships(1);'), ...BACK] }],
  ['a step whose value is looked at now', { start: [...sells('opens(shop);', 'waits(1);'), PLAIN], now: [...two('opens(shop);', 'expect(waits(1)).toBe(2);'), PLAIN, ...BACK] }],
  ['a hook that does its first step', { now: [...over("describe('shop', ()", 'beforeEach(() => { opens(shop); });', ...two('sells(one);', 'waits(2);')), PLAIN, ...BACK] }],
  ['a look at no value, which is no step', { start: [...sells(...STEPS, 'expect(true).toBe(true);'), PLAIN], now: [...two(...STEPS), PLAIN, ...BACK] }],
  ['more that stands in no way', { now: { [JS]: ["import { land } from './land';", "const home = 'nl';", 'const till = () => 1;', ...two(...NEXT), PLAIN, ...BACK], 'web/land.js': ['export const land = 1;'] } }],
  ['a step, where the skipped test makes a call a running test makes too', { now: [...two(...NEXT), PLAIN, ...back('settle();', 'waits(2);')] }],
  ['a look at a value, where the skipped test and a running one look at it too', { start: [...sells(...STEPS, 'expect(desk.total).toBe(5);'), PLAIN], now: [...two(...STEPS, 'expect(desk.total).toBe(6);'), PLAIN, ...back('settle();', 'expect(desk.total).toBe(7);')] }],
  ['a look at a value, where a running test says it in a list as it did before', { start: [...sells(...STEPS, 'expect(desk.total).toBe(5);'), ...over("test('ships', ()", 'tills.forEach(() => ships(desk.total));')],
    now: [...two(...STEPS), ...over("test('ships', ()", 'tills.forEach(() => ships(desk.total));'), ...back('settle();', 'expect(desk.total).toBe(7);')] }],
  ['a step by a value that tests of another file say too', { main: { [JS]: MAIN, [OTHER]: [PLAIN] }, start: { [JS]: [...sells(...LESS, 'waits(card);'), PLAIN], [OTHER]: over("test('ships', ()", 'ships(card);') }, now: { [JS]: [...two(...NEXT), PLAIN, ...back('settle(card);')], [OTHER]: over("test('ships', ()", 'ships(card);', 'ships(1);') } }],
  ['a step, where a running test does another like it in a loop as it did before', { start: [...START, ...over("test('ships', ()", 'tills.forEach(() => waits(3));')], now: [...two(...NEXT), PLAIN, ...over("test('ships', ()", 'tills.forEach(() => waits(3));'), ...BACK] }],
  ['a step, where its file does another like it for itself as it did before', { start: ['waits(3);', ...START], now: ['waits(3);', ...two(...NEXT), PLAIN, ...BACK] }],
  ['a step, where a skipped test has another like it in its table as it did before', { main: [...MAIN, "test.skip.each(waits(3))('the old till', () => { });"], start: [...START, "test.skip.each(waits(3))('the old till', () => { });"], now: [...two(...NEXT), PLAIN, "test.skip.each(waits(3))('the old till', () => { });", ...BACK] }],
  ['a step, where a helper the item changed still has another like the one put back', { start: { [JS]: [needs, ...sells(...LESS, 'dutch();'), PLAIN], [HELP]: helper('waits(1);') }, now: { [JS]: [needs, ...two(...LESS, 'dutch();', 'counts(2);'), PLAIN, ...back('settle();', 'waits(3);')], [HELP]: helper('waits(1);', 'pays(1);') } }],
  ['a helper of another file it needs no more, where what is put back calls one that needs another', { start: { [JS]: [needs, ...sells(...LESS, 'dutch();'), PLAIN], [HELP]: helper('waits(1);'), 'web/lands.js': ["const { ships } = require('./ships');", 'export const land = () => ships(1);'] },
    now: { [JS]: ["const { land } = require('./lands');", ...two(...LESS, 'counts(2);'), PLAIN, ...back('settle();', 'land();')], [HELP]: helper('waits(1);'), 'web/lands.js': ["const { ships } = require('./ships');", 'export const land = () => ships(1);'] } }],
  ['one beside a file that may skip the test that calls it, which it does not', { now: { [JS]: ["import { land } from './helpers';", ...two(...NEXT), PLAIN, ...back('settle();', 'land();')], [HELP]: ['export const land = () => ships(1);', 'export function needs(t) { t.skip(); }'] } }],
  ['a step two files behind the one its runner is of', { start: { [JS]: ["import { test } from './till';", ...START], 'web/till.js': ["export { cart } from './cart';", 'export const test = later(land);'], 'web/cart.js': ["import { desk } from './desk';", 'export const cart = (land) => desk(land);'], 'web/desk.js': ['export const desk = (land) => waits(1);'] },
    now: { [JS]: ["import { test } from './till';", ...two(...LESS), PLAIN, ...back('settle(land);')], 'web/till.js': ["export { cart } from './cart';", 'export const test = later(land);'], 'web/cart.js': ["import { desk } from './desk';", 'export const cart = (land) => desk(land);'], 'web/desk.js': ['export const desk = (land) => waits(1);'] } }],
  ['a value its steps are told by, which is another now', { start: ['const card = {};', ...sells(...LESS, 'pays(card);'), PLAIN], now: ['const card = { on: 1 };', ...two(...LESS, 'pays(card);', 'counts(2);'), PLAIN, ...BACK] }],
  ['a helper of its own file, which goes to another', { start: { [JS]: ['function dutch() {', '  waits(1);', '}', ...sells(...LESS, 'dutch();'), PLAIN] }, now: { [JS]: ["import { dutch } from './helpers';", ...two(...LESS, 'dutch();', 'counts(2);'), PLAIN, ...BACK], [HELP]: ['export function dutch() {', '  waits(1);', '}'] } }],
  ['a helper with a step less, for what calls it', { start: ['function dutch() { waits(1); counts(1); }', ...sells(...LESS, 'dutch();'), PLAIN], now: ['function dutch() { waits(1); }', ...two(...LESS, 'dutch();', 'counts(2);'), PLAIN, ...back('settle();')] }],
  ['a value it gives another, with a call on it', { start: [...sells('const card = opens(shop);', 'card.sells(one);', 'card.waits(1);'), PLAIN], now: [...two('const card = opens(till);', 'card.sells(one);', 'card.waits(1);'), PLAIN, ...BACK] }],
  ['a function it made for itself before', { start: [...sells('const opens = () => { };', ...STEPS), PLAIN], now: [...two('const opens = () => { };', ...NEXT), PLAIN, ...BACK] }],
  ['a helper of another file, whose step it does itself now', { start: { [JS]: [needs, ...sells(...LESS, 'dutch();'), PLAIN], [HELP]: helper('waits(1);', 'counts(1);') }, now: { [JS]: [...two(...LESS, 'waits(1);', 'counts(2);'), PLAIN, ...back('settle();', 'waits(3);')], [HELP]: helper('counts(1);') } }],
  ['a step that a skipped test had before', { main: [...MAIN, "test.skip('the old till', () => { waits(3); });"], start: [...START, "test.skip('the old till', () => { waits(3); });"], now: [...two(...NEXT), PLAIN, "test.skip('the old till', () => { waits(3); });", ...BACK] }],
  ['a step, where a skipped test that had those put back goes', { main: [...MAIN, "test('the old till', { skip: true }, () => { settle(); });"], start: [...START, "test('the old till', { skip: true }, () => { settle(); });"], now: [...two(...NEXT), PLAIN, ...BACK] }],
  ['a step, where the item changed what it calls', { start: { [JS]: START, 'web/till.js': ['const waits = (land) => land;', 'module.exports = { waits };'] }, now: { [JS]: [...two(...NEXT), PLAIN, ...BACK], 'web/till.js': ['const waits = (land) => settle(land);', 'module.exports = { waits };'] } }],
  ['a step, where the item changed a page that names it', { now: { [JS]: [...two(...NEXT), PLAIN, ...BACK], 'web/notes.md': ['It waits for desk to settle.'] } }],
  ['a step that a file three files on has', { main: { [JS]: MAIN, 'web/land.js': ["import { home } from './home';", 'export const land = () => home();'], 'web/home.js': ["import { far } from './far';", 'export const home = () => far();'], 'web/far.js': ['export const far = () => waits(1);'] },
    start: { [JS]: START, 'web/land.js': ["import { home } from './home';", 'export const land = () => home();'], 'web/home.js': ["import { far } from './far';", 'export const home = () => far();'], 'web/far.js': ['export const far = () => waits(1);'] },
    now: { [JS]: [...two(...NEXT), PLAIN, "import { land } from './land';", ...back('land();')], 'web/land.js': ["import { home } from './home';", 'export const land = () => home();'], 'web/home.js': ["import { far } from './far';", 'export const home = () => far();'], 'web/far.js': ['export const far = () => waits(1);'] } }],
  ['a step a helper has that only running tests call', { main: { [JS]: MAIN, [HELP]: helper('waits(3);') }, start: { [JS]: [needs, ...START], [HELP]: helper('waits(3);') }, now: { [JS]: [needs, ...two(...NEXT, 'dutch();'), PLAIN, ...BACK], [HELP]: helper('waits(3);') } }],
  ['a step, where its helper still has another like the one put back', { start: ['const dutch = () => { waits(1); };', ...sells(...LESS, 'dutch();'), PLAIN], now: ['const dutch = () => { waits(1); };', ...two(...LESS, 'dutch();', 'counts(1);'), PLAIN, ...back('settle();', 'waits(3);')] }],
  ['a helper of its own file, whose step it does itself now', { start: ['const dutch = () => { waits(1); };', ...sells(...LESS, 'dutch();'), PLAIN], now: [...two(...LESS, 'waits(1);'), PLAIN, ...back('settle();', 'waits(3);')] }],
  ['a step, beside a new test of another item with a hook of its own', { since: [[[...START, ...over("describe('desk', ()", 'beforeEach(() => { seeds(1); });', ...over("test('ships', ()", 'ships(1);'))], 'Item: b']],
    now: [...two(...NEXT), PLAIN, ...over("describe('desk', ()", 'beforeEach(() => { seeds(1); });', ...over("test('ships', ()", 'ships(1);')), ...back('settle();', 'seeds(2);')] }],
  ['nothing, in a file whose name could stand for another', { main: { 'web/[id].test.js': MAIN, 'web/i.test.js': [PLAIN] }, start: { 'web/[id].test.js': START, 'web/i.test.js': START },
    since: [[{ 'web/[id].test.js': START, 'web/i.test.js': [...two(...NEXT), PLAIN] }, 'Item: a'], [{ 'web/[id].test.js': [PLAIN], 'web/i.test.js': [...two(...NEXT), PLAIN] }, 'Item: b']], now: { 'web/[id].test.js': [PLAIN, ...BACK], 'web/i.test.js': [...two(...NEXT), PLAIN] } }],
  ['nothing, by a title in other quotes', { start: [...over('test("sells", ()', ...STEPS), PLAIN], since: [[[PLAIN], 'Item: b']], now: [PLAIN, ...BACK] }],
  ['nothing, by a title in a template', { start: [...over('test(`sells`, ()', ...STEPS), PLAIN], since: [[[PLAIN], 'Item: b']], now: [PLAIN, ...BACK] }],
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
  ['a helper another item gave it, in a file beside the one put back', { main: { [JS]: MAIN, [OTHER]: [PLAIN] }, start: { [JS]: [PLAIN], [OTHER]: START }, since: [[{ [JS]: [PLAIN], [OTHER]: ['const later = () => { waits(1); };', ...two('later();'), PLAIN] }, 'Item: b']],
    now: { [JS]: [PLAIN, ...BACK], [OTHER]: ['const later = () => { waits(1); };', ...two('later();', 'counts(1);'), PLAIN] } }],
];

test('a live test that is gone is not proven where its file does not read, and one of another file is judged still', () => {
  const asked = [];
  const at = (state, file) => { asked.push(file); return { whole: false }; };
  const judged = wentOver({ at, from: 'start', ran: { every: [JS, OTHER], ranges: [] }, git: () => '', files: [JS, OTHER], items: ['a'] });
  assert.deepEqual([JS, OTHER].map((file) => judged({ call: { open: 1 }, file, state: 'start' })), [false, false]);
  assert.deepEqual(asked, [JS, OTHER]);
});

test('a live test that is gone is not proven where judging it fails', () => {
  const asked = [];
  const at = (state, file) => { asked.push(file); throw new RangeError('too deep'); };
  const judged = wentOver({ at, from: 'start', ran: { every: [JS], ranges: [] }, git: () => '', files: [JS], items: ['a'] });
  // No other is read once more.
  assert.deepEqual([1, 9].map((open) => judged({ call: { open }, file: JS, state: 'start' })), [false, false]);
  assert.deepEqual(asked, [JS]);
});

const at = (on) => on.map((line) => `${JS}:${line}`);
for (const [what, one, on] of MUTED) test(`a live test that is gone is muted: ${what}`, () => assert.deepEqual(off(one), at(on)));
for (const [what, one] of SOUND) test(`a live test that is gone went elsewhere: ${what}`, () => assert.deepEqual(off(one), []));
