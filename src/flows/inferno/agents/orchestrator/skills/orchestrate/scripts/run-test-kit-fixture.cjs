'use strict';

// Another made tree for what an answer for a test put back is held against, beside that of run-test-size-fixture.cjs: a workspace in TypeScript whose
// harness is a kit in files that call each other, taken by its path, with tests in a loop over languages, in a table and in a group whose titles are no
// plain text, and an item that gives a test file another name, takes tests out and changes the harness. Nothing in it mutes a test. `treeOf` makes one
// of the size and with the changes asked for, so that a test may ask for one of them alone.

const { changed, holds, madeOf } = require('./run-test-made-fixture.cjs');

const [TESTS, SUPPORT] = ['apps/shop/tests/e2e', 'apps/shop/tests/support'];
const KIT = `${SUPPORT}/kit`;
const FIRST = `${TESTS}/answers.spec.ts`;
const TITLE = 'the answering case is sent to the buyer';
const pageOf = (at) => `${TESTS}/page-${String(at).padStart(2, '0')}.spec.ts`;
/** The name a page's test file goes by once the item gave it another. */
const shelfOf = (at) => `${TESTS}/shelf-${String(at).padStart(2, '0')}.spec.ts`;

const inner = (rows, by = '  ') => rows.map((row) => (row ? `${by}${row}` : row));
const over = (head, ...rows) => [`${head} => {`, ...inner(rows), '});', ''];
const makes = (head, ...rows) => [`${head} {`, ...inner(rows), '}', ''];

