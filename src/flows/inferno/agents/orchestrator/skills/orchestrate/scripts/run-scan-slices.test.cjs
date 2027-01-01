'use strict';

/** What a plan's readers know of each work item before one of them opens it: its size, its order and its grade. */

const assert = require('node:assert/strict');
const test = require('node:test');

const { repo } = require('./review-fixture.cjs');
const { planCuts, planItems } = require('./run-scan-slices.cjs');

const PLAN = '.specs-inferno/intents/beta';
const item = (front) => `---\n${front}---\n\n# Work Item\n`;

test('each item of a plan comes with its grade, and one whose front matter names none or does not parse comes without', () => {
  const { root } = repo({
    files: {
      [`${PLAN}/brief.md`]: '# Intent: Beta\n',
      [`${PLAN}/work-items/b-bare.md`]: '# Work Item\n',
      [`${PLAN}/work-items/b-broken.md`]: item('complexity: high\nno pair\n'),
      [`${PLAN}/work-items/b-high.md`]: item('complexity: high\ndepends_on: [b-low]\n'),
      [`${PLAN}/work-items/b-low.md`]: item('complexity: low\ndepends_on: []\n'),
      [`${PLAN}/work-items/b-none.md`]: item('depends_on: []\n'),
    },
  });
  const items = planItems(root, 'beta');
  assert.deepEqual(items.map(({ id, complexity }) => [id, complexity]),
    [['b-bare', undefined], ['b-broken', undefined], ['b-high', 'high'], ['b-low', 'low'], ['b-none', undefined]]);
  // A grade moves the budget of a reader, never the cut: the plan is one cut still, each item after the one it depends on.
  const [cut, ...more] = planCuts(root, 'beta');
  assert.equal(more.length, 0);
  assert.equal(cut.items.length, items.length);
  assert.ok(cut.items.indexOf('b-low') < cut.items.indexOf('b-high'));
});
