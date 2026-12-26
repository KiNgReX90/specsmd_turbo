# Handoff: a test that ran passes as a new skipped row of a table

Row 0fe, at the tip `fc6d91b7`. It came with `4c396882`. Found by a cold review of `12ef5060..fc6d91b7` on 2026-12-26, before any host took it. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

It stays at `12ef5060`, which stops every case below, and that is its way round. No host installs a version with the commit before this stands.

## What is wrong

A table that takes a skip for a new row is a guard and no switch-off when each row the base had of it still runs (`rowsKept`, `S/run-test-changes.cjs:167`, asked at `:407`). A row counts as new when no list in the base of this one file holds the same row. So a test that stood beside the table under its own name, or a row of another file's table, or a row of another list spelled another way, comes back as the new row, and it no longer runs.

## Evidence

Read by both versions over a repository of its own, by the reviewer and again by the author of this file. Linux desktop, node 24.14.1, git 2.43.0, 2026-12-26 between 10:17Z and 10:43Z. The first case ran under `node --test` as well: 3 pass on the base, 2 pass and 1 skipped after the item.

| What the item writes | `12ef5060` | `fc6d91b7` |
| --- | --- | --- |
| `test('pays by phone', ...)` goes, and the table beside it gets `{ title: 'pays by phone', input: 'phone', want: 4, skip: true }`, its loop `{ skip: one.skip }` | switched off | a guard |
| the row `['phone', 4]` goes from the table of one file to that of another as `['phone', 4, 'later']` | switched off | a guard |
| a row of a second list in the file comes in with a key more, and a skip | switched off | a guard |
| the same row, taken from the same table | switched off | switched off |

Random edits of test files, each read by both versions and run with the condition on and off, met it by themselves 5 times in 518. None of it stands in a host yet: no table with a skip field in the first host's tests at `14caf5ecd`, and no such change in 2,154 of its commits, 113 merges, 226 windows with a fold, or 570 commits of the flow's own history.

## How to fix

Such a table is a guard only where nothing else went: the item took no line out of any test file the base held but those the table itself stands on, its rows and its loop up to what the test runs. A test that is gone may be the one under the skip now, in other words. An item that changes more in its tests writes the new case as a test of its own, which its title makes a guard.

One sound change stops with this where the tip lets it pass, and it stops at `12ef5060` too: a table that gets a skip for a new row in an item that also rewrites a live test beside it.

Tried with the diff below, and laid beside the diffs of rows 0ev and 0fd. Where it meets 0ev's, in one hunk of `run-test-changes.cjs`, both changes stand. `run-test-changes-sound.test.cjs`: 134 tests, 6 of them red at `fc6d91b7` (four new, two that expected less), all green with it. Green too: `run-test-changes` 47, `-reworded` 206, `run-test-moves` 19, `-keys` 15, `run-test-files` 13. Random edits, 1,242 cases read with the diffs of all three rows and run with the condition on and off: nothing that `12ef5060` stops and that mutes a running test passes. On the 180 commits of the first host in which either version sees a skip, the diffs of rows 0ev, 0fd and 0fe together stop what `fc6d91b7` stops and no more, and on the 195 commits of its running branches they answer as `12ef5060` does. The rest of the suite did not run with it.

