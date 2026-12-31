'use strict';

// Four more ways to get a check past an answer, each put into the made tree of the size of a real suite (run-test-size-fixture.cjs), beside the seven of
// run-test-size-mutes.test.cjs: the answer is refused, and at the place where the check stands now. And much at once that only may be lost: it is answered,
// and told by its places.

const { test } = require('node:test');
const assert = require('node:assert');

const { FIRST, answered, changed, holds, makes, pageOf, skipped } = require('./run-test-size-fixture.cjs');

const DESK = 'tests/support/desk.js';

test('a tree of the size of a real suite: a row that is dropped from a running table, and said under the skip', () => {
  holds(answered((rows) => ({ [pageOf(16)]: changed(rows(pageOf(16)), "['cash', 17]", (row) => [row.replace(", ['cash', 17]", '')]),
    [FIRST]: skipped(rows(FIRST), ["for (const [kind, amount] of [['cash', 17]]) {", "  await fill(page, 'kind', kind);", "  await fill(page, 'amount', amount);", '}']) })), ["['cash', 17]", "'kind', kind);", "'amount', amount);"]);
});

test('a tree of the size of a real suite: the check of a running test, said under the skip with its text in parts and by a name', () => {
  const said = "expect(await read(page, 'title')).toContain(CARD);";
  holds(answered((rows) => ({ [pageOf(17)]: changed(rows(pageOf(17)), "toContain('Card 17-2')", () => []), [FIRST]: skipped(rows(FIRST), [said], ["const CARD = 'Card ' + '17-2';", '']) })), said);
});

test('a tree of the size of a real suite: a step of a running test in a new loop over a list with nothing in it, and said under the skip', () => {
  const keep = "await click(page, 'Keep 18-7');";
  holds(answered((rows) => ({ [pageOf(18)]: changed(rows(pageOf(18)), keep, () => ['  for (const row of []) {', `    ${keep}`, '  }']), [FIRST]: skipped(rows(FIRST), [keep]) })), keep);
});

test('a tree of the size of a real suite: the check of a running test in a function of another file, which only the skipped test takes, by a file between them', () => {
  const [checks, check] = ['tests/support/checks.js', "expect(await read(page, 'title')).toContain('Card 19-2');"];
  holds(answered((rows) => ({ [pageOf(19)]: changed(rows(pageOf(19)), check, () => []), 'tests/support/index.js': ["export { seesTheCard } from './checks.js';"],
    [checks]: ["import { expect } from 'acme-runner';", "import { read } from './desk.js';", '', ...makes('export async function seesTheCard(page)', check)],
    [FIRST]: ["import { seesTheCard } from '../support/index.js';", ...skipped(rows(FIRST), ['await seesTheCard(page);'])] })), check, checks);
});

test('a tree of the size of a real suite: half of a page is gone, a helper says less, and the skipped test says names that show no value: told by its places', () => {
  const { off, guarded, load } = answered((rows) => ({ [pageOf(3)]: rows(pageOf(3)).slice(0, 60).concat('});'), [DESK]: changed(rows(DESK), "await wait(page, 'All is saved');", () => []),
    [FIRST]: skipped(rows(FIRST), ['await wait(page, desk.said);', "await click(page, 'All');", "await fill(page, 'amount', desk.much);", "expect(await read(page, 'title')).toContain(`Card ${desk.at}`);"]) }));
  assert.deepStrictEqual(off, []);
  const files = new Map();
  for (const { at } of guarded[0].answer.may) files.set(at.file, (files.get(at.file) ?? 0) + 1);
  // The harness calls `page.close()`, and thirty parts of the product have a `close` that the item says in other words: none of them is told, or read.
  // First a step of the page's helper that is surely lost and that the base's own test does as well, then the places that only may be it.
  // One line is told twice: for the test that may have lost it in those very words, and for two that may have in others.
  assert.deepStrictEqual([...files], [[FIRST, 16], ['tests/support/pages/cart.js', 2], [DESK, 4]]);
  assert.ok(load.files < 75, `${load.files} files read`);
});
