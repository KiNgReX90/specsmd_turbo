'use strict';

// What a step under a skip runs (run-test-walk.cjs) is asked for each step that is said there, of a function that such a step runs too. In a harness whose
// files take each other each of those runs nearly all of it, so the work goes by the square of its size: that is what the limit is held against.

const assert = require('node:assert/strict');
const test = require('node:test');

const followed = require('./run-test-followed.cjs');
const { followedOver } = followed;
let asked = 0;
// What a name gives in a file is asked of that.
followed.followedOver = (states, near) => followedOver({ ...states, ownAt: (...one) => { asked += 1; return states.ownAt(...one); } }, near);
const signs = require('./run-test-signs.cjs');
const { toldIn } = signs;
let held = 0;
const lefts = new Set();
// Whether what stands there tells of a lost step is asked of that, and what no running test hands on of the step by the last it is given.
signs.toldIn = (...one) => { held += 1; const left = one.pop(); return toldIn(...one, () => { const some = left(); lefts.add(some); return some; }); };
// First, since it tells how much is read by what it puts in place of run-test-went.cjs.
const { madeOf } = require('./run-test-made-fixture.cjs');
const { JS, answeredOver } = require('./run-test-changes-fixture.cjs');
const { statesOver } = require('./run-test-states.cjs');
const { saidIn } = require('./run-test-tokens.cjs');

const [PARTS, EACH] = [14, 10];
const [FIRST, TITLE, SHOP] = ['tests/shop/answers.test.js', 'the answering case is sent', 'tests/shop/sells.test.js'];
const TAKES = ["import { expect, test } from 'acme-runner';", "import * as desk from '../support';", ''];
const over = (head, ...rows) => [`${head} => {`, ...rows.map((row) => `  ${row}`), '});'];
const named = (title) => `test('${title}', async ({ page })`;
/** A part of the harness: each of its functions calls two of the next part, and what it is handed by a method that a class of another function has. */
const part = (at) => {
  const next = (at + 1) % PARTS;
  return [`import * as next from './part-${next}';`, ...Array.from({ length: EACH }, (_, own) => [
    `export async function does${at}x${own}(page, label) {`, `  await page.locator('.button-${at}-${own}').click();`,
    ...[own, (own + 1) % EACH].map((other) => `  await next.does${next}x${other}(page, label);`), `  await label.shows${at}x${(own + 1) % EACH}(page);`, '}',
    `export class Desk${at}x${own} {`, `  async shows${at}x${own}(page) {`, `    await page.press('Key ${at}-${own}');`, '  }', '}',
  ]).flat()];
};
const HARNESS = {
  'tests/support/index.js': Array.from({ length: PARTS }, (_, at) => `export * from './part-${at}';`),
  ...Object.fromEntries(Array.from({ length: PARTS }, (_, at) => [`tests/support/part-${at}.js`, part(at)])),
};
const sells = (rows, ...more) => ({ [SHOP]: [...TAKES, ...over(named('sells a card'), "await page.fill('Card');", ...rows), ...more] });
const LOST = ["await page.press('Key 3-4');", "await vault.seals('Card');"];
const KEPT = over(named('all go out'), "await page.fill('All');");
const back = (...rows) => ({ [FIRST]: [...TAKES, ...KEPT, ...over(named(TITLE).replace('test', 'test.skipIf(!process.env.SHOP_BUYER)'), "await page.fill('Answers');", ...rows)] });

test('a test put back that runs a harness whose functions each run nearly all of it is judged by what each step there runs, and that is worked out once for all', () => {
  const made = madeOf({
    base: { 'package.json': ['{"name":"acme-shop","type":"module","devDependencies":{"acme-runner":"1"}}'], ...HARNESS, ...sells(LOST, ...over(named('sells no card'), "await page.fill('None');")), ...back() },
    later: { 'docs/later.md': ['x'] }, start: { [FIRST]: [...TAKES, ...KEPT] },
    commits: [sells([]), back("await desk.does1x1(page, 'Late');")], foldAt: 1, first: FIRST, title: TITLE,
  });
  const { off, load, guarded: [{ answer }] } = made.answered();
  // It was 1,080,006 and 497,279 where each step was followed anew, and one that it met weighed as much as a character that is read.
  assert.ok(asked < 20000, `${asked} times it was asked what a file gives`);
  assert.ok(load.weight < 200000, `it weighs ${load.weight}`);
  // Each of its functions presses a key by a method that nothing calls by its name.
  assert.deepEqual([off, answer.may.length, new Set(answer.may.map(({ at }) => at.file)).size], [[], PARTS * EACH, PARTS]);
});