```diff
--- a/S/run-test-changes-sound.test.cjs
+++ b/S/run-test-changes-sound.test.cjs
@@ -181,7 +181,10 @@ const MUTED = [
   ['a row by a name that takes a test of the base in', ["const ships = { name: 'ships', input: 2, skip: true };", 'test(ships.name, () => pay(ships.input));', "for (const { name, input } of [{ name: 'pays', input: 1 }]) test(name, () => pay(input));"],
     ["const ships = { name: 'ships', input: 2, skip: true };", "for (const { name, input, skip } of [{ name: 'pays', input: 1 }, ships]) test(name, { skip }, () => pay(input));"], [2]],
   ['a new table with a skip in a file the base held', LIVE(), [...LIVE(), ...ROWS(KEYED_SKIP, "{ name: 'ships', run: ships }", "{ name: 'sells', run: sells, skip: noTill }")], [8]],
-  ['a live test that goes into a table, with a skip by its place', [...ROWS(NAMED_ROW, "['pays', pays]"), "test('sells', sells);"], ROWS(PLACED_SKIP, "['pays', pays]", "['sells', sells, noTill]"), [3]],
+  ['a live test that goes into a table, with a skip by its place', [...ROWS(NAMED_ROW, "['pays', pays]"), "test('sells', sells);"], ROWS(PLACED_SKIP, "['pays', pays]", "['sells', sells, noTill]"), [3, 5]],
+  ['a live test that becomes a row of data, with a skip by its name', [...DATA('{ name, input }', "{ name: 'pays', input: 1 }"), "test('sells', () => { pay(2); });"], DATA('{ name, input, skip }', "{ name: 'pays', input: 1 }", "{ name: 'sells', input: 2, skip: true }"), [6]],
+  ['a live test that becomes such a row beside a new live one', [...DATA('{ name, input }', "{ name: 'pays', input: 1 }"), "test('sells', () => { pay(2); });"], [...DATA('{ name, input, skip }', "{ name: 'pays', input: 1 }", "{ name: 'sells', input: 2, skip: true }"), "test('ships', () => { pay(3); });"], [6]],
+  ['a row another table of the file held, spelled another way', [...DATA('{ name, input }', "{ name: 'pays', input: 1 }"), ...DATA('{ name, input }', "{ name: 'ships', input: 2 }").map((row) => row.replace('cases', 'more'))], DATA('{ name, input, skip }', "{ name: 'pays', input: 1 }", "{ name: 'ships by card', input: 2, skip: true }"), [6]],
   ['a guarded row by its place that never runs now', ROWS(PLACED_SKIP, "['pays', pays]", "['sells', sells, noTill]"), ROWS(PLACED_SKIP, "['pays', pays]", "['sells', sells, true]"), [3]],
   ['a table that gets a todo by its place', ["for (const [name, input] of [['pays', 1]]) test(name, () => pay(input));"], ["for (const [name, input, later] of [['pays', 1], ['sells', 2, true]]) test(name, { todo: later }, () => pay(input));"], [1]],
   ['a table for a new row on the line of a test of the base that gets a skip', ["test('ships', ships); for (const [name, input] of [['pays', 1]]) test(name, () => pay(input));"], ["test('ships', { skip: noTill }, sells); for (const [name, input, skip] of [['pays', 1], ['returns', 2, noTill]]) test(name, { skip }, () => pay(input));"], [1]],
@@ -252,11 +255,21 @@ test('a const or a row that a fold brought in is the base\'s, and so is one the
   const ranges = [{ held: from, tip: committed({ [JS]: lines(...brought) }) }];
   const skips = (skip, ...more) => DATA('{ name, input, skip }', "{ name: 'pays', input: 1 }", `{ name: 'ships', input: 2${skip} }`, ...more);
   assert.deepEqual(told(from, { [JS]: lines(...skips(', skip: noTill'), 'const tillTest = test;', ...LIVE('tillTest')) }, ranges).off, at(6));
-  assert.deepEqual(told(from, { [JS]: lines(...skips('', "{ name: 'sells', input: 3, skip: noTill }"), 'const tillTest = test.skipIf(noTill);', ...LIVE('tillTest', 2)) }, ranges), { off: at(11), reworded: [], guards: at(7) });
+  assert.deepEqual(told(from, { [JS]: lines(...skips('', "{ name: 'sells', input: 3, skip: noTill }"), 'const tillTest = test.skipIf(noTill);', ...LIVE('tillTest', 2)) }, ranges).off, at(7, 11));
+  // Nothing went but the loop's own lines, so the new row alone has the skip.
+  assert.deepEqual(told(from, { [JS]: lines(...skips('', "{ name: 'sells', input: 3, skip: noTill }"), 'const tillTest = test;', ...LIVE('tillTest')) }, ranges), { off: [], reworded: [], guards: at(7) });
   const [moved, far] = ['web/till/cart.test.js', Array.from({ length: 20 }, (_, n) => `const price${n} = ${n};`)];
   assert.deepEqual(told({ [JS]: lines('const tillTest = test;', ...LIVE('tillTest'), ...far) }, { [moved]: lines('const tillTest = test.skipIf(noTill);', ...LIVE('tillTest', 2), ...far) }).off, [`${moved}:1`]);
 });
 
+test('a row that goes from the table of one file to that of another, under a skip, is switched off', () => {
+  const [far, table] = ['web/till.test.js', (...rows) => lines(...DATA('{ name, input }', ...rows))];
+  const base = { [JS]: table("{ name: 'pays', input: 1 }"), [far]: table("{ name: 'ships', input: 2 }", "{ name: 'sells', input: 3 }") };
+  const now = lines(...DATA('{ name, input, skip }', "{ name: 'pays', input: 1 }", "{ name: 'sells', input: 3, skip: true }"));
+  assert.deepEqual(told(base, { [JS]: now, [far]: table("{ name: 'ships', input: 2 }") }).off, at(6));
+  assert.deepEqual(told(base, { [JS]: now }).off, at(6), 'its file is gone');
+  assert.deepEqual(told({ [JS]: base[JS] }, { [JS]: now, [far]: base[far] }), { off: [], reworded: [], guards: at(6) }, 'a file the item adds took nothing');
+});
 test('a table in a new file may skip a row, which is a guard', () => {
   assert.deepEqual(told({}, { [JS]: lines(...ROWS(KEYED_SKIP, "{ name: 'pays', run: pays }", "{ name: 'sells', run: sells, skip: noTill }")) }), { off: [], reworded: [], guards: at(5) });
 });
--- a/S/run-test-changes.cjs
+++ b/S/run-test-changes.cjs
@@ -42,7 +42,7 @@ const { OFF, bareAt, markedLines, readTests, view } = require('./run-test-calls.
 const { unquoted } = require('./run-test-code.cjs');
 const { bracket, guardsIn, isGuard, isScript, isSwitchOff, isTestFile, nextCall, parseAddedLines } = require('./run-test-files.cjs');
 const { blobAt, moveSources, movedSwitchOffs } = require('./run-test-moves.cjs');
-const { NAMED, WORDS, before, partsOf } = require('./run-test-rows.cjs');
+const { NAMED, WORDS, before, loopLines, partsOf } = require('./run-test-rows.cjs');
 
 /** What a file that is read by its lines alone holds as code, in the shape `textOf` gives (codeOver). */
 const NO_CODE = { marked: new Map(), read: { makers: new Map() } };
@@ -161,15 +161,23 @@ function sortGuards(file, now, off, base) {
 }
 
 /**
- * Whether each row that the files `reads` of the base hold of the table `rows` of `now` (tableRows) runs there as it did, and
- * no row of another list came in with a skip.
+ * Whether the table `rows` of `now` (tableRows) got its skip for new rows alone. `states` holds what the base has of that file
+ * and of each other test file the item changed, in each state, as { read, gone }, `gone` the lines the item took out of it.
+ *
+ * Each row the base holds of the table runs as it did, no row of another list came in with a skip, and nothing else of any
+ * test file went: a test or a row that is gone may be the one that stands under the skip now, in other words.
  */
-function rowsKept(now, rows, reads) {
+function rowsKept(now, rows, states) {
   const codeOf = ({ at: [from, to], parts }) => now.text[from] + parts.map((part) => bareAt(now, part)).join(',') + now.text[to - 1];
   const [ran, muted] = [true, false].map((runs) => new Set(rows.filter(({ skip }) => (skip === null) === runs).map(codeOf)));
-  const lists = reads.flatMap((read) => [...read.close.keys()].filter((open) => read.text[open] === '[').map((open) => partsOf(read, open).map((part) => bareAt(read, part))));
-  const held = lists.filter((codes) => codes.some((code) => ran.has(code)));
-  return held.length > 0 && held.flat().every((code) => ran.has(code)) && !lists.flat().some((code) => muted.has(code));
+  return states.length > 0 && states.every(({ read, own, gone }) => {
+    if (!own) return gone.length === 0;
+    const lists = [...read.close.keys()].filter((open) => read.text[open] === '[').map((open) => ({ open, codes: partsOf(read, open).map((part) => bareAt(read, part)) }));
+    const held = lists.filter(({ codes }) => codes.some((code) => ran.has(code)));
+    const spared = new Set(held.flatMap(({ open }) => [...loopLines(read, open)]));
+    return held.length > 0 && held.every(({ codes }) => codes.every((code) => ran.has(code))) && !lists.some(({ codes }) => codes.some((code) => muted.has(code)))
+      && gone.every((line) => spared.has(line));
+  });
 }
 
 const sum = (counts) => counts.reduce((all, one) => all + one, 0);
@@ -379,6 +387,12 @@ function testsChanged(git, diff, from, files, ranges) {
   const scripts = [...new Set([...status.keys(), ...sources.values()])].filter(isScript);
   const { at, blob, textOf, tally, strange } = codeOver(git, from, ranges, scripts, status);
   const held = [];
+  /** What the item took out of each test file the base held, in each state of it, as rowsKept asks it for a table of `file`. */
+  const taken = (file) => [from, ...ranges.map(({ tip }) => tip)].flatMap((state) => scripts.filter((path) => blob(state, path) !== '').map((path) => ({
+    read: at(state, path),
+    own: path === file,
+    gone: [...git([...diff, '-U0', state, '--', literal(path)]).matchAll(/^@@ -(\d+)(?:,(\d+))? /gm)].flatMap(([, first, many = 1]) => Array.from({ length: Number(many) }, (_, index) => Number(first) + index)),
+  })));
   for (const file of read) {
     const letter = status.get(file);
     if (isTestFile(file) && (letter === 'M' || letter === 'T')) changed.modified.push(file);
@@ -404,7 +418,7 @@ function testsChanged(git, diff, from, files, ranges) {
     });
     const words = off.length > 0 ? reworded(git, diff, from, file, at('', file), ranges, [...new Set([...scripts, file])], at) : new Map();
     /** Whether the skips on `line` are told by the rows of a table, and only new ones have one. */
-    const kept = (line) => (marked.get(line)?.tables ?? [null]).every((rows) => rows && rowsKept(at('', file), rows, bases()));
+    const kept = (line) => (marked.get(line)?.tables ?? [null]).every((rows) => rows && rowsKept(at('', file), rows, taken(file)));
     const red = new Set(off.filter((entry) => !same.includes(entry) && !guarded.includes(entry) && !words.has(entry.line) && !kept(entry.line)).map(({ line }) => line));
     held.push({ file, now: at('', file), off: off.filter((entry) => !same.includes(entry)), words, added: new Set(off.map(({ line }) => line)), red });
   }
--- a/S/run-test-rows.cjs
+++ b/S/run-test-rows.cjs
@@ -10,6 +10,8 @@
 /** A name a test or a group is called by. */
 const NAMED = /^[xf]?(?:it|test|describe|context|suite|specify)$/;
 const WORDS = /^\s*(['"`])\s*\1\s*$/;
