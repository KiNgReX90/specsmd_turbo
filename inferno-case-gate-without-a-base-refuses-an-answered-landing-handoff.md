# Handoff: the case gate, asked by a script of the host without a base, refuses every landing that answered its cases

Row 0ex, at the tip `fc6d91b7`, since landings are read (group 8). `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

`refusal(tree, config, range, brief, base)` in `S/run-cases.cjs:322` got its fifth argument with `delivery.landings`. `run-integrate.cjs` and `run-gate.cjs` pass it. A host has callers of its own, and one that passes three arguments still works, without a word, and gets a wrong answer: `ownPart` finds the landings, leaves their answers out, and cannot take their change out, since `foldRanges` without a base gives nothing. So each case a landing answered counts as unanswered.

Nothing the flow prints or ships names the change to a host. It found it in its next landing.

## Evidence

The first host, window of 2026-12-26: 23 answered cases refused, in its landing driver (`scripts/integrate-direct.mjs:119`) and in its pre-push hook on main (`scripts/cases-push.mjs:54`). It passes the base since `fca3dcbb6`.

## How to fix

The config is in the function's hand and names the base. Without the argument it reads `delivery.base_branch`. The new test is red at `fc6d91b7` ("unanswered TC-1") and green with the diff. `run-landing-cases.test.cjs` 12 of 12, `run-cases.test.cjs` 23 of 23.

For the next signature: a parameter added to a function a host's script calls gets a default that answers as the runner's own call does. The functions the first host's scripts call are listed below, read at its `14caf5ecd`.

`run-cases.cjs` `refusal`. `run.cjs` `main`. `run-lib.cjs` `readConfig`, `primaryRoot`, `runShell`, `cacheDir`. `run-proofs.cjs` `scopeHash`, `readProof`, `commandProof`. `run-lane-config.cjs` `configuredLanes`. `run-lanes.cjs` `laneProof`. `run-jobs.cjs` `alive`, `readJson`, `jobPaths`. `run-mutate-host.cjs` `quote`, `commandOf`, `wrapperOf`, `hostOf`. `run-worktrees.cjs` `intentOf`. `run-item-check.cjs` `runItemChecks`.

```diff
--- a/S/run-cases.cjs
+++ b/S/run-cases.cjs
@@ -317,9 +317,10 @@ function cases(options, config) {
  * The check a landing runs over `range`, with the ids the brief's `Tester proves:` line names when
  * an intent gate passes its brief: null when it holds, else the result whose lines refuse. A landing
  * that rides in the branch (`ownPart` in run-fold.cjs, read against `base`) answers for its own change
- * alone, so the branch's own part is asked without it once the whole range holds.
+ * alone, so the branch's own part is asked without it once the whole range holds. A script of the host
+ * calls this too, and one that names no base reads against the config's.
  */
-function refusal(tree, config, range, brief, base) {
+function refusal(tree, config, range, brief = null, base = (config.delivery || {}).base_branch) {
   if (!config.cases) return null;
   const shape = idShape(casesConfig(config, HOST_CONFIG));
   const proves = brief && fs.existsSync(brief) ? testerProves(fs.readFileSync(brief, 'utf8'), shape) : [];
--- a/S/run-landing-cases.test.cjs
+++ b/S/run-landing-cases.test.cjs
@@ -208,6 +208,16 @@ test('a git that ends a merge as a conflict and writes no tree gave no answer',
   assert.equal(withRange(f.tree, 'HEAD', { held: 'HEAD~1', tip: 'main' }), null);
 });
 
+test('a script of the host that names no base gets the answer integrate gets', (t) => {
+  const f = opened(t);
+  const byHost = () => cases.refusal(f.tree, lib.readConfig(f.tree), `${git(f.tree, 'merge-base', 'HEAD', 'main')}..HEAD`);
+  ride(f, 'direct/x', 'main', { [CARD]: block('TC-1', '30') }, 'TC-1');
+  assert.deepEqual([refused(f), byHost()], [null, null]);
+  change(f, { [SHOP]: block('TC-2', '35') });
+  assert.deepEqual(byHost().out, refused(f).out);
+  assert.match(byHost().out.join('\n'), /unanswered TC-2/);
+});
+
 test('a merged branch the key does not name answers for the run as the run\'s own commits do', (t) => {
   const f = opened(t);
   change(f, { [CARD]: block('TC-1', '30') });
```
