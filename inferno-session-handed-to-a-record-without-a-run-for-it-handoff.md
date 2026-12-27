# Handoff: a record leaves its open session to a record that has no run for it, and the machine stands idle

Row 0fk, at main `80fe3051`, whose `src` is that of `9410da96`, here the tip. It is the same at `12ef5060`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

A record whose mutants ran in a host session leaves that session open for the oldest item record that waits behind it in the tree (`handOn`, `S/run-record-turn.cjs:64`). It does not ask whether that record has a run for it. The session holds the host's line for the machine it runs on. Where no entry of the next record goes to that machine, the record never takes the session over, and the session is closed only when that record ends (`asJob`, `S/run-review-job.cjs`). Until then the machine does nothing, and every other tree waits in its line.

## Evidence

Host Delta, 2026-12-26, read from the records' journals and the host's lock log. Six hand-overs left the machine idle for 1,968 s together, 0.55 hours.

| Idle, UTC | Seconds | The next record |
| --- | --- | --- |
| 13:54:22 to 14:00:35 | 373 | took it over |
| 14:03:49 to 14:09:04 | 315 | took it over |
| 14:14:15 to 14:19:42 | 327 | took it over |
| 14:22:02 to 14:28:11 | 369 | `3348105`, no run for it |
| 15:31:30 to 15:36:21 | 291 | took it over |
| 15:36:39 to 15:41:32 | 293 | `3349990`, no run for it |

The two that had no run for it are 662 s of that. In the other four the time went to the next record reading its proof, which row 0ej made fast: a hand-over between items with small proofs took 14 s on the same day.

## How to fix

Leave the session only to a record that runs an entry whose test the session's `match` reaches, as the entry has it or as `mutate.run` wraps it: one its reviewer wrote, or one of its last record that runs again. Close it otherwise, as when no record waits. A review nobody can read yet may hold such an entry, so it gets the session as now.

What must not change: a record that has a run for it takes the session over and opens none of its own, and one that is refused before its mutants still closes the session it was left and says so.

Not in the diff, and not to be built: the next record prepares itself while it holds the session. The host reported that once more on 27 December, with 271 to 365 s per hand-over. Those are the hand-overs of the table, on `12ef5060`. On `80fe3051`, which holds row 0ej, a record on Delta went from its turn to its batch in 9 s (03:59:41Z, an item out of a joint proof of 8 items over 265 paths) and in 4 s (04:17:30Z). One read of that joint proof takes 8.8 s with `80fe3051` and 139.3 s with `12ef5060`, on the same tree. What was left of the second hand-over is a check that ran in place before the session's first command, which is row 0fp.

Tried with the diff below. The new test is red at the tip. The first case of "a record with no use for the session it was left" pinned the old hand-over, so it now says that such a record is left none. Green with it: `run-review-job-turns` 16, `run-mutate-session` 26, `run-review-job` 5, `run-record-tree` 14. The rest of the suite did not run with it.

