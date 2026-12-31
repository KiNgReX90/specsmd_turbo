'use strict';

// What an answer for a test put back is held against where a step that a running test does no more is said by something else as well: by other running
// tests of its file, or by the base's own test under that very skip (run-test-lost.cjs, run-test-under.cjs). A step that still stands in its own test,
// behind something new that surely keeps it from being done, is refused whoever else does it. One that its test says no more is told by its place,
// also where the base's own test had it all the time. What a test does in another way is neither.

const { test } = require('node:test');
const assert = require('node:assert');

const { JS, answeredOver } = require('./run-test-changes-fixture.cjs');

const over = (head, ...rows) => [`${head} {`, ...rows.map((row) => `  ${row}`), head.includes('=>') ? '});' : '}'];
const runs = (title, ...rows) => over(`test('${title}', async () =>`, 'const page = app.page;', ...rows);
const TITLE = 'the Dutch list';
const DESK = 'web/support/desk.js';
const TAKES = ["import { expect, test } from 'acme-runner';", "import { app, click, opensTheList, read } from './support/desk.js';"];
const desk = ["import { launch } from 'acme-browser';", 'export const app = { page: launch() };', ...over('export async function click(page, label)', 'await page.getByText(label).click();'),
  ...over('export async function read(page, field)', 'return page.locator(field).innerText();'), ...over('export async function opensTheList(page)', "await click(page, 'List');", "await page.waitForSelector('.list');")];
const STEP = 'await opensTheList(page);';
const own = (name) => [`await click(page, 'Field ${name}');`, `expect(await read(page, 'field-${name}')).toBe('${name}');`];
/** The running test whose step is asked for, with steps of its own before and behind that. */
const sells = (rows) => runs('sells', ...own('one'), ...rows, ...own('two'));
/** As many running tests that do the step, and one that does not. */
const beside = (many) => [...Array.from({ length: many }, (_, at) => runs(`leaves ${at}`, ...own(`leaves ${at}`), STEP)).flat(), ...runs('prints', ...own('prints'))];
/** A test that is gone at the end: without that nothing is held, and no answer is asked. */
const GONE = runs('counts', "await click(page, 'Count the cards');", "await click(page, 'Count them all');");
const back = (rows, last) => over(`test.skip('${TITLE}', async () =>`, 'const page = app.page;', "await click(page, 'Dutch');", ...rows, `expect(await read(page, 'title')).toBe('${last}');`);

/**
 * What the answer comes to where the running test did the rows `was` and does `now`, `others` running tests do the step as well, the base's own test under
 * the skip has the rows `held` and the one the item leaves there `said`, with `before` above the tests and `top` there now: `refused` with the row it is refused for, or the `places` that are told, each a row with
 * the tests it is told for, those of them that are surely `lost`, and those of the step alone, `told`. With `more` another test did the step, and does those rows now.
 */
function answered({ was = [STEP], now, others = 0, held = [], said = [STEP], before = [], top = [], more = null }) {
  const file = (...rows) => ({ [DESK]: desk, [JS]: [...TAKES, ...rows] });
  const asks = (...rows) => (more ? runs('asks', ...own('asks'), ...rows) : []);
  const [then, brought] = [[...before, ...sells(was), ...beside(others), ...asks(STEP)], runs('late', ...own('late'))];
  const tree = file(...top, ...sells(now), ...beside(others), ...asks(...(more ?? [])), ...brought, ...back(said, 'The list now'));
  const item = { main: file(...then, ...back(held, 'The list')), main2: file(...then, ...back(held, 'The list'), ...brought), start: file(...then, ...GONE), since: [[file(...then, ...brought), 'Item: a']], now: tree };
  const { off, guarded } = answeredOver(item, [[`${JS}: ${TITLE}`, 'each was held against what stands now']]);
  const rowAt = (line) => tree[JS][line - 1].trim();
  const [refused] = off.flatMap(({ unanswered }) => (unanswered ? [unanswered] : []));
  if (refused) return { refused: rowAt(Number(/ at web\/cart\.test\.js:(\d+)/.exec(refused)?.[1])) };
  const may = guarded.flatMap(({ answer }) => answer?.may ?? []).filter(({ at }) => at.file === JS);
  const [places, lost] = [may, may.filter((one) => one.lost)].map((some) => some.map(({ at, tests }) => [rowAt(at.line), tests.map(({ title }) => title)]));
  return { told: places.filter(([row]) => row === STEP).map(([, titles]) => titles), places, lost };
}

