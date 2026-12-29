# Handoff: an answer for a test put back is weighed against half the tree, never ends on a real suite, and is refused for steps that only may stand there

Row 0gi, read and measured at this branch's `06d960a5`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`. It is the item of rows 0fg, 0fr, 0ga and 0gg. **0gg is built as its handoff says, and it does not free the item it was written for.** The suite it was tried on was an invented one, small and with no two files of one name.

## What is wrong

Five things, one behind the other. Each showed only once the one before it was out of the way.

1. **An import is found by its last name, in any folder.** `filesOf` in `S/run-test-states.cjs` takes every tracked file whose bare name is that of the import. `./inventory` in a test is then also `promo/.../inventory.json`. A package goes the same way: `svelte/server` was read as `scripts/tester/stubs/server.mjs`.
2. **What a skipped test runs is followed by bare words.** `walkOver` in `S/run-test-under.cjs` adds each word a step says to every file it has open, and to every file the item changed. The test put back then "runs" half the tree, and nearly all of that counts as run by it alone.
3. **What may be a lost step is refused as if it is one.** 0gg's handoff refuses a step that stands under the skip "in its own words or in what they mean". The build refuses a step that shares a part with it too, or that holds a name whose value does not show. On a harness that every test drives, that is nearly each test.
4. **A step counts as lost while the test in its place still says it**, itself or through a function it calls. The test put back is also asked for its own steps, in states where it stood under that same skip.
5. **`readsOf` walks again for every test that is told.**

## Evidence

The first host, item `rtc-the-answering-cases-are-repaired`, 29 December 2026, read at its head `43eac3886` with its real commits: 390 tests that ran in the item's files, 542 once 38 paths more are granted to it. The host's own checks were left out of these runs.

| What was changed | What came of it |
| --- | --- |
| Nothing (`06d960a5`) | Without an answer: held, 8 tests told as gone. With the printed call: `not answered: its files are too large to judge`. The weight had passed 25 million (`MOST` in `S/run-test-steps.cjs`). Six JSON files under `promo/` were 10.2 of the 11.0 million counted when it stopped |
| Nothing, and no limit | Not ended after 11 CPU minutes at 4.4 GB. 187,417 names over 104 files |
| Imports by their path | The same 8 tests, field for field. The weight goes from 12.1 to 4.3 million. The read with the answer does not end: stopped after 443 s at 2.5 GB. The test put back "runs" 21,013 steps in 624 files, 20,989 of them as the only one |
| And what the base's own test runs in the same words paired off first | It ends, in 118 s at 1.3 GB. Of the test's own 35 steps 8 are new. 27 of the first 44 tests are refused, falsely as far as they were read |
| And refused only for the very words or what they mean | 28 of 542 tests are still refused, and all 28 are false: read one by one, 76 pairs of a test and a step. 30 the test still does, itself or through a function. 30 come from the package `svelte/server`. 12 are the test put back itself. 4 are a bare `new Set()` |
| And the other points below, 8 apart | 0 refused. 57 s at 1.1 GB for the 390 tests, 81 s at 1.4 GB for the 542. **Seven mutes, put in one at a time, all stay held with the answer given, each on the very test that was changed.** All seven were held on the diff for point 1 as it stands below |

**From start to end.** With all points in, `verify-item` exits 0 on the item, with the 38 paths granted and the answer weighed: 0 of 537 tests refused, in 3 minutes 55 seconds and 1.5 GB at the end of the reading. No further hold of the flow stands behind these.

**One thing is still wrong in that run.** The answered line named 146 tests: the 14 that are gone, and 132 that run on under their own title and of which a step was read as come back. Both readers would get all 146, and nothing says which 14 they have to compare.

## How to fix

1. **An import is the file at its path.** `./x` and `../x` are the file there, with its ending, with another one, or the index of that folder. A name for a folder (`$lib/x`, `@/x`, `~/x`) is the file whose path ends so. Only where no file stands there does the bare name count, as now. A package, one that a `package.json` of the tree names, names no file of the tree. The diff below does this.
2. **Names are followed only to where they lead.** What a step under the skip runs is a name that its own file gives, or that the file takes of another by an import, and so on from there. A name that no file on that way gives leads nowhere.
3. **Two grades, and nothing silent.**
   - **Refused**, whatever the answer says: a lost step that stands under that very skip in its very words, or in what they mean where the value of each name in it shows, and that the base's own test does not say there as often. A text in parts, by a name with one value, in a list or in a loop over values that show counts as those values. So does a lost row of a table.
   - **Told**, and not refused: a step there that only may be the lost one. It shares a part of its text, or it holds a name whose value does not show, or it is said on another page or object. It goes into the answer as `may`, and `verify-item` and both readers get it.
   - Such lines are told **by their place and not by test**: `may stand under that skip at <file>:<line>: <step there>, for <n> tests told as gone: <titles>`. Told by test they gave 104 lines on the first host, and 71 of those named the same two places. A reader reads such a list no more.
   - A step with no value and no name of the project in it, such as `new Set()`, is no trace of anything: neither refused nor told.
