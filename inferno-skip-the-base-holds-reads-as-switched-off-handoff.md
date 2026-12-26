# Handoff: a test a sibling took out and the item puts back, skipped as the base holds it, reads as switched off

Row 0ev, at the tip `fc6d91b7` and in every version since groups 1 to 14. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

`sortGuards` (`S/run-test-changes.cjs:146`) counts what the item's start holds and what the folds brought in since. It never asks what the base holds. A sibling of the same intent took a guarded test out of the file, so the item's start has no such test. The item puts it back with the guard the base has on it. After a fold of the base the title counts as the base's (`titles` reads each fold's tip), while the guard counts as nobody's, since the fold's two ends both hold it. So the line is `switched_off`, `verify-item` exits 2 with `void`, and the item has no clean record and no landing.

Without a fold the same line passes as a guard of a new test. A literal skip (`test.skip`, `{ skip: 'run by hand' }`) is red with and without a fold.

There is no way round. Another word in the title clears the line, and so would the block put back by another branch, but both only hide the test from the check. The host's own permission check refused the second one as undermining a check, and the item waits.

## Evidence

- Delta, `real-app-tests-wait-on-one-readiness-contract-and-live-on-the-cheapest-layer`, mail 132, 2026-12-26T09:37:00Z: `integration/checklist.test.mjs:593`, `{ skip: DUTCH_OFF }`. The base holds the same title and guard at line 584. The item's start `1869e5acf` does not, since a sibling had taken the test out, and the item put it back in `3de6b0889`.
- Replayed on those commits, start `1869e5acf`, tip `605316320`, base `4b5d43899`: `fc6d91b7` lists line 593 as switched off, the diff below lists nothing. Alpha, node 24.14.1, git 2.43.0, 2026-12-26T10:06Z.
- The same shape through the whole runner, in the fixture of `run-attribution-fixture.cjs`: the base holds the test with its skip, item `sibling` takes it out and lands, item `answering` starts, the base moves and is folded in, and `answering` puts the test back as the base has it. `verify-item answering` exits 2 with the line under `switched_off` at `12ef5060` and at `fc6d91b7`, and 0 with the diff below. Without a fold since the start it exits 0 in all three. Alpha, 2026-12-26T10:36Z.
- A toy repository with five spellings of the skip, each with and without a fold: eight of the ten put-backs are red at `fc6d91b7` and at `12ef5060`.

## How to fix

A skip the base itself holds on a test mutes nothing for the base. So ask the base, as the item's tree holds it (`git merge-base HEAD <base>`, and the same for `origin/<base>`):

1. A guard only puts back what the base has when the item's start holds none of its tests, and each tip of the base that holds one of them holds the guard as often as the file does now.
2. A literal skip does when the start holds no test of that title, and each tip that holds one skips every test of that title, as many as the file has now. It is listed as `already off` with the base's line beside it, so the reviewer sees it.
3. On the base branch itself the base holds the item's own commits, so there nothing is the base's word.

What must not change, and the test holds it: a skip on a test that ran at the item's start stays switched off, also where it ran under another title, where the base runs it, and where the file has it twice and the base once.

Tried on a scratch copy with the diff below. The new test file is red at `fc6d91b7` in its five put-back tests and green with the diff, 10 of 10. `run-test-changes.test.cjs`, `-reworded`, `-sound`, `run-test-moves.test.cjs` and `-keys` are green, 417 tests. The rest of the suite did not run with it.

