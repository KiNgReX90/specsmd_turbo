'use strict';

// A list that a running test does its steps for, or a table, may give less than it did (run-test-lost.cjs, run-test-behind.cjs): a part of it, `ALL.slice(0, 1)`,
// or what a filter leaves. Where the values show, a step with one that is gone is lost, and where they do not it may be, on either side: under the skip a name
// stands for a value, or a value for what the list does not show, and an answer is told with that place.

const assert = require('node:assert/strict');
const test = require('node:test');

const { JS, answeredOver } = require('./run-test-changes-fixture.cjs');

const HELP = 'web/helpers.js';
const over = (head, ...rows) => [`${head} {`, ...rows.map((row) => `  ${row}`), /=>$/.test(head) ? '});' : '}'];
const WORDS = "const WORDS = ['Lines', 'Answer all'];";
const [CLICK, INNER] = ["await clicks(page, 'Answer all');", "await page.getByText(label).click();"];
const helper = (words = WORDS) => [...over('async function clicks(page, label)', INNER), ...over('async function each(page, list)', 'for (const what of list) await clicks(page, what);'), words, 'module.exports = { WORDS, clicks, each };'];
/** The step for each value of a list. */
const loop = (list, says = 'what') => `for (const what of ${list}) await clicks(page, ${says});`;
/** The same by a loop that counts from one place to another. */
const count = (from, to, says = 'WORDS[at]') => `for (let at = ${from}; at < ${to}; at += 1) await clicks(page, ${says});`;
const table = (list, title = 'sells %s') => over(`test.each(${list})('${title}', async (what) =>`, "const page = opens('sells');", 'await clicks(page, what);');
const runs = (...rows) => over("test('sells', async () =>", "const page = opens('sells');", ...rows);
/** What an answer comes to for an item whose running test did `was`, or stood as `then`, and does `now`, or stands as `is`, with `there` in the test put back. */
const said = ({ words = WORDS, beside = [], was = [loop('WORDS')], then = runs(...was), now = [], is = runs(...now), there }) => {
  const tree = (own, ...back) => ({ [HELP]: helper(words), [JS]: ["const { WORDS, clicks, each } = require('./helpers');", ...own, ...['leaves', 'stays'].flatMap((title) => over(`test('${title}', async () =>`, "const page = opens('leaves');", ...beside, "await clicks(page, 'Rest');", "await clicks(page, 'Sign out');")),
    ...back] });
  const back = (...rows) => over("test.skip('the Dutch list', async () =>", "const page = opens('Dutch');", ...rows);
  const item = { main: tree(then, ...back()), start: tree(then, ...over("test('counts', async () =>", 'counts(9);')), now: tree(is, ...back(...there)) };
  const { off, guarded: [line] } = answeredOver(item, [[`${JS}: the Dutch list`, 'held side by side']]);
  const rowAt = (file, at) => item.now[file][at - 1].trim();
  const refused = off.find(({ unanswered }) => unanswered);
  if (refused) return refused.unanswered.replace(/^.* stands under that very skip at (.+?):(\d+), .*$/, (_, file, at) => `refused: ${rowAt(file, Number(at))}`);
  return (line.answer.may ?? []).map(({ at }) => rowAt(at.file, at.line));
};
const [KEPT, REST] = [loop('WORDS.slice(0, 1)'), loop('WORDS.slice(1)')];
const ANY = 'const WORDS = words();';
/** A step whose call is worked out from a name, and the same for each value of a list. */
const named = (name, says) => `await page[\`on \${${name}}\`](${says});`;
const nameds = (list) => `for (const what of ${list}) ${named('shop', 'what')}`;
const ROWS = "const ROWS = [{ label: 'Lines' }, { label: 'Answer all' }];";

for (const [what, one, expected] of [
  // The values show.
  ['a part of its list', { now: [KEPT], there: [REST] }, REST],
  ['a part of it from the end', { now: [loop('WORDS.slice(0, -1)')], there: [loop('WORDS.slice(-1)')] }, loop('WORDS.slice(-1)')],
  ['a part of it by its value there', { now: [KEPT], there: [CLICK] }, CLICK],
  ['a part of it with its places', { now: ['for (const [at, what] of WORDS.slice(0, 1).entries()) await clicks(page, what);'], there: [REST] }, REST],
  ['a part of it the other way round', { now: [loop('WORDS.reverse().slice(1)')], there: [CLICK] }, CLICK],
  ['a part of it by a name', { now: ['const some = WORDS.slice(0, 1);', loop('some')], there: ['const some = WORDS.slice(1);', loop('some')] }, loop('some')],
  ['a part of it by a function that it is handed', { was: ['WORDS.forEach((what) => clicks(page, what));'], now: ['WORDS.slice(0, 1).forEach((what) => clicks(page, what));'], there: [CLICK] }, CLICK],
  ['a part of its table', { then: table('WORDS'), is: table('WORDS.slice(0, 1)'), there: [CLICK] }, CLICK],
  ['a part of it by a count', { now: [count(0, 1)], there: [count(1, 2)] }, count(1, 2)],
  ['a shorter count', { was: [count(0, 'WORDS.length')], now: [count(0, 1)], there: [CLICK] }, CLICK],
  ['a shorter count of the fields of a list', { was: [ROWS, count(0, 2, 'ROWS[at].label')], now: [ROWS, count(0, 1, 'ROWS[at].label')], there: [CLICK] }, CLICK],
]) test(`an answer is refused for a step of a test that runs on for ${what}`, () => {
  assert.equal(said(one), `refused: ${expected}`);
});

