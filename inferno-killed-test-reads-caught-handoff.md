# Handoff: a test file, a worker or a browser the machine killed counts as a failed test, so its mutant reads as caught and its criterion as proven

Row 0ds. The first host's tech lead reported it on 2026-12-22, after the memory guard on Delta had killed tests of running intents that evening. Read in the code of the tip `3a215d35`, whose `src/` equals the build `915c1677` the host runs. Reproduced on Alpha the same day. No recorded verdict of the host rests on it (Evidence).

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of the tip, whose `src/` still holds the build `915c1677`. A bare `:<n>` is a line of `S/run-mutate-verdict.cjs`.

## What is wrong

1. **Only the command's own end is read as a kill.** `verdictOf` gives no verdict when the command ended on a signal or with 130, 137 or 143 (`S/run-mutate-verdict.cjs:192-194`, `:52`). A runner outlives the process it lost and exits 1.
2. **Then the summary decides.** node --test counts the lost test file as a failure, and Playwright the lost worker or browser. `FAILED_SUMMARY` (`:58`) finds that count and the mutant reads `caught: true`. No assertion saw the mistake.
3. **Two logs name the signal, and nothing reads it.** node --test's TAP report prints `signal: 'SIGKILL'` under the file. Playwright prints `worker process exited unexpectedly (code=null, signal=SIGKILL)`. The one such line `verdictOf` reads is cargo's (`:196`).
4. **One log drops it.** The spec report, which node 24 prints when the command names no reporter, shows the file as failed with `'test failed'` and no cause.
5. **Two kinds leave no trace in the log.** A test fails on a killed process it started itself, or on a killed browser, as on any other red. Only the machine can tell, or the wrapper that started the run there.
6. **A record takes the catch for good.** It writes `caught: yes`, closes clean and counts the criterion as proven. No later record runs that entry again (`S/run-review-mutants.cjs:76`).

## Evidence

- **Reproduced** on Alpha on 2026-12-22 from 20:53Z to 21:08Z. A mutant its test misses reads `caught: false` on a quiet machine and `caught: true` once something killed the test file. An item review whose second criterion rests on such a run records "mutants: 2 ran, 2 caught, 0 survived, 0 without a verdict", clean, with exit 0.
- **Eight of thirteen killed runs read as a catch.** Each was a real run with node 24.14.1, vitest 4.1.10 or Playwright 1.61.1, and "with the change" is the diff below.

| What was killed | Exit | Today | With the change |
| --- | --- | --- | --- |
| node --test's test file, SIGTERM and SIGKILL, spec report | 1 | caught, both | no verdict, both |
| node --test's test file, SIGKILL, TAP report | 1 | caught | no verdict |
| node --test itself, SIGTERM and SIGKILL | 1, 137 | no verdict | no verdict |
| A process the test started, SIGTERM and SIGKILL | 1 | caught, both | caught, both |
| A vitest worker, SIGTERM and SIGKILL | 1 | no verdict | no verdict |
| vitest itself, SIGTERM | 143 | no verdict | no verdict |
| A Playwright worker, SIGKILL | 1 | caught | no verdict |
| Playwright's browser, SIGTERM and SIGKILL | 1 | caught, both | caught, both |

- **It happens on the host.** Delta's memory guard, earlyoom, sent 52 kills on two days: 14 on 2026-12-21 from 16:54:32Z to 17:00:34Z, and 38 on 2026-12-22 from 20:06:58Z to 20:07:28Z. In the second window an `integrate` lost a test file of the project's `test:definitions`. Its log shows `scripts/tester/windows-local.test.mjs` as failed with `'test failed'` alone, exit 1.
- **The kernel's counters do not show a guard's kills.** `oom_kill` in Delta's `/proc/vmstat` read 12 that evening. That is the 12 kernel kills of a probe, and none of the 52.
- **No recorded verdict rests on one.** Every command that ran on Delta in the two windows was read in its session's transcript. No flow mutant whose verdict stands ran in either.
- **The change moves one verdict in 5,734.** All 6,764 mutant logs that stand on Alpha, Omega and Delta were read with the function as it is and as changed. The one that moves is a true catch of 2026-10-26: a script printed its refusal and called `process.exit(1)`, which the spec report shows as it shows a kill. The TAP report names its exit.

Hours: none on record. The cost is in the proof.

## How to fix

