'use strict';

// An answer for a test that is put back, weighed where the harness is a kit in files that call each other and nothing is muted (run-test-kit-fixture.cjs):
// it frees the line, however the item says its harness and its tests in other words. Two mutes in the same tree are refused where they stand.

const { test } = require('node:test');
const assert = require('node:assert');

const { FIRST, KIT, TITLE, changed, holds, pageOf, sells, shelfOf, skipped, treeOf } = require('./run-test-kit-fixture.cjs');

/** What one answer may read here: a third more than the 20 files that hold a test or a step of one, and than the 2230 steps that a read to its end takes in. */
const MOST = { files: 27, steps: 3000 };
/** How many places in the test put back and in the harness a reader is told to look at. */
const PLACES = 5;

const TREE = { pages: 6, renamed: [4], gone: { 1: { gone: [1], greets: false }, 2: { gone: [3] } } };
/** The tests that are gone, by their file and their title: the loop over languages of one page has no plain one. */
const LOST = [`${pageOf(1)}: ${sells(1, 1)}`, `${pageOf(1)}: no plain title`, `${pageOf(2)}: ${sells(2, 3)}`].sort();
const titled = ({ file, title }) => `${file}: ${title === null || title.includes('${') ? 'no plain title' : title}`;

const tree = treeOf(TREE);
const item = tree.answered();
const isFreed = (read) => {
  assert.deepStrictEqual(read.off.map(({ line, unanswered }) => [line, unanswered]), []);
  assert.deepStrictEqual(read.refused, []);
  assert.deepStrictEqual(read.guarded.map(({ file, line, answer }) => [file, line, Boolean(answer)]), [[FIRST, read.lineOf(FIRST, TITLE), true]]);
};
/** The answer that was taken. One that is refused tells nothing of what it reads or tells, since the read stops there. */
const taken = ({ off, guarded }) => {
  assert.deepStrictEqual(off.map(({ unanswered }) => unanswered), []);
  return guarded[0].answer;
};

test('the made tree has a kit in several files and a test file that goes by another name', () => {
  const files = tree.files();
  assert.strictEqual(files.filter((file) => file.startsWith(`${KIT}/`)).length, 9);
  assert.deepStrictEqual([pageOf(4), shelfOf(4), pageOf(5)].map((file) => files.includes(file)), [false, true, true]);
  assert.ok(item.files.length > 20 && item.files.length < 30, `the item changes ${item.files.length} files`);
});

test('an answer is taken where the item says a step of its kit, of its tests and of a renamed file in other words', () => isFreed(item));

test('an answer is taken where the kit has a new guard before what it does', () => isFreed(treeOf({ ...TREE, harness: { guard: true } }).answered()));

test('an answer is taken where the kit tries again what it does', () => isFreed(treeOf({ ...TREE, harness: { retry: true } }).answered()));

test('an answer tells to compare the tests that are gone, and none that runs on under a title that is no plain text or in a renamed file', () => {
  assert.deepStrictEqual(taken(item).gone.map(titled).sort(), LOST);
});

test('an answer names a handful of places where what is gone may stand under the skip, each by its file and line', () => {
  const { may } = taken(item);
  assert.ok(may.length <= PLACES, `${may.length} places are named, and ${PLACES} may be: ${may.map(({ at, step }) => `${at.file}:${at.line} ${step}`).join('; ')}`);
  for (const { at, step } of may) assert.ok(tree.files().includes(at.file) && at.line > 0, `${step} has no place`);
});

test('an answer reads no more than the tests and the kit that they run', () => {
  taken(item);
  const { files, steps } = item.load;
  assert.ok(files > 0 && files <= MOST.files, `${files} files are read, and ${MOST.files} may be`);
  assert.ok(steps > 0 && steps <= MOST.steps, `${steps} steps are read, and ${MOST.steps} may be`);
});

test('the last check of a running test, moved under the skip, is refused where it stands there', () => {
  const lines = "expect(await text(page, '.lines')).toContain('line 5-2');";
  holds(tree.answered((rows) => ({ [pageOf(5)]: changed(rows(pageOf(5)), lines, () => []), [FIRST]: skipped(rows(FIRST), [lines]) })), lines);
});

test('an early return in a test in a loop, before a step that is said under the skip as well, is refused where that stands', () => {
  const welcome = "await wait(page, 'Welcome 3-5');";
  holds(tree.answered((rows) => ({ [pageOf(3)]: changed(rows(pageOf(3)), welcome, (row) => ["    if (page.url() !== '') return;", row]), [FIRST]: skipped(rows(FIRST), [welcome]) })), welcome);
});
