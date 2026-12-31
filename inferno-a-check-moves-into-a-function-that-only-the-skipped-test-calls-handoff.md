# Handoff: an answer for a test put back lets a check by that moved into a function which only that test calls

Row 0gq, read at this branch's `6b687e91`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Written on 2026-12-31, with a diff that is tried.

**What this row asks: the diff at the end, on `6b687e91`, with the repair of its refusals that the builder found and writes (points A, B and C of the pull request at 13:10Z).** Widened at 13:35Z on 2026-12-31 by the telling, see "What was open on the other side". The whole of it is the builder's text, and no longer the printed diff to the byte.

## What is wrong

A running test loses a check. The test that is put back under the base's skip says that check by a function which nobody else calls, and which is handed another value:

```js
test('the list in German', async (t) => {
  const said = await t.text();
  // gone: assert.ok(said.includes('has to be in Dutch'), said);
});
test.skip('the Dutch list', async (t) => { saysDutch(await t.text()); });
function saysDutch(said) { assert.ok(said.includes('has to be in Dutch'), said); }
```

The check now stands under the skip in its very words, and no running test does it. `9a4f7c39` holds that. With an answer `6b687e91` lets it by, and tells the place among all others that only may hold a lost step.

**The cause:** `saysIt` (`S/run-test-under.cjs`) compares `full` and `words`. Both hold what a function is handed in the place of its names (`putIn(tokens, own)` in `S/run-test-done.cjs`), so the line reads `assert.ok('Dutch it is'.includes(...))` there. The line as it stands in the file, `step.said`, is asked nowhere, though the head of that file promises "in its very words".

## Evidence

- **Red 2 of the seven mutes of row 0gi, on the first host's item:** the check of TC-391 moved into `saysGerman(said)`, which only the skipped TC-264 calls. On `6b687e91` it passes, and stands as one of some 760 places in the answer. The other six are held.
- **With the first diff red 2 is held** on the item's real commits, by its own line, after 1,542 seconds. And it refuses no honest line there: asked over all 937 tests of its last loop, 228 lost own steps stand under the skip in the same words but for names, and none is refused or told first by it.
- The batteries of row 0gp answer line for line as `6b687e91`, and on node 24 the 39 test files that reach an answer and the five of size are green.
- It is older than `6b687e91`: `28fc8e01` and `650543ec` do the same.
- **56 small shapes,** the check in a function, an arrow with and without a block, an async one, a method of an object and of a class, a field that is taken apart, a value where nothing is handed, and a function that another one calls, each in the test file and in one of its own, with a name of its own, with the words handed as well, and said by the skipped test itself under another name. Each with and without two other tests that do the check still. `6b687e91` only tells 50 of them among the rest. With the diff none: 21 are refused, and 35 are told first as surely lost.

## What was open on the other side

The 56 shapes cross how the skipped test says the check. `handoff-0gq/how-lost.cjs` crosses how the running test loses it: 312 shapes, 13 ways, with its title kept or not, with others that do the check still or none, by the skipped test itself or by a function. `9a4f7c39` refuses 264 of them. With an answer the first diff of this row