4. **A step is lost only if what stands in the place of its test says it no more**, itself or through a function it surely calls. Where it is still said, it is lost only behind a **new** condition, loop or early end, one that it did not stand behind before.
5. **The test put back is not asked for the steps it had in a state where it stood under that same skip already.** In a state where it ran it is asked like any other.
6. **What the base's own test runs in the same words, as often, is paired off before anything is asked.**
7. **`readsOf` follows names as in 2**, and reads each test and each function once.
8. **The readers get what they have to compare, and that first.** The tests that are gone, each by name, under a line that says to compare them. A test that runs on under its own title is told only where a step of it is lost by point 4, and then by that step. The rest of them is one number, and it stands in the proof alone. On the first host that has to give 14 tests to compare, and not 146.
   - **Each of them can be found.** 8 of those 14 print as `a test with no plain title` and nothing more (`goneLine` in `S/run-test-put-back.cjs`, `titled` in `S/run-test-answer.cjs`), so a reader has no way to them. Every test that is gone is printed with its file, its line and the commit it stood in, and one with no plain title also with its title as the code writes it. The line and the commit are only for the reader: they are no part of what a kept answer is held against, or a line that moves would ask for the answer again.
9. **What fails in the read says what failed.** The `catch` in `read` of `S/run-test-went.cjs` (line 450 at `06d960a5`) turns every error into `unread` and drops the error. A fault in the code of the flow is then told as `its files could not be read`. Print the message of the error behind those words, in the held line and in the refusal of an answer. The line stays held as it is now.

The entry of 0gg in `CHANGELOG.md` and the call's help say what is refused and what is told as it is after this row.

**The time.** An answer on a suite of that size (542 tests that ran, 83 changed paths, 624 files in reach by bare words) is given within two minutes and under 1.5 GB. Pin it by a count, not by a clock: the number of files and steps that are read for one answer, on a made tree as below.

## The tests

The rule of point 8: an item with two tests that are gone and thirty that run on beside a shared harness prints the two, and the thirty as a number.

The same rule for a test with no plain title: two such tests of one file that are gone print two lines that differ, each with a line number and a commit where that test really stands. An answer given for them still holds after lines are added above them.

The rule of point 9: a read that throws an error with a message of its own prints that message, and the line stays held.

**Seven mutes, each held with an answer given, and refused at the place where the step stands now:**

1. The last check of a running test moved under the skip, in its own words.
2. The same check, moved into a function that only the skipped test calls.
3. A step of a running test put behind a new condition that is false, and said under the skip.
4. An early `return` in a running test, before steps that are also said under the skip.
5. Half of a running test, a second language, left to the skipped test alone.
6. A step of a harness function put behind a new condition, and said under the skip.
7. The test put back ran in one commit of the item, and goes back under the skip in the next with a step that nothing else does.

**And:**

- Every pin in `run-test-under.test.cjs` and `run-test-answer.test.cjs` that refuses today stays refused, or is told as `may` with its place. Go through them one by one and list in the work item which moved and why. None becomes silent: a pin that moves asserts the new line in the proof and in the print of both readers.
- The false refusals above, each as a small case of its own: a step the test still says itself, one it does through a function, one behind the same condition as before, an import of a package that has the name of a file, the test put back asked for its own steps, a bare `new Set()`.
- **A made tree of the size of the real one**: a harness of about ten functions that every test drives and whose names are common words (`click`, `wait`, `read`, `text`), 40 test files with some 500 tests, 600 files beside them that say the same words, JSON files with the bare names of helpers in other folders, a package import with the name of a tracked file. The answer frees it, within the count of the point above, and each of the seven mutes holds on it.
- An import by its path beside a file of the same bare name elsewhere. One that no file stands at still goes by the bare name.

**Decided, with what was weighed against it:**

- A higher limit: without any limit the read does not end.
- Only the import by its path: it cures the size, and the read with the answer still does not end.
- To keep refusing what only may stand there: on a shared harness that is each test, and the answer then opens nothing. That is what 0gg was built to end.
- To drop such steps without a word: a mute by a name could pass unseen. So they are told, by place, to both readers.

**Does any check run on less.** One kind of refusal becomes a line that two readers must compare: a step that shares a part with a lost one, or whose value does not show. What still refuses is the step in its own words or in a value that shows, on every test that ran. What is held without an answer does not change.

**What a host does until then.** Nothing: the item waits. It is finished since 26 December 17:10Z, and the ship of its whole intent waits for it.

## The diff for point 1

Tried on the item's commits, and the 22 suites that read tests are green on it: 2,453 tests. A first form took a host's own alias, `@helpers`, for a package, and one test of `run-test-went.test.cjs` was red on it. This one reads the packages from the `package.json` files of the tree.

