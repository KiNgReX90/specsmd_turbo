# Handoff: every item's review record takes a turn of its own in the machine's line, since a record opens and closes its own host session and a second record in the tree is refused until the first has ended

Row 0ea. Met on the first host on 2026-12-23 by the Delta session of `the-catalogue-the-mails-the-feedback-and-the-publish-job-keep-what-was-sold-and-sent` (its mails #10, #11 and #12, 22:19Z to 23:33Z), on the build at `915c1677` (0.1.85), whose scripts the tip `fb8322bf` holds unchanged. Read in that tip, counted over the batch logs that Delta and Omega still hold, and reproduced on Delta with the test at the end of this file. The fix was tried there on a copy of the tip's scripts.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

## What is wrong

1. **A record opens a session of its own, whatever its caller holds open.** `openOnce` makes a new folder beside the batch's logs and names it in `INFERNO_SESSION` (`S/run-mutate-session.cjs:103-105`). `call` writes that value in front of every command of the wrapper, over the one in the environment (`S/run-host-session.cjs:48`, `:51-54`). `closeOnce` closes the session after the batch's last entry (`S/run-mutate-session.cjs:116-122`, called at `S/run-mutate-batch.cjs:264`).
2. **A record is one item's.** `review --item` takes one id, and `itemMutants` runs that item's entries as one batch (`S/run-review-mutants.cjs:106-151`). Only the intent review's record runs the mutants of several items in one batch (`:305`).
3. **A second record cannot stand in the line either.** While a record job lives, `refuseRacing` refuses every other record of the tree with `RECORD_RUNNING` (`S/run-review-job.cjs:56-68`, called at `:163`). It does so too while that job has planted nothing and only waits for the machine. So the next record is started once the first has ended, and it joins the line at its end.
4. **Where the wrapper waits for a slot, the open is that wait.** It is often many times the length of the mutants. The records of one tree pay it once each, one after another.

## Evidence

Times are UTC.

- **The session.** Its first record, 11 mutants of a few seconds each, opened its session at 21:59:00Z on 2026-12-23. At 23:59Z it still waited, place 2 of 7. The reviews of four more items were in by then, and mail #12 says of them: "four more records follow one after the other in the same tree".
- **One turn would have held all five.** The first record had asked for its first session at 21:36:32Z. The reviews of the other four items came in 57 s, 6, 41 and 46 min later. All five items were committed by 21:58:07Z, so the copy that the open of 21:59:00Z made holds them all.
- **What the wait makes sessions do.** The host's brief has a round recorded before its fix goes out. At 22:19Z four fixes were written and their builders stood idle (mail #10). The host then let the fixes be built in copies beside the waiting records. At 23:35:40Z it let a first round go unrecorded: the fix lands first, and two fresh reviewers judge the whole item again. A second session has followed that since 23:56Z. Such a round is a miss the ladder does not count (row 0dq), and a whole review in place of a delta.
- **All records that held a session**, 2026-12-01 to 2026-12-23, from the batch logs of the intents whose folders still stand. "Waited" is the length of the open, its sync of 10 to 15 s included.

| Machine | Records | Intents | Waited | Ran | Median wait | Median run |
| --- | --- | --- | --- | --- | --- | --- |
| Delta | 43, 3 of them of an intent review | 7 | 17.3 h | 3.7 h | 12.8 min | 2.3 min |
| Omega | 11 | 3 | 2.0 h | 0.6 h | 4.5 min | 0.4 min |

- **Records that took a turn right behind another item's.** Eight on Delta opened a session within 4 min of the end of another item's record in the same tree. They waited 4,057 s for 883 s of mutants: 1,385, 128, 100, 298 and 89 s in the intent on the requirements (2026-12-22 12:18Z to 2026-12-23 10:29Z), 783 and 236 s in the one on the real-app tests (2026-12-01), and 1,038 s in the one on the reports (2026-12-22 21:51Z). One on Omega waited 6 s.
- **Only the ledger moved between them.** In all nine pairs every commit between the first record's open and the second's was a review record, one to five of them, and touched `.specs-inferno/` alone. So the first session's copy still held the committed code of the second. What stood uncommitted at those moments is on no record.
- **The reproduction.** On Delta on 2026-12-23 at 23:54Z, on the flow's own fixture with its fake wrapper, two records of one tree opened two sessions on the tip's scripts (`2 !== 1`). The second had been refused while the first waited: `ERROR [RECORD_RUNNING] a record of item a-one is running in this tree`.

## Hours

1.1 h on Delta, over the eight records above. It is a floor, since the logs of shipped intents are gone, and a refused record joins the line later than it could. For the session above it is an expectation: four further turns, 2 to 3 h by its mail #10 and about 1.5 h each by its mail #12, none of them over when this was written. The hour that mail #10 calls lost is the first record's own turn, which this fix leaves.

## How to fix

1. **A record waits behind another item's record in place of being refused.** `review --item <id> --detach` starts its job beside the running record of another item. The job waits until no item record that started before it lives in the tree, and then reads its review and runs. Still refused: a second record of the same item, a record in the foreground, the intent review's record, `verify-item`, `integrate` and the gate.
2. **A record leaves its open session to the next one.** After a batch that ran to its end with a whole copy, `closeOnce` hands the session to the oldest item record that waits in the tree, and that record's `openOnce` takes it over. When none waits it is closed as today, so no machine is held for a record nobody started.
3. **Only while the copy is the tree.** The session carries the commit its open copied. The next record takes it when nothing outside the ledger differs from that commit, committed or not. It sends the ledger's paths that moved, each file by its own name. When anything else moved, or a send fails, it closes the session and opens its own.
4. **No session is left behind.** On its way from one record to the next the session stands in the folder of the check sessions, under the next job's pid and start time. When that job dies first, `closeLeft` closes it at the next integrate, gate, `verify-item` or end of a record job. When that job has no use for it, the job closes it at its end. A copy that may hold a mutant, and a session that a signal or a stop ended, are closed as today.
5. **The printed line says it.** The `then` line of `review --item` says that the record can be started while another item's runs. The standing texts stay as they are: the Codex orchestrator's skill and procedure hold 3,402 words by my count, and their ceiling is 3,406 (`src/__tests__/unit/inferno/text-budget.test.ts`).
6. **The host's contract says it too.** In the comment of `mutate.session` in `src/flows/inferno/agents/orchestrator/config.example.yaml`, "the slot taken once per batch, not once per mutant" gains "and once for the item records that wait behind each other in one tree". One clause follows: "a session can pass from one record's process to the next, so the wrapper knows it by INFERNO_SESSION and never by the process that called it". This point is not in the diff.

Checked on 2026-12-24: the change applies to the tip `1eb4a145` as it stands, and also after row 0dk's change. The new test file passed 5 of 5 on a copy of the tip with the change, on Alpha. No other test ran that day.

**Does any check run on less.** No. Every mutant of every record runs as today. A record takes a session over only while nothing outside the ledger moved since its copy was made (point 3), so its mutants stand on the bytes its own open would have copied. That comparison is of content, as in row 0dk before its stamps: an edit made and put back while a session's open runs is not seen. A mutant's verdict is read against a baseline in the same copy, so such a copy shows as a red baseline and never as a catch.

**Neighbours.** Row 0at keeps a record out of a tree a check runs in, and a record that waits its turn counts as running there only from its first mutant. Row 0bw's step 10 moves the record's lock to the proof tree and builds on this row. Build this one first.

The change, against `fb8322bf`:

```diff
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run.cjs
@@ -64,7 +64,7 @@
   node run.cjs scan [--collect] --item <id> [--tree <dir>] the slice check of one item before its dispatch, once and only after a predecessor: 3 spawn, then 0 the lines for the dispatch, 2 a conflict for the planner
   node run.cjs scan [--collect] --plan <intent-id>       the plan-time cross-check, a pass and at most two fix rounds: 3 spawn, wait on an unmerged intent or ask the oracle, then 0 no finding, 2 every finding for the planner or the oracle
   node run.cjs review --tree <dir> [--intent <id>] [--reviewer <agent-id>] the intent's cold review before the gate: 3 dispatch or owed, 0 clean, 2 fix
-  node run.cjs review [--item <id>] --tree <dir> --reviewer <agent-id> [--quality-reviewer <agent-id>] --detach start that record, its mutants first, as its own process: 2 while another record runs in the tree
+  node run.cjs review [--item <id>] --tree <dir> --reviewer <agent-id> [--quality-reviewer <agent-id>] --detach start that record, its mutants first, as its own process, after the record of another item that runs in the tree: 2 while one of the same item or of the intent runs there
   node run.cjs review [--item <id>] --tree <dir> --wait [--minutes <n>] block on the record started for the item, or for the intent without --item: its exit code and output, 4 still running (default 9 min)
   node run.cjs mutate --file <f> --line <n> --replace <text> --test <cmd> [--tree <dir>] [--config <file>] break one line, run the test, restore: caught yes|no
   node run.cjs mutate --batch <file> [--tree <dir>] [--config <file>] every mistake of a review, the Rust ones on one build: caught yes|no or no verdict per entry
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate-batch.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate-batch.cjs
@@ -53,6 +53,7 @@
 const { commandOf, hostOf } = require('./run-mutate-host.cjs');
 const { leftBehind, settle, snapshot } = require('./run-mutate-left.cjs');
 const { CHECK_READ, baselines, placed, unproven } = require('./run-mutate-check.cjs');
+const turn = require('./run-record-turn.cjs');
 
 const { RunError } = lib;
 const OFF = 'unset INFERNO_MUTANT; ';
@@ -251,17 +252,19 @@
   const verdicts = new Map();
   const hs = hostSession({
     session, sealed, hosted: groups.hosted, carried: Boolean(groups.host.run), tests: groups.tests, checks: groups.host.checks, verdicts, signalled,
-    config: groups.config, missing: new Map(),
+    config: groups.config, missing: new Map(), turn,
   });
   const state = { builds: 0 };
   let out = {};
+  let whole = false;
   try {
     const first = await baselines(session, entries, signalled);
     hs.base = first.base;
     out = first.stopped ? first : await runSwitched(hs, entries, plans, state);
     if (!out.stopped) out = await runOwn(hs, entries, plans, state);
+    whole = !out.stopped;
   } finally {
-    const closed = closeOnce(hs);
+    const closed = closeOnce(hs, whole);
     if (closed.stopped && !out.stopped) out = closed;
   }
   return {
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate-journal.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate-journal.cjs
@@ -68,12 +68,15 @@
   return now !== null && now.state !== 'Z' && now.start === entry.start;
 }
 
-/** The journal's owner: this process, by pid and start time. */
-function owner() {
-  const self = procStat('self');
-  return { pid: process.pid, start: self && self.start };
+/** A process as a record names its owner, by pid and start time. */
+function ownerOf(pid) {
+  const stat = procStat(pid);
+  return { pid, start: stat && stat.start };
 }
 
+/** The journal's owner: this process. */
+const owner = () => ownerOf(process.pid);
+
 /**
  * The original of a file a dead mutate left, or null: `rebuilt` (the mutant with its original
  * lines back) when it hashes to `before`, else HEAD's copy when that does, which is the case once a
@@ -332,4 +335,4 @@
   };
 }
 
-module.exports = { afterRecovery, alive, holdSignals, journalPath, openSession, owner, recoverInterrupted, restore, sha };
+module.exports = { afterRecovery, alive, holdSignals, journalPath, openSession, owner, ownerOf, recoverInterrupted, restore, sha };
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate-session.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate-session.cjs
@@ -35,8 +35,9 @@
  *
  * The journal holds the open session's close (run-mutate-journal.cjs), so the next step that
  * reads the tree closes a session a killed batch left open (`closeLeft`). A close that failed says
- * so, and the host closes it by hand. A session left holding a mutant never reaches a verdict,
- * since every open copies the whole tree again.
+ * so, and the host closes it by hand. The batch of a record that ran as its own job leaves its open
+ * session to the next item's record that waits in the tree (run-record-turn.cjs). A session that may
+ * hold a mutant never reaches a verdict: it is closed, and every open copies the whole tree again.
  */
 
 const path = require('path');
@@ -95,11 +96,32 @@
 
 const stopOn = (what, signal) => ({ stopped: `the ${what} ended on ${signal}, so the batch stopped` });
 
+/**
+ * Take over the session the record before this one left open (run-record-turn.cjs), once the
+ * ledger's paths that moved since are in it. One whose copy is not the tree, or a send into it that
+ * failed, is closed, and this batch opens its own.
+ */
+function takeLeft(hs) {
+  const { session } = hs;
+  const left = hs.turn && hs.turn.takeOver(session.tree, session.hold);
+  if (!left) return {};
+  Object.assign(hs, { env: { INFERNO_TREE: session.tree, INFERNO_SESSION: left.dir }, started: true, sessions: 1 });
+  const failed = left.stale ? { signal: null } : send(hs, left.paths, 'send-ledger');
+  if (!failed) return {};
+  const closed = closeOnce(hs);
+  Object.assign(hs, { started: false, sessions: 0 });
+  return failed.signal ? stopOn(`send of ${failed.rel}`, failed.signal) : closed;
+}
+
 /** Open the session unless it was; `{stopped}` when the batch must stop, `{}` otherwise. */
 function openOnce(hs) {
   if (hs.started) return {};
   const { session } = hs;
   if (unseal(session).length > 0) return { stopped: UNSEALED };
+  // The commit whose copy the session holds: read before the open copies the tree and waits.
+  hs.head = lib.git(session.tree, ['rev-parse', 'HEAD']);
+  const taken = takeLeft(hs);
+  if (taken.stopped || hs.started) return taken;
   const dir = session.log('host-session').replace(/\.log$/, '');
   fs.mkdirSync(dir, { recursive: true });
   hs.env = { INFERNO_TREE: session.tree, INFERNO_SESSION: dir };
@@ -112,9 +134,16 @@
   return {};
 }
 
-/** Close the session when it was opened, once after the batch's last entry; `{stopped}` when a signal ended the close, `{}` otherwise. */
-function closeOnce(hs) {
+/**
+ * Close the session when it was opened, once after the batch's last entry; `{stopped}` when a signal ended the close, `{}` otherwise.
+ * After a batch that ran `whole`, a session whose copy is whole goes to the next record that waits in the tree instead.
+ */
+function closeOnce(hs, whole = false) {
   if (!hs.started) return {};
+  if (whole && !hs.lost && hs.turn && hs.turn.handOn(hs.session.tree, { close: hs.hosted.close, dir: hs.env.INFERNO_SESSION, head: hs.head })) {
+    hs.session.hold(null);
+    return {};
+  }
   const closed = call(hs.hosted.close, hs.env, hs.session.log('host-session-close'));
   hs.session.hold(null);
   if (closed.code !== 0) hs.notes.push(`the close of the host session ${ending(closed)}; close it on the host`);
--- /dev/null
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-record-turn.cjs
@@ -0,0 +1,81 @@
+'use strict';
+
+/**
+ * The turns of a tree's item records. A record waits in the host's line at its session's open
+ * (run-mutate-session.cjs), often far longer than its mutants run, and the reviews of other items
+ * become ready meanwhile. So an item's record that runs as its own job (run-review-job.cjs) is not
+ * refused beside another item's: it waits until no item record started before it lives in the
+ * tree, and it takes over the session the one before it leaves open, so the records of one tree
+ * take one turn in that line together.
+ *
+ * A session serves the next record only while its copy is the tree: its open copied the tree at a
+ * commit, and since then nothing outside the ledger may have moved, in a commit or beside one. The
+ * ledger's own paths, which the record before committed, are sent. A copy that may hold a mutant,
+ * and a session a signal or a stop ended, are closed as before and never handed on.
+ *
+ * A session on its way from one record to the next stands in the folder of the check sessions
+ * (run-check-session.cjs) under the next job's pid and start time, so once that job died the next
+ * step that reads the tree closes it.
+ */
+
+const fs = require('fs');
+const path = require('path');
+
+const lib = require('./run-lib.cjs');
+const jobs = require('./run-jobs.cjs');
+const { recordsOf } = require('./run-check-session.cjs');
+const { ownerOf } = require('./run-mutate-journal.cjs');
+
+/** The records running as jobs in the tree, this process's own included, in the order their processes started. */
+function recordJobs(tree) {
+  const dir = path.dirname(jobs.jobPaths(tree).job);
+  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((name) => /^review-.+-job\.json$/.test(name)) : [];
+  const at = (job) => Number(ownerOf(job.pid).start);
+  return files.map((name) => jobs.readJson(path.join(dir, name))).filter((job) => jobs.alive(job))
+    .sort((a, b) => at(a) - at(b) || a.pid - b.pid);
+}
+
+const itemJobs = (tree) => recordJobs(tree).filter((job) => job.item);
+const isMine = (job) => job.pid === process.pid;
+
+/** Block until no item record started before this job lives in the tree; false when no job file names this process. */
+function waitTurn(tree) {
+  for (let looks = 0; ; looks += 1) {
+    const at = itemJobs(tree).findIndex(isMine);
+    if (at === 0) return true;
+    // The caller that started this job writes its file just after the start.
+    if (at === -1 && looks > 4) return false;
+    jobs.sleepSync(500);
+  }
+}
+
+const handedTo = (tree, pid) => path.join(recordsOf(tree), `record-${pid}.json`);
+
+/** Leave the open session `{close, dir, head}` to the oldest item record that waits in the tree; false when none does. */
+function handOn(tree, session) {
+  const jobsNow = itemJobs(tree);
+  const next = jobsNow.some(isMine) ? jobsNow.find((job) => !isMine(job)) : null;
+  if (!next) return false;
+  fs.mkdirSync(recordsOf(tree), { recursive: true });
+  fs.writeFileSync(handedTo(tree, next.pid), `${JSON.stringify({ ...ownerOf(next.pid), ...session, tree })}\n`);
+  return true;
+}
+
+/**
+ * The session the record before left to this process, with `paths`, the ledger's paths that moved
+ * since its open, or null. `stale` says a path outside the ledger moved too, so its copy is not the
+ * tree. `hold` records it in the batch's journal before its file here goes, so a kill between closes it.
+ */
+function takeOver(tree, hold) {
+  const file = handedTo(tree, process.pid);
+  const left = jobs.readJson(file);
+  if (!left) return null;
+  hold({ close: left.close, dir: left.dir });
+  fs.rmSync(file, { force: true });
+  // The tree against that commit, and each new file by its own name: git status names a new folder alone.
+  const list = (args) => lib.gitLines(tree, ['-c', 'core.quotePath=off', ...args]);
+  const paths = [...list(['diff', '--name-only', left.head]), ...list(['ls-files', '--others', '--exclude-standard'])];
+  return { ...left, paths, stale: paths.some((rel) => !lib.inLedger(rel)) };
+}
+
+module.exports = { handOn, recordJobs, takeOver, waitTurn };
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review.cjs
@@ -124,7 +124,7 @@
       ...contract.lines,
       ...(quality ? [...quality.lines, lens.ONE_MESSAGE] : []),
       `then ${recordStartCall(tree, item.id, Boolean(quality))} records ${quality ? 'both files' : 'it'} as its own process, ` +
-        `and ${recordWaitCall(tree, item.id)} blocks on it`,
+        `also while another item's record runs, and ${recordWaitCall(tree, item.id)} blocks on it`,
       ...(named ? [] : [`no proof for ${item.id}, so its reviewer runs the item's tests itself: ${verify} writes one, and review again names it`]),
     ],
   };
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-job.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-job.cjs
@@ -15,15 +15,15 @@
  *
  * The batch changes the tree's files in place, and a caller blocked on the record started nothing
  * beside it. A caller of a job does, so while a record job runs it keeps out of its tree every
