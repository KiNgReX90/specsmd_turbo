# Handoff: a landing cut from a run's own commits makes the run's new guarded tests read as switched off

Row 0ff, at main `80fe3051`, whose `src` is that of `9410da96`, here the tip. It is the same at `12ef5060`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

A new test under a guard, such as `{ skip: SKIP }`, is a line for the reviewer and no switch-off, since the base never held it. `sortGuards` (`S/run-test-changes.cjs:150`) counts as the base's every title that stands in the tip of a fold since the item's start (`:153-154`). A branch that `delivery.landings` names is such a fold too. Where that branch was cut from the run's own commits, its tip holds the run's own new tests. So a test the item itself brought under a guard counts as a test of the base, and its guard turns `verify-item` red, exit 2. No builder can clear it: the only edit that does is to take the guard, or the test, away.

The range of such a fold already says that it is a landing, with `held` the last commit it shares with the run (`foldRanges`, `S/run-fold.cjs`). What stands at both ends is the run's own.

## Evidence

- Host Delta, intent `a-scan-finds-what-ships-and-the-check-asks-the-right-question`, item `sfm-no-console-window-opens-when-a-scanner-starts`. Its proof of 2026-12-26T19:26:27Z at `17590d169` ran its check for 594 s, green, and is void: "it switched off a test at integration/scanner-windows.test.mjs:30".
- The line is `test('TC-421 a scan and a check open no window beside the app', { skip: SKIP }, ...)`. The item wrote it so, with `SKIP` false on Windows. `main` never held the file.
- Two landings were merged after it: `direct/scan-desk-20261226`, `a19e2c015..37b95c1f6`, 8 files, and `direct/scan-last-step-20261226`, `f83db4ec0..357e24dd9`, 10 files. Both were cut from the intent's own commits. Neither touched `integration/scanner-windows.test.mjs`: it is byte-equal at both ends of each.
- Read again on those commits by both versions on a second machine: `12ef5060` and `9410da96` both say `switched off` for line 30. With the diff below nothing is switched off, and line 30 is shown as a guard.

The way round, which this host took: a branch that lands in a running intent is cut from the base, never from the intent. The intent built its last step anew from `a19e2c015` with such landings, and the tree came out byte-equal. That voided the accepted bytes of eleven files in nine open items, so three `dispatch-log --no-builder` with their `accept-dispatch` had to take them in, and 14 item reviews were read again, 24 reads, all clean. From the red to the last record it took 37 minutes.

## How to fix

Of a landing only what it brought in counts as the base's in `sortGuards`: the titles in its tip that `held` lacks, and nothing of a file that is byte-equal at both ends. A fold of the base itself stays as it is.

What must not change: a test a landing did bring in ran as it came, so a guard an item puts on it is a switch-off. The new test pins both.

It stops one thing less, which is red today by accident. A sibling brings a live test after the item's start, and the item puts a guard on it. Without a landing that is a guard for the reviewer, in every version read here. With a landing cut from the run it is a switch-off, since the landing's tip holds that test too. With the diff it is a guard in both, exit 0 with the line shown (run on 2026-12-26 with and without the landing). Whether a guard on a sibling's running test should stop the item is a question of its own, and `inferno-build-next.md` names it under what was seen.

Tried with the diff below. The new test in `run-landing.test.cjs` is red at the tip, exit 2 where 0 is expected, and green with it. Green too with it: `run-landing` 19, `-review` 10, `-cases` 13, `run-test-changes` 47, `-put-back` 156, `-reworded` 206, `-rows` 132, `-sound` 162, `run-test-moves` 19, `run-item-proof` 8. The rest of the suite did not run with it.

