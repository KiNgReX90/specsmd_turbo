# Handoff: a caught Rust mutant reads no verdict when cargo's own error line lands inside the test summary

Row 0ew, at the tip `fc6d91b7` and in every version. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

`verdictOf` reads a red cargo run as caught by `/^test result: FAILED\b/m` (`S/run-mutate-verdict.cjs:81`). Cargo prints `error: test failed, to rerun pass ...` on stderr as soon as the test binary ends, while the binary's last words are still on their way through stdout. In a log that holds both, that line can stand in the middle of the summary. The word is then `FAILEDerror`, no summary matches, and the mutant is recorded as `caught: none` with "no test summary reports a failure (exit 101)". The reviewer has to propose it again and it waits for a machine again.

## Evidence

- Delta, `a-scan-finds-what-ships-and-the-check-asks-the-right-question`, mail 52, 2026-12-26. The log `mutate-batch-20261226T090901Z-1129603-session-7.log`, lines 23 and 24:

```
test result: FAILEDerror: test failed, to rerun pass `--lib`
. 0 passed; 1 failed; 0 ignored; 0 measured; 7255 filtered out; finished in 0.00s
```

- Counted on Delta at 10:12Z over every kept mutant log: 435 with a failed cargo summary, and in two the line stands inside another line, once in the summary and once in an assertion's text. On Omega none of 70.

## How to fix

Take cargo's own line out of the log before a summary is read, wherever it stands. The rest is then what the test binary wrote. A run that never reached a test keeps its answer: a killed binary is told by its signal, and one that did not start has no summary.

The two new rows of `run-mutate-verdict.test.cjs` are red at `fc6d91b7` and green with the diff, 40 of 40. `run-mutate-verdict-missing.test.cjs` is green.

```diff
--- a/S/run-mutate-verdict.cjs
+++ b/S/run-mutate-verdict.cjs
@@ -74,6 +74,11 @@ const KILLED = new Set([124, 130, 137, 143]);
 const KILL_SIGNALS = new Set(['SIGINT', 'SIGKILL', 'SIGTERM']);
 const SIGNAL_NAMES = { 2: 'SIGINT', 9: 'SIGKILL', 15: 'SIGTERM' };
 const ANSI = /\x1b\[[0-9;]*m/g;
+/**
+ * The line cargo itself prints once a test binary failed. It goes to stderr while the binary's last lines are still on
+ * their way through stdout, so in a log that holds both it may stand in the middle of any of them, the summary's too.
+ */
+const CARGO_FAILED = /error: (?:test|doctest) failed, to rerun pass `[^`\n]*`\n?/g;
 
 // A summary line that reports at least one failure, per runner, on the ANSI-stripped log.
 const FAILED_SUMMARY = [
@@ -285,7 +290,7 @@ function verdictOf(run, text, abs, { rel = null, files = abs ? [abs] : [], test
   const refused = refusal(config, run.code, run.log, 0);
   if (refused) return { caught: null, why: `refused by the host's wrapper (exit ${run.code}): ${refused}`, unrun: true };
   if (run.oom) return { caught: null, why: `killed (the kernel ended ${run.oom} process${run.oom === 1 ? '' : 'es'} of this machine for want of memory while it ran)` };
-  const clean = String(text || '').replace(ANSI, '');
+  const clean = String(text || '').replace(ANSI, '').replace(CARGO_FAILED, '');
   const signal = /\(signal: \d+, (SIG[A-Z]+)/.exec(clean);
   if (signal && KILL_SIGNALS.has(signal[1])) return { caught: null, why: `killed (${signal[1]})` };
   const inside = plain ? null : killedInside(clean);
--- a/S/run-mutate-verdict.test.cjs
+++ b/S/run-mutate-verdict.test.cjs
@@ -14,6 +14,9 @@ const run = (code, extra = {}) => ({ code, signal: null, ...extra });
 
 const CARGO_FAILED = "error[E0308]: mismatched types\n --> src/lib.rs:3:5\n\nerror: could not compile `fixture` (lib test) due to 1 previous error\n";
 const CARGO_RED = "running 1 test\ntest tests::add ... FAILED\n\nfailures:\n\ntest result: FAILED. 0 passed; 1 failed\nerror: test failed, to rerun pass `--lib`\n";
+// Cargo's own line on stderr, in the middle of the summary its test binary still writes on stdout.
+const CARGO_CUT = CARGO_RED.replace("FAILED. 0 passed; 1 failed\nerror: test failed, to rerun pass `--lib`\n", "FAILEDerror: test failed, to rerun pass `--lib`\n. 0 passed; 1 failed\n");
+const CARGO_CUT_EARLIER = CARGO_CUT.replace("result: FAILEDerror: test failed, to rerun pass `--lib`\n", "result: error: test failed, to rerun pass `--lib`\nFAILED");
 const CARGO_KILLED = "running 1 test\nerror: test failed, to rerun pass `--lib`\n\nCaused by:\n  process didn't exit successfully: `/t/deps/fixture-1` (signal: 9, SIGKILL: kill)\n";
 
 const NODE_CJS = `  /w/app/src/s.ts:1\n  module.exports = (if 1 { 2 });\n                    ^^\n  \n  SyntaxError: Unexpected token 'if'\n      at wrapSafe (node:internal/modules/cjs/loader:1743:18)\n`;
@@ -42,6 +45,8 @@ const ANSI_NODE_FAILED = "\x1b[34m\u2139 fail 1\x1b[39m\n";
 for (const [name, result, text, expected] of [
   ["a green run", run(0), "test result: ok", { caught: false }],
   ["a red cargo test", run(101), CARGO_RED, { caught: true }],
+  ["a red cargo test whose summary cargo's own line cuts", run(101), CARGO_CUT, { caught: true }],
+  ["one it cuts a word earlier", run(101), CARGO_CUT_EARLIER, { caught: true }],
   ["a cargo build that failed", run(101), CARGO_FAILED, { caught: null, why: "did not build" }],
   ["a test binary the cap killed", run(101), CARGO_KILLED, { caught: null, why: /killed/ }],
   ["a run killed with exit 137", run(137), "", { caught: null, why: /killed \(exit 137\)/ }],
```
