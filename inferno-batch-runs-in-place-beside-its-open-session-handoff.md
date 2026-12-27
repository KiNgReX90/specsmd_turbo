# Handoff: a batch runs entries in place while its host session stands open, and the machine it holds does nothing

Row 0fp, at main `80fe3051`, here the tip. It is the same at `12ef5060`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

`mutate --batch` opens one session of the host's wrapper for every entry whose test goes through it, and that session holds a machine until it closes. `runAll` (`S/run-mutate-batch.cjs`) runs the checks on the tree as it is, then the shared Rust build, then `runOwn`: every entry on a build or a run of its own in the order of the file, and after those the other entries the session serves. The close comes behind the last one.

So an entry that runs in place keeps the machine idle whenever something opened the session before it: the shared Rust build, a Rust entry on a build of its own, or a check with `exit: true`. It is the same where the record before left its session open. This record takes it at the first entry it has for it, and its checks and its entries in place come before that.

An entry in place can wait itself. On the first host a test written behind the wrapper by hand is in place for the flow. It then waits in the line of another machine, while the session holds this one.

## Evidence

- The first host, Delta, 27 December 2026, on `12ef5060`. The session of one record opened at 03:33:00Z and served its last entry until 03:48:33Z. The two entries behind it ran in place until 04:03:00Z, and the session closed at 04:03:04Z. The machine was idle for 868 s, and six runs waited for it.
- The same day on `80fe3051`: a record that was left a session ran a check of 17 s in place before its first command in it, from 04:17:34Z to 04:17:51Z, and an entry of 18 s in the middle, from 04:23:07Z.
- Of the 248 sessions of batches whose logs still stand on Delta, four stood open beside entries in place, for 934 s together.
- The smallest case, on the flow's own fixture: a check, a Rust entry through the wrapper, an entry in place and another through the wrapper. The tip runs `check check open run run here here run run close`. With the diff it is `open run run run run close check check here here`.

## How to fix

1. Run a batch in two parts: the entries its session serves, then the others. Each part runs its checks on the tree as it is, its shared Rust build and its own runs, in that order, as the whole batch does now.
2. Close the session, or leave it to the next record, right behind the last entry it serves.
3. `closeOnce` forgets the session it closed or handed on. The close on every exit would otherwise reach a session that is another record's by then.

What must not change: each entry has the runs it has now, its test on the tree as it is and on its mutant, in the same place. The rows stand in the order of the file. A session closes on every exit, and one that may hold a mutant goes to nobody.

It proves nothing less, since no run and no verdict goes. Two rare batches cost more. One with Rust entries in both places counts two shared builds, where one count stood for a build in each place. And a test that is red with every switch off, met in the second part, stops the batch without a verdict as it does now, when the first part has run already.

Decided: the entries in place go behind the close and not before the open. Both leave the machine to others. Before the open, the record would join the machine's line later, by as long as those entries take. A session it was left would stand idle for them as well.

What stays: where a record waits behind this one, the session goes to it behind the last entry and stands idle while this batch finishes in place, as now. Closing it there would send that record to the back of the line. A host that ends an idle session loses nothing by it, since a send into a session that is gone makes the next record open its own.

Tried with the diff below. Two new tests in `run-mutate-session.test.cjs`, both red at the tip: no entry in place while the session is open, and a session taken over serves its entries first. One test of `run-mutate-session-paths.test.cjs` pinned the old order, a seal that an entry in place broke before the session opened. It now says that such a batch stops before its next entry, with the session closed before both. Green over the nine open diffs: `run-mutate-session` 28, `run-mutate-session-paths` 11, `run-review-job-turns` 16, `run-mutate-batch` 19, `run-mutate-check` 17. Green on the tip alone: the same, and 56 more test files of the runner's checks, mutants, records and probes. The whole suite did not run with it.