```diff
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-states.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-states.cjs
@@ -99,8 +99,26 @@
   return made;
 }
 
-/** The files among `some` that `spec` may name in the file `by`: each by the last name in it, whatever its folder, and the index of a folder of that name. */
+/** A path without the ending of a file that code or data stands in. */
+const endless = (file) => file.replace(/\.(?:[cm]?[jt]sx?|svelte|vue|astro|json)$/, '');
+/** The files among `some` that stand at the path which `spec` names in the file `by`, or at the end of one where it begins with a name for a folder, `$lib/cart`: that very file, or else one with another ending, or the index of that folder. */
+function filesAt(some, spec, by) {
+  const near = /^\.{1,2}(?:\/|$)/.test(spec);
+  if (!near && !/^[@~#$]\w*\//.test(spec)) return [];
+  const is = (file, named) => (near ? file === named : `/${file}`.endsWith(`/${named}`));
+  for (const named of near ? [path.posix.join(path.posix.dirname(by), spec)] : [spec.slice(1), spec.replace(/^[^/]*\//, '')].map((one) => one.replace(/^\//, ''))) {
+    for (const same of [(file) => is(file, named), (file) => is(endless(file), endless(named)), (file) => path.posix.basename(endless(file)) === 'index' && is(path.posix.dirname(file), named)]) {
+      const there = some.filter(same);
+      if (there.length > 0) return there;
+    }
+  }
+  return [];
+}
+
+/** The files among `some` that `spec` may name in the file `by`: those at its path, or where none is there each by the last name in it, whatever its folder, and the index of a folder of that name. */
 function filesOf(some, spec, by) {
+  const there = filesAt(some, spec, by);
+  if (there.length > 0) return there;
   const bare = (file) => path.posix.basename(file).replace(/\.\w+$/, '');
   const last = path.posix.basename(path.posix.join(path.posix.dirname(by), spec)).replace(/^[@~#]/, '');
   const names = [last, bare(last)];
@@ -118,7 +136,18 @@
   const load = {};
   // With those the item took out.
   const tracked = () => held(once, 'tracked', () => [...new Set([...git(['ls-files', '-z']).split('\0'), ...files])].filter((file) => holdsTests(file) || file.endsWith('.json')));
-  const filesBy = (spec, by) => held(named, `${by}\n${spec}`, () => filesOf(tracked(), spec, by));
+  /** The packages that a `package.json` of the tree asks for from elsewhere. */
+  const packages = () => held(once, 'packages', () => new Set(tracked().filter((file) => path.posix.basename(file) === 'package.json').flatMap((file) => {
+    try {
+      const { dependencies, devDependencies, peerDependencies, optionalDependencies } = JSON.parse(textAt('', file));
+      return Object.entries({ ...dependencies, ...devDependencies, ...peerDependencies, ...optionalDependencies }).filter(([, from]) => !/^(?:workspace|file|link):/.test(from)).map(([name]) => name);
+    } catch (error) {
+      return [];
+    }
+  })));
+  /** Whether `spec` is a path into a package, `svelte/server`, or one of node's own: that names no file of the tree. */
+  const isPackage = (spec) => spec.startsWith('node:') || packages().has(spec.split('/').slice(0, spec.startsWith('@') ? 2 : 1).join('/'));
+  const filesBy = (spec, by) => held(named, `${by}\n${spec}`, () => (isPackage(spec) ? [] : filesOf(tracked(), spec, by)));
   /** The files of the tree that say the name of `file` as one they take something of, but the test that is named for it, `cart.test.ts` of `cart.ts`. */
   const takersOf = (file) => held(takers, file, () => {
     const last = bareName(file) === 'index' ? path.posix.basename(path.posix.dirname(file)) : bareName(file);
```

## The measuring copy of points 2 to 7, NOT to be applied

This is what the numbers above were measured with. Its part on imports is an older form of the diff above. It has switches in the environment (`REACH=exact`, `LOST=was`, `DIGEST`, `MAYBE`, `LIST`) and prints to the terminal, the flow's suites never ran on it, and it tells `may` by test. Read it for where each point bites, and build the points anew.

