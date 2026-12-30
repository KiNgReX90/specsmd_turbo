'use strict';

// A made tree of the size of a real suite, for what an answer for a test put back is held against (run-test-size.test.cjs): forty
// files with some 500 tests that all drive one harness of common words, `click`, `wait`, `read`, `text`, page objects and helpers that
// take each other in, six hundred files of the product that say the same words and take each other in as well, files of data and a
// stub that go by the name of a helper or of a package, and an item of a dozen commits with a fold in it that changes some eighty
// files. It is made by a loop, and what an item leaves of it is told by `edit`, a change of a few of its rows.

const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const went = require('./run-test-went.cjs');

const { wentOver } = went;
// Before run-test-put-back.cjs takes it: what an answer was held against is told by nothing it prints.
went.wentOver = (...given) => {
  const over = wentOver(...given);
  const { weigh } = over;
  over.weigh = (ask) => { loads.push(weigh(ask)); return loads.at(-1); };
  return over;
};
const { answersOver } = require('./run-test-answer.cjs');
const { testsChanged } = require('./run-test-changes.cjs');
const { tempDir } = require('./test-temp.cjs');

const DIFF = ['diff', '--cached', '--no-renames', '--no-color', '--no-ext-diff', '--no-textconv'];
const LANGUAGES = ['English', 'Dutch', 'German'];
const FIRST = 'tests/shop/answers.test.js';
const TITLE = 'the answering case is sent to the buyer';
const DESK = 'tests/support/desk.js';
const CART = 'tests/support/pages/cart.js';
/** What stands by the last name of a package that the tests take, `svelte/server`. */
const STUB = 'scripts/tester/stubs/server.mjs';
/** The last step of the test put back, which the item first puts in by itself, and at the end in a step of its own. */
const SEEN = "await wait(page, 'Seen by the buyer');";
const two = (at) => String(at).padStart(2, '0');
const pageOf = (at) => `tests/shop/page-${two(at)}.test.js`;
const partOf = (area, part) => `src/lib/area-${two(area)}/part-${two(part)}.js`;

const inner = (rows, by = '  ') => rows.map((row) => `${by}${row}`);
const makes = (head, ...rows) => [`${head} {`, ...inner(rows), '}', ''];
const tests = (title, ...rows) => [`test('${title}', async () => {`, ...inner(rows), '});', ''];

/** The harness as the item found it, or as it leaves it for `now`: every test drives it, and it calls itself. */
const desk = (now) => [
  "import { launch } from 'acme-browser';", "import { whenReady } from './ready.js';", "import { priceOf } from '../../src/lib/money.js';", '',
  "const LABELS = { open: 'Open', save: 'Save', send: 'Send' };", '',
  ...makes('export async function prepareDesk(name, options = {})', 'const page = await launch({ shop: name, wide: options.wide === true });',
    `await page.goto(\`/desk/\${name}${now ? '?tab=list' : ''}\`);`, 'await whenReady(page);', 'for (const row of options.rows ?? []) await fill(page, row.key, priceOf(row.amount));', 'return { page, wide: options.wide === true, language: options.language, close: () => page.close() };'),
  ...makes('function button(page, label)', `return page.locator(${now ? "'button', { hasText: LABELS[label] ?? label }" : '`button:text(${LABELS[label] ?? label})`'});`),
  ...makes('export async function click(page, label)', 'if (!(await button(page, label).isVisible())) await page.mouse.wheel(0, 400);', 'await button(page, label).click();', 'await whenReady(page);'),
  ...makes('export async function wait(page, what)', 'await page.waitForFunction((said) => document.body.innerText.includes(said), what);'),
  ...makes('export async function read(page, field)', `const said = await page.locator(\`[data-${now ? 'field' : 'name'}="\${field}"]\`).innerText();`, 'return said.trim();'),
  ...makes('export async function text(page, selector)', "return (await page.locator(selector).allInnerTexts()).join('\\n');"),
  ...makes('export async function fill(page, field, value)', 'await page.locator(`[name="${field}"]`).fill(String(value));'),
  ...makes('export async function count(page, selector)', 'return page.locator(selector).count();'),
  ...makes('export async function save(page)', "await click(page, 'save');", "await wait(page, 'All is saved');"),
  ...makes('export async function leave(page)', "await click(page, 'Sign out');", "await wait(page, 'See you soon');"),
  ...makes('export async function close(desk)', 'await desk.close();'),
];
const TAKES = ["import { beforeEach, describe, expect, test } from 'acme-runner';", "import { click, close, count, fill, leave, prepareDesk, read, save, text, wait } from '../support/desk.js';"];

