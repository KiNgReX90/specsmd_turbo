'use strict';

// Every dispatch the runner prints carries one `describe` line: the item, the first eight characters
// of the dispatch it is built or read under, and the role. The orchestrator opens the description of
// each spawn with it, so a run is tied to its item without its prompt. The intent review, the scan of
// an intent and the oracle's asks assert theirs in run-intent-review.test.cjs, run-scan.test.cjs and
// run-oracle-route.test.cjs.

const assert = require('node:assert/strict');
const test = require('node:test');

const { fixture, spec } = require('./run-attribution-fixture.cjs');

const ITEMS = { a: ['a.cjs'], b: ['b.cjs'] };
const handles = (out) => out.split('\n').filter((line) => /^ *describe /.test(line));

test('dispatch-log prints the handle of the builder it sends out: its items, its own dispatch and its role', (t) => {
  const f = fixture(t, ITEMS);
  for (const [selector, agent, handle] of [
    [['--item', 'a'], 'specsmd-inferno-builder-cheap', (id) => `a ${id} builder-cheap`],
    [['--items', 'a,b'], 'specsmd_inferno_builder_strong', (id) => `a,b ${id} builder-strong`],
  ]) {
    const args = ['dispatch-log', 'alpha', ...selector, '--tier', 'cheap', '--agent', agent, '--tree', f.root];
    const { dispatch_id: id, describe } = f.call(...args).data;
    assert.equal(describe, handle(id.slice(0, 8)));
    const told = f.human(...args);
    assert.equal(told.code, 0, told.out);
    const [, own] = /^dispatch (\S+)$/m.exec(told.out);
    assert.notEqual(own, id, 'a correction is a dispatch of its own');
    assert.deepEqual(handles(told.out), [`describe ${handle(own.slice(0, 8))}`]);
  }
});

test('a dispatch no builder takes spawns nobody, so it prints no handle', (t) => {
  const f = fixture(t, ITEMS);
  const joined = (item) => {
    const id = f.start('--item', item);
    f.write(`${item}.cjs`, 'module.exports = 2;\n');
    f.accepted(id, [`${item}.cjs`]);
    return ['dispatch-log', 'alpha', '--item', item, '--no-builder', '--tree', f.root];
  };
  assert.equal(f.call(...joined('a')).data.describe, null);
  const told = f.human(...joined('b'));
  assert.equal(told.code, 0, told.out);
  assert.deepEqual(handles(told.out), []);
});

test('both reviewers of an item carry the item and its dispatch on record, in the lines and in the payload, and a dash without one', (t) => {
  const f = fixture(t, ITEMS);
  const review = () => f.human('review', '--item', 'b', '--tree', f.root);
  f.write('b.cjs', 'module.exports = 2;\n');
  f.land('b.cjs');
  assert.deepEqual(handles(review().out), ['  describe b - reviewer', '  describe b - reviewer-quality']);
  f.write('b.cjs', 'module.exports = 1;\n');
  f.land('b.cjs');

  const chain = f.start('--items', 'a,b', '--why', 'the chain takes it');
  f.write('b.cjs', 'module.exports = 3;\n');
  f.accepted(chain, ['b.cjs']);
  assert.equal(f.verify('--items', 'a,b').code, 0);
  f.land('b.cjs');
  const own = [`b ${chain.slice(0, 8)} reviewer`, `b ${chain.slice(0, 8)} reviewer-quality`];
  assert.deepEqual(handles(review().out), own.map((handle) => `  describe ${handle}`));
  const { describe, quality } = f.call('review', '--item', 'b', '--tree', f.root).data;
  assert.deepEqual([describe, quality.describe], own);

  f.write('.specs-inferno/intents/alpha/reviews/b.yaml', 'item: b\nverdict: clean\nfiles: [b.cjs]\n');
  const waiting = f.human('review', '--item', 'b', '--tree', f.root, '--reviewer', 'rev-1', '--quality-reviewer', 'rev-q');
  assert.deepEqual(handles(waiting.out), [`  describe ${own[1]}`], 'a lens sent again carries the same handle');
});

test('the scanner of a slice check carries the item, whose first builder is still to go out, and no dispatch of another item', (t) => {
  const f = fixture(t, ITEMS);
  f.write('.claude/agents/specsmd-inferno-scanner.md', '---\nname: specsmd-inferno-scanner\n---\n');
  f.write('.specs-inferno/intents/alpha/work-items/b.md', spec('b', ['b.cjs']).replace('status: pending\n', 'status: pending\ndepends_on: [a]\n'));
  f.land('.claude', '.specs-inferno');
  f.start('--item', 'a');
  const args = ['scan', '--item', 'b', '--tree', f.root, '--intent', 'alpha'];
  assert.deepEqual(handles(f.human(...args).out), ['  describe b - scanner']);
  assert.equal(f.call(...args).data.describe, 'b - scanner');
});
