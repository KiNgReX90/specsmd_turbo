# Handoff: a mutant's test runs on the mutated tree alone unless the mutant holds a Rust switch or says check: true, so a test that was red before any mistake reads as a catch and proves its criterion

Row 0dr. Read by the first host's inferno-manager on 2026-12-22 in the code of the tip `d81c575e`, whose `src/` equals the build `915c1677` the host runs, while it counted mutants without a verdict for row 0bx. Reproduced on Alpha the same day with the script at the end. No false catch was found in the host's own logs (Evidence).

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of the tip, whose `src/` still holds the build `915c1677`. Host paths are under `~/.local/share/skoft-agents/Skoft_CRA/` on Alpha.

## What is wrong

1. **One run decides.** `runOwn` (`S/run-mutate-batch.cjs:212-244`) writes the mutant, runs its test once and reads the verdict from that run, in place or in the host's session (`S/run-mutate-session.cjs:166-198`). `verdictOf` reads caught from any summary that reports a failure (`S/run-mutate-verdict.cjs:213-218`). Nothing asks whether the test is green on the tree as it is. The single call does the same (`S/run-mutate.cjs:83-86`).
2. **The two forms that do ask say why.** A switched Rust test runs first with every switch off (`S/run-mutate-batch.cjs:109-134`). A red there stops the batch, "because it is red before any mistake" (`:10-11`). A `check: true` runs first on the tree as it is. A red there gives its mutants no verdict, "so its red on the mutant would prove nothing" (`S/run-mutate-check.cjs:41-48`).
3. **Every other entry has no such run.** That is each JavaScript, TypeScript and Svelte file, and each Rust entry no switch holds. Row 0dg's fix takes test runners out of `check: true`, so with it no JavaScript test has one.
4. **So a red with another cause counts as a catch.** A command that lacks a flag, a machine without a display and a wait that times out under load all print a failing summary. The record writes `caught: yes`, closes clean and counts the criterion as proven. No later record runs that entry again, since only one without `caught` or with `caught: no` is due (`S/run-review-mutants.cjs:76`).
5. **The later checks see part of it.** The project's own checks run their own commands, so a test that is red for everyone shows there. A red of the reviewer's own command, or of one machine at one minute, shows nowhere.

## Evidence

- **Reproduced** on the tip on Alpha on 2026-12-22 at 16:05Z and again at 16:22Z, 4 of 4, and that is the defect. A `node --test` file that asks for a display fails before any mistake. Two mutants name it, one on a line the test never reads, and both read `caught: true`. An item review whose first criterion rests on such a test records "mutants: 2 ran, 2 caught, 0 survived, 0 without a verdict", clean, with exit 0. A Rust mutant no switch holds and the single call read caught the same way. Beside them a switched Rust test stops the batch, and a check says that it is red on the tree as it is.
- **Two of the flow's own tests hold such a test unseen.** `S/run-mutate-batch-missing.test.cjs:43` greps for the mutated letter, so its test is red before the mistake and green on it, and it reads as a survivor. `S/run-mutant-runs-beside.test.cjs:135` ends on `false`.
- **No false catch found on the host.** Every batch log that stands on Delta, Alpha and Omega was read on 2026-12-22, from 2026-10-24 on. This replaces the count of that afternoon, which had left out Omega and Delta's hidden folder `.detached`. That folder holds the logs of every tree on no branch, such as a reviewer's, and 78 in 100 of Delta's red runs.
  - 5,474 JavaScript and TypeScript runs are red. In 4,513 of them, 82 in 100, a test that failed also passed in another run of the same tree within 24 h, 3,569 of those in the same batch. So it was not red on the tree as it is.
  - The other 961 cannot be judged from the logs. In 842 no pass of the failing test stands near, and in 119 the log names no failing test.
  - A test that was simply red fails every mutant that names it in the same way. 320 groups of a batch's runs on Delta failed alike, and in 282 of them the test passed near. Of the other 38, four are mutants that did not parse (row 0du). The other 34 print the test's own assertion or its error, and were not run again.
  - Of 84 red Rust runs, 31 share their tests with another. One pair failed alike, on an assertion that names what its mistakes do. It was not run again.