/** What stands beside the harness for the tests: the readiness of a page, page objects that take each other in, values and languages. */
const support = (now) => ({
  [DESK]: desk(now),
  'tests/support/ready.js': makes('export async function whenReady(page)', `await page.waitForSelector('${now ? '[data-ready="true"]' : '.ready'}');`, 'await page.evaluate(() => document.fonts.ready);'),
  [CART]: ["import { click, count, fill, read, wait } from '../desk.js';", "import { CheckoutPage } from './checkout.js';", '', ...makes('export class CartPage', 'constructor(page) {', '  this.page = page;', '}', '',
    'async open(name) {', '  await click(this.page, `Cart of ${name}`);', "  await wait(this.page, 'Your cart');", '}', '', 'async add(card, amount) {', "  await fill(this.page, 'card', card);", "  await fill(this.page, 'amount', amount);", `  await click(this.page, '${now ? 'Put in the cart' : 'Add to the cart'}');`, '}', '',
    'async lines() {', "  return count(this.page, '.cart-line');", '}', '', 'async total() {', "  return read(this.page, 'total');", '}', '', 'async checkout() {', "  await click(this.page, 'Check out');", '  return new CheckoutPage(this.page);', '}')],
  'tests/support/pages/checkout.js': ["import { click, fill, read, wait } from '../desk.js';", "import { CartPage } from './cart.js';", '', ...makes('export class CheckoutPage', 'constructor(page) {', '  this.page = page;', '}', '',
    'async pay(kind) {', "  await fill(this.page, 'kind', kind);", "  await click(this.page, 'Pay now');", "  await wait(this.page, 'Thank you');", '}', '', 'async back() {', "  await click(this.page, 'Back to the cart');", '  return new CartPage(this.page);', '}', '', 'async number() {', "  return read(this.page, 'number');", '}')],
  'tests/support/pages/account.js': ["import * as shop from '../desk.js';", "import { CartPage } from './cart.js';", '', ...makes('export class AccountPage', 'constructor(page) {', '  this.page = page;', '}', '',
    'async open(name) {', '  await shop.click(this.page, `Account of ${name}`);', `  await shop.wait(this.page, '${now ? 'Your orders' : 'Your account'}');`, '}', '', 'async cart(name) {', '  const cart = new CartPage(this.page);', '  await cart.open(name);', '  return cart;', '}')],
  'tests/support/languages.js': ["import WORDS from './languages.json';", '', `export const LANGUAGES = [${LANGUAGES.map((one) => `'${one}'`).join(', ')}];`, 'export const wordsOf = (language) => WORDS[language];'],
  'tests/support/languages.json': [JSON.stringify(Object.fromEntries(LANGUAGES.map((one) => [one, { title: `The shop in ${one}`, total: `Total in ${one}` }])))],
  'tests/support/inventory.js': ["import { keyOf } from '../../src/lib/cards.js';", '', ...makes('export function cards(many)', "return Array.from({ length: many }, (_, at) => ({ key: keyOf('card', at), amount: 5 * (at + 1) }));")],
  'tests/support/store.js': ["import * as store from '../../src/lib/area-00/part-00.js';", "import { cards } from './inventory';", '', ...makes('export async function seed(name)', 'const rows = cards(3);', 'await store.keep(name, rows);', 'return rows;')],
});

