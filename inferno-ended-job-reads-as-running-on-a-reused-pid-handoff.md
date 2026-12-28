# Handoff: a job that ended reads as running once another runner has its pid

Row 0fx, at main `09172333`, here the tip. It is the same at `80fe3051`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

`alive` (`S/run-jobs.cjs:49`) says whether the process of a job file still runs. It asks the pid two things: that it is there, and that its command line holds `run.cjs`. Pids go round. Once the number of a job that ended belongs to any other runner on the machine, the old job reads as running.

Every reader of a job file asks this function:

- **What a step keeps out** (`S/run-busy.cjs:133`, `:152`, `:155`). A `verify-item`, an `integrate`, a gate or a record is refused with `RECORD_RUNNING` or `TREE_BUSY`, for a job that ended weeks ago.
- **Each wait** (`S/run-review-job.cjs:179`, `S/run-step-job.cjs:163`, `S/run-lanes.cjs:217` and `:348`). It says `still running` with exit 4, while the result of the job stands beside its file.
- **Each start** (`S/run-step-job.cjs:84`, `S/run-lanes.cjs:113`, `S/run-lanes-only.cjs:108`, `S/run-supersede.cjs:50`). It is refused, since that job is said to run already.
- **`gate --detach --supersede`** (`S/run-supersede.cjs:183`). It signals the process group of every job that reads as running. A detached job leads its own group. So where the number of an ended gate went to a job of another tree, that job gets SIGTERM and then SIGKILL. The comment on `signal` (`:89`) says that no stranger is reached. That is true only as far as `alive` is.

The flow asks the right question elsewhere. `alive` in `S/run-mutate-journal.cjs:60` compares the start time of the process beside its pid, for the marks of a tree and for the mutate journal. Its comment gives the reason: "Its pid alone proves nothing".

## Evidence

The first host, Delta, 28 December 2026, intent `real-app-tests-wait-on-one-readiness-contract`. Times are UTC.

- At 01:00:33 and at 01:01:10 `verify-item` ended with exit 2: `ERROR [RECORD_RUNNING] a record of item ... is running in this tree (pid 1096140, started 2026-12-01T11:13:09.585Z)`.
- That record had ended on 1 December, two seconds after its start. Its result file stands beside its job file and says `"exit":0`.
- `ps` at 01:01:05 shows what pid 1096140 was by then: `run.cjs review --item ... --wait --tree` on the tree of another intent, started at 01:00:10.
- The session waited until that process had ended. The same call ran through at 01:09:17.
- **Pids go round in about ten hours.** `pid_max` is 4,194,304 on both machines that run the sessions. The job files of the last two days, by pid and start, give at least 16.5 million pids in 41 hours on one and 16.3 million in 43 hours on the other. So every number is given out about twice a day.
- **A tree keeps its job files.** This one holds 35, one per item and step, the oldest of 1 December.
- **It is rare.** In four weeks of transcripts of both machines, 303 lines name a job that keeps something out or still runs. This is the only one on a job that had ended.
- **The signal was tried in the flow's fixture**, in the last test below. At the tip the other runner is killed. No host has met it.

It cost 9 minutes, once.

## How to fix

1. The job file keeps the start time of its process. `detach` takes it with `ownerOf`, as the marks do.
2. `alive` asks the journal's `alive` about a job that holds one: the same pid, the same start time, and no zombie.
3. A job file of an older version holds none. It has ended once its result reads as JSON, since a job prints its result in one write, at its end (`S/run.cjs:312`). Without a result it is read as now. The trees that stand at an install need this line. It can go once they are gone.

What must not change: a job that runs reads as running from its start on, and one that was killed reads as gone at once. Where there is no `/proc` the start time is null, and the job is read as now.

The finding proposed two other ways. The result file alone misses a job that was killed, which leaves none. The tree in the command line misses a call without `--tree`.

Left out of the diff: a record that waits its turn asks about the pid alone (`S/run-record-turn.cjs:49`). It asks twice a second, so the pids do not go round in between.

Tried with the diff below, on Delta. The three new cases are red at the tip and green with it. At the tip the first two answer `RECORD_RUNNING`, and in the third the other runner is killed. Each part of the change was also taken out by itself. Without the start time, in `alive` or in the job file, the first case is red. Without the look at the result the second is. The third stays green on either of the two. On one tree with all open diffs 148 test files are green, 1,822 cases, among them each one that names the start, the wait, the file or the refusal of a job. Two more are red there, `setup-sandbox` and `run-hosts`, as they are at the tip on that machine, which has no `node_modules`. The rest of the suite did not run with it.

