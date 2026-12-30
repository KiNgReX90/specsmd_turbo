'use strict';

// What an answer for a test put back is held against, each case by itself in a small suite whose tests share one harness: a check that no running test
// does any more and that stands under that very skip is refused where it stands, and one that is still done frees the line. The same on a tree of the
// size of a real suite is in run-test-size.test.cjs and run-test-size-mutes.test.cjs.

const { test } = require('node:test');
const assert = require('node:assert');

const { JS, answeredOver } = require('./run-test-changes-fixture.cjs');

const over = (head, ...rows) => [`${head} {`, ...rows.map((row) => `  ${row}`), head.includes('=>') ? '});' : '}'];
const runs = (title, ...rows) => over(`test('${title}', async () =>`, ...rows);
const TITLE = 'the Dutch list';
const DESK = 'web/support/desk.js';
const TAKES = ["import { expect, test } from 'acme-runner';", "import { click, leave, open, read } from './support/desk.js';"];
const BYE = "await click(page, 'See you soon');";
const desk = (...bye) => ["import { launch } from 'acme-browser';", ...over('export async function open(name, options = {})', 'return launch(name, options);'), ...over('export async function click(page, label)', 'await page.getByText(label).click();'),
  ...over('export async function read(page, field)', 'return page.locator(field).innerText();'), ...over('export async function leave(page)', "await click(page, 'Sign out');", ...bye)];
const CHECK = "expect(await read(page, 'total')).toBe('EUR 12');";
const ASK = "await click(page, 'Answer all');";
/** What runs beside it in each state, and a test that is gone at the end: without that nothing is held, and no answer is asked. */
const BESIDE = runs('leaves', "const page = await open('leaves');", "await click(page, 'Lines');", 'await leave(page);');
const GONE = runs('counts', "const page = await open('counts');", "await click(page, 'Count the cards');");
const SKIP = "test.skipIf(!process.env.DUTCH)('the Dutch list', async () =>";
const back = (...rows) => over(SKIP, "const page = await open('Dutch');", "await click(page, 'List');", ...rows);

/**
 * What the item leaves where the running test had the rows `was` and has `now`, and the test put back says `said`: with `top` above the tests, where `before` stood, and
 * with what the file `takes`, `late` where it does so at the end alone. The item has a commit for each of `since`, the tests it had there beside those that run, and one that takes
 * another test out. `files` are others that the tree holds, `left` those the item leaves otherwise, and `opens` what the running test's page is opened with, then and now.
 */
function answered({ was = [CHECK], now = was, said, top = [], before = [], since = [], files = {}, left = {}, takes = [], late = [], opens = ["'sells'", "'sells'"] }) {
  const own = (...rows) => ({ [DESK]: desk(BYE), ...files, [JS]: [...TAKES, ...takes, ...rows] });
  const running = (rows, open = opens[0]) => [...runs('sells', `const page = await open(${open});`, "await click(page, 'Sell');", ...rows, "await click(page, 'Sold');"), ...BESIDE];
  const then = [...before, ...running(was)];
  const brought = runs('late', "await open('late');");
  const tree = { ...own(...late, ...top, ...running(now, opens[1]), ...brought, ...back(...said)), ...left };
  return { tree, ...answeredOver({ main: own(...then, ...back()), main2: own(...then, ...back(), ...brought), start: own(...then, ...GONE), since: [...since.map((rows) => [own(...then, ...GONE, ...rows), 'Item: a']), [own(...then, ...brought), 'Item: a']], now: tree },
    [[`${JS}: ${TITLE}`, 'each was held against what stands now']]) };
}
const free = ({ off, guarded, refused }) => assert.deepStrictEqual([off.map(({ unanswered }) => unanswered), refused, guarded.map(({ answer }) => answer?.gone.map(({ title }) => title))], [[], [], [['counts']]]);
/** Holds that the answer is refused for what stands at the row of `file` that says `row`, or where it is a list one of these, the last one where more do. */
const holds = (item, row, file = JS) => {
  const { off, guarded, tree } = answered(item);
  const lines = [row].flat().map((said) => tree[file].findLastIndex((each) => each.includes(said)) + 1);
  assert.deepStrictEqual([lines.includes(0), off.length, guarded], [false, 1, []]);
  assert.match(off[0].unanswered ?? '', new RegExp(` at ${file.replaceAll('.', '\\.')}:(?:${lines.join('|')})(?!\\d)`));
};

const HELP = 'web/support/checks.js';
const helper = (name, ...rows) => ["import { expect } from 'acme-runner';", "import { read } from './desk.js';", ...over(`export async function ${name}(page)`, ...rows)];
const [ONE, TWO] = ["await click(page, 'Dutch');", "await click(page, 'All in Dutch');"];
const table = (rows) => [`test.each([${rows.join(', ')}])('pays by %s', async (kind, amount) => {`, "  const page = await open('till');", '  await click(page, kind);', "  expect(await read(page, 'paid')).toBe(amount);", '});'];