/** Whether a part of the product takes no other one in: each that is changed is such an end. */
const isEnd = (at) => at % 10 === 4;
/** A file of the product: it says what the harness says, and takes two others in that do so too, by names that go on from file to file, or is an end. */
function part(area, at, now) {
  const [next, other] = [(at + 1) % 20, (at * 7 + 3) % 20].map((one) => two(isEnd(one) ? one + 1 : one));
  const [near, far] = [`./part-${next}.js`, `../area-${two((area + 1) % 30)}/part-${other}`];
  return [
    ...(isEnd(at) ? [] : [`import { open as openNext, read as readNext, text } from '${near}';`, `import { click, count, desk as shelf, wait } from '${far}';`]), "import { priceOf } from '$lib/money.js';", '',
    ...(isEnd(at) ? ['const openNext = (page) => page;', 'const readNext = (page, field) => page.rows[field];', 'const text = (page, field) => page.rows[field];', 'const click = (page, label) => page.press(label);', 'const count = (page) => page.rows.length;', 'const wait = (page) => page.settled;', 'const shelf = { text: (page) => page.title };', ''] : []),
    `const NAME = 'part ${area}-${at}';`, 'const kept = new Map();', '',
    ...makes('export function keep(name, rows)', 'kept.set(name, rows);', 'return rows.length;'),
    ...makes('export function open(page, name)', 'if (!page) return openNext(page, name);', `return click(page, \`\${name} ${now ? 'of' : 'in'} \${NAME}\`);`),
    ...makes('export function read(page, field)', "const said = text(page, field) ?? '';", 'return said === NAME ? readNext(page, field) : said;'),
    ...makes('export function fill(page, field, value)', 'const row = { field, value: priceOf(value) };', 'wait(page, field);', 'return count(page, field) + keep(shelf.text(page), [row]);'),
    'export const desk = {', '  async click(page, label) {', '    await open(page, label);', '  },', '  text(page) {', '    return read(page, NAME) ?? shelf.text(page);', '  },', '  close: (page) => wait(page, NAME),', '};', '',
    'export { click, count, text, wait };',
  ];
}
/** The files of the product the item changes: thirty of six hundred. */
const isChanged = (area, at) => area < 15 && isEnd(at);
const product = (now) => ({
  'src/lib/money.js': makes('export function priceOf(amount)', "return `EUR ${Number(amount).toFixed(2)}`;"),
  'src/lib/cards.js': makes('export function keyOf(kind, at)', "return `${kind}-${at}`;"),
  ...Object.fromEntries(Array.from({ length: 600 }, (_, one) => [Math.floor(one / 20), one % 20]).filter(([area, at]) => !now || isChanged(area, at)).map(([area, at]) => [partOf(area, at), part(area, at, now)])),
});
/** What goes by the bare name of a helper, or by that of a package, in another folder: data of the shop, and a stub that says what the tests say. */
const namesakes = (now) => ({
  ...Object.fromEntries(['inventory', 'languages', 'store', 'desk', 'cart', 'ready'].map((name, at) => [`promo/${at % 2 ? 'spring' : 'summer'}/${name}.json`,
    JSON.stringify(Array.from({ length: 150 }, (_, row) => ({ key: `${name} ${row}`, click: `Open ${row}`, wait: `Shop ${row}`, read: 'title', text: `The card ${row} of the ${name}` })), null, 1).split('\n')])),
  'src/lib/session/ready.js': makes('export function whenReady(page)', "return wait(page, 'Shop 3-1');"),
  [STUB]: ["import { click, wait } from '../../../tests/support/desk.js';", '', ...makes('export async function render(page, props)', ...(now ? [] : [SEEN]), 'await wait(page, `Printed ${props.name}`);')],
});

