'use strict';

// Where a name of the test put back leads (run-test-followed.cjs), told by a mute: the last check of a running test is moved into a function that the
// skipped test alone calls, or that stood there and is called by it alone now. A name that is not followed to it lets an answer open that. Each case
// has a second test that is gone and stands nowhere, so that the line is held for that alone where the check is not found.

const assert = require('node:assert/strict');
const test = require('node:test');

const { JS, answeredOver } = require('./run-test-changes-fixture.cjs');

const [HELP, DESK, SHIP, FIX, SETUP] = ['web/helpers.js', 'web/desk.js', 'web/ship.js', 'web/fixtures.js', 'web/setup.js'];
const over = (head, ...rows) => [`${head} => {`, ...rows.map((row) => `  ${row}`), '});'];
const PLAIN = "test('plain', () => { plain(); });";
const back = (...rows) => over("test.skip('the Dutch list', async ()", ...rows);
/** The same with what a runner hands it, `args`. */
const given = (args, ...rows) => over(`test.skip('the Dutch list', async (${args})`, ...rows);
const BASE = [PLAIN, ...back('read();')];
const START = [...over("test('sells', ()", 'begins(9);', 'sells(8);', 'waits(1);'), PLAIN, ...over("test('counts', ()", 'counts(9);', 'lends(9);')];
const NOW = [...over("test('sells two', ()", 'begins(9);', 'sells(8);'), PLAIN];

/** What comes of an answer where the item leaves `head`, the tests that run and `rows`, beside the files `more`, which stood there before it as well where they `stood`. */
function answered([head, rows, more], stood) {
  const then = stood ? more : {};
  const now = { [JS]: [...head, ...NOW, ...rows], ...more };
  const places = Object.entries(now).flatMap(([file, said]) => said.flatMap((row, at) => (row.includes('waits(1)') ? [`${file}:${at + 1}`] : [])));
  return { places, ...answeredOver({ main: { [JS]: BASE, ...then }, start: { [JS]: START, ...then }, now }, [[`${JS}: the Dutch list`, 'held side by side']]) };
}
const refusedAt = (place) => `"waits ( 1 )" of "sells" stands under that very skip at ${place}, and not in the base's own test`;

const LAND = ['export function land() { waits(1); }'];
const CJS = ['const land = () => waits(1);', 'module.exports = { land };'];
const CLASS = ['export class Desk {', '  land() { waits(1); }', '}'];
const TAKES = "import { land } from './helpers';";
const REQUIRES = "const { land } = require('./helpers');";
const RUNNER = "import { test as base } from '@playwright/test';";
const FIXED = "import { test } from './fixtures';";
/** A file that makes the runner's `test` with a fixture that says `rows`. */
const extended = (...rows) => [RUNNER, 'export const test = base.extend({', '  cart: async ({ page }, use) => {', ...rows.map((row) => `    ${row}`), '  },', '});'];

