# Handoff: a merge that brings several tips of the base is read as the fold of one of them, and what the others brought stands outside every item

Row 0gf, at main `9a4f7c39`. Its scripts named here read the same on this branch at `3ba08e73`, on which the diff below applies. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

`foldRanges` asks git which commit of the base the head holds (`S/run-fold.cjs:55-60`):

```js
const tip = lib.git(tree, ['merge-base', at, ref], { tolerate: true });
```

A head can hold several that do not hold each other, and git then prints one of them. The range ends there. What the others brought is read as the run's own work, so `verify-item` puts it outside every item.

A run gets such a head when a branch of its own takes in the base and, by merges of their own, landings the base takes in later. The run merges that branch and folds the base after it. Between those two merges the head holds one tip of the base per merge. `verify-item` reads the window of an item head by head, so those paths stay outside after that fold too.

The start of a range has the same fault (`merge-base <tip> <what stood there>` in `take`). Once every tip is read, the fold behind such a merge would start from one of them and name what the others had brought. An edit made at such a path in that fold's own merge would then read as the base's.

## Evidence

The first host, Delta, intent `a-check-tells-every-product-what-it-found`, 29 December 2026. All times are UTC.

- A branch cut from the run took in main at `0a2c9f1b1`, then the landings `61c8d3956` and `413e1d4b7`, on 28 December from 20:03:59 to 20:04:19. Main took both in later.
- The run merged that branch as `f74bee319` at 01:27:52, and main at `bd4792ecb` as `c9a775c5e` after it.
- `verify-item` of two items ended with exit 2 by 01:32:47: `outside`, "ownership.editable: e2e/agent-answers.spec.ts, ...". No item had touched those paths.
- `git merge-base --all f74bee319 bd4792ecb` prints `0a2c9f1b1`, `413e1d4b7` and `61c8d3956`. Without `--all` it prints the first.
- Read on those commits, 75 of the 519 paths that `f74bee319` changed are in no range. With the change below there are three ranges and none is left out.
- The session worked around it in five minutes, once.

## How to fix

1. **Every tip counts.** `merge-base --all <at> <ref>`, and one range per commit it prints. Each range leaves out what the ones before it hold, as it does between two refs now.
2. **A range starts from all its tip shares with what stood there.** Where that is several commits, the start is the tree their merge writes, one after the other. `heldBefore` does so for a landing that shares two. A base can share as many as an earlier merge brought, so it gets a reader of its own, `heldOfBase`, and the rule for a landing stays as it is.

**The tests**, all in `run-attribution-fold.test.cjs`:

- A merge that brings two tips, and one that brings three, is the fold of each, before the base is folded and after. Red on the tip.
- An edit in such a merge, at a path none of the tips changed, is outside, and it alone. Red on the tip, which names more.
- An edit in the fold behind such a merge, at the paths each tip had brought, is outside. Green on the tip, and red with point 1 alone.
- A path that the item claims and somebody resolved by hand on that branch still asks for the dispatch. Green on the tip, and it must stay so.

**Tried.** With the diff below `run-attribution-fold.test.cjs` gives 20 of 20, `run-fold-rewritten.test.cjs` 4 of 4 and `run-landing.test.cjs` 20 of 20, on git 2.43.0 without a global git config. With this diff and that of row 0ge together, the 92 script suites that read a fold, the session key or a config are green.

**What stays.** `handFolds` names no fold that a side branch finished, as `run-fold-hand.test.cjs` pins. In the case above three files had been resolved by hand on that branch, and no line named them. What still catches such a resolution is the intent review, which reads every byte that differs from the base, and the last test above.

`baseTips` (`S/run-test-put-back.cjs:40`) asks for one tip as well. With several, a skip that another tip brought is not known as the base's until the base itself is folded. Read in the code, met by nobody, and not in the diff.

**Does any check run on less.** One refusal goes: a path that differs only by what another tip of the base brought. Point 2 keeps an edit made there in a later merge refused.

**What a host does until then.** A run takes the base in with one plain merge of it, and never by a branch of its own that took in the base and landings beside each other. Where that merge stands already, one plain merge commit with the same tree is made on the head from before it, and the old head is joined to it:

```sh
T=$(git rev-parse 'HEAD^{tree}')
C=$(git commit-tree "$T" -p <the head before those merges> -p <the base's tip> -m "fold the base")
git reset --soft "$(git commit-tree "$T" -p "$C" -p HEAD -m "join the head from before")"
```

