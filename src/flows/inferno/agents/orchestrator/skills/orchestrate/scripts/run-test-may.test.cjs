'use strict';

// What an answer for a test that is put back is told with (run-test-may.cjs, run-test-under.cjs): each place under that skip where a step only
// may be one that a test lost, `may`, with those tests, and the tests that lost a step at all, `gone`. How many more run on and lost none is `rest`.

const assert = require('node:assert/strict');
const test = require('node:test');

const { JS, answeredOver } = require('./run-test-changes-fixture.cjs');

const HELP = 'web/helpers.js';
const over = (head, ...rows) => [`${head} => {`, ...rows.map((row) => `  ${row}`), '});'];
const runs = (title, ...rows) => over(`test('${title}', async ({ page })`, ...rows);
const back = (...rows) => over("test.skip('the Dutch list', async ({ page })", ...rows);
const PLAIN = "test('plain', () => { plain(); });";
const GONE = runs('counts', 'counts(9);', 'lends(9);');
/** The answer for an item that leaves nothing off. */
const answerOf = (item) => {
  const { off, guarded } = answeredOver(item, [[`${JS}: the Dutch list`, 'held side by side']]);
  assert.deepEqual([off, guarded.length], [[], 1]);
  return guarded[0].answer;
};
const placesOf = ({ may = [] }) => may.map(({ at, step }) => `${at.file}:${at.line} ${step}`);

const shows = (what) => `await expect(page.getByText(${what})).toBeVisible();`;
/** The places told where a check of `lost` is gone and one of `there` stands under the skip, beside five texts that running tests check. */
const checksOf = (lost, there) => {
  const keep = [...runs('one', shows("'Alpha'"), shows("'Bravo'")), ...runs('two', shows("'Charlie'"), shows("'Save'"), shows("'Move the card'"))];
  return placesOf(answerOf({ main: [...keep, ...back(shows("'Echo'"))], start: [...keep, ...runs('three', shows("'Golf'"), shows(`'${lost}'`))], now: [...keep, ...runs('three now', shows("'Golf'")), ...back(shows(there))] }));
};
for (const [what, lost, there] of [
  ['a class of letters', 'Hotel', '/^[a-z]+$/i'], ['any sign for a letter', 'Hotel', '/h.t.l/i'], ['any text', 'Hotel', '/.+/'], ['its end', 'Hotel', '/tel$/i'],
  ['no pattern that this machine reads', 'Hotel', '/^(?<one>k)(?<one>l)$/'], ['a pattern that may take very long to ask', 'Hotel', '/^(k+)+$/'],
  ['the first part of its word', 'Hotel', '/^Hot/'], ['the first part of its word as a text', 'Hotel', "'Hot'"],
]) test(`a pattern or a part under the skip is told where it may find the lost text: ${what}`, () => {
  assert.deepEqual(checksOf(lost, there).map((each) => each.split(' ')[0]), [`${JS}:14`]);
});
for (const [what, lost, there] of [
  ['a pattern of other letters', 'Hotel', '/^[0-9]+$/'], ['a pattern of another word', 'Hotel', '/^k.lo$/i'], ['a part in the middle of its word', 'Browse', "'row'"], ['a part at the end of its word', 'Reopened', "'opened'"],
  ['a word that the lost one begins', 'tab', "'table'"], ['a word that the lost one stands in', 'Open', "'Reopened'"], ['a short word that both say', 'Go to India', "'Up to Kilo'"],
]) test(`nothing is told of what does not say the lost text: ${what}`, () => {
  assert.deepEqual(checksOf(lost, there), []);
});

test('each place is told once, in the order of its file and line, with every test that may have lost that step', () => {
  const by = (title, much) => runs(title, 'opens(shop);', `waits(${much});`, `lends('desk ${much}');`);
  const now = (title) => runs(title, 'opens(shop);');
  const answer = answerOf({
    main: [PLAIN, ...back('read();')], start: [PLAIN, ...by('sells', 1), ...by('owes', 2), ...GONE],
    now: { [JS]: ["const { dutch } = require('./helpers');", PLAIN, ...now('sells'), ...now('owes'), ...back('waits(till);', 'read();', 'waits(shop);', 'dutch();')], [HELP]: ['function dutch() {', '  waits(desk);', '}', 'module.exports = { dutch };'] },
  });
  const tests = [{ file: JS, title: 'sells' }, { file: JS, title: 'owes' }];
  assert.deepEqual(answer.may, [
    { at: { file: JS, line: 10 }, step: 'waits ( till )', tests }, { at: { file: JS, line: 12 }, step: 'waits ( shop )', tests }, { at: { file: HELP, line: 2 }, step: 'waits ( desk )', tests },
  ]);
});

test('a test whose title is no plain text is told by that as its code writes it, and a row of a table with that row', () => {
  const each = (rows, ...steps) => [`test.each([${rows.join(', ')}])('sells %s', (kind, amount) => {`, ...steps.map((step) => `  ${step}`), '});'];
  const row = answerOf({ main: [PLAIN, ...back('read();')], start: [PLAIN, ...each(["['card', 5]", "['cash', 7]"], 'pays(kind, amount);')], now: [PLAIN, ...each(["['card', 5]"], 'pays(kind, amount);'), ...back("pays('cash', till);")] });
  assert.deepEqual(row.may, [{ at: { file: JS, line: 6 }, step: "pays ( 'cash' , till )", tests: [{ file: JS, title: 'sells cash', row: "['cash',7]" }] }]);
  const named = answerOf({ main: [PLAIN, ...back('read();')], start: [PLAIN, ...over('test(`sells ${kind}`, ()', 'opens(shop);', 'waits(1);'), ...GONE], now: [PLAIN, ...over('test(`sells ${kind}`, ()', 'opens(shop);'), ...back('waits(till);')] });
  assert.deepEqual(named.may, [{ at: { file: JS, line: 6 }, step: 'waits ( till )', tests: [{ file: JS, title: null, written: '`sells ${kind}`' }] }]);
});

test('a test that runs on by its title and lost no step is not told as gone, but counted', () => {
  // The helper that all of them drive does what it did through another, and what it did stands under another skip.
  const pages = [1, 2, 3].flatMap((at) => runs(`page ${at}`, 'opens(shop);', `finds('Desk ${at}');`, 'lists(page);'));
  const [was, is] = [["function lists(page) { page.reads('all'); page.clicks('all'); }"], ["function lists(page) { picks(page, 'all'); }", 'function picks(page, what) { page.reads(what); page.clicks(what); }']];
  const old = over("test.skip('the old till', async ({ page })", "page.clicks('all');");
  const one = { main: [PLAIN, ...old, ...back('read();')], start: [...was, PLAIN, ...pages, ...old, ...GONE], now: [...is, PLAIN, ...pages, ...old, ...back('read();', 'reads(two);')] };
  const { gone, may, rest } = answerOf(one);
  assert.deepEqual([gone.map(({ title }) => title), may, rest], [['counts'], undefined, 3]);
  // One of them that lost a step beside that, which stands behind a new condition now, is told by it.
  const told = answerOf({ ...one, now: one.now.map((row) => (row === "  finds('Desk 2');" ? "  if (till) finds('Desk 2');" : row)) });
  assert.deepEqual([told.gone.map(({ title, step }) => [title, step]), told.rest], [[['counts', undefined], ['page 2', "finds ( 'Desk 2' )"]], 2]);
});