/** What `click` of the kit does: the item says it in other words, and with a `retry` it tries three times. */
const clicks = (now, retry) => {
  const click = `await page.getByRole('button', { name: LABELS[label] ?? label${now ? ', exact: true' : ''} }).click();`;
  return retry ? ['for (let at = 0; at < 3; at += 1) {', '  try {', `    ${click}`, '    break;', '  } catch (error) {', '    if (at === 2) throw error;', '  }', '}'] : [click];
};
/** The harness as the item found it, or as it leaves it for `now`, with a new `guard` before what it does, or a `retry` around it. */
const kit = (now, { guard = false, retry = false } = {}) => ({
  [`${KIT}/browser.ts`]: ["import { chromium, type Page } from 'playwright';", "import { settled } from './wait';", '',
    ...makes('export async function open(path: string, wide = false): Promise<Page>', 'const browser = await chromium.launch();', 'const page = await browser.newPage({ viewport: { width: wide ? 1600 : 1200, height: 900 } });',
      `await page.goto(\`http://localhost:4173\${path}${now ? '?tab=list' : ''}\`);`, 'await settled(page);', 'return page;')],
  [`${KIT}/wait.ts`]: ["import type { Page } from 'playwright';", "import { shot } from './shot';", '',
    ...makes('export async function settled(page: Page): Promise<void>', `await page.waitForSelector('${now ? '[data-ready="true"]' : '.ready'}');`, 'await page.evaluate(() => document.fonts.ready);'),
    ...makes('export async function wait(page: Page, what: string, timeout = 5000): Promise<void>', ...(guard ? ["if (!what) throw new Error('nothing to wait for');"] : []),
      'try {', '  await page.getByText(what).first().waitFor({ timeout });', '} catch (error) {', '  await shot(page, `wait-${what}`);', '  throw error;', '}')],
  [`${KIT}/shot.ts`]: ["import type { Page } from 'playwright';", '', ...makes('export async function shot(page: Page, name: string): Promise<void>', 'await page.screenshot({ path: `shots/${name}.png` });')],
  [`${KIT}/actions.ts`]: ["import type { Page } from 'playwright';", "import { settled, wait } from './wait';", "import { LABELS } from './labels';", '',
    ...makes('export async function click(page: Page, label: string): Promise<void>', ...(guard ? ["if (await page.getByRole('dialog').isVisible()) return;"] : []), ...clicks(now, retry), 'await settled(page);'),
    ...makes('export async function fill(page: Page, field: string, value: string | number): Promise<void>', `await page.locator(\`[${now ? 'data-field' : 'name'}="\${field}"]\`).fill(String(value));`),
    ...makes('export async function read(page: Page, field: string): Promise<string>', `const said = await page.locator(\`[${now ? 'data-field' : 'name'}="\${field}"]\`).innerText();`, 'return said.trim();'),
    ...makes('export async function text(page: Page, selector: string): Promise<string>', "return (await page.locator(selector).allInnerTexts()).join('\\n');"),
    ...makes('export async function save(page: Page): Promise<void>', "await click(page, 'save');", "await wait(page, 'All is saved');")],
  [`${KIT}/labels.ts`]: ["export const LABELS: Record<string, string> = { save: 'Save', send: 'Send', open: 'Open' };", "export const LANGUAGES = ['English', 'Dutch', 'German'] as const;", 'export type Language = (typeof LANGUAGES)[number];'],
  [`${KIT}/desk.ts`]: ["import { open } from './browser';", "import { click, fill } from './actions';", "import type { Language } from './labels';", "import { priceOf } from '$lib/money';", '',
    'export interface DeskOptions {', '  wide?: boolean;', '  language?: Language;', '  rows?: { key: string; amount: number }[];', '}', '',
    ...makes('export async function prepareDesk(name: string, options: DeskOptions = {})', 'const page = await open(`/desk/${name}`, options.wide);', 'if (options.language) await click(page, options.language);',
      'for (const row of options.rows ?? []) await fill(page, row.key, priceOf(row.amount));', 'return { page, click: (label: string) => click(page, label), close: () => page.close() };')],
  [`${KIT}/pages/cart.ts`]: ["import type { Page } from 'playwright';", "import { click, fill, read } from '../actions';", "import { wait } from '../wait';", "import { CheckoutPage } from './checkout';", '',
    ...makes('export class CartPage', 'constructor(private readonly page: Page) {}', '', ...makes('async open(name: string): Promise<void>', 'await click(this.page, `Cart of ${name}`);', "await wait(this.page, 'Your cart');"),
      ...makes('async add(card: string, amount: number): Promise<void>', "await fill(this.page, 'card', card);", "await fill(this.page, 'amount', amount);", `await click(this.page, '${now ? 'Put in the cart' : 'Add to the cart'}');`),
      ...makes('async total(): Promise<string>', "return read(this.page, 'total');"), ...makes('async checkout(): Promise<CheckoutPage>', "await click(this.page, 'Check out');", 'return new CheckoutPage(this.page);'))],
  [`${KIT}/pages/checkout.ts`]: ["import type { Page } from 'playwright';", "import { click, fill, read } from '../actions';", "import { wait } from '../wait';", "import { CartPage } from './cart';", '',
    ...makes('export class CheckoutPage', 'constructor(private readonly page: Page) {}', '', ...makes('async pay(kind: string): Promise<void>', "await fill(this.page, 'kind', kind);", "await click(this.page, 'Pay now');", "await wait(this.page, 'Thank you');"),
      ...makes('back(): CartPage', 'return new CartPage(this.page);'), ...makes('async number(): Promise<string>', "return read(this.page, 'number');"))],
  [`${KIT}/index.ts`]: ["export * from './desk';", "export * from './actions';", "export * from './wait';", "export * from './labels';", "export * from './pages/cart';", "export * from './pages/checkout';", "export { shot } from './shot';"],
});
const support = (now) => ({
  [`${SUPPORT}/inventory.ts`]: makes('export function cards(many: number)', "return Array.from({ length: many }, (_, at) => ({ key: `card-${at}`, amount: 5 * (at + 1) }));"),
  [`${SUPPORT}/setup.ts`]: ["import { afterEach, beforeEach } from 'vitest';", '', ...over('beforeEach(()', "process.env.SHOP_MODE = 'test';", ...(now ? ["process.env.SHOP_CLOCK = 'fixed';"] : [])), ...over('afterEach(()', 'delete process.env.SHOP_MODE;')],
});

