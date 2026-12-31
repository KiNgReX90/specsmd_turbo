'use strict';

// A made tree whose harness is handed on through an index of a folder, three deep, for what an answer for a test put back asks of it
// (run-test-index.test.cjs): `export * from` and `module.exports = { ...require() }`, taken as a whole by forty test files, `import * as desk`, and
// by the parts of the harness itself. What that does says some 4,000 different names, so a name that is looked up again at each file that takes the
// harness goes through every part of it each time. Beside it stand 6,800 files of the shop that no test takes anything of, as many as a real tree has,
// so a path that is held against each of them costs as much again.

const { changed, madeOf } = require('./run-test-made-fixture.cjs');

const FIRST = 'tests/shop/answers.test.js';
const TITLE = 'the answering case is sent to the buyer';
const [PAGES, PARTS, NAMES, OTHERS] = [39, 24, 160, 6800];
const two = (at) => String(at).padStart(2, '0');
const pageOf = (at) => `tests/shop/page-${two(at)}.test.js`;
const partOf = (at) => `tests/support/desk/parts/part-${two(at)}.js`;
const inner = (rows) => rows.map((row) => `  ${row}`);
const makes = (head, ...rows) => [`${head} {`, ...inner(rows), '}', ''];
const tests = (title, ...rows) => [`test('${title}', async () => {`, ...inner(rows), '});', ''];

/** A part of the harness: it takes all of that as a whole, says names of its own, and goes on to the part behind it. */
const part = (at, now) => [
  "import * as desk from '../..';", "import * as words from '../../words';", '',
  ...makes(`export async function step${at}(page, label)`, `await page.locator('${now ? 'button' : '.button'}').press${at}(words.said${at % 12}(label));`,
    ...Array.from({ length: NAMES / 8 }, (_, row) => `await page.${Array.from({ length: 8 }, (_each, one) => `said${at}x${row * 8 + one}`).join('.')}(label);`),
    ...(at + 1 < PARTS ? [`await desk.step${at + 1}(page, label);`] : [])),
];
const support = (now) => ({
  'tests/support/index.js': ["export * from './desk';", "export * from './words';"],
  // Each part takes these as a whole by the name that a test says of the harness: `desk.words`.
  'tests/support/words/index.js': ["export * from './said';", "export * from './all';"],
  'tests/support/words/all.js': ["export const words = { open: 'Open', send: 'Send' };"],
  'tests/support/words/said/index.js': Array.from({ length: 12 }, (_, at) => `export * from './said-${two(at)}';`),
  ...Object.fromEntries(Array.from({ length: 12 }, (_, at) => [`tests/support/words/said/said-${two(at)}.js`, [`export const said${at} = (label) => label;`]])),
  'tests/support/desk/index.js': ["export * from './parts';", "export * from './opens';", "export * from './older';"],
  'tests/support/desk/opens.js': ["import { launch } from 'acme-browser';", "import { step0 } from './parts';", '',
    ...makes('export async function opens(name)', 'const page = await launch({ shop: name });', 'await step0(page, name);', 'return page;'),
    ...makes('export async function click(page, label)', `await page.locator('button', { hasText: label${now ? ' ?? name' : ''} }).click();`), ...makes('export async function wait(page, what)', 'await page.waitFor(what);')],
  'tests/support/desk/older.cjs': ["module.exports = { ...require('./oldest') };"],
  'tests/support/desk/oldest.cjs': [...makes('async function leave(page)', "await page.getByText('Sign out').click();"), ...makes('async function totals(page)', "await page.getByText('Total').count();", 'await page.settled();'), 'module.exports = { leave, totals };'],
  'tests/support/desk/parts/index.js': Array.from({ length: PARTS }, (_, at) => `export * from './part-${two(at)}';`),
  ...Object.fromEntries(Array.from({ length: PARTS }, (_, at) => [partOf(at), part(at, now)])),
});

/** What the shop has beside that: a page has an index, as most folders do. */
const shop = Object.fromEntries(Array.from({ length: OTHERS }, (_, at) => [`src/area-${two(at % 85)}/${at % 10 === 0 ? `box-${at}/index` : `box-${at}`}.js`, []]));

const TAKES = ["import { expect, test } from 'acme-runner';", "import * as desk from '../support';", ''];
/** Page `at`: its tests drive the whole harness, and the item says a step of each in other words. */
const page = (at, now, gone = false) => [
  ...TAKES,
  // What `page.ends()` leads to does not show, so it may be that of any page.
  'const till = {', "  async ends(page) { await desk.wait(page, 'Till closed'); },", '};', '',
  ...[1, 2, 3].filter((each) => !gone || each !== 3).flatMap((each) => tests(`page ${at} sells card ${each}`, `const page = await desk.opens('case ${at}-${each}');`, `await desk.click(page, '${now && each !== 2 ? 'Show' : 'Open'} ${at}-${each}');`,
    `await desk.wait(page, 'Shop ${at}-${each}');`, `expect(await page.text${at}x${each}()).toContain('Card ${at}-${each}');`, 'await desk.totals(page);', 'await page.ends();', 'await desk.leave(page);')),
];
const pagesOf = (from, to, now) => Object.fromEntries(Array.from({ length: to - from }, (_, at) => [pageOf(from + at), page(from + at, now, now && from + at < 4)]));

const OWN = ["const page = await desk.opens('answers');", "await desk.click(page, 'Ask a question');", "await desk.wait(page, 'Your question is sent');", 'await page.ends();', 'await desk.leave(page);'];
const NEW = ["await desk.click(page, desk.words.send);", "await desk.wait(page, 'Every answer is sent');"];
const kept = (now) => tests('all answers go out at once', "const page = await desk.opens('at once');", ...(now ? ["for (const label of ['Send all answers']) await desk.click(page, label);"] : ["await desk.click(page, 'Send all answers');"]), "await desk.wait(page, 'Every answer is sent');", 'await desk.leave(page);');
const putBack = (more = []) => tests(TITLE, ...OWN.slice(0, -1), ...more, OWN.at(-1)).map((row) => row.replace(/^test\(/, 'test.skipIf(!process.env.SHOP_BUYER)('));

/** The tree. The item changes the harness, every page and the file of the test put back, and takes a test out of four pages. */
const tree = () => madeOf({
  base: { 'package.json': [JSON.stringify({ name: 'acme-shop', type: 'module', devDependencies: { 'acme-browser': '^2.0.0', 'acme-runner': '^1.0.0' } })], ...shop, ...support(false), ...pagesOf(0, PAGES, false), [FIRST]: [...TAKES, ...kept(false), ...putBack()] },
  later: { 'docs/later.md': ['# Later'] },
  start: { [FIRST]: [...TAKES, ...kept(false)] },
  commits: [support(true), pagesOf(0, 20, true), pagesOf(20, PAGES, true), { [FIRST]: [...TAKES, ...kept(true), ...putBack(NEW)] }],
  foldAt: 2, first: FIRST, title: TITLE,
});

module.exports = { FIRST, OWN, PAGES, changed, partOf, tree };
