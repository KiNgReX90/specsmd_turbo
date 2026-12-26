# Handoff: a test put back with new steps stays switched off for tests that are not gone, or that a sibling took out

Row 0fg, at main `80fe3051`, whose `src` is that of `9410da96`, here the tip. It is the same at `12ef5060`. It is what row 0ev left. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

Row 0ev lets an item put back a test that the base skips, where the put-back test has the base's own steps. Where the item wrote its steps anew, `overLive` (`S/run-test-put-back.cjs`) asks whether any test or row that ran at the item's start is gone, since that one may be the test under the skip now, in other words. The rule is right. Three things it counts as gone are not, or are not this item's:

1. **A helper that makes an object of a title is read as a test.** `testsIn` (`S/run-test-rows.cjs:86`) takes a call by a name the file gives itself, with a title and a pattern behind it, for a test in the host's own wrapper. ``new RegExp(`...`, 'm')`` in a helper is such a call. The helper then counts as one that holds a test, and each call of it as a row that ran. When the item rewrites those calls, rows are gone that never were tests.
2. **A test that got another name is gone by its old one.** A test that runs on in the same file with nearly all its lines counts as gone, and its new name says nothing.
3. **What a sibling took out counts as this item's loss.** `ranOver` (`S/run-test-gone.cjs`) reads the files from the item's start to HEAD. A commit in between whose `Item:` trailers name three other items took a live test out of a file this item owns too.

The item is then void, exit 2: no clean record and no landing. No edit of its builder clears it, since the test it repairs would have to go.

## Evidence

Host Delta, intent `real-app-tests-wait-on-one-readiness-contract-and-live-on-the-cheapest-layer`, item `rtc-the-answering-cases-are-repaired`, its proof of 2026-12-26T17:10:20Z at `9f8726627`, 41 paths since `c161c325c`: "it switched off a test at integration/checklist.test.mjs:593". Read again on those commits by both versions on a second machine, with the same answer.

That test is TC-264. The base skips it, `{ skip: DUTCH_OFF }`, at line 584. A sibling had taken it out in `b07acee10`, and the item put it back in `3de6b0889` with the base's skip and other waits. Six tests or rows stand in its way, and none is TC-264 in other words:

| Gone | What it is | Point |
| --- | --- | --- |
| three rows of `src/lib/wizard/classification-case-contract.test.ts` | calls of the helper `testBody(path, title)`, which searches a file with a regular expression it makes of the title | 1 |
| one test of `integration/lib/checklist-case-setup.test.mjs` | runs on in that file as "the TC-067 folder scan test scans npm-project and takes no triage answer, ...", 9 of its 10 lines | 2 |
| one more test of that file | runs on as "TC070 owns its English product, ...", 20 of its 22 lines | 2 |
| "a tile tone is pinned on the tag ..." of `scripts/tester/marks-pinned.test.mjs` | rewritten in `1a9785521`, whose trailers name the watch screen, board and inventory items and not this one | 3 |

One finished item waits for this and cannot land. There is no way round: rewording the test or its title so that the check no longer sees it is a way past the check, and was refused as such.

## How to fix

1. A call behind `new` runs no test (`VALUE`, `S/run-test-rows.cjs`).
2. A test that is gone by its title runs on where one test that surely runs now, in the same file and under a title that file did not have, holds more than half of its steps. A step of it that no running test holds any more then stands nowhere in that file, nor in the file of the put-back test: not on a line with another step, and not in a helper that test may call. A step is a piece of a body that calls, sets, awaits, returns or throws something.
3. A test that is gone is another item's loss where HEAD no longer has its title, the last commit since the item's start that took the title out of that file names other items alone in its `Item:` trailers, and no step of it came back in the file of the put-back test. A commit without such a trailer, or one that names this item too, leaves the loss here.

What must not change: a live test that comes back under a skip in other words stays a switch-off, also in part. Eight new cases pin the edge, all of them switch-offs at the tip too:

- point 2: a renamed test of which half runs on, one that runs on in a test that ran before, one that runs on under a skip itself, and one of which a step comes back in the put-back test on a line of its own, on a line with another step, or in a helper that test calls;
- point 3: a sibling's loss of which a step comes back, and a title the sibling only names in a comment while this item takes the test out.