```diff
--- a/S/run-record-turn.cjs
+++ b/S/run-record-turn.cjs
@@ -27,6 +27,8 @@
 const jobs = require('./run-jobs.cjs');
 const busy = require('./run-busy.cjs');
 const { recordsOf } = require('./run-check-session.cjs');
+const { reach } = require('./run-host-session.cjs');
+const { commandOf, hostOf } = require('./run-mutate-host.cjs');
 const { alive } = require('./run-mutate-journal.cjs');
 const { atomicWrite } = require('./state-store.cjs');
 
@@ -57,13 +59,31 @@
 /** The commands of a session key, by which two records know that they mean one session. */
 const commandsOf = ({ open, send, run, close }) => ({ open, send, run, close });
 
+/**
+ * Whether the record of `item` may run a test in the session of the key `hosted`: one its `match` reaches, as the entry has it or
+ * as the host's `mutate.run` wraps it. A review nobody can read yet may hold one.
+ */
+function mayUse(tree, item, { match }) {
+  // Required here, not at the top: run-review-due loads run-mutant-runs, which loads the batch and so this file.
+  const { runsOne } = require('./run-review-due.cjs');
+  try {
+    const { intents } = lib.readLedger(tree);
+    const intent = intents.find((entry) => entry.status !== 'completed' && entry.items.some((one) => one.id === item));
+    const host = hostOf(lib.readConfig(tree));
+    return runsOne(tree, intent.id, item, (test) => [test, commandOf(host, tree, test)].some((command) => reach(match, command) !== null));
+  } catch (error) {
+    return true;
+  }
+}
+
 /**
  * Leave the open session `{dir, head}` of the key `hosted` to the oldest item record that waits
- * behind this one, `head` the commit its open copied; false when none waits.
+ * behind this one, `head` the commit its open copied; false when none waits, or when that one has no
+ * run for it: it would hold the host's line and leave the session unused until its own end.
  */
 function handOn(tree, hosted, { dir, head }) {
   const next = busy.records(tree).find((job) => job.ahead.some((one) => one.pid === process.pid));
-  if (!next) return false;
+  if (!next || !mayUse(tree, next.items[0], hosted)) return false;
   const left = { pid: next.pid, start: next.start, handed: true, close: hosted.close, dir, tree, head, commands: commandsOf(hosted) };
   atomicWrite(leftFor(tree, next.pid), `${JSON.stringify(left)}\n`);
   return true;
--- a/S/run-review-due.cjs
+++ b/S/run-review-due.cjs
@@ -52,6 +52,17 @@
     last.some(strayed(itemPlaces(tree, intentId, itemId)));
 }
 
+/**
+ * Whether the record of the item runs an entry whose test `reached` takes, of what `runsAny` counts: one its reviewer wrote, or
+ * one of the last record that runs again.
+ */
+function runsOne(tree, intentId, itemId, reached) {
+  const rel = reviewPath(intentId, itemId);
+  const strays = strayed(itemPlaces(tree, intentId, itemId));
+  const again = previousEntries(tree, rel).filter((entry) => due(entry) || (entry.check === 'true' && entry.caught === 'yes') || strays(entry));
+  return [...writtenMutants(tree, rel), ...again].some((entry) => typeof entry.test !== 'string' || reached(entry.test));
+}
+
 const isPending = (tree, rel) => fs.existsSync(path.join(tree, rel)) && lib.gitLines(tree, ['status', '--porcelain', '--', rel]).length > 0;
 
 function mutantsDue(tree, options) {
@@ -80,4 +91,4 @@
   }
 }
 
-module.exports = { entriesOf, mutantsDue, runsAny };
+module.exports = { entriesOf, mutantsDue, runsAny, runsOne };
--- a/S/run-review-job-turns.test.cjs
+++ b/S/run-review-job-turns.test.cjs
@@ -13,6 +13,7 @@
 const jobs = require("./run-jobs.cjs");
 const { closeOnce } = require("./run-mutate-session.cjs");
 const { handOn, takeOver } = require("./run-record-turn.cjs");
+const { reviewPath } = require("./run-review-file.cjs");
 
 // A host session copies the tree and then waits in the machine's line, which can take hours for a
 // batch of minutes. The records of two items of one tree take one such turn together: a record
@@ -232,14 +233,14 @@
   assert.match(calls(fixture, "run").at(-1).test, /grep -q/);
 });
 
-test("a record with no use for the session it was left, or refused before its mutants, closes it and says so", async (t) => {
-  for (const [two, code] of [[TWO.replace("node remote.cjs direct ", ""), 0], [TWO.replace('find: "b = 2"', 'find: "b = 5"'), 2]]) {
+test("a record with no use for the session is left none, and one refused before its mutants closes the one it was left and says so", async (t) => {
+  for (const [two, code, left] of [[TWO.replace("node remote.cjs direct ", ""), 0, false], [TWO.replace('find: "b = 2"', 'find: "b = 5"'), 2, true]]) {
     const fixture = twoReviews(t, { two });
     await both(fixture);
     assert.equal(wait(fixture, "a-one").code, 0);
     const second = wait(fixture, "a-two");
     assert.equal(second.code, code, shown(second));
-    assert.match(shown(second), LEFT);
+    assert.equal(LEFT.test(shown(second)), left, shown(second));
     assert.deepEqual(sessions(fixture), [1, 1]);
   }
 });
@@ -367,6 +368,34 @@
   assert.deepEqual(fs.readdirSync(path.join(folder(fixture), "check-sessions")), [`record-${pids[0]}.json`]);
 });
 
+test("a session goes only to a record that has a run for it, and to one whose review nobody can read yet", async (t) => {
+  const fixture = mutantRepo();
+  const tree = fixture.root;
+  inCache(t, fixture);
+  const { alive } = jobs;
+  t.mock.method(jobs, "alive", (job) => (job && job.pid === process.pid) || alive(job));
+  const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)", "run.cjs"], { stdio: "ignore" });
+  t.after(() => child.kill("SIGKILL"));
+  await until(() => alive({ pid: child.pid }), "the process never started");
+  writeFile(path.join(folder(fixture), "review-item-a-one-job.json"), JSON.stringify({ pid: child.pid, item: "a-one", started: "then" }));
+  writeFile(path.join(folder(fixture), "review-item-z-job.json"), JSON.stringify({ pid: process.pid, item: "z", started: "before" }));
+  const review = path.join(tree, reviewPath("alpha", "a-one"));
+  const handed = (match) => handOn(tree, { close: "c", match }, { dir: "there", head: "h" });
+  assert.equal(handed(/^npm /), true, "its review is not written yet");
+  fs.mkdirSync(path.dirname(review), { recursive: true });
+  writeFile(review, `verdict: clean\nmutants:\n${proposal(1)}`);
+  assert.equal(handed(/^npm /), false, "none of its tests runs in the session");
+  assert.equal(handed(/^node checks\//), true);
+  git(tree, ["add", "-A"]);
+  git(tree, ["commit", "-qm", "recorded"]);
+  writeFile(review, "verdict: clean\nmutants: []\n");
+  assert.equal(handed(/^node checks\//), true, "an entry that never ran runs again");
+  writeFile(review, `verdict: clean\nmutants:\n${proposal(1)}    caught: yes\n`);
+  git(tree, ["commit", "-qam", "caught"]);
+  writeFile(review, "verdict: clean\nmutants: []\n");
+  assert.equal(handed(/^node checks\//), false, "what is caught and stands does not run again");
+});
+
 test("a record takes over the session left to it alone, with the ledger's moved paths, and never one whose copy is not the tree", (t) => {
   const fixture = mutantRepo();
   const tree = fixture.root;
```
