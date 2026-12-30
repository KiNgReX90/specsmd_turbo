'use strict';

// What makes a test the same in two states of an item (run-test-went.cjs, `wholeOf`): a test that is told by the same as one of now lost nothing, and is
// not read again. So it is told by each file that something of it leads to, wherever that is taken, or by more, and never by less: whatever is read to
// tell what it does (run-test-done.cjs) is in there.

const assert = require('node:assert/strict');
const test = require('node:test');

const followed = require('./run-test-followed.cjs');
const done = require('./run-test-done.cjs');

/** Each file that is read to tell what a test does and is not in what tells that test, by the title and the file, those that are, and all that tells one. */
const [missed, read, told] = [new Set(), new Set(), new Set()];
const { followedOver } = followed;
const { doneOver } = done;
let near = null;
// Before those that read take them.
followed.followedOver = (states, some) => {
  near = some;
  return followedOver(states, some);
};
done.doneOver = (states, over, wholeOf) => {
  const own = doneOver(states, over, wholeOf);
  const doneBy = (each) => {
    const files = new Set();
    // Read by itself, with nothing kept of what was read for another.
    const watched = { ...states };
    for (const name of ['fileAt', 'ownAt', 'sayingAt', 'takesAt', 'textAt', 'wholesAt']) watched[name] = (state, file) => { if (state === each.state) files.add(file); return states[name](state, file); };
    doneOver(watched, followedOver(watched, near), wholeOf).doneBy(each);
    files.delete(each.one.file);
    told.add(wholeOf(each));
    for (const file of files) (wholeOf(each).includes(`${file} `) ? read : missed).add(`${each.one.title}: ${file}`);
    return own.doneBy(each);
  };
  return { ...own, doneBy };
};
const { JS, answeredOver } = require('./run-test-changes-fixture.cjs');

const [CHECKS, DESK, SKIPPED] = ['web/support/checks.js', 'web/support/desk.js', `${JS}: the Dutch list`];
const over = (head, ...rows) => [`${head} {`, ...rows.map((row) => `  ${row}`), /=>$/.test(head) ? '});' : '}'];
const SHOWS = "expect(await read(page, 'total')).toBe('EUR 12');";
const CALL = 'await checks(page);';
const TAKE = "const { checks } = await import('./support/checks.js');";
const TAKES = ["import { expect } from 'acme-runner';", "import { read } from './desk.js';"];
const desk = over('export async function read(page, field)', 'return page.locator(field).innerText();');
const checks = (...rows) => [...TAKES, ...over('export async function checks(page)', 'await page.ready();', ...rows)];
/**
 * An item that takes the step SHOWS out of what `helps` gives for a running test, which does `rows`, and puts a test back that says it, with the files `more`
 * beside it in each state. What `since` gives stands at a commit of the item alone, and not at its start.
 */
const item = ({ rows, helps = (...some) => ({ [CHECKS]: checks(...some) }), more = {}, top = [], since = false }) => {
  const tree = (shows, ...back) => ({ [DESK]: desk, ...more, ...helps(...(shows ? [SHOWS] : [])), [JS]: ["import { expect, test } from 'acme-runner';", "import { open } from './support/open.js';", "import { read } from './support/desk.js';", ...top,
    ...over("test('sells', async () =>", "const page = await open('sells');", ...rows), ...back] });
  const back = (...said) => over("test.skip('the Dutch list', async () =>", "const page = await open('Dutch');", ...said);
  const gone = over("test('counts', async () =>", "await open('counts');");
  return { main: tree(!since, ...back()), start: tree(!since, ...gone), ...(since && { since: [[tree(true, ...gone), 'Item: a'], [tree(false), 'Item: a']] }), now: tree(false, ...back(SHOWS)) };
};
/** What an answer for it is refused by, or the places that it is told with. */
const said = (one) => {
  const { off, guarded: [line] } = answeredOver(one, [[SKIPPED, 'held side by side']]);
  const refused = off.find(({ unanswered }) => unanswered);
  return refused ? /".*?" of "\w+" stands under that very skip/.exec(refused.unanswered)?.[0] ?? refused.unanswered : (line.answer.may ?? []).map(({ at }) => `${at.file}:${at.line}`);
};
const REFUSED = "\"expect ( read ( page , 'total' ) ) . toBe ( 'EUR 12' )\" of \"sells\" stands under that very skip";
const PAGES = 'web/support/pages/cart.js';
const cart = (...rows) => ({ [PAGES]: [...TAKES.map((row) => row.replace('./desk', '../desk')), 'export class Cart {', '  constructor(page) { this.page = page; }', ...over('async checks(page)', 'await page.ready();', ...rows).map((row) => `  ${row}`), '}'] });

/** A list of names in a file of data, which holds one more where the step is there. */
const data = (...rows) => ({ 'web/support/rows.json': [`[${rows.length > 0 ? '"total", ' : ''}"sum"]`] });
const READS = "for (const what of ROWS) expect(await read(page, what)).toBe('EUR 12');";

