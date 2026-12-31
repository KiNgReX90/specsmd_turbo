'use strict';

// Rules of what a running test still does (run-test-done.cjs, run-test-behind.cjs, run-test-lost.cjs) that no way of the other files needs, each by one
// small item: what an answer is refused for or told with.

const assert = require('node:assert/strict');
const test = require('node:test');

const { JS, answeredOver } = require('./run-test-changes-fixture.cjs');

const [HELP, SEND] = ['web/helpers.js', "await clicks(page, 'Send all');"];
const over = (head, ...rows) => [`${head} {`, ...rows.map((row) => `  ${row}`), /=>$/.test(head) ? '});' : '}'];
const runs = (title, ...rows) => over(`test('${title}', async () =>`, "const page = opens('sells');", ...rows);
const INNER = 'await page.getByText(label).click();';
const helps = (...more) => [...over('async function clicks(page, label)', INNER), ...more, 'module.exports = { clicks, sends };'];
const SENDS = over('async function sends(page, label)', 'await clicks(page, label);');
/**
 * The answer for an item whose running test did `was`, or stood as `then`, and does `now`, or stands as `is`, with `there` in the test put back, where
 * `held` stood, and `top` above the tests and `files` beside them now, `before` and `stood` at first.
 */
const answerOf = ({ was = [SEND], now = was, then = runs('sells', ...was), is = runs('sells', ...now), there = [SEND], before = [], top = before, stood = {}, files = stood, held = [] }) => {
  const tree = (own, above, more, ...back) => ({ [HELP]: helps(...SENDS), ...more, [JS]: ["const { clicks, sends } = require('./helpers');", ...above, ...own, ...back] });
  const back = (...rows) => over("test.skip('the Dutch list', async () =>", "const page = opens('Dutch');", ...rows);
  const item = { main: tree(then, before, stood, ...back(...held)), start: tree(then, before, stood, ...runs('counts', 'counts(9);')), now: tree(is, top, files, ...back(...there)) };
  return { item, ...answeredOver(item, [[`${JS}: the Dutch list`, 'held side by side']]) };
};
/** What it comes to: the step it is refused for, or each place that is told. A test that is told by its title alone has none. */
const said = (one) => {
  const { item, off, guarded: [line] } = answerOf(one);
  const rowAt = (file, at) => item.now[file][at - 1].trim();
  const refused = off.find(({ unanswered }) => unanswered);
  if (refused) return refused.unanswered.replace(/^.* stands under that very skip at (.+?):(\d+), .*$/, (_, file, at) => `refused: ${rowAt(file, Number(at))}`);
  return (line.answer.may ?? []).map(({ at }) => rowAt(at.file, at.line)).filter((row) => row !== INNER);
};

/** A file with a function that hands back what it is given first, and one whose step says no value. */
const LABELS = ["const LABELS = { all: 'Send all' };", ...over('function waits(some, label)', 'return some;'), ...over('function skipsNone()', 'return 1;'), ...over('async function lands(page)', "await page.getByText(names('all')).click();"), 'module.exports = { LABELS, lands, skipsNone, waits };'];
const takes = (names) => ({ top: [`const { ${names} } = require('./labels');`], files: { 'web/labels.js': LABELS } });
/** A test file of its own with one test, by that `title`, that clicks on `what`. */
const other = (title, what) => ({ [`web/${title}.test.js`]: ["const { clicks } = require('./helpers');", ...runs(title, `await clicks(page, '${what}');`)] });