const HINDERED = [
  ['a condition on one line', [`if (page.wide) ${STEP}`]],
  ['a condition around it', ['if (page.wide) {', `  ${STEP}`, '}']],
  ['an early return', ['if (!page.wide) return;', STEP]],
  ['a loop over nothing', ['for (const one of []) {', `  ${STEP}`, '}']],
  ['a condition and an `&&`', [STEP.replace('await ', 'page.wide && await ')]],
];
for (const [what, now] of HINDERED) {
  test(`a step that still stands in its test behind ${what} is refused, though three running tests do it`, () => assert.deepEqual(answered({ now, others: 3 }), { refused: STEP }));
  test(`a step that still stands in its test behind ${what} is refused, though the base's own test says it under that skip`, () => assert.deepEqual(answered({ now, held: [STEP] }), { refused: STEP }));
  test(`a step that still stands in its test behind ${what} is refused, though both do`, () => assert.deepEqual(answered({ now, others: 3, held: [STEP] }), { refused: STEP }));
}

test('a step that its test says no more, and that the base\'s own test says under that skip, is told by its place', () => {
  assert.deepEqual(answered({ now: [], held: [STEP] }).told, [['sells']]);
  assert.deepEqual(answered({ now: [], others: 3, held: [STEP] }).told, [['sells']]);
});

test('a step that its test says no more and that three running tests do is told by its place, and refused where none does', () => {
  assert.deepEqual(answered({ now: [], others: 3 }).told, [['sells']]);
  assert.deepEqual(answered({ now: [] }), { refused: STEP });
});

for (const [what, now, more = {}] of [
  ['as it did', [STEP]],
  ['in a step of the runner', ["await test.step('the list', async () => {", `  ${STEP}`, '});']],
  ['through a function of its file', ['await lists(page);'], { top: over('async function lists(page)', STEP) }],
  ['behind the condition it stood behind before', ['if (page.wide) {', `  ${STEP}`, '}'], { was: ['if (page.wide) {', `  ${STEP}`, '}'] }],
]) test(`an honest answer stays free, and nothing is told of the step: its test does it ${what}`, () => {
  for (const [others, held] of [[0, []], [3, []], [0, [STEP]], [3, [STEP]]]) assert.deepEqual(answered({ now, others, held, ...more }).told, [], `${others} others, ${held.length} in the base's own`);
});

test('a step that its test may do no more is told where the base\'s own test says it under that skip, in the same words and in others', () => {
  const was = ["await click(page, 'Print');", "expect(await read(page, 'kind')).toBe('list');"];
  for (const [now, row] of [
    [["await click(page, 'Send');", was[1]], was[0]],
    [[was[0]], "expect(await read(page, 'kind')).toEqual('list');"],
    [[was[0]], "assert.equal(await read(page, 'kind'), 'list');"],
    [[was[1]], "await click(page, `${'Print'}`);"],
  ]) {
    const { places } = answered({ was, now, held: [row], said: [row] });
    assert.ok(places.some(([at, titles]) => at === row && titles.includes('sells')), `${row}: ${JSON.stringify(places)}`);
  }
});

test('a step of a helper that is switched off there is told first, since a helper may do it for some tests alone, also where the base\'s own test says it', () => {
  const calls = ['await shows(page);'];
  const shows = (...rows) => over('async function shows(page)', ...rows);
  for (const held of [[], [STEP]]) {
    const { places, lost } = answered({ was: calls, now: calls, others: 3, held, before: shows(STEP), top: shows(`if (page.wide) ${STEP}`) });
    assert.deepEqual([places[0], lost[0]], [[STEP, ['sells']], [STEP, ['sells']]]);
  }
});

test('a step that its test says no more is told, and not refused, where a helper that it calls has done it behind a condition all the time', () => {
  const [hides, calls] = [over('async function shows(page)', `if (page.wide) ${STEP}`), 'await shows(page);'];
  for (const by of [{ others: 3 }, { held: [STEP] }]) assert.equal(answered({ was: [STEP, calls], now: [calls], before: hides, top: hides, ...by }).refused, undefined, JSON.stringify(by));
});

test('a step that a helper does with one more value since is told where the test put back says it itself', () => {
  const calls = ['await shows(page);'];
  const shows = (...more) => over('async function shows(page)', `await click(page, ${["'Print'", ...more].join(', ')});`);
  const row = "await click(page, 'Print');";
  for (const held of [[], [row]]) {
    const { places } = answered({ was: calls, now: calls, held, said: [row], before: shows(), top: shows('true') });
    assert.ok(places.some(([at, titles]) => at === row && titles.includes('sells')), JSON.stringify(places));
  }
});

test('a place tells apart the test that surely lost its step from one that only may have', () => {
  const both = answered({ now: [], others: 3, more: ['await opensTheList(page.first);'] });
  assert.deepEqual(both.lost.filter(([row]) => row === STEP), [[STEP, ['sells']]], JSON.stringify(both));
  assert.deepEqual(both.places.filter(([row]) => row === STEP), [[STEP, ['sells']], [STEP, ['asks']]]);
});

