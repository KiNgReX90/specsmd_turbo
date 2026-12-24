# Handoff: a mutant whose file does not parse reads as caught when the host's wrapper runs the test in a copy of the tree, because the parse check knows the tree's own path alone

Row 0du. Found by the first host's inferno-manager on 2026-12-22, while it read every mutant log of the host for rows 0dr and 0ds. Read in the code of the tip `3a215d35`, whose `src/` equals the build `915c1677` the host runs. Reproduced on Alpha the same day. No recorded verdict of the host was found to rest on it (Evidence).

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of the tip, whose `src/` still holds the build `915c1677`.

## What is wrong

1. **The flow means to give such a mutant no verdict.** A file that does not parse never reaches the test, so `verdictOf` answers "did not parse" (`S/run-mutate-verdict.cjs:208`), and `S/run-mutate-verdict.test.cjs:49-55` pins it.
2. **It finds the file by its path in the tree.** For node the line above the error must be exactly that path (`S/run-mutate-verdict.cjs:134-135`). For vitest the `File:` line must be that path or its end (`S/run-mutate-verdict.cjs:155`).
3. **A wrapper runs the test somewhere else.** `mutate.run` and `mutate.session` exist to send the tree to a copy, on this machine or another. The runner prints the copy's path there, so neither check finds the file.
4. **The failing summary then reads `caught: true`.** The criterion counts as proven by a mistake no test ever read. On a host that wraps its mutant tests the check never works.
5. **Svelte is missed in place as well.** vitest prints `CompileError: <file>:<line>:<column>` for a component that does not compile. `vitestParseFailed` (`S/run-mutate-verdict.cjs:148`) knows `Transform failed` and `Parse failure` alone.
6. **node's TAP report hides the error in place too.** `node --test --test-reporter=tap` prints what the test file wrote behind `# `, so neither the path line nor the `SyntaxError` line matches, and the mutant reads `caught: true`. Row 0ds tells the reviewer to use that report, so without this point the one row leads into the hole of the other.

## Evidence

- **Reproduced** on Alpha on 2026-12-22 at 21:12Z. The same mutant, `n * 2` made `n * `, reads "did not parse" in place and `caught: true` through a `mutate.run` that copies the tree first. A Svelte component that does not compile reads `caught: true` in place, from vitest 4.1.10 with Svelte 5.
- **The TAP report, reproduced** on Alpha on 2026-12-24 with node 24.14.1. A mutant that does not parse reads `caught: true` with `--test-reporter=tap`, in place and in a copy, on the tip and also with points 1 to 3 below. With point 4 it reads "did not parse" in both.
- **21 mutants on the host.** Of the 6,492 batch runs whose logs stand on Alpha, Omega and Delta, 21 stopped on a syntax error in the project's own file. All ran on Delta on 2026-12-21, for one intent, in three trees named for a builder and two named for a reviewer. All 21 read `caught: yes`.
- **"Did not parse" was never read there.** None of the 355 batch results on the three machines holds it.
- **With the change all 21 read "did not parse"**, from the same logs.
- **No recorded verdict was found to rest on one.** Every caught mutant in a JavaScript, TypeScript or Svelte file that a review record of the host's main or of its seven live branches names was put into its file again at the record's commit. All 1,196 parse. Another 84 could not be placed again, and 7,628 older entries name no file, so neither could be checked.

Hours: none on record. The cost is in the proof.

## How to fix

1. **Hand `verdictOf` the file's path in the tree** beside its full path. The three callers hold it.
2. **A printed path names the mutated file when it ends on that path**, whatever stands before it. Another file with the same ending is one that does not parse either, and no verdict is the safe answer there.
3. **Read Svelte's `CompileError` line** in the same way. A test that itself compiles a component prints the error without a path, so its catch stays a catch. The host's logs hold four of those.
4. **Strip the `# ` that the TAP report puts before a line**, before the parse check reads the lines. The summaries are read from the log as it is, so `# fail 1` still counts.