- * call that would race it. A second record, of any item or of the intent, would meet the batch's
- * journal and leave its own mutants owed. verify-item and integrate run checks that may read a
+ * call that would race it. A second record would meet the batch's journal and leave its own mutants
+ * owed, so the job of another item waits for its turn in the tree (run-record-turn.cjs), and any
+ * other second record is refused. verify-item and integrate run checks that may read a
  * planted mutant, and integrate's own guard sees a batch only while its journal is open. The gate
  * was refused by the record's pending review file all along; it now names the wait. A dispatch
  * and a commit of another item's own files stay free: neither runs a check, and neither writes a
  * file the batch breaks or the record commits.
  */
 
-const fs = require('fs');
 const path = require('path');
 
 const lib = require('./run-lib.cjs');
@@ -32,6 +32,8 @@
 const { reviewIntent } = require('./run-intent-review.cjs');
 const { recoverInterrupted } = require('./run-mutate.cjs');
 const { TransitionError } = require('./state-transition.cjs');
+const { closeLeft } = require('./run-check-session.cjs');
+const { recordJobs, waitTurn } = require('./run-record-turn.cjs');
 const { recordStartCall, recordWaitCall } = require('./run-call.cjs');
 
 const { RunError } = lib;
@@ -52,16 +54,12 @@
   return { job: `${stem}.json`, result: `${stem}.result.json`, log: `${stem}.log` };
 }
 