const TAKES = ["import { describe, expect, it, test } from 'vitest';", "import { CartPage, LANGUAGES, click, fill, prepareDesk, read, save, text, wait } from '../support/kit';", "import { cards } from '../support/inventory';", "import WORDS from '../../src/lib/words.json';", ''];
const sells = (at, card) => `page ${at} sells card ${card} to a guest`;
/** The tests of page `at`, one step in three of which the item says in other words. Without `greets` the loop over languages is gone, and each card in `gone` with its test. */
function page(at, now, { gone = [], greets = true } = {}) {
  const id = (each) => `${at}-${each}`;
  const step = (each, then, next) => (now && (at + each) % 3 === 0 ? next : then);
  const opens = (name, more = '') => `const { page, close } = await prepareDesk('${name}'${more});`;
  const options = ['', ", { wide: true }", ', { rows: cards(2) }'];
  return [
    ...TAKES, `const AREA = 'area ${at}';`, '',
    ...[0, 1, 2, 3, 4].filter((card) => !gone.includes(card)).flatMap((card) => over(`it('${sells(at, card)}', async ()`, opens(`case ${id(card)}`, options[card % 3]), `await click(page, '${step(card, 'Open', 'Show')} ${id(card)}');`, `await fill(page, 'amount', ${card});`, 'await save(page);',
      ...(card === 2 ? ['const cart = new CartPage(page);', `await cart.open('buyer ${id(card)}');`, `await cart.add('gift ${id(card)}', ${card});`, `expect(await cart.total()).toBe('${step(card, 'EUR', 'Total')} ${card * 5}');`, 'const checkout = await cart.checkout();', "await checkout.pay('card');"] : []),
      `await wait(page, '${step(card + 1, 'Shop', 'The shop')} ${id(card)}');`, `expect(await text(page, '.lines')).toContain('line ${id(card)}');`, 'await close();')),
    ...(greets ? ['for (const language of LANGUAGES) {', ...inner(over('test(`${AREA} greets in ${language}`, async ()', opens(`greet ${id(5)}`, ', { language }'), "expect(await read(page, 'title')).toBe(WORDS[language].title);",
      `await wait(page, '${step(5, 'Welcome', 'Hello')} ${id(5)}');`, 'await close();')).slice(0, -1), '}', ''] : []),
    ...over(`it.each([['card', ${at}], ['cash', ${at + 1}]] as const)('page ${at} takes %s', async (kind, amount)`, opens(`till ${id(6)}`), "await fill(page, 'kind', kind);", "await fill(page, 'amount', amount);", `await click(page, '${step(6, 'Take it', 'Take this')} ${id(6)}');`, 'await close();'),
    ...over(`describe('the list of page ${at}', ()`, ...over('it(`${AREA} lists`, async ()', opens(`list ${id(7)}`), `await wait(page, '${step(7, 'Listed', 'The list')} ${id(7)}');`, 'await close();').slice(0, -1)),
    ...(at % 5 === 0 ? over(`it.skipIf(!process.env.SHOP_MAIL)('page ${at} mails', async ()`, opens(`mail ${id(8)}`), `await click(page, 'Mail ${id(8)}');`, 'await close();') : []),
  ];
}

/** The rows of the test put back that the base has, and those that the item puts in. */
const OWN = [
  "const { page, close } = await prepareDesk('answers', { rows: cards(2) });", 'const cart = new CartPage(page);', "await cart.open('answers');", "await cart.add('gift card', 2);", "await click(page, 'Ask a question');", "await fill(page, 'question', 'When does it arrive?');", "await click(page, 'Send the question');",
  "await wait(page, 'Your question is sent');", "expect(await read(page, 'question')).toBe('When does it arrive?');", "await click(page, 'Open questions');", "await fill(page, 'answer', 'By Friday');", 'await save(page);', "await click(page, 'Send the answer');", "await wait(page, 'Your answer is sent');",
  "expect(await text(page, '.answer')).toContain('Friday');",
];
const NEW = ["await click(page, 'Answer all');", "await wait(page, 'Every answer is sent');", "await fill(page, 'note', 'Thanks');", "expect(await read(page, 'helped')).toBe('yes');", "await wait(page, 'Seen by the buyer');"];
const putBack = (more) => over(`it.skipIf(!process.env.SHOP_BUYER)('${TITLE}', async ()`, ...OWN, ...more, 'await close();');
/** The file of the test put back: two tests that run there and do a step of it, one of them in a step of its own by `now`, and `more` behind them. */
const first = (now, more = []) => [
  ...TAKES,
  ...over("it('a question stands in its list', async ()", "const { page, close } = await prepareDesk('questions');", "await click(page, 'Questions');", ...(now ? over("await test.step('all', async ()", "await click(page, 'Answer all');").slice(0, -1) : ["await click(page, 'Answer all');"]), 'await close();'),
  ...over("it('every answer goes out', async ()", "const { page, close } = await prepareDesk('at once');", "await wait(page, 'Every answer is sent');", 'await close();'), ...more,
];

