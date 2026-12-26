# Handoff: a const by `skipIf` that the file hands on mutes a running test, and nothing stops it

Row 0fd, at the tip `fc6d91b7`. It came with `50058000`. Found by a cold review of `12ef5060..fc6d91b7` on 2026-12-26, before any host took it. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

It stays at `12ef5060`, which stops every case below, and that is its way round. No host installs a version with the commit before this stands.

## What is wrong

`const tillTest = test.skipIf(noTill);` is left out of the switched-off lines as soon as the file calls `tillTest` once, since each test by it then stands on a line that is told (`own` and `alone`, `S/run-test-calls.cjs:138` and `:144`, read at `S/run-test-changes.cjs:393` to `396`). That is right only when calling it is all the file does with it. Given a second time in another group, or handed on under another name, in a list, as an argument or out of the file, the const mutes a test on whose line it does not stand. The names are kept per file, without the group they stand in.

## Evidence

Read by both versions over a repository of its own, by the reviewer and again by the author of this file. Linux desktop, node 24.14.1, git 2.43.0, 2026-12-26 between 10:17Z and 10:43Z.

| What the item writes | `12ef5060` | `fc6d91b7` |
| --- | --- | --- |
| two groups hold a const `live` each, and the second goes from `test` to `test.skipIf(noTill)`, its test unchanged | switched off | nothing said, no guard either |
| `bunTest`, made by `skipIf`, takes the place of `test` in a list of runners | switched off | a guard on the line of another test |
| the const is the argument of a function that calls it | switched off | a guard on the line of another test |
| the const gets a second name, `full ? liveTest : test` | switched off | a guard on the line of another test |
| a helper file hands the const out by `export { }`, `module.exports` or `export default` | switched off | a guard on the line of another test |

None of it stands in a host yet: no const by `skipIf` in the first host's tests at `14caf5ecd`, and no such change in 2,154 of its commits, 113 merges, 226 windows with a fold, or 570 commits of the flow's own history.

## How to fix

Such a const is told by its tests alone only where the file gives it once, does nothing but call it, and gives it a line of its own. Everywhere else its line is the switch-off, as in `12ef5060`.

Tried with the diff below, and laid beside the diffs of rows 0ev and 0fe. `run-test-changes-sound.test.cjs`: 136 tests, the 6 new ones red at `fc6d91b7`, all green with it. Green too: `run-test-changes` 47, `-reworded` 206, `run-test-moves` 19, `-keys` 15, `run-test-files` 13. On the 180 commits of the first host in which either version sees a skip, the diffs of rows 0ev, 0fd and 0fe together stop what `fc6d91b7` stops and no more, and on the 195 commits of its running branches they answer as `12ef5060` does. The rest of the suite did not run with it.

