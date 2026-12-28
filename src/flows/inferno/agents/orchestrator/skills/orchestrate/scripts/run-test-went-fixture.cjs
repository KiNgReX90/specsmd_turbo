'use strict';

// An item over a whole suite: forty files with some 350 tests that all drive one harness, beside a test it puts back under the
// base's skip with new steps that drive the same. Most tests and half of the harness say a step in other words, and three tests
// are gone: two got the base's titles back, and other items took the third out (run-test-went-harness.test.cjs).

const HARNESS = 'tests/lib/desk.js';
const FIRST = 'tests/checklist.test.js';
const SETUP = 'tests/lib/case-setup.test.js';
const MARKS = 'tests/marks.test.js';
const LATER = 'tests/later.test.js';
const pageOf = (at) => `tests/page-${String(at).padStart(2, '0')}.test.js`;

const over = (head, ...rows) => [`${head} => {`, ...rows.map((row) => `  ${row}`), '});', ''];
const makes = (head, ...rows) => [`${head} {`, ...rows.map((row) => `  ${row}`), '}', ''];
const drives = (title, name, ...rows) => over(`test('${title}', async ()`, `const desk = await prepareCase(${name});`, ...rows, 'await closeCase(desk);');

/** The harness, as the item found it, or as it leaves it for `now`. */
const harness = (now) => [
  "const { launch } = require('acme-browser');", '',
  "const LABELS = { open: 'Open', save: 'Save', send: 'Send' };", '',
  ...makes('async function prepareCase(name, options = {})', 'const rows = [];', 'const page = await launch({ shop: name, wide: options.wide === true });',
    `await page.goto(\`/cases/\${name}${now ? '?tab=list' : ''}\`);`, 'await settle(page);', 'for (const row of options.rows || []) push(rows, row);', 'return { page, rows, log: [], close: () => page.close() };'),
  ...makes('async function settle(page)', `await page.waitForSelector('${now ? '[data-ready]' : '.ready'}');`),
  ...makes('function button(page, label)', `return page.locator(${now ? "'button', { hasText: LABELS[label] || label }" : '`button:text(${LABELS[label] || label})`'});`),
  ...makes('async function isShown(page, label)', 'return button(page, label).isVisible();'),
  ...makes('async function click(page, label)', 'if (!(await isShown(page, label))) await page.mouse.wheel(0, 400);', 'await button(page, label).click();', 'await settle(page);'),
  ...makes('async function read(page, field)', `const text = await page.locator(\`[data-${now ? 'field' : 'name'}="\${field}"]\`).innerText();`, 'return text.trim();'),
  ...makes('async function wait(page, what)', 'await page.waitForFunction((said) => document.body.innerText.includes(said), what);'),
  ...makes('function push(rows, row)', 'rows.push(row);', 'return rows.length;'),
  ...makes('async function fill(page, field, value)', 'await page.locator(`[name="${field}"]`).fill(String(value));'),
  ...makes('async function pick(page, field, value)', 'await page.locator(`select[name="${field}"]`).selectOption(value);'),
  ...makes('async function openTab(page, tab)', 'await click(page, tab);', 'await wait(page, tab);'),
  ...makes('async function textOf(page, selector)', "return (await page.locator(selector).allInnerTexts()).join('\\n');"),
  ...makes('async function countOf(page, selector)', 'return page.locator(selector).count();'),
  ...makes('async function sendCase(page, to)', "await fill(page, 'to', to);", `await click(page, '${now ? 'send' : 'Send'}');`),
  ...makes('async function saveCase(page)', "await click(page, 'save');", "await wait(page, 'Saved');"),
  ...makes('function rowOf(rows, key)', 'return rows.find((row) => row.key === key);'),
  ...makes('function totalOf(rows)', 'return rows.reduce((sum, row) => sum + row.amount, 0);'),
  ...makes('async function shot(page, name)', 'await page.screenshot({ path: `shots/${name}.png` });'),
  ...makes('async function closeCase(desk)', 'await desk.close();'),
  ...makes('function ownRows(rows)', "return rows.filter((row) => row.owner === 'desk');"),
  'module.exports = { button, click, closeCase, countOf, fill, openTab, ownRows, pick, prepareCase, push, read, rowOf, saveCase, sendCase, settle, shot, textOf, totalOf, wait };',
];
const takes = (lib, ...more) => ["const assert = require('node:assert/strict');", "const test = require('node:test');",
  `const { ${['click', 'closeCase', 'countOf', 'fill', 'openTab', 'prepareCase', 'push', 'read', 'saveCase', 'textOf', 'totalOf', 'wait', ...more].join(', ')} } = require('${lib}');`, ''];

