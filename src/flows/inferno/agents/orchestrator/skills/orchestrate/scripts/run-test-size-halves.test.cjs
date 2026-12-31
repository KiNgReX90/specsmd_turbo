'use strict';

// Three of the seven mutes of run-test-size-mutes.test.cjs in the made tree of the size of a real suite: half of a test, a step of the harness, and one
// that the test put back did itself.

const { test } = require('node:test');

const { FIRST, LAST, answered, changed, first, holds, putBack, skipped } = require('./run-test-size-fixture.cjs');

test('a tree of the size of a real suite: half of a running test, a second language, left to the skipped test alone', () => {
  const half = ["await click(page, 'Dutch');", "await wait(page, 'Good morning in Dutch');", "expect(await read(page, 'greeting')).toBe('Hello, in Dutch');"];
  holds(answered((rows) => ({ [FIRST]: skipped(half.reduce((left, row) => changed(left, row, () => []), rows(FIRST)), half) })), half[0]);
});

test('a tree of the size of a real suite: a step of a harness function behind a new condition, and said under the skip', () => {
  const [desk, bye] = ['tests/support/desk.js', "await wait(page, 'See you soon');"];
  holds(answered((rows) => ({ [desk]: changed(rows(desk), bye, () => ['  if (page.slow) {', `    ${bye}`, '  }']), [FIRST]: skipped(rows(FIRST), [bye]) })), bye);
});

test('a tree of the size of a real suite: the test put back ran in one commit of the item, and goes back under the skip with a step that nothing else does', () => {
  const thanks = "await wait(page, 'The seller reads the thanks');";
  holds(answered(() => ({ [FIRST]: first(true, ...putBack([...LAST, thanks])) }), { since: [() => ({ [FIRST]: first(true, ...putBack([thanks], true)) })] }), thanks);
});
