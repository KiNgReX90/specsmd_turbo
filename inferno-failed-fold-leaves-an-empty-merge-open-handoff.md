# Handoff: a fold over an index another git process holds leaves an empty merge open with git 2.43, and the commit that git and the flow then ask for drops what the base changed

Row 0en. Met on the first host on 2026-12-25, in the flow's own suite on the tip `12ef5060`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

Another git process holds the tree's `index.lock` while the flow folds the base in, an editor's or a second session's, or one killed over it. git 2.43 then says "error: Unable to write index. Automatic merge failed; fix conflicts and then commit the result." It leaves `MERGE_HEAD` behind, no conflicted file, and an index and a tree equal to HEAD. git 2.47 leaves nothing.

1. `foldBase` (`S/run-gate.cjs:97`) and `foldInto` (`S/run-ship.cjs:91`) refuse and leave that merge open. "Run the step again" then meets "You have not concluded your merge (MERGE_HEAD exists). Please, commit your changes before you merge."
2. `refuseOpenFold` (`S/run-prove-fold.cjs:28`) says of the same state "resolve it so both sides' goals survive, commit it".
3. A session that does what both say commits a merge that holds nothing of the base. git counts the base as merged from then on, so no later fold brings its changes back, and the branch takes them out of the base when it lands. No conflict shows it.

## Evidence

- A repository of two commits a side with `.git/index.lock` in place, 2026-12-25 23:05Z. Alpha, git 2.43.0: the words above, exit 1, `MERGE_HEAD` there, `git status` empty. `git commit --no-edit` then exits 0, and the file the other side had changed reads as before that change. Merged back into that other side, it takes the change out there too, with exit 0 and no conflict. Delta, git 2.47.3: "fatal: Unable to write index.", exit 128, no `MERGE_HEAD`.
- The test below on the tip with git 2.43.0: red for both steps, "ship leaves a merge open that holds nothing of main", "gate leaves a merge open that holds nothing of main".
- `run-ship.test.cjs:44`, "a fold git refuses with no conflicted file prints what git said", is red on 2.43.0: it looks for `index.lock` in git's second line, and this git says one line that does not name it.
- It has not cost the first host anything yet. Of its 2,263 merges, 16 kept only their first side, and no line the other side added is missing from them but the two claim lines of one ledger entry.

## How to fix

1. Both folds look at `MERGE_HEAD` before their merge. When it fails with no conflicted file, a merge that this call opened and of which nothing stands in the index is forgotten with `git merge --quit`, which works while the index is held. A merge somebody else left open is not touched, and neither is one whose content is staged, as after a commit hook that refused.
2. `refuseOpenFold` names that state where a session made it by hand, with the way out first. A merge somebody resolved to their own side in every file looks the same, so the line keeps that way open.

Tried on a scratch copy with git 2.43.0. Green: `run-ship` (17 tests with the two below), `run-ship-rerun` (13), `run-record-fold` (8), `run-item-prove-order` (12), `run-fold-hand` (14). The rest of the suite did not run with it.

**One pin takes the new words:** `run-integrate-ledger.test.cjs:118`. Its fixture leaves a merge open that changes nothing, which is this state, and the test holds the old sentence literally. What it proves stays: nothing was completed, the proofs are kept, and the printed call lands the item.

