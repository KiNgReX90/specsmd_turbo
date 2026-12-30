# Handoff: an answer for a test put back does not end on the first host, since each name and each path is looked up again every time

Row 0gn, read at this branch's `28fc8e01`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

## What is wrong

1. **One lookup is made anew each time.** `follow` in `S/run-test-followed.cjs:333` calls `targetsOf` with `fields: said`, every name the walk has said so far, for each name that a file takes of another. Where that other file is taken as a whole (`import * as desk`), line 250 asks `sourcesOf` for each of those names. `sourcesOf` goes through every file that hands on others (`export * from`, an index of a folder), and keeps nothing of what it found. The next file taken as a whole asks the same names again, and so does the next walk, of the next test. The line came with `f434e4bf`.
2. **Each path asked goes past every file of the tree.** `filesAt` and `filesOf` (`S/run-test-states.cjs:105-126`) run up to four tests of a pattern over all tracked files for one path. `takersOf` (`:205`) asks them by the thousand, under `takenBy` and `allRan(true)`, for the `helpers` of `S/run-test-weighed.cjs`. It comes before the first walk, so it stands in front of point 1.
3. **Each step said under the skip gets a walk of its own.** `far` in `saidAt` (`S/run-test-under.cjs:146-149`) calls `walk(state, by, [step], does)` for each entry of that place, and `mayTell` and `inPart` ask it of nearly all of them. In each of those walks `madeIn`, `insideOf` and `mayLeadTo` are worked out again for every step it meets, and `hinders` (`S/run-test-lost.cjs:164`) walks all that only may run and then throws that away.
4. **The limit sees the first two not at all.** `load.weight` counts the texts that are read and the steps a walk finds, and these lookups are neither. So the read neither ends nor is refused as too large, and the caller gets no word at all.

## Evidence

The first host, item `rtc-the-answering-cases-are-repaired`, `verify-item` with its answer on the real commits, 2026-12-30.

- `28fc8e01`: no verdict after 823 seconds, ended by hand at 700 seconds of processor time and 3.6 GB. Nothing was printed. The rule measured in the handoff of row 0gi took 195 seconds on the same item, on a busier machine.
- A processor profile of that run: 94% of the time stands in that one line. The walk had said about 4,400 names.
- A copy with point 1 mended alone was ended by hand at 356 seconds, still before the first walk: 97% of its time stands in point 2. The tree has 6,860 tracked files, and 18,438 paths of 93,683 pairs of file and path were asked by then.
- With points 1 and 2 mended and the work of point 3 kept by step, the read still goes on: 4,860 steps are said at that place, each walk meets about 7,300 steps and takes 0.17 seconds. That is some 35 million of weight on top of the 24.7 million that stand before it. **With the limit at 40 million this item is then refused as too large, however fast the lookups are.**
- That copy took 4.7 GB, 3.6 GB of it heap, where node's own limit was 4.3 GB on that machine.
- One walk takes about 12 seconds in `28fc8e01`. The read was at the 54th of 166 tests that run on, in the first of the steps that need such a walk.
- The weight stood at 23.4 million where the limit is 40.
- The made trees do not show it. That of `S/run-test-size-fixture.cjs` is large, but its harness is one file and nothing in it hands on another with `export *`. That of `S/run-test-kit-fixture.cjs` has such an index, but six test files, and they take the kit by its names and not as a whole.

## How to fix

1. **Look each name up once.** What gives a name of a file in a state never changes during a read, so `sourcesOf` can keep its answer by state, file and name, for all walks. Keep only what was asked from outside and never what a call inside the recursion found: that one leaves out the files in `seen`, so its answer is a part of the whole one. Asking the names that the other file gives, instead of all that was said, is as good. How is yours to choose.
2. **Look a path for among the files of its last name.** A list of the files by that name, read once for the tree, and the same tests over those alone. The answer keeps the order of the tree's own list.
3. **One walk for each step under the skip is too many.** Two parts:
   - Keep by the step what a walk works out of it, and let `hinders` end its walk after what surely runs. The diff does both.
   - `far` takes only what surely runs from that step. What only may run stays told all the same, since each such step is an entry of that place by itself. It never refuses anything: read in the code, `far` is asked by `mayTell`, `inPart` and the filter over `like` alone, and those lead to `may`. That filter leaves out what another place runs, so with less in `far` a place may also be told beside the one that only may run it. **The first host tries this part on the item now**, with the seven mutes behind it, and what it gives is written in the pull request. Begin with the other points, and take this part from there.
   - Keep what a file gives by its names, and not each name that was asked: that is what the memory went to.
