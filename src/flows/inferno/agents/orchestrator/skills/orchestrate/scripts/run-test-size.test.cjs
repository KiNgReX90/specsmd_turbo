'use strict';

// An answer for a test that is put back, weighed on a tree of the size of a real suite (run-test-size-fixture.cjs): it frees the line, what it
// tells to compare are the tests that are really gone, and what it reads for that stays within a count. A clock tells nothing on a busy machine.

const { test } = require('node:test');
const assert = require('node:assert');

const { FIRST, GONE, NEW, OWN, SEEN, answered, made, pageOf } = require('./run-test-size-fixture.cjs');

/** What one answer may read: a third more than the tests of the tree and what they run, where a read by bare words takes in 580 files for the test put back alone. */
const MOST = { files: 120, steps: 12000 };
/** The tests that are gone, each by its file and its title, none where that is no plain one. */
const LOST = Object.entries(GONE).flatMap(([at, titles]) => titles.map((title) => `${pageOf(Number(at))}: ${title.startsWith('page') ? title : 'no plain title'}`)).sort();
const titled = ({ file, title }) => `${file}: ${title === null || title.includes('${') ? 'no plain title' : title}`;

const item = answered();

test('the made tree is of the size of a real suite', () => {
  const files = made.files();
  const some = (start, end) => files.filter((file) => file.startsWith(start) && file.endsWith(end)).length;
  assert.deepStrictEqual([some('tests/shop/', '.test.js'), some('src/lib/area-', '.js'), some('promo/', '.json'), LOST.length], [41, 600, 6, 14]);
  assert.ok(item.files.length > 75 && item.files.length < 90, `the item changes ${item.files.length} files`);
  const tests = made.count(/^\s*test(?:\.\w+)*\(/gm);
  assert.ok(tests > 450 && tests < 550, `the files hold ${tests} tests`);
  // Of the steps that the test put back has, the base knows all but these.
  assert.deepStrictEqual([OWN.length, NEW.length], [28, 8]);
});

test('an answer frees the test put back on a tree of the size of a real suite, and refuses none of the tests that run on there', () => {
  assert.deepStrictEqual(item.off.map(({ line, unanswered }) => [line, unanswered]), []);
  assert.deepStrictEqual(item.refused, []);
  assert.deepStrictEqual(item.guarded.map(({ file, line, answer }) => [file, line, Boolean(answer)]), [[FIRST, item.lineOf(FIRST, 'the answering case is sent to the buyer'), true]]);
});

test('an answer tells to compare the tests that are gone from a tree of the size of a real suite, and no other', () => {
  assert.deepStrictEqual(item.guarded.flatMap(({ answer }) => answer?.gone ?? []).map(titled).sort(), LOST);
});

test('an answer reads no more of a tree of the size of a real suite than what its tests run', () => {
  assert.ok(item.load, 'what the answer read is not told');
  const { files, steps } = item.load;
  assert.ok(files > 0 && files <= MOST.files, `${files} files are read, and ${MOST.files} may be`);
  assert.ok(steps > 0 && steps <= MOST.steps, `${steps} steps are read, and ${MOST.steps} may be`);
});

test('without an answer the test put back stays held there, beside the tests that are gone', () => {
  const { off, guarded } = answered(undefined, { silent: true });
  assert.deepStrictEqual([off.map(({ file, line }) => [file, line]), guarded], [[[FIRST, item.lineOf(FIRST, 'the answering case is sent to the buyer')]], []]);
  assert.strictEqual(off[0].gone.length + off[0].more, LOST.length);
  assert.ok(item.lineOf(FIRST, SEEN) > off[0].line);
});