```diff
--- a/S/run-dirt.cjs
+++ b/S/run-dirt.cjs
@@ -79,4 +79,19 @@
   throw new RunError(`${lead}: ${named}. ${advice}`, 'DIRTY');
 }
 
-module.exports = { dirtyFiles, foldBlockers, reads, refuseDirt, scopeOf };
+/** The commit a merge left open in `tree` would bring in, or null. */
+const openMerge = (tree) => lib.git(tree, ['rev-parse', '--verify', '--quiet', 'MERGE_HEAD'], { tolerate: true });
+
+/** Whether nothing of an open merge stands in the index: a commit there records the other side as merged and none of its content. */
+const holdsNothing = (tree) => lib.git(tree, ['diff', '--cached', '--quiet', 'HEAD'], { tolerate: true }) !== null;
+
+/**
+ * Forget a merge the caller's own `git merge` opened and could not write, where `before` was open before it. Over an
+ * index another git process holds, git 2.43 leaves the merge open beside an index that equals HEAD and says to commit it.
+ */
+function forgetUnwritten(tree, before) {
+  const open = openMerge(tree);
+  if (open && open !== before && holdsNothing(tree)) lib.git(tree, ['merge', '--quit'], { tolerate: true });
+}
+
+module.exports = { dirtyFiles, foldBlockers, forgetUnwritten, holdsNothing, openMerge, reads, refuseDirt, scopeOf };
--- a/S/run-gate.cjs
+++ b/S/run-gate.cjs
@@ -19,7 +19,7 @@
 const { mergeSlot } = require('./run-config-gates.cjs');
 const { lanesSince, startLanesOnly, startOneLane } = require('./run-lanes-only.cjs');
 const supersede = require('./run-supersede.cjs');
-const { foldBlockers, refuseDirt, scopeOf } = require('./run-dirt.cjs');
+const { foldBlockers, forgetUnwritten, openMerge, refuseDirt, scopeOf } = require('./run-dirt.cjs');
 const { withMarks } = require('./run-gate-marks.cjs');
 const { nameDirt } = require('./state-halt-notes.cjs');
 const { runChecks } = require('./run-check-groups.cjs');
@@ -94,9 +94,11 @@
   const moves = (ref) => lib.git(tree, ['merge-base', '--is-ancestor', ref, 'HEAD'], { tolerate: true }) === null;
   if (!beside && refs.some(moves)) busy.refuseFold(tree, base);
   for (const ref of refs) {
+    const open = openMerge(tree);
     if (lib.git(tree, ['merge', '--no-edit', ref], { tolerate: true }) === null) {
       const conflicts = lib.gitLines(tree, ['-c', 'core.quotePath=false', 'diff', '--name-only', '--diff-filter=U'], { tolerate: true });
       if (conflicts.length === 0) {
+        forgetUnwritten(tree, open);
         refuseDirt(foldBlockers(tree, ref), `refusing to fold ${ref} into ${branch} over uncommitted files git will not merge across (one its commits change, or a staged one)`,
           'Commit or discard them, or wait until the work that writes them is committed, then run the step again.');
         throw new RunError(`merging ${ref} into ${branch} failed with no conflicted file; run git merge ${ref} in ${tree} to see why, ` +
--- a/S/run-ship.cjs
+++ b/S/run-ship.cjs
@@ -46,6 +46,7 @@
 const { baseRefs } = require('./run-intent-fold.cjs');
 const { intentOf, worktreeEntries } = require('./run-worktrees.cjs');
 const { answerFold, beforeFold } = require('./run-ship-runs.cjs');
+const { forgetUnwritten, openMerge } = require('./run-dirt.cjs');
 const { intermittentHeld } = require('./run-lanes.cjs');
 const { shipExceptions } = require('./run-lanes-intermittent.cjs');
 const { shipReruns } = require('./run-gate-rerun.cjs');
@@ -90,9 +91,11 @@
 /** Merge `ref` into the tree: null once it is in, else the files in conflict and what git said, whole, since the files it names follow its first line. */
 function foldInto(tree, ref) {
   // Git prints every file it merged, or could not, before it closes the merge: cut off there, it leaves a finished merge open.
+  const open = openMerge(tree);
   const run = spawnSync('git', ['merge', '--no-edit', ref], { cwd: tree, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
   if (run.status === 0) return null;
   const conflicts = lib.gitLines(tree, ['diff', '--name-only', '--diff-filter=U'], { tolerate: true });
+  if (conflicts.length === 0) forgetUnwritten(tree, open);
   return { ref, conflicts, said: (run.stderr || run.stdout || String(run.error || '')).trim().split('\n') };
 }
 
--- a/S/run-prove-fold.cjs
+++ b/S/run-prove-fold.cjs
@@ -14,6 +14,7 @@
 
 const lib = require('./run-lib.cjs');
 const { autoMerge } = require('./run-fold.cjs');
+const { holdsNothing } = require('./run-dirt.cjs');
 
 /** The paths a line names before it counts the rest. */
 const SHOWN = 10;
@@ -30,7 +31,9 @@
   const unmerged = [...new Set(lib.gitLines(tree, ['-c', 'core.quotePath=false', 'diff', '--name-only', '--diff-filter=U']))];
   if (!merging && unmerged.length === 0) return;
   throw new lib.RunError(`${merging ? `the fold of ${lib.git(tree, ['rev-parse', '--short', merging])}` : 'a merge'} is open in this tree` +
-    `${unmerged.length > 0 ? `, unmerged in ${shown(unmerged)}` : ''}, so ${so}: resolve it so both sides' goals survive, commit it, then ${again}`, 'TREE_BUSY');
+    `${unmerged.length > 0 ? `, unmerged in ${shown(unmerged)}` : ''}, so ${so}: ${merging && unmerged.length === 0 && holdsNothing(tree)
+      ? 'nothing of it stands in the index, and a commit records it as merged all the same. Run git merge --quit and fold again, or, where you chose your own side of every change, commit it'
+      : 'resolve it so both sides\' goals survive, commit it'}, then ${again}`, 'TREE_BUSY');
 }
 
 /**
```

The test, for `run-ship.test.cjs`, red on git 2.43.0 without the change:

```js
for (const step of [["ship", "alpha"], ["gate"]]) {
  test(`a fold ${step[0]} cannot write, over an index another git holds, leaves no merge open, and the next one brings main in`, () => {
    const fixture = repo();
    const { tree } = closed(fixture);
    assert.equal(run(fixture, ["gate", "--tree", tree]).code, 0);
    write(fixture.root, "docs/b.md", "main moved\n");
    git(fixture.root, ["commit", "-qam", "main moved"]);
    git(fixture.root, ["push", "-q", "origin", "main"]);
    const lock = path.resolve(tree, git(tree, ["rev-parse", "--git-path", "index.lock"]).trim());
    write(path.dirname(lock), "index.lock", "");
    const refused = run(fixture, [...step, "--tree", tree]);
    assert.equal(refused.code, 2, refused.out + refused.err);
    assert.match(refused.out + refused.err, /failed with no conflicted file/);
    const open = path.resolve(tree, git(tree, ["rev-parse", "--git-path", "MERGE_HEAD"]).trim());
    assert.equal(fs.existsSync(open), false, `${step[0]} leaves a merge open that holds nothing of main`);
    fs.rmSync(lock);
    run(fixture, ["gate", "--tree", tree]);
    assert.equal(git(tree, ["show", "HEAD:docs/b.md"]).trim(), "main moved");
  });
}
```

`run-ship.test.cjs:44` must read the same on every git. The first host makes the refused fold with an open merge in place of a held index, since every git says that one in the same two lines: `git(tree, ["update-ref", "MERGE_HEAD", "main"])`, the pattern `/MERGE_HEAD/` for `said[1]`, and `update-ref -d MERGE_HEAD` before the real conflict. All its other assertions stand, and it is red when only git's first line is printed.