4. **Whatever is counted, the read ends.** Work that reads no text counts too: a lookup that was not kept, a path that was asked, and a step the walk places. Past the limit the answer is refused with the words that stand there now, that its files are too large to judge. A read that says nothing for a quarter of an hour is the fault here, whatever caused it.
5. **Look for the next one behind these.** Take a processor profile of an answer on the made tree of test 1 below once both are mended, and mend what stands out there in the same way.

Both diffs below were tried by the first host, that of points 1 and 3 without the second part of point 3. That of point 2 gives the same answer as the code of now on 2,532 pairs of the real tree, 0 differ, and takes 0.12 seconds for them instead of 10.2. They are a start and no order: they do not hold point 4, and the comments are yours to word.

What the copies find on the item is written under "What the first host found" in the pull request. **Read that again before you say that you are done.**

## The tests, each red first

1. A made tree whose harness hands on through an index of a folder, three deep, with `export * from` and `module.exports = { ...require() }`, taken as a whole by forty test files (`import * as desk`), and whose tests and helpers say some 4,000 different names. The answer ends, and the number of lookups stays within a count. Count them, since a clock tells nothing on a busy machine. The count is red on `28fc8e01`.
2. A tree of some 7,000 tracked files, most of them empty and of no use to the tests: the files that a path is held against stay within a count. It is red on `28fc8e01` too.
3. The same answer as before: on the made trees that stand here, `gone`, `rest`, `refused` and the held lines are to the letter those of `28fc8e01`. `may` is so too, but for what the second part of point 3 changes: name each place that is told no more, with the entry that still tells it, and how many are told beside another, in the pull request.
4. Two files that hand on each other (`export *` both ways), asked for one name from either side and in either order: both find it. This is what goes wrong when the inside of the recursion is kept.
5. For `filesOf` and `filesAt`: a file with two endings (`cart.svelte.ts`), an index of a folder, a path of a folder alone, a name for a folder (`$lib/cart`), a name without a file and two files of one name in two folders each give what they give now, in the same order.
6. A read past the limit by lookups alone, with light texts, is refused as too large.

**The seven mutes of row 0gi stay the condition**, each held with an answer given: `git show aeb77360:inferno-an-answer-is-weighed-against-half-the-tree-handoff.md`.

**Does any check run on less.** No. The same names are asked and the same files answer. Only the second time is saved, and the files that could not match.

**What a host does until then.** The item waits. There is no way round it.

## The diff for points 1 and 3

