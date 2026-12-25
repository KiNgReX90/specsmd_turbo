# Handoff: with git 2.43 a run that folded two landings is asked again for what they answered, because `git merge-tree` takes no bare tree there

Row 0em. Met on the first host on 2026-12-25, in the flow's own suite on the tip `12ef5060`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

`mergedTree` (`S/run-landing.cjs:74`) hands git a bare tree in two places. `heldBefore` (`:89`) returns the tree of a merge where a landing shares two ancestors with the run, and that tree becomes `--merge-base`. `withRange` (`:93`) returns a tree, and the next landing takes it as a side. git 2.47 merges both. git 2.43 takes commits only.

1. The landing is then not taken out of what the run is asked. `integrate` asks the run for the cases the landing answered for its own change, so a lane is walked again or a grant is asked for nothing.
2. A tree as a side ends git 2.43 with exit 1 and an empty stdout. `mergedTree` reads exit 1 as a merge with conflicts and returns an empty string, where its comment promises null for a git too old to answer.

Nothing is let through by it: more is asked, never less.

## Evidence

- Omega, git 2.43.0, `npm run test:inferno` on the first host, log closed 2026-12-25 22:33:56Z: `run-landing-cases.test.cjs:103`, "what landings changed and answered is asked of them alone, also once main moved past them, and the run's own answer holds beside theirs", red. Three times red on Alpha, git 2.43.0, the other seven cases green.
- `git merge-tree --write-tree --no-messages --merge-base=<tree> main x`, 2026-12-25 23:11Z. Alpha, git 2.43.0: exit 128, "object ... is a tree, not a commit". Delta, git 2.47.3: exit 0 and the merged tree. With a tree as a side and a base named, 2.47.3 answers too.
- Which version between the two began to take trees was not looked up or run.
- Three of the host's four machines run 2.43.0, read on 2026-12-25. The flow names no lowest git version.

## How to fix

`mergedTree` turns a tree into a commit that holds it before it asks git. `git commit-tree` writes an object on no branch, and every git that has `merge-tree --write-tree` merges two commits. The host runs this change since 2026-12-26 as an edit of the installed file.

```diff
--- a/S/run-landing.cjs
+++ b/S/run-landing.cjs
@@ -70,9 +70,13 @@
 /** Every commit those landings brought, by sha: none of them is an item's, whatever its trailers say. */
 const landedCommits = (tree, from, to) => new Set(landingsSince(tree, from, to).flatMap(({ commits }) => commits));
 
+/** `object` as a commit: git before 2.45 merges no bare tree, so a tree an earlier merge wrote gets a commit that holds it and stands on no branch. */
+const asCommit = (tree, object) => (lib.git(tree, ['cat-file', '-t', object]) === 'tree'
+  ? lib.git(tree, ['-c', 'user.name=inferno', '-c', 'user.email=inferno@localhost', 'commit-tree', '-m', 'a merged tree', object]) : object);
+
 /** The tree git's merge of `ours` and `theirs` writes, a conflict with its markers in it, from the ancestor they share or from `base`; null with a git too old to answer. */
 function mergedTree(tree, ours, theirs, base = null) {
-  const result = spawnSync('git', ['merge-tree', '--write-tree', '--no-messages', ...(base ? [`--merge-base=${base}`] : []), ours, theirs],
+  const result = spawnSync('git', ['merge-tree', '--write-tree', '--no-messages', ...(base ? [`--merge-base=${asCommit(tree, base)}`] : []), asCommit(tree, ours), theirs],
     { cwd: tree, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
   return result.status === 0 || result.status === 1 ? result.stdout.split('\n')[0] : null;
 }
```

The test that pins it stands already, `run-landing-cases.test.cjs:103`: red on git 2.43.0, 8 of 8 green with the change. On 2.47 it is green with and without it, so add one case that is red everywhere: a shim named `git` before the real one on the PATH, as the case "with a git too old to tell" does, that ends with 128 when `merge-tree` is given an object `cat-file -t` calls a tree. Two landings that share two ancestors with the run are then still asked of them alone.

What must not change: with a git that has no `merge-tree --write-tree` the answer stays null, and the run answers for the change itself.