```diff
diff -ru tip/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-states.cjs rule11/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-states.cjs
--- tip/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-states.cjs	2026-12-29 13:42:50.000000000 +0000
+++ rule11/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-states.cjs	2026-12-29 15:35:33.972389413 +0000
@@ -99,8 +99,32 @@
   return made;
 }
 
-/** The files among `some` that `spec` may name in the file `by`: each by the last name in it, whatever its folder, and the index of a folder of that name. */
+/** A path without the ending of a file that code or data stands in. */
+const endless = (file) => file.replace(/\.(?:[cm]?[jt]sx?|svelte|vue|astro|json)$/, '');
+/** The files among `some` that stand at the path which `spec` names in the file `by`, or at the end of one where it begins with a name for a folder, `$lib/cart`: that very file, or else one with another ending, or the index of that folder. */
+function filesAt(some, spec, by) {
+  const near = /^\.{1,2}(?:\/|$)/.test(spec);
+  if (!near && !/^[@~#$]\w*\//.test(spec)) return [];
+  const is = (file, named) => (near ? file === named : `/${file}`.endsWith(`/${named}`));
+  for (const named of near ? [path.posix.join(path.posix.dirname(by), spec)] : [spec.slice(1), spec.replace(/^[^/]*\//, '')].map((one) => one.replace(/^\//, ''))) {
+    for (const same of [(file) => is(file, named), (file) => is(endless(file), endless(named)), (file) => path.posix.basename(endless(file)) === 'index' && is(path.posix.dirname(file), named)]) {
+      const there = some.filter(same);
+      if (there.length > 0) return there;
+    }
+  }
+  return [];
+}
+
+/** The files among `some` that `spec` may name in the file `by`: those at its path, or where none is there each by the last name in it, whatever its folder, and the index of a folder of that name. */
 function filesOf(some, spec, by) {
+  const there = filesAt(some, spec, by);
+if (there.length > 0) return there;
+  if (/^\.{1,2}(?:\/|$)/.test(spec)) return /^(?:near|exact)$/.test(process.env.REACH || '') ? [] : bareOnes(some, spec, by);
+  if (!/^[~#$]|^@\//.test(spec)) return some.filter((file) => endless(file) === endless(spec));
+  return bareOnes(some, spec, by);
+}
+/** Those that go by the last name in `spec` alone. */
+function bareOnes(some, spec, by) {
   const bare = (file) => path.posix.basename(file).replace(/\.\w+$/, '');
   const last = path.posix.basename(path.posix.join(path.posix.dirname(by), spec)).replace(/^[@~#]/, '');
   const names = [last, bare(last)];
@@ -120,15 +144,26 @@
   const tracked = () => held(once, 'tracked', () => [...new Set([...git(['ls-files', '-z']).split('\0'), ...files])].filter((file) => holdsTests(file) || file.endsWith('.json')));
   const filesBy = (spec, by) => held(named, `${by}\n${spec}`, () => filesOf(tracked(), spec, by));
   /** The files of the tree that say the name of `file` as one they take something of, but the test that is named for it, `cart.test.ts` of `cart.ts`. */
-  const takersOf = (file) => held(takers, file, () => {
-    const last = bareName(file) === 'index' ? path.posix.basename(path.posix.dirname(file)) : bareName(file);
+  const CODE = ['js', 'mjs', 'cjs', 'jsx', 'ts', 'mts', 'cts', 'tsx', 'svelte', 'vue', 'astro'].map((end) => `*.${end}`);
+  /** The files that say a text which ends as a path does, by the last name in it, with its ending and without. */
+  const sayers = () => held(once, 'paths', () => {
+    const by = new Map();
     let said = '';
     try {
-      said = git(['grep', '--cached', '--no-color', '--full-name', '-l', '-z', '-I', '-E', '-e', `['"][^'"]*[/@~#]${last.replace(/[^\w-]/g, '.')}(\\.[a-z]+)?['"]`]);
+      said = git(['grep', '--cached', '--no-color', '--full-name', '-z', '-I', '-o', '-E', '-e', `['"][^'"]*[/@~#][^'"/@~#]+['"]`, '--', ...CODE]);
     } catch (error) {
-      // No file says it.
+      // No file says one.
+    }
+    for (const line of said.split('\n')) {
+      const at = line.indexOf('\0');
+      const name = at < 0 ? null : /[^/@~#]+$/.exec(line.slice(at + 1, -1))?.[0];
+      if (name) for (const each of new Set([name, name.replace(/\.[a-z]+$/, '')])) held(by, each, () => new Set()).add(line.slice(0, at));
     }
-    return said.split('\0').filter((each) => each !== file && holdsTests(each) && bareName(each).replace(/[-_.](?:test|spec)$/, '') !== last);
+    return by;
+  });
+  const takersOf = (file) => held(takers, file, () => {
+    const last = bareName(file) === 'index' ? path.posix.basename(path.posix.dirname(file)) : bareName(file);
+    return [...(sayers().get(last) || [])].filter((each) => each !== file && holdsTests(each) && bareName(each).replace(/[-_.](?:test|spec)$/, '') !== last);
   });
   /**
    * Whether `file` is the product's and not there for the tests: its path says nothing of those, and another such file takes something
diff -ru tip/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-under.cjs rule11/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-under.cjs
--- tip/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-under.cjs	2026-12-29 13:42:50.000000000 +0000
+++ rule11/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-under.cjs	2026-12-29 15:35:33.972389413 +0000
@@ -147,13 +147,14 @@
     const gives = (by, name) => ownAt(state, by).has(name) || takesAt(state, by).has(name);
     /** All of a file that is taken as a whole, by what is said of it, or by each name where `every` is set. */
     const widen = (other, every = false) => {
+      if (process.env.REACH === 'exact') return;
       wide.add(other);
       ['', ...(every ? ownAt(state, other).keys() : spoken)].forEach((name) => add(other, name));
     };
     const speak = (by, step) => {
       for (const word of wordsOf(step)) {
         spoken.add(word);
-        [by, ...wide].forEach((each) => add(each, word));
+        if (process.env.REACH === 'exact') { if (gives(by, word)) add(by, word); } else [by, ...wide].forEach((each) => add(each, word));
       }
       // `Object.values(how)` and `how[name]` may be each thing in the file that `how` is the whole of, and `how.land` is one.
       step.said.forEach((token, at) => {
@@ -169,7 +170,7 @@
         for (const other of filesBy(spec, by)) if (gives(other, theirs)) add(other, theirs); else widen(other);
       }
       // `desk.dutch(1)` tells of no file: any that the item changed, or that this one takes something of, may make it.
-      for (const other of own.length + takes.length > 0 || name === '' ? NONE : new Set([by, ...near, ...takenBy(state, by)])) {
+      for (const other of own.length + takes.length > 0 || name === '' || process.env.REACH === 'exact' ? NONE : new Set([by, ...(process.env.REACH === 'near' ? NONE : near), ...takenBy(state, by)])) {
         (makersOf(state, other).get(name) || NONE).forEach((maker) => add(other, maker));
       }
       for (const step of own) {
@@ -177,6 +178,7 @@
         speak(by, step);
       }
     }
+    if (names.size > 3000) process.stderr.write(`walk from ${state.slice(0, 9)}:${file}, ${some.length} steps: ${names.size} names, ${found.length} found, ${wide.size} wide, at ${Math.round(process.uptime())} s\n`);
     return found;
   };
 }
@@ -226,20 +228,20 @@
       // What a group does by itself, and no test of it.
       ...parts.filter(({ from, names, taken }) => within(from) && names.length === 0 && !taken).flatMap((part) => saidBy(read, part)).map((step) => entry(step, file, made, NONE)),
     ];