**Tried on an export of the tip** on Alpha on 2026-12-22, points 1 to 3. The flow's test files that name mutate or mutants passed with points 1 and 2 and row 0ds's diff together, 726 of 726. Point 3 came after that run and was held to `S/run-mutate-verdict.test.cjs` and both rows' tests. Point 4 was added on 2026-12-24 and ran only with the tests of rows 0du, 0ds, 0dw and 0bx. On the tip all four tests below are red, and with the diff all four are green.

```diff
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate-batch.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate-batch.cjs
@@ -138,7 +138,7 @@ function execute(hs, e, prefix, label) {
   if (why) return { caught: null, why };
   const run = runOf(hs, e, prefix, label);
   if (!run) return { caught: null, ...noVerdict(hs) };
-  const verdict = verdictOf(run, readLog(run.log), e.abs, { test: e.test, checks: hs.checks, check: e.check, config: hs.config });
+  const verdict = verdictOf(run, readLog(run.log), e.abs, { rel: e.rel, test: e.test, checks: hs.checks, check: e.check, config: hs.config });
   return { ...verdict, code: run.code, log: run.log, signal: run.signal };
 }
 
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate-session.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate-session.cjs
@@ -181,7 +181,7 @@ function mutant(hs, e, prefix) {
   let verdict = sent ? { caught: null, why: `the send of ${sent.rel} into the session failed (exit ${sent.code} -> ${sent.log})`, code: sent.code, log: sent.log } : null;
   if (!verdict) {
     const run = runIn(hs, e, prefix, `session-${e.k}`);
-    const read = verdictOf(run, readLog(run.log), e.abs, { test: e.test, checks: hs.checks || [], config: hs.config });
+    const read = verdictOf(run, readLog(run.log), e.abs, { rel: e.rel, test: e.test, checks: hs.checks || [], config: hs.config });
     verdict = { ...read, code: run.code, log: run.log, signal: run.signal };
   }
   verdicts.set(e.k, verdict);
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate-verdict.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate-verdict.cjs
@@ -131,10 +131,16 @@ function othersFailed(text, files) {
   return failed.some((name) => own.includes(crateName(name))) ? null : failed;
 }
 
-function nodeParseFailed(lines, abs) {
-  const header = new RegExp(`^\\s*(?:file://)?${escape(abs)}:\\d+\\s*$`);
+/**
+ * Whether `said`, a path a runner printed, is the mutated file: `abs`, or `rel` in the copy of the
+ * tree a host's wrapper ran the test in, whose path is the copy's own.
+ */
+const isMutated = (said, abs, rel) => said === abs || Boolean(rel && said.endsWith(`/${rel}`));
+
+function nodeParseFailed(lines, abs, rel) {
   for (let i = 0; i < lines.length; i += 1) {
-    if (!header.test(lines[i])) continue;
+    const header = /^\s*(?:file:\/\/)?(\/.+):\d+\s*$/.exec(lines[i]);
+    if (!header || !isMutated(header[1], abs, rel)) continue;
     for (let j = i + 1; j < Math.min(lines.length, i + 8); j += 1) {
       if (!/^\s*SyntaxError\b/.test(lines[j])) continue;
       const frame = lines.slice(j + 1).find((line) => line.trim().length > 0) || '';
@@ -145,14 +151,16 @@ function nodeParseFailed(lines, abs) {
   return false;
 }
 
-function vitestParseFailed(lines, abs) {
+function vitestParseFailed(lines, abs, rel) {
   for (let i = 0; i < lines.length; i += 1) {
+    const svelte = /^\s*CompileError: (\/\S+?):\d+:\d+ /.exec(lines[i]);
+    if (svelte && isMutated(svelte[1], abs, rel)) return true;
     if (!/Transform failed with \d+ error|Error: Parse failure\b/.test(lines[i])) continue;
     for (let j = i + 1; j < Math.min(lines.length, i + 30); j += 1) {
       if (/^\s*FAIL\s/.test(lines[j])) break;
       const file = /^\s*File: (\S+?)(?::\d+(?::\d+)?)?\s*$/.exec(lines[j]);
       // A root-relative `/src/s.ts` names the same file as its absolute path.
-      if (file && file[1].startsWith('/') && abs.endsWith(file[1])) return true;
+      if (file && file[1].startsWith('/') && (abs.endsWith(file[1]) || isMutated(file[1], abs, rel))) return true;
     }
   }
   return false;
@@ -183,12 +191,13 @@ function commandMissing(run, text, config = {}) {
 
 /**
  * The verdict of one run: `caught` true or false, or null with `why`. `abs` is the mutated file;
- * without it only a build failure and a kill are read. `files` are the mutated files a failed build
- * is held to (`abs` alone by default), `test` the command as the reviewer wrote it, and `checks`
- * the host's checks, each `{match, finding}` as regexes, `check` true when the test is a plain check,
- * and `config` the host's config, whose `verification.refused` marks a run the wrapper refused.
+ * without it only a build failure and a kill are read. `rel` is its path in the tree. `files` are
+ * the mutated files a failed build is held to (`abs` alone by default), `test` the command as the
+ * reviewer wrote it, and `checks` the host's checks, each `{match, finding}` as regexes, `check`
+ * true when the test is a plain check, and `config` the host's config, whose
+ * `verification.refused` marks a run the wrapper refused.
  */
-function verdictOf(run, text, abs, { files = abs ? [abs] : [], test = null, checks = [], check: plain = false, config = {} } = {}) {
+function verdictOf(run, text, abs, { rel = null, files = abs ? [abs] : [], test = null, checks = [], check: plain = false, config = {} } = {}) {
   if (run.signal) return { caught: null, why: `ended on ${run.signal}` };
   if (run.code === 0) return { caught: false };
   if (KILLED.has(run.code)) return { caught: null, why: `killed (exit ${run.code})` };
@@ -204,8 +213,9 @@ function verdictOf(run, text, abs, { files = abs ? [abs] : [], test = null, chec
     }
     return { caught: null, why: 'did not build' };
   }
-  const lines = clean.split('\n');
-  if (abs && (nodeParseFailed(lines, abs) || vitestParseFailed(lines, abs))) return { caught: null, why: 'did not parse' };
+  // node --test's TAP report prints what the test file wrote behind `# `.
+  const lines = clean.split('\n').map((line) => line.replace(/^\s*# /, ''));
+  if (abs && (nodeParseFailed(lines, abs, rel) || vitestParseFailed(lines, abs, rel))) return { caught: null, why: 'did not parse' };
   if (plain) return { caught: true };
   const missing = commandMissing(run, clean, config);
   const check = test === null ? null : checks.find((entry) => entry.match.test(test));
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate.cjs
@@ -108,7 +108,7 @@ function outcome(out, options, { rel, abs, n, checks, config }, unsealed, run) {
     const how = run ? `ended on ${run.signal}` : 'never ran';
     return { exit: 2, payload: { file: rel, line: n, signal: run && run.signal }, out: [...out, `the test ${how}, so there is no verdict; ${at} is restored`] };
   }
-  const verdict = verdictOf(run, readLog(run.log), abs, { test: options.test, checks, config });
+  const verdict = verdictOf(run, readLog(run.log), abs, { rel, test: options.test, checks, config });
   const said = verdict.caught === null ? `no verdict: ${verdict.why}` : `caught ${verdict.caught ? 'yes' : 'no'}`;
   return {
     // A killed run is this machine's failure, not the mutant's; a build that failed is the mutant's.
```

The test, `S/run-mutate-parse-copy.test.cjs`:

```js
'use strict';
// A host's wrapper may run the test in a copy of the tree on another path or machine, and a runner
// prints the copy's paths. A mutant that breaks its own file's syntax never reaches the test there
// either, so it has no verdict, as it has none in place.
const test = require('node:test');
const assert = require('node:assert/strict');

// A child `node --test` prints its summary only when it does not know it runs under one.
delete process.env.NODE_TEST_CONTEXT;

const { batchTree, runBatch } = require('./run-mutate-fixture.cjs');
const { verdictOf } = require('./run-mutate-verdict.cjs');

const FILES = {
  'src/price.mjs': 'export const price = (n) => n * 2;\n',
  'test/price.test.mjs': "import test from 'node:test';\nimport assert from 'node:assert/strict';\nimport { price } from '../src/price.mjs';\ntest('the price doubles', () => assert.equal(price(2), 4));\n",
};
const COPIES = {
  'copy.sh': '#!/bin/bash\nrm -rf "$1/../copy" && cp -r "$1" "$1/../copy" && cd "$1/../copy" && bash -c "$2"\n',
  '.specs-inferno/config.yaml': "mutate:\n  run: 'bash copy.sh {tree} {test}'\n",
};
const mutant = (criterion, replace, report = '') => ({ criterion, file: 'src/price.mjs', line: 1, find: 'n * 2', replace, test: `node --test ${report}test/price.test.mjs` });
const TAP = '--test-reporter=tap ';

for (const [where, files] of [['in place', {}], ["in the wrapper's copy of the tree", COPIES]]) {
  test(`a mutant whose file does not parse has no verdict ${where}, and one that parses keeps its catch`, (t) => {
    const { payload, out, err } = runBatch(batchTree(t, { ...FILES, ...files }), [mutant('1', 'n * '), mutant('2', 'n * 3'), mutant('3', 'n * ', TAP), mutant('4', 'n * 3', TAP)], { json: true });
    assert.ok(payload, out + err);
    const wanted = [[null, 'did not parse'], [true, undefined]];
    assert.deepEqual(payload.entries.map((e) => [e.caught, e.why]), [...wanted, ...wanted], 'the spec report, then the TAP report');
  });
}

// What vitest prints, each with the path of the copy.
const FAILED = '\n Test Files  1 failed (1)\n      Tests  no tests\n';
for (const [what, rel, text] of [
  ['vitest that cannot transform it', 'src/s.ts', 'Error: Transform failed with 1 error:\n  Plugin: vite:esbuild\n  File: /w/copy/src/s.ts:1:26\n'],
  ['vitest that cannot compile it as Svelte', 'src/S.svelte', 'CompileError: /w/copy/src/S.svelte:5:10 Unexpected token\nhttps://svelte.dev/e/js_parse_error\n'],
]) {
  test(`a mutated file reads did not parse from ${what}, whatever tree it ran in`, () => {
    for (const abs of [`/w/app/${rel}`, `/w/copy/${rel}`]) {
      assert.deepEqual(verdictOf({ code: 1, signal: null, log: 'x.log' }, text + FAILED, abs, { rel, test: 'npx vitest run' }), { caught: null, why: 'did not parse' });
    }
    assert.equal(verdictOf({ code: 1, signal: null, log: 'x.log' }, text + FAILED, '/w/app/src/other.ts', { rel: 'src/other.ts', test: 'npx vitest run' }).caught, true, 'another file');
  });
}
```

## Joint order with rows 0du, 0ds, 0dw and 0bx

These four are one work item. All four change `verdictOf` in `S/run-mutate-verdict.cjs` or what reads its answer.

- **Order of the diffs: 0du, 0ds, 0dw, 0bx.** Each diff is written on top of the one before it and applies there with `git apply`.
- **Order inside `verdictOf` once all four are in**, first answer wins: the signal, exit 0, the kill codes with 124, the refusal (with `unrun: true`), cargo's signal line, a killed process of the runner (not for a plain check), a failed build, a file that does not parse (in the tree or in the wrapper's copy), a plain check, the check's finding line, the missing command, the failing summary. An answer that takes a verdict away stands above every answer that gives a catch.
- **They do not undo each other.** On an export of the tip on 2026-12-24, node 24.14.1, the four tests of the four rows ran on all four diffs together: 16 cases, all green. The flow's other tests were read for pins and not run on the four together, so the build runs them.
- **After these four: row 0dr, with row 0dg.** Row 0dr runs the test on the tree as it is and reads that run with this same `verdictOf`.

## Which part is the flow and which the host

All of it is the flow's.

## Until it is built

Before a caught mutant in a JavaScript, TypeScript or Svelte file counts, search the batch's logs for `SyntaxError` and `CompileError`: `grep -lE "^ *(SyntaxError|CompileError)" <the batch's logs>`. Where the error stands in the mutated file, write the mutant again so that it parses, and run it again.