```diff
--- a/S/run-test-calls.cjs
+++ b/S/run-test-calls.cjs
@@ -110,11 +110,31 @@ function givenIn(read) {
   return given;
 }
 
+/**
+ * Whether the statement at `from`, whose call at `start` ends at `end`, shares the line of that call with nothing: what
+ * stands before it may hand it out, and what stands behind it may skip.
+ */
+function ownLine(text, from, start, end) {
+  const next = text.indexOf('\n', start);
+  const last = next < 0 ? text.length : next;
+  return text.slice(text.lastIndexOf('\n', from - 1) + 1, from).trim() === '' && /^\s*;?\s*$/.test(text.slice(end + 1, last));
+}
+
+/**
+ * Whether the file does nothing with the const `name` but give it once and call it. Handed on by another name, in a list,
+ * as an argument or out of the file, or given in two places, it may mute a test on whose line it does not stand.
+ */
+function onlyCalled(text, name) {
+  const word = `(?<![\\w$.])${name.replaceAll('$', '\\$')}(?![\\w$])`;
+  const many = (pattern) => (text.match(new RegExp(pattern, 'g')) || []).length;
+  return many(word) - many(`${word}(?:\\s*\\??\\.\\s*[\\w$]+)*(?:<[^()]*>)?\\s*(?:\\?\\.\\s*)?\\(`) === 1;
+}
+
 /**
  * The calls of a file, by where their bracket opens: `start` and `end`, `names`, the callee's, none for a call on what stood
  * before it, `skip`, how the const that holds its callee skips it, or null, and `parts`. With them `makers`, the lines
  * that make such a const, each with its `name`, `on`, when it skips, and `alone`, whether the skipIf or runIf there is for the
- * tests of this file alone, and `known`, each name a test may be called by here, with when that skips it.
+ * tests of this file that are called by its name alone (`onlyCalled`), and `known`, each name a test may be called by here, with when that skips it.
  */
 function callsIn(read) {
   const { text, close } = read;
@@ -141,7 +161,7 @@ function callsIn(read) {
     const name = /^(?:skipIf|runIf)$/.test(last) && CONST.exec(text.slice(Math.max(0, index - 200), index));
     if (!name) continue;
     const skip = onlyIf(read, last, call.parts[0]);
-    given.set(name[1], { names: call.names.slice(0, -1), skip, on: whenOf(read, skip), lines: [index, call.end].map(read.lineOf), own: !/\bexport\s+$/.test(text.slice(0, index - name[0].length)) });
+    given.set(name[1], { names: call.names.slice(0, -1), skip, on: whenOf(read, skip), lines: [index, call.end].map(read.lineOf), own: ownLine(text, index - name[0].length, index, call.end) && onlyCalled(text, name[1]) });
     known.set(name[1], whenOf(read, skip));
   }
   return { calls, makers, known };
--- a/S/run-test-changes-sound.test.cjs
+++ b/S/run-test-changes-sound.test.cjs
@@ -149,6 +149,15 @@ const MUTED = [
   ['a skip behind such a const', ['const cardTest = test.concurrent;', "cardTest('pays', pays);"], ['const cardTest = test.concurrent;', "cardTest.skipIf(noTill)('pays by card', pays);"], [2]],
   ['a const made by skipIf', LIVE(), ['const tillTest = test.skipIf(noTill);', ...LIVE('tillTest')], [2]],
   ['a const made by runIf', LIVE(), ['const tillTest = test.runIf(till);', ...LIVE('tillTest')], [2]],
+  ['a const by skipIf in each of two groups, one new', ["describe('desk', () => {", '  const live = test.skipIf(noTill);', "  live('sells', () => { sell(1); });", '});', "describe('phone', () => {", '  const live = test;', "  live('pays', () => { pay(1); });", '});'],
+    ["describe('desk', () => {", '  const live = test.skipIf(noTill);', "  live('sells', () => { sell(1); });", '});', "describe('phone', () => {", '  const live = test.skipIf(noTill);', "  live('pays', () => { pay(1); });", '});'], [6]],
+  ['a const by skipIf that goes into a list of runners', ["for (const [on, name] of [[test, 'node'], [test, 'bun']]) on(`pays on ${name}`, () => { pay(name); });"],
+    ['const bunTest = test.skipIf(noBun);', "for (const [on, name] of [[test, 'node'], [bunTest, 'bun']]) on(`pays on ${name}`, () => { pay(name); });", "bunTest('sells', sells);"], [1]],
+  ['a const by skipIf that is an argument', ['shared(test);', ...body('function shared(on) { on(\'pays\', ()', 'pay(1);').map((row) => row.replace('});', '}); }'))],
+    ['const tillTest = test.skipIf(noTill);', 'shared(tillTest);', ...body('function shared(on) { on(\'pays\', ()', 'pay(1);').map((row) => row.replace('});', '}); }')), "tillTest('sells', sells);"], [1]],
+  ['a const by skipIf beside one that the file hands out', LIVE(), ['const tillTest = test.skipIf(noTill); const deskTest = test.skipIf(noDesk);', ...LIVE(), "tillTest('sells', sells);", 'module.exports = { deskTest };'], [1]],
+  ['a const by skipIf that gets a second name', LIVE(), ['const tillTest = test.skipIf(noTill);', 'const paid = full ? tillTest : test;', ...LIVE('paid'), "tillTest('sells', sells);"], [1]],
+  ['a const by skipIf that the file hands out behind its last line', LIVE(), ['const tillTest = test.skipIf(noTill);', ...LIVE(), "tillTest('sells', sells);", 'export { tillTest };'], [1]],
   ['a const the base had that gets a skip by skipIf, its test another body', ['const tillTest = test;', ...LIVE('tillTest')], ['const tillTest = test.skipIf(noTill);', ...LIVE('tillTest', 2)], [1]],
   ['a const the base had that holds a skip now, its test another body', ['const tillTest = test;', ...LIVE('tillTest')], ['const tillTest = test.skip;', ...LIVE('tillTest', 2)], [1]],
   ['a const the base had that may hold one now, its test another body', ['const tillTest = test;', ...LIVE('tillTest')], ['const tillTest = till ? test : test.skip;', ...LIVE('tillTest', 2)], [1]],
```