1. **Read the signal where the log names it**, in both forms of point 3: no verdict, "killed (SIGKILL)".
2. **Read no verdict from a spec report that fails a whole file without saying why**: no failing test in it, and no error above it. The reason tells the reader to run it with `--test-reporter=tap`, which names the exit or the signal.
3. **Write the wrapper's part into `config.example.yaml`**, at `mutate.run` and `mutate.session.run`: when the machine ended a process of the run, the wrapper says so in one line and exits 137. `verdictOf` reads that as a kill today, and the third test below pins it. It is the only way to see the kinds of point 5.
4. **Without a wrapper, compare `oom_kill` in `/proc/vmstat`** before and after a red run on Linux. A rise gives no verdict. It sees the kernel's kills alone. Not tried.
5. **Build row 0bx with it.** A killed run is recorded `caught: none`, and today a clean record never runs such an entry again. Row 0bx does not change that value, since its mark is for a run that never started. It names the entry to the reviewer who wrote it, who may answer it in the item's next record. The criterion stays owed to the intent review until then.
6. **Build row 0dr with it or after it.** Without it a killed run on the tree as it is reads red, and holds back every mutant of that test.
7. **Row 0du goes in first.** Point 2 sends the reviewer to the TAP report. Without point 4 of row 0du a mutant that does not parse reads `caught: true` in that report.

**Tried on an export of the tip** on Alpha on 2026-12-22, points 1 and 2. On the tip the first and the last test below are red. With the diff all three are green. The flow's 64 test files that name mutate or mutants pass with it, 724 of 724. The diff is written on top of row 0du's.

```diff
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate-verdict.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate-verdict.cjs
@@ -71,6 +71,13 @@ const RUNNER = new RegExp([
   /(?:^|[\s;&|('"/])playwright\s+test\b/.source,
   /(?:^|[\s;&|('"])(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?test\b/.source,
 ].join('|'));
+// The line a runner prints for a process of the run that a signal ended: node --test's TAP report of
+// a test file, and Playwright's of a worker.
+const RUNNER_SIGNAL = [
+  /^[ \t]*exitCode: ~\n[ \t]*signal: '(SIG[A-Z0-9]+)'[ \t]*$/m,
+  /\bworker process exited unexpectedly \(code=null, signal=(SIG[A-Z0-9]+)\)/,
+];
+const TAP_HOW = 'run it with --test-reporter=tap, whose report names its exit or its signal';
 const CHECK_HINT = 'a plain check reads a verdict only as a batch entry that says check: true; else end the criterion\'s line ' +
   'with (gate: <name>), or have the host list the check and its finding line under mutate.checks';
 
@@ -189,6 +196,30 @@ function commandMissing(run, text, config = {}) {
   };
 }
 
+/**
+ * The test file node --test's spec report fails as a whole, without a failing test in it and without
+ * the error that ended it, or null. That is what a killed test file leaves there, since that report
+ * drops the signal. A file that crashed printed node's closing line, or the error that came after
+ * its last test.
+ */
+function endedUnsaid(text) {
+  const at = text.lastIndexOf('failing tests:');
+  if (at === -1 || /^Node\.js v\d|generated asynchronous activity/m.test(text.slice(0, at))) return null;
+  const whole = /^test at (\S+):1:1\n✖ (\S+)(?: \([\d.]+ms\))?\n[ \t]+'test failed'[ \t]*$/gm;
+  const found = [...text.slice(at).matchAll(whole)].find(([, file, name]) => file.endsWith(name));
+  return found ? found[1] : null;
+}
+
+/** Why a red run in which something was killed gives no verdict, as its log tells it, or null. */
+function killedInside(text) {
+  for (const line of RUNNER_SIGNAL) {
+    const said = line.exec(text);
+    if (said) return `killed (${said[1]})`;
+  }
+  const file = endedUnsaid(text);
+  return file ? `${file} ended without a failing test and without an error, as a killed test file does; ${TAP_HOW}` : null;
+}
+
 /**
  * The verdict of one run: `caught` true or false, or null with `why`. `abs` is the mutated file;
  * without it only a build failure and a kill are read. `rel` is its path in the tree. `files` are
@@ -204,6 +235,8 @@ function verdictOf(run, text, abs, { rel = null, files = abs ? [abs] : [], test
   const clean = String(text || '').replace(ANSI, '');
   const signal = /\(signal: \d+, (SIG[A-Z]+)/.exec(clean);
   if (signal && KILL_SIGNALS.has(signal[1])) return { caught: null, why: `killed (${signal[1]})` };
+  const inside = plain ? null : killedInside(clean);
+  if (inside) return { caught: null, why: inside };
   if (rustBuildFailed(clean)) {
     const compiler = compilerKilled(clean);
     if (compiler) return { caught: null, why: `killed (${compiler})` };
```

The test, `S/run-mutate-killed.test.cjs`:

