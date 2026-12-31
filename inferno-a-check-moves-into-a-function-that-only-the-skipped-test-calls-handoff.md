# Handoff: an answer for a test put back lets a check by that moved into a function which only that test calls

Row 0gq, read at this branch's `6b687e91`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Written on 2026-12-31, with a diff that is tried.

**What this row asks: the diff at the end, on `6b687e91`, with its test file.** It is one new script, one script changed and one new test file.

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
- **With the diff red 2 is held** on the item's real commits, by its own line, after 1,542 seconds. And it refuses no honest line there: asked over all 937 tests of its last loop, 228 lost own steps stand under the skip in the same words but for names, and none is refused or told first by it.
- The batteries of row 0gp answer line for line as `6b687e91`, and on node 24 the 39 test files that reach an answer and the five of size are green.
- It is older than `6b687e91`: `28fc8e01` and `650543ec` do the same.
- **56 small shapes,** the check in a function, an arrow with and without a block, an async one, a method of an object and of a class, a field that is taken apart, a value where nothing is handed, and a function that another one calls, each in the test file and in one of its own, with a name of its own, with the words handed as well, and said by the skipped test itself under another name. Each with and without two other tests that do the check still. `6b687e91` only tells 50 of them among the rest. With the diff none: 21 are refused, and 35 are told first as surely lost.

## How to fix

**The diff below, to the byte.** What it does:

- **Refused:** a step that a running test said itself and surely lost, whose very line stands under the skip in a function that no running test surely runs, and that the others of its file do not keep. `stands` is the word for it, as for any lost step.
- **Told first, with `lost`:** the same where a running test calls that function too, where others do the check still, or where the line has other names: each in the place of the same one, or a name that is handed what stands there. A line with other names counts only where a value shows in it, since `await t.click(item)` is said by many.
- What the base's own test says there in the same way is the base's, as before.
- `S/run-test-moved.cjs` is new: it holds that, and `callOf`, `headOf` and `isOpen`, which moved there from `S/run-test-under.cjs` without a change. That file has 495 lines after it.

**What must not change:** the answers of `S/run-test-mutes-shared.test.cjs`, `S/run-test-size-mutes.test.cjs` and all other tests of an answer. Without an answer nothing is read otherwise.

**The red test** is `S/run-test-moved.test.cjs`, 19 tests, in the diff.

## The diff

`git apply` takes it on `6b687e91`. Its sha256 is `8cb349c87639b19484c4aab58714ff5a33867de639a344169ea1e362f11ecc37`.

````diff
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
@@ -0,0 +1,80 @@
+'use strict';
+
+// An answer for a test put back where a running test loses a check, and the test put back says that check where a name in it has another value: by a
+// function that it is handed to, or by other names (run-test-moved.cjs, run-test-under.cjs). The very line in a function that no running test calls is
+// refused, unless others of its file do the check still. All else is told first, as surely lost.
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
+ * What the answer comes to where the test put back says `calls` and the file has the rows `made`, or `HELP` those: `refused` or `lost`, the row it is refused for or
+ * that is told first, or neither. With `others` two running tests do the check as well, with `runsToo` a running test calls the function, and with `held` the base's own test says the same.
+ */
+function answered({ made = [], calls = [], apart = false, others = false, runsToo = false, held = false }) {
+  const takes = apart ? ["import { says } from './support/says.js';"] : [];
+  const beside = [...(others ? [0, 1].flatMap((at) => runs(`other ${at}`, ...own(`other ${at}`), SHOWN, CHECK)) : []), ...runs('asks', ...own('asks'), ...(runsToo ? calls : []))];
+  const file = (rows, back, has) => ({ ...(apart && has ? { [HELP]: made } : {}), [JS]: [...(has ? takes : []), ...rows, ...beside, ...back, ...(has && !apart ? made : [])] });
+  const has = held || runsToo;
+  const now = file(sells(), put(...calls, "await closes(page, 'now');"), true);
+  const item = { main: file(sells(CHECK), put(...(held ? calls : [])), has), start: file([...sells(CHECK), ...runs('counts', "await opens(page, 'Count');")], [], has), now };
+  const { off, guarded } = answeredOver(item, [[`${JS}: ${TITLE}`, 'each was held against what stands now']]);
+  const rowAt = (by, line) => now[by][line - 1].trim();
+  const [refused] = off.flatMap(({ unanswered }) => (unanswered ? [unanswered] : []));
+  const at = / at (web\/[\w/.]+):(\d+)/.exec(refused ?? '');
+  if (refused) return { refused: at ? rowAt(at[1], Number(at[2])) : refused };
+  const lost = guarded.flatMap(({ answer }) => answer?.may ?? []).filter((one) => one.lost);
+  return lost.length > 0 ? { lost: lost.map((one) => rowAt(one.at.file, one.at.line)).join(' ; ') } : {};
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
+test('nothing is lost there where no test calls the function, where the check holds another text, nor where the base says the same', () => {
+  const [made] = VERY['a function'];
+  assert.deepEqual(answered({ made }), {});
+  assert.deepEqual(answered({ made: over('function says(text)', "expect(text).toContain('Rows');"), calls: [CALL] }), {});
+  assert.deepEqual(answered({ made, calls: [CALL], held: true }), {});
+});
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
@@ -216,6 +201,10 @@
   });
   /** What stands there and says it, also where the base's own test did. */
   const holds = (was) => held(held(all, 'holds', () => new Map()), was, () => wordingOf(hereOf('done false', (place) => doneAt(place)), was).filter((each) => saysIt(each, was)));