const PLAIN = "test('plain', () => { plain(); });";
/** What an answer tells, `may` by its place and `gone`, where the running tests say `then` no more, the test put back says `rows` and both take the harness of `files` by `takes`. */
const toldBy = ({ then, left, rows, takes, files }) => {
  const said = (...more) => [...takes, ...over("test('sells', ()", ...left, ...more), ...['lends', 'tills'].flatMap((name) => over(`test('${name}', ()`, 'checks(6);', 'checks(7);')), PLAIN];
  const skipped = (...some) => over("test.skip('the Dutch list', async ({ page })", 'read();', ...some);
  const { off, guarded: [{ answer } = {}] } = answeredOver({ main: { [JS]: [PLAIN, ...skipped()] }, start: { [JS]: [...said(then), ...over("test('counts', ()", 'counts(9);')], ...files },
    now: { [JS]: [...said(), ...skipped(...rows)], ...files } }, [[`${JS}: the Dutch list`, 'held side by side']]);
  assert.deepEqual(off, []);
  return { may: answer.may?.map(({ step }) => step), gone: answer.gone.map(({ title, step, at }) => [title, step, at]) };
};
const LOOKS = ['export class Card {', '  looks() {', '    expect(9).toBe(5);', '  }', '}'];
for (const [what, call, ...helpers] of [
  ['a method of a class that is called on what the runner hands the test', "page . checks ( 'Till' )", 'export class Till {', '  async checks(what) {', '    expect(9).toBe(5);', '  }', '}'],
  ['a method that a function calls on what it is handed', "how . checks ( 'Till' )", 'export function checks(what) {', '  what.looks();', '}', ...LOOKS],
  ['a method that a function of that function calls', "how . checks ( 'Till' )", 'export function checks(what) {', '  opens(what);', '}', 'function opens(what) { what.looks(); }', ...LOOKS],
]) {
  test(`a check that is lost is told by the call under the skip where only ${what} says its value`, () => {
    assert.deepEqual(toldBy({ then: 'checks(5);', left: ['checks(6);', 'checks(4);'], rows: [`${call};`], takes: ["import * as how from './helpers';"], files: { 'web/helpers.js': helpers } }).may, [call]);
  });
}

test('a check that is lost is told as one that came back where helpers that call each other in a circle say its value', () => {
  const helpers = ['export function checks(what) {', '  opens(what);', '}', 'function opens(what) { if (what) checks(what); expect(9).toBe(5); }'];
  const { gone } = toldBy({ then: 'checks(5);', left: ['checks(6);', 'checks(4);'], rows: ["how.checks('Till');"], takes: ["import * as how from './helpers';"], files: { 'web/helpers.js': helpers } });
  assert.deepEqual(gone, [['counts', undefined, undefined], ['sells', 'checks ( 5 )', { file: 'web/helpers.js', line: 4 }]]);
});