/** Test `each` of page `at`, one step of which the item says in other words `now`. */
function pageTest(at, each, now) {
  const id = `${at}-${each}`;
  const step = (way, then, next) => (now && way === (at * 3 + each) % 9 ? next : then);
  return drives(`page ${at} does ${each} as asked`, step(0, `'case ${id}'`, `'case ${id}', { wide: true }`),
    'const { page, rows } = desk;',
    step(1, `await click(page, 'Open ${id}');`, `await click(page, 'Show ${id}');`),
    ...(each % 2 ? [step(2, `await fill(page, 'amount', ${each});`, `await fill(page, 'total', ${each});`), 'await saveCase(page);'] : [step(2, `await openTab(page, 'Lines ${each}');`, `await openTab(page, 'Rows ${each}');`)]),
    step(3, `push(rows, { key: '${id}', amount: ${each} });`, `push(rows, { key: '${id}', amount: ${each}, owner: 'desk' });`),
    step(4, `await wait(page, 'Shop ${id}');`, `await wait(page, 'The shop ${id}');`),
    step(5, `assert.ok((await read(page, 'title')).includes('Shop ${id}'));`, `assert.ok((await read(page, 'title')).includes('The shop ${id}'));`),
    ...(each % 3 === 0 ? [`for (const label of ['One ${id}', 'Two ${id}']) {`, step(6, '  await click(page, label);', '  await click(page, `${label} now`);'), '}'] : []),
    ...(each % 3 === 1 ? [step(6, `assert.ok(rows.some((row) => row.key.includes('${id}')));`, `assert.ok(rows.some((row) => row.key.includes('-${each}')));`)] : []),
    ...(each % 4 === 2 ? [step(7, "const text = await textOf(page, '.lines');", "const text = await textOf(page, '.rows');"), `assert.match(text, /line ${each}/);`] : []),
    step(8, `assert.equal(await countOf(page, '.line'), ${each + 1});`, `assert.equal(await countOf(page, '.line'), ${each + 2});`),
    'assert.equal(rows.length, 1);');
}
const page = (at, now) => [...takes('./lib/desk'), ...Array.from({ length: 9 }, (_, each) => pageTest(at, each, now)).flat()];

/** The test of ten steps and that of twenty-one: the item gives both the base's title back, and says one step and two of them in other words. */
const setup = (titles, now) => [...takes('./desk'),
  ...drives(titles[0], "'scan'", 'const { page, rows } = desk;', "await openTab(page, 'Folders');", "await click(page, 'Scan the folder');", "await wait(page, 'Scanned');", "push(rows, await read(page, 'found'));",
    "assert.equal(rows[0], '3 folders');", 'assert.equal(rows.length, 1);', `assert.ok((await textOf(page, '.log')).includes('${now ? 'one folder' : 'one project'}'));`),
  ...drives(titles[1], "'product'", 'const { page, rows } = desk;', ...['name', 'price', 'stock', 'shelf', 'colour'].flatMap((field) => [`await fill(page, '${field}', '${field} one');`, `push(rows, await read(page, '${field}'));`]),
    'assert.equal(rows.length, 5);', "await click(page, 'save');", "await wait(page, 'Saved');", "await openTab(page, 'Owner');", `assert.equal(await read(page, 'owner'), '${now ? 'the desk' : 'desk one'}');`,
    `assert.ok((await textOf(page, '.lines')).includes('${now ? 'made by us' : 'made here'}'));`, "assert.equal(await countOf(page, '.product'), 1);", "assert.equal(totalOf([{ amount: 2 }]), 2);")];
const TITLES = ['the folder scan reads one project and sends nothing', 'the desk owns its product'];
const NAMED = ['case 67 scans a folder', 'case 91 owns its product'];

const TONE = drives('a tone is pinned on its tile', "'tones'", 'const found = [];', "for (const tone of ['red', 'blue']) push(found, await button(desk.page, tone).getAttribute('class'));", "assert.ok(found[0].includes('pinned'));");
const marks = (now, ...more) => [...takes('./lib/desk', 'button'), ...more,
  ...drives('a mark stands on its page', "'marks'", `await click(desk.page, 'Mark${now ? ' it' : ''}');`, 'const found = [];', "push(found, await button(desk.page, 'Marked').getAttribute('class'));", "assert.ok(found[0].includes('on'));")];

const skipped = (name, ...rows) => drives('the answering case is sent', name, ...rows).map((row) => row.replace(/^test\(/, 'test.skip('));
const first = (...hand) => [...takes('./lib/desk', 'sendCase'), ...drives('the list is read whole', "'list'", "assert.equal(await read(desk.page, 'title'), 'List');"), ...hand];
/** The test the item puts back, with `more` in it. */
const putBack = (...more) => skipped("'answering', { rows: [{ key: 'q', amount: 2 }] }", 'const { page, rows } = desk;', "await click(page, 'Answer all');", "await fill(page, 'answer', 'Yes, by Friday');", "push(rows, { key: 'sent', amount: 1 });",
  "await sendCase(page, 'buyer');", "await wait(page, 'Answer sent');", "assert.ok((await read(page, 'answer')).includes('by Friday'));", 'assert.equal(totalOf(rows), 3);', ...more);

const PAGES = 37;
const pages = (now) => Object.fromEntries(Array.from({ length: PAGES }, (_, at) => [pageOf(at), page(at, now)]));

/** What each has, a path to its rows: the `base`, what it brings `later`, what the item finds at its `start`, what `others` leave since, and what the item leaves, `now`, with `more` in the test it puts back. */
const base = () => ({ [HARNESS]: harness(false), ...pages(false), [FIRST]: first(...skipped("'answers'", "await click(desk.page, 'Answer');")), [SETUP]: setup(TITLES, false), [MARKS]: marks(false, ...TONE) });
const later = () => ({ [LATER]: [...takes('./lib/desk'), ...drives('a page the base brought', "'later'", "await click(desk.page, 'Later');")] });
const start = () => ({ ...base(), [FIRST]: first(), [SETUP]: setup(NAMED, false) });
const others = () => ({ [MARKS]: marks(false) });
const now = (...more) => ({ [HARNESS]: harness(true), ...pages(true), [FIRST]: first(...putBack(...more)), [SETUP]: setup(TITLES, true), [MARKS]: marks(true) });

module.exports = { FIRST, HARNESS, MARKS, NAMED, SETUP, base, later, now, others, pageOf, start };