/** How a page's test of its mail is skipped: by a condition, or whatever comes, where the item lets that run again. */
const mails = (at, now) => (at % 10 === 2 ? '.skipIf(!process.env.SHOP_MAIL)' : now ? '' : '.skip');
/** Page `at`: a dozen tests as a suite has them, one step in three of which the item says in other words. Each of `gone` stands there no more. */
function page(at, now, gone = []) {
  const step = (each, then, next) => (now && (at + each) % 3 === 0 ? next : then);
  const [id, area] = [(each) => `${at}-${each}`, two(at % 30)];
  const opens = (each, more = '') => [`const desk = await prepareDesk('case ${id(each)}'${more});`, 'const { page } = desk;'];
  const all = [
    ...[1, 2, 3, 4].map((each) => [`page ${at} sells card ${each} to a guest`, ...opens(each), `await click(page, '${step(each, 'Open', 'Show')} ${id(each)}');`, `await fill(page, 'amount', ${each});`, 'await save(page);',
      `await wait(page, '${step(each + 1, 'Shop', 'The shop')} ${id(each)}');`, `expect(await text(page, '.lines')).toContain('line ${id(each)}');`, `expect(await read(page, 'title')).toContain('Card ${id(each)}');`, 'await close(desk);']),
    ...[5, 6].map((each) => [`page ${at} pays order ${each} from the cart`, ...opens(each, ', { rows: cards(2) }'), 'const cart = new CartPage(page);', `await cart.open('buyer ${id(each)}');`, `await cart.add('gift card ${id(each)}', ${each});`, `expect(await cart.total()).toBe('${step(each, 'EUR', 'Total')} ${each * 5}');`,
      'const checkout = await cart.checkout();', `await checkout.pay('${each % 2 ? 'card' : 'cash'}');`, `expect(await checkout.number()).toMatch(/^${at}-/);`, 'await close(desk);']),
    [`page ${at} keeps what it was given`, ...opens(7), `const rows = await seed('kept ${id(7)}');`, ...step(7, [`await click(page, 'Keep ${id(7)}');`], [`await click(page, 'Hold ${id(7)}');`]), 'const seen = new Set();', 'for (const row of rows) seen.add(row.key);', 'expect(seen.size).toBe(3);', 'await close(desk);'],
    [`page ${at} counts what its part keeps`, `const ${at % 2 ? '{ keep }' : 'part'} = await import('../../src/lib/area-${area}/part-0${at % 10}.js');`, `expect(${at % 2 ? '' : 'part.'}keep('${step(8, 'own', 'other')} ${id(8)}', cards(${at + 1}))).toBe(${at + 1});`],
  ].filter(([title]) => !gone.includes(title)).flatMap(([title, ...rows]) => tests(title, ...rows));
  const loop = (name, ...rows) => (gone.includes(`${at} ${name}`) ? [] : ['for (const language of LANGUAGES) {', ...inner([`test(\`page ${at} ${name} in \${language}\`, async () => {`, ...inner(rows), '});']), '}', '']);
  return [
    ...TAKES, "import { CartPage } from '../support/pages/cart.js';", "import { LANGUAGES, wordsOf } from '../support/languages.js';", "import { cards } from '../support/inventory';", "import { seed } from '../support/store.js';", ...(at % 4 === 1 ? ["import { render } from 'svelte/server';"] : []), '',
    ...all,
    ...loop('greets', `const desk = await prepareDesk('greeting ${id(9)}', { language });`, `expect(await read(desk.page, 'title')).toBe(wordsOf(language).title);`, `await wait(desk.page, 'Welcome to ${id(9)}');`, 'await close(desk);'),
    ...(at % 2 ? loop('adds up', `const desk = await prepareDesk('sum ${id(10)}', { language, rows: cards(3) });`, `expect(await text(desk.page, '.total')).toContain(wordsOf(language).total);`, `expect(await count(desk.page, '.sum-${at}')).toBe(3);`, 'await close(desk);') : []),
    `test.each([['card', ${at}], ['cash', ${at + 1}]])('page ${at} takes %s', async (kind, amount) => {`, ...inner([`const desk = await prepareDesk('till ${id(11)}');`, "await fill(desk.page, 'kind', kind);", "await fill(desk.page, 'amount', amount);", `await click(desk.page, '${step(11, 'Take it', 'Take this')} ${id(11)}');`, 'await close(desk);']), '});', '',
    `describe('the list of page ${at}', () => {`, ...inner(['let desk;', 'beforeEach(async () => {', `  desk = await prepareDesk('list ${id(12)}');`, `  await click(desk.page, 'List ${id(12)}');`, '});', '',
      ...tests(`page ${at} shows its list`, `await wait(desk.page, '${step(12, 'Listed', 'The list')} ${id(12)}');`, `expect(await count(desk.page, '.row')).toBe(${at + 2});`, 'await leave(desk.page);'), ...tests(`page ${at} sorts its list`, `await click(desk.page, 'Sort ${id(13)}');`, `expect(await text(desk.page, '.row')).toMatch(/^${at}/);`)]), '});', '',
    ...(at % 4 === 1 ? tests(`page ${at} prints its receipt`, `const { body } = render('Receipt', { props: { name: '${id(14)}' } });`, `expect(body).toContain('${step(14, 'Receipt', 'The receipt')} ${id(14)}');`) : []),
    ...(at % 5 === 2 ? tests(`page ${at} mails its receipt`, ...opens(15), `await click(page, 'Mail ${id(15)}');`, 'await close(desk);').map((row) => row.replace(/^test\(/, `test${mails(at, now)}(`)) : []),
  ];
}

const HEAD = [...TAKES, "import { AccountPage } from '../support/pages/account.js';", "import { CartPage } from '../support/pages/cart.js';", "import { cards } from '../support/inventory';", "import { seed } from '../support/store.js';", ''];
/** The tests that run in the file of the test put back: each does a step that this says as well, and still does it for `now`, in another way. */
const kept = (now) => [
  ...(now ? makes('async function sendAll(page)', "await click(page, 'Send all answers');", "await wait(page, 'Every answer is sent');") : []),
  ...tests('a question stands in its list', "const desk = await prepareDesk('questions');", 'const { page } = desk;', "await click(page, 'Questions');", ...(now ? ["await test.step('the answers', async () => {", "  await click(page, 'Answer all');", '});'] : ["await click(page, 'Answer all');"]), "expect(await read(page, 'title')).toBe('Questions');", 'await close(desk);'),
  ...tests('all answers go out at once', "const desk = await prepareDesk('answers at once');", 'const { page } = desk;', ...(now ? ['await sendAll(page);'] : ["await click(page, 'Send all answers');", "await wait(page, 'Every answer is sent');"]), "expect(await count(page, '.open')).toBe(0);", 'await close(desk);'),
  ...tests('a wide desk has its lines beside it', `const desk = await prepareDesk('lines'${now ? ', { wide: true }' : ''});`, 'const { page } = desk;', 'if (desk.wide) {', "  await click(page, 'Lines beside it');", '}', "expect(await count(page, '.beside')).toBe(1);", 'await close(desk);'),
  ...tests('a buyer is greeted in two languages', "const desk = await prepareDesk('greeted', { language: 'English' });", 'const { page } = desk;', "await wait(page, 'Good morning in English');", "expect(await read(page, 'greeting')).toBe('Hello');",
    "await click(page, 'Dutch');", "await wait(page, 'Good morning in Dutch');", "expect(await read(page, 'greeting')).toBe('Hello, in Dutch');", 'await close(desk);'),
  ...tests('a buyer asks one thing at a time', "const desk = await prepareDesk('one at a time');", ...(now ? ['const asked = [];'] : ['const asked = new Set();']), "asked.push?.(await read(desk.page, 'question'));", "await wait(desk.page, 'One question');", 'await close(desk);'),
];
/** The rows of the test put back that the base has, and those the item puts in, by the row they stand behind. */
const OWN = [
  "const rows = await seed('answers');", "const desk = await prepareDesk('answers', { rows: cards(rows.length) });", 'const { page } = desk;', 'const cart = new CartPage(page);', 'const account = new AccountPage(page);', "await cart.open('answers');", "await cart.add('gift card', 2);",
  "expect(await cart.lines()).toBe(1);", "await click(page, 'Ask a question');", "await fill(page, 'question', 'When does it arrive?');", "await click(page, 'Send the question');", "await wait(page, 'Your question is sent');", "expect(await read(page, 'question')).toBe('When does it arrive?');",
  "await account.open('seller');", "await click(page, 'Open questions');", "expect(await count(page, '.question')).toBe(1);", "expect(await text(page, '.question')).toContain('When does it arrive?');", "await fill(page, 'answer', 'By Friday, at the latest');", 'await save(page);', "await click(page, 'Send the answer');", "await wait(page, 'Your answer is sent');",
  "await account.open('buyer');", "expect(await text(page, '.answer')).toContain('at the latest');", "expect(await count(page, '.answer')).toBe(1);", "await click(page, 'That helps');", "await wait(page, 'Thank you for telling us');", "expect(await read(page, 'helped')).toBe('yes');", 'await close(desk);',
];
const NEW = ['const asked = new Set();', "await click(page, 'Answer all');", "await click(page, 'Send all answers');", "await wait(page, 'Every answer is sent');", "if (desk.wide) await click(page, 'Lines beside it');", "asked.add(await read(page, 'answer'));", 'expect(asked.size).toBe(1);', SEEN];
const LAST = [...NEW.slice(0, -1), "await test.step('the buyer has seen it', async () => {", `  ${SEEN}`, '});'];
/** The test put back under the base's skip with the rows `more` before its last one, or where `runs` is set without the skip. */
const putBack = (more = [], runs = false) => tests(TITLE, ...OWN.slice(0, -1), ...more, OWN.at(-1)).map((row) => (runs ? row : row.replace(/^test\(/, 'test.skipIf(!process.env.SHOP_BUYER)(')));

const PAGES = 39;
/** The tests the item takes out and nothing does any more, by their page: six with a plain title, and eight in a loop, whose title is none. */
const GONE = { ...Object.fromEntries([10, 11, 12, 13, 14, 15].map((at) => [at, [`page ${at} sells card ${1 + (at % 4)} to a guest`]])), ...Object.fromEntries([20, 21, 22, 23, 24, 25, 26, 27].map((at) => [at, [`${at} greets`]])) };
const notes = (now) => Object.fromEntries(Array.from({ length: 6 }, (_, at) => [`docs/shop/note-${at}.md`, [`# Note ${at}`, '', `Click \`Open\`, wait for the page and read its text${now ? ', then close it' : ''}.`]]));
const pagesOf = (from, to, now, gone = {}) => Object.fromEntries(Array.from({ length: to - from }, (_, at) => [pageOf(from + at), page(from + at, now, gone[from + at])]));
const first = (now, ...more) => [...HEAD, ...kept(now), ...more];

/** What each state has, a path to its rows: the `base`, what it brings `later`, and what the item finds at its `start`. */
const base = () => ({ 'package.json': [JSON.stringify({ name: 'acme-shop', type: 'module', dependencies: { svelte: '^5.0.0' }, devDependencies: { 'acme-browser': '^2.0.0', 'acme-runner': '^1.0.0' } }, null, 2)], ...support(false), ...product(false), ...namesakes(false), ...notes(false), ...pagesOf(0, PAGES, false), [FIRST]: first(false, ...putBack()) });
const later = () => ({ 'tests/shop/late.test.js': [...TAKES, '', ...tests('a page the base brought', "const desk = await prepareDesk('late');", "await click(desk.page, 'Open the late one');", 'await close(desk);')], [partOf(20, 4)]: part(20, 4, true) });
/** What the item changes in each of its dozen commits, the fourth of which puts the test back with half of what it says now, and the ninth of which takes the tests out. */
const commits = () => {
  const parts = Object.entries(product(true)).filter(([file]) => file.includes('/area-'));
  return [
    { ...support(true), [STUB]: namesakes(true)[STUB] }, pagesOf(0, 8, true), Object.fromEntries(parts.slice(0, 15)), { [FIRST]: first(false, ...putBack([...NEW.slice(0, 4), SEEN])) }, pagesOf(8, 16, true), pagesOf(16, 24, true),
    Object.fromEntries(parts.slice(15)), pagesOf(24, 32, true), Object.fromEntries(Object.keys(GONE).map((at) => [pageOf(at), page(Number(at), true, GONE[at])])), pagesOf(32, PAGES, true), notes(true), { [FIRST]: first(true, ...putBack(LAST)) },
  ];
};

const root = tempDir('inferno-size-');
const git = (args, input) => execFileSync('git', args, { cwd: root, encoding: 'utf8', input, maxBuffer: 2 ** 29, stdio: ['pipe', 'pipe', 'pipe'] });
git(['init', '-q', '-b', 'main']);
let marks = 0;
/** One commit for git to take in: `files` on top of the commit `from`, and `merged` with another where that is given. */
const told = (branch, files, { from = null, merged = null, trailer = '' } = {}) => {
  marks += 1;
  const data = (text) => `data ${Buffer.byteLength(text)}\n${text}\n`;
  return { mark: `:${marks}`, text: [`commit refs/heads/${branch}\nmark :${marks}\ncommitter Fixture <fixture@example.test> ${1700000000 + marks} +0000\n${data(`the shop moved${trailer && `\n\n${trailer}\n`}`)}`,
    from ? `from ${from}\n` : '', merged ? `merge ${merged}\n` : '', ...Object.entries(files).map(([file, rows]) => (rows === null ? `D ${file}\n` : `M 100644 inline ${file}\n${data(`${rows.join('\n')}\n`)}`))].join('') };
};
/** The commits `some`, each as `told` gives it, taken in by one call: their hashes. */
function taken(some) {
  const file = path.join(root, '.git', 'made');
  git(['fast-import', '--quiet', '--force', `--export-marks=${file}`], some.map(({ text }) => text).join(''));
  const by = new Map(fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => line.split(' ')));
  return some.map(({ mark }) => by.get(mark));
}
const OURS = 'Item: the-answering-cases-are-sent';
/** The commits of the item, with `more` behind them: the base, what it brought later, the item's start, and each since, a fold of the base after the sixth. */
const made = (() => {
  const main = told('main', base());
  const tip = told('later', later(), { from: main.mark });
  const start = told('item', { [FIRST]: first(false) }, { from: main.mark, trailer: 'Item: another-one' });
  const all = [main, tip, start];
  commits().forEach((files, at) => {
    if (at === 6) all.push(told('item', later(), { from: all.at(-1).mark, merged: tip.mark }));
    all.push(told('item', files, { from: all.at(-1).mark, trailer: OURS }));
  });
  const [held, brought, from, ...since] = taken(all);
  const files = () => git(['ls-tree', '-r', '--name-only', '-z', since.at(-1)]).split('\0').filter(Boolean);
  /** How often the test files of the item's last commit say what `sign` tells. */
  const count = (sign) => (git(['archive', since.at(-1), 'tests/shop']).match(sign) || []).length;
  return { held, brought, from, head: since.at(-1), files, count };
})();

/** What `weigh` of run-test-went.cjs gave in the last call: how much it read is in its `load`. */
const loads = [];

/**
 * What verify-item reads of the item where it leaves its tree with the rows that `edit` gives for some files, a path to its rows, by those it has: the lines switched `off`
 * and those `guarded`, why an answer for the test put back was `refused` and the `load` of it. `since` are edits that the item commits first. No answer is given where `silent` is set.
 */
function answered(edit = () => ({}), { since = [], silent = false } = {}) {
  loads.length = 0;
  const now = new Map();
  const rowsOf = (file) => now.get(file) ?? git(['cat-file', 'blob', `${made.head}:${file}`]).split('\n').slice(0, -1);
  let head = made.head;
  const states = [...since, edit].map((change) => {
    const files = change(rowsOf);
    for (const [file, rows] of Object.entries(files)) now.set(file, rows ?? []);
    [head] = taken([told('try', files, { from: head, trailer: OURS })]);
    return head;
  });
  git(['update-ref', '--no-deref', 'HEAD', states.at(-2) ?? made.head]);
  git(['read-tree', states.at(-1)]);
  const files = [...new Set([made.from, made.brought].flatMap((state) => git(['diff', '--cached', '--name-only', '-z', '--no-renames', state]).split('\0').filter(Boolean)))];
  const answers = silent ? null : answersOver({ put_backs: [`${FIRST}: ${TITLE}`], becauses: ['each was held against what stands now'] }, []);
  const { switched_off: off, guarded } = testsChanged(git, DIFF, made.from, files, [{ held: made.held, tip: made.brought }], [made.brought], ['the-answering-cases-are-sent'], answers);
  return { off, guarded, refused: answers?.refused(), files, load: loads.at(-1)?.load, lineOf: (file, row) => rowsOf(file).findLastIndex((each) => each.includes(row)) + 1 };
}

/** The `rows` of a file with the one that says `said` changed for what `by` makes of it, a list of rows. Only one does. */
function changed(rows, said, by) {
  const at = rows.findIndex((row) => row.includes(said));
  if (at < 0 || rows.findLastIndex((row) => row.includes(said)) !== at) throw new Error(`not one row says ${said}`);
  return rows.toSpliced(at, 1, ...by(rows[at]));
}
/** The rows of FIRST with `more` said under the skip, before the last row of the test put back, and `above` where the tests begin. */
function skipped(rows, more, above = []) {
  const [at, from] = [rows.lastIndexOf(`  ${OWN.at(-1)}`), HEAD.length];
  return [...rows.slice(0, from), ...above, ...rows.slice(from, at), ...more.map((row) => `  ${row}`), ...rows.slice(at)];
}

/** Holds that the line of the test put back stays off with an answer given, and that this is refused where `row` stands in `file` now, the last one that says it, or where it is a list one of these. */
function holds(read, row, file = FIRST) {
  assert.deepStrictEqual([read.off.length, read.guarded], [1, []]);
  assert.match(read.off[0].unanswered ?? '', new RegExp(` at ${file.replaceAll('.', '\\.')}:(?:${[row].flat().map((said) => read.lineOf(file, said)).join('|')})(?!\\d)`));
}

module.exports = { FIRST, GONE, LAST, NEW, OWN, SEEN, answered, changed, first, holds, made, makes, pageOf, putBack, skipped };