+  /** What stands there in the words of the lost step `was` that a test said itself, and holds another value there: in a function that is handed that, or by other names. */
+  const movedOf = (was) => held(held(all, 'moved', () => new Map()), was, () => (was.name !== null ? NONE : leftOf(sidesOf('done false', (place) => doneAt(place)),
+    (some) => groupedBy(moving, some, ({ step: { said } }) => [said.length, bodyOf(said).length]).get(was.step.said.length) || NONE,
+    (each) => (isAsSaid(each, was.step) ? NONE : null), (other, each) => other.by.every((text) => each.by.includes(text)))));
   /**
    * What stands there and may be the lost step `was` that a list or a table gave its values: it says a name in the place of such a value, or a value where the
    * list shows none, unless a running test of the file `by` of that one does it. What a function does that those surely run, `surelyRun`, is told by its call,
@@ -295,7 +284,7 @@
       },
     };
   };
-  return { says, holds, mayBeOf, like, mayTell };
+  return { says, holds, movedOf, mayBeOf, like, mayTell };
 }
 
 /** Whether the test `one` of a file `then` stands under a skip that is written as one that `each` of the file `now` stands under. */
@@ -420,7 +409,8 @@
         const mayTell = () => under.mayTell(seen(one, true), boundOf(was), isWhole);
         // Whether it is lost is asked only of what has to do with what stands there.
         const old = all.length > 0 || isPutBack ? NONE : under.holds(was);
-        if (all.length + open.length + old.length === 0 && !mayTell()) continue;
+        const moved = all.length > 0 || isPutBack ? NONE : under.movedOf(was).filter((found) => isVery(each, was, found) && !lost.isBehindSame(each, was, found));
+        if (all.length + open.length + old.length + moved.length === 0 && !mayTell()) continue;
         if (!isLost()) {
           // The test put back may be the one that says it by itself still.
           if (!isPutBack && isOther()) [...all, ...old].filter(({ name }) => name === null).forEach(tellOf(one));
@@ -438,6 +428,12 @@
         // One test says it another way where the others of its file say it still: that is told by its place.
         if (place && sure() === SURE && !isKept()) return stands(place);
         if (place && fewer() && back.push(was.step) * 2 > stepsOf(one).length) return stands(place);
+        // A function that no running test runs says it in its place. One that they run as well, or that has other names in it, is told first.
+        if (moved.length > 0 && sure() === SURE) {
+          const only = isKept() ? null : moved.find((found) => found.name !== null && isVeryLine(found, was.step) && !seen(one, true).surelyRun().has(`${found.file}\n${found.name}`));
+          if (only) return stands(only);
+          moved.forEach(tellOf(by, true));
+        }
         // One that is switched off where it stood is no other way to say it, whoever does it still, and whether or not the base's own test says it there too.
         // A helper may do it for some tests alone since, and then it is told first.
         const shut = isShut() ? [...there, ...old].filter((found) => !lost.isBehindSame(each, was, found) && isVery(each, was, found)) : NONE;
````