```diff
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-followed.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-followed.cjs
index fad3c37..7c6cfa8 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-followed.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-followed.cjs
@@ -203,12 +203,16 @@ const madeIn = ({ said: tokens }) => {
   })];
 };
 
+/** What a step makes and what it stands in, kept by the step: each walk asks both of every step again. */
+const [madeBy, insides] = [new WeakMap(), new WeakMap()];
+
 /** Follows names over the `states` of the files of an item, of which `near` hold code beside its test files. What is followed adds to `files` and `steps` of `load`. */
 function followedOver({ load, ownAt, takesAt, wholesAt, filesBy }, near) {
-  const [doors, edges, makers, taken, handed, read] = [new Map(), new Map(), new Map(), new Map(), new Map(), new Set()];
+  const [doors, edges, makers, taken, handed, sources, mays, read] = [new Map(), new Map(), new Map(), new Map(), new Map(), new Map(), new Map(), new Set()];
   const gives = (state, file, name) => ownAt(state, file).has(name) || (name !== '' && takesAt(state, file).has(name));
   /** What a file does by itself to hand on `name`, `exports.land = () => {}`: that has no name in it. */
-  const handedAt = (state, file, name) => heldIn(handed, state, file, () => groupBy(ownAt(state, file).get('') || NONE, (step) => /^(?:module \. )?exports \. ([\w$]+) = /.exec(`${(step.gives || NONE).join(' ')} = ${step.key}`.replace(/^ = /, ''))?.[1] ?? /^(?:module \. )?exports \. ([\w$]+) = /.exec(step.waits[0])?.[1])).get(name) || NONE;
+  const handsAt = (state, file) => heldIn(handed, state, file, () => groupBy(ownAt(state, file).get('') || NONE, (step) => /^(?:module \. )?exports \. ([\w$]+) = /.exec(`${(step.gives || NONE).join(' ')} = ${step.key}`.replace(/^ = /, ''))?.[1] ?? /^(?:module \. )?exports \. ([\w$]+) = /.exec(step.waits[0])?.[1]));
+  const handedAt = (state, file, name) => handsAt(state, file).get(name) || NONE;
   /** The steps of what `file` gives `name`: what is followed is counted each time, since that is what an answer costs. */
   const stepsAt = (state, file, name) => {
     const steps = name.startsWith(HANDED) ? handedAt(state, file, name.slice(HANDED.length)) : ownAt(state, file).get(name) || NONE;
@@ -233,6 +237,13 @@ function followedOver({ load, ownAt, takesAt, wholesAt, filesBy }, near) {
     if (handedAt(state, file, name).length > 0) return [[file, `${HANDED}${name}`]];
     return name === 'default' ? defaultOf(state, file) : doorsOf(state, file).flatMap((other) => sourcesOf(state, other, name, seen));
   };
+  /** Each name that a file gives, or one of those it hands on, with what gives it: all that a walk said is looked for among these, and not in every file again. */
+  const givenAt = (state, file) => heldIn(sources, state, file, () => {
+    const files = new Set([file]);
+    for (const each of files) doorsOf(state, each).forEach((other) => files.add(other));
+    const names = new Set(['default', ...[...files].flatMap((each) => [...ownAt(state, each).keys(), ...takesAt(state, each).keys(), ...handsAt(state, each).keys()])]);
+    return new Map([...names].map((name) => [name, sourcesOf(state, file, name)]).filter(([, some]) => some.length > 0));
+  });
   /** All that a file gives, and those it hands on. */
   const allOf = (state, file, seen = new Set()) => {
     if (seen.has(file)) return NONE;
@@ -247,7 +258,7 @@ function followedOver({ load, ownAt, takesAt, wholesAt, filesBy }, near) {
     const found = ownAt(state, file).has(name) ? [[file, name]] : [];
     for (const { other, own } of takenOf(state, file, name)) {
       const whole = wholesAt(state, file).has(name);
-      const there = whole ? [...fields].flatMap((field) => sourcesOf(state, other, field)) : sourcesOf(state, other, own);
+      const there = whole ? ((all) => [...fields].flatMap((field) => all.get(field) ?? NONE))(givenAt(state, other)) : sourcesOf(state, other, own);
       found.push(...there);
       if (whole && alone) found.push(...(sourcesOf(state, other, own).length > 0 ? sourcesOf(state, other, own) : allOf(state, other)));
       // What does not show who gives it may be any of what the file does by itself.
@@ -285,19 +296,19 @@ function followedOver({ load, ownAt, takesAt, wholesAt, filesBy }, near) {
   });
   const takenBy = (state, file) => heldIn(taken, state, file, () => [...takesAt(state, file).values()].flat().flatMap(({ spec }) => filesBy(spec, file)));
   /** What may give a step of `file` what it calls on a thing that shows no file, or by a name that no file gives: each file the item changed, or that this one takes something of. */
-  const mayLeadTo = (state, file, step) => {
+  const mayLeadTo = (state, file, step) => held(heldIn(mays, state, file, () => new Map()), step, () => {
     const { names, fields } = leadsOf(step);
     const free = [...names.keys()].filter((name) => !gives(state, file, name));
     return [...new Set([file, ...near, ...takenBy(state, file)])].flatMap((other) => [[fields, false], [free, true]]
       .flatMap(([some, all]) => ((by) => [...some].flatMap((name) => (by.get(name) || NONE).map((maker) => [other, maker])))(makersOf(state, other, all))));
-  };
+  });
 
   /**
    * What the steps `some` of `file` run in a state, and what that does in turn: each step once, `step`, with its `file`, the `name` it is done by and those
    * `beside` it, and `far`, whether nothing shows that it is run. A call that `made` tells of by its text is not followed from those steps, which stand
    * `beside` others where they are not all that their test does: what those say of a name tells what an import in the test takes by it.
    */
-  const walk = (state, file, some, made = null, beside = some) => {
+  const walk = (state, file, some, made = null, beside = some, near = false) => {
     const [found, open, said, nodes, met] = [[], [], new Set(), new Set(), new Set()];
     let waiting = [];
     const reach = (far) => ([by, name]) => {
@@ -309,7 +320,7 @@ function followedOver({ load, ownAt, takesAt, wholesAt, filesBy }, near) {
     const tell = (by, step, far, beside, does = null) => {
       const { names, fields } = leadsOf(step);
       // What a class or an object only makes, `land(page) {`, is not called there.
-      const made = new Set(madeIn(step));
+      const made = held(madeBy, step, () => new Set(madeIn(step)));
       for (const name of [...names.keys(), ...fields]) if (!made.has(name)) said.add(name);
       leadsTo(state, by, step, beside, does).forEach(reach(far));
     };
@@ -320,7 +331,7 @@ function followedOver({ load, ownAt, takesAt, wholesAt, filesBy }, near) {
     const place = (one) => {
       if (met.has(one.step)) return;
       met.add(one.step);
-      const inside = insideOf(one.step, one.name);
+      const inside = held(held(insides, one.step, () => new Map()), one.name, () => insideOf(one.step, one.name));
       if (inside.every((each) => said.has(each))) enter(one); else waiting.push({ one, inside });
     };
     const follow = () => {
@@ -343,6 +354,8 @@ function followedOver({ load, ownAt, takesAt, wholesAt, filesBy }, near) {
     some.forEach((step) => tell(file, step, false, beside, made));
     runnersOf(state, file).forEach(reach(false));
     follow();
+    // One that asks for what surely runs has it all now: what comes behind this is far.
+    if (near) return found;
     // Then what may be run by a name that leads nowhere, and a method that nothing calls by its name.
     const seeds = [...some.map((step) => ({ step, file })), ...found];
     waiting.splice(0).forEach(({ one }) => enter({ ...one, far: true }));
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-lost.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-lost.cjs
index 5a6b2df..fe8b4a9 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-lost.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-lost.cjs
@@ -152,6 +152,7 @@ function lostOver(states, { leadsTo, walk }, { doneBy, doneIn, standsAt }, { hei
     };
     return bodies.some(isRun) ? NOT : using.length > 0 || bodies.some(({ body }) => allIn(body.flat()).includes(param)) ? MAY : SURE;
   };
+  const [endings, skippings] = [new WeakMap(), new WeakMap()];
   /** How surely what an entry stands behind may keep it from being done. */
   const hinders = ({ text, file, rows }) => {
     const kind = kindOf(text);
@@ -161,10 +162,10 @@ function lostOver(states, { leadsTo, walk }, { doneBy, doneIn, standsAt }, { hei
     return held(kinds, `${file}\n${text}`, () => {
       const tokens = tokensOf(text);
       if (/[({]$/.test(text)) return MAY;
-      const called = walk('', file, [{ ...saidIn(tokens), said: tokens, gives: NONE, waits: NONE, key: text }]).filter(({ far }) => !far);
-      if (called.some(({ step }) => endsTest(step.said))) return SURE;
+      const called = walk('', file, [{ ...saidIn(tokens), said: tokens, gives: NONE, waits: NONE, key: text }], null, undefined, true).filter(({ far }) => !far);
+      if (called.some(({ step }) => held(endings, step, () => endsTest(step.said)))) return SURE;
       const isGiven = (by) => (name) => ownAt('', by).has(name) || takesAt('', by).has(name);
-      return Math.max(skipsBy(tokens, isGiven(file)), ...called.map((one) => Math.min(MAY, skipsBy(one.step.said, isGiven(one.file)))));
+      return Math.max(skipsBy(tokens, isGiven(file)), ...called.map((one) => held(skippings, one.step, () => Math.min(MAY, skipsBy(one.step.said, isGiven(one.file))))));
     });
   };
   /** Whether a function by `name` of `file` is given another way further down in it than it was in a state: that is not what it says. */
```

## The diff for point 2

```diff
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-states.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-states.cjs
index 694d244..c86a882 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-states.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-states.cjs
@@ -101,14 +101,25 @@ function madeOf(read, parts) {
 
 /** A path without the ending of a file that code or data stands in. */
 const endless = (file) => file.replace(/\.(?:[cm]?[jt]sx?|svelte|vue|astro|json)$/, '');
+const bareName = (file) => path.posix.basename(file).replace(/\.\w+$/, '');
+/** The files of a list by the last name of each, without its ending, read once for that list: a path is looked for among those of its name, not among all. */
+const shelves = new WeakMap();
+const shelfOf = (some) => held(shelves, some, () => {
+  const by = new Map();
+  some.forEach((file, at) => { for (const name of new Set([path.posix.basename(endless(file)), bareName(file)])) held(by, name, () => []).push(at); });
+  return by;
+});
+/** Those of a list that go by one of `names`, in the order of that list. */
+const byName = (some, ...names) => [...new Set([...new Set(names)].flatMap((name) => shelfOf(some).get(name) || []))].sort((a, b) => a - b).map((at) => some[at]);
 /** The files among `some` that stand at the path which `spec` names in the file `by`, or at the end of one where it begins with a name for a folder, `$lib/cart`: that very file, or else one with another ending, or the index of that folder. */
 function filesAt(some, spec, by) {
   const near = /^\.{1,2}(?:\/|$)/.test(spec);
   if (!near && !/^[@~#$]\w*\//.test(spec)) return [];
   const is = (file, named) => (near ? file === named : `/${file}`.endsWith(`/${named}`));
   for (const named of near ? [path.posix.join(path.posix.dirname(by), spec)] : [spec.slice(1), spec.replace(/^[^/]*\//, '')]) {
-    for (const same of [(file) => is(file, named), (file) => is(endless(file), endless(named)), (file) => path.posix.basename(endless(file)) === 'index' && is(path.posix.dirname(file), named)]) {
-      const there = some.filter(same);
+    const last = path.posix.basename(endless(named));
+    for (const [name, same] of [[last, (file) => is(file, named)], [last, (file) => is(endless(file), endless(named))], ['index', (file) => path.posix.basename(endless(file)) === 'index' && is(path.posix.dirname(file), named)]]) {
+      const there = byName(some, name).filter(same);
       if (there.length > 0) return there;
     }
   }
@@ -119,10 +130,9 @@ function filesAt(some, spec, by) {
 function filesOf(some, spec, by) {
   const there = filesAt(some, spec, by);
   if (there.length > 0) return there;
-  const bare = (file) => path.posix.basename(file).replace(/\.\w+$/, '');
   const last = path.posix.basename(path.posix.join(path.posix.dirname(by), spec)).replace(/^[@~#]/, '');
-  const names = [last, bare(last)];
-  return some.filter((file) => names.includes(bare(file)) || (bare(file) === 'index' && file.split('/').some((folder) => names.includes(folder))));
+  const names = [last, last.replace(/\.\w+$/, '')];
+  return byName(some, ...names, 'index').filter((file) => names.includes(bareName(file)) || (bareName(file) === 'index' && file.split('/').some((folder) => names.includes(folder))));
 }
 
 /** The paths in what a `package.json` says that it hands on under a path of it, `''` for itself: one, each under a condition, or `./src/*.js` for any. */
@@ -141,7 +151,6 @@ const handedOn = (said, rest) => {
 const HELPS = /(?:^|[/._-])(?:tests?|specs?|e2e|setup|support|helpers?|fixtures?|mocks?|stubs?|fakes?|harness)(?=[/._A-Z-]|$)|(?:Tests?|Specs?|Helpers?|Fixtures?|Mocks?|Stubs?|Fakes?|Harness)(?=[/._A-Z-]|$)/;
 /** Where git looks for what the files of a tree take of each other: in those that `holdsTests` knows by their ending. */
 const SCRIPTS = ['js', 'cjs', 'mjs', 'jsx', 'ts', 'cts', 'mts', 'tsx', 'svelte', 'vue', 'astro'].map((end) => `:(icase)*.${end}`);
-const bareName = (file) => path.posix.basename(file).replace(/\.\w+$/, '');
 
 /** Reads the states of an item's tree through `git` and `at` of `codeOver` (run-test-changes.cjs): `files` are those the item changed, `every` the test files among them. */
 function statesOver({ at, git, files, every }) {
```
