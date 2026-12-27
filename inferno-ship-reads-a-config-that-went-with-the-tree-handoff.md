# Handoff: ship ends with exit 2 after a good push, because it reads a config that went with the worktree

Row 0fn, at main `80fe3051`, here the tip. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

`--config` may name a file inside the worktree. A host that writes one config per tree keeps it there, where git ignores it.

`removeWorktree` (`S/run-ship.cjs:210`) removes the worktree at `:221` and reads that file again at `:225`, to remove the tree's dispatch records and to clear the plan's rounds. The file is gone, so `readConfig` throws `config file not found`. The merge is pushed and verified by then, yet ship ends with exit 2 and does not print `shipped`.

Three things stay undone. The host's `ship_cleanup` is named under `left to do`. The dispatch records of the tree and the rounds of the plan are not named at all. `teardown` goes through the same function and fails the same way.

It came with `c968d6c4` of 24 December, which gave the removal of the records the config.

## Evidence

- The first host, 27 December 2026, on `12ef5060`: both ships of that night, merged at 01:06:04Z and 02:53:20Z. Each log reads the base as verified against origin, then `config file not found: <tree>/.cache/gate-config.yaml` and `left to do: INFERNO_BRANCH=... INFERNO_TREE=... <the cleanup command>`. Each ended with exit 2, and the cleanup was run by hand.
- At the tip, on the flow's own fixture: the test below ends with the same two lines.

## How to fix

`removeWorktree` reads the config once, before the tree goes, and uses it for the merge slot, the records and the rounds.

What must not change: the order of the steps, and exit 2 with its `left to do` line for a step that truly failed.

Tried with the diff below. One new test in `run-ship-cleanup.test.cjs`, a ship and a teardown whose `--config` lies in the worktree, is red on the tip and green with it. Green with it: `run-ship-cleanup` 16, `run-ship` 15, `run-dispatch-cleanup` 8. The rest of the suite did not run with it. Row 0fm changes the head comment of the same file, and both diffs apply together.

```diff
--- a/S/run-ship-cleanup.test.cjs
+++ b/S/run-ship-cleanup.test.cjs
@@ -74,6 +74,38 @@ test("ship runs ship_cleanup after the delete of a run branch that was pushed be
   assert.match(result.out, /^ship cleanup: host cleaned up$/m);
 });
 
+/** A config file inside the worktree, where git does not see it, as a host writes one per tree for its machines; returns its path. */
+function ownConfig(fixture, tree) {
+  write(fixture.root, ".git/info/exclude", ".cache/\n");
+  write(tree, ".cache/gate-config.yaml", fs.readFileSync(path.join(tree, ".specs-inferno/config.yaml"), "utf8"));
+  return path.join(tree, ".cache/gate-config.yaml");
+}
+
+test("a ship whose --config lies in the worktree ends clean once that worktree is gone, and so does a teardown", () => {
+  const { fixture, seen, env } = hosted('echo "host cleaned up"\n');
+  const { tree } = closed(fixture);
+  const config = ownConfig(fixture, tree);
+  const gate = run(fixture, ["gate", "--tree", tree, "--config", config], { env });
+  assert.equal(gate.code, 0, gate.out + gate.err);
+
+  const result = run(fixture, ["ship", "alpha", "--tree", tree, "--config", config], { env });
+
+  assert.equal(result.code, 0, result.out + result.err);
+  assert.match(result.out, /^ship cleanup: host cleaned up$/m);
+  assert.match(result.out, /^shipped$/m);
+  assert.equal(readSeen(seen).tree_exists, "no");
+  assert.equal(git(fixture.root, ["rev-parse", "main"]), git(fixture.root, ["rev-parse", "origin/main"]));
+
+  const other = hosted('echo "host cleaned up"\n');
+  const merged = closed(other.fixture);
+  const its = ownConfig(other.fixture, merged.tree);
+  git(other.fixture.root, ["merge", "-q", "--no-ff", "-m", "merged by hand", merged.branch]);
+  git(other.fixture.root, ["push", "-q", "origin", "main"]);
+  const torn = run(other.fixture, ["teardown", "--tree", merged.tree, "--config", its], { env: other.env });
+  assert.equal(torn.code, 0, torn.out + torn.err);
+  assert.match(torn.out, /^ship cleanup: host cleaned up$/m);
+});
+
 test("a failing ship_cleanup prints its line and the ship stands", () => {
   const { fixture, env } = hosted('echo "refused here"\nexit 1\n');
   const { tree } = gated(fixture, env);
--- a/S/run-ship.cjs
+++ b/S/run-ship.cjs
@@ -208,10 +208,12 @@ function ship(intentId, options) {
  * named, since nothing else would ever remove it.
  */
 function removeWorktree(primary, tree, branch, base, out, left, options, command) {
+  // Read before the tree goes: `--config` may name a file in it, as a host that writes one per tree does.
+  const config = lib.readConfig(primary, options.config);
   // The base holds the branch's work, so its merge slot ticket goes first: a failed removal never holds the slot.
   const deletes = branchDelete(primary, branch, base);
   left.push(`git -C ${primary} worktree remove ${tree}`, deletes.map((args) => `git -C ${primary} ${args.join(' ')}`).join(' && '));
-  if (mergeSlot(lib.readConfig(primary, options.config))) slot.release(primary, branch);
+  if (mergeSlot(config)) slot.release(primary, branch);
   if (command) left.push(`INFERNO_BRANCH=${branch} INFERNO_TREE=${tree} ${command} (in ${primary})`);
   const killed = stopOwnedProcesses(loadOwnership(tree), options.processTransport);
   if (killed.length > 0) out.push(`stopped ${killed.length} process(es) in the worktree`);
@@ -222,7 +224,6 @@ function removeWorktree(primary, tree, branch, base, out, left, options, command
   left.shift();
   for (const args of deletes) lib.git(primary, args);
   left.shift();
-  const config = lib.readConfig(primary, options.config);
   out.push(...removeRecords(primary, tree, records, config));
   if (intentOf(branch)) clearPlan(primary, intentOf(branch), ledgerOnBases(primary, config));
   if (!command) {
```