- passed 156 of the 624 answers (each shape asked twice, the second time where the base's own skipped test says the check already) without telling any place, 132 of them shapes that `9a4f7c39` refuses, and more by a place among the rest: `said.includes(x)` became `title.includes(x)` or `x.includes(x)` in the running test, and the real check stands under the skip.
- All of those are told now, before the rest. No shape is refused for it.

## How to fix

**1. The telling, in the diff below.** It stands as it is, unless you find a fault in it.

- `may` has three kinds, in this order: `lost`, a step that a test surely lost, `very`, one that stands there in the words of a step that a test may have lost, and the rest. Both prints and the answer-file give `very` words of its own.
- `movedOf` finds the line in a function that is handed something else, and a line with other names in which a value shows. `movedIn` finds the same where the base's own test says it. `isAsSaid` and `isVeryLine` are in the new `S/run-test-moved.cjs`, with `callOf`, `headOf` and `isOpen`, which moved there without a change.

**2. The refusal, by the builder.** The printed line refuses too much: it reads "not in `surelyRun()`" as "no running test runs it" (A), it refuses where the same test says the check in other words (B), and it takes a line without a value (C). All three are right, and the repair is the builder's. One rule decides every doubt in it: **where it is not sure that nobody does the check any more, it is told first and not refused.**

**What has to be so in the end,** and nothing beyond it. A shape that is found later is a new row, 0gr.

| What | How it is asked | What it has to say |
| --- | --- | --- |
| Red 2 in small | `node answered.cjs <tree> by-function.cjs` | "nobody else does it", "taken as said", with another call, the same call and a plain value: HELD |
| 56 ways to say it | `node answered.cjs <tree> by-forms.cjs` | none TOLD, none QUIET |
| 312 ways to lose it | `node answered.cjs <tree> how-lost.cjs`, and once more with `MAIN=held` before it | none TOLD, none QUIET |
| A, B and C | the builder's own tests | none refused |
| 408 honest shapes of A, B and C | `KIND=gone node answered.cjs <tree> honest.cjs`, and `node honest-table.cjs <output>` for a table of it | none HELD. The printed diff says so to 58: 30 in other words, 16 behind a condition, 12 of a line without a value |
| All else | the suites it reaches | green, and what `6b687e91` refuses without a function stays refused |

The scripts are in `handoff-0gq/`. Run them from there, with `GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1`. The two of 312 take a minute or two each. LOST and VERY are the two kinds that are told before the rest. The folder goes out of the tree with this file.

**What must not change:** the answers of `S/run-test-mutes-shared.test.cjs`, `S/run-test-size-mutes.test.cjs` and all other tests of an answer. Without an answer nothing is read otherwise.

## The diff

`git apply` takes it on `6b687e91`. It holds the first diff of this row as well. Its sha256 is `ffe83f1523ffc69fbd441d6bee2e48ba1e2c4d1c250325b2b46455147879d4cc`.

````diff
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-answer-list.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-answer-list.cjs
@@ -5,7 +5,7 @@
  *
  * A short one stands in the dispatch whole. A long one would make that more than the session that hands it on can print, and then nobody reads it: on
  * the first real item the places alone were 734,000 signs. So it goes whole into a file in the run's cache, outside the tree, as a long list of paths
- * does (run-review-span.cjs). The dispatch says how much that holds and names first what is surely lost, and then the tests that are told as gone, as far
+ * does (run-review-span.cjs). The dispatch says how much that holds and names first what is surely lost, then what stands there in the words of a step that may be, and then the tests that are told as gone, as far
  * as there is room. In the file each test is named once, by a number, and a place carries the numbers of all that may have lost its step.
  *
  * Where it cannot be written the dispatch holds all of it.
@@ -24,6 +24,7 @@
 const ROOM = 5000;
 const GONE = 'Tests told as gone. Compare each with what stands now: what it did and nothing does any more is a finding';
 const LOST = 'Steps that a test named with them does no more, though another test does them still or the base\'s own skipped test says them there too. One that no running test does any more is a finding';
+const VERY = 'Steps in the words of one that a test named with them may have lost. One that no running test does any more is a finding';
 const MAY = 'Steps that only may be one that the tests named with them lost. Where one is, and nothing does it any more, that is a finding';
 const many = (count, what) => `${count} ${what}${count === 1 ? '' : 's'}`;
 
@@ -50,7 +51,8 @@
     ...(gone.length === 0 ? [] : ['', `${GONE}:`, ...gone.map((one) => goneLine(one, Infinity))]),
     ...(names.length === 0 ? [] : ['', 'The tests that a step below is told for, each by its number:', ...names.map((name, at) => `  T${at + 1} ${name}`)]),
     ...placed(`${LOST}. Each by the file and the line where it stands under the skip now`, may.filter(({ lost }) => lost)),
-    ...placed(`${MAY}. Each by the file and the line where it stands under the skip now`, may.filter(({ lost }) => !lost))].join('\n')}\n`;
+    ...placed(`${VERY}. Each by the file and the line where it stands under the skip now`, may.filter(({ very }) => very)),
+    ...placed(`${MAY}. Each by the file and the line where it stands under the skip now`, may.filter(({ lost, very }) => !lost && !very))].join('\n')}\n`;
 }
 
 /** The lines that give a reader the answer of `entry`, of the `proof` in that file: all of it, or as much as there is room for and the file with the whole. */
@@ -67,18 +69,18 @@
     // Too much for one session is better than nothing at all.
     return lines;
   }
-  const lost = may.filter((one) => one.lost);
+  const [lost, very] = [may.filter((one) => one.lost), may.filter((one) => one.very)];
   let room = ROOM;
   const fitting = (some) => {
     const at = some.findIndex((line) => (room -= line.length + 1) < 0);
     if (at >= 0) room = 0;
     return at < 0 ? some : some.slice(0, at);
   };