- **What the runs would have cost there.** One run per batch and test file is about 78 min of JavaScript and TypeScript test time in two months, beside 306 min of red runs. Nine in ten take under 14 s. The Rust runs come to about 26 min of builds. Together that is about 1.7 h of machine time (expectation, which takes one command a group). The start of each runner and of a host's wrapper comes on top and was not measured.

Hours: none. The cost is in the proof.

## How to fix

1. **Each test runs once on the tree as it is, before the first mutant it is named for.** In place that is after the seal went back. In a session it is after the open. A Rust test the shared build proved with every switch off needs no second run.
2. **Red there, none of its mutants runs.** They read no verdict: "the test is red on the tree as it is (exit <n> -> <log>), so its red on the mutant would prove nothing", the words of a check. The record writes `caught: none` with that reason, so the criterion stays owed.
3. **A run without a verdict holds for its entry alone**, such as one the machine killed or the wrapper refused. A command that is not found still skips the later entries with that test, as today.
4. **Before the mutants, not after them.** The run after the last mutant was tried first, since it spares a test that one mutant survived. It cannot run once a failed send back lost the session, and two flow tests pin that such a session's catches stand (`S/run-mutate-session.test.cjs:137`, `S/run-mutate-session-batch.test.cjs:52`).
5. **The single call** (`S/run-mutate.cjs`) runs its test once before it writes the mutant and answers in the same words.
6. **The texts.** The header of `S/run-mutate-batch.cjs` and the reviewer's text on what `caught: yes` means say it. The printed count of builds takes in the Rust build of such a run.
7. **The flow's own tests.** 86 of the 662 tests in the 58 files that run mutants differ with the change below. 84 of them count the runs, or hold, kill or signal the first one, which is now the run on the tree as it is. The two named under Evidence need a test that is green there.
8. **A survivor keeps its finding when its test is red on the tree as it is.** Point 2 gives such a rerun `caught: none`. Without this point the `major` finding of the survivor goes with it and the item records clean, exit 0: a correction that breaks the test would close the finding. So `refuseLost` (row 0bx's guard, `S/run-review-mutants.cjs`), which both records call, also stops on that reason. Nothing is recorded, the recorded `fix` stands, and the refusal sends the finding back to the builder, whose test has to be green on the tree as it is and red on that change. After that commit the same record call runs the rerun again, and the correction itself is still owed a review. A survivor with `check: true` had this way out before this row, and the point closes that too. A survivor whose rerun reads `none` for another reason, such as a build that failed or a line that is gone, still leaves with its criterion owed to the intent review.

**Order.** Rows 0du, 0ds, 0dw and 0bx go in first as one work item, then this row, then row 0dg on top. The two diffs below are written on top of those four, row 0bx's guards among them, and apply there in turn with `git apply`. A run the machine killed reads red today (row 0ds). On the tree as it is, that red would hold back every mutant of the test. The diff carries row 0du's `rel` and row 0bx's `unrun` through `judged`. A run on the tree as it is that the wrapper refused keeps the mark, so its entry stays owed. Rows 0be and 0bl change the same places later: 0be the wait for a held signal before each run, 0bl where a check runs.

**Tried on an export of the tip** on Alpha on 2026-12-22, points 1 to 3. Fitted on 2026-12-24 to the four rows before it, with point 5 added. The seven tests below are green with both diffs, and so are the 21 cases of those four rows on the same tree, with row 0dg's diff on top as well. The last two tests, of point 8, are red without the second diff. The 86 differences were sorted by script, and the 21 it could not place were read. The count of 86 is of points 1 to 3 on the bare tip. One of them was met again on 2026-12-24: `S/run-mutate-check.test.cjs:45` pins that "a runner's test runs once" and now needs two. Not tried: point 6, and the 86 tests changed.

```diff
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate-batch.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate-batch.cjs
@@ -46,13 +46,13 @@ const { afterRecovery, openSession, recoverInterrupted } = require('./run-mutate
 const { readBatch } = require('./run-mutate-entries.cjs');
 const { applySwitches, blame, planRust, runsCompiled } = require('./run-mutate-rust.cjs');
 const { readLog, verdictOf } = require('./run-mutate-verdict.cjs');
-const { reseal, sealOf } = require('./run-mutate-seal.cjs');
+const { reseal, sealOf, unseal } = require('./run-mutate-seal.cjs');
 const {
   closeOnce, hostSession, inSession, noVerdict, openOnce, runIn, sessionOf, sessionTests, syncBack, syncBuild, unsealedVerdict,
 } = require('./run-mutate-session.cjs');
 const { commandOf, hostOf } = require('./run-mutate-host.cjs');
 const { leftBehind, settle, snapshot } = require('./run-mutate-left.cjs');
-const { CHECK_READ, baselines, placed, unproven } = require('./run-mutate-check.cjs');
+const { CHECK_READ, baselines, leaveUnrun, placed, redAsIs, unproven } = require('./run-mutate-check.cjs');
 
 const { RunError } = lib;
 const OFF = 'unset INFERNO_MUTANT; ';
@@ -114,6 +114,7 @@ async function control(hs, switched, round) {
     const signal = await signalled(session);
     if (signal) return { signal };
     const run = runOf(hs, e, OFF, `control-${round}-${index + 1}`);
+    if (run && run.code === 0 && !run.signal) hs.asIs.set(e.command, null);
     if (!run || (run.code === 0 && !run.signal)) continue;
     const { test } = e;
     const text = readLog(run.log);
@@ -222,6 +223,16 @@ async function runOwn(hs, entries, plans, state) {
     }
     const signal = await signalled(session);
     if (signal) return { stopped: signal };
+    if (unseal(session).length > 0) return { stopped: 'the batch stopped, since a seal could not be put back' };
+    const red = redAsIs(hs, e, (label) => execute(hs, e, OFF, label));
+    if (red) {
+      const out = leaveUnrun(hs, e, red);
+      remember(hs, e);
+      if (out.stopped) return out;
+      continue;
+    }
+    const held = await signalled(session);
+    if (held) return { stopped: held };
     const line = session.original(e.rel).split('\n')[e.n - 1];
     session.write(e.rel, new Map([[e.n, line.slice(0, e.col) + e.replace + line.slice(e.col + e.find.length)]]));
     const failed = reseal(session, sealed, [e.rel], `own-${e.k}`);
@@ -251,7 +262,7 @@ async function runAll(session, sealed, entries, plans, groups) {
   const verdicts = new Map();
   const hs = hostSession({
     session, sealed, hosted: groups.hosted, carried: Boolean(groups.host.run), tests: groups.tests, checks: groups.host.checks, verdicts, signalled,
-    config: groups.config, missing: new Map(),
+    config: groups.config, missing: new Map(), asIs: new Map(),
   });
   const state = { builds: 0 };
   let out = {};
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate-check.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate-check.cjs
@@ -65,4 +65,30 @@ async function baselines(session, entries, signalled) {
 /** Why a check entry reads no verdict before its mutant runs, or null. */
 const unproven = (base, e) => (e.check ? e.refused || base.get(e.test) || null : null);
 
-module.exports = { CHECK_HOW, CHECK_READ, baselines, placed, unproven };
+/** Why a test that is red before any mistake gives its mutant no verdict. */
+const redThere = (run) => `the test is red on the tree as it is (exit ${run.code} -> ${run.log}), so its red on the mutant would prove nothing`;
+
+/**
+ * The verdict of `e` when its test is not green on the tree as it is, null when it is. Each test
+ * runs there once, by `run(label)`, before the first mutant it is named for: a red there has another
+ * cause than any mistake. A run with no verdict of its own, such as one the machine killed or the
+ * wrapper refused, holds for `e` alone, so the next mutant asks again. A check had its run before
+ * the batch.
+ */
+function redAsIs(hs, e, run) {
+  if (e.check) return null;
+  if (!hs.asIs.has(e.command)) {
+    const read = run(`asis-${e.k}`);
+    if (read.caught === null) return read;
+    hs.asIs.set(e.command, read.caught ? { ...read, caught: null, why: redThere(read) } : null);
+  }
+  return hs.asIs.get(e.command);
+}
+
+/** Keep `red`, the verdict `redAsIs` gave `e`; `{stopped}` when a signal ended that run. */
+function leaveUnrun(hs, e, red) {
+  hs.verdicts.set(e.k, red);
+  return red.signal ? { stopped: `the run of ${e.test} on the tree as it is ended on ${red.signal}, so the batch stopped` } : {};
+}
+
+module.exports = { CHECK_HOW, CHECK_READ, baselines, leaveUnrun, placed, redAsIs, redThere, unproven };
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate-session.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate-session.cjs
@@ -45,6 +45,7 @@ const fs = require('fs');
 const lib = require('./run-lib.cjs');
 const { reseal, unseal } = require('./run-mutate-seal.cjs');
 const { readLog, verdictOf } = require('./run-mutate-verdict.cjs');
+const { leaveUnrun, redAsIs } = require('./run-mutate-check.cjs');
 const { call, ending, exported, reach, validateSessionKey } = require('./run-host-session.cjs');
 
 const KEYS = ['match', 'open', 'send', 'run', 'close'];
@@ -162,6 +163,13 @@ function syncBack(hs, paths) {
   return {};
 }
 
+/** Run entry `e`'s test in the session on what its copy holds now, and read the verdict. */
+function judged(hs, e, prefix, label) {
+  const run = runIn(hs, e, prefix, label);
+  const read = verdictOf(run, readLog(run.log), e.abs, { rel: e.rel, test: e.test, checks: hs.checks || [], config: hs.config });
+  return { ...read, code: run.code, log: run.log, signal: run.signal };
+}
+
 /** One mutant in the session: written, resealed, sent, run, put back and sent back. */
 function mutant(hs, e, prefix) {
   const { session, verdicts } = hs;
@@ -179,11 +187,7 @@ function mutant(hs, e, prefix) {
   const sent = send(hs, paths, `send-${e.k}`);
   if (sent && sent.signal) return stopOn(`send of ${sent.rel}`, sent.signal);
   let verdict = sent ? { caught: null, why: `the send of ${sent.rel} into the session failed (exit ${sent.code} -> ${sent.log})`, code: sent.code, log: sent.log, unrun: true } : null;
-  if (!verdict) {
-    const run = runIn(hs, e, prefix, `session-${e.k}`);
-    const read = verdictOf(run, readLog(run.log), e.abs, { rel: e.rel, test: e.test, checks: hs.checks || [], config: hs.config });
-    verdict = { ...read, code: run.code, log: run.log, signal: run.signal };
-  }
+  if (!verdict) verdict = judged(hs, e, prefix, `session-${e.k}`);
   verdicts.set(e.k, verdict);
   session.putBack(e.rel);
   if (unseal(session).length > 0) return { stopped: UNSEALED };
@@ -210,6 +214,10 @@ async function inSession(hs, e, prefix = '') {
     hs.verdicts.set(e.k, { caught: null, ...hs.lost, unrun: true });
     return {};
   }
+  const red = redAsIs(hs, e, (label) => judged(hs, e, prefix, label));
+  if (red) return leaveUnrun(hs, e, red);
+  const held = await hs.signalled(hs.session);
+  if (held) return { stopped: held };
   return { ...mutant(hs, e, prefix), ran: true };
 }
 
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate.cjs
@@ -27,6 +27,7 @@ const { readLog, verdictOf } = require('./run-mutate-verdict.cjs');
 const seals = require('./run-mutate-seal.cjs');
 const { commandOf, hostOf } = require('./run-mutate-host.cjs');
 const { leftBehind, settle, snapshot } = require('./run-mutate-left.cjs');
+const { redThere } = require('./run-mutate-check.cjs');
 
 const { RunError } = lib;
 const { afterRecovery, recoverInterrupted, sha } = journals;
@@ -60,6 +61,9 @@ function single(options) {
   const { rel, abs, n, was, original, mutant } = target(tree, options);
   // What git calls changed before the first write, so a path the test command wrote is named after.
   const before = snapshot(tree);
+  // The test on the tree as it is, before any mistake: not green there, its red on the mutant proves nothing.
+  const asIs = lib.runShell(commandOf(host, tree, options.test), tree, path.join(path.dirname(journals.journalPath(tree)), `mutate-${lib.stamp()}-${process.pid}-asis.log`), { wrap: !host.run });
+  if (asIs.code !== 0 || asIs.signal) return settle(outcome(out, options, { rel, abs, n, checks: host.checks, config, asIs: true }, null, asIs), leftBehind(tree, before));
   const journal = journals.journalPath(tree);
   fs.mkdirSync(path.dirname(journal), { recursive: true });
   const line = { line: n, original: was, replace: options.replace, before: sha(original) };
@@ -94,7 +98,7 @@ function single(options) {
 }
 
 /** The verdict of a mutant whose files are all back: no verdict, or caught yes or no. */
-function outcome(out, options, { rel, abs, n, checks, config }, unsealed, run) {
+function outcome(out, options, { rel, abs, n, checks, config, asIs = false }, unsealed, run) {
   const at = `${rel}:${n}`;
   if (unsealed) {
     return {
@@ -108,7 +112,8 @@ function outcome(out, options, { rel, abs, n, checks, config }, unsealed, run) {
     const how = run ? `ended on ${run.signal}` : 'never ran';
     return { exit: 2, payload: { file: rel, line: n, signal: run && run.signal }, out: [...out, `the test ${how}, so there is no verdict; ${at} is restored`] };
   }
-  const verdict = verdictOf(run, readLog(run.log), abs, { rel, test: options.test, checks, config });
+  const read = verdictOf(run, readLog(run.log), abs, { rel, test: options.test, checks, config });
+  const verdict = asIs && read.caught ? { caught: null, why: redThere(run) } : read;
   const said = verdict.caught === null ? `no verdict: ${verdict.why}` : `caught ${verdict.caught ? 'yes' : 'no'}`;
   return {
     // A killed or refused run is the machine's failure, not the mutant's; a build that failed is the mutant's.
```

Point 8, on top of it:

```diff
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-mutants.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-mutants.cjs
@@ -105,8 +105,19 @@ function carriedPins(tree, rel, doc, owner, out) {
 /** Whether `why` is one of the two reasons run-mutate-verdict.cjs gives a run that a kill or its time limit ended. */
 const endedByMachine = (why) => /^killed\b|\bas a killed test file does\b/.test(why || '');
 
-/** A survivor leaves a record by a catch or with its line, never by a rerun the machine ended or the host never started. */
+/** Whether `why` is the reason run-mutate-check.cjs gives a test or a check that is red before any mistake. */
+const redAlready = (why) => /^the (?:test|check) is red on the tree as it is\b/.test(why || '');
+
+/**
+ * A survivor leaves a record by a catch or with its line, never by a rerun the machine ended, the host never
+ * started, or a test that is red on the tree as it is held back.
+ */
 function refuseLost(survived) {
+  const red = survived.find((entry) => entry.caught === 'none' && redAlready(entry.why));
+  if (red) {
+    throw new RunError(`the rerun of the survivor for ${red.criterion} read nothing: ${red.why}. Its finding stands and nothing is recorded: ` +
+      'send it back to the builder, whose test has to be green on the tree as it is and red on that change, commit, then run the same command again', 'MUTATE_STOPPED', 2);
+  }
   const lost = survived.find((entry) => entry.unrun || (entry.caught === 'none' && endedByMachine(entry.why)));
   if (!lost) return;
   throw new RunError(`the rerun of the survivor for ${lost.criterion} read nothing: ${lost.why || lost.skipped}. Its finding stands and nothing is recorded: ` +
```

The test, `S/run-mutate-asis.test.cjs`:

```js
'use strict';

// A red run on a mutant proves something only when the same test is green on the tree as it is. A
// switched Rust test and a check have that run before any mistake (run-mutate-batch.cjs,
// run-mutate-check.cjs). Every other test has it before the first mutant it is named for, once.

const assert = require('node:assert/strict');
const test = require('node:test');
const { spawnSync } = require('node:child_process');

const { INTENT_TREE, git, run, worktree, write } = require('./review-fixture.cjs');
const { RUN, batchTree, env, fakeTest, runBatch } = require('./run-mutate-fixture.cjs');
const { parseItemReview } = require('./run-review-file.cjs');
const { CAUGHT_ONE, REVIEW, STRONG_TWO, SURVIVES_TWO, itemReview, mutantRepo, record, runs, withMutants } = require('./run-review-mutants-fixture.cjs');

const PRICE = 'module.exports = { price: (n) => n * 2, label: "price" };\n';
const RED = /^the test is red on the tree as it is \(exit 1 -> .+asis-1\.log\), so its red on the mutant would prove nothing$/;
/** A test that prints node --test's summary: green while `expression` holds, and it counts its runs beside the tree. */
const reads = (expression) => `node -e "require('fs').appendFileSync('../ran.txt', 'x'); process.exit(${expression} ? 0 : 1)" || { echo '# fail 1'; exit 1; }`;
const ran = (f) => require('node:fs').readFileSync(`${f.dir}/ran.txt`, 'utf8').length;
const mutant = (criterion, find, replace, command) => ({ criterion, file: 'src/price.js', line: 1, find, replace, test: command });

test('a test that is red on the tree as it is gives none of its mutants a verdict, and none of them runs', (t) => {
  const f = batchTree(t, { 'src/price.js': PRICE });
  const command = reads('process.env.NO_SUCH_DISPLAY');
  const { payload } = runBatch(f, [mutant('1', 'n * 2', 'n * 3', command), mutant('2', '"price"', '"cost"', command)], { json: true });
  assert.deepEqual(payload.entries.map((e) => e.caught), [null, null]);
  for (const entry of payload.entries) assert.match(entry.why, RED);
  assert.equal(ran(f), 1, 'the run on the tree as it is');
});

test('a test that is green on the tree as it is keeps its verdicts, for one run more however many mutants it has', (t) => {
  const f = batchTree(t, { 'src/price.js': PRICE });
  const command = reads("require('./src/price.js').price(2) === 4");
  const { payload } = runBatch(f, [mutant('1', 'n * 2', 'n * 3', command), mutant('2', 'n * 2', 'n * 5', command), mutant('3', '"price"', '"cost"', command)], { json: true });
  assert.deepEqual(payload.entries.map((e) => e.caught), [true, true, false]);
  assert.equal(ran(f), 4);
});

test('a Rust entry no switch holds is held to the same rule', (t) => {
  const f = batchTree(t, { 'src/lib.rs': 'pub fn beta() -> u8 { 2 }\n' });
  const { payload } = runBatch(f, [{ criterion: '1', file: 'src/lib.rs', line: 1, find: '{ 2 }', replace: '{ 8 }', test: fakeTest(f, 'beta', '{ 99 }') }], { json: true });
  assert.equal(payload.entries[0].form, 'classic');
  assert.equal(payload.entries[0].caught, null);
  assert.match(payload.entries[0].why, /^the test is red on the tree as it is \(exit 101 -> /);
});

test('the single call holds its test to the same rule, and keeps the verdict of a green one', (t) => {
  const f = batchTree(t, { 'src/price.js': PRICE });
  const call = (command) => spawnSync(process.execPath, [RUN, 'mutate', '--tree', f.root, '--file', 'src/price.js', '--line', '1', '--replace', PRICE.trim().replace('n * 2', 'n * 3'), '--test', command],
    { cwd: f.root, encoding: 'utf8', env: env(f) }).stdout;
  assert.match(call(reads('process.env.NO_SUCH_DISPLAY')), /^no verdict: the test is red on the tree as it is \(exit 1 -> /m);
  assert.equal(ran(f), 1, 'the mutant never ran');
  assert.match(call(reads("require('./src/price.js').price(2) === 4")), /^caught yes$/m);
});

test('the record leaves a criterion unproven whose test is red on the tree as it is, and says why', () => {
  const fixture = mutantRepo();
  write(fixture.root, 'checks/one.expect', 'src/a.ts no such display\n');
  git(fixture.root, ['commit', '-qam', 'a test that is red here']);
  write(fixture.root, REVIEW, withMutants(CAUGHT_ONE, STRONG_TWO));
  const result = record(fixture);
  assert.match(result.out, /mutants: 2 ran, 1 caught, 0 survived, 1 without a verdict/);
  assert.match(result.out, /the test is red on the tree as it is/);
  assert.match(result.out, /the intent review owes criterion 1 a caught mutant or a checked pin/);
  assert.deepEqual(parseItemReview(fixture.root, REVIEW, 'a-one', { recorded: true }).mutants.map((m) => m.caught), ['none', 'yes']);
});

for (const [kind, entry] of [['test', SURVIVES_TWO], ['check', `${SURVIVES_TWO}    check: true\n`]]) {
  test(`a survivor whose ${kind} a correction left red on the tree as it is keeps its finding, and goes back to the builder`, () => {
    const fixture = mutantRepo();
    const tree = worktree(fixture, INTENT_TREE);
    write(tree, REVIEW, withMutants(CAUGHT_ONE, entry));
    assert.equal(record(fixture, [], tree).code, 2);
    const corrected = (expect) => {
      write(tree, 'checks/two.expect', `src/a.ts ${expect}\n`);
      git(tree, ['commit', '-qm', 'a correction', '--', 'checks/two.expect']);
    };
    const again = () => record(fixture, ['--quality-reviewer', 'rev-q'], tree);
    corrected('no such line');
    assert.equal(run(fixture, ['review', '--item', 'a-one', '--tree', tree]).code, 3);
    write(tree, REVIEW, itemReview(''));
    write(tree, REVIEW.replace('a-one', 'quality/a-one'), 'item: a-one\nverdict: clean\nfiles: [src/a.ts]\n');
    const red = again();
    assert.equal(red.code, 2, red.out + red.err);
    assert.match(red.err, new RegExp(`the rerun of the survivor for 2 read nothing: the ${kind} is red on the tree as it is .*send it back to the builder`));
    assert.match(git(tree, ['show', `HEAD:${REVIEW}`]), /^verdict: fix$/m);
    corrected('a2 = 2');
    const mended = again();
    assert.match(mended.out, /1 ran, 1 caught/);
    assert.equal(mended.code, 3, 'the correction after the review is still to be read');
  });
}
```

## Which part is the flow and which the host

All of it is the flow's.

## Until it is built

Sessions change nothing, since two months of logs hold no false catch. Whoever reads a caught mutant's log and finds a timeout, a missing module or a missing display there, and no trace of the mistake, runs that test once on the unmutated tree before the criterion counts as proven.

## The script

Copy it to `S/` as `repro-no-control-run.test.cjs` and run `node --test repro-no-control-run.test.cjs` there. Today it passes. Once the fix holds, its asserts on `caught` fail, and the test above replaces it.

```js
'use strict';

// An entry that takes no Rust switch and is no `check: true` runs its test once, on the mutated tree
// alone. A test that is red on the tree as it is, for a reason the mutant has no part in, prints a
// failing summary there and so reads caught.

const assert = require('node:assert/strict');
const test = require('node:test');
const { spawnSync } = require('node:child_process');

// A child `node --test` prints its summary only when it does not know it runs under one.
delete process.env.NODE_TEST_CONTEXT;

const { git, write } = require('./review-fixture.cjs');
const { RUN, batchTree, env, fakeTest, runBatch } = require('./run-mutate-fixture.cjs');
const { parseItemReview } = require('./run-review-file.cjs');
const { CAUGHT_ONE, REVIEW, STRONG_TWO, mutantRepo, record, runs, withMutants } = require('./run-review-mutants-fixture.cjs');

const PRICE = "export const price = (n) => n * 2;\nexport const label = 'price';\n";
// Red wherever the display it asks for is missing, and it never reads the label.
const NEEDS_DISPLAY = "import test from 'node:test';\nimport assert from 'node:assert/strict';\nimport { price } from '../src/price.mjs';\n" +
  "test('the price doubles', () => {\n  assert.ok(process.env.NO_SUCH_DISPLAY, 'no display on this machine');\n  assert.equal(price(2), 4);\n});\n";
const COMMAND = 'node --test test/price.test.mjs';

test('mutate --batch: a test that is red on the tree as it is reads caught for every JavaScript mutant it is named for', (t) => {
  const f = batchTree(t, { 'src/price.mjs': PRICE, 'test/price.test.mjs': NEEDS_DISPLAY });
  const asIs = spawnSync('bash', ['-c', COMMAND], { cwd: f.root, encoding: 'utf8' });
  assert.equal(asIs.status, 1, 'the test is red before any mistake');
  assert.match(asIs.stdout, /no display on this machine/);
  const entries = [
    { criterion: '1', file: 'src/price.mjs', line: 1, find: 'n * 2', replace: 'n * 3', test: COMMAND },
    { criterion: '2', file: 'src/price.mjs', line: 2, find: "'price'", replace: "'cost'", test: COMMAND },
  ];
  const { payload } = runBatch(f, entries, { json: true });
  console.log('batch:', payload.entries.map((e) => `${e.criterion} caught ${e.caught}`).join(', '), 'stopped', payload.stopped || 'no');
  assert.deepEqual(payload.entries.map((e) => e.caught), [true, true], 'both read caught, the label no test reads among them');
});

test('the same red is told apart for a switched Rust test and for a check, and not for a Rust entry no switch holds', (t) => {
  const f = batchTree(t, { 'src/lib.rs': 'pub fn beta() -> u8 { 2 }\n', 'src/price.mjs': PRICE });
  const red = fakeTest(f, 'beta', '{ 99 }');
  const switched = runBatch(f, [{ criterion: '1', file: 'src/lib.rs', line: 1, find: '2', replace: '8', test: red }]);
  console.log('rust on a switch: exit', switched.code, '|', (/^.*red with every switch off.*$/m.exec(switched.out) || [''])[0].slice(0, 60));
  assert.match(switched.out, /red with every switch off/);
  const classic = runBatch(f, [{ criterion: '1', file: 'src/lib.rs', line: 1, find: '{ 2 }', replace: '{ 8 }', test: red }], { json: true });
  console.log('rust in place: caught', classic.payload.entries[0].caught, classic.payload.entries[0].form);
  assert.equal(classic.payload.entries[0].caught, true);
  const check = runBatch(f, [{ criterion: '1', file: 'src/price.mjs', line: 1, find: 'n * 2', replace: 'n * 3', test: 'grep -q nowhere src/price.mjs', check: true }], { json: true });
  console.log('check:', check.payload.entries[0].caught, '|', check.payload.entries[0].why);
  assert.equal(check.payload.entries[0].caught, null);
});

test('the single call reads caught on a test that is red without any mistake', (t) => {
  const f = batchTree(t, { 'src/price.mjs': PRICE });
  const args = ['--file', 'src/price.mjs', '--line', '1', '--find', 'n * 2', '--replace', 'n * 3', '--test', "echo '# fail 1'; exit 1"];
  const run = spawnSync(process.execPath, [RUN, 'mutate', ...args], { cwd: f.root, encoding: 'utf8', env: env(f) });
  console.log('single: exit', run.status, '|', run.stdout.split('\n')[0]);
  assert.match(run.stdout, /^caught yes$/m);
});

test('review --item records a clean review whose criterion rests on a test that is red on the tree as it is', () => {
  const fixture = mutantRepo();
  // Criterion 1's test no longer reads the line its mutant breaks, and is red for another reason.
  write(fixture.root, 'checks/one.expect', 'src/a.ts no such display\n');
  git(fixture.root, ['commit', '-qam', 'a test that is red here']);
  write(fixture.root, REVIEW, withMutants(CAUGHT_ONE, STRONG_TWO));
  const result = record(fixture);
  console.log('record: exit', result.code, '|', (/mutants: .*/.exec(result.out) || [''])[0]);
  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, /mutants: 2 ran, 2 caught, 0 survived, 0 without a verdict/);
  assert.deepEqual(runs(fixture), ['checks/one.expect', 'checks/a2.expect'], 'each test ran once, on the mutant alone');
  const recorded = parseItemReview(fixture.root, REVIEW, 'a-one', { recorded: true });
  assert.equal(recorded.verdict, 'clean');
  assert.deepEqual(recorded.mutants.map((m) => [m.criterion, m.caught]), [['1', 'yes'], ['2', 'yes']]);
});
```
