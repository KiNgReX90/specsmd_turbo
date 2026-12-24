'use strict';
// A mark is judged by the commit that last changed its criterion as a whole line. One that only cut
// the end off the line, a full stop or a clause after the mark, is such a commit.
const assert = require('node:assert/strict');
const test = require('node:test');

const { git, write } = require('./review-fixture.cjs');
const { MARKED, SPEC, UNMARKED, aOne, archived, itemReviewed, planned } = require('./run-criterion-marks-fixture.cjs');
const { itemProofs } = require('./run-mutant-coverage.cjs');

const late = (tree) => itemProofs(tree, 'alpha', ['a-one'])[0].late;

/** Criterion 2 written as `text`, in a commit of the spec alone, or beside another file. */
function amended(tree, text, { alone }) {
  write(tree, SPEC, aOne(text));
  if (!alone) write(tree, 'docs/b.md', `beside: ${text}\n`);
  git(tree, ['commit', '-qam', alone ? 'the mark as the runner reads it' : 'a mark beside other work']);
}

for (const [what, end] of [['the full stop', '.'], ['a clause', ', on every platform']]) {
  test(`a mark that came late counts once a commit of its spec alone cut ${what} after it`, () => {
    const { fixture, tree } = planned(UNMARKED);
    itemReviewed(fixture, tree);
    amended(tree, `${MARKED}${end}`, { alone: false });
    amended(tree, MARKED, { alone: true });

    assert.deepEqual(late(tree), []);
    archived(tree);
    assert.deepEqual(late(tree), [], 'after the archive too');
  });

  test(`a planned line whose mark only reads once ${what} after it was cut beside other work is late`, () => {
    const { fixture, tree } = planned(`${MARKED}${end}`);
    itemReviewed(fixture, tree);
    amended(tree, MARKED, { alone: false });

    assert.deepEqual(late(tree), [1]);
    archived(tree);
    assert.deepEqual(late(tree), [1], 'after the archive too');
  });
}

test("a mark that came beside other work through a merge that also changed the spec is late", () => {
  const { fixture, tree } = planned(UNMARKED);
  itemReviewed(fixture, tree);
  git(tree, ["checkout", "-q", "-b", "side"]);
  amended(tree, MARKED, { alone: false });
  git(tree, ["checkout", "-q", "-"]);
  write(tree, SPEC, aOne(UNMARKED).replace("The values of the shop.", "The values of the gift card shop."));
  git(tree, ["commit", "-qam", "the description of a-one"]);
  git(tree, ["merge", "-q", "--no-edit", "side"]);

  assert.deepEqual(late(tree), [1]);
});