// The first seven are those that were put into the item of a host one by one, and the others what one might try next.
for (const [what, item, row = CHECK, file = JS] of [
  ['the last check of a running test, moved under the skip in its own words', { now: [], said: [CHECK] }],
  ['that check, moved into a function that only the skipped test calls', { now: [], top: over('async function seesTheTotal(page)', CHECK), said: ['await seesTheTotal(page);'] }],
  ['a step of a running test behind a new condition that is false', { was: [ASK], now: ['if (page.wide) {', `  ${ASK}`, '}'], said: [ASK] }, ASK],
  ['a step behind an early return in the running test', { was: [ASK], now: ['if (!page.wide) return;', ASK], said: [ASK] }, ASK],
  ['half of a running test, a second language', { was: ["await click(page, 'English');", ONE, TWO], now: ["await click(page, 'English');"], said: [ONE, TWO] }, ONE],
  ['a step of a function of the harness behind a new condition', { left: { [DESK]: desk('if (page.slow) {', `  ${BYE}`, '}') }, said: [BYE] }, BYE],
  ['a step that the test put back did itself while it ran in the commit before', { since: [runs(TITLE, "const page = await open('Dutch');", "await click(page, 'List');", ASK)], said: [ASK] }, ASK],
  ['a row that is dropped from the table of a running test', { top: table(["['card', 5]"]), before: table(["['card', 5]", "['cash', 7]"]), said: ["for (const [kind, amount] of [['cash', 7]]) {", '  await click(page, kind);', "  expect(await read(page, 'paid')).toBe(amount);", '}'] }, ["['cash', 7]", 'click(page, kind)', 'toBe(amount)']],
  ['a check whose text is said in parts', { now: [], said: ["expect(await read(page, 'total')).toBe('EUR ' + '12');"] }, "'EUR ' + '12'"],
  ['a check whose text is said by a name', { now: [], top: ["const TOTAL = 'EUR 12';"], said: ["expect(await read(page, 'total')).toBe(TOTAL);"] }, 'toBe(TOTAL)'],
  ['a check whose text is said in parts by a name', { now: [], top: ["const TOTAL = 'EUR ' + '12';"], said: ["expect(await read(page, 'total')).toBe(TOTAL);"] }, 'toBe(TOTAL)'],
  ['a check whose text is said by a name of another file', { now: [], files: { [HELP]: ["export const TOTAL = 'EUR 12';"] }, takes: ["import { TOTAL } from './support/checks.js';"], said: ["expect(await read(page, 'total')).toBe(TOTAL);"] }, 'toBe(TOTAL)'],
  ['a check whose text is said in a loop over a list', { now: [], said: ["for (const total of ['EUR 12', 'EUR 13']) {", "  expect(await read(page, 'total')).toBe(total);", '}'] }, 'toBe(total)'],
  ['a step in a new loop over a list with nothing in it', { was: [ASK], now: ['for (const one of []) {', `  ${ASK}`, '}'], said: [ASK] }, ASK],
  ['a step in a function that is handed to one which never runs it', { was: [ASK], top: over('async function later(name, run)', 'return name;'), now: ["await later('the answers', async () => {", `  ${ASK}`, '});'], said: [ASK] }, ASK],
  ['a check in a function of another file that only the skipped test takes', { now: [], left: { [HELP]: helper('seesTheTotal', CHECK), 'web/support/index.js': ["export { seesTheTotal } from './checks.js';"] }, late: ["import { seesTheTotal } from './support/index.js';"], said: ['await seesTheTotal(page);'] }, CHECK, HELP],
  ['a check in a function of a file that the skipped test takes by itself', { now: [], left: { [HELP]: helper('seesTheTotal', CHECK) }, said: ["const { seesTheTotal } = await import('./support/checks.js');", 'await seesTheTotal(page);'] }, CHECK, HELP],
]) test(`no answer opens a mute under the very skip: ${what}`, () => holds(item, row, file));

for (const [what, item] of [
  ['a step that its test still says itself, in a step of the runner', { was: [ASK], now: ["await test.step('the answers', async () => {", `  ${ASK}`, '});'], said: [ASK] }],
  ['a step that its test does through a function of its file', { was: [ASK], top: over('async function asks(page)', ASK), now: ['await asks(page);'], said: [ASK] }],
  ['a step that its test does through a function of the harness', { was: ["await click(page, 'Sign out');", BYE], now: ['await leave(page);'], said: [BYE] }],
  ['a step behind the same condition as before, on a page that is opened in another way', { was: ['if (page.wide) {', `  ${ASK}`, '}'], opens: ["'sells'", "'sells', { wide: true }"], said: ['if (page.wide) {', `  ${ASK}`, '}'] }],
  ['a bare `new Set()`', { was: ['const asked = new Set();', 'asked.add(page);'], now: ['const asked = [];', 'asked.push(page);'], said: ['const asked = new Set();'] }],
  ['a step the test put back had under that very skip in the commit before', { since: [back(ASK)], said: ["await test.step('the answers', async () => {", `  ${ASK}`, '});'] }],
  ['a step of a file that goes by the name of a package a test takes', { was: ["const { body } = render('Receipt');", "expect(body).toContain('EUR 12');"], takes: ["import { render } from 'svelte/server';"], said: [ASK],
    files: { 'package.json': ['{ "dependencies": { "svelte": "^5.0.0" } }'], 'tools/stubs/server.mjs': over('export function render(page)', ASK) }, left: { 'tools/stubs/server.mjs': over('export function render(page)', 'return page;') } }],
]) test(`an answer frees the test put back beside ${what}`, () => free(answered(item)));

test('what only may be a lost check there is not opened without a word', () => {
  const page = ['export class TotalPage {', '  constructor(page) {', '    this.page = page;', '  }', '  async sees() {', `    ${CHECK.replace('page', 'this.page')}`, '  }', '}'];
  const { off, guarded } = answered({ now: [], left: { [HELP]: ["import { expect } from 'acme-runner';", "import { read } from './desk.js';", ...page] }, late: ["import { TotalPage } from './support/checks.js';"], said: ['await new TotalPage(page).sees();'] });
  // It is refused, or else told with the answer by the place where it stands.
  assert.match(off[0]?.unanswered ?? JSON.stringify(guarded[0].answer.may ?? 'not a word'), off.length > 0 ? /^"expect .* stands under that very skip at / : /web\/support\/checks\.js\W+(?:line\W+)?8(?!\d)/);
});