for (const [what, item] of Object.entries({
  'through two files': [["import { dutch } from './helpers';"], back('dutch();'), { [HELP]: ["import { sail } from './ship';", 'export function dutch() { sail(); }'], [SHIP]: ["import { land } from './desk';", 'export const sail = async () => { await land(); };'], [DESK]: LAND }],
  'handed on by two files as they are': [[TAKES], back('land();'), { [HELP]: ["export * from './ship';"], [SHIP]: ["export * from './desk';"], [DESK]: LAND }],
  'handed on by files that hand on each other': [[TAKES], back('land();'), { [HELP]: ["export * from './ship';"], [SHIP]: ["export * from './helpers';", "export * from './desk';"], [DESK]: LAND }],
  'handed on as all under one name': [["import { how } from './helpers';"], back('how.land();'), { [HELP]: ["export * as how from './desk';"], [DESK]: LAND }],
  'handed on under another name': [["import { dutch as till } from './helpers';"], back('till();'), { [HELP]: ["export { land as dutch } from './desk';"], [DESK]: LAND }],
  'taken and then handed on under another name': [["import { dutch } from './helpers';"], back('dutch();'), { [HELP]: ["import { land } from './desk';", 'export { land as dutch };'], [DESK]: LAND }],
  'handed on under another name by its own file': [["import { dutch } from './helpers';"], back('dutch();'), { [HELP]: ['function land() { waits(1); }', 'export { land as dutch };'] }],
  'taken as all and handed on in an object': [["import { kit } from './helpers';"], back('kit.desk.land();'), { [HELP]: ["import * as desk from './desk';", 'export const kit = { desk };'], [DESK]: LAND }],
  'by the index of a folder': [["import { land } from './lib';"], back('land();'), { 'web/lib/index.js': ["export * from './till';", "export * from './desk';"], 'web/lib/till.js': ['export const till = 1;'], 'web/lib/desk.js': LAND }],
  'by a name for a folder': [["import { land } from '$lib/desk';"], back('land();'), { 'src/lib/desk.js': LAND }],
  'by default, under the name it has here': [["import how from './helpers';"], back('how();'), { [HELP]: ['function sail() { waits(1); }', 'export default sail;'] }],
  'by default, of an object of other names': [["import how from './helpers';"], back('how.land();'), { [HELP]: ['const sail = () => waits(1);', 'export default { land: sail };'] }],
  'by default, taken by that word': [["import { default as land } from './helpers';"], back('land();'), { [HELP]: ['export default function sail() { waits(1); }'] }],
  'by default, handed on under a name': [["import { Desk } from './helpers';"], back('new Desk().land();'), { [HELP]: ["export { default as Desk } from './desk';"], [DESK]: ['export default class Lands {', '  land() { waits(1); }', '}'] }],
  'by a require of a field': [["const land = require('./helpers').land;"], back('land();'), { [HELP]: CJS }],
  'by a require, under another name': [["const { dutch } = require('./helpers');"], back('dutch();'), { [HELP]: ["const { land } = require('./desk');", 'module.exports = { dutch: land };'], [DESK]: CJS }],
  'by a require of a field that is given later': [["const { dutch } = require('./helpers');"], back('dutch();'), { [HELP]: ['function land() { waits(1); }', 'exports.dutch = land;'] }],
  'by a require of a field that is given a function in a block': [[REQUIRES], back('land();'), { [HELP]: ['exports.land = () => {', '  waits(1);', '};'] }],
  'by a require of what a file is': [["const Desk = require('./helpers');"], back('new Desk().land();'), { [HELP]: ['class Desk {', '  land() { waits(1); }', '}', 'module.exports = Desk;'] }],
  'by a require of a file that spreads one in it': [[REQUIRES], back('land();'), { [HELP]: ["module.exports = { more: 1, ...require('./desk') };"], [DESK]: CJS }],
  'by a require of a file that spreads one it has by a name': [[REQUIRES], back('land();'), { [HELP]: ["const desk = require('./desk');", 'module.exports = { more: 1, ...desk };'], [DESK]: CJS }],
  'by a require in the test': [[], back("const { land } = require('./helpers');", 'land();'), { [HELP]: CJS }],
  'by an import in the test, under another name': [[], back("const { land: dutch } = await import('./helpers');", 'await dutch();'), { [HELP]: LAND }],
  'by an import in the test, beside a name with a default': [[], back("const { till = 1, land } = await import('./helpers');", 'land();'), { [HELP]: LAND }],
  'by an import in the test, of all': [[], back("const how = await import('./helpers');", 'await how.land();'), { [HELP]: LAND }],
  'by an import in the test, of all but one': [[], back("const { read: one, ...how } = await import('./helpers');", 'how.land();'), { [HELP]: LAND }],
  'by an import in the test, of its default': [[], back("const { default: land } = await import('./helpers');", 'land();'), { [HELP]: ['export default function sail() { waits(1); }'] }],
  'by an import in the test, of the default of a class': [[], back("const how = await import('./helpers');", 'new how.default().land();'), { [HELP]: ['export default class Lands {', '  land() { waits(1); }', '}'] }],
  'by an import in the test, by a name for a folder': [[], back("const { land } = await import('$lib/desk');", 'land();'), { 'src/lib/desk.js': LAND }],
  'by an import in a helper': [["import { dutch } from './helpers';"], back('await dutch();'), { [HELP]: ['export async function dutch() {', "  const how = await import('./desk');", '  how.land();', '}'], [DESK]: LAND }],
  'by an import that a function of the file makes': [["const loads = () => import('./desk');"], back('(await loads()).land();'), { [DESK]: LAND }],
  'by a class': [["import { Desk } from './desk';"], back('const desk = new Desk(page);', 'await desk.land();'), { [DESK]: CLASS }],
  'by a class that another one goes on from': [["import { Shop } from './helpers';"], back('await new Shop(page).land();'), { [HELP]: ["import { Desk } from './desk';", 'export class Shop extends Desk {}'], [DESK]: CLASS }],
  'by a class that another one holds': [["import { Shop } from './helpers';"], back('await new Shop(page).desk.land();'), { [HELP]: ["import { Desk } from './desk';", 'export class Shop {', '  constructor(page) { this.desk = new Desk(page); }', '}'], [DESK]: CLASS }],
  'by a class, in a method of another method': [["import { Desk } from './desk';"], back('await new Desk(page).land();'), { [DESK]: ['export class Desk {', '  async land() { await this.#sail(); }', '  async #sail() { await waits(1); }', '}'] }],
  'by a class, when it is made': [["import { Desk } from './desk';"], back('new Desk(page);'), { [DESK]: ['export class Desk {', '  constructor() { waits(1); }', '}'] }],
  'by a class that a hook makes': [["import { Desk } from './desk';", 'let desk;', 'beforeEach(() => { desk = new Desk(shop); });'], back('await desk.land();'), { [DESK]: CLASS }],
  'by a class that a function makes': [["import { makes } from './helpers';"], back('const desk = await makes();', 'await desk.land();'), { [HELP]: ["import { Desk } from './desk';", 'export const makes = async () => new Desk(1);'], [DESK]: CLASS }],
  'by a class with types': [["import { Desk } from './desk';"], back('await new Desk<Page>(page).land();'), { 'web/desk.ts': ['export class Desk<T extends Page> extends Base<T> {', '  constructor(private readonly page: Page) { super(page); }', '  public async land(): Promise<Map<string, T>> { return waits(1); }', '}'] }],
  'by a component': [[], back("render((await import('./Desk.vue')).default);"), { 'web/Desk.vue': ['<script setup>', 'const till = 1;', 'function land() {', '  waits(1);', '}', 'const more = 2;', '</script>', '<template><button @click="land">All</button></template>'] }],
  'by default, of a class that goes on from another': [[], back("const { default: Till } = await import('./helpers');", 'new Till().land();'), { [HELP]: ["import { Desk } from './desk';", 'export default class Shop extends Desk {}'], [DESK]: CLASS }],
  'by an import in the test, of what a file hands on by a call': [[], back("(await import('./helpers')).land();"), { [HELP]: ['Object.assign(exports, { land: () => waits(1) });'] }],
  'by an object of methods': [["import { desk } from './desk';"], back('await desk.land();'), { [DESK]: ['export const desk = {', '  async land() { await waits(1); },', '};'] }],
  'by an object that is taken apart': [["import { desk } from './desk';"], back('const { land: dutch } = desk;', 'await dutch();'), { [DESK]: ['export const desk = { land: async () => { await waits(1); } };'] }],
  'by an object that spreads another': [["import { how } from './helpers';"], back('how.land();'), { [HELP]: ["import { desk } from './desk';", 'export const how = { ...desk, sail: 1 };'], [DESK]: ['const sail = () => waits(1);', 'export const desk = { land: sail };'] }],
  'by an object that spreads all of a file': [["import { how } from './helpers';"], back('how.land();'), { [HELP]: ["import * as desk from './desk';", 'export const how = { ...desk };'], [DESK]: LAND }],
  'by what a function gives back': [["import { makes } from './desk';"], back('const { land } = makes(page);', 'await land();'), { [DESK]: ['export function makes(page) {', '  const sail = async () => { await waits(1); };', '  return { land: sail };', '}'] }],
  'by a list': [["import { ALL } from './desk';"], back('for (const run of ALL) run();'), { [DESK]: ['const sail = () => waits(1);', 'export const ALL = [sail];'] }],
  'by a list that is spread': [["import { ALL } from './desk';"], back('[one, ...ALL].forEach((run) => run());'), { [DESK]: ['const sail = () => waits(1);', 'export const ALL = [sail];'] }],
  'by a list of the file that is spread in a call': [['const ALL = [() => waits(1)];'], back('runs(...ALL);'), {}],
  'by a list that another one spreads': [["import { ALL } from './helpers';"], back('for (const run of ALL) run();'), { [HELP]: ["import { MORE } from './desk';", 'export const ALL = [...MORE];'], [DESK]: ['export const MORE = [() => waits(1)];'] }],
  'in a hole of a text': [["import { land } from './desk';"], back('await tells(`all: ${await land()}`);'), { [DESK]: LAND }],
  'by a require in a list that is taken apart': [[], back("[{ kit: require('./desk') }].forEach(({ kit }) => { kit.land(); });"), { [DESK]: LAND }],
  'by a file that does it when it is taken': [["import { read } from './helpers';"], back('read();'), { [HELP]: ['export const read = () => 1;', 'waits(1);'] }],
  'by a function that is handed to another': [["import { land } from './desk';", "import { runs } from './helpers';"], back('await runs(land);'), { [HELP]: ['export const runs = (what) => what();'], [DESK]: LAND }],
  'by a fixture, before the test': [[FIXED], given('{ cart }', 'read(cart);'), { [FIX]: extended('await waits(1);', 'await use(page);') }],
  'by a fixture of a class': [[FIXED], given('{ cart }', 'await cart.land();'), { [FIX]: ["import { Desk } from './desk';", ...extended('await use(new Desk(page));')], [DESK]: CLASS }],
  'by a fixture under another name': [[FIXED], given('{ cart: shop }', 'await shop.land();'), { [FIX]: extended('await use({ land: () => waits(1) });') }],
  'by a fixture of another one': [[FIXED], given('{ cart }', 'read(cart);'), { [FIX]: [RUNNER, 'export const test = base.extend({', '  desk: async ({ page }, use) => { await waits(1); await use(page); },', '  cart: async ({ desk }, use) => { await use(desk); },', '});'] }],
  'by fixtures that are spread': [[FIXED], given('{ cart }', 'read(cart);'), { [FIX]: [RUNNER, "import { carts } from './desk';", 'export const test = base.extend({ ...carts, till: 1 });'], [DESK]: ['export const carts = {', '  cart: async ({ page }, use) => { await waits(1); await use(page); },', '};'] }],
  'by a fixture of the file': [[RUNNER, "import { Desk } from './desk';", 'const test = base.extend({', '  cart: async ({ page }, use) => { await use(new Desk(page)); },', '});'], given('{ cart }', 'await cart.land();'), { [DESK]: CLASS }],
  'by a fixture that an index hands on': [["import { test } from './kit';"], given('{ cart }', 'await cart.land();'), { 'web/kit/index.js': ["export { test } from './fixtures';"], 'web/kit/fixtures.js': extended('await use({ land: () => waits(1) });') }],
})) test(`an answer opens no mute: the check is moved to where a name leads ${what}`, () => {
  for (const stood of [false, true]) {
    const { off, guarded, refused, places } = answered(item, stood);
    assert.deepEqual([places.length, guarded, refused, off.map(({ unanswered }) => unanswered)], [1, [], [], [refusedAt(places[0])]], `the files ${stood ? 'stood' : 'are new'}`);
  }
});

