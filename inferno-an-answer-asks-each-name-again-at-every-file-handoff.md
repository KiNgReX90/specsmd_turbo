# Handoff: an answer for a test put back does not end on the first host, since each name and each path is looked up again every time

Row 0gn, read at this branch's `28fc8e01`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

## What is wrong

1. **One lookup is made anew each time.** `follow` in `S/run-test-followed.cjs:333` calls `targetsOf` with `fields: said`, every name the walk has said so far, for each name that a file takes of another. Where that other file is taken as a whole (`import * as desk`), line 250 asks `sourcesOf` for each of those names. `sourcesOf` goes through every file that hands on others (`export * from`, an index of a folder), and keeps nothing of what it found. The next file taken as a whole asks the same names again, and so does the next walk, of the next test. The line came with `f434e4bf`.
2. **Each path asked goes past every file of the tree.** `filesAt` and `filesOf` (`S/run-test-states.cjs:105-126`) run up to four tests of a pattern over all tracked files for one path. `takersOf` (`:205`) asks them by the thousand, under `takenBy` and `allRan(true)`, for the `helpers` of `S/run-test-weighed.cjs`. It comes before the first walk, so it stands in front of point 1.
3. **The limit sees neither.** `load.weight` counts the texts that are read, and these lookups read no new text. So the read neither ends nor is refused as too large, and the caller gets no word at all.

## Evidence

The first host, item `rtc-the-answering-cases-are-repaired`, `verify-item` with its answer on the real commits, 2026-12-30.

- `28fc8e01`: no verdict after 823 seconds, ended by hand at 700 seconds of processor time and 3.6 GB. Nothing was printed. The rule measured in the handoff of row 0gi took 195 seconds on the same item, on a busier machine.
- A processor profile of that run: 94% of the time stands in that one line. The walk had said about 4,400 names.
- A copy with point 1 mended alone was ended by hand at 356 seconds, still before the first walk: 97% of its time stands in point 2. The tree has 6,860 tracked files, and 18,438 paths of 93,683 pairs of file and path were asked by then.
- One walk takes about 12 seconds there. The read was at the 54th of 166 tests that run on, in the first of the steps that need such a walk.
- The weight stood at 23.4 million where the limit is 40.
- The made trees do not show it. That of `S/run-test-size-fixture.cjs` is large, but its harness is one file and nothing in it hands on another with `export *`. That of `S/run-test-kit-fixture.cjs` has such an index, but six test files, and they take the kit by its names and not as a whole.

## How to fix

1. **Look each name up once.** What gives a name of a file in a state never changes during a read, so `sourcesOf` can keep its answer by state, file and name, for all walks. Keep only what was asked from outside and never what a call inside the recursion found: that one leaves out the files in `seen`, so its answer is a part of the whole one. Asking the names that the other file gives, instead of all that was said, is as good. How is yours to choose.
2. **Look a path for among the files of its last name.** A list of the files by that name, read once for the tree, and the same tests over those alone. The answer keeps the order of the tree's own list.
3. **Whatever is counted, the read ends.** Work that reads no text counts too: a lookup that was not kept, a path that was asked, and a step the walk places. Past the limit the answer is refused with the words that stand there now, that its files are too large to judge. A read that says nothing for a quarter of an hour is the fault here, whatever caused it.
4. **Look for the next one behind these.** Take a processor profile of an answer on the made tree of test 1 below once both are mended, and mend what stands out there in the same way.

Both diffs below were tried by the first host. That of point 2 gives the same answer as the code of now on 2,532 pairs of the real tree, 0 differ, and takes 0.12 seconds for them instead of 10.2. They are a start and no order: they do not hold point 3, and the comments are yours to word.

A copy with both runs on the item at this moment. What it finds is written under "What the first host found" in the pull request. **Read that again before you say that you are done.**

## The tests, each red first

1. A made tree whose harness hands on through an index of a folder, three deep, with `export * from` and `module.exports = { ...require() }`, taken as a whole by forty test files (`import * as desk`), and whose tests and helpers say some 4,000 different names. The answer ends, and the number of lookups stays within a count. Count them, since a clock tells nothing on a busy machine. The count is red on `28fc8e01`.
2. A tree of some 7,000 tracked files, most of them empty and of no use to the tests: the files that a path is held against stay within a count. It is red on `28fc8e01` too.
3. The same answer as before: on the made trees that stand here, `gone`, `may`, `rest`, `refused` and the held lines are to the letter those of `28fc8e01`.
4. Two files that hand on each other (`export *` both ways), asked for one name from either side and in either order: both find it. This is what goes wrong when the inside of the recursion is kept.
5. For `filesOf` and `filesAt`: a file with two endings (`cart.svelte.ts`), an index of a folder, a path of a folder alone, a name for a folder (`$lib/cart`), a name without a file and two files of one name in two folders each give what they give now, in the same order.
6. A read past the limit by lookups alone, with light texts, is refused as too large.

**The seven mutes of row 0gi stay the condition**, each held with an answer given: `git show aeb77360:inferno-an-answer-is-weighed-against-half-the-tree-handoff.md`.

**Does any check run on less.** No. The same names are asked and the same files answer. Only the second time is saved, and the files that could not match.

**What a host does until then.** The item waits. There is no way round it.

## The diff for point 1

```diff
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-followed.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-followed.cjs
@@ -205,7 +205,7 @@
 
 /** Follows names over the `states` of the files of an item, of which `near` hold code beside its test files. What is followed adds to `files` and `steps` of `load`. */
 function followedOver({ load, ownAt, takesAt, wholesAt, filesBy }, near) {
-  const [doors, edges, makers, taken, handed, read] = [new Map(), new Map(), new Map(), new Map(), new Map(), new Set()];
+  const [doors, edges, makers, taken, handed, sources, read] = [new Map(), new Map(), new Map(), new Map(), new Map(), new Map(), new Set()];
   const gives = (state, file, name) => ownAt(state, file).has(name) || (name !== '' && takesAt(state, file).has(name));
   /** What a file does by itself to hand on `name`, `exports.land = () => {}`: that has no name in it. */
   const handedAt = (state, file, name) => heldIn(handed, state, file, () => groupBy(ownAt(state, file).get('') || NONE, (step) => /^(?:module \. )?exports \. ([\w$]+) = /.exec(`${(step.gives || NONE).join(' ')} = ${step.key}`.replace(/^ = /, ''))?.[1] ?? /^(?:module \. )?exports \. ([\w$]+) = /.exec(step.waits[0])?.[1])).get(name) || NONE;
@@ -226,7 +226,9 @@
       ...[...names].filter(([name, { alone }]) => alone && wholesAt(state, file).has(name)).flatMap(([name]) => takenOf(state, file, name).map(({ other }) => other))];
   })])]);
   /** What gives `name` of `file`, each a file and the name it has there: that file, or those it hands on. */
-  const sourcesOf = (state, file, name, seen = new Set()) => {
+  const sourcesOf = (state, file, name, seen) => {
+    // Asked for each name that a walk said so far, at each file taken as a whole: found once.
+    if (!seen) return held(heldIn(sources, state, file, () => new Map()), name, () => sourcesOf(state, file, name, new Set()));
     if (seen.has(file)) return NONE;
     seen.add(file);
     if (gives(state, file, name)) return [[file, name]];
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