/** So many steps under the skip that have nothing to do with what is lost, with `rows` between them, far apart. */
const amid = (many, ...rows) => Array.from({ length: many }, (_, at) => `later('row ${at}', ${at + 100});`).flatMap((row, at) => (at % (many / 4) === 0 && rows[(4 * at) / many - 1] ? [rows[(4 * at) / many - 1], row] : [row]));
const HELPERS = { takes: ["import * as how from './helpers';"], files: { 'web/helpers.js': ['export function opens(what) { expect(9).toBe(5); }'] } };
for (const [what, then, rows, may, more] of [
  ['says a value of it', 'checks(5);', ['shows(5).checks;', 'how.checks({ sum: 5 });', 'checks(8);'], ['shows ( 5 ) . checks', 'how . checks ( { sum : 5 } )']],
  ['alone runs what says a value of it', 'checks(5);', ['how.opens(checks);', 'how.opens(card);', 'how.opens(checks, 1);'], ['how . opens ( checks )', 'how . opens ( checks , 1 )'], HELPERS],
  ['says a name of it beside one whose value does not show', "checks('All');", ['checks(page.kind);', 'checks(kind);', 'opens(kind);'], ['checks ( page . kind )', 'checks ( kind )']],
  ['says a value of it, where it calls nothing', "'All' + 'Till';", ['kind + kind;', "opens('All');", "'Till' + 1;"], ["opens ( 'All' )", "'Till' + 1"]],
]) test(`a lost step is held only against what can tell of it, and is told by the same in the same order: what ${what}`, () => {
  held = 0;
  lefts.clear();
  const { may: told, gone } = toldBy({ then, left: ['checks(6);', 'checks(4);'], rows: amid(1000, ...rows), takes: [], files: {}, ...more });
  assert.deepEqual([told, gone.map(([title]) => title)], [may, ['counts', 'sells']]);
  assert.ok(held <= 10, `it is held against ${held} of what stands there`);
  assert.ok(lefts.size <= 1, `what is left of it is worked out ${lefts.size} times`);
});

test('a call is told by what stands beside its own file, also where another file with the same text is run before it', () => {
  const HELP = ["import { page } from './page';", 'export function opens() { page(); }'];
  const files = Object.fromEntries(['shop', 'desk'].flatMap((name, at) => [[`web/support/${name}/help.js`, HELP], [`web/support/${name}/page.js`, [`export function page() { waits(${at + 1}); }`]]]));
  const takes = ['shop', 'desk'].map((name) => `import * as ${name} from './support/${name}/help';`);
  const told = toldBy({ then: 'waits(1);', left: ['other();'], rows: ['desk.opens();', 'shop.opens();'], takes, files });
  assert.deepEqual(told.may, ['shop . opens ( )', 'waits ( 2 )']);
});

test('a file that the script of a component names in a comment is none that it takes, whatever its markup says', () => {
  const files = { 'web/late.js': ['waits(9);', 'export function late() { waits(8); }'], 'web/hall.js': ['export function land() { waits(1); }'],
    'web/desk.svelte': ['<script lang="ts">', '  // The rows are what `./late.js` has.', "  import { land } from './hall.js';", '  /** Not by `./late.js`. */', '  export function lands() { land(); }', '</script>', "<p>Don't</p>"],
    'web/by.test.js': ["import * as desk from './desk.svelte';"] };
  assert.deepEqual(surelyDone(files, 'desk . lands ( )'), ['waits ( 1 )']);
});

/** The waits that a step of `web/by.test.js` surely does which says the tokens `said`. */
function surelyDone(files, said) {
  const git = ([asks, , place]) => (asks === 'ls-files' ? Object.keys(files).join('\0') : files[place.slice(3)].join('\n'));
  const { walk } = followedOver(statesOver({ at: () => ({ whole: false }), git, files: [], every: [] }), []);
  const own = said.split(' ');
  return walk('', 'web/by.test.js', [{ ...saidIn(own), said: own, gives: [], waits: [], key: said }]).filter(({ far, step: { key } }) => !far && /^waits/.test(key)).map(({ step: { key } }) => key).sort();
}
for (const [what, takes, said, kit, found] of [
  ['a file does by itself where something is taken of it', 'import { kit }', 'kit . land ( )', ['waits(2);', 'export function land() { waits(1); }'], ['waits ( 1 )', 'waits ( 2 )']],
  ['a file gives by default where nothing in it goes by the name that is said', 'import { kit }', 'kit . moor ( )', ['export default function () { waits(3); }', 'export function land() { waits(1); }'], ['waits ( 3 )']],
  ['a file makes of the name of the runner that a test takes there', 'import { test }', 'cart . land ( )', ['export const test = base.extend({', '  cart: async ({ page }, use) => { waits(4); },', '});'], ['waits ( 4 )']],
]) test(`a step runs what ${what}`, () => {
  const files = { 'web/kit.js': kit, 'web/desk.js': ["import * as kit from './kit';", 'export { kit };', "export { test } from './kit';"], 'web/by.test.js': [`${takes} from './desk';`] };
  assert.deepEqual(surelyDone(files, said), found);
});
