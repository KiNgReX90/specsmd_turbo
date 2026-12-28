'use strict';

// A test put back under the base's skip that drives the harness of the tests beside it, on an item over a whole suite, as
// verify-item reads it (run-test-went.cjs): said in other words is not muted, and one step that goes under the skip is.

const assert = require('node:assert/strict');
const test = require('node:test');

const { fixture, git, write } = require('./run-attribution-fixture.cjs');
const { baseTree, fold, onBase } = require('./run-fold-fixture.cjs');
const suite = require('./run-test-went-fixture.cjs');

const text = (rows) => `${rows.join('\n')}\n`;

/** An intent where item `a` is at work on the whole suite: its base folded in since, and nothing of it in the tree. */
function atWork(t) {
  const f = fixture(t, { a: { editable: ['tests/'], check: 'node -e "0"' }, b: { editable: ['web/'] } });
  const put = (files) => { for (const [file, rows] of Object.entries(files)) f.write(file, text(rows)); return Object.keys(files); };
  const land = (files, ...trailers) => {
    f.git('add', ...put(files));
    f.git('commit', '-qm', 'an item landed', ...(trailers.length > 0 ? ['-m', trailers.join('\n')] : []));
  };
  const onMain = (files) => {
    for (const [file, rows] of Object.entries(files)) write(baseTree(f), file, text(rows));
    onBase(f, 'add', '-A');
    onBase(f, 'commit', '-qm', 'the base moved');
    fold(f);
  };
  onMain(suite.base());
  land(suite.start());
  const dispatch = f.start('--item', 'a');
  land(suite.others(), 'Item: c', 'Item: d', 'Item: e');
  onMain(suite.later());
  return { dispatch, f, land, onMain, put };
}

test('an item over a whole suite puts a test back that drives the same harness, before it lands and after the base moved on', (t) => {
  const { dispatch, f, land, onMain, put } = atWork(t);
  f.accepted(dispatch, put(suite.now()));
  const first = f.verify('a');
  assert.deepEqual(first.data?.tests_changed?.switched_off, [], first.out);
  assert.equal(first.code, 0, first.out);
  assert.deepEqual(first.data.tests_changed.guarded.map(({ file, was }) => [file, was]), [[suite.FIRST, "test.skip('the answering case is sent', async () => {"]]);

  // Four files more, all of it committed, and the base folded in again.
  land(suite.now(), 'Item: a');
  onMain({ 'tests/last.test.js': ["test('the last', () => { last(); });"] });
  const fix = f.start('--item', 'a');
  f.accepted(fix, put(Object.fromEntries(['one', 'two', 'three', 'four'].map((name) => [`tests/lib/${name}.js`, [`module.exports = '${name}';`]]))));
  const second = f.verify('a');
  assert.deepEqual(second.data?.tests_changed?.switched_off, [], second.out);
  assert.equal(second.code, 0, second.out);
});

test('that item stops once one step of a running test goes under the skip there, and says which', (t) => {
  const { dispatch, f, put } = atWork(t);
  const page = suite.pageOf(3);
  const step = "await wait(page, 'The shop 3-4');";
  const left = suite.now();
  const without = left[page].filter((row) => row.trim() !== step);
  assert.equal(without.length, left[page].length - 1);
  let told = '';
  for (const [what, under, call] of [['in its very words', step, dispatch], ['in other words', "await wait(page, 'The answer');"]]) {
    f.accepted(call ?? f.start('--item', 'a'), put({ ...suite.now(under), [page]: without }));
    const { code, out, data } = f.verify('a');
    assert.equal(code, 2, `${what}: ${out}`);
    const [{ file, gone, more, ...line }, ...others] = data.tests_changed.switched_off;
    assert.deepEqual([file, others, more], [suite.FIRST, [], undefined], what);
    const { step: said, at, of } = gone[0];
    assert.deepEqual([said, of], ["wait ( page , 'Shop 3-4' )", 'page 3 does 4 as asked'], what);
    assert.deepEqual(gone, [[suite.SETUP, suite.NAMED[0]], [suite.SETUP, suite.NAMED[1]], [suite.MARKS, 'a tone is pinned on its tile']].map(([path, title]) => ({ file: path, title, by: 'step', step: said, at, of })), what);
    told = `switched off: ${file}:${line.line}: ${line.text}\n  gone: ${suite.SETUP}: "${suite.NAMED[0]}": a step of "${of}", "${said}" came back at ${at.file}:${at.line}\n`;
  }
  const { out } = f.human('verify-item', 'a', '--tree', f.root);
  assert.ok(out.includes(told), out);
});
