# Handoff: teardown stops a detached job and leaves the command it runs going in a tree that is gone

Row 0fj, at main `80fe3051`, whose `src` is that of `9410da96`, here the tip. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

A detached gate, lane or check is a process of its own that leads its process group (`detach`, `S/run-jobs.cjs`), and it is registered so that teardown may stop it. `stopOwnedProcesses` (`S/run-processes.cjs:127`) sends SIGTERM to that one pid. The command it runs, such as a suite or a build, is another process of the same group and gets no signal. It outlives its parent, and teardown then removes the tree under it. `supersede` does signal the whole group (`signal`, `S/run-supersede.cjs`).

The test of it asks only whether the job's own process is gone (`teardown while a finalize command runs beside the tree stops it`, `S/run-gate-early.test.cjs`), so it is green while the command runs on. The stub it leaves is `node proof.cjs hold`, which waits for a file that never comes.

## Evidence

- Linux desktop, node 24.14.1, 2026-12-26T20:27Z, the tip: one run of `run-gate-early.test.cjs`, 20 of 20 green, leaves one process: `node proof.cjs hold`, 47 MB, its working directory `.../intent.lanes (deleted)`, its group that of the job teardown had stopped. The same in the second run.
- Three of them were found on two test machines of the first host on 2026-12-26, two on Beta and one on Omega, each from a run of the flow's own suite.
- No host was seen to lose time to it. What it can cost there is a test run or a build that goes on over a removed tree and holds its cores, and what the host locks for it, until it ends by itself.

## How to fix

In `stopOwnedProcesses` signal the group of a registered process that leads one, and the process alone where it does not. The identity check before it stays as it is, and it is what makes this safe: a group whose leader is the registered process holds only what that process started.

What must not change: a pid that was handed to another process, a process that merely sits in the tree, and one of another run get no signal.

Tried with the diff below. The test of teardown now also waits until the group is gone. It is red at the tip, after which the command is still there, and green with the fix, after which none is left. Green with it: `run-gate-early` 20, `run-processes` 11, `run-teardown-session` 2. The rest of the suite did not run with it.

```diff
--- a/S/run-gate-early.test.cjs
+++ b/S/run-gate-early.test.cjs
@@ -8,7 +8,7 @@
 
 const jobs = require('./run-jobs.cjs');
 const { homeOf } = require('./run-state-dir.cjs');
-const { BRANCH, cacheOf, commit, config, fixture, git, harnessFix, nextVerdicts, passed, red, run: gated, touch, whole, write } = require('./run-lanes-fixture.cjs');
+const { BRANCH, cacheOf, commit, config, fixture, git, groupGone, harnessFix, nextVerdicts, passed, red, run: gated, touch, whole, write } = require('./run-lanes-fixture.cjs');
 const { writeFile } = require('./test-write.cjs');
 
 // The gate's full suites and its lanes started only after the intent review, so a red only they can
@@ -434,6 +434,7 @@
     const done = spawnSync(process.execPath, [RUN, 'teardown', '--tree', tree], { cwd: f.tree, encoding: 'utf8', env: { ...process.env, XDG_CACHE_HOME: f.cache } });
     assert.equal(done.status, 0, done.stdout + done.stderr);
     assert.ok(!jobs.alive(running));
+    assert.ok(until(() => groupGone(running.pid)), 'nothing it started runs on');
     assert.ok(!fs.existsSync(own.lanes) && !fs.existsSync(tree), done.stdout);
     assert.deepEqual(fs.readdirSync(records), []);
     assert.doesNotMatch(git(f.tree, 'worktree', 'list'), /\.lanes/);
--- a/S/run-lanes-fixture.cjs
+++ b/S/run-lanes-fixture.cjs
@@ -270,6 +270,6 @@
 }
 
 module.exports = {
-  BRANCH, acceptLine, begin, cacheOf, commit, config, detachedFolder, detachedTree, fixture, gated, git, harnessFix, laneRuns, nextVerdicts, passed, red,
+  BRANCH, acceptLine, begin, cacheOf, commit, config, detachedFolder, detachedTree, fixture, gated, git, groupGone, harnessFix, laneRuns, nextVerdicts, passed, red,
   run, touch, whole, withVerdicts, write,
 };
--- a/S/run-processes.cjs
+++ b/S/run-processes.cjs
@@ -123,18 +123,32 @@
   return save(record);
 }
 
-/** SIGTERM each registered process of the record's run that still has its registered identity. */
+/** Whether process `pid` leads the process group it is in, so that the group holds nothing but what it started. */
+function leads(pid) {
+  try {
+    const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
+    return Number(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[2]) === pid;
+  } catch (error) {
+    return false;
+  }
+}
+
+/**
+ * SIGTERM each registered process of the record's run that still has its registered identity, and with one that leads
+ * its group, as a detached job does (`detach`, run-jobs.cjs), the command it runs: that one outlives its parent's end.
+ */
 function stopOwnedProcesses(record, transport = {}) {
   if (!record || !record.run_id || !record.tree || !Array.isArray(record.processes)) return [];
   const inspect = transport.inspect || processIdentity;
   const kill = transport.kill || ((pid, signal) => process.kill(pid, signal));
+  const leading = transport.leads || leads;
   const stopped = [];
   for (const entry of record.processes) {
     if (entry.run_id !== record.run_id || !Number.isSafeInteger(entry.pid) || entry.pid <= 1) continue;
     if (entry.pid === process.pid || entry.pid === process.ppid || !inside(record.tree, entry.cwd)) continue;
     if (!matching(entry, inspect(entry.pid))) continue;
     try {
-      kill(entry.pid, 'SIGTERM');
+      kill(leading(entry.pid) ? -entry.pid : entry.pid, 'SIGTERM');
       stopped.push(entry.pid);
     } catch (error) {
       if (error.code !== 'ESRCH') throw error;
--- a/S/run-processes.test.cjs
+++ b/S/run-processes.test.cjs
@@ -31,9 +31,10 @@
   const owned = require('./run-processes.cjs');
   const calls = [];
   const record = { run_id: 'run-a', tree: '/fixture/tree', processes: [identity, { ...identity, pid: 400001, run_id: 'run-b' }] };
-  const stopped = owned.stopOwnedProcesses(record, { inspect: (pid) => ({ ...identity, pid }), kill: (...args) => calls.push(args) });
-  assert.deepEqual(stopped, [400000]);
-  assert.deepEqual(calls, [[400000, 'SIGTERM']]);
+  const seen = { inspect: (pid) => ({ ...identity, pid }), kill: (...args) => calls.push(args) };
+  assert.deepEqual(owned.stopOwnedProcesses(record, { ...seen, leads: () => false }), [400000]);
+  assert.deepEqual(owned.stopOwnedProcesses(record, { ...seen, leads: () => true }), [400000]);
+  assert.deepEqual(calls, [[400000, 'SIGTERM'], [-400000, 'SIGTERM']], 'one that leads its group is stopped with what it started');
 });
 
 test('a tree with no ownership record signals nothing', () => {
```