-  const [first, then] = [fitting(lost.map((one) => `  ${mayLine(one, TOLD, 'each in the answer-file')}`)), fitting(gone.map((one) => `  ${goneLine(one)}`))];
+  const [first, next, then] = [...[lost, very].map((some) => fitting(some.map((one) => `  ${mayLine(one, TOLD, 'each in the answer-file')}`))), fitting(gone.map((one) => `  ${goneLine(one)}`))];
   const part = (head, some, all) => (some.length === 0 ? [] : [`    ${head}${some.length < all.length ? `. The first ${some.length} of ${all.length}` : ''}:`, ...some]);
   return [`    not proven but answered: ${shown(because, ROOM / 5)}. Read the whole answer-file below before the verdict: ${many(gone.length, 'test')} told as gone, ${many(lost.length, 'step')} surely lost by a test, ` +
-    `and ${many(may.length - lost.length, 'place')} where a step only may be a lost one, each with what makes it a finding`,
-  `    answer-file ${file}`, ...part(LOST, first, lost), ...part(GONE, then, gone)];
+    `${very.length > 0 ? `${many(very.length, 'step')} in the words of one that a test may have lost, ` : ''}and ${many(may.length - lost.length - very.length, 'place')} where a step only may be a lost one, each with what makes it a finding`,
+  `    answer-file ${file}`, ...part(LOST, first, lost), ...part(VERY, next, very), ...part(GONE, then, gone)];
 }
 
 module.exports = { ROOM, handedLines };
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-answer-list.test.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-answer-list.test.cjs
@@ -59,6 +59,17 @@
   assert.ok(text.indexOf('  5: "waits ( 5 )"') < text.indexOf('  10: "waits ( 10 )"'));
 });
 