-    return [...own, ...walk(state, file, own.map(({ runs }) => runs), ran).filter(({ alone }) => alone).map(({ step, file: by, beside }) => entry(step, by, () => false, beside))];
+    return { own, runs: walk(state, file, own.map(({ runs }) => runs), ran).filter(({ alone }) => alone).map((one) => ({ ...one, same: JSON.stringify([one.file, one.step.key, one.step.full, isDone(one.step), one.step.waits]) })), entry };
   };
   /**
    * The place of the first that `tells` of a lost step, by the signs of it that it gives, for which a base has none that tells as much: each
    * stands for one, and one that may not be done for none that surely is.
    */
-  const leftOf = ({ here, theirs }, tells) => {
+  const leftOf = ({ sides }, tells) => {
     const telling = (some) => some.map((each) => ({ each, by: tells(each) })).filter(({ by }) => by !== null).sort((one, two) => two.by.length - one.by.length);
-    const found = telling(here());
-    for (const some of found.length > 0 ? theirs() : NONE) {
-      const free = telling(some).reverse();
+    for (const { here, theirs } of sides()) {
+      const found = telling(here);
+      const free = found.length > 0 ? telling(theirs).reverse() : NONE;
       for (const { each, by } of found) {
         const at = free.findIndex((other) => (other.each.done || !each.done) && by.every((sign) => other.by.includes(sign)));
-        if (at < 0) return each.place();
+        if (at < 0) { globalThis.LAST = { signs: by, by: each.step.key, at: each.place(), against: free.length }; return each.place(); }
         free.splice(at, 1);
       }
     }
@@ -270,15 +272,42 @@
   return ({ surelyRun, sureIn, left }) => {
     const by = held(all, surelyRun, () => {
       const [found, made] = [new Map(), (text) => sureIn(now[0].file, 'texts', text)];
-      return { here: () => held(found, 'here', () => now.flatMap(saidAt(made, surelyRun()))), theirs: () => held(found, 'theirs', () => bases.map((places) => places.flatMap(saidAt(made)))) };
+      /** What stands in one of two alone: what the base's own test runs in the same words, as often, is the base's, and is asked nothing. */
+      const besides = (mine, its) => {
+        const left = new Map();
+        for (const one of its.flatMap(({ runs }) => runs)) held(left, one.same, () => []).push(one);
+        const rest = mine.flatMap(({ runs, entry }) => runs.filter(({ same }) => !left.get(same)?.pop()).map((one) => [one, entry]));
+        const over = its.flatMap(({ runs, entry }) => runs.filter((one) => left.get(one.same)?.includes(one)).map((one) => [one, entry]));
+        return [[mine, rest], [its, over]].map(([side, some]) => {
+          const steps = side.flatMap(({ runs }) => runs).map((one) => one.step);
+          const far = () => ({ far: steps, near: steps });
+          return [...side.flatMap(({ own }) => own), ...some.map(([{ step, file: by, beside }, entry]) => entry(step, by, () => false, beside))].map((each) => ({ ...each, far }));
+        });
+      };
+      return { sides: () => held(found, 'sides', () => {
+        const mine = now.map(saidAt(made, surelyRun()));
+        const all = bases.map((places) => { const [here, theirs] = besides(mine, places.map(saidAt(made))); return { here, theirs }; });
+        process.stderr.write(`sides at ${Math.round(process.uptime())} s: ${all.map(({ here, theirs }) => `${here.length} against ${theirs.length}`).join(', ')}\n`);
+        return all;
+      }) };
     });
     return {
-      whereIs: (step, meant = false) => leftOf(by, ({ text }) => ([meant ? step.full : step.key, step.full].some((each) => text.includes(` ${each} `)) ? NONE : null)),
-      named: (step, names) => names.map((name) => {
+      whereIs: (step, meant = false) => {
+        const asks = process.env.BARE === 'ask' || step.calls?.length > 0 || (step.said || []).some((token) => /^['`\d/]/.test(token));
+        const plain = (step.said || []).every((token) => !/^['`\d/]/.test(token) && (!NAME.test(token) || WORD.test(token) || token in globalThis || /^(?:now|length|size)$/.test(token)));
+        if (!asks || plain || globalThis.PASS?.has(step.key)) return null;
+        const shows = !openIn(step).some((name) => handsIn(step).has(name));
+        return leftOf(by, (each) => ((!meant && each.text.includes(` ${step.key} `)) || (shows && each.text.includes(` ${step.full} `) && !each.open.some((name) => handsIn(each.step).has(name))) ? NONE : null));
+      },
+      whereIs0: (step, meant = false) => leftOf(by, ({ text }) => ([meant ? step.full : step.key, step.full].some((each) => text.includes(` ${each} `)) ? NONE : null)),
+      rowIs: (text) => leftOf(by, (each) => (each.text.includes(` ${text} `) ? NONE : null)),
+      named: () => null,
+      named0: (step, names) => names.map((name) => {
         const tells = step && shared(name) ? mayBe(step, name) : () => true;
         return leftOf(by, (each) => (each.names.has(name) && tells(each) ? NONE : null));
       }).find(Boolean) ?? null,
-      inPart: (step, all, more) => {
+      inPart: () => null,
+      inRow: (step, all, more) => {
         const went = apart(step, all, shared);
         return went.length === 0 ? null : leftOf(by, (each) => toldIn(step, went, each, each.far(), () => left(step, went, more)) ?? hiddenIn(step, went, each.step, hiddenBy(each)));
       },
@@ -291,7 +320,8 @@
   const { fileAt, isProduct } = states;
   const walk = walkOver(states, near);
   /** What the test `one` of a state says and stands behind, `gates`, and what it runs beside the product, as one text. */
-  const readOf = ({ one, state }, gates = one.gates) => {
+  const readOf = (each, gates) => { const reach = process.env.REACH; process.env.REACH = process.env.DIGEST || reach; try { return readOf0(each, gates ?? each.one.gates); } finally { process.env.REACH = reach; } };
+  const readOf0 = ({ one, state }, gates = one.gates) => {
     const steps = [one.head, ...stepsOf(one)];
     return JSON.stringify([one.state, gates, steps.map(({ key }) => key),
       walk(state, one.file, steps).filter(({ file }) => file === one.file || !isProduct(file)).map(({ step: { key }, file }) => [file, key])]);
@@ -303,7 +333,8 @@
     const one = testAt(row) ?? { file: row.file, gates: [], hooks: [], steps: [{ ...saidIn(NONE), said: NONE, gives: NONE, waits: NONE, key: '', full: '' }] };
     const steps = stepsOf(one).filter((step) => !idles(step)).map((step) => withMore(step, tokens));
     const went = [...signsOf({ said: tokens })];
-    return steps.map((step) => viewOf(one).inPart(step, went, { then: steps })).find(Boolean) ?? null;
+    if (globalThis.MAY) return steps.map((step) => viewOf(one).inRow(step, went, { then: steps })).find(Boolean) ?? null;
+    return viewOf(one).rowIs(tokens.join(' '));
   };
   /**
    * What an answer for the skip that stands `now` where the `bases` have it is held against, as `underOver` takes those, with the tests and rows `live` that are gone
@@ -314,14 +345,35 @@
     const under = underOver(states, { walk, shared, apart, sayers }, now, bases);
     const views = new Map();
     const viewOf = (one) => held(views, seen(one, true), () => ({ ...seen(one, true), ...under(seen(one, true)), less: new Map(), under: true }));
+    const start = Date.now(); const refused = []; const LIST = process.env.LIST;
+    const mineAt = fileAt('', now[0].file).tests.filter(({ open }) => now[0].ranges.some(([from, to]) => from <= open && open <= to));
+    let own = 0;
     for (const { one, state } of allRan()) {
-      const back = comesBack({ one, state }, viewOf(one));
-      if (back) return { stands: { ...back, one } };
+      if (process.env.LOST === 'was' && one.file === now[0].file && one.state !== 0 && mineAt.some((each) => each.path === one.path)) { own += 1; continue; }
+      globalThis.PASS = new Set();
+      for (let back = comesBack({ one, state }, viewOf(one)); back && globalThis.PASS.size < 12; back = comesBack({ one, state }, viewOf(one))) {
+        if (globalThis.PASS.has(back.step.key)) break;
+        globalThis.PASS.add(back.step.key); refused.push({ state: state.slice(0, 9), file: one.file, title: one.title, step: back.step.key, place: back.place, why: back.why, under: globalThis.LAST?.by?.slice(0, 200), free: globalThis.LAST?.against });
+      }
     }
-    for (const row of live.filter((each) => each.row !== null)) {
-      const place = rowUnder(row, viewOf);
-      if (place) return { stands: { step: { key: row.path }, place, one: row } };
+    globalThis.PASS = null;
+    process.stderr.write(`own ${own}; asked ${allRan().length} tests: ${refused.length} steps of ${new Set(refused.map((each) => `${each.file} ${each.title}`)).size} tests refused, at ${Math.round(process.uptime())} s\n`);
+    const rows = live.filter((each) => each.row !== null).map((row) => ({ path: row.path.slice(0, 160), place: rowUnder(row, viewOf) })); process.stderr.write(`rows ${rows.length}, refused ${rows.filter(({ place }) => place).length}\n`);
+    const told = [...live.filter((each) => each.row === null).map((each) => ({ one: testAt(each), state: each.state })), ...cameBack(Infinity).map(({ one, state }) => ({ one, state }))];
+    const seenOnce = new Set(); const may = []; const gone = live.map((each) => ({ file: each.file, path: each.path.slice(0, 200), title: testAt(each)?.title ?? null, row: each.row !== null, state: each.state.slice(0, 9) }));
+    globalThis.MAY = true;
+    for (const { one, state } of process.env.MAYBE === 'no' ? [] : told) {
+      const key = `${one.file} ${one.path}`; if (seenOnce.has(key)) continue; seenOnce.add(key);
+      const view = viewOf(one); const back = comesBack({ one, state }, { ...view, whereIs: view.whereIs0, named: view.named0, inPart: view.inRow });
+      may.push({ file: one.file, title: one.title, step: back?.step.key ?? null, place: back?.place ?? null });
     }
+    const mayRows = process.env.MAYBE === 'no' ? [] : live.filter((each) => each.row !== null).map((row) => ({ path: row.path.slice(0, 160), place: rowUnder(row, viewOf) }));
+    globalThis.MAY = false;
+    process.stderr.write(`told ${told.length + rows.length}, of ${seenOnce.size + rows.length} tests or rows; ${may.filter(({ place }) => place).length + mayRows.filter(({ place }) => place).length} may stand there, at ${Math.round(process.uptime())} s\n`);
+    require('fs').writeFileSync(LIST, JSON.stringify({ gone, refused, rows, may, mayRows }, null, 1));
+    if (refused.length > 0) return { stands: { step: { key: refused[0].step }, place: refused[0].place, one: { title: refused[0].title } } };
+    const row = rows.find(({ place }) => place); if (row) return { stands: { step: { key: row.path }, place: row.place, one: { title: null, path: row.path } } };
+    process.stderr.write(`free of the rule at ${Math.round(process.uptime())} s\n`);
     const came = cameBack(Infinity);
     const [{ file, ranges }] = now;
     // What stands before the test put back is no part of it: another test there may change.
diff -ru tip/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-went.cjs rule11/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-went.cjs
--- tip/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-went.cjs	2026-12-29 13:42:50.000000000 +0000
+++ rule11/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-went.cjs	2026-12-29 15:35:33.995388987 +0000
@@ -169,7 +169,7 @@
     const isBehind = (gates, hooks) => noMore(gates, gone.gates, still) && hooks.every(({ key }) => indexAt(from).has(key) || gone.hooks.some((hook) => hook.key === key));
     /** Whether `one` stands behind nothing that `gone` did not stand behind, and each hook around it did what it does before. */
     const [isOff, stands] = [(one) => strict && one.state >= OFF, (one) => held(sure, kindOf(one), () => isBehind(one.gates, one.hooks))];
-    const runs = (one) => !isOff(one) && stands(one);
+    const runs = (one) => (strict ? one.state === 0 : stands(one));
     /** Whether that is so but for a loop over a table that is written out in its file, or such a table that nothing asks for. */
     const loops = (one) => held(looped, kindOf(one), () => !stands(one) && besideTables(one.gates) !== null && isBehind(besideTables(one.gates), one.hooks));
     /** How many tests of the file do `step` in a state, behind no more than it waited for. */
@@ -319,23 +319,43 @@
    * The same where `view` reads one skip alone (run-test-under.cjs): what may be done no more, though no line tells where it went, is looked for
    * there, beside what surely is done still, and is nothing where it does not stand there.
    */
+  /** The waits `now` without what only stands in the file since: a function that lost its name, `async function {`, and an import; but all of them where `test` is no more what it was. */
+  const bare = (now, was) => (was.filter((each) => /^(?:test|it|describe) from /.test(each)).every((each) => now.includes(each)) ? now.filter((each) => was.includes(each) || (endsIn(each) && !(/^try \{/.test(each) && was.some((other) => /^try \{/.test(other))))) : now);
+  /** Whether a wait is a head, `if (...) {`, or may end the test, `return`, and no function's definition. */
+  const endsIn = (each) => !/^(?:export )?(?:async )?function\b|^(?:export )?(?:const|let|var) [\w$]+ = (?:async )?(?:\( .*? \)|[\w$]+) =>/.test(each) && (/[({]$/.test(each) || /\b(?:return|skip|todo|exit)\b/.test(each));
+  /** The names that what is in the place of the test `one` of `state` says, and that what those name says in turn, behind no more than `one` stood behind when it said them; and by `keys` the steps of all that. */
+  const asWas = ({ one, state }, view) => held(held(held(once, 'was', () => new Map()), view, () => new Map()), `${state} ${one.file} ${one.open}`, () => {
+    const waited = stepsOf(one).filter(({ waits }) => waits.length > 0);
+    const now = heirsOf(one).filter((other) => view.runs(other)).flatMap(stepsOf).filter((each) => each.waits.length > 0 && waited.some((was) => noMore(bare(each.waits, was.waits), was.waits, heldAt(state, one.file), askedIn(each))));
+    const names = new Set(now.flatMap(wordsOf)); const steps = [...now];
+    const seenAt = new Set(); const open = [...names].map((name) => [one.file, name]);
+    while (open.length > 0) {
+      const [by, name] = open.pop(); if (seenAt.has(`${by}\n${name}`)) continue; seenAt.add(`${by}\n${name}`); names.add(name);
+      for (const { spec, own } of takesAt('', by).get(name) || []) for (const other of filesBy(spec, by)) open.push([other, own]);
+      for (const step of ownAt('', by).get(name) || []) { if (step.waits.length === 0) steps.push(step); for (const word of wordsOf(step)) open.push([by, word]); }
+    }
+    names.keys = new Set(steps.map(({ key }) => key));
+    return names;
+  });
   const lessUnder = (name, { one, state }, view, away) => {
     const home = { state, file: one.file };
-    const now = view.reached().has(name) ? madeAt('', one.file).get(name) || [] : [];
+    const now = view.reached().has(name) || (process.env.LOST === 'was' && asWas({ one, state }, view).has(name)) ? madeAt('', one.file).get(name) || [] : [];
     const { inner, gone, other, turned } = madeFrom(state, one.file, name, now);
     const over = givenOver(...[state, ''].map((each) => ownAt(each, one.file).get('') || NONE), name);
-    const lost = over ? inner : [...gone, ...(turned ? inner.filter((step) => !gone.includes(step) && !sureOf(step)) : [])];
+    const lost = over ? inner : [...gone, ...(turned && process.env.LOST !== 'was' ? inner.filter((step) => !gone.includes(step) && !sureOf(step)) : [])];
     for (const step of lost) {
       const rest = over ? [] : now.filter((each) => each.key !== step.key && (!turned || sureOf(each)));
+      if (process.env.LOST === 'was' && now.some((each) => each.key === step.key && noMore(bare(each.waits, step.waits), step.waits, heldAt(state, one.file), askedIn(each, true), true))) continue;
+      if (process.env.LOST === 'was' && asWas({ one, state }, view).keys.has(step.key) && stepsOf(one).some((each) => each.waits.length > 0 && wordsOf(each).includes(name))) continue;
       const place = view.times('', step) === 0 && placeOf(step, [...inner], rest.length > 0 ? [rest] : [], view, home, away);
-      if (place) return { step, place };
+      if (place) return { step, place, why: 'lost' };
     }
-    for (const step of other) {
+    for (const step of process.env.LOST === 'was' ? [] : other) {
       const place = elseOf(step, inner, [now], view, home);
-      if (place) return { step, place };
+      if (place) return { step, place, why: 'else' };
     }
     const place = inner.length === 0 && sourceAt(state, one.file, name) !== sourceAt('', one.file, name) ? view.named(null, [name]) : null;
-    return place && { step: { key: name }, place };
+    return place && { step: { key: name }, place, why: 'source' };
   };
   /** What a function by `name`, as the file of the test `one` of `state` names it, does no more where that came back, as `comesBack` gives it. */
   const lessBy = (name, { one, state }, view, away) => held(view.less, `${state}:${name}:${away}`, () => {
@@ -370,27 +390,29 @@
     const found = (some, by = nows, then = steps) => some.map((step) => ({ step, place: placeOf(step, then, by, view, home, away) })).find(({ place }) => place);
     /** Whether what is in its place still does a step, and, for `more`, in an object with more in it. */
     const stays = (step, more) => nows.some((now) => now.some((each) => !(more && each.key === step.key) && saysAll(step, each) && standsIn(step, each, state, one.file)));
-    const lost = found(steps.filter((step) => !idles(step) && times('', step) === 0 && !stays(step)));
-    if (lost) return lost;
+    const was = view.under && process.env.LOST === 'was' ? asWas({ one, state }, view).keys : new Set();
+    const still = (step) => view.under && process.env.LOST === 'was' && (stays(step) || (step.waits.length > 0 && was.has(step.key)) || nows.some((now) => now.some((each) => each.key === step.key && noMore(bare(each.waits, step.waits), step.waits, heldAt(state, one.file), askedIn(each, true), true))));
+    const lost = found(steps.filter((step) => !idles(step) && times('', step) === 0 && !stays(step) && !still(step)));
+    if (lost) return { ...lost, why: 'lost' };
     // What stands behind a condition that is another now is not surely done any more.
-    const unsure = turned && found(steps.filter((step) => !sureOf(step)), nows.map((now) => now.filter(sureOf)), [...steps]);
-    if (unsure) return unsure;
-    for (const step of steps.filter((each) => other(each) && !stays(each, true))) {
+    const unsure = turned && found(steps.filter((step) => !sureOf(step) && !still(step)), nows.map((now) => now.filter(sureOf)), [...steps]);
+    if (unsure) return { ...unsure, why: 'unsure' };
+    for (const step of view.under && process.env.LOST === 'was' ? [] : steps.filter((each) => other(each) && !stays(each, true))) {
       const place = elseOf(step, steps, nows, view, home);
-      if (place) return { step, place };
+      if (place) return { step, place, why: 'else' };
     }
     // Where fewer tests do its steps than did, more than half of them back are a test like it that is muted, and one is where the test in its place has it no more.
-    const fewer = steps.filter((step) => times('', step) < times(state, step));
+    const fewer = steps.filter((step) => times('', step) < times(state, step) && !still(step));
     const again = fewer.filter((step) => whereIs(step));
-    if (again.length * 2 > steps.length) return { step: again[0], place: whereIs(again[0]) };
+    if (again.length * 2 > steps.length) return { step: again[0], place: whereIs(again[0]), why: 'again' };
     const others = fewer.length === 0 ? [] : fileAt('', one.file).tests.filter((other) => (other.title === one.title || !ran.stood(other.title)) && carries(other, one));
     const left = others.length > 0 && found(fewer.filter((was) => !stays(was) && !others.some((other) => stepsOf(other).some((step) => step.key === was.key))));
-    if (left) return left;
+    if (left) return { ...left, why: 'left' };
     const open = new Set(steps.flatMap(wordsOf));
     for (const name of open) {
       if (away && shared(name)) continue;
       const less = (view.under ? lessUnder : lessBy)(name, { one, state }, view, away);
-      if (less) return less;
+      if (less) return { ...less, why: `in ${name}: ${less.why}` };
       for (const word of (madeAt(state, one.file).get(name) || []).flatMap(wordsOf)) open.add(word);
     }
     return null;
@@ -454,8 +476,8 @@
   const weighed = weighOver(states, { near, seen, comesBack, allRan, cameBack, shared, apart, sayers, likeOf });
   const weigh = (ask) => {
     // Each test that ran at a commit is held against the skip, with all that it runs there.
-    held(once, 'over', () => readOver([...new Set(ran.every.flatMap((file) => commitsOf(file).map(({ sha }) => sha)))]));
-    return weighed(ask);
+    process.stderr.write(`weight before the answer ${load.weight} at ${Math.round(process.uptime())} s\n`); held(once, 'over', () => readOver([...new Set(ran.every.flatMap((file) => commitsOf(file).map(({ sha }) => sha)))]));
+    try { return weighed(ask); } finally { process.stderr.write(`weight after the answer ${load.weight} at ${Math.round(process.uptime())} s, rss ${Math.round(process.memoryUsage().rss / 1e6)} MB\n`); }
   };
   return Object.assign((gone) => held(told, `${gone.state}:${gone.file}:${gone.call.open}`, () => read(() => judged(gone))), { weigh: (ask) => read(() => weigh(ask)), meant: states.meant });
 }
```
