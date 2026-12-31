'use strict';

// Seven mutes that no answer opens, each put into the made tree of the size of a real suite (run-test-size-fixture.cjs): the answer is refused, and at
// the place where the step stands now that no running test does any more. Three of them are in run-test-size-halves.test.cjs: each file is under a minute.

const { test } = require('node:test');

const { FIRST, answered, changed, holds, makes, pageOf, skipped } = require('./run-test-size-fixture.cjs');

/** What the rows of the test put back say of a step that page `at` had. */
const title = (at) => `expect(await read(page, 'title')).toContain('Card ${at}');`;

test('a tree of the size of a real suite: the last check of a running test, moved under the skip in its own words', () => {
  holds(answered((rows) => ({ [pageOf(5)]: changed(rows(pageOf(5)), title('5-2'), () => []), [FIRST]: skipped(rows(FIRST), [title('5-2')]) })), title('5-2'));
});

test('a tree of the size of a real suite: that check, moved into a function that only the skipped test calls', () => {
  holds(answered((rows) => ({ [pageOf(5)]: changed(rows(pageOf(5)), title('5-2'), () => []), [FIRST]: skipped(rows(FIRST), ['await seesTheCard(page);'], makes('async function seesTheCard(page)', title('5-2'))) })), title('5-2'));
});

test('a tree of the size of a real suite: a step of a running test behind a new condition that is false, and said under the skip', () => {
  const click = "await click(page, 'Open 7-3');";
  holds(answered((rows) => ({ [pageOf(7)]: changed(rows(pageOf(7)), click, () => ['  if (desk.wide) {', `    ${click}`, '  }']), [FIRST]: skipped(rows(FIRST), [click]) })), click);
});

test('a tree of the size of a real suite: an early return in a running test, before a step that is said under the skip as well', () => {
  const lines = "expect(await text(page, '.lines')).toContain('line 8-1');";
  holds(answered((rows) => ({ [pageOf(8)]: changed(rows(pageOf(8)), lines, (row) => ['  if (!desk.wide) return;', row]), [FIRST]: skipped(rows(FIRST), [lines]) })), lines);
});