for (const [what, one, expected] of [
  ['what a list is held against first, which is no step for each', { was: ["['Lines', 'Send all'].filter((what) => holds(what)).map((what) => clicks(page, what));"], now: ["['Lines', 'Send all'].map((what) => clicks(page, what));"], there: ['holds(what);'] }, ['holds(what);']],
  ['a step by a helper that is given a name of the test', { now: ["const all = 'Send all';", 'await sends(page, all);'] }, []],
  ['a step by a helper that stands in a call of another one', { now: ["await waits(sends(page, 'Send all'), 'Later');"], ...takes('waits') }, []],
  ['a step behind a call that only sounds like a skip', { now: ['skipsNone();', SEND], ...takes('skipsNone') }, []],
  ['a step behind a call that sounds like a skip and only may lead to one', { now: ['skipsIt(page);', SEND], top: [...over('function skipsIt(page)', 'page.berth();'), 'class Desk {', '  berth() { test.skip(); }', '}'] }, []],
  ['a step for a part of a list of which not all shows', { before: ["const WORDS = [...more(), 'Lines', 'Send all'];"], now: ['for (const what of WORDS.slice(1)) await clicks(page, what);'] }, [SEND]],
  ['a step of a helper, and one by that name in another file', { was: ['await lands(page);'], now: ['await sails(page);'], before: over('async function lands(page)', "await page.getByText('Send all').click();"), ...takes('lands: sails'), there: ["await page.getByText('Send all').click();"] }, ["await page.getByText('Send all').click();"]],
  ['a value that a helper says itself in a loop, and a name there', { before: over('async function lands(page)', SEND), was: ["for (const what of ['Lines', 'Later']) await lands(page);"], now: [], there: ['await clicks(page, late);'] }, []],
  ['a name that shows no value in a loop over a list that does, and a value there', { was: ["for (const what of ['Lines', 'Later']) await clicks(page, late);"], now: [], there: [SEND] }, []],
  ['a value that is taken out of an object above the tests', { now: ['await clicks(page, all);'], top: ["const WORDS = { all: 'Later' };", 'const { all } = WORDS;'] }, 'refused: await page.getByText(label).click();'],
  ['a thing that is taken out of an object by another name', { was: ["await clicks(desk.main, 'Send all');"], now: ['const { main: page2 } = desk;', "await clicks(page2, 'Send all');"], there: ["await clicks(desk.main, 'Send all');"] }, 'refused: await page.getByText(label).click();'],
  ['a thing that is taken out of an object by its name', { was: ["await desk.main.getByText('Send all').click();"], now: ['const { main } = desk;', "await main.getByText('Send all').click();"], there: ["await desk.main.getByText('Send all').click();"] }, []],
  ['a name of another file that the test gives a value of its own', { now: ["const ALL = 'Send all';", 'await clicks(page, ALL);'], top: ["const { ALL } = require('./labels');"], files: { 'web/labels.js': ["const ALL = 'Later';", 'module.exports = { ALL };'] } }, []],
  ['a value of a file of data', { now: ['await clicks(page, rows.all);'], top: ["const rows = require('./rows.json');"], files: { 'web/rows.json': ['{', '  "all": "Later"', '}'] } }, `refused: ${SEND}`],
  ['a value of a file of data that is long', { now: ['await clicks(page, rows.all);'], top: ["const rows = require('./rows.json');"], files: { 'web/rows.json': ['{', '  "all": "Later",', ...Array.from({ length: 3000 }, (_, at) => `  "row ${at}": "one of many",`), '  "last": 1', '}'] } }, [SEND]],
  ['a function that calls itself with the list that it was given', { now: ["await turns(page, ['Later', 'Lines']);"], top: over('async function turns(page, list)', 'await clicks(page, list);', 'await turns(page, list);') }, `refused: ${SEND}`],
  ['a function that takes what it is given else of one by its name', { was: ['await lands(page);'], before: ["const { lands } = require('./labels');"], stood: { 'web/labels.js': [...over('async function lands(page)', "await page.getByText('Send all').click();"), 'module.exports = { lands };'] }, files: { 'web/labels.js': ["const { lands: sails } = require('./more');", ...over('async function lands(page, what = sails(page))', 'return what;'), 'module.exports = { lands };'], 'web/more.js': [...over('async function lands(page)', "await page.getByText('Send all').click();"), 'module.exports = { lands };'] }, there: ["await page.getByText('Send all').click();"] }, []],
  ['a name that is given many values, none of them that', { now: ["let label = 'Later';", ...Array.from({ length: 24 }, (_, at) => `label = 'Row ${at}';`), 'await clicks(page, label);'] }, `refused: ${SEND}`],
  ['a loop of a test that is gone, and a name there', { was: ["for (const what of ['Lines', 'Send all']) await clicks(page, what);"], is: [], there: ['await clicks(page, late);'] }, []],
  ['a step that a new test of another file does', { now: ['await page.reload();'], stood: other('third', 'Third'), files: { ...other('third', 'Fourth'), ...other('later', 'Send all') } }, [SEND]],
  ['a step of a function that is handed to one which never uses it', { now: ["await later('it', async () => {", `  ${SEND}`, '});'], top: over('async function later(name, act)', 'await opens(name);') }, `refused: ${SEND}`],
  ['a step that a group does by itself now, and nobody under the skip', { now: [], top: over("describe('desk', () =>", SEND), there: ["await clicks(page, 'Later');"] }, []],
]) test(`an answer is right for ${what}`, () => {
  assert.deepEqual(said(one), expected);
});

