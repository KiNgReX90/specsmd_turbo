# Handoff: a run that never names its config runs on the repository's own, without a word

Row 0fw, at main `09172333`, here the tip. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`. It is a wanted improvement: what the flow does today is what it says it does.

## What is wrong

A host may have its runs read another config than the repository's. The first host writes one per run, in the run's tree, whose commands go through the wrapper that queues for the test machines. A run names it with `--config`.

The flow helps a run that named it once. The first `integrate` or `gate` that names a config leaves a record for the branch, and later calls without the flag read that (`S/run-config-record.cjs`). Every printed call carries the flag as well, when the call that printed it had one.

A run that never names it gets no help. It has no record, and the calls it is printed name no config, as its own did not. Every step then reads the repository's config, and nothing says so. The host has no place to say which config its runs are to read.

## Evidence

- The first host, 27 December 2026, intent `a-finding-carries-nvds-own-score-and-a-check-holds-up-no-answer`. Its brief tells the session to pass the run's config to every call, and the file stands in its tree. The journal from 25 to 27 December holds 84 calls of `verify-item` (35), `review` (34) and `integrate` (15), and none names it.
- Its two integrates that ran checks used the repository's commands. At 05:11Z none of 13 commands went through the wrapper, in 52 minutes. At 20:26Z none of 15 did, in 105 minutes. The Rust tests of the second ran 24 minutes on that machine outside its queue, and the host counted three other sessions waiting for the build lock.
- The two other sessions on that machine named the config in all their integrates, and from the first one on.

## How to fix

1. A key in the host config, `verification.run_config`: a path in the run's tree.
2. A call that names no config, on a run branch without a record, reads that file. The calls it prints carry it.
3. Where the tree has no such file the call is refused with `BAD_CONFIG` and the path. The repository's config is no answer there, for the reason the record gives.
4. `worktree` does not ask for it, since the tree that will hold the file is not there yet.

Without the key nothing changes. A `--config` on the call goes first, then the branch's record, then the key. The base branch keeps the repository's config, as it keeps no record.

Left out of the diff: the key's own form check, beside that of `ship_runs` in `S/run-config-gates.cjs`, its line in the example config, and whether `verify-item` and `review` should leave a record too, which only `claim`, `worktree`, `integrate` and `gate` do now.

Tried with the diff below. The new test is red at the tip and green with it. Green with it: 9 test files with 157 cases, `run-config-record`, `run-gate`, `run-green`, `run-integrate`, `run-lanes`, `run-printed-calls`, `run-review`, `run-ship` and `run-worktrees`. The rest of the suite did not run with it.

```diff
--- a/S/run-config-record.cjs
+++ b/S/run-config-record.cjs
@@ -16,6 +16,10 @@
  * primary checkout on the base branch, and a record there would hand one session's config to
  * the next. The config is kept as given, so a relative path resolves against each step's own
  * tree, as readConfig resolves it.
+ *
+ * A branch no call ever named a config for has no record, and ran on the repo config without a word. A host whose
+ * runs all read another one names it once: `verification.run_config`, a path in the run's tree. A call that names
+ * none, on a run branch without a record, reads that file, and is refused where the tree has none.
  */
 
 const fs = require('fs');
@@ -93,6 +97,14 @@ function recall(tree, branch) {
   return record.config;
 }
 
+/** The config the host names for its runs, for a tree without a record, or null when it names none. */
+function hostNamed(tree) {
+  const named = (lib.readConfig(tree).verification || {}).run_config;
+  if (!named) return null;
+  if (fs.existsSync(path.resolve(tree, named))) return named;
+  throw new lib.RunError(`verification.run_config names ${named} for the runs of this host, and ${tree} has no such file: make it, or pass --config <file>`, 'BAD_CONFIG');
+}
+
 /** The branch of a git tree, or null when the dir is no repository (the step itself reports that). */
 function branchOf(dir) {
   const branch = lib.git(dir, ['rev-parse', '--abbrev-ref', 'HEAD'], { tolerate: true });
@@ -120,11 +132,14 @@ function target(command, args, options) {
   return branch ? { tree, branch } : null;
 }
 
-/** Before the step: a reading step that names no `--config` takes the branch's recorded one. */
+/**
+ * Before the step: a reading step that names no `--config` takes the branch's recorded one, else the one the host names for
+ * its runs. `worktree` asks for the record alone, since the tree that holds the host's file is not there yet.
+ */
 function recallInto(command, args, options) {
   if (options.config || !READERS.has(command)) return;
   const at = target(command, args, options);
-  const config = at ? recall(at.tree, at.branch) : null;
+  const config = at ? recall(at.tree, at.branch) || (command !== 'worktree' && intentOf(at.branch) ? hostNamed(at.tree) : null) : null;
   if (config) options.config = config;
 }
 
--- a/S/run-config-record.test.cjs
+++ b/S/run-config-record.test.cjs
@@ -137,6 +137,32 @@ test('a recorded config that is gone is refused, never replaced by the repo conf
   assert.deepEqual(ran(f), ['outside-integrate']);
 });
 
+test('a run no call named a config for reads the one the host names for its runs, and is refused where the tree has none', (t) => {
+  const f = fixture(t);
+  write(f.tree, DEFAULT, `${config('repo')}  run_config: .cache/run.yaml\n`);
+  write(f.tree, '.gitignore', '.runs\n.cache/\n');
+  git(f.tree, 'commit', '-qam', 'the host names it');
+  const bare = run(f, 'integrate', '--tree', f.tree);
+  assert.equal(bare.code, 2, bare.out + bare.err);
+  assert.match(bare.err, /\[BAD_CONFIG\] verification\.run_config names \.cache\/run\.yaml for the runs of this host, and \S+ has no such file/);
+  assert.deepEqual(ran(f), []);
+  write(f.tree, '.cache/run.yaml', config('run'));
+  passed(run(f, 'integrate', '--tree', f.tree));
+  assert.deepEqual(ran(f), ['run-integrate']);
+  // A config a call names goes before it, and so does the record that call leaves.
+  write(f.tree, 'src/input.txt', 'two\n');
+  git(f.tree, 'commit', '-qam', 'more');
+  passed(run(f, 'integrate', '--tree', f.tree, '--config', RUN_CONFIG));
+  assert.equal(run(f, 'green', '--tree', f.tree).out.includes('--config .cache/run.yaml'), false);
+  // The base branch keeps the repo config, as it keeps no record.
+  git(f.tree, 'checkout', '-q', 'main');
+  git(f.tree, 'merge', '-q', BRANCH);
+  write(f.tree, 'src/input.txt', 'three\n');
+  git(f.tree, 'commit', '-qam', 'on the base');
+  passed(run(f, 'integrate', '--tree', f.tree));
+  assert.equal(ran(f).at(-1), 'repo-integrate');
+});
+
 test('the base branch records nothing', (t) => {
   const f = fixture(t);
   git(f.tree, 'checkout', '-q', 'main');
```