```diff
--- a/S/run-attribution-fold.test.cjs
+++ b/S/run-attribution-fold.test.cjs
@@ -20,7 +20,7 @@ childProcess.spawnSync = (command, args, ...rest) => {
 
 const { fixture, git } = require('./run-attribution-fixture.cjs');
 const { foldReader } = require('./run-fold.cjs');
-const { baseTree, fold, onBase } = require('./run-fold-fixture.cjs');
+const { baseTree, fold, onBase, side } = require('./run-fold-fixture.cjs');
 const { writeFile } = require('./test-write.cjs');
 
 /** Item a, dispatched, accepted and landed, beside an item b that owns b.cjs and m.txt. */
@@ -206,6 +206,74 @@ test('a path two commits of a fast-forwarded base changed in turn is the fold\'s
   outside(f, []);
 });
 
+/**
+ * Item a landed, and then landings `names`, which the base does not hold yet: a branch cut from the intent takes each in by a
+ * merge of its own, the base takes them in after, and the intent merges that branch. Its one merge then brings that many tips
+ * of the base, and none holds another. `edit` runs before that merge is committed.
+ */
+function tipsAhead(t, names, edit = () => {}) {
+  const f = landed(t);
+  f.git('checkout', '-qb', 'ahead');
+  for (const name of names) {
+    side(f, name, [`${name}.txt`, `${name} landed\n`]);
+    fold(f, name);
+  }
+  for (const name of names) onBase(f, 'merge', '-q', '--no-edit', name);
+  f.git('checkout', '-q', 'intent');
+  f.git('merge', '-q', '--no-ff', '--no-commit', 'ahead');
+  edit(f);
+  f.git('commit', '-q', '--no-edit');
+  assert.equal(f.git('merge-base', '--all', 'HEAD', 'main').split('\n').length, names.length);
+  return f;
+}
+
+test('a merge that brings several tips of the base is the fold of each, before the base itself is folded and after', (t) => {
+  for (const names of [['one', 'two'], ['one', 'two', 'three']]) {
+    const f = tipsAhead(t, names);
+    outside(f, []);
+    f.moveBase('m.txt', 'the base went on\n');
+    fold(f);
+    outside(f, []);
+  }
+});
+
+test('an edit in a merge that brings several tips of the base is outside at a path none of them changed', (t) => {
+  outside(tipsAhead(t, ['one', 'two'], (f) => {
+    f.write('other.cjs', 'written in the merge\n');
+    f.git('add', 'other.cjs');
+  }), ['other.cjs']);
+});
+
+test('an edit in the fold behind such a merge is outside at a path that merge had brought, whichever tip did', (t) => {
+  for (const names of [['one', 'two'], ['one', 'two', 'three']]) {
+    const f = tipsAhead(t, names);
+    f.moveBase('last.txt', 'the base went on\n');
+    f.git('merge', '-q', '--no-ff', '--no-commit', 'main');
+    for (const name of names) f.write(`${name}.txt`, 'written in the later merge\n');
+    f.git('add', '-A');
+    f.git('commit', '-q', '--no-edit');
+    outside(f, names.map((name) => `${name}.txt`).sort());
+  }
+});
+
+test('a path the item claims that somebody resolved by hand on that branch still asks for the dispatch', (t) => {
+  const f = landed(t);
+  side(f, 'one', ['one.txt', 'the first landing\n']);
+  side(f, 'two', ['a.cjs', 'module.exports = 3;\n']);
+  f.git('checkout', '-qb', 'ahead');
+  fold(f, 'one');
+  assert.throws(() => fold(f, 'two'));
+  f.write('a.cjs', 'module.exports = 2 + 3;\n');
+  f.git('add', 'a.cjs');
+  f.git('commit', '-q', '--no-edit');
+  for (const name of ['one', 'two']) onBase(f, 'merge', '-q', '--no-edit', name);
+  f.git('checkout', '-q', 'intent');
+  fold(f, '--no-ff', 'ahead');
+  const result = f.verify('a');
+  assert.equal(result.code, 2, result.out);
+  assert.match(result.out, /accepted dispatch bytes changed at a\.cjs/);
+});
+
 test('an edit the merge commit makes to a path the base did not change is outside', (t) => {
   const f = landed(t);
   f.moveBase('m.txt', 'moved on the base\n');
--- a/S/run-fold.cjs
+++ b/S/run-fold.cjs
@@ -4,7 +4,8 @@
  * What a fold of the base brought into an item's window, as verify-item reads it. A fold is the
  * base range HEAD took in since a baseline: from the last base commit the baseline held to the
  * base tip HEAD holds now, merged or fast-forwarded, one range per base ref, however many folds
- * it took, and one per fold of a base rewritten since, read from what HEAD merged. A landing the host
+ * it took, one more for each further tip of the base where a merge brought several that do not hold
+ * each other, and one per fold of a base rewritten since, read from what HEAD merged. A landing the host
  * orders into a run is a fold beside them, one range per merge (run-landing.cjs). In a file the
  * item also changed, a line those ranges added is the base's (`baseLines`), and a path an
  * accepted dispatch recorded that changed since by their change alone is the base's too
@@ -21,7 +22,7 @@ const { spawnSync } = require('child_process');
 
 const lib = require('./run-lib.cjs');
 const { identity } = require('./run-snapshot.cjs');
-const { heldBefore, landingsSince, onLanding, ownMerges, withRange } = require('./run-landing.cjs');
+const { heldBefore, heldOfBase, landingsSince, onLanding, ownMerges, withRange } = require('./run-landing.cjs');
 const { parseAddedLines } = require('./run-test-files.cjs');
 
 const DIFF_FLAGS = ['--full-index', '--no-renames', '--no-color', '--no-ext-diff', '--no-textconv', '-U0'];
@@ -33,13 +34,16 @@ const BATCH_BYTES = 64 * 1024 * 1024;
 
 /**
  * The fold ranges `{ held, tip }` since the baseline at `head`, each a part of the base `at` holds
- * that `head` did not. First per ref of `base`, the base tip `at` holds. Then per two-parent merge
+ * that `head` did not. First per ref of `base`, each base tip `at` holds: asked for one, git names one
+ * of several, and what the others brought would read as the run's own. Then per two-parent merge
  * on `at`'s own line since `head` whose second parent no base ref holds but was the base: every
  * commit it holds beyond a ref has a commit of the same patch on that ref, git's own test, so a
  * base rebased or amended since the fold (`merge` names that merge). Last, oldest first, per merge of
  * a landing (`onLanding`), what it holds beyond its first parent (`landing` names that merge). A range
  * holds no commit `head` or an earlier range holds, so no reader sees a commit twice, and one they
- * cover is dropped. On the base branch itself nothing is a fold.
+ * cover is dropped. It starts from all its tip shares with them (`heldOfBase`): from one of several it would
+ * name what an earlier fold brought, and an edit made there in this fold's merge would read as the base's.
+ * On the base branch itself nothing is a fold.
  */
 function foldRanges(tree, head, base, at = 'HEAD') {
   if (!base || !head || lib.currentBranch(tree) === base) return [];
@@ -47,16 +51,16 @@ function foldRanges(tree, head, base, at = 'HEAD') {
   const refs = [];
   const holds = [head];
   const take = (tip, merge) => {
-    const held = lib.git(tree, ['merge-base', tip, ...holds], { tolerate: true });
+    const held = heldOfBase(tree, tip, holds);
     if (!held || held === tip || (merge && !refs.some((ref) => samePatches(tree, ref, tip)))) return;
     ranges.push(merge ? { held, tip, merge } : { held, tip });
     holds.push(tip);
   };
   for (const ref of [base, `origin/${base}`]) {
-    const tip = lib.git(tree, ['merge-base', at, ref], { tolerate: true });
-    if (!tip) continue;
+    const tips = lib.git(tree, ['merge-base', '--all', at, ref], { tolerate: true });
+    if (!tips) continue;
     refs.push(ref);
-    take(tip);
+    for (const tip of tips.split('\n')) take(tip);
   }
   // An octopus merge, a merge off `at`'s own line, and a second parent a base ref holds are read as above.
   const merges = ownMerges(tree, head, at);
--- a/S/run-landing.cjs
+++ b/S/run-landing.cjs
@@ -75,12 +75,12 @@ const WRITER = 'inferno <inferno@localhost> 0 +0000';
 
 /**
  * `object` as a commit, since an older git (2.43) merges no bare tree: a tree an earlier merge wrote gets one that
- * holds it and stands on no branch. Its bytes are given whole, so no name, clock, signing or encoding of the host
- * reaches them.
+ * holds it and stands on no branch, a child of `parents` where the next merge has to find what it shares with it. Its
+ * bytes are given whole, so no name, clock, signing or encoding of the host reaches them.
  */
-function asCommit(tree, object) {
+function asCommit(tree, object, parents = []) {
   if (lib.git(tree, ['cat-file', '-t', object]) !== 'tree') return object;
-  const input = `tree ${object}\nauthor ${WRITER}\ncommitter ${WRITER}\n\na merged tree\n`;
+  const input = `tree ${object}\n${parents.map((parent) => `parent ${parent}\n`).join('')}author ${WRITER}\ncommitter ${WRITER}\n\na merged tree\n`;
   return spawnSync('git', ['hash-object', '-t', 'commit', '-w', '--stdin'], { cwd: tree, encoding: 'utf8', input }).stdout.trim();
 }
 
@@ -104,7 +104,24 @@ function heldBefore(tree, tip, others) {
   return shared.length === 2 ? mergedTree(tree, ...shared) : null;
 }
 
+/**
+ * What of `tip`, a commit of the base, stood in `others`: the last commit it shares with them, or where an earlier merge
+ * brought several, the tree those make, merged one after the other. One of them alone would name what the others had
+ * brought. Null when git cannot tell.
+ */
+function heldOfBase(tree, tip, others) {
+  const [first, ...rest] = lib.gitLines(tree, ['merge-base', '--all', tip, ...others], { tolerate: true });
+  let held = first || null;
+  let ours = first;
+  for (const [at, next] of rest.entries()) {
+    held = mergedTree(tree, ours, next);
+    if (!held) return null;
+    if (at + 1 < rest.length) ours = asCommit(tree, held, [ours, next]);
+  }
+  return held;
+}
+
 /** `ours` with what a fold changed from `held` to `tip` in it, as a tree, or null with a git too old to answer. */
 const withRange = (tree, ours, { held, tip }) => (ours === held ? tip : mergedTree(tree, ours, tip, held));
 
-module.exports = { ITEM_BRANCH, heldBefore, landedCommits, landingsSince, onLanding, ownMerges, withRange };
+module.exports = { ITEM_BRANCH, heldBefore, heldOfBase, landedCommits, landingsSince, onLanding, ownMerges, withRange };
```