```diff
--- a/S/run-mutate-batch.cjs
+++ b/S/run-mutate-batch.cjs
@@ -16,8 +16,9 @@
  * in-place build of its own, and every other language runs its test once in place. When the host
  * names a session of its test wrapper (run-mutate-session.cjs), every entry whose test goes through
  * that wrapper runs in one session of it for the whole batch instead: the control and the switched
- * runs of the shared build, each entry on a build of its own in its turn, then the other entries,
- * after every entry that runs in place. A batch of fewer such entries than the host's `from` opens none.
+ * runs of the shared build, each entry on a build of its own in its turn, then the other entries. They
+ * go first and the session goes with the last of them, so it never holds its machine beside an entry that
+ * runs in place. A batch of fewer such entries than the host's `from` opens none.
  * Every test runs through the host's `mutate.run` wrapper when it names one, and a red run of a
  * check the host lists reads caught when it printed its finding line (run-mutate-host.cjs). An
  * entry that says `check: true` runs as written, in place, after its check ran once on the tree as
@@ -281,9 +282,23 @@ async function runOwn(hs, entries, plans, state) {
   return {};
 }
 
+/** The entries of one place to their verdicts: each check once on the tree as it is, the switched entries, then every entry on its own. */
+async function runPart(hs, entries, plans, state) {
+  const ask = (e) => {
+    state.asked += 1;
+    const label = `unmutated-${state.asked}`;
+    return e.exit ? askAsIs(hs, e, label) : { run: runOf(hs, e, '', label) };
+  };
+  const first = await baselines(hs.session, entries, hs.signalled, ask);
+  if (first.stopped) return first;
+  hs.base = first.base;
+  const out = await runSwitched(hs, entries, plans, state);
+  return out.stopped ? out : runOwn(hs, entries, plans, state);
+}
+
 /**
- * The switched entries, then every entry on its own; the host's one session closes after the last
- * entry it serves, on every exit, or goes to the next record that waits in the tree (run-record-turn.cjs).
+ * Every entry the host's one session serves, then the others. The session closes after the last entry it
+ * serves, on every exit, or goes to the next record that waits in the tree (run-record-turn.cjs).
  * A stop that comes `bare` leaves every entry with no verdict.
  */
 async function runAll(session, sealed, entries, plans, groups) {
@@ -293,18 +308,17 @@ async function runAll(session, sealed, entries, plans, groups) {
     config: groups.config, missing: new Map(), asIs: new Map(), asIsBuilds: 0,
     turn,
   });
-  const state = { builds: 0 };
+  const state = { builds: 0, asked: 0 };
   let out = {};
-  let whole = false;
   try {
-    const joined = joinLeft(hs, plans);
-    const first = joined.stopped ? joined : await baselines(session, entries, signalled, (e, label) => (e.exit ? askAsIs(hs, e, label) : { run: runOf(hs, e, '', label) }));
-    hs.base = first.base;
-    out = first.stopped ? first : await runSwitched(hs, entries, plans, state);
-    if (!out.stopped) out = await runOwn(hs, entries, plans, state);
-    whole = !out.stopped;
+    out = joinLeft(hs, plans);
+    const [there, here] = [true, false].map((served) => entries.filter((e) => hs.tests.has(e.k) === served));
+    if (!out.stopped) out = await runPart(hs, there, plans, state);
+    // An open session holds its machine, so it goes before an entry that runs elsewhere.
+    if (!out.stopped) out = closeOnce(hs, true);
+    if (!out.stopped) out = await runPart(hs, here, plans, state);
   } finally {
-    const closed = closeOnce(hs, whole);
+    const closed = closeOnce(hs);
     if (closed.stopped && !out.stopped) out = closed;
   }
   return {
--- a/S/run-mutate-session-paths.test.cjs
+++ b/S/run-mutate-session-paths.test.cjs
@@ -122,16 +122,17 @@ test("a seal that cannot go back after a session's mutant stops the batch before
   assertSealed(f);
 });
 
-test("a seal that cannot go back before a session opens stops the batch with no session opened", (t) => {
+test("a seal that cannot go back after an entry in place stops the batch before the next one, with the session closed before both", (t) => {
   const f = sealedSession(t);
   const config = outsideConfig(f, sealConfig(`node seal.cjs ${VALUE}`, { extra: sessionBlock() }));
   const result = sessionBatch(f, [
     { criterion: "AC1", file: VALUE, line: 1, find: "1", replace: "2", test: `node check.cjs any && chmod a-w ${f.lock.rel}` },
     { criterion: "AC2", file: "src/plain.txt", line: 1, find: "x", replace: "y", test: wrapped("node check.cjs any") },
+    { criterion: "AC3", file: "src/plain.txt", line: 1, find: "x", replace: "z", test: "echo '{\"call\":\"here\"}' >> ../calls.log; node check.cjs any" },
   ], { config, json: true });
   assert.equal(result.code, 2, result.out + result.err);
   assert.equal(result.payload.stopped, "the batch stopped, since a seal could not be put back");
-  assert.deepEqual(calls(f), []);
+  assert.deepEqual(calls(f).map((call) => call.call), ["open", "send", "run", "send", "close"], "the third entry never ran");
   fs.chmodSync(path.join(f.tree, f.lock.rel), 0o644);
 });
 
--- a/S/run-mutate-session.cjs
+++ b/S/run-mutate-session.cjs
@@ -172,6 +172,7 @@ const sound = (hs) => !hs.lost && ![...hs.verdicts.values()].some((verdict) => v
  */
 function closeOnce(hs, whole = false) {
   if (!hs.started) return {};
+  hs.started = false;
   if (whole && sound(hs) && hs.turn.handOn(hs.session.tree, hs.hosted, { dir: hs.env.INFERNO_SESSION, head: hs.head })) {
     hs.session.hold(null);
     return {};
--- a/S/run-mutate-session.test.cjs
+++ b/S/run-mutate-session.test.cjs
@@ -105,6 +105,25 @@ test("a test command the match does not reach runs in place beside the session,
   assertWhole(f);
 });
 
+test("no entry runs in place while the session is open: its own entries go first, a Rust one on a build of its own among them, and it closes behind them", (t) => {
+  const lib = "pub fn beta() -> usize { 2 }\n";
+  const f = sessionTree(t, { "src/lib.rs": lib, "reads.cjs": READS_SOURCE });
+  // An entry in place says when it ran, in the log the wrapper's calls stand in.
+  const said = (word) => `echo '{"call":"${word}"}' >> ../calls.log; `;
+  const result = sessionBatch(f, [
+    { criterion: "AC1", file: "src/m.txt", line: 1, find: "1", replace: "7", test: `${said("check")}grep -q 'alpha = 1' src/m.txt`, check: true },
+    { criterion: "AC2", file: "src/lib.rs", line: 1, find: "2", replace: "8", test: wrapped("node reads.cjs '{ 2 }'") },
+    { criterion: "AC3", file: "src/m.txt", line: 2, find: "2", replace: "8", test: `${said("here")}${checks("beta = 2")}` },
+    { ...THREE[2], criterion: "AC4" },
+  ], { config: outsideConfig(f, CONFIG), json: true });
+  assert.equal(result.code, 0, result.out + result.err);
+  assert.deepEqual(result.payload.entries.map((e) => [e.criterion, e.form, e.caught]),
+    [["AC1", "classic", true], ["AC2", "classic", true], ["AC3", "classic", true], ["AC4", "session", true]], "rows in the order given");
+  const order = calls(f, null, null).map((call) => call.call).filter((call) => call !== "send");
+  assert.deepEqual(order, ["open", "run", "run", "run", "run", "close", "check", "check", "here", "here"]);
+  assertWhole(f);
+});
+
 test("a match that reaches a test command only past its start leaves that command in place", (t) => {
   const f = sessionTree(t);
   const config = outsideConfig(f, `mutate:\n${sessionBlock({ match: "remote\\.cjs direct " })}`);
@@ -317,7 +336,7 @@ test("under mutate.session.from the shared Rust build stays one build, its contr
  * Run a batch of one entry under `from: 4` in this process, as the record that waited behind another in the tree: that
  * one left it the session `left`, opened on the tree as it stood before `moved` changed it. `act` counts from there.
  */
-async function behind(t, f, { moved = () => {}, act = "" } = {}) {
+async function behind(t, f, { moved = () => {}, act = "", more = [] } = {}) {
   const before = { ...process.env };
   t.after(() => {
     for (const key of Object.keys(process.env)) if (!(key in before)) delete process.env[key];
@@ -335,7 +354,7 @@ async function behind(t, f, { moved = () => {}, act = "" } = {}) {
   writeFile(path.join(recordsOf(f.tree), `record-${process.pid}.json`), JSON.stringify({ ...owner(), dir: left, head, commands, close: session.close }));
   moved();
   const file = path.join(f.dir, "one.json");
-  writeFile(file, JSON.stringify(THREE.slice(0, 1)));
+  writeFile(file, JSON.stringify([...more, ...THREE.slice(0, 1)]));
   const result = await batch({ tree: f.tree, batch: file, config });
   assert.deepEqual(fs.readdirSync(recordsOf(f.tree)), [], "the session waits for nobody any more");
   return { left, head, result };
@@ -370,6 +389,15 @@ test("a session taken over under mutate.session.from goes on to the next record
   assert.equal(count(f, "close"), 0);
 });
 
+test("a session taken over serves its entries before the batch runs one in place", async (t) => {
+  const f = sessionTree(t);
+  const here = { criterion: "AC2", file: "src/m.txt", line: 2, find: "2", replace: "8", test: `echo '{"call":"here"}' >> ../calls.log; ${checks("beta = 2")}` };
+  const { result } = await behind(t, f, { more: [here] });
+  assert.deepEqual(result.payload.entries.map((e) => [e.form, e.caught]), [["classic", true], ["session", true]]);
+  assert.deepEqual(calls(f, null, null).map((call) => call.call).filter((call) => call !== "send"), ["open", "run", "run", "close", "here", "here"]);
+  assertWhole(f);
+});
+
 for (const [why, act, rel] of [
   ["whose copy is not the tree", "", "src/other.txt"],
   ["that refuses the ledger's paths", "send@1=fail", ".specs-inferno/note.md"],
```
