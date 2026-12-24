# Handoff: a test that failed before a time limit ended the run, or before the host's wrapper refused it, counts as the run's verdict, so its mutant reads as caught and its criterion as proven

Row 0dw. The first host's tech lead reported it on 2026-12-23, after an investigator had called `verdictOf` on sample logs. Read in the code of the tip `6760416b`, whose `src/` holds the scripts of the build `915c1677` the host runs. Reproduced on Alpha the same day. No recorded verdict of the host's last seven days rests on it (Evidence).

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of the tip, whose `src/` still holds the build `915c1677`. A bare `:<n>` is a line of `S/run-mutate-verdict.cjs`. `claude-build`, `remote-run.sh` and `remote-session.sh` are the host's own wrappers, read on Alpha.

## What is wrong

1. **A time limit is not read as a kill.** `timeout` ends a command at its limit and exits 124. `KILLED` holds 130, 137 and 143 (`S/run-mutate-verdict.cjs:52`), so `verdictOf` goes on to the log. When one test had failed before the cut, the summary counts it, `FAILED_SUMMARY` (`:58`) matches, and the mutant reads `caught: true`.
2. **The wrapper's number decides between a kill and a catch.** A command that `timeout -k` had to kill ends at 137, which reads "killed". The host's build wrapper turns a 137 past its cap into 124 (`claude-build:1050-1051`).
3. **A plain check reads caught at 124 with nothing printed.** `check: true` takes every red past the kills as a catch (`:209`).
4. **A refusal is asked for at two exits alone.** `refusal` (`S/run-check-refused.cjs:91`) knows a run the host's wrapper refused by its exit and its last line. `verdictOf` reaches it only through `commandMissing`, at 126 and 127 (`:172-174`, `:210`). At the host's `refused_exit`, 75, a red above the refusal line decides, and the mutant reads `caught: true`.
5. **A refused run can hold such a red.** The header says that a refused run "ran nothing" (`:46-48`). The host's session refuses a run whose machine lock ended while the test ran, below the test's own output, with "so exit <n> is no verdict" (`remote-session.sh:135`). Its light lane prints a red, takes it back and queues the run again (`remote-run.sh:2750`), and that second try can be refused.
6. **A control run that ends so blames the code.** The batch says that the test "is red with every switch off", "so it is red before any mistake" (`S/run-mutate-batch.cjs:129`). The record then tells the reviewer to "report its red as a finding" (`S/run-mutant-runs.cjs:213-215`). A refused control run gets that advice with no red in its log.
7. **A record takes the catch for good.** It writes `caught: yes`, closes clean and counts the criterion as proven. No later record runs that entry again (`S/run-review-mutants.cjs:76`).

The flow reads this exit right in one place. A probe that "timed out (124)" gives no answer (`S/run-probes.cjs:127-133`, pinned at `S/run-probes-exit.test.cjs:42`).

## Evidence

- **`verdictOf` called on sample logs**, on Alpha on 2026-12-23, with the installed scripts and the host's `refused` and `refused_exit`:

| Exit | What the log holds | Today | With the change |
| --- | --- | --- | --- |
| 124 | node's TAP summary with `# fail 1` | caught | no verdict |
| 124 | vitest's failing summary, then the wrapper's cap line | caught | no verdict |
| 124 | the cap line alone | no verdict | no verdict |
| 137 and 143 | node's TAP summary with `# fail 1` | no verdict, both | no verdict, both |
| 75 | a red the light lane took back, then the refusal | caught | no verdict |
| 75 | a red, then the refusal for the lost lock | caught | no verdict |
| 75 | the refusal alone | no verdict | no verdict |
| 1 | node's TAP summary with `# fail 1` | caught | caught |