```diff
--- a/S/run-jobs.cjs
+++ b/S/run-jobs.cjs
@@ -17,6 +17,7 @@ const processes = require('./run-processes.cjs');
 const { LANES } = require('./run-lane-config.cjs');
 const { RUNNER, RUNNER_PATH, gateStartCall } = require('./run-call.cjs');
 const { jobEnv } = require('./run-journal.cjs');
+const { alive: lives, ownerOf } = require('./run-mutate-journal.cjs');
 
 /** The option of a step called for its refusals alone: it stops before its first command (run-step-job.cjs). */
 const PREFLIGHT = Symbol('preflight');
@@ -45,9 +46,15 @@ function readJson(file) {
   }
 }
 
-/** Is the job's process still the runner we started, and still running. */
+/**
+ * Is the job's process still the runner we started, and still running. Its pid and the runner's name do not
+ * say so: pids go round, and the number of a job that ended is another tree's runner by then. So a job
+ * holds the start time of its process. One written before it did has ended once its result stands.
+ */
 function alive(job) {
   if (!job || !job.pid) return false;
+  if (job.start) return lives(job);
+  if (job.result && readJson(job.result)) return false;
   try {
     if (!fs.readFileSync(`/proc/${job.pid}/cmdline`, 'utf8').includes(RUNNER)) return false;
   } catch (error) {
@@ -110,7 +117,7 @@ function detach(tree, args, paths, fields) {
   const identity = processes.processIdentity(child.pid);
   if (owner && identity) processes.registerProcess(home, child.pid, owner.run_id, { inspect: () => identity });
   const files = { job: paths.job, result: paths.result, log: paths.log };
-  const job = { pid: child.pid, ...fields, started, tree, branch: lib.currentBranch(home), ...(home === tree ? {} : { home }), ...files };
+  const job = { ...ownerOf(child.pid), ...fields, started, tree, branch: lib.currentBranch(home), ...(home === tree ? {} : { home }), ...files };
   fs.writeFileSync(paths.job, `${JSON.stringify(job)}\n`, 'utf8');
   return job;
 }
--- a/S/run-review-job.test.cjs
+++ b/S/run-review-job.test.cjs
@@ -1,10 +1,12 @@
 const assert = require("node:assert/strict");
+const { spawn } = require("node:child_process");
 const test = require("node:test");
 const fs = require("node:fs");
 const path = require("node:path");
 
 const { asPrintedByPath, git, run, write } = require("./review-fixture.cjs");
 const { CAUGHT_ONE, REVIEW, SURVIVES_TWO, itemReview, mutantRepo, read, record, runs, withMutants } = require("./run-review-mutants-fixture.cjs");
+const { writeFile } = require("./test-write.cjs");
 
 // A review's record runs the review's mutants before it writes anything, and on a cold machine
 // that batch outlives the cap a host puts on one tool call. `review ... --detach` starts the
@@ -73,6 +75,30 @@ test("a record with nothing to run starts and waits the same way, on the tree th
   assert.equal(git(fixture.root, ["status", "--porcelain"]), "");
 });
 
+// Pids go round. On a machine many sessions share, the number of a job that ended is another tree's runner by then.
+const OVER = [
+  ["a killed record reads as ended by the start time in its job file", (job) => writeFile(job.result, "") || job, 2, /^record of item a-one ended without a result, so it did not finish: /m],
+  ["a record whose job file holds no start time reads as ended by its result", ({ start, ...job }) => job, 0, /^review a-one clean, recorded at /m],
+];
+for (const [what, left, code, told] of OVER) {
+  test(`${what}, once another runner has its pid`, { skip: !fs.existsSync("/proc/self/stat") }, (t) => {
+    const fixture = mutantRepo();
+    write(fixture.root, REVIEW, withMutants(CAUGHT_ONE));
+    const started = start(fixture, fixture.root, ["--json"]);
+    assert.equal(started.code, 0, shown(started));
+    const ended = wait(fixture);
+    assert.equal(ended.code, 0, shown(ended));
+    const other = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)", "run.cjs", "review", "--wait"], { stdio: "ignore" });
+    t.after(() => other.kill("SIGKILL"));
+    const { job } = JSON.parse(started.out);
+    writeFile(job, JSON.stringify({ ...left(JSON.parse(fs.readFileSync(job, "utf8"))), pid: other.pid }));
+    assert.doesNotMatch(shown(run(fixture, ["verify-item", "a-one", "--tree", fixture.root])), /RECORD_RUNNING/);
+    const waited = run(fixture, ["review", "--item", "a-one", "--tree", fixture.root, "--wait", "--minutes", "0"]);
+    assert.equal(waited.code, code, shown(waited));
+    assert.match(waited.out, told);
+  });
+}
+
 test("a refusal inside the job comes back through the wait as the call itself prints it, with its own exit code, and nothing is recorded", () => {
   const [foreground, detached] = [mutantRepo(), mutantRepo()];
   for (const fixture of [foreground, detached]) {
--- a/S/run-supersede.test.cjs
+++ b/S/run-supersede.test.cjs
@@ -115,6 +115,20 @@ test('supersede stops a walking lane whose scope the fix touched and starts the
   assert.equal(fs.existsSync(pending(f)), false);
 });
 
+test("a supersede stops no other tree's runner that has the pid of this tree's ended gate by now", { skip: !LINUX }, (t) => {
+  const { f, lane, gateJob } = walking(t);
+  // It leads its own group, as every job does that a session detached.
+  const other = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)', 'run.cjs'], { detached: true, stdio: 'ignore' });
+  t.after(() => other.kill('SIGKILL'));
+  until(() => jobs.alive({ pid: other.pid }), 'the other runner runs');
+  writeFile(path.join(cacheOf(f), 'gate-job.json'), JSON.stringify({ ...gateJob, pid: other.pid }));
+  touch(f);
+  const result = run(f, 'gate', '--detach', '--supersede');
+  assert.equal(gone(other.pid), false, 'the other runner works on');
+  assert.equal(result.code, 0, result.out + result.err);
+  assert.match(result.out, new RegExp(`superseded smoke lane pid ${lane.pid}: stopped, proven by its stop check`));
+});
+
 test("a fix outside every running lane's scope is refused and the lane walks on", { skip: !LINUX }, (t) => {
   const { f, lane } = walking(t);
   touch(f, 'docs/readme.txt');
```