/** What is told of a step that a test does by now in a function which it hands to `later`, one that has these rows, or is `whole`. */
const HANDED = ["await later('it', async () => {", `  ${SEND}`, '});'];
const handed = (rows, whole = over('async function later(name, act)', ...rows)) => ['act', 'body'].map((name) => said({ now: HANDED, top: whole.map((row) => row.replace(/\bact\b/g, name)) }));
for (const [what, expected, forms] of [
  ['surely runs it', [], [
    ['await act();'], ['return act();'], ['return await act();'], ['await opens(name);', 'await act();'], ['const found = await act(name);', 'return found;'], ['await Promise.all([act(), opens(name)]);'], ['if (name) await act();', 'else await opens(name);', 'await act();'], ['act ??= () => {};', 'await act();'], ['name.act = opens;', 'await act();'], ['if (act === name) await opens(name);', 'await act();'],
  ]],
  ['may not run it', [SEND], [
    ['if (name) await act();'], ['name && await act();'], ['return name ? act() : null;'], ['if (name) {', '  await act();', '}'], ['try { await act(); } catch {}'], ['try {', '  await act();', '} catch {', '  await opens(name);', '}'], ['await act().catch(() => {});'],
    ['for (const one of name) await act();'], ['if (name) return;', 'await act();'], ['if (!name) throw new Error(name);', 'await act();'], ['await opens(name, act);'], ['await opens(() => act());'], ['await name.act();'], ['return () => act();'], ['const all = () => act();', 'return all;'], ['act = () => {};', 'await act();'], ['if (name) act = () => {};', 'await act();'], ['return `${act()}`;'],
  ]],
  ['never runs it', `refused: ${SEND}`, [['await opens(name);'], ['return name;'], ['await opens(name.all);']]],
]) for (const rows of forms) test(`a step in a function that is handed to one that ${what} is told so: ${rows.join(' ')}`, () => {
  assert.deepEqual(handed(rows), [expected, expected]);
});
for (const [row, expected] of [
  ['const later = async (name, act) => act();', []], ['const later = (name, act) => name && act();', [SEND]], ['const later = (name, act) => () => act();', [SEND]], ['const later = (name, act) => opens(name);', `refused: ${SEND}`], ['const later = async (name, act) => { await act(); };', []],
  ['const later = async function (name, act) { await act(); };', []], ['async function later(name, act, { much = 1 } = {}) { await act(); }', []], ['async function later({ name }, act) { if (name) await act(); }', [SEND]],
  ['function checks(name) { if (!name) throw new Error(name); }|async function later(name, act) { checks(name); await act(); }', [SEND]], ['function checks(name) { return opens(name); }|async function later(name, act) { checks(name); await act(); }', []],
  ['async function later(name, act = null) { await act(); }', []], ['async function later(name, act = async () => {}) { if (name) await act(); }', [SEND]], ['const later = async (name, act = async () => {}) => { await act(); };', []],
  ['const later = (name, act) => async () => { await act(); };', [SEND]], ['function later(name, act) { return async () => { await act(); }; }', [SEND]], ['const later = async (name, act = async () => {}) => { await opens(name); };', `refused: ${SEND}`],
  ['const later = (name, act) => { return act(); };', []], ['const later = (name, { much } = {}, act = much) => opens(name);', `refused: ${SEND}`],
  ['async function later(name, act) { const all = async () => { await act(); }; await opens(name); }', [SEND]],
  ['const later = async (name, act = function* () {}) => { await act(); };', []], ['function* later(name, act) { yield act(); }', [SEND]], ['async function* later(name, act) { await act(); }', [SEND]],
  ['async function later(name, act) { await opens({ all: await act() }); }', []], ['async function later(name, act) { await opens({ all: () => act() }); }', [SEND]],
]) test(`a function is read as it is written: ${row}`, () => {
  assert.deepEqual(handed([], row.split('|')), [expected, expected]);
});

test('how a test put back reads is told of that test, and not of one that stands before it', () => {
  const readOf = (one) => answerOf(one).guarded[0].answer.read;
  const [first, other, more] = [{ now: ['await page.reload();'], there: [] }, { now: ["await clicks(page, 'Later');"], there: [] }, { now: ['await page.reload();'], there: ["await clicks(page, 'Later');"] }].map(readOf);
  assert.deepEqual([first === other, first === more], [true, false]);
});
