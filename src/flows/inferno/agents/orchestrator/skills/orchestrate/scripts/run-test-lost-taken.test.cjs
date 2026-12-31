'use strict';

// A step that takes something of a file, `const { checks } = await import('./checks')`, does nothing that a test could lose (run-test-lost.cjs): what is done
// with it are other steps. One that takes nothing of it runs the file for what that does by itself, and is lost like any other.

const assert = require('node:assert/strict');
const test = require('node:test');

const { JS, answeredOver } = require('./run-test-changes-fixture.cjs');

const HELP = 'web/checks.js';
const over = (head, ...rows) => [`${head} {`, ...rows.map((row) => `  ${row}`), /=>$/.test(head) ? '});' : '}'];
const CHECK = "await expect(page.getByText('EUR 12')).toBeVisible();";
const [IN, BY, MORE, BARE] = ["const { checks } = await import('./checks');", "const { checks } = require('./checks');", "const { checks, more } = await import('./checks');", "await import('./checks');"];
const [CALL, NEXT] = ['await checks(page);', 'await more(page);'];
const STEP = "await page.getByText('Answer').click();";
const helper = (...rows) => [...over('async function checks(page)', STEP, ...rows), ...over('async function more(page)', "await page.getByText('More').click();"), 'module.exports = { checks, more };'];
const runs = (...rows) => over("test('sells', async () =>", "const page = opens('sells');", ...rows);
/** What an answer comes to for an item whose running test did `was` and does `now`, with `top` at the top of its file, the helper as it `left` it, and `there` in the test put back. */
const said = ({ was, now, top = [], left = helper(CHECK), there }) => {
  const tree = (rows, help, ...back) => ({ [HELP]: help, [JS]: [...rows, ...over("test('leaves', async () =>", "const page = opens('leaves');", "await page.getByText('Leave').click();"), ...back] });
  const back = (...rows) => over("test.skip('the Dutch list', async () =>", "const page = opens('Dutch');", ...rows);
  const start = runs(...was);
  const item = { main: tree(start, helper(CHECK), ...back()), start: tree(start, helper(CHECK), ...over("test('counts', async () =>", 'counts(9);')), now: tree([...top, ...runs(...now)], left, ...back(...there)) };
  const { off } = answeredOver(item, [[`${JS}: the Dutch list`, 'held side by side']]);
  const refused = off.find(({ unanswered }) => unanswered)?.unanswered;
  if (!refused) return 'answered';
  const [, file, at] = / stands under that very skip at (.+?):(\d+), /.exec(refused);
  return `refused: ${item.now[file][Number(at) - 1].trim()}`;
};

for (const [what, one] of [
  ['at the top of its file, and no more in its body', { was: [IN, CALL], now: [CALL], top: [BY], there: [IN, CALL] }],
  ['so by a `require`', { was: [BY, CALL], now: [CALL], top: [BY], there: [BY, CALL] }],
  ['with one name more', { was: [IN, CALL], now: [MORE, CALL, NEXT], there: [IN, CALL] }],
]) test(`an answer is taken where a running test takes its helper ${what}`, () => {
  assert.equal(said(one), 'answered');
});

for (const [what, one, at] of [
  ['the check that its helper lost as that moved to the top', { was: [IN, CALL], now: [CALL], top: [BY], left: helper(), there: [IN, CALL, CHECK] }, CHECK],
  ['what its helper did, whose call is gone with what took it', { was: [IN, CALL], now: [], there: [IN, CALL] }, STEP],
  ['a file that was run for what it does by itself', { was: [BARE], now: [], there: [BARE] }, BARE],
]) test(`an answer is refused for ${what}`, () => {
  assert.equal(said(one), `refused: ${at}`);
});