```js
'use strict';
// A mutant whose test run lost a process to a kill has no verdict, never a catch.
const test = require('node:test');
const assert = require('node:assert/strict');

// A child `node --test` prints its summary only when it does not know it runs under one.
delete process.env.NODE_TEST_CONTEXT;

const { git, write } = require('./review-fixture.cjs');
const { batchTree, runBatch } = require('./run-mutate-fixture.cjs');
const { parseItemReview } = require('./run-review-file.cjs');
const { CAUGHT_ONE, REVIEW, mutantRepo, record, withMutants } = require('./run-review-mutants-fixture.cjs');

const PRICE = "export const price = (n) => n * 2;\nexport const label = 'price';\n";
// Green on the tree and on the mutant below, since it never reads the label. KILLED plays the
// machine's memory guard: it ends the test file, or a process the test started, on that signal.
const TEST = "import test from 'node:test';\nimport assert from 'node:assert/strict';\nimport { spawnSync } from 'node:child_process';\n" +
  "import { price } from '../src/price.mjs';\nconst [who, signal] = (process.env.KILLED || '').split(' ');\n" +
  "test('the price doubles', () => {\n  if (who === 'file') process.kill(process.pid, signal);\n" +
  "  const run = spawnSync('bash', ['-c', who === 'child' ? `kill -${signal.slice(3)} $$` : 'true']);\n" +
  "  assert.equal(run.status, 0);\n  assert.equal(price(2), 4);\n});\n";
const MISSED = { criterion: '1', file: 'src/price.mjs', line: 2, find: "'price'", replace: "'cost'" };

function verdict(t, killed, test = 'node --test test/price.test.mjs', config = null) {
  const files = { 'src/price.mjs': PRICE, 'test/price.test.mjs': TEST, ...(config || {}) };
  process.env.KILLED = killed;
  try {
    const { payload, out, err } = runBatch(batchTree(t, files), [{ ...MISSED, test }], { json: true });
    assert.ok(payload, out + err);
    const [entry] = payload.entries;
    return entry;
  } finally {
    delete process.env.KILLED;
  }
}

test('a mutant whose test file something killed reads no verdict, in either report of node --test', (t) => {
  assert.equal(verdict(t, '').caught, false, 'on a quiet machine the mutant survives');
  for (const signal of ['SIGTERM', 'SIGKILL']) {
    const spec = verdict(t, `file ${signal}`);
    assert.equal(spec.caught, null);
    assert.match(spec.why, /^test\/price\.test\.mjs ended without a failing test and without an error/);
    const tap = verdict(t, `file ${signal}`, 'node --test --test-reporter=tap test/price.test.mjs');
    assert.deepEqual([tap.caught, tap.why], [null, `killed (${signal})`]);
  }
});

test('a host wrapper that ends 137 when the machine killed something gives no verdict, whatever the log says', (t) => {
  const guard = '#!/bin/bash\nbash -c "$2"; rc=$?\n[ "$rc" -ne 0 ] && [ -n "$KILLED" ] && { echo "guard: the machine killed a process while this ran"; rc=137; }\nexit $rc\n';
  const files = { 'guard.sh': guard, '.specs-inferno/config.yaml': "mutate:\n  run: 'bash guard.sh {tree} {test}'\n" };
  const quiet = verdict(t, '', 'node --test test/price.test.mjs', files);
  assert.equal(quiet.caught, false);
  for (const killed of ['file SIGTERM', 'child SIGTERM']) assert.equal(verdict(t, killed, 'node --test test/price.test.mjs', files).caught, null);
});

test('review --item holds no criterion proven by a killed test', () => {
  const fixture = mutantRepo({ files: { 'checks/killed.test.mjs': "import test from 'node:test';\ntest('never reads line 2', () => { if (process.env.KILLED) process.kill(process.pid, process.env.KILLED); });\n" } });
  const killed = "  - criterion: 2\n    says: a2 reads two\n    file: src/a.ts\n    line: 2\n    find: \"a2 = 2\"\n    replace: \"a2 = 8\"\n    test: node --test checks/killed.test.mjs\n";
  write(fixture.root, REVIEW, withMutants(CAUGHT_ONE, killed));
  process.env.KILLED = 'SIGTERM';
  const result = record(fixture);
  delete process.env.KILLED;
  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, /mutants: 2 ran, 1 caught, 0 survived, 1 without a verdict/);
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

The flow's: all points above. The host's: its build wrapper has to exit 137 when the machine killed a process of the run. The first host builds that in its `claude-build`.

## Until it is built

- After a red mutant run on a machine with a memory guard, look whether the guard killed something while it ran. For earlyoom that is `journalctl -q -u earlyoom --since "<start>" -o cat | grep -E "sending SIG(TERM|KILL) to process"`. After a hit, run the batch again.
- Name `--test-reporter=tap` in a `node --test` mutant and look for `signal: 'SIG` in its log.
- A screen outside the flow counts a catch by the name of the failing test, never by an exit of 1.
