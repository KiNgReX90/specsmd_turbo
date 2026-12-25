# Handoff: a test the base already switches off reads as newly switched off once an item rewords its line, and that red now stops the item's record and its landing

Row 0ek. Met on the first host on 2026-12-24. Read, changed and tested at the tip `12ef5060`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

1. **The line is new, the mute is not.** `testsChanged` (`S/run-test-changes.cjs:139`) reads every added line that switches a test off. A host that runs a case by hand writes it as `test('TC-278 A Watch message pauses ...', { skip: 'run by hand ...' }, () => {})`. Title and switch-off share the line, so an item that rewords the title, or the reason, adds a line that switches a test off. Row 0u forgives this for a moved file and only under the same title (`movedSwitchOffs`). Row 0cv forgives a computed skip and no literal one.
2. **Since the round of 2026-12-24 that red has no way on.** A switched-off line voids the proof (`voidedBy` in `S/run-real-app-prove.cjs`), so `verify-item` walks no journey. `stands` in `S/run-prove-owed.cjs` then refuses the clean record with exit 2 and `integrate --item` with `ITEM_PROOF_OWED`, and both say "send the red to its builder". The builder can only undo the rename. The scripts before the round print the line, exit 2, and let the record and the landing go on.

## Evidence

- Title bar, mail 45, 2026-12-24T23:58:44Z, on `3c9a846f3`: 21 of 21 journeys green and every case red first, and `verify-item` exits 2 on one line only, `switched off: integration/background-watch.test.mjs:1026`. That is TC-278, skipped on main with the same words. The item renamed "Watch message" to "vulnerability watch message" there. The session read it by hand and went on, which the tip no longer allows.
- `testsChanged` of the tip over a two-line fixture with that rename, 2026-12-25 17:53Z: `switched_off` holds the line, `guarded` is empty.
- The host has two cases of this form today, TC-277 and TC-278 in `integration/background-watch.test.mjs`.

## How to fix

A line that rewords a literal switch-off of the base is listed under `tests_changed.guarded`, not under `switched_off`. The proof passes, and the item's reviewer reads the line in its dispatch, as with a guard. It counts only inside one hunk of the file's diff without context: the hunk takes out a line that switched off a test under the same title, or under a title while the new one stood on no removed line of the file. One line of the base answers for one new line. A guard answers for none, since its test ran somewhere. Where the hunk takes out a live test's line as well, no rename is read.

Tried on a scratch copy: the nine cases below, and `run-test-changes.test.cjs` (24 tests), `run-test-moves.test.cjs` (19) and `run-prove-void.test.cjs` are green. The rest of the suite did not run.

| Change to the file | Today | With the change |
| --- | --- | --- |
| A skipped test renamed | switched off | guarded |
| Its reason reworded | switched off | guarded |
| A live test skipped | switched off | switched off |
| A live test renamed and skipped | switched off | switched off |
| A skipped test out, the live one beside it renamed and skipped | switched off | switched off |
| A skipped test out, the live one beside it skipped under its own title | switched off | switched off |
| A computed skip made a literal one | switched off | switched off |
| One skipped test becomes two | both switched off | the second switched off |
| A new skipped test elsewhere | switched off | switched off |

```diff
--- a/S/run-test-changes.cjs
+++ b/S/run-test-changes.cjs
@@ -132,6 +132,37 @@ function sortGuards(file, now, off, base) {
   return sorted;
 }
 
+/** The title of the one test or group a line calls by a literal, or null. */
+function titleOn(line) {
+  const titles = titlesIn(view(line));
+  return titles.length === 1 ? titles[0] : null;
+}
+
+/**
+ * The lines among `off` that reword a line whose test the base had switched off already: `patch`, the file's diff
+ * without context, replaces that line by this one, under the same title or under one no removed line of the file
+ * called. A line of the base answers for one line, and one that held a guard for none, since that test ran somewhere.
+ * Where the hunk takes a live test's line out as well, no line tells which of the two was renamed, so none is.
+ */
+function rewordedOff(file, patch, off) {
+  const removed = patch.split('\n').filter((line) => /^-(?!-- )/.test(line)).map((line) => titleOn(line.slice(1)));
+  return patch.split(/^@@ /m).slice(1).flatMap((hunk) => {
+    const at = Number(/\+(\d+)/.exec(hunk)[1]);
+    const lines = hunk.split('\n').slice(1);
+    const count = lines.filter((line) => line.startsWith('+')).length;
+    const gone = lines.filter((line) => line.startsWith('-')).map((line) => line.slice(1)).filter((line) => titleOn(line) !== null);
+    const was = gone.filter((line) => isSwitchOff(line, file) && !isGuard(line, file)).map(titleOn);
+    const live = was.length < gone.length;
+    return off.filter(({ line }) => line >= at && line < at + count).filter(({ text }) => {
+      const title = titleOn(text);
+      if (title === null) return false;
+      const from = was.includes(title) ? was.indexOf(title) : was.findIndex(() => !live && !removed.includes(title));
+      if (from !== -1) was.splice(from, 1);
+      return from !== -1;
+    });
+  });
+}
+
 /**
  * The tests the item changed over its `files` from `from`, read through `git`, its scratch index, by `diff`, the
  * arguments of its diff (run-item-proof.cjs), with the fold `ranges` since.
@@ -150,7 +181,8 @@ function testsChanged(git, diff, from, files, ranges) {
     if (isTestFile(file) && (letter === 'M' || letter === 'T')) changed.modified.push(file);
     if (isTestFile(file) && letter === 'D') changed.deleted.push(file);
     if (!letter || letter === 'D') continue;
-    const added = parseAddedLines(git([...diff, '-U0', from, '--', literal(file)])).filter((entry) => isSwitchOff(entry.text, file));
+    const patch = git([...diff, '-U0', from, '--', literal(file)]);
+    const added = parseAddedLines(patch).filter((entry) => isSwitchOff(entry.text, file));
     const base = added.length > 0 && ranges.length > 0 ? baseLines(git, ranges, file) : new Set();
     const off = moved(file, added.filter((entry) => !base.has(entry.line)));
     if (off.length === 0) continue;
@@ -159,8 +191,9 @@ function testsChanged(git, diff, from, files, ranges) {
       at: paths.map((path) => blobAt(git, from, path)),
       folds: ranges.flatMap((range) => paths.map((path) => [blobAt(git, range.tip, path), blobAt(git, range.held, path)])),
     });
+    const reworded = letter === 'M' ? rewordedOff(file, patch, off) : [];
     for (const entry of off.filter((one) => !held.includes(one))) {
-      changed[guarded.includes(entry) ? 'guarded' : 'switched_off'].push({ file, line: entry.line, text: entry.text.trim() });
+      changed[guarded.includes(entry) || reworded.includes(entry) ? 'guarded' : 'switched_off'].push({ file, line: entry.line, text: entry.text.trim() });
     }
   }
   return changed;
```

**The test that pins it** is that table, one case a row, in `S/run-test-changes.test.cjs`. One more in `S/run-prove-void.test.cjs`: an item that owes a prove renames a skipped test, and its proof has `void: null` and its clean review records.

What must not change: the seven rows of the table that stay switched off, in whole or in part.

**What a host does until then.** The item gives the reason a name, `const BY_HAND = 'run by hand ...'` and `{ skip: BY_HAND }`, in the same change as the title. That reads as a guard on a test the base did not hold, so the proof passes and the reviewer reads the line. Tried on the tip. It needs the new title: on a test that keeps its title a computed skip is a switch-off too.