Two simpler forms were tried and dropped. A gone test that counts only when the put-back test holds something of it lets TC-264 through and turns 21 of the 156 cases of `run-test-changes-put-back.test.cjs` red. Point 2 by whole lines passes all 156, and random cases then found a step that came back on a line with another.

Tried with the diff below. TC-264 on the host's own commits: nothing switched off, and line 593 listed as `already off`. `run-test-changes-put-back.test.cjs`: 165 of 165, with nine new tests, of which three are red at the tip, one per point. Green too with it, and with the diffs of the other five rows under it: `run-test-changes` 47, `-reworded` 206, `-rows` 132, `-sound` 162, `run-test-moves` 19, `run-item-proof` 8, `run-sibling` 28, `run-landing` 19. The rest of the suite did not run with it.

Random cases were read with it too: a test put back under the base's skip with steps of its own, beside live tests that are renamed, edited, merged, moved, skipped or dropped, or taken out by a sibling's commit. Every step has a name, so what ran at the start and what stands now only under a skip is told without the reader. Of 1,807 cases it lets 246 through that the tip stops, none of them with a step of a gone test under a skip unsaid, and it stops none that the tip lets through. The same generator finds such a step within 300 cases in the form by whole lines, and in 8 of 246 without the step rule of point 3.

A step that an item takes out of a test which keeps its title, and puts into the test under the skip, is told by neither version. Nor is a step that is taken out and put nowhere. That is as it was.