```diff
--- a/S/run-landing.test.cjs
+++ b/S/run-landing.test.cjs
@@ -263,6 +263,40 @@
   assert.deepEqual(result.data.tests_changed.switched_off, [{ file: TESTS, line: 9, text: 'test.skip(\'the spend\', () => {});' }]);
 });
 
+test('a landing cut from the run makes no guarded test of the run\'s own a test of the base, and one it brought is', (t) => {
+  const TESTS = 'balance.test.cjs';
+  const guarded = (title) => `test('${title}', { skip: noTill }, () => {});\n`;
+  const f = opened(t, { a: [TESTS] });
+  const dispatch = f.start('--item', 'a');
+  f.write(TESTS, guarded('the balance'));
+  f.accepted(dispatch, [TESTS]);
+  f.land(TESTS);
+  const shown = () => {
+    const result = f.verify('a');
+    assert.equal(result.code, 0, result.out);
+    assert.deepEqual(result.data.tests_changed.switched_off, []);
+    assert.deepEqual(result.data.tests_changed.guarded.map(({ line }) => line), [1]);
+  };
+  shown();
+  // The run's test stands at both ends of each: in a file the first leaves alone, and that the second adds a test to.
+  const spend = 'test(\'the spend\', () => {});\n';
+  for (const [file, body] of [['o.cjs', 'the landing\n'], [TESTS, `${guarded('the balance')}\n\n\n${spend}`]]) {
+    f.git('checkout', '-q', ...(file === TESTS ? ['direct/x'] : ['-b', 'direct/x']));
+    f.write(file, body);
+    f.land(file);
+    f.git('checkout', '-q', 'intent');
+    f.git('merge', '-q', '--no-ff', '-m', 'the landing rides', 'direct/x');
+    shown();
+  }
+  // That test runs as the landing brought it, so a guard on it is the item's mute.
+  const fix = f.start('--item', 'a');
+  f.write(TESTS, `${guarded('the balance')}\n\n\n${guarded('the spend')}`);
+  f.accepted(fix, [TESTS]);
+  const muted = f.verify('a');
+  assert.equal(muted.code, 2, muted.out);
+  assert.deepEqual(muted.data.tests_changed.switched_off.map(({ line }) => line), [5]);
+});
+
 test('delivery.landings must be a list of branch globs, and names none when it is unset', (t) => {
   const f = fixture(t, { a: ['a.cjs'] });
   assert.deepEqual(landings(lib.readConfig(f.root)), []);
--- a/S/run-test-changes.cjs
+++ b/S/run-test-changes.cjs
@@ -145,13 +145,18 @@
 /**
  * The guards among `off`, the switch-off lines the item added to `file`, whose text is `now`: `guarded`, those on
  * a test the base did not hold, and `held`, those the base held on the same test. `base` holds what the base has of
- * the file, `at` its start and, per fold since, `[tip, held]`. Each text is one `textOf` gives, of '' where there is none.
+ * the file, `at` its start and, per fold since, `[tip, held, landing]`. Each text is one `textOf` gives, of '' where there is none.
+ *
+ * A landing may be cut from the run itself (run-landing.cjs). What it holds at both ends is then the run's own, so only what it
+ * brought in is the base's: no test that stood where it was cut, and nothing of a file it left as it was.
  */
 function sortGuards(file, now, off, base) {
   const guards = off.filter((entry) => guardsOn(now, entry.line, file) !== null);
   if (guards.length === 0) return { guarded: [], held: [] };
-  const texts = [...base.at, ...base.folds.map(([tip]) => tip)].filter(({ seen }) => seen.raw !== '');
-  const titles = new Set(texts.flatMap(({ seen }) => titlesIn(seen)));
+  const folds = base.folds.filter(([tip, held, landing]) => !(landing && tip.seen.raw === held.seen.raw));
+  const texts = [...base.at, ...folds.map(([tip]) => tip)].filter(({ seen }) => seen.raw !== '');
+  const brought = folds.flatMap(([tip, held, landing]) => { const stood = new Set(landing ? titlesIn(held.seen) : []); return titlesIn(tip.seen).filter((title) => !stood.has(title)); });
+  const titles = new Set([...base.at.flatMap(({ seen }) => titlesIn(seen)), ...brought]);
   const over = countGuards(new Map(), now, file);
   for (const text of base.at) countGuards(over, text, file, -1);
   for (const [tip, held] of base.folds) { countGuards(over, tip, file, -1); countGuards(over, held, file); }
@@ -404,7 +409,7 @@
     if (off.length === 0 && !(script && MAY_SKIP.test(blob('', file)))) continue;
     const { guarded, held: same } = sortGuards(file, textOf(blob('', file)), off, {
       at: paths.map((path) => textOf(blob(from, path))),
-      folds: ranges.flatMap((range) => paths.map((path) => [textOf(blob(range.tip, path)), textOf(blob(range.held, path))])),
+      folds: ranges.flatMap((range) => paths.map((path) => [textOf(blob(range.tip, path)), textOf(blob(range.held, path)), range.landing !== undefined])),
     });
     const words = off.length > 0 ? reworded(git, diff, from, file, at('', file), ranges, [...new Set([...scripts, file])], at) : new Map();
     /** Whether the skips on `line` are told by the rows of a table, and only new ones have one. */
```
