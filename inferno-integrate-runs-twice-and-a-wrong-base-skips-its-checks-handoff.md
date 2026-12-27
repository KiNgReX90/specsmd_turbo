# Handoff: integrate folds a moved base over the checks a session ran ahead, and a wrong base or start skips every scoped check

Row 0fs, at main `09172333`, here the tip. It is the same at `80fe3051`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`. The row holds two defects. The second has to be refused whatever is decided on the first.

## What is wrong

1. **The checks run twice.** A session runs the integrate commands on the commit it is about to land while the reviews are out, so that the landing finds them green. `integrate` then folds the base first, every time (`foldOnce`, `S/run-integrate.cjs`). When the base moved meanwhile, the fold changes what the commands read, their greens no longer count, and all of them run again on the merged tree. No line says so before it happens.
2. **A landing can leave its own changes out.** `integrate` reads which commands are owed from the diff since its base, or since `--since`. Both take any commit. With a commit of the branch itself that diff is empty, every command with a scope is skipped as "no path in scope changed", and the landing goes on. The help calls `--base` "the base branch to fold in" and says nothing of a commit.

## Evidence

- The first host, 27 December 2026, intent `a-product-added-late-to-maintain-is-kept-from-the-next-renewal`. The checks of two items ran ahead on `09e550a2a`: 64 minutes on the test machine, behind 198 minutes in its line, and every one ended 0 at 19:52Z. Main had moved twice by then. The integrate folded it (`753225f6b`), and the same checks were owed again. Every session of this host makes the same pair of runs.
- The same day, intent `the-record-names-a-full-or-read-only-disk-at-start-update-restore-and-attach`. It landed two items at 19:11Z with `--base 02cfd13cc`, the main its branch held, while main stood at `5f3d27f83`. No fold was made. One command ran for a second, and the rest was taken from the greens made ahead. The base it named was a right one, and it folded main right after. The host has since decided to use the option for this no more, until the flow says what it is for.
- The danger, tried in the flow's own fixture with one scoped command that is red on the branch's change:

| Call on the intent's branch | Answer |
| --- | --- |
| `integrate` | exit 2, the command is red |
| `integrate --base <the main the branch holds>` | exit 2, the command is red |
| `integrate --base <the branch's own commit>` | exit 0, `SKIP node a.cjs (no path in scope changed)` |
| `integrate --since HEAD` | exit 0, the same `SKIP` |

## How to fix

**The danger first.** A landing reads all that its branch changed, or it is refused.

1. `--base` takes the configured base, another branch, or a commit the configured base holds. This branch and a commit of its own are refused, before the fold. The diff below does that.
2. `--since` on an intent's branch has the same hole, and the diff does not close it. On the base branch it names the landing of a direct build, which is what it is for (`S/run-since.cjs`). Where a call lands items, the start has to lie before the first dispatch of each.

**The second run.** Whether an item may land on the base its branch holds is the flow's to judge. What each side costs:

- The fold stays: each move of the base between the run ahead and the landing costs the whole run again, above 64 minutes and a place in the line.
- The landing keeps its base: a clash with the base shows at the next fold or at the gate, and not at the item. One thing is not asked any more: a fold that moved a path the item walked makes `integrate` ask for a new walk, and without the fold nobody asks for it at the item. The gate's lane walks that journey.
- What the ship runs again after its own fold, read from this host's config: 27 of its 28 integrate commands are finalize commands too, and the gate holds each to the bytes of the folded tree. The 28th looks for secrets in tracked files, and both sides ran it on their own landing. The case check and the lanes run there as well. An item that landed before the base moved stands on an older base in the same way today.

If a landing may keep its base, two things belong to it. Every integrate command is a finalize command too, or it still runs on the folded tree. And `integrate` takes the base by itself, from the merge base, so that nobody names a commit by hand.

If the fold stays, one line before it would do: how many commits the base moved, and which green commands the fold voids, with their minutes.

What must not change: with no option `integrate` runs each command whose scope the branch touched since the base. On the base branch `--base` with the commit before a direct build, and `--since`, name that landing as they do now.

Tried with the diff below, which holds point 1 of the danger alone. The new test is red at the tip and green with it. Green with it: `run-integrate` 15, `run-integrate-base` 11, `-beside` 21, `-ledger` 5, `-review` 10, `-rerun` 13 and `-session` 11, `run-gate-base` 17, `run-fold-held-beside` 19 and `run-printed-calls` 13. The rest of the suite did not run with it.

```diff
--- a/S/run-integrate-base.test.cjs
+++ b/S/run-integrate-base.test.cjs
@@ -58,6 +58,21 @@ test("after a push --since names the landing, and without it every scoped check
   assert.match(bare.out, /^(PASS|GREEN) \d+s echo scoped/m);
 });
 
+test("a --base of the branch's own is refused, and one the base holds folds nothing and runs the scoped checks", () => {
+  const fixture = repo({ config: BASE });
+  const held = git(fixture.root, ["rev-parse", "main"]).trim();
+  git(fixture.root, ["checkout", "-qb", "intent"]);
+  commit(fixture, "src/a.ts", "export const a = 4;\n");
+  for (const own of [git(fixture.root, ["rev-parse", "HEAD"]).trim(), "HEAD", "intent"]) {
+    const refused = integrate(fixture, "--base", own);
+    assert.equal(refused.code, 1, `${own}: ${refused.out}${refused.err}`);
+    assert.match(refused.out + refused.err, /is no commit of main\. Read against it this branch changed nothing/);
+  }
+  const named = integrate(fixture, "--base", held);
+  assert.equal(named.code, 0, named.out + named.err);
+  assert.match(named.out, /PASS \d+s echo scoped/);
+});
+
 test("--since naming no commit is refused", () => {
   const fixture = repo({ config: BASE });
   commit(fixture, "src/a.ts", "export const a = 4;\n");
--- a/S/run-integrate.cjs
+++ b/S/run-integrate.cjs
@@ -270,8 +270,26 @@ function stillLands(tree, ids, options, config, lands, head) {
   return true;
 }
 
+/**
+ * The base a landing is read against: the configured one, or what `--base` names, a branch or a commit of the configured base.
+ * This branch and a commit of its own are refused: read against them the branch changed nothing, so no scoped check would run.
+ */
+function baseOf(tree, config, options) {
+  const own = resolveBase(config, options.intent, tree);
+  const named = options.base;
+  const told = (...args) => lib.git(tree, args, { tolerate: true });
+  if (!named || named === own || told('rev-parse', '--verify', '--quiet', `${named}^{commit}`) === null) return named || own;
+  const branch = [`refs/heads/${named}`, `refs/remotes/origin/${named}`].some((ref) => told('rev-parse', '--verify', '--quiet', ref) !== null);
+  const held = branch ? named !== lib.currentBranch(tree) : [own, `origin/${own}`].some((ref) => told('merge-base', '--is-ancestor', named, ref) !== null);
+  if (!held) {
+    throw new RunError(`--base ${named} is no commit of ${own}. Read against it this branch changed nothing, so its scoped checks would not run. ` +
+      `Name ${own}, another branch, or a commit ${own} holds`, 'BAD_ARGS', 1);
+  }
+  return named;
+}
+
 function checkAndLand(tree, options, initial, lands) {
-  const base = options.base || resolveBase(initial, options.intent, tree);
+  const base = baseOf(tree, initial, options);
   const ids = itemIds(options);
   refuseUnreviewed(tree, ids, options);
   refuseEarly(tree, ids, (id) => intentOf(lib.readLedger(tree), id, options));
```