```diff
--- a/S/run-item-proof.cjs
+++ b/S/run-item-proof.cjs
@@ -297,12 +297,12 @@
   return withScratchIndex(tree, files, (git) => hashOf(git, from, files));
 }
 
-/** The item's diff and the tests it changed (run-test-changes.cjs), both from one scratch index, the second beside what the base `base` holds and what folds of it brought. */
-function readDiff(tree, from, files, base) {
+/** The item's diff and the tests it changed (run-test-changes.cjs), both from one scratch index, the second beside what the base `base` holds and what folds of it brought, for the ids `items`. */
+function readDiff(tree, from, files, base, items) {
   const ranges = foldRanges(tree, from, base);
   return withScratchIndex(tree, files, (git) => ({
     diff: { from, paths: files, sha256: hashOf(git, from, files) },
-    tests_changed: testsChanged(git, DIFF, from, files, ranges, baseTips(tree, base, ranges)),
+    tests_changed: testsChanged(git, DIFF, from, files, ranges, baseTips(tree, base, ranges), items),
   }));
 }
 
@@ -444,7 +444,7 @@
 
   // The proof: what ran, and the item's diff since the same baseline the ownership was read from.
   const from = lib.git(tree, ['rev-parse', '--verify', '--quiet', `${since}^{commit}`], { tolerate: true });
-  const read = from ? readDiff(tree, from, itemFiles(tree, from, editable, claimed), base)
+  const read = from ? readDiff(tree, from, itemFiles(tree, from, editable, claimed), base, items.map((entry) => entry.id))
     : { diff: null, tests_changed: null };
   const { switched_off: switchedOff, guarded } = read.tests_changed || { switched_off: [], guarded: [] };
   if (switchedOff.length > 0) failed = true;
--- a/S/run-test-bodies.cjs
+++ b/S/run-test-bodies.cjs
@@ -141,4 +141,4 @@
     .map(({ value, when }) => `${when} ${value === null ? '' : read.raw.slice(...value).replace(/\s+/g, '')}`).sort().join('; '));
 }
 
-module.exports = { bodiesIn, conditionsOf, count };
+module.exports = { bodiesIn, bodyOf, conditionsOf, count };
--- a/S/run-test-changes-put-back.test.cjs
+++ b/S/run-test-changes-put-back.test.cjs
@@ -8,6 +8,7 @@
 const test = require('node:test');
 
 const { fixture } = require('./run-attribution-fixture.cjs');
+const { build, commit } = require('./run-sibling-fixture.cjs');
 const { baseTips } = require('./run-test-put-back.cjs');
 const { JS, asked, committed, lines, told } = require('./run-test-changes-fixture.cjs');
 
@@ -25,6 +26,11 @@
 const FAR = Array.from({ length: 20 }, (_, n) => `const price${n} = ${n};`);
 /** The base and what the item leaves with a line more that a fold brought since, which makes a guard of the base one it held. */
 const folded = ({ main, main2 = [...main, LATER], start, now }) => ({ main, main2, start, now: [...now, LATER] });
+/** A test the base skips, put back with steps of the item's own, beside a live one that the item gives another name and these `rows`. */
+const OTHER = HAND.replace('read()', 'settle(); reads(desk)');
+const renamed = (rows) => ({ main: [PLAIN, HAND], start: [...over("test('sells', ()", 'opens(shop);', 'sells(one);', 'waits(1);'), PLAIN], now: [...over("test('sells two', ()", ...rows), PLAIN, OTHER] });
+/** A helper that holds no test, though it makes an object of a title and of words behind it. */
+const FINDS = ['function found(title) {', "  const at = new RegExp('^test', 'm');", '  return at.exec(title);', '}'];
 const FORMS = {
   'a computed option': ["test('the Dutch list', { skip: OFF }, () => { read(); });"],
   'a literal option': ["test('the Dutch list', { skip: 'run by hand' }, () => { read(); });"],
@@ -127,10 +133,19 @@
   ['a guarded group with a new test by a name of the host\'s own', folded({ main: [OFF, PLAIN, ...GUARDED()], start: [OFF, PLAIN], now: [OFF, PLAIN, ...GUARDED("smoke('writes', () => { write(); });")] }), [3]],
   ['a title with a quote in it', { main: [PLAIN, "test.skip('the shop\\'s list', read);"], start: [PLAIN], now: [PLAIN, 'test.skip("the shop\'s list", read);'] }, [2]],
   ['a test in a file with a fit', { main: ["fit('ships', ships);", PLAIN, HAND], start: ["fit('ships', ships);", PLAIN], now: ["fit('ships', ships);", PLAIN, HAND] }, [3]],
+  // A live test that goes is no mute where it runs on under a name of its own, whatever the one put back runs.
+  ['a test with other steps beside a live one the item renames', renamed(['opens(shop);', 'sells(one);', 'waits(2);']), [7]],
+  ['a test with other steps beside a helper that makes an object of its words', { main: [PLAIN, HAND], start: [...FINDS, "test('finds', () => { found('one'); });", PLAIN], now: [...FINDS, "test('finds', () => { found('two'); });", PLAIN, OTHER] }, [7]],
 ];
 
 // What mutes a test that ran, or skips more than the base does, however much of it the base has.
 const MUTED = [
+  ['a test with other steps beside a live one of which half runs on', renamed(['opens(shop);', 'counts(all);', 'closes(shop);']), [7]],
+  ['one of which all runs on in a test that ran before', { ...renamed([]), now: [...over("test('sells', ()", 'opens(shop);', 'sells(one);', 'waits(1);', 'counts(all);'), PLAIN, OTHER], start: [...over("test('sells', ()", 'opens(shop);'), ...over("test('sells one', ()", 'opens(shop);', 'sells(one);', 'waits(1);'), PLAIN] }, [8]],
+  ['one of which a line stands in the test put back', { ...renamed([]), now: [...over("test('sells two', ()", 'opens(shop);', 'sells(one);'), PLAIN, HAND.replace('read()', 'waits(1)').replace('{ waits', '{\n  waits').replace(' });', '\n});')] }, [6]],
+  ['one of which a step stands in the test put back, on a line with another', { ...renamed([]), now: [...over("test('sells two', ()", 'opens(shop);', 'sells(one);'), PLAIN, HAND.replace('read()', 'waits(1); read()')] }, [6]],
+  ['one of which a step stands in a helper the test put back calls', { ...renamed([]), now: [...over("test('sells two', ()", 'opens(shop);', 'sells(one);'), PLAIN, HAND.replace('read()', 'dutch(); read()'), 'function dutch() { waits(1); }'] }, [6]],
+  ['one that runs on under a skip', { ...renamed([]), now: [...over("test.skip('sells two', ()", 'opens(shop);', 'sells(one);', 'waits(1);'), PLAIN, OTHER] }, [1, 7]],
   ['a live test skipped on the line of one put back', { main: [PLAIN, HAND], start: [PLAIN], now: [`${HAND} ${PLAIN.replace('test(', 'test.skip(').replace('plain()', 'settle(); plain()')}`] }, [1]],
   ['a fit on that line', { main: [PLAIN, HAND], start: [PLAIN], now: [PLAIN, `${HAND} fit('ships', ships);`] }, [2]],
   ['a live test that goes into a group put back', { main: [PLAIN, ...DUTCH()], start: [PLAIN], now: DUTCH(PLAIN) }, [1]],
@@ -273,6 +288,27 @@
   assert.ok(out.includes(`\nalready off: ${JS}:2: ${HAND}, before the item: ${HAND}\n`), out);
 });
 
+test('a live test another item took out since is no other name for one put back, and one this item took out is, or one of which a step comes back', (t) => {
+  const SHIPS = "test('ships', () => { ships(); });";
+  const [OUT, NAMED] = [lines(PLAIN), lines(PLAIN, SHIPS, "// 'ships' goes next")];
+  for (const [trailers, off, words, steps = 'settle(); read()', left = OUT] of [[['Item: b'], [], [2]], [['Item: a', 'Item: b'], [2], []], [[], [2], []],
+    [['Item: b'], [2], [], 'ships(); read()'], [['Item: b'], [2], [], 'settle(); read()', NAMED]]) {
+    const f = fixture(t, { a: { editable: ['web/'], check: 'node -e "0"' }, b: { editable: ['web/'], check: 'node -e "0"' } });
+    f.moveBase(JS, lines(PLAIN, HAND));
+    f.git('merge', '-q', '--no-edit', 'main');
+    f.write(JS, lines(PLAIN, SHIPS));
+    f.land(JS);
+    build(f, 'a', { 'web/a.test.js': lines(LATER) });
+    commit(f, ['web/a.test.js'], 'Item: a');
+    build(f, 'b', { [JS]: left });
+    commit(f, [JS], ...trailers);
+    build(f, 'a', { [JS]: lines(PLAIN, HAND.replace('read()', steps)) });
+    const { data, out } = f.verify('a');
+    assert.ok(data && data.tests_changed, out);
+    assert.deepEqual([data.tests_changed.switched_off, data.tests_changed.guarded].map((entries) => entries.map(({ line }) => line)), [off, words], `${trailers}\n${out}`);
+  }
+});
+
 test('the base is read as the tree holds it, whatever it did since, and from the remote where its branch is behind', (t) => {
   const f = host(t);
   const skips = f.at('main');
--- a/S/run-test-changes.cjs
+++ b/S/run-test-changes.cjs
@@ -359,9 +359,10 @@
 
 /**
  * The tests the item changed over its `files` from `from`, read through `git`, its scratch index, by `diff`, the
- * arguments of its diff (run-item-proof.cjs), with the fold `ranges` since and the `tips` of the base the tree holds.
+ * arguments of its diff (run-item-proof.cjs), with the fold `ranges` since, the `tips` of the base the tree holds and the ids of
+ * the `items` themselves.
  */
-function testsChanged(git, diff, from, files, ranges, tips = []) {
+function testsChanged(git, diff, from, files, ranges, tips = [], items = []) {
   const changed = { modified: [], deleted: [], switched_off: [], guarded: [] };
   const read = files.filter((file) => isTestFile(file) || /\.rs$/i.test(file));
   if (read.length === 0) return changed;
@@ -410,7 +411,7 @@
     /** Whether the skips on `line` are told by the rows of a table, and only new ones have one. */
     const kept = (line) => (marked.get(line)?.tables ?? [null]).every((rows) => rows && rowsKept(at('', file), rows, bases()) && nothingWent() && !wentLive());
     const left = off.filter((entry) => !same.includes(entry) && !guarded.includes(entry) && !words.has(entry.line) && !kept(entry.line)).map(({ line }) => line);
-    const back = left.length > 0 ? broughtBack({ at, from, file, was: sources.get(file) || file, ran: ran(), tips }, left) : new Map();
+    const back = left.length > 0 ? broughtBack({ at, from, file, was: sources.get(file) || file, ran: ran(), tips, git, items }, left) : new Map();
     for (const [line, said] of back) words.set(line, said);
     const red = new Set(left.filter((line) => !back.has(line)));
     held.push({ file, now: at('', file), off: off.filter((entry) => !same.includes(entry)), words, added: new Set(off.map(({ line }) => line)), red });
--- a/S/run-test-gone.cjs
+++ b/S/run-test-gone.cjs
@@ -160,7 +160,7 @@
     if (held) return held;
     const tests = states.flatMap((state) => every.flatMap((path) => {
       const { all: named, starts } = namedIn(at(state, path));
-      return named.filter((one, index) => !(starts[index + 1] < one.call.end)).map((one) => ({ ...one, state }));
+      return named.filter((one, index) => !(starts[index + 1] < one.call.end)).map((one) => ({ ...one, state, file: path }));
     }));
     const rows = states.flatMap((state) => every.flatMap((path) => ranRows(at(state, path)).rows.map((row) => ({ ...row, state }))));
     const by = new Map();
--- a/S/run-test-put-back.cjs
+++ b/S/run-test-put-back.cjs
@@ -21,6 +21,7 @@
  */
 
 const lib = require('./run-lib.cjs');
+const { bodiesIn, bodyOf } = require('./run-test-bodies.cjs');
 const { MAY_RUN, OFF, bareAt } = require('./run-test-calls.cjs');
 const { namedIn, stepsOf } = require('./run-test-gone.cjs');
 const { before } = require('./run-test-rows.cjs');
@@ -98,15 +99,71 @@
   return tips.every((tip) => runs(tip).every((times, index) => times >= runs(one.state)[index]));
 }
 
+/** What makes a piece of code a step, and no name or value by itself: it calls, sets, awaits, returns or throws something. */
+const STEP = /[\w$\])]\(|[\w$\])]=(?![=>])|^(?:await|return|throw)/;
+
+/**
+ * The steps a test says in its own bodies, each up to a `;`, a brace or the end of its line, bare of what a formatter
+ * changes. None where a body stands elsewhere.
+ */
+function saidIn({ read, call }) {
+  read.saidBy ??= new Map();
+  if (!read.saidBy.has(call.open)) {
+    const own = bodiesIn(read).filter(({ open }) => open === call.open);
+    const said = own.some(({ made }) => made) ? [] : own.map(({ from, to }) => bodyOf(read, [from, to])).flatMap(([from, to]) => [...read.text.slice(from, to).matchAll(/[^;{}\n]+/g)]
+      .map(({ 0: step, index }) => bareAt(read, [from + index, from + index + step.length])).filter((step) => STEP.test(step)));
+    read.saidBy.set(call.open, new Set(said));
+  }
+  return read.saidBy.get(call.open);
+}
+
+/** The tests of a file that surely run. */
+const liveIn = (read) => namedIn(read).all.filter((other) => !other.group && read.state[other.call.open] === 0);
+
+/**
+ * Whether a step of the test `one`, which is gone, that none of the tests `live` holds still stands in one of the files `reads`,
+ * in a test under a skip or in a helper it may call. A test whose steps stand elsewhere counts as one that left some.
+ */
+function leftIn(one, live, reads) {
+  const steps = [...saidIn(one)];
+  return steps.length === 0 || steps.some((step) => !live.some((other) => saidIn(other).has(step)) && reads.some(({ said }) => said.includes(step)));
+}
+
+/**
+ * Whether the test `one`, which is gone by its title, runs on in its file under a name that file did not have: more than half of
+ * its steps stand in one test that surely runs now, and it left none in that file or in the one of `own`, what is put back.
+ */
+function runsOn({ at }, one, own) {
+  const [now, steps] = [at('', one.file), [...saidIn(one)]];
+  const live = liveIn(now);
+  return live.some((other) => other.title !== null && !namedIn(one.read).by.has(other.title) && steps.filter((step) => saidIn(other).has(step)).length * 2 > steps.length)
+    && !leftIn(one, live, [now, own.read]);
+}
+
+/**
+ * Whether another item took the test `one` out since the item's start, and `own`, what is put back, stands in a file that has no
+ * step of it: the last commit that did names, in its `Item:` trailers, others alone than the `items` this proof is of. That loss
+ * is told where that item is proven.
+ */
+function takenByOther({ at, git, from, items }, one, own) {
+  // What HEAD still has, this item took out itself, whoever named the title last.
+  if (one.title === null || at('HEAD', one.file).raw.includes(one.title) || leftIn(one, liveIn(own.read), [own.read])) return false;
+  const [last = ''] = git(['log', '--no-merges', '--format=.%(trailers:key=Item,valueonly,separator=%x20)', `-S${one.title}`, `${from}..HEAD`, '--', `:(literal)${one.file}`]).split('\n');
+  const named = last.slice(1).split(/\s+/).filter(Boolean);
+  return named.length > 0 && !named.some((id) => items.includes(id));
+}
+
 /**
  * Whether `skip` may mute a test that ran: one of `under`, those it stands over, `own` the one it is written on, by the name
- * and with the steps a sibling gave it. No line tells so, so any test or row that is gone may be it, but one the base runs
- * beside `own`, where that has the steps of one of `theirs`, what the base has for it.
+ * and with the steps a sibling gave it. No line tells so, so any test or row that is gone may be it, but one that runs on under
+ * another name (`runsOn`), one another item took out (`takenByOther`), and one the base runs beside `own`, where that has the
+ * steps of one of `theirs`, what the base has for it.
  */
 function overLive(item, now, skip, under, own, theirs) {
   const asHeld = theirs.some((each) => stepsOf(each).join() === stepsOf(own).join());
   const titles = under.map(({ title }) => title).filter((title) => title !== null);
-  return item.ran.gone({ file: item.file, from: skip.from, to: skip.to, titles }).some((one) => !(one.call && mutedAs(one, skip, now)) && !(asHeld && baseRuns(item, one, skip, now)));
+  return item.ran.gone({ file: item.file, from: skip.from, to: skip.to, titles })
+    .some((one) => !(one.call && (mutedAs(one, skip, now) || runsOn(item, one, own) || takenByOther(item, one, own))) && !(asHeld && baseRuns(item, one, skip, now)));
 }
 
 /** The base's words for the skip of its test `one`: from where that call begins to where it says so. */
@@ -133,7 +190,8 @@
 /**
  * The lines among `lines` of a test file on which the item puts back a skip the base has, by their number, each with the
  * base's words for it. `item` holds `at` of `codeOver` (run-test-changes.cjs), the `file`, `was`, where it stood at `from`,
- * the item's start, `ran`, what ran in the files the item changed (run-test-gone.cjs), and `tips`, as `baseTips` gives them.
+ * the item's start, `ran`, what ran in the files the item changed (run-test-gone.cjs), `tips`, as `baseTips` gives them, `git`,
+ * which reads the tree, and `items`, those the proof is of.
  */
 function broughtBack(item, lines) {
   const { at, from, file, was, tips } = item;
--- a/S/run-test-rows.cjs
+++ b/S/run-test-rows.cjs
@@ -22,8 +22,8 @@
 const MOCK = /^(?:vi|jest)$|mock/i;
 /** An options object that names a skip or a todo. */
 const SKIPPING = /^\{[^]*\b(?:skip|todo)\b/;
-/** What stands before a call whose value is used, also as what a function of a const or a helper gives: no test is called so. */
-const VALUE = /(?:[=,(:[?&|!.+]|\breturn|=\s*(?:async\b\s*)?(?:\([^()]*\)|[\w$]+)\s*=>)\s*(?:await\s+)?$/;
+/** What stands before a call whose value is used, also as what a function of a const or a helper gives, or before one that makes an object: no test is called so. */
+const VALUE = /(?:(?:[=,(:[?&|!.+]|\breturn|=\s*(?:async\b\s*)?(?:\([^()]*\)|[\w$]+)\s*=>)\s*(?:await\s+)?|\bnew\s+)$/;
 /** What a test's name gives that is no test: the callee of one, a step of one, its fixtures. */
 const GIVES = /^(?:each|for|skipIf|runIf|step|extend|use)$/;
 
```