- **Real runs under `timeout 2`**, node 24.14.1 on Alpha. A file with one failing and one hanging test prints `fail 1` and `cancelled 1` in the spec report, ends 124 and reads caught. A file that only hangs prints `fail 0` and reads no verdict. The TAP report prints no summary when it is cut. vitest, Playwright and cargo were not run under a limit.
- **Met once on the host**, on Delta on 2026-12-21 from 09:37Z to 09:57Z. A mutant of `scripts/lib/rust-extents.mjs:267` made one of five test files run without end. The wrapper's cap ended the run after 1,202 s with exit 124, the log reads `fail 8` and `cancelled 1`, and the mutant read caught. The eight are tests of three other files that had ended, and they failed on the mistake itself, so this catch was true. The exit does not say so, and the change costs that one verdict.
- **It is in no record.** It was a reviewer's own screen in a copy of the tree. The record of its item, `rtc-a-verdict-is-checked-not-said`, holds no mutant of that file.
- **No recorded verdict of the last seven days rests on 124 or 75.** Delta held 5,246 logs of mutant runs since 2026-12-16 09:00Z when they were read at 08:59Z on 2026-12-23. 5,083 name their exit: two ended 124, both in reviewers' copies, and none ended 75. Of the other 163, the six that hold a red are screens in copies too, and no test recorded in those days names a time limit of its own.
- **The logs of the two intents shipped on 2026-12-17 are gone from Delta.** The host's run records of all four machines cover the same days with 10,872 runs. 24 of them ended 124, none in a tree of those two intents, and none was refused.

Hours: none on record. The cost is in the proof.

## How to fix

1. **124 joins the kill codes**, with a reason that says what it is: "killed (exit 124, past its time limit)". It opens with "killed", so the control run stops the batch to be run again and the single call exits 2, as for 137.
2. **`verdictOf` asks for a refusal at every red exit**, before it reads the log: "refused by the host's wrapper (exit 75): <its line>". The control run and the single call treat it as a kill.
3. **One set of kill codes.** `S/run-mutate-check.cjs:33` and `S/run-criterion-proofs.cjs:42` hold copies. There a check that was cut reads "red on the tree as it is", which sends the reviewer to the code.
4. **Four pins take the new words.** They hold "no test summary reports a failure (exit 127)" for a refused run: `S/run-mutate-batch-missing.test.cjs:202`, `:275`, `:293` and `S/run-mutate-verdict-missing.test.cjs:118`. The single call of `S/run-mutate-batch-missing.test.cjs:293` then exits 2, so the helper `single` of that file, which asserts exit 0, takes the expected exit as an argument.
5. **Build it with rows 0du, 0ds and 0bx.** The first two change the same function. Their diffs go in first and this one applies on top. Point 2 is the line row 0bx's second fix point asks for, and the mark of that row keeps the entry owed. Only the refused run stays owed by that mark. A cut run, exit 124, ran and is recorded `caught: none` as a killed one is: row 0bx names it to the reviewer who wrote it, and its criterion stays owed to the intent review.
6. **Two maps stay as they are.** `S/run-host-session.cjs:23` and `S/run-mutate-seal.cjs:41` map an exit to the name of a signal. 124 names none.

A mutant that makes its test run without end reads no verdict too, as it does today at 137. The reviewer breaks another line, or names the tests that end. Telling such a catch from a loaded machine's red would need a reader of the failures per runner, for one verdict in 5,083, and is not proposed.

**Tried on an export of the tip** on Alpha on 2026-12-23, all four points. On the tip the four tests below are red, and with the diff all four are green. The flow's 70 test files that name mutate or mutants pass with it, 811 of 811, the four pins changed. On top of the diffs of rows 0du and 0ds the pins of all three rows pass together, 67 of 67 in six files. The diff is written on top of those two.

