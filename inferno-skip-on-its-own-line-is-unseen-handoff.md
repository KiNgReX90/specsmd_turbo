# Handoff: a test muted by an option on a line below its call is switched off unseen

Row 0et. Older than 0ek: every version up to the tip has it, the installed ones too. Found on 2026-12-26 while the fix of 0er was tried. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

`testsChanged` asks `isSwitchOff` of each added line by itself (`S/run-test-changes.cjs`, the line with `parseAddedLines`). The rule for `node --test` and vitest options wants the call and its option on one line (`S/run-test-files.cjs:51`). A formatter breaks a long call over several lines, and then `{ skip: 'later' },` stands alone. It matches nothing, so `verify-item` lists no test as switched off, and the item passes.

## Evidence

A running test muted in two spellings, the diff read by `testsChanged`. Alpha, node 24.14.1, git 2.43.0, 2026-12-26T00:14Z.

| Spelling | `node --test` before and after | `12ef5060` and `c5b8a649` |
| --- | --- | --- |
| `test('pays by card', { skip: 'later' }, () => {` | 1, then 0 | `switched_off` names the line |
| the same call over seven lines, `{ skip: 'later' },` on its own | 1, then 0 | `switched_off` is empty |

On the first host no test was muted this way: at `0729224c9` one option stands on a line of its own, and it is a condition (`feedback-endpoint/test/invariants.test.mjs:202`).

## How to fix

Ask the question of the head of the whole call, its name, title and options, wherever its lines break. Report the line the option stands on.

The diff below does that for an option with a literal reason and stands on the diff of 0er, whose `callsOf` it uses. Tried on the same scratch copy: the case above is named, and the two test files of 0er answer as they did without it. Two forms are left for the build: `{ skip: true }` and `{ only: true }` on their own line, and a condition there (`{ skip: !till },`), where `guardsAt` has to read from the first line of the call, or a sound guard on a new test turns red.

The rows that pin it, in the same table:

```js
  ['a live test muted by an option below its call', ["test('pays', pay);"], ['test(', "  'pays',", "  { skip: 'later' },", '  pay,', ');'], [3], []],
  ['a skipped test renamed and its options put below its call', [HAND('sells a card')], ['test(', "  'sells a gift card',", "  { skip: 'run by hand' },", '  () => {},', ');'], [], [3]],
```

```diff
--- a/S/run-test-changes.cjs
+++ b/S/run-test-changes.cjs
@@ -52,6 +52,7 @@
 const REASON = /^(\s*\{[^{}]*?\b(?:skip|todo)\s*:)\s*(['"`])\s*\2/;
 /** A call that mutes every other test, by its name or by its options. */
 const ONLY = /^\w+(?:\.\w+)*\.only\b|^f(?:it|describe)\b|\bonly:/;
+const OPTIONED = /\.[cm]?[jt]sx?$/i;
 const WORDS = /^\s*(['"`])\s*\1\s*$/;
 /** A function with an empty body, squeezed. */
 const NOTHING = /^(?:async)?(?:function\w*)?(?:\([\w,]*\)|\w+)(?:=>)?\{\}$/;
@@ -188,6 +189,11 @@
   });
 }
 
+/** The lines of a JS or TS test file's text on which a test's options switch it off below the line its call begins on, as a formatter writes a long call. */
+function optionLines(content) {
+  return new Set((callsOf(content) || []).filter((call) => call.off).flatMap(({ marks }) => marks.slice(1)));
+}
+
 /** Whether one of `texts`, bare of the escapes of their quotes, holds the literal `title`. */
 const stands = (texts, title) => texts.some((text) => ['\'', '"', '`'].some((quote) => text.includes(`${quote}${title}${quote}`)));
 
@@ -272,7 +278,8 @@
     if (isTestFile(file) && (letter === 'M' || letter === 'T')) changed.modified.push(file);
     if (isTestFile(file) && letter === 'D') changed.deleted.push(file);
     if (!letter || letter === 'D') continue;
-    const added = parseAddedLines(git([...diff, '-U0', from, '--', literal(file)])).filter((entry) => isSwitchOff(entry.text, file));
+    const optioned = OPTIONED.test(file) ? optionLines(git(['cat-file', 'blob', `:0:${file}`])) : new Set();
+    const added = parseAddedLines(git([...diff, '-U0', from, '--', literal(file)])).filter((entry) => isSwitchOff(entry.text, file) || optioned.has(entry.line));
     const base = added.length > 0 && ranges.length > 0 ? baseLines(git, ranges, file) : new Set();
     const off = moved(file, added.filter((entry) => !base.has(entry.line)));
     if (off.length === 0) continue;
```