/** A file of the product that holds another value where the step is gone, and one of it that takes that and what gives it to a test. */
const words = (...rows) => ({ 'src/words.js': [`export const WORDS = { total: 'EUR ${rows.length > 0 ? 12 : 0}' };`],
  'src/cart.js': ["import * as labels from './labels.js';", "import * as words from './words.js';", 'export const cart = () => [labels, words];'] });

const WAYS = [
  ['a helper that the test takes in its body', { rows: [TAKE, CALL] }],
  ['a helper that it requires in its body', { rows: ["const { checks } = require('./support/checks.js');", CALL] }],
  ['a helper that it takes and calls at once', { rows: ["await (await import('./support/checks.js')).checks(page);"] }],
  ['a helper that it takes in its body, at a commit alone', { rows: [TAKE, CALL], since: true }],
  ['a helper that it takes in its body by a sign for a folder', { rows: ["const { checks } = await import('@/support/checks.js');", CALL] }],
  ['a helper that a function takes in its body', { rows: [CALL], top: ["import { checks } from './support/all.js';"],
    more: { 'web/support/all.js': over('export async function checks(page)', "const own = await import('./checks.js');", 'await own.checks(page);') } }],
  ['a helper of which the file keeps one field', { rows: [CALL], top: ["const checks = require('./support/checks.js').checks;"] }],
  ['a page object behind an index', { rows: ['await new Cart(page).checks(page);'], top: ["import { Cart } from './support/pages';"], more: { 'web/support/pages/index.js': ["export { Cart } from './cart.js';"] }, helps: cart }],
  ['a package of the tree', { rows: [CALL], top: ["import { checks } from '@acme/checks';"], more: { 'package.json': ['{ "name": "acme", "workspaces": ["packages/*"], "dependencies": { "@acme/checks": "*" } }'],
    'packages/checks/package.json': ['{ "name": "@acme/checks", "main": "./index.js" }'] }, helps: (...rows) => ({ 'packages/checks/index.js': [...checks(...rows).map((row) => row.replace('./desk.js', '../../web/support/desk.js'))] }) }],
  ['a value of the product that it is made of', { rows: ["expect(await read(page, 'total')).toBe(TOTAL);"], top: ["import { TOTAL } from '../src/labels.js';"], more: { 'src/labels.js': ["import { WORDS } from './words.js';", 'export const TOTAL = WORDS.total;'] }, helps: words }],
  ['a value that the product hands on', { rows: ["expect(await read(page, 'total')).toBe(WORDS.total);"], top: ["import { WORDS } from '../src/labels.js';"], more: { 'src/labels.js': ["export { WORDS } from './words.js';"] }, helps: words }],
  ['a value that the product hands on with all that a file gives', { rows: ["expect(await read(page, 'total')).toBe(WORDS.total);"], top: ["import { WORDS } from '../src/labels.js';"], more: { 'src/labels.js': ["module.exports = { ...require('./words.js') };"] }, helps: words }],
  ['a file of data', { rows: [READS], top: ["import ROWS from './support/rows.json' with { type: 'json' };"], helps: data }],
  ['a file of data that it requires in its body', { rows: ["const ROWS = require('./support/rows.json');", READS], helps: data }, [`${JS}:11`]],
];
for (const [what, one, expected = REFUSED] of WAYS) test(`an answer is ${expected === REFUSED ? 'refused for' : 'told of'} a step that a running test lost in ${what}`, () => {
  assert.deepEqual(said(item(one)), expected);
});

test('an answer is taken where a helper that a test takes in its body does another step too', () => {
  assert.deepEqual(said(item({ rows: [TAKE, CALL], helps: (...rows) => ({ [CHECKS]: checks(SHOWS, ...(rows.length > 0 ? [] : ['await page.reload();'])) }) })), []);
});

test('a test is not told by what a function of the product takes', () => {
  const src = { 'src/labels.js': ["import { CARDS } from './cards.js';", "export const TOTAL = 'EUR 12';", 'export const many = () => CARDS.length;'], 'src/cards.js': ['export const CARDS = [];'], 'src/cart.js': ["import { many } from './labels.js';", 'export const cart = () => many();'] };
  told.clear();
  assert.equal(said(item({ rows: [TAKE, CALL, "expect(await read(page, 'sum')).toBe(TOTAL);"], top: ["import { TOTAL } from '../src/labels.js';"], more: src })), REFUSED);
  assert.deepEqual(['src/labels.js', 'src/cards.js'].map((file) => [...told].some((text) => text.includes(`${file} `))), [true, false]);
});

test('a test is told by each file that is read to tell what it does', () => {
  for (const [, one] of WAYS) said(item(one));
  assert.deepEqual([...missed], []);
  assert.deepEqual([...read].filter((one) => one.startsWith('sells: ')).sort(), [CHECKS, DESK, PAGES, 'packages/checks/index.js', 'src/labels.js', 'src/words.js', 'web/support/all.js', 'web/support/pages/index.js', 'web/support/rows.json'].map((file) => `sells: ${file}`).sort());
});