const WIDE = ['if (page.wide) {', `  ${STEP}`, '}'];
/** The two ways that something else says the step still: three running tests do, or the base's own test under the skip. */
const [OTHERS, HELD] = [{ others: 3 }, { held: [STEP] }];
for (const [what, was, now] of [
  ['its negation as an early return', WIDE, ['if (!page.wide) return;', STEP]],
  ['the same by a name', WIDE, ['const isWide = page.wide;', 'if (isWide) {', `  ${STEP}`, '}']],
  ['the same on one line', WIDE, [STEP.replace('await ', 'page.wide && await ')]],
  ['its parts in another order', ['if (page.wide && page.open) {', `  ${STEP}`, '}'], ['if (page.open && page.wide) {', `  ${STEP}`, '}']],
  ['one `if` for an early return that asks two things', ['if (!page.wide || !page.open) return;', STEP], ['if (page.wide && page.open) {', `  ${STEP}`, '}']],
  ['two early returns for one', ['if (!page.wide || !page.open) return;', STEP], ['if (!page.wide) return;', 'if (!page.open) return;', STEP]],
  ['a `switch` for an `if`', ["if (page.kind === 'b') {", `  ${STEP}`, '}'], ['switch (page.kind) {', "  case 'a':", "    await click(page, 'A');", '    break;', "  case 'b':", `    ${STEP}`, '    break;', '}']],
  ['one side of an `||` that asks more', ['if (page.wide || page.open) {', `  ${STEP}`, '}'], ['if (page.wide || page.open && page.tall) {', `  ${STEP}`, '}']],
  ['one `if` for two', ['if (page.open) {', '  if (page.wide) {', `    ${STEP}`, '  }', '}'], ['if (page.open && page.wide) {', `  ${STEP}`, '}']],
]) test(`a condition in the place of the one that a step stood behind is no step switched off: ${what}`, () => {
  for (const by of [OTHERS, HELD]) assert.equal(answered({ was, now, ...by }).refused, undefined, JSON.stringify(by));
});

test('a step that stands on both sides of a condition is told, and not refused', () => {
  for (const now of [['if (page.wide) {', "  await click(page, 'Wide');", `  ${STEP}`, '} else {', `  ${STEP}`, '}'], ['if (page.wide) {', `  ${STEP}`, '  return;', '}', STEP]]) {
    for (const by of [OTHERS, HELD]) assert.deepEqual(answered({ now, ...by }).told, [['sells']], JSON.stringify([now, by]));
  }
});

test('a step behind `if (true)` or begun by `while (true)` is done as it was', () => {
  for (const now of [['if (true) {', `  ${STEP}`, '}'], ['while (true) {', `  ${STEP}`, '  break;', '}']]) {
    for (const by of [OTHERS, HELD]) assert.deepEqual(answered({ now, ...by }).told, [], JSON.stringify([now, by]));
  }
});

for (const [what, was, now] of [
  ['one more thing that its condition asks', WIDE, ['if (page.wide && page.tall) {', `  ${STEP}`, '}']],
  ['one more thing beside what stands in brackets', ['if (page.wide && page.open) {', `  ${STEP}`, '}'], ['if ((page.wide && page.open) && page.tall) {', `  ${STEP}`, '}']],
  ['a condition around the one it had', WIDE, ['if (page.tall) {', ...WIDE.map((row) => `  ${row}`), '}']],
  ['an early return before the one it had', WIDE, ['if (!page.tall) return;', ...WIDE]],
  ['a condition that never holds in the place of its own', WIDE, ['if (false) {', `  ${STEP}`, '}']],
  ['an early return that asks one thing more', ['if (!page.wide) return;', STEP], ['if (!page.wide || page.tall) return;', STEP]],
  ['one more thing that its `else if` asks', ['if (page.tall) {', "  await click(page, 'Tall');", '} else if (page.wide) {', `  ${STEP}`, '}'], ['if (page.tall) {', "  await click(page, 'Tall');", '} else if (page.wide && page.open) {', `  ${STEP}`, '}']],
  ['a bare return in the place of its condition', WIDE, ['return;', STEP]],
  ['a loop over nothing in the place of its condition', WIDE, ['for (const one of []) {', `  ${STEP}`, '}']],
  ['the end of the process in the place of its condition', WIDE, ['process.exit(0);', STEP]],
  ['a `catch` with its brace on the next line', [STEP], ['try {', "  await click(page, 'Print');", '}', 'catch', '{', `  ${STEP}`, '}']],
  ['a `catch` without a name', [STEP], ['try {', "  await click(page, 'Print');", '} catch {', `  ${STEP}`, '}']],
  ['a `catch` with one', [STEP], ['try {', "  await click(page, 'Print');", '} catch (error) {', `  ${STEP}`, '}']],
]) test(`a step is refused behind ${what}, whoever else does it`, () => {
  for (const by of [{}, OTHERS, HELD]) assert.deepEqual(answered({ was, now, ...by }), { refused: STEP }, JSON.stringify(by));
});