/** The places where an answer is refused for the check, or tells the reader that it may be one. */
const placesOf = ({ off, guarded }) => [...off.map(({ unanswered }) => unanswered), ...guarded.flatMap(({ answer }) => (answer.may || []).map(({ at }) => refusedAt(`${at.file}:${at.line}`)))];
// Nothing shows which file gives these, or that it is this one: what a runner hands a test, and what a file leaves for all. One that the item changed may be it.
const cart = (...rows) => [[], given('{ cart }', 'await cart.land();'), { [HELP]: rows }];
const left = (...rows) => [[], back('dutch();'), { [SETUP]: rows }];
const command = (...rows) => [[], back('cy.land();'), { [SETUP]: rows }];
for (const [what, item] of Object.entries({
  'a field of a default that another file hands on': [["import how from './helpers';"], back('how.land();'), { [HELP]: ["export { default } from './desk';"], [DESK]: ['export default { land: () => waits(1) };'] }],
  'what is done with an import that is waited for': [[], back("await import('./helpers').then((how) => how.land());"), { [HELP]: LAND }],
  'a method': cart('export class Cart {', '  async land(page = {}) { await waits(1); }', '}'),
  'a method that is given to a class': cart('export function Cart() {}', 'Cart.prototype.land = function () { waits(1); };'),
  'a method with types': [[], given('{ cart }', 'await cart.land();'), { 'web/helpers.ts': ['export class Cart {', '  async land<T>(page?: T): Promise<Map<string, T>> { return waits(1); }', '}'] }],
  'a field with a type': [[], given('{ cart }', 'await cart.land();'), { 'web/helpers.ts': ['export class Cart {', '  land: Step = async () => { await waits(1); };', '}'] }],
  'a method that is named by a text': [[], given('{ cart }', "await cart['land']();"), { [HELP]: ['export class Cart {', '  land() { waits(1); }', '}'] }],
  'a function that is called in a text': [[], given('{ page }', "await page.evaluate('land(2)');"), { [HELP]: ['export const pages = { land: () => waits(1) };'] }],
  'a field that is a function of the file': cart('const land = () => waits(1);', 'export const makes = () => ({ land });'),
  'a field that is another function of the file': cart('async function sail() { waits(1); }', 'export class Cart {', '  land = sail;', '}'),
  'a field that is a function of the file, given when it is made': cart('const sail = async () => { waits(1); };', 'export class Cart {', '  constructor() { this.land = sail; }', '}'),
  'a field that is made where it is given back': cart('export function makes() {', '  const land = async () => { waits(1); };', '  return { land };', '}'),
  'a field that is an arrow of one name': cart('export const carts = { land: page => waits(1) };'),
  'a field that is taken of another file': [[], given('{ cart }', 'await cart.land();'), { [HELP]: ["import { land } from './desk';", 'export const makes = () => ({ land });'], [DESK]: LAND }],
  'a field that the test takes apart': [[], given('{ cart }', 'const { land } = cart;', 'await land();'), { [HELP]: ['export class Cart {', '  land() { waits(1); }', '}'] }],
  'a field that the head of the test takes apart': [[], given('{ cart: { land } }', 'await land();'), { [HELP]: ['export const carts = { cart: { land: () => waits(1) } };'] }],
  'a fixture that no import shows': [[], given('{ cart }', 'read(cart);'), { [HELP]: ['export const fixtures = {', '  cart: async ({}, use) => { await waits(1); await use(1); },', '};'] }],
  'a fixture that no import shows, with its options': [[], given('{ cart }', 'read(cart);'), { [HELP]: ['export const fixtures = {', '  cart: [async ({}, use) => { await waits(1); await use(1); }, { auto: true }],', '};'] }],
  'what a file leaves for all': left('globalThis.dutch = () => { waits(1); };'),
  'what a file leaves for all, by a name': left('function land() { waits(1); }', 'globalThis.dutch = land;'),
  'what a file leaves for all, taken of another': [[], back('dutch();'), { [SETUP]: ["import { dutch } from './desk';", 'global.dutch = dutch;'], [DESK]: ['export const dutch = () => waits(1);'] }],
  'what a file leaves for all, with a type': [[], back('dutch();'), { 'web/setup.ts': ['(globalThis as any).dutch = () => waits(1);'] }],
  'what a file leaves for all, by a text': left("globalThis['dutch'] = () => { waits(1); };"),
  'what a file leaves for all, with others': left('Object.assign(globalThis, { till: 1, dutch: () => waits(1) });'),
  'what a file leaves for all, with others by their names': left('const dutch = () => waits(1);', 'Object.assign(globalThis, { till, dutch });'),
  'what a file leaves for all, as a property': left("Object.defineProperty(globalThis, 'dutch', { value: () => waits(1) });"),
  'what a file leaves for all, as a stub': left("vi.stubGlobal('dutch', () => waits(1));"),
  'a command of the runner': command("Cypress.Commands.add('land', () => { waits(1); });"),
  'a command of the runner, by a name': command('const sail = () => waits(1);', "Cypress.Commands.add('land', sail);"),
  'a command of a browser': [[], given('{ browser }', 'await browser.land();'), { [SETUP]: ["browser.addCommand('land', async () => { waits(1); });"] }],
  'a check that the runner is given': [[], back('expect(shop).toLand();'), { [SETUP]: ["import { toLand } from './desk';", 'expect.extend({ toLand });'], [DESK]: ['export const toLand = (shop) => { waits(1); };'] }],
})) test(`an answer hides no mute: the check may stand in ${what} of a file that the item changed`, () => {
  const { places, ...told } = answered(item, false);
  assert.deepEqual([places.length, placesOf(told)], [1, [refusedAt(places[0])]], JSON.stringify(told.guarded));
});