```diff
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-criterion-proofs.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-criterion-proofs.cjs
@@ -35,11 +35,9 @@ const { NAMED } = require('./run-mutant-coverage.cjs');
 const { reviewExternal, reviewOutside } = require('./run-config-gates.cjs');
 const { ownFiles } = require('./run-intent-fold.cjs');
 const { stateDir } = require('./run-state-dir.cjs');
-const { commandMissing, readLog } = require('./run-mutate-verdict.cjs');
+const { KILLED, commandMissing, readLog } = require('./run-mutate-verdict.cjs');
 
 const KINDS = ['external', 'code'];
-/** Exit codes of a run whose child a signal ended: SIGINT, SIGKILL, SIGTERM. */
-const KILLED = new Set([130, 137, 143]);
 
 /** An entry of the review's `criteria` that names an item criterion, `<item>:<n>`, with proof external or code. */
 const ofItem = (entry) => Boolean(entry) && KINDS.includes(entry.proof) && NAMED.test(String(entry.criterion));
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate-batch.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate-batch.cjs
@@ -119,7 +119,7 @@ async function control(hs, switched, round) {
     const text = readLog(run.log);
     const verdict = verdictOf(run, text, null, { files, test, checks, config: hs.config });
     if (verdict.why === 'did not build') return { text };
-    if (/^(?:killed|ended on)\b/.test(verdict.why || '')) {
+    if (/^(?:killed|ended on|refused)\b/.test(verdict.why || '')) {
       return {
         killed: true,
         stop: `the run of ${test} with every switch off reads ${verdict.why} (-> ${run.log}): the machine ended it, so the batch stopped before it built any mutant alone`,
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate-check.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate-check.cjs
@@ -22,15 +22,13 @@
 
 const lib = require('./run-lib.cjs');
 const { startsWrapped } = require('./run-mutate-host.cjs');
-const { commandMissing, readLog } = require('./run-mutate-verdict.cjs');
+const { KILLED, commandMissing, readLog } = require('./run-mutate-verdict.cjs');
 
 const CHECK_HOW = 'write check: true for a test that is a plain check, or leave it out';
 /** Why a Rust check takes no switch: it runs as written, so it never reads one. */
 const CHECK_READ = 'a check runs as written, in place';
 const WRAPPED = 'a check runs as written in the tree, never through the host\'s wrapper, whose own failure would read as caught; ' +
   'write the bare check';
-/** Exit codes of a run whose child a signal ended: SIGINT, SIGKILL, SIGTERM. */
-const KILLED = new Set([130, 137, 143]);
 
 /** The command `e` runs as: a check as written, any other test as `commandOf` places it; `refused` when a check would go through the wrapper. */
 function placed(host, e, commandOf) {
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate-verdict.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate-verdict.cjs
@@ -43,13 +43,17 @@ const { refusal } = require('./run-check-refused.cjs');
  * the last line of the log's tail that names why a command could not run (else its last line), and
  * what the host does. A failing summary or a check's finding line still reads caught, since the test
  * ran and noticed, and so does an entry that says `check: true`: its check was green on the tree as
- * it is, so the command is there and a 126 or 127 on the mutant is the mutant's. A run whose last
- * line is the host's `verification.refused` line was the wrapper refusing (run-check-refused.cjs):
- * it ran nothing, so it reads as any other red run without a summary.
+ * it is, so the command is there and a 126 or 127 on the mutant is the mutant's.
+ *
+ * An exit that says the run has no verdict wins over every line its log holds. `timeout`, and a
+ * wrapper that caps its runs with it, ends 124: the tests that failed before the cut may have failed
+ * on the machine that was too slow to finish. A run whose last line is the host's
+ * `verification.refused` line was refused (run-check-refused.cjs), and a red above that line is one
+ * the wrapper itself took back: a try it was about to repeat, or a run whose lock ended under it.
  */
 
-/** Exit codes of a run whose child a signal ended: SIGINT, SIGKILL, SIGTERM. */
-const KILLED = new Set([130, 137, 143]);
+/** Exit codes of a run ended from outside: its time limit, then SIGINT, SIGKILL and SIGTERM. */
+const KILLED = new Set([124, 130, 137, 143]);
 const KILL_SIGNALS = new Set(['SIGINT', 'SIGKILL', 'SIGTERM']);
 const SIGNAL_NAMES = { 2: 'SIGINT', 9: 'SIGKILL', 15: 'SIGTERM' };
 const ANSI = /\x1b\[[0-9;]*m/g;
@@ -231,7 +235,9 @@ function killedInside(text) {
 function verdictOf(run, text, abs, { rel = null, files = abs ? [abs] : [], test = null, checks = [], check: plain = false, config = {} } = {}) {
   if (run.signal) return { caught: null, why: `ended on ${run.signal}` };
   if (run.code === 0) return { caught: false };
-  if (KILLED.has(run.code)) return { caught: null, why: `killed (exit ${run.code})` };
+  if (KILLED.has(run.code)) return { caught: null, why: `killed (exit ${run.code}${run.code === 124 ? ', past its time limit' : ''})` };
+  const refused = refusal(config, run.code, run.log, 0);
+  if (refused) return { caught: null, why: `refused by the host's wrapper (exit ${run.code}): ${refused}` };
   const clean = String(text || '').replace(ANSI, '');
   const signal = /\(signal: \d+, (SIG[A-Z]+)/.exec(clean);
   if (signal && KILL_SIGNALS.has(signal[1])) return { caught: null, why: `killed (${signal[1]})` };
@@ -270,4 +276,4 @@ function readLog(file) {
   }
 }
 