+/** The const a list is given to, up to that list. */
+const CONST_LIST = /\b(?:const|let|var)\s+([\w$]+)\s*(?::[^=;\n]*)?=\s*$/;
 const PLAIN = /^\s*(?:(['"`])\s*\1|-?\d[\w.]*|true|false|null|undefined)?\s*$/;
 const FUNCTION = /=>|\bfunction\b/;
 /** A test by its own name, as against a group of them. */
@@ -154,16 +156,46 @@ function rowParts(read, open) {
   });
 }
 
+/** Where the head of the loop opens in which the call of a test at `start` stands itself, behind the head or in its block, or undefined. */
+function loopOver({ text, open: opens, inside }, start) {
+  const last = (at) => lastSaid(text, at);
+  return opens.get(last(start)) ?? opens.get(last(inside[start]));
+}
+
+/** The last character of `text` before `at` that says something. */
+const lastSaid = (text, at) => at - /\s*(?:\bawait\s*)?$/.exec(text.slice(Math.max(0, at - 80), Math.max(0, at)))[0].length - 1;
+
+/**
+ * The lines of a file on which the loops stand that read the list at `open`, up to what their tests run, and the rows of
+ * that list: what an item that gives its rows a skip for a new one writes again.
+ */
+function loopLines(read, open) {
+  const { text, close, calls, tests, lineOf } = read;
+  const found = new Set();
+  const add = (from, to) => { for (let line = lineOf(from); line <= lineOf(to); line += 1) found.add(line); };
+  const given = CONST_LIST.exec(text.slice(Math.max(0, open - 200), open));
+  for (const at of tests.keys()) {
+    const { start, end, parts } = calls.get(at);
+    const head = loopOver(read, start);
+    if (head === undefined) continue;
+    const lead = text.slice(head, close.get(head));
+    if (!(given ? new RegExp(`\\bof\\s+${given[1].replaceAll('$', '\\$')}\\s*$`).test(lead) : head < open && open < close.get(head))) continue;
+    const run = parts.find((part) => FUNCTION.test(text.slice(...part)));
+    add(head, run ? run[0] : end);
+    add(open, close.get(open));
+  }
+  return found;
+}
+
 /**
  * The rows of the table a loop reads, where the call of a test at `start` stands in that loop itself and `value`, its skip, is
  * what the loop reads of a row, by its place or by the name `skip`: each with `at`, `skip`, where the row says so, or null for
  * nothing, undefined or false, and `parts`, all else it holds. Null where the file does not show all of that, or where no row runs.
  */
 function tableRows(read, start, value) {
-  const { text, open: opens, close, inside } = read;
-  /** The last character before `at` that says something. */
-  const last = (at) => at - /\s*(?:\bawait\s*)?$/.exec(text.slice(Math.max(0, at - 80), Math.max(0, at)))[0].length - 1;
-  const head = opens.get(last(start)) ?? opens.get(last(inside[start]));
+  const { text, close } = read;
+  const last = (at) => lastSaid(text, at);
+  const head = loopOver(read, start);
   if (head === undefined) return null;
   const end = close.get(head);
   const [lead, said = '', name] = /^\s*(?:const|let|var)\s+(\{[^{}]*\}|\[[^[\]]*\]|[\w$]+)\s+of\b\s*(?:([\w$]+)\s*$)?/.exec(text.slice(head + 1, end)) || [];
@@ -193,4 +225,4 @@ function tableRows(read, start, value) {
   return rows.some(({ skip }) => skip === null) ? rows : null;
 }
 
-module.exports = { FUNCTION, NAMED, PLAIN, WORDS, before, partsOf, rowParts, rowsRun, tableRows, testsIn };
+module.exports = { FUNCTION, NAMED, PLAIN, WORDS, before, loopLines, partsOf, rowParts, rowsRun, tableRows, testsIn };
```