for (const [what, item] of Object.entries({
  'what a file hands on under the name of a field': [[], given('{ page }', 'await page.land();'), { [HELP]: ['const land = () => waits(1);', 'module.exports = { land };'] }],
  'what a file exports under the name of a field': [[], given('{ page }', 'await page.land();'), { [HELP]: ['const land = () => waits(1);', 'export { land };'] }],
  'a field of that name that is no function': [[], given('{ page }', 'await page.land();'), { [HELP]: ['const land = 5;', 'export const how = () => { reads({ land }); waits(1); };'] }],
  'a field that is something of a function': [[], given('{ page }', 'await page.land();'), { [HELP]: ['function how() { waits(1); }', 'export const kits = { land: how.name };'] }],
  'what a file leaves for all under a name that the test file gives something': [['const dutch = () => read();'], back('dutch();'), { [SETUP]: ['globalThis.dutch = () => waits(1);'] }],
  'a function that is handed to a call': [[], given('{ page }', 'await page.land();'), { [HELP]: ['const land = () => waits(1);', 'export const how = () => { tells(two, land, 1); };'] }],
  'a function whose name is one of what a file leaves for itself': [[], back('dutch();'), { [SETUP]: ['how.globalThis.dutch = () => waits(1);', 'dutch = 5;'] }],
  'what an object is handed that is no global': [[], back('dutch();'), { [SETUP]: ['Object.assign(how, { dutch: () => waits(1) });'] }],
  'the other names of a file whose default is taken': [["import { default as land } from './helpers';"], back('land();'), { [HELP]: ['export default function sail() { read(); }', 'export function lends() { waits(1); }'] }],
})) test(`a name leads to nothing by its word alone: ${what}`, () => {
  const { off, guarded } = answered(item, false);
  assert.deepEqual([off, guarded.length], [[], 1]);
});

test('an answer hides no mute: the check stood in what a file leaves for all that the item did not change, and the test file takes', () => {
  const { places, ...told } = answered([["import './setup';"], back('dutch();'), { [SETUP]: ['globalThis.dutch = () => { waits(1); };'] }], true);
  assert.deepEqual(placesOf(told), places.map(refusedAt));
});