-module.exports = { LINE_MAX, TAIL, commandMissing, readLog, rustBuildFailed, verdictOf };
+module.exports = { KILLED, LINE_MAX, TAIL, commandMissing, readLog, rustBuildFailed, verdictOf };
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate.cjs
@@ -111,8 +111,8 @@ function outcome(out, options, { rel, abs, n, checks, config }, unsealed, run) {
   const verdict = verdictOf(run, readLog(run.log), abs, { rel, test: options.test, checks, config });
   const said = verdict.caught === null ? `no verdict: ${verdict.why}` : `caught ${verdict.caught ? 'yes' : 'no'}`;
   return {
-    // A killed run is this machine's failure, not the mutant's; a build that failed is the mutant's.
-    exit: verdict.caught === null && /^killed/.test(verdict.why) ? 2 : 0,
+    // A killed or refused run is the machine's failure, not the mutant's; a build that failed is the mutant's.
+    exit: verdict.caught === null && /^(?:killed|refused)\b/.test(verdict.why) ? 2 : 0,
     payload: { caught: verdict.caught, why: verdict.why, file: rel, line: n, test: options.test, code: run.code, log: run.log },
     out: [...out, said, `  mutant ${at}`, `  test exit ${run.code} -> ${run.log}`],
   };
```

The test, `S/run-mutate-cut-run.test.cjs`:

```js
'use strict';
// A red printed before the time limit ended the run, or before the host's wrapper refused it, is no
// verdict: the exit says the run has none, and no line of its log outranks that.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');

const { CONFIG, write } = require('./review-fixture.cjs');
const { RUN, batchTree, env, fakeTest, runBatch } = require('./run-mutate-fixture.cjs');
const { parseItemReview } = require('./run-review-file.cjs');
const { CAUGHT_ONE, REVIEW, mutantRepo, record, withMutants } = require('./run-review-mutants-fixture.cjs');

const PRICE = "exports.price = (n) => n * 2;\nexports.label = 'price';\n";
// Green on the tree and on the mutant below, since it never reads the label. CUT plays a machine
// too loaded for the test: a wait in it fails, as such a wait does.
const CHECK = "const { price } = require('../src/price.cjs');\nconst bad = process.env.CUT || price(2) !== 4;\n" +
  "console.log(bad ? '# fail 1' : '# pass 1');\nprocess.exit(bad ? 1 : 0);\n";
// The host's wrapper on that machine: it ends the run at its cap, or takes the red back and finds no machine for a second try.
const WRAP = '#!/bin/bash\nbash -c "$2"; rc=$?\n[ "$CUT" = 124 ] && { echo "wrapper: the run passed its cap and was stopped"; exit 124; }\n' +
  '[ "$CUT" = 75 ] && { echo "wrapper: red beside a full machine, running it again"; echo "wrapper: REFUSED no machine is free"; exit 75; }\nexit $rc\n';
const HOST = "mutate:\n  run: 'bash wrap.sh {tree} {test}'\n";
const REFUSED = "  refused: '^wrapper: REFUSED '\n  refused_exit: 75\n";
const FILES = { 'src/price.cjs': PRICE, 'checks/price.cjs': CHECK, 'wrap.sh': WRAP, '.specs-inferno/config.yaml': `${HOST}verification:\n${REFUSED}` };
const MISSED = { criterion: '1', file: 'src/price.cjs', line: 2, find: "'price'", replace: "'cost'", test: 'node checks/price.cjs' };
const WHY = { 124: /^killed \(exit 124, past its time limit\)$/, 75: /^refused by the host's wrapper \(exit 75\): wrapper: REFUSED no machine is free$/ };

function cut(code, call) {
  process.env.CUT = code;
  try {
    return call();
  } finally {
    delete process.env.CUT;
  }
}

test('a red from a run its time limit ended, or the wrapper refused, reads no verdict in a batch', (t) => {
  const f = batchTree(t, FILES);
  const entry = () => runBatch(f, [MISSED], { json: true }).payload.entries[0];
  assert.equal(entry().caught, false, 'on a quiet machine the mutant survives');
  for (const code of ['124', '75']) {
    const { caught, why } = cut(code, entry);
    assert.equal(caught, null, `exit ${code}`);
    assert.match(why, WHY[code]);
  }
});

test('one mutate call on such a run reads no verdict and exits 2, as on a killed one', (t) => {
  const f = batchTree(t, FILES);
  const args = [RUN, 'mutate', '--tree', f.root, '--file', MISSED.file, '--line', '2', '--replace', "exports.label = 'cost';", '--test', MISSED.test];
  for (const code of ['124', '75']) {
    const result = cut(code, () => spawnSync(process.execPath, args, { cwd: f.root, encoding: 'utf8', env: env(f) }));
    assert.equal(result.status, 2, result.stdout + result.stderr);
    assert.match(result.stdout, /^no verdict: (?:killed|refused)/m);
  }
});

test('a control run that ends so stops the batch to be run again, and is never called a red before any mistake', (t) => {
  const lib = 'pub fn alpha() -> usize { ONE + TEN }\n';
  const f = batchTree(t, { ...FILES, 'src/lib.rs': lib });
  const entry = { criterion: '1', file: 'src/lib.rs', line: 1, find: 'ONE', replace: 'TWO', test: `${fakeTest(f, 'alpha', 'NEVER')}` };
  for (const code of ['124', '75']) {
    const result = cut(code, () => runBatch(f, [entry]));
    assert.equal(result.code, 2, result.out + result.err);
    assert.match(result.out, /run the same command again/);
    assert.doesNotMatch(result.out, /red with every switch off|control run of/);
  }
});

test('review --item holds no criterion proven by such a run', () => {
  const config = CONFIG.replace('verification:\n', `${HOST}verification:\n${REFUSED}`);
  const fixture = mutantRepo({ config, files: { 'checks/price.cjs': "console.log(process.env.CUT ? '# fail 1' : '# pass 1');\nprocess.exit(process.env.CUT ? 1 : 0);\n",
    'wrap.sh': WRAP.replace('bash -c "$2"', '[ "$2" = "node checks/price.cjs" ] || unset CUT; bash -c "$2"') } });
  const cutTwo = '  - criterion: 2\n    says: a2 reads two\n    file: src/a.ts\n    line: 2\n    find: "a2 = 2"\n    replace: "a2 = 8"\n    test: node checks/price.cjs\n';
  write(fixture.root, REVIEW, withMutants(CAUGHT_ONE, cutTwo));
  const result = cut('124', () => record(fixture));
  assert.equal(result.code, 0, result.out + result.err);
  const recorded = parseItemReview(fixture.root, REVIEW, 'a-one', { recorded: true });
  assert.deepEqual(recorded.mutants.map((m) => [m.criterion, m.caught]), [['1', 'yes'], ['2', 'none']]);
});
```

## Joint order with rows 0du, 0ds, 0dw and 0bx

These four are one work item. All four change `verdictOf` in `S/run-mutate-verdict.cjs` or what reads its answer.

- **Order of the diffs: 0du, 0ds, 0dw, 0bx.** Each diff is written on top of the one before it and applies there with `git apply`.
- **Order inside `verdictOf` once all four are in**, first answer wins: the signal, exit 0, the kill codes with 124, the refusal (with `unrun: true`), cargo's signal line, a killed process of the runner (not for a plain check), a failed build, a file that does not parse (in the tree or in the wrapper's copy), a plain check, the check's finding line, the missing command, the failing summary. An answer that takes a verdict away stands above every answer that gives a catch.
- **They do not undo each other.** On an export of the tip on 2026-12-24, node 24.14.1, the four tests of the four rows ran on all four diffs together: 16 cases, all green. The flow's other tests were read for pins and not run on the four together, so the build runs them.
- **After these four: row 0dr, with row 0dg.** Row 0dr runs the test on the tree as it is and reads that run with this same `verdictOf`.

## Which part is the flow and which the host

The flow's: all points. The host changes nothing for it. It plans to let a batch's light tests run beside the machine lock (its ledger `tech-lead/faults.md`, 2026-12-23). From then on a batch's log can hold a red the lane took back, so until this row is installed the lane keeps that red out of the entry's log.

## Until it is built

- Before a caught mutant counts, read how its run ended: `grep -lE "^remote-run: \S+ \S+ exit (124|75), wall" <the batch's logs>`. A hit has no verdict.
- Run that entry again. When the mutant itself makes a test run without end, name the test files that end, or break another line. node's `--test-timeout` does not help: with it a test that waits or loops still ran into the outer limit (node 24.14.1).
- An entry with `check: true` carries no `timeout` in its command.