-/** The record job running in the tree, other than this process, or null. */
-function running(tree) {
-  const dir = path.dirname(jobs.jobPaths(tree).job);
-  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((name) => /^review-.+-job\.json$/.test(name)) : [];
-  return files.map((name) => jobs.readJson(path.join(dir, name))).find((job) => jobs.alive(job) && job.pid !== process.pid) || null;
-}
-
-/** Refuse, with the wait on it, a call that would race the record job running in `tree`. */
-function refuseRacing(tree) {
-  const job = running(tree);
+/**
+ * Refuse, with the wait on it, a call that would race a record job running in `tree`. The job of
+ * item `queued` races no other item's record: it waits for its turn behind it (run-record-turn.cjs).
+ */
+function refuseRacing(tree, queued = null) {
+  const job = recordJobs(tree).find((one) => one.pid !== process.pid && !(queued && one.item && one.item !== queued));
   if (!job) return;
   throw new RunError(`a record of ${named(job.item)} is running in this tree (pid ${job.pid}, started ${job.started}); ` +
     `wait for it: ${recordWaitCall(tree, job.item)}`, 'RECORD_RUNNING');
@@ -79,6 +77,8 @@
   const tree = treeOf(options);
   const id = options.item;
   const paths = recordPaths(tree, id);
+  const [before] = id ? recordJobs(tree) : [];
+  const behind = before ? [`it runs after the record of ${named(before.item)}, in the same host session when only the ledger moves meanwhile`] : [];
   const carried = CARRIED.flatMap((flag) => {
     const value = options[flag.slice(2).replace(/-/g, '_')];
     return value ? [flag, value] : [];
@@ -87,7 +87,7 @@
   return {
     exit: 0,
     payload: job,
-    out: [`record of ${named(id)} started pid ${job.pid}`, `log ${paths.log}`, `result ${paths.result}`, `wait with: ${recordWaitCall(tree, id)}`],
+    out: [`record of ${named(id)} started pid ${job.pid}`, ...behind, `log ${paths.log}`, `result ${paths.result}`, `wait with: ${recordWaitCall(tree, id)}`],
   };
 }
 
@@ -99,13 +99,18 @@
  * stdout. A crash prints none, so the wait reads a job that did not finish and points at its log.
  */
 async function asJob(options) {
+  const tree = treeOf(options);
   try {
-    refuseRacing(treeOf(options));
+    // A job whose own file never appears was started by hand: it queues behind nobody and is refused as before.
+    refuseRacing(tree, options.item && waitTurn(tree) ? options.item : null);
     const { exit, payload, out } = await foreground(options);
     return jobResult({ exit, payload, out });
   } catch (error) {
     if (!(error instanceof RunError) && !(error instanceof TransitionError)) throw error;
     return jobResult({ refused: { code: error.code, message: error.message, exit: error.exit } });
+  } finally {
+    // A session the record before left to this one, and this record never took, is closed here.
+    closeLeft(tree);
   }
 }
 
@@ -160,7 +165,7 @@
   }
   if (options.job) return asJob(options);
   if (options.wait) return wait(options);
-  if (options.reviewer || options.rerun) refuseRacing(treeOf(options));
+  if (options.reviewer || options.rerun) refuseRacing(treeOf(options), options.detach ? options.item : null);
   if (options.detach) return start(options);
   return foreground(options);
 }
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-job.test.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-job.test.cjs
@@ -149,7 +149,7 @@
   assert.equal(help.code, 0, shown(help));
   for (const line of [
     "  node run.cjs review [--item <id>] --tree <dir> --reviewer <agent-id> [--quality-reviewer <agent-id>] --detach start that record, its mutants first, " +
-      "as its own process: 2 while another record runs in the tree",
+      "as its own process, after the record of another item that runs in the tree: 2 while one of the same item or of the intent runs there",
     "  node run.cjs review [--item <id>] --tree <dir> --wait [--minutes <n>] block on the record started for the item, or for the intent without --item: " +
       "its exit code and output, 4 still running (default 9 min)",
     "                    review --wait: the same for the record",
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-warm.test.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-warm.test.cjs
@@ -49,7 +49,7 @@
   assert.match(first.out, /^dispatch specsmd-inferno-reviewer model model-review item a-one$/m);
   assert.doesNotMatch(first.out, /^resume /m);
   assert.match(first.out, new RegExp(`^then run\\.cjs review --item a-one --reviewer <agent-id> --detach --tree ${fixture.root} records it as its own process, ` +
-    `and node \\S+/run\\.cjs review --item a-one --wait --tree ${fixture.root} blocks on it$`, "m"));
+    `also while another item's record runs, and node \\S+/run\\.cjs review --item a-one --wait --tree ${fixture.root} blocks on it$`, "m"));
 });
 
 test("the record writes the reviewer's id beside the tree and the commit", () => {
```

The test, `S/run-review-job-turns.test.cjs`:

```js
const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

const { git, run, write } = require("./review-fixture.cjs");
const { CAUGHT_ONE, CONFIG, REVIEW, STRONG_TWO, itemSpec, mutantRepo, proposal, read, withMutants } = require("./run-review-mutants-fixture.cjs");
const { REMOTE, sessionBlock } = require("./run-mutate-session-fixture.cjs");
const { writeFile } = require("./test-write.cjs");

// A host session copies the tree and then waits in the machine's line, which can take hours for a
// batch of minutes. The records of two items of one tree take one such turn together: a record
// started while another item's record runs waits for it in the tree and runs next in the session
// that record leaves open, when nothing but the ledger moved since that session was opened.

const REVIEW_TWO = ".specs-inferno/intents/alpha/reviews/a-two.yaml";
const QUALITY_TWO = ".specs-inferno/intents/alpha/reviews/quality/a-two.yaml";
const HOST = `${CONFIG}mutate:\n${sessionBlock()}`;
const through = (entry) => entry.replace("test: node checks", "test: node remote.cjs direct node checks");
const TWO = "item: a-two\nverdict: clean\nfiles: [src/b.ts, checks/b.expect]\nmutants:\n" +
  through(proposal(1, { file: "src/b.ts", find: "b = 2", replace: "b = 9", expect: "checks/b.expect", says: "b reads two" }));
const shown = (result) => result.out + result.err;
const beside = (fixture, name) => path.join(path.dirname(fixture.root), name);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** The host with a session and a pending first review of each of its two items; `act` makes the fake wrapper's calls misbehave. */
function twoReviews(act = "open@1=hold") {
  process.env.FAKE_ACT = act;
  process.env.FAKE_WATCH = "src/a.ts,src/b.ts,.specs-inferno/state.yaml";
  const fixture = mutantRepo({ config: HOST, files: { "remote.cjs": REMOTE, "checks/b.expect": "src/b.ts b = 2\n" } });
  write(fixture.root, ".specs-inferno/intents/alpha/work-items/a-two.md", itemSpec("a-two", ["b reads two"], ["src/b.ts", "checks/b.expect"]));
  git(fixture.root, ["commit", "-qam", "a-two's criterion"]);
  write(fixture.root, REVIEW, withMutants(through(CAUGHT_ONE), through(STRONG_TWO)));
  write(fixture.root, REVIEW_TWO, TWO);
  // The one file of its folder, which git status names without the file.
  write(fixture.root, QUALITY_TWO, "item: a-two\nverdict: clean\nfiles: [src/b.ts]\n");
  return fixture;
}

const calls = (fixture, mode) => (fs.existsSync(beside(fixture, "calls.log")) ? fs.readFileSync(beside(fixture, "calls.log"), "utf8") : "")
  .split("\n").filter(Boolean).map((line) => JSON.parse(line)).filter((call) => call.call === mode);
const start = (fixture, item) => run(fixture, ["review", "--item", item, "--tree", fixture.root, "--reviewer", `rev-${item}`,
  ...(item === "a-two" ? ["--quality-reviewer", "rev-q"] : []), "--detach"]);
const wait = (fixture, item) => run(fixture, ["review", "--item", item, "--tree", fixture.root, "--wait", "--minutes", "1"]);
const release = (fixture) => writeFile(beside(fixture, "release"), "");

/** Resolve once `done()` holds, within ten seconds. */
async function until(done, what) {
  for (let i = 0; i < 400; i += 1) {
    if (done()) return;
    await sleep(25);
  }
  assert.fail(what);
}

/** Start both records, the second while the first stands in the machine's line, run `then`, and let the line move. */
async function both(fixture, then = () => {}) {
  const one = start(fixture, "a-one");
  assert.equal(one.code, 0, shown(one));
  await until(() => calls(fixture, "open").length === 1, "the first record never asked for its session");
  const two = start(fixture, "a-two");
  try {
    await then(two);
  } finally {
    release(fixture);
  }
  return two;
}

test("two records of one tree take one session of the host between them", async () => {
  const fixture = twoReviews();
  const two = await both(fixture);
  const first = wait(fixture, "a-one");
  assert.equal(first.code, 0, shown(first));
  // A record refused while the other ran is started again once it ended, as its refusal says.
  if (two.code !== 0) start(fixture, "a-two");
  const second = wait(fixture, "a-two");
  assert.equal(second.code, 0, shown(second));
  assert.match(first.out, /^mutants: 2 ran, 2 caught, 0 survived/m);
  assert.match(second.out, /^mutants: 1 ran, 1 caught, 0 survived/m);
  assert.equal(calls(fixture, "open").length, 1, `${calls(fixture, "open").length} sessions opened for two records, and the second start said: ${shown(two)}`);
  assert.equal(calls(fixture, "close").length, 1);
});

test("a record started while another item's record runs waits for it, runs next, and keeps out what a running record keeps out", async () => {
  const fixture = twoReviews();
  const tree = fixture.root;
  const two = await both(fixture, (started) => {
    assert.equal(started.code, 0, shown(started));
    assert.match(started.out, /^record of item a-two started pid \d+$/m);
    assert.match(started.out, /^it runs after the record of item a-one, in the same host session when only the ledger moves meanwhile$/m);
    const raced = [
      ["review", "--item", "a-two", "--reviewer", "rev-3", "--detach"], ["review", "--item", "a-two", "--reviewer", "rev-3"],
      ["review", "--reviewer", "rev-i", "--detach"], ["verify-item", "a-two"], ["integrate", "--item", "a-one"], ["gate"],
    ];
    for (const args of raced) {
      const refused = run(fixture, [...args, "--tree", tree]);
      assert.equal(refused.code, 2, `${args.join(" ")}\n${shown(refused)}`);
      assert.match(refused.err, /^ERROR \[RECORD_RUNNING\] a record of item a-(?:one|two) is running in this tree /m, args.join(" "));
    }
  });
  assert.equal(two.code, 0);
  assert.equal(wait(fixture, "a-one").code, 0);
  assert.equal(wait(fixture, "a-two").code, 0);
  const [first, second, third] = calls(fixture, "run");
  assert.ok(second.session === first.session && third.session === first.session, "one session served all three mutants");
  // The second record's mutant ran on the tree as it stood then: no mutant of the first in it, and the ledger its record wrote.
  assert.deepEqual([third.held["src/a.ts"], third.held["src/b.ts"]], ["export const a = 1;\nexport const a2 = 2;\n", "export const b = 9;\n"]);
  assert.match(third.held[".specs-inferno/state.yaml"], /id: a-one\n(?:.*\n)*?\s*review: clean\n/);
  assert.ok(calls(fixture, "send").some((call) => call.file === QUALITY_TWO), "a new file went in by its own name");
  assert.match(read(tree, ".specs-inferno/state.yaml"), /id: a-two\n(?:.*\n)*?\s*review: clean\n/);
  assert.equal(git(tree, ["status", "--porcelain"]), "");
  assert.deepEqual(fs.readdirSync(fixture.cache, { recursive: true }).filter((rel) => /check-sessions\/.+\.json$|mutate-journal\.json$/.test(String(rel))), []);
});

test("a commit outside the ledger since the open ends the session, and the next record opens its own on the tree as it stands", async () => {
  const fixture = twoReviews();
  await both(fixture, () => {
    write(fixture.root, "docs/b.md", "landed beside the record\n");
    git(fixture.root, ["commit", "-qm", "another item's own file", "--", "docs/b.md"]);
  });
  assert.equal(wait(fixture, "a-one").code, 0);
  const second = wait(fixture, "a-two");
  assert.equal(second.code, 0, shown(second));
  assert.deepEqual([calls(fixture, "open").length, calls(fixture, "close").length], [2, 2]);
  assert.equal(fs.readFileSync(beside(fixture, "remote/docs/b.md"), "utf8"), "landed beside the record\n");
});

test("a session that may still hold a mutant is closed and never handed on", async () => {
  // The first record's fourth send puts its second file back; it fails, so the copy may keep that mutant.
  const fixture = twoReviews("open@1=hold,send@4=fail");
  await both(fixture);
  assert.equal(wait(fixture, "a-one").code, 0);
  const second = wait(fixture, "a-two");
  assert.equal(second.code, 0, shown(second));
  assert.deepEqual([calls(fixture, "open").length, calls(fixture, "close").length], [2, 2]);
  assert.equal(calls(fixture, "run")[2].held["src/a.ts"], "export const a = 1;\nexport const a2 = 2;\n");
});

test("a record with no use for the session it was left, or refused before its mutants, closes it", async () => {
  for (const body of [TWO.replace("node remote.cjs direct ", ""), TWO.replace('find: "b = 2"', 'find: "b = 5"')]) {
    const fixture = twoReviews();
    write(fixture.root, REVIEW_TWO, body);
    await both(fixture);
    assert.equal(wait(fixture, "a-one").code, 0);
    wait(fixture, "a-two");
    await until(() => calls(fixture, "close").length === 1, "the session the first record left was never closed");
    assert.equal(calls(fixture, "open").length, 1);
  }
});
```

What was run, on Delta at nice 19, one named file at a time, from 2026-12-23 23:51Z to 2026-12-24 00:07Z, the last time on a fresh export of `fb8322bf` with the diff and the test as quoted here:

- On the tip the first four cases are red. The fifth passes there for another reason, since no session is ever handed on.
- With the diff all five pass, and so do the 225 tests of the 21 suites that read these files, among them the record job (9), the host session (38), the batch (18), the review and its lenses (66), the printed calls (11) and integrate and the gate in a session (17).
- Each guard was taken out alone, and one case went red each time: the stale rule (case 3), the whole copy (case 4), `closeLeft` at the job's end (case 5), the sent ledger, the new files by name and the queue itself (case 2).

Not run: the vitest suites under `src/__tests__`, and a handover on a real wrapper. The first host's wrapper was read for it: its holder runs apart from the call that opened it (`setsid`), every call finds the session through `INFERNO_SESSION`, and the session ends by itself after 900 s without a command or at 6 h.

## Weighed and not chosen

- **One call for several items** (`review --items a,b,c`). It names its items when it starts. In the evidence they became ready over 46 min, so the call either waits for the last or leaves it out. A stop in one item's mutants would also end the batch of all.
- **A session the caller opened, read from the environment.** The record does not know which commit that session copied, so a stale copy gives verdicts on bytes nobody has, the harm of row 0dk. And nobody closes it once the caller is gone.
- **One session over commits of code, with those files sent too.** The copy's HEAD and index stay at the open's commit, so a test that reads git judges another tree. So a commit of code ends the session.

## What it meets

- **Row 0bw**, step 10 and its test, kept a record of another item out of the proof tree. Both now say that a detached one waits its turn there. With both rows built a commit in the live tree no longer ends the session, since the records run in the proof tree.
- **Row 0at**, point 2, refuses a record while an integrate, a gate or a lane runs. That check belongs at the record's start and once more in `asJob`, after its turn has come.
- **Row 0dq** refuses a builder while a printed round has no record. Each record's wait is then its builder's wait too, so this row is built with it or before it.
- **Row 0dk** files a check under the bytes of the open. Point 3 holds mutants to the same rule across records.

## Which part is the flow and which the host

How many turns the records of a tree take is the flow's. How long one turn waits is the host's queue. A record whose tests all run in place opens no session at all, and which tests do so is the host's own `mutate.wrapped`.

## Until it is built

- Write a mutant's test in the form `mutate.wrapped` runs in place, wherever that test starts no process. A record of such tests alone takes no turn.
- Build a fix in a copy of the tree while its round's record waits, and land it once that record is in.
- A round that goes unrecorded to save its turn counts no miss. Call the oracle by hand when one of its findings comes back.