/** A part of the product, which says what the harness says: a component, or a module that takes the next one in. */
const partOf = (at) => `apps/shop/src/lib/parts/${at % 3 === 0 ? `Part${at}.svelte` : `part${at}.ts`}`;
const PARTS = 30;
const part = (at, now) => (at % 3 === 0
  ? ['<script lang="ts">', "  import { priceOf } from '$lib/money';", `  import { click, read } from '$lib/parts/part${at + 1}';`, '  export let rows: string[] = [];', `  const text = (field: string) => ${now ? '`the ${field}`' : 'field'};`, '</script>', '', '{#each rows as row}', '  <button on:click={() => click(row)}>{priceOf(1)} {read(row)} {text(row)}</button>', '{/each}']
  : ["import { priceOf } from '$lib/money';", `import { wait as next } from './part${((at + 1) % 3 === 0 ? at + 2 : at + 1) % PARTS}';`, '', ...makes('export function click(label: string): string', `return \`${now ? 'now' : 'then'} \${label} ${at}\`;`), ...makes('export function read(field: string): string', 'return priceOf(field.length);'),
    ...makes('export function wait(what: string): string', 'return next(what);'), ...makes('export async function save(page: string)', 'return click(page);')]);
const partsOf = (now, by = 1) => Object.fromEntries(Array.from({ length: PARTS / by }, (_, at) => [partOf(at * by), part(at * by, now)]));
const packaged = (name, more) => [JSON.stringify({ name, version: '1.0.0', type: 'module', ...more }, null, 2)];
const fixed = {
  'package.json': packaged('acme', { private: true, workspaces: ['apps/*'], devDependencies: { playwright: '^1.40.0', vitest: '^2.0.0' } }), 'apps/shop/package.json': packaged('@acme/shop', { devDependencies: { svelte: '^5.0.0' } }),
  'apps/shop/vitest.config.ts': ["export default { test: { setupFiles: ['./tests/support/setup.ts'] } };"], 'apps/shop/src/lib/money.ts': makes('export function priceOf(amount: number): string', 'return `EUR ${amount.toFixed(2)}`;'),
  'apps/shop/src/lib/words.json': [JSON.stringify({ English: { title: 'The shop' }, Dutch: { title: 'De winkel' }, German: { title: 'Der Laden' } })],
};

/**
 * A tree of `pages` test files beside that of the test put back, each a dozen tests as its runner counts them, whose item says a step in three of them in other words. `renamed` are
 * the pages whose file it gives another name, `gone` tells by page what tests it takes out, as `page` takes them, and `harness` what is new in the kit beside other words.
 */
function treeOf({ pages, renamed = [], gone = {}, harness = {} }) {
  const later = { 'docs/later.md': ['later'], [`${TESTS}/late.spec.ts`]: [...TAKES, ...over("it('a page the base brought', async ()", "const { page, close } = await prepareDesk('late');", "await click(page, 'Open the late one');", 'await close();')] };
  const all = Array.from({ length: pages }, (_, at) => at);
  const said = (some, now) => Object.fromEntries(some.map((at) => [pageOf(at), page(at, now)]));
  const base = { ...fixed, ...support(false), ...kit(false), ...partsOf(false), ...said(all, false), [FIRST]: first(false, putBack([])) };
  const commits = [
    { ...kit(true, harness), ...support(true) }, said(all.filter((at) => at % 4 === 0), true), { [FIRST]: first(false, putBack(NEW.slice(0, 2))) }, said(all.filter((at) => at % 4 === 1), true), partsOf(true, 5), said(all.filter((at) => at % 4 === 2), true),
    said(all.filter((at) => at % 4 === 3), true), Object.fromEntries(Object.entries(gone).map(([at, less]) => [pageOf(at), page(Number(at), true, less)])), Object.fromEntries(renamed.flatMap((at) => [[pageOf(at), null], [shelfOf(at), page(at, true, gone[at])]])), { [FIRST]: first(true, putBack(NEW)) },
  ];
  return madeOf({ base, later, start: { [FIRST]: first(false) }, commits, foldAt: 5, first: FIRST, title: TITLE });
}

/** The rows of FIRST with `more` said under the skip, before the last row of the test put back. */
const skipped = (rows, more) => rows.toSpliced(rows.lastIndexOf('  await close();'), 0, ...inner(more));

module.exports = { FIRST, KIT, TITLE, changed, holds, pageOf, sells, shelfOf, skipped, treeOf };