```diff
--- a/S/run-item-proof.cjs
+++ b/S/run-item-proof.cjs
@@ -294,11 +294,14 @@ function diffHash(tree, from, files) {
   return withScratchIndex(tree, files, (git) => hashOf(git, from, files));
 }
 
-/** The item's diff and the tests it changed (run-test-changes.cjs), both from one scratch index, the lines of the fold `ranges` left out of the second. */
-function readDiff(tree, from, files, ranges = []) {
+/**
+ * The item's diff and the tests it changed (run-test-changes.cjs), both from one scratch index, the lines of the fold `ranges` left
+ * out of the second, and a skip the base's `tips` hold on a test the item puts back.
+ */
+function readDiff(tree, from, files, ranges = [], tips = []) {
   return withScratchIndex(tree, files, (git) => ({
     diff: { from, paths: files, sha256: hashOf(git, from, files) },
-    tests_changed: testsChanged(git, DIFF, from, files, ranges),
+    tests_changed: testsChanged(git, DIFF, from, files, ranges, tips),
   }));
 }
 
@@ -437,7 +440,10 @@ function verified(tree, itemId, options) {
 
   // The proof: what ran, and the item's diff since the same baseline the ownership was read from.
   const from = lib.git(tree, ['rev-parse', '--verify', '--quiet', `${since}^{commit}`], { tolerate: true });
-  const read = from ? readDiff(tree, from, itemFiles(tree, from, editable, claimed), foldRanges(tree, from, base))
+  // On the base branch itself the base holds the item's own commits, so nothing there is the base's word.
+  const tips = lib.currentBranch(tree) === base ? []
+    : [...new Set([base, `origin/${base}`].map((ref) => lib.git(tree, ['merge-base', 'HEAD', ref], { tolerate: true })).filter(Boolean))];
+  const read = from ? readDiff(tree, from, itemFiles(tree, from, editable, claimed), foldRanges(tree, from, base), tips)
     : { diff: null, tests_changed: null };
   const { switched_off: switchedOff, guarded } = read.tests_changed || { switched_off: [], guarded: [] };
   if (switchedOff.length > 0) failed = true;
--- a/S/run-test-changes-fixture.cjs
+++ b/S/run-test-changes-fixture.cjs
@@ -40,16 +40,16 @@ let calls = 0;
 const counted = (args) => { calls += 1; return git(args); };
 
 /**
- * What the item reads as that finds `base`, its files or their commit, and leaves `now`, with the fold `ranges` since: the
- * lines `off`, those `reworded` and the `guards`, each as `<file>:<line>`.
+ * What the item reads as that finds `base`, its files or their commit, and leaves `now`, with the fold `ranges` since and the
+ * `tips` of the base its tree holds: the lines `off`, those `reworded` and the `guards`, each as `<file>:<line>`.
  */
-function told(base, now, ranges = []) {
+function told(base, now, ranges = [], tips = []) {
   const from = typeof base === 'string' ? base : committed(base);
   hold(now);
   // The files the item changed, since its start or since a fold.
   const files = [...new Set([from, ...ranges.map(({ tip }) => tip)].flatMap((state) => git(['diff', '--cached', '--name-only', '--no-renames', state]).split('\n').filter(Boolean)))];
   calls = 0;
-  const { switched_off: off, guarded } = testsChanged(counted, DIFF, from, files, ranges);
+  const { switched_off: off, guarded } = testsChanged(counted, DIFF, from, files, ranges, tips);
   const at = (entries) => entries.map(({ file, line }) => `${file}:${line}`);
   return { off: at(off), reworded: at(guarded.filter(({ was }) => was !== undefined)), guards: at(guarded.filter(({ was }) => was === undefined)) };
 }
--- /dev/null
+++ b/S/run-test-changes-put-back.test.cjs
@@ -0,0 +1,51 @@
+'use strict';
+
+// A test a sibling took out and the item puts back, skipped as the base holds it (run-test-changes.cjs): the base has
+// that skip on that test, so the item mutes nothing. A skip on a test that ran at the item's start, or that the base
+// runs, stays a switch-off, whatever the base says of another test of that title.
+
+const assert = require('node:assert/strict');
+const test = require('node:test');
+
+const { JS, committed, lines, told } = require('./run-test-changes-fixture.cjs');
+
+const OFF = 'const OFF = !dutch();';
+const PLAIN = "test('plain', () => { plain(); });";
+const LATER = "test('later', () => { later(); });";
+const LIVE = "test('the Dutch list', () => { read(); });";
+const FORMS = {
+  'a computed option': ["test('the Dutch list', { skip: OFF }, () => { read(); });"],
+  'a literal option': ["test('the Dutch list', { skip: 'run by hand' }, () => { read(); });"],
+  'test.skip': ["test.skip('the Dutch list', () => { read(); });"],
+  'a guard in the body': ["test('the Dutch list', (t) => {", "  if (OFF) return t.skip('no Dutch');", '  read();', '});'],
+  skipIf: ["test.skipIf(OFF)('the Dutch list', () => { read(); });"],
+};
+
+/** What the reader says when main holds `main`, and after a fold `main2`, and the item finds `start` and leaves `now`. */
+function reads({ main, main2 = null, start, now }) {
+  const [held, tip, from] = [main, main2 || main, start].map((rows) => committed({ [JS]: lines(...rows) }));
+  return told(from, { [JS]: lines(...now) }, main2 ? [{ held, tip }] : [], [tip]).off;
+}
+
+for (const [name, form] of Object.entries(FORMS)) {
+  const main = [OFF, PLAIN, ...form];
+  const main2 = [...main, LATER];
+  const start = [OFF, PLAIN];
+  const mended = form.map((row) => row.replace('read()', 'settle(); read()'));
+
+  test(`${name}: a test put back as the base skips it is no switch-off, with and without a fold since`, () => {
+    assert.deepEqual(reads({ main, start, now: main }), []);
+    assert.deepEqual(reads({ main, main2, start, now: main2 }), []);
+    assert.deepEqual(reads({ main, main2, start, now: [OFF, PLAIN, ...mended, LATER] }), [], 'its body may have changed');
+  });
+
+  test(`${name}: a test that ran at the item's start, or that the base runs, is switched off`, () => {
+    const cases = {
+      'the start ran it': { main, main2, start: [OFF, PLAIN, LIVE], now: main2 },
+      'the start ran it under another title': { main, main2, start: [OFF, PLAIN, LIVE.replace('the Dutch list', 'the list in Dutch')], now: main2 },
+      'the base runs it': { main: [OFF, PLAIN, LIVE], main2: [OFF, PLAIN, LIVE, LATER], start, now: main2 },
+      'the base holds it once and the item twice': { main, main2, start, now: [...main2, ...form] },
+    };
+    for (const [why, one] of Object.entries(cases)) assert.notDeepEqual(reads(one), [], why);
+  });
+}
--- a/S/run-test-changes.cjs
+++ b/S/run-test-changes.cjs
@@ -141,7 +141,8 @@ function countGuards(counts, text, file, sign = 1) {
 /**
  * The guards among `off`, the switch-off lines the item added to `file`, whose text is `now`: `guarded`, those on
  * a test the base did not hold, and `held`, those the base held on the same test. `base` holds what the base has of
- * the file, `at` its start and, per fold since, `[tip, held]`. Each text is one `textOf` gives, of '' where there is none.
+ * the file, `at` its start, per fold since `[tip, held]`, and `tips`, the file as the base itself has it now. Each text is
+ * one `textOf` gives, of '' where there is none.
  */
 function sortGuards(file, now, off, base) {
   const guards = off.filter((entry) => guardsOn(now, entry.line, file) !== null);
@@ -151,11 +152,20 @@ function sortGuards(file, now, off, base) {
   const over = countGuards(new Map(), now, file);
   for (const text of base.at) countGuards(over, text, file, -1);
   for (const [tip, held] of base.folds) { countGuards(over, tip, file, -1); countGuards(over, held, file); }
+  const own = new Set(base.at.flatMap(({ seen }) => titlesIn(seen)));
+  const here = countGuards(new Map(), now, file);
+  const tips = base.tips.map((tip) => ({ titles: new Set(titlesIn(tip.seen)), guards: countGuards(new Map(), tip, file) }));
+  /** Whether a guard puts back what the base has: the start holds none of its tests, and each tip that holds one holds the guard as often. */
+  const putBack = ({ key, titles: on }) => {
+    if (on === null || on.some((title) => own.has(title))) return false;
+    const held = tips.filter((tip) => on.some((title) => tip.titles.has(title)));
+    return held.length > 0 && held.every((tip) => (tip.guards.get(key) || 0) >= here.get(key));
+  };
   const sorted = { guarded: [], held: [] };
   for (const entry of guards) {
     const muting = guardsOn(now, entry.line, file).filter((guard) => texts.length > 0 && (guard.titles === null || guard.titles.some((title) => titles.has(title))));
     // Where the file holds more of one than the base did, no line tells which is the item's, so each counts.
-    if (!muting.some(({ key }) => over.get(key) > 0)) sorted[muting.length === 0 ? 'guarded' : 'held'].push(entry);
+    if (!muting.some((guard) => over.get(guard.key) > 0 && !putBack(guard))) sorted[muting.length === 0 ? 'guarded' : 'held'].push(entry);
   }
   return sorted;
 }
@@ -262,6 +272,25 @@ function rewordsIn(now, base, patch, reads, texts) {
   return found;
 }
 
+/**
+ * The lines of `now` that skip, by a literal, a test the start does not hold and the base does, by their number, each with
+ * the base's line: a test a sibling took out, put back as the base has it. `starts` are the texts of the file at the item's
+ * start, `tips` the file as each ref of the base has it. Where a tip runs a test of that title, or has fewer of it, none is.
+ */
+function broughtBack(now, starts, tips) {
+  const found = new Map();
+  const calls = testCalls(now);
+  const titled = (some, title) => some.filter((call) => call.title === title);
+  const held = tips.map(testCalls);
+  for (const call of calls) {
+    if (!call.off || call.title === null || stands(starts, call.title)) continue;
+    const there = held.map((some) => titled(some, call.title)).filter((some) => some.length > 0);
+    if (there.length === 0 || !there.every((some) => some.every(({ off }) => off) && some.length >= titled(calls, call.title).length)) continue;
+    for (const line of call.marks) found.set(line, there[0][0].own);
+  }
+  return found;
+}
+
 /**
  * What `rewordsIn` gives for `file` in every state of the base the item's tree holds: `from`, and the tip of each fold
  * in `ranges` that changed the file since. A line counts when it rewords one in each. `changed` are the test files
@@ -361,9 +390,9 @@ function codeOver(git, from, ranges, scripts, status) {
 
 /**
  * The tests the item changed over its `files` from `from`, read through `git`, its scratch index, by `diff`, the
- * arguments of its diff (run-item-proof.cjs), with the fold `ranges` since.
+ * arguments of its diff (run-item-proof.cjs), with the fold `ranges` since and the `tips` of the base the tree holds.
  */
-function testsChanged(git, diff, from, files, ranges) {
+function testsChanged(git, diff, from, files, ranges, tips = []) {
   const changed = { modified: [], deleted: [], switched_off: [], guarded: [] };
   const read = files.filter((file) => isTestFile(file) || /\.rs$/i.test(file));
   if (read.length === 0) return changed;
@@ -401,8 +430,13 @@ function testsChanged(git, diff, from, files, ranges) {
     const { guarded, held: same } = sortGuards(file, textOf(blob('', file)), off, {
       at: paths.map((path) => textOf(blob(from, path))),
       folds: ranges.flatMap((range) => paths.map((path) => [textOf(blob(range.tip, path)), textOf(blob(range.held, path))])),
+      tips: tips.flatMap((tip) => paths.map((path) => textOf(blob(tip, path)))),
     });
     const words = off.length > 0 ? reworded(git, diff, from, file, at('', file), ranges, [...new Set([...scripts, file])], at) : new Map();
+    if (off.length > 0 && script) {
+      const starts = paths.map((path) => blob(from, path).replace(/\\(['"`])/g, '$1'));
+      for (const [line, was] of broughtBack(at('', file), starts, tips.flatMap((tip) => paths.map((path) => at(tip, path))))) if (!words.has(line)) words.set(line, was);
+    }
     /** Whether the skips on `line` are told by the rows of a table, and only new ones have one. */
     const kept = (line) => (marked.get(line)?.tables ?? [null]).every((rows) => rows && rowsKept(at('', file), rows, bases()));
     const red = new Set(off.filter((entry) => !same.includes(entry) && !guarded.includes(entry) && !words.has(entry.line) && !kept(entry.line)).map(({ line }) => line));
```