+test('what stands there in the words of a step that a test may have lost comes behind what is surely lost, in the dispatch, in the file and in a short answer', () => {
+  const [first, next, then] = [placed(50, [named(1)], { lost: true }), placed(40, [named(1), named(2)], { very: true }), placed(30, [named(3)])];
+  const rows = [`stands under that skip at ${HELP}:50: "waits ( 50 )", for 1 test that does it no more`, `stands under that skip at ${HELP}:40: "waits ( 40 )", for 2 tests that may have lost it`];
+  const inOrder = (text, ...parts) => assert.deepEqual(parts.map((part) => text.indexOf(part)), parts.map((part) => text.indexOf(part)).filter((at) => at >= 0).sort((one, two) => one - two), text);
+  inOrder(readerLines(entry([], [first, next, then]), 'a.json').join('\n'), 'read these first', rows[0], 'read these next', rows[1], 'only may be one', `may stand under that skip at ${HELP}:30: `);
+  const lines = handedLines(entry(goneOf(80), [first, next, then]), cache());
+  assert.match(lines[0], /1 step surely lost by a test, 1 step in the words of one that a test may have lost, and 1 place where a step only may be a lost one/);
+  inOrder(lines.join('\n'), rows[0], rows[1], 'gone: ');
+  inOrder(fs.readFileSync(fileOf(lines), 'utf8'), '  50: ', 'Steps in the words of one', '  40: ', 'Steps that only may be', '  30: ');
+});
+
 test('the file is named by what it holds: the same answer has one, and another leaves it as it was', () => {
   const [proof, may] = [cache(), Array.from({ length: 90 }, (_, at) => placed(at, [named(1), named(2)]))];
   const [one, again, other] = [entry([], may), entry([], may), entry([], may.slice(1))].map((each) => fileOf(handedLines(each, proof)));
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-answer.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-answer.cjs
@@ -231,8 +231,8 @@
 
 /** As many of the tests that may have lost one step as a reader of the review is told with: more are read no more. */
 const READ = 10;
-/** The line of a step that only may be a lost one, or that is surely `lost`, by its place, with `most` of the tests that may have lost it, by their files, and `where` the others are told. */
-function mayLine({ at, step, tests, lost = false }, most, where = 'told under may in the proof') {
+/** The line of a step that only may be a lost one, that stands there in the `very` words of one, or that is surely `lost`, by its place, with `most` of the tests that may have lost it, by their files, and `where` the others are told. */
+function mayLine({ at, step, tests, lost = false, very = false }, most, where = 'told under may in the proof') {
   const names = new Map();
   for (const one of tests) {
     const key = JSON.stringify([one.file, titled(one)]);
@@ -244,7 +244,7 @@
     by.set(file, [...(by.get(file) ?? []), `${name}${times > 1 ? ` (${times} of them)` : ''}`]);
   }
   const left = tests.length - told.reduce((sum, [, times]) => sum + times, 0);
-  return `  ${lost ? 'stands' : 'may stand'} under that skip at ${at.file}:${at.line}: ${shown(step)}, for ${tests.length} ${tests.length === 1 ? 'test' : 'tests'} that ${lost ? `${tests.length === 1 ? 'does' : 'do'} it no more` : 'may have lost it'}: ` +
+  return `  ${lost || very ? 'stands' : 'may stand'} under that skip at ${at.file}:${at.line}: ${shown(step)}, for ${tests.length} ${tests.length === 1 ? 'test' : 'tests'} that ${lost ? `${tests.length === 1 ? 'does' : 'do'} it no more` : 'may have lost it'}: ` +
     `${[...by].map(([file, some]) => `${file}: ${some.join(', ')}`).join('; ')}${left > 0 ? `, and ${left} more, ${where}` : ''}`;
 }
 
@@ -266,7 +266,8 @@
   return [`    not proven but answered: ${shown(because, Infinity)}${gone.length === 0 ? none : compare}`,
     ...gone.map((one) => `  ${goneLine(one, Infinity)}`),
     ...listed("    Each step below is lost by a test that is named with it, though another test does it still or the base's own skipped test says it there too: read these first, and one that no running test does any more is a finding", may.filter(({ lost }) => lost)),
-    ...listed('    Each step below only may be one that the tests named with it lost: where it is, and nothing does it any more, that is a finding', may.filter(({ lost }) => !lost))];
+    ...listed('    Each step below stands there in the words of one that a test named with it may have lost: read these next, and one that no running test does any more is a finding', may.filter(({ very }) => very)),
+    ...listed('    Each step below only may be one that the tests named with it lost: where it is, and nothing does it any more, that is a finding', may.filter(({ lost, very }) => !lost && !very))];
 }
 
 module.exports = { answerFlags, answerUsage, answeredLines, answersOver, mayLine, ownFlags, readerLines, refuseAlone, refuseUnknown, unansweredLines };
--- /dev/null
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-moved.cjs
@@ -0,0 +1,52 @@
+'use strict';
+
+/**
+ * Whether what stands under a skip may be a step that a test lost where a name in it has another value there (run-test-under.cjs): a line that went into a
+ * function which is handed something else, one with other names, and a call by a name of which no value shows.
+ *
+ * Node builtins only: the scripts run inside projects with no node_modules.
+ */
+
+const { LITERAL, tokensOf } = require('./run-test-followed.cjs');
+const { mayMean } = require('./run-test-lost.cjs');
+const { held } = require('./run-test-states.cjs');
+const { NAME, WORD } = require('./run-test-tokens.cjs');
+
+/** What a text says before what it gives a call. */
+const callOf = (text) => text.split(' ( ', 1)[0];
+/** The tokens of a text, each with a hole in it as `text`: what that says does not show. */
+const holedIn = (text) => tokensOf(text).map((token) => (/^`.*\$\{/.test(token) ? 'text' : token));
+/** What it says before that as `isOpen` reads it, to which two texts that differ there are never of one step. */
+const headOf = (text) => callOf(text.includes('${') ? holedIn(text).join(' ') : text);
+/**
+ * Whether the text `open` may be that of a step that says `form`, by a name of which no value shows: `click(page, what)` of `click(page, 'Lines')`, where it
+ * `isGiven` each value that `open` does not say.
+ */
+const isOpen = (open, form, isGiven = () => true) => {
+  const [some, all] = [open, form].map(holedIn);
+  const [few, more] = [some, all].map((tokens) => tokens.filter((token) => LITERAL.test(token)));
+  return few.length < more.length && few.every((token) => more.includes(token)) && more.every((token) => few.includes(token) || isGiven(token)) && mayMean(some, all);
+};
+
+/** What a function without a block does, `(said) => shows(said)`, and any other step as it is. */
+const bodyOf = (said) => {
+  const at = said.lastIndexOf('=>');
+  return at < 0 || said[at + 1] === '{' ? said : said.slice(at + 1);
+};
+/** Whether an entry there is the very line of the step `was`. */
+const isVeryLine = ({ step }, was) => [step.said, bodyOf(step.said)].some((said) => said.join(' ') === was.said.join(' '));
+/**
+ * Whether it is that line but for its names, each in the place of the same one, or for a name that is handed what stands there: `text.includes(what)` of
+ * `said.includes('Till')`. A line in which no value shows is said by many.
+ */
+const isAsSaid = (each, was) => isVeryLine(each, was) || [each.step.said, bodyOf(each.step.said)].some((said) => {
+  const [names, others] = [new Map(), new Map()];
+  const isName = (tokens, at) => NAME.test(tokens[at]) && !WORD.test(tokens[at]) && tokens[at - 1] !== '.' && tokens[at + 1] !== '(';
+  return said.length === was.said.length && was.said.some((token) => LITERAL.test(token)) && said.every((token, at) => {
+    const other = was.said[at];
+    if (token === other || each.given.get(token)?.join(' ') === other) return true;
+    return isName(said, at) && isName(was.said, at) && held(names, token, () => other) === other && held(others, other, () => token) === token;
+  });
+});
+
+module.exports = { bodyOf, callOf, headOf, isAsSaid, isOpen, isVeryLine };
--- /dev/null
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-moved.test.cjs
@@ -0,0 +1,97 @@
+'use strict';
+
+// An answer for a test put back where a running test loses a check, and the test put back says that check where a name in it has another value: by a
+// function that it is handed to, or by other names (run-test-moved.cjs, run-test-under.cjs). The very line in a function that no running test calls is
+// refused, unless others of its file do the check still. All else is told first, as surely lost. Where the running test keeps a check of that form which asks
+// something else, the place is told next, since it stands there in the very words of a step that this may have lost.
+
+const { test } = require('node:test');
+const assert = require('node:assert');
+
+const { JS, answeredOver } = require('./run-test-changes-fixture.cjs');
+
+const HELP = 'web/support/says.js';
+const over = (head, ...rows) => [`${head} {`, ...rows.map((row) => `  ${row}`), head.includes('=>') ? '});' : '}'];
+const runs = (title, ...rows) => over(`test('${title}', async () =>`, 'const page = app.page;', ...rows);
+const own = (name) => [`await fills(page, '${name}');`, `expect(await reads(page, '${name}')).toBe('${name}');`];
+const TITLE = 'the Dutch list';
+const SHOWN = "const shown = await reads(page, 'title');";
+const CHECK = "expect(shown).toContain('Lines');";
+const sells = (...rows) => runs('sells', ...own('one'), SHOWN, ...rows, ...own('two'), ...own('three'));
+const put = (...rows) => over(`test.skip('${TITLE}', async () =>`, 'const page = app.page;', "await opens(page, 'Dutch');", ...rows);
+/**
+ * What the answer comes to where the test put back says `calls` and the file has the rows `made`, or `HELP` those: `refused`, `lost` or `very`, the row it is refused for,
+ * that is told first or that is told next, or none of these. The running test does the rows `left` in the place of the check. With `others` two running tests do the check as well, with `runsToo` a running test calls the function, and with `held` the base's own test says the same.
+ */
+function answered({ made = [], calls = [], apart = false, others = false, runsToo = false, held = false, left = [] }) {
+  const takes = apart ? ["import { says } from './support/says.js';"] : [];
+  const beside = [...(others ? [0, 1].flatMap((at) => runs(`other ${at}`, ...own(`other ${at}`), SHOWN, CHECK)) : []), ...runs('asks', ...own('asks'), ...(runsToo ? calls : []))];
+  const file = (rows, back, has) => ({ ...(apart && has ? { [HELP]: made } : {}), [JS]: [...(has ? takes : []), ...rows, ...beside, ...back, ...(has && !apart ? made : [])] });
+  const has = held || runsToo;
+  const now = file(sells(...left), put(...calls, "await closes(page, 'now');"), true);
+  const item = { main: file(sells(CHECK), put(...(held ? calls : [])), has), start: file([...sells(CHECK), ...runs('counts', "await opens(page, 'Count');")], [], has), now };
+  const { off, guarded } = answeredOver(item, [[`${JS}: ${TITLE}`, 'each was held against what stands now']]);
+  const rowAt = (by, line) => now[by][line - 1].trim();
+  const [refused] = off.flatMap(({ unanswered }) => (unanswered ? [unanswered] : []));
+  const at = / at (web\/[\w/.]+):(\d+)/.exec(refused ?? '');
+  if (refused) return { refused: at ? rowAt(at[1], Number(at[2])) : refused };
+  const may = guarded.flatMap(({ answer }) => answer?.may ?? []);
+  const told = ['lost', 'very'].map((kind) => [kind, may.filter((one) => one[kind]).map((one) => rowAt(one.at.file, one.at.line)).join(' ; ')]);
+  assert.deepEqual(may.map((one) => (one.lost ? 0 : one.very ? 1 : 2)), may.map((one) => (one.lost ? 0 : one.very ? 1 : 2)).sort(), 'those come first, in that order');
+  return Object.fromEntries(told.filter(([, rows]) => rows !== ''));
+}
+
+const CALL = "says('Lines of today');";
+const VERY = {
+  'a function': [over('function says(shown)', CHECK), CALL],
+  'an async one, handed a text of the page': [over('async function says(shown)', CHECK), "await says(await reads(page, 'row'));"],
+  'an arrow without a block': [["const says = (shown) => expect(shown).toContain('Lines');"], CALL],
+  'a method': [['const all = {', '  says(shown) {', `    ${CHECK}`, '  },', '};'], `all.${CALL}`],
+  'a field that is taken apart': [over('function says({ shown })', CHECK), "says({ shown: 'Lines of today' });"],
+  'a function that another one calls': [[...over('function says(shown)', 'tells(shown);'), ...over('function tells(shown)', CHECK)], CALL],
+};
+for (const [what, [made, call]] of Object.entries(VERY)) {
+  const row = made.map((each) => each.trim()).find((each) => each.includes("toContain('Lines')"));
+  test(`a check that went into ${what}, which only the test put back calls, is refused`, () => assert.deepEqual(answered({ made, calls: [call] }), { refused: row }));
+  test(`a check that went into ${what} is told first where others do it still`, () => assert.deepEqual(answered({ made, calls: [call], others: true }), { lost: row }));
+}
+test('it is refused in a file of its own as well', () => {
+  const [made, call] = VERY['a function'];
+  assert.deepEqual(answered({ made: made.map((row, at) => (at === 0 ? `export ${row}` : row)), calls: [call], apart: true }), { refused: CHECK });
+});
+
+const OTHERWISE = {
+  'a name of its own for what it is handed': [over('function says(text)', "expect(text).toContain('Lines');"), CALL],
+  'the words handed as well': [over('function says(text, what)', 'expect(text).toContain(what);'), "says('Lines of today', 'Lines');"],
+  'a name of its own for what it reads': [over('async function says(page)', "const text = await reads(page, 'row');", "expect(text).toContain('Lines');"), 'await says(page);'],
+};
+for (const [what, [made, call]] of Object.entries(OTHERWISE)) {
+  test(`a check in a function with ${what} is told first`, () => assert.deepEqual(answered({ made, calls: [call] }), { lost: made.map((row) => row.trim()).find((row) => row.includes('toContain')) }));
+}
+test('a check that the test put back says itself by another name is told first', () => {
+  assert.deepEqual(answered({ calls: ["const text = await reads(page, 'row');", "expect(text).toContain('Lines');"] }), { lost: "expect(text).toContain('Lines');" });
+});
+test('a check in a function that a running test calls as well is told first', () => {
+  assert.deepEqual(answered({ made: VERY['a function'][0], calls: [CALL], runsToo: true }), { lost: CHECK });
+});
+
+test('nothing is lost there where no test calls the function, nor where the check holds another text', () => {
+  assert.deepEqual(answered({ made: VERY['a function'][0] }), {});
+  assert.deepEqual(answered({ made: over('function says(text)', "expect(text).toContain('Rows');"), calls: [CALL] }), {});
+});
+test('a check that the base\'s own skipped test has by such a function already is told first once the running test does it no more', () => {
+  const [made] = VERY['a function'];
+  for (const left of [[], ["expect(shown).toContain('Rows');"], ['expect(shown).toBeTruthy();'], [`// ${CHECK}`]]) assert.deepEqual(answered({ made, calls: [CALL], held: true, left }), { lost: CHECK });
+});
+
+const HOLLOW = { 'the same of another thing': 'expect(page).toContain(\'Lines\');', 'its text against itself': "expect('Lines').toContain('Lines');" };
+for (const [what, row] of Object.entries(HOLLOW)) {
+  test(`where the running test keeps ${what}, the check under the skip is told next, by itself and by a function, new there or not`, () => {
+    const [made] = VERY['a function'];
+    const own = ["const shown = await reads(page, 'row');", CHECK];
+    for (const held of [false, true]) {
+      assert.deepEqual(answered({ made, calls: [CALL], held, left: [row] }), { very: CHECK });
+      assert.deepEqual(answered({ calls: own, held, left: [row] }), { very: CHECK });
+    }
+  });
+}
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-under.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-under.cjs
@@ -22,8 +22,9 @@
 const { LITERAL, eitherWay, followedOver, namesOf, tokensOf } = require('./run-test-followed.cjs');
 const { MAY, NOT, SURE, turnsOf } = require('./run-test-behind.cjs');
 const { doneOver } = require('./run-test-done.cjs');
-const { bare, lostOver, mayBeSaid, mayMean, placeIn } = require('./run-test-lost.cjs');
+const { bare, lostOver, mayBeSaid, placeIn } = require('./run-test-lost.cjs');
 const { isAnother, mayOver, openIn } = require('./run-test-may.cjs');
+const { bodyOf, callOf, headOf, isAsSaid, isOpen, isVeryLine } = require('./run-test-moved.cjs');
 const { isDone } = require('./run-test-often.cjs');
 const { allOf, everIn, hiddenIn, inOrder, meanOf, signsOf, stepsBy, tellingIn, toldIn } = require('./run-test-signs.cjs');
 const { groupBy, held, heldIn, idles, opens, saidBy, stepsOf, wordsOf } = require('./run-test-states.cjs');
@@ -49,22 +50,6 @@
 const SKIP = /(?:^| )(?:skip|fixme|todo|skipIf|runIf)(?: |$)/;
 /** Whether an entry of what a test does says the lost one, `was`: in its words, each name that has a value there read as that, or in what those mean. */
 const saysIt = (each, was) => each.full === was.full || each.words.some((text) => was.words.some((form) => placeIn(text, form) >= 0));
-/** What a text says before what it gives a call. */
-const callOf = (text) => text.split(' ( ', 1)[0];
-/** The tokens of a text, each with a hole in it as `text`: what that says does not show. */
-const holedIn = (text) => tokensOf(text).map((token) => (/^`.*\$\{/.test(token) ? 'text' : token));
-/** What it says before that as `isOpen` reads it, to which two texts that differ there are never of one step. */
-const headOf = (text) => callOf(text.includes('${') ? holedIn(text).join(' ') : text);
-/**
- * Whether the text `open` may be that of a step that says `form`, by a name of which no value shows: `click(page, what)` of `click(page, 'Lines')`, where it
- * `isGiven` each value that `open` does not say.
- */
-const isOpen = (open, form, isGiven = () => true) => {
-  const [some, all] = [open, form].map(holedIn);
-  const [few, more] = [some, all].map((tokens) => tokens.filter((token) => LITERAL.test(token)));
-  return few.length < more.length && few.every((token) => more.includes(token)) && more.every((token) => few.includes(token) || isGiven(token)) && mayMean(some, all);
-};
-
 /**
  * The `states` with one list for the steps that say the same in many of them, where a commit changed what stands beside them: what is told of such a step
  * is told once. That holds for what `ownAt` gives a name, and for what `asOne` is given of a test. Those of now stay their own, since their lines are told.
@@ -192,7 +177,7 @@
       }).map(({ each }) => each);
     });
   };
-  const [all, asked, sayings, called, headed, naming, tellings] = Array.from({ length: 7 }, () => new Map());
+  const [all, asked, sayings, called, headed, moving, naming, tellings] = Array.from({ length: 8 }, () => new Map());
   /** Those of a list of what stands there by each of what `of` gives of them. */
   const groupedBy = (kept, some, of) => held(kept, some, () => {
     const by = new Map();
@@ -216,6 +201,12 @@
   });
   /** What stands there and says it, also where the base's own test did. */
   const holds = (was) => held(held(all, 'holds', () => new Map()), was, () => wordingOf(hereOf('done false', (place) => doneAt(place)), was).filter((each) => saysIt(each, was)));
+  /** What stands there in the words of the lost step `was` that a test said itself, and holds another value there: in a function that is handed that, or by other names. */
+  const movingOf = (some, was) => groupedBy(moving, some, ({ step: { said } }) => [said.length, bodyOf(said).length]).get(was.step.said.length) || NONE;
+  const movedOf = (was) => held(held(all, 'moved', () => new Map()), was, () => (was.name !== null ? NONE : leftOf(sidesOf('done false', (place) => doneAt(place)),
+    (some) => movingOf(some, was), (each) => (isAsSaid(each, was.step) ? NONE : null), (other, each) => other.by.every((text) => each.by.includes(text)))));
+  /** The same, also where the base's own test did. */
+  const movedIn = (was) => held(held(all, 'moved in', () => new Map()), was, () => (was.name !== null ? NONE : movingOf(hereOf('done false', (place) => doneAt(place)), was).filter((each) => isAsSaid(each, was.step))));
   /**
    * What stands there and may be the lost step `was` that a list or a table gave its values: it says a name in the place of such a value, or a value where the
    * list shows none, unless a running test of the file `by` of that one does it. What a function does that those surely run, `surelyRun`, is told by its call,
@@ -295,7 +286,7 @@
       },
     };
   };
-  return { says, holds, mayBeOf, like, mayTell };
+  return { says, holds, movedOf, movedIn, mayBeOf, like, mayTell };
 }
 
 /** Whether the test `one` of a file `then` stands under a skip that is written as one that `each` of the file `now` stands under. */
@@ -381,12 +372,12 @@
     const mine = tests.filter(({ open }) => ranges.some(([from, to]) => from <= open && open <= to));
     /** Whether a test is one of those put back, in a state where it stood under that same skip already: what it did there it did as little as it does now. */
     const stood = ({ one, state }) => one.file === file && one.state !== 0 && mine.some((each) => each.path === one.path && sameSkip(fileAt(state, file).read, one, text, each));
-    const [told, surely] = [new Map(), new Map()];
+    const told = { lost: new Map(), very: new Map(), may: new Map() };
     const has = (some, named) => some.some((other) => ['file', 'title', 'written', 'row'].every((key) => other[key] === named[key]));
-    /** Tells of a place that it may be of a step that the test or the row `one` lost, or where `isSure` is set, that it surely is. */
-    const tellOf = (one, isSure = false) => (each) => {
+    /** Tells of a place that it is a step that the test or the row `one` surely `lost`, that it says one in its `very` words that this may have lost, or that it only `may`. */
+    const tellOf = (one, kind = 'may') => (each) => {
       const at = each.place();
-      const { tests: some } = held(isSure ? surely : told, `${at.file}\n${at.line}`, () => ({ at, step: each.step.key, tests: [], ...(isSure && { lost: true }) }));
+      const { tests: some } = held(told[kind], `${at.file}\n${at.line}`, () => ({ at, step: each.step.key, tests: [], ...(kind !== 'may' && { [kind]: true }) }));
       const named = nameOf(one);
       if (!has(some, named)) some.push(named);
     };
@@ -420,7 +411,9 @@
         const mayTell = () => under.mayTell(seen(one, true), boundOf(was), isWhole);
         // Whether it is lost is asked only of what has to do with what stands there.
         const old = all.length > 0 || isPutBack ? NONE : under.holds(was);
-        if (all.length + open.length + old.length === 0 && !mayTell()) continue;
+        const isThere = (found) => isVery(each, was, found) && !lost.isBehindSame(each, was, found);
+        const [moved, based] = all.length > 0 || isPutBack ? [NONE, NONE] : [under.movedOf(was), under.movedIn(was)].map((some) => some.filter(isThere));
+        if (all.length + open.length + old.length + moved.length + based.length === 0 && !mayTell()) continue;
         if (!isLost()) {
           // The test put back may be the one that says it by itself still.
           if (!isPutBack && isOther()) [...all, ...old].filter(({ name }) => name === null).forEach(tellOf(one));
@@ -438,13 +431,20 @@
         // One test says it another way where the others of its file say it still: that is told by its place.
         if (place && sure() === SURE && !isKept()) return stands(place);
         if (place && fewer() && back.push(was.step) * 2 > stepsOf(one).length) return stands(place);
+        // A function that no running test runs says it in its place. One that they run as well, or that has other names in it, is told first.
+        const only = sure() !== SURE || isKept() ? null : moved.find((found) => found.name !== null && isVeryLine(found, was.step) && !seen(one, true).surelyRun().has(`${found.file}\n${found.name}`));
+        if (only) return stands(only);
+        if (sure() !== NOT) [...moved, ...based].forEach(tellOf(by, sure() === SURE ? 'lost' : 'very'));
         // One that is switched off where it stood is no other way to say it, whoever does it still, and whether or not the base's own test says it there too.
         // A helper may do it for some tests alone since, and then it is told first.
-        const shut = isShut() ? [...there, ...old].filter((found) => !lost.isBehindSame(each, was, found) && isVery(each, was, found)) : NONE;
+        const shut = isShut() ? [...there, ...old].filter(isThere) : NONE;
         if (shut.length > 0 && was.name === null) return stands(shut[0], { isShut: true });
-        shut.forEach(tellOf(by, true));
-        if (old.length > 0 && sure() !== NOT) old.filter((found) => ((sure() === SURE && isVery(each, was, found)) || found.name === null)).forEach((found) => tellOf(by, sure() === SURE && isVery(each, was, found))(found));
-        if (there.length + open.length > 0 && sure() !== NOT) [...there, ...open].forEach(tellOf(by, Boolean(place) && sure() === SURE));
+        shut.forEach(tellOf(by, 'lost'));
+        // What a test said itself and only may have lost is told next where it stands there in its very words.
+        const kindOf = (found) => (!isVery(each, was, found) ? 'may' : sure() === SURE ? 'lost' : was.name === null ? 'very' : 'may');
+        if (old.length > 0 && sure() !== NOT) old.filter((found) => kindOf(found) !== 'may' || found.name === null).forEach((found) => tellOf(by, kindOf(found))(found));
+        const isLostThere = Boolean(place) && sure() === SURE;
+        if (sure() !== NOT) [...there, ...open].forEach((found, at) => tellOf(by, isLostThere ? 'lost' : at < there.length ? kindOf(found) : 'may')(found));
         // What a helper does another way since is no step of the test, unless it surely does that no more.
         if (there.length < all.length || gone() < (was.name === null ? MAY : SURE) || !mayTell()) continue;
         const like = [];
@@ -490,8 +490,8 @@
       return [then.map((each) => readOf(each)), [...left].map((one) => readOf({ one, state: '' }))].map((some) => [...new Set(some)].sort());
     };
     // A test that surely lost the step of a place is told so there, and not once more as one that may have.
-    const rests = [...told].map(([key, place]) => ({ ...place, tests: place.tests.filter((named) => !has(surely.get(key)?.tests ?? NONE, named)) })).filter(({ tests: some }) => some.length > 0);
-    const may = [...surely.values(), ...rests].sort((one, two) => Number(two.lost ?? 0) - Number(one.lost ?? 0) || (one.at.file === two.at.file ? one.at.line - two.at.line : one.at.file < two.at.file ? -1 : 1));
+    const may = [told.lost, told.very, told.may].flatMap((places, at, kinds) => [...places].map(([key, place]) => ({ ...place, tests: place.tests.filter((named) => !kinds.slice(0, at).some((first) => has(first.get(key)?.tests ?? NONE, named))) }))
+      .filter(({ tests: some }) => some.length > 0).sort((one, two) => (one.at.file === two.at.file ? one.at.line - two.at.line : one.at.file < two.at.file ? -1 : 1)));
     return { came, may, rest: rest.size, read, readsOf, load: loaded() };
   };
 }
````