for (const [what, one, expected] of [
  ['a part of its list by a name', { now: [loop('WORDS.slice(0, much)')], there: [loop('WORDS.slice(much)')] }],
  ['a shorter list that a helper is given', { was: ["await each(page, ['Lines', 'Answer all']);"], now: ["await each(page, ['Lines']);"], there: [CLICK] }],
  ['a part of the list that a helper is given', { was: ['await each(page, WORDS);'], now: ['await each(page, WORDS.slice(0, 1));'], there: [CLICK] }],
  ['a list that a helper is given no more', { was: ['await each(page, WORDS);'], there: [CLICK] }],
  ['what a filter leaves', { now: [loop('WORDS.filter(first)')], there: [loop('WORDS.filter(second)')] }],
  ['what a filter leaves, by a name', { now: ['const some = WORDS.filter(first);', loop('some')], there: ['const some = WORDS.filter(second);', loop('some')] }],
  ['what a filter leaves, by its value there', { now: [loop('WORDS.filter(first)')], there: [CLICK] }],
  ['what a filter leaves, in a text', { was: [loop('WORDS', '`${what} now`')], now: [loop('WORDS.filter(first)', '`${what} now`')], there: [loop('WORDS.filter(second)', '`${what} now`')] }],
  ['what a filter leaves of a table', { then: table('WORDS'), is: table('WORDS.filter(first)'), there: [loop('WORDS.filter(second)')] }],
  ['a field of what a filter leaves', { was: ["for (const row of [{ label: 'Lines' }, { label: 'Answer all' }]) await clicks(page, row.label);"], now: ["for (const row of [{ label: 'Lines' }, { label: 'Answer all' }].filter(first)) await clicks(page, row.label);"],
    there: ["for (const row of [{ label: 'Lines' }, { label: 'Answer all' }].filter(second)) await clicks(page, row.label);"] }],
  ['a part of a list that does not show', { words: ANY, now: [KEPT], there: [CLICK] }],
  ['what a filter leaves of one that does not show', { words: ANY, now: [loop('WORDS.filter(first)')], there: [loop('WORDS.filter(second)')] }],
  ['a part of one that does not show, by a call that is worked out from another name', { words: ANY, beside: [named('shop', "'Sign out'"), named('desk', "'Lines'")], was: [nameds('WORDS')], now: [nameds('WORDS.slice(0, 1)')],
    there: [named('shop', "'Sign out'"), named('desk', "'Answer all'")] }],
  ['a part of a table that does not show', { words: ANY, then: table('WORDS'), is: table('WORDS.slice(0, 1)'), there: [CLICK] }],
]) test(`an answer is told of a step of a test that runs on for ${what}`, () => {
  // The list itself, and what the helper does, may be told as well.
  assert.deepEqual(said(one).filter((row) => row !== INNER && !row.startsWith('const ')), [one.there.at(-1)]);
});

for (const [what, one] of [
  ['all of its list by a part', { now: [loop('WORDS.slice(0)')], there: [REST] }],
  ['all of it by a part that is longer', { now: [loop('WORDS.slice(0, 9)')], there: [REST] }],
  ['all of it by a count', { now: [count(0, 2)], there: [CLICK] }],
  ['a part of it, where another value stands there', { now: [KEPT], there: ["await clicks(page, 'Later');"] }],
  ['a part of it, where the value stands there that it gives', { now: [KEPT], there: ["await clicks(page, 'Lines');"] }],
  ['what a filter leaves, where another value stands there', { now: [loop('WORDS.filter(first)')], there: ["await clicks(page, 'Later');"] }],
  ['a part of one that does not show, where a step stands there that a running test does', { words: ANY, now: [KEPT], there: ["await clicks(page, 'Sign out');"] }],
  ['a list that a helper is given no more, in a loop of its own', { was: ['await each(page, WORDS);'], now: [loop('WORDS')], there: [CLICK] }],
]) test(`an answer is taken where a test runs on for ${what}`, () => {
  assert.deepEqual(said(one), []);
});

test('what a step makes a call on may say another name in the hole of its text, and is told where another step there makes that very call', () => {
  const calls = (name, what) => `\`\${${name}}/row\`.concat(${what});`;
  // More than one running test drives the call, and gives it each of these.
  const drives = ['one', 'two'].flatMap((title) => over(`test('${title}', async ({ kind, what }) =>`, ...['what', "'Lines'", "'Answer all'"].map((each) => calls('kind', each))));
  const was = `for (const each of WORDS) ${calls('type', 'each')}`;
  const [other, own] = [calls('kind', 'what'), calls('type', '')];
  assert.deepEqual(said({ then: [...runs(was), ...drives], is: [...runs(), ...drives], there: [own, other] }), [own, other]);
});
