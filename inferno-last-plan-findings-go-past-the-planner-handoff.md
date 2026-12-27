# Handoff: a plan's last findings all go to an Opus Oracle, also the one with a single answer

Row 0fl, at main `80fe3051`, here the tip. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

`scan --plan` checks a plan once and gives it two fix rounds. In each of these the planner gets every finding. By its own text it decides what it can from the specs and the live code, and returns an `oracle:` block for what it cannot decide.

After the last round the planner is passed over. `planCollect` (`S/run-scan-plan.cjs:204`) ends on `oracleSteps` (`:147`), which prints the `--tier oracle` call for each finding still open. The planner is resumed only to write the decision down. `planDispatch` (`:160`) prints the same to a session that calls once more.

So the round a finding was found in makes it dear, and not whether anyone can decide it. The owner wants that tier for exceptional questions only.

## Evidence

The first host, 27 December 2026, on `12ef5060`. `S/run-scan-plan.cjs` is the same file at the tip. Two plans were checked that night, and both ended after round 3 with one finding, `r3-1`.

- One finding named a comment that the repair had made false and that no item owned. It has one answer. The gaps file is of 01:38:33Z. The session gave the finding to its planner, against what the run printed, and mailed the closed plan at 01:39Z.
- One finding named a test that the repair breaks and that no item owned. The gaps file is of 01:51:13Z. The session followed the print. The plan with the decision was committed at 02:02:30Z, 11 minutes later. That decision also settled what a check asks a server for, so here an `oracle:` block of the planner may have been right.

## How to fix

1. After the last round the planner gets every finding still open, as after the rounds before it. It repairs each one it can decide and returns an `oracle:` block for one it cannot.
2. The collect prints the `--tier oracle` call for each such block, and no longer for each finding. The call after the rounds are spent prints the same.
3. The payload says `last` where it said `oracle`, and `owed: 'planner'` where it said `owed: 'oracle'`. Nothing under `src` reads either but the test below.
4. The Claude launcher, the line on `scan` in the skill and the scanner's own text say so. The Codex texts keep their words, and their pin stays.

What must not change: one pass, at most two fix rounds and no reader after them. A finding with more than one defensible answer is still asked.

What it takes away: no second model sees how the planner answers a last finding. What it wrote after a decision was not read again either. What still catches a wrong repair is `scan --item`, just before the item's dispatch, and the item's cold review.

Tried with the diff below. The changed test in `run-scan-rounds.test.cjs` is red on the tip and green with it. Green with it: `run-scan-rounds` 8, `run-scan-plan` 19, `run-scan-plan-tree` 4, `run-printed-calls` 13, and under `src/__tests__/unit/inferno` `text-budget` 2, `host-pins` 97 and the 58 tests of `inferno-flow` that name the planner, the scanner or a command. The launcher grows by three words, and no ceiling is passed. The rest of the suite did not run with it.

Beside the diff four texts of one long line each change. In `src/flows/inferno/claude/commands/inferno-planner.md`:

> After the second the collect prints the oracle call for each finding still open: run the call, spawn the agent it prints, on the model and effort it prints, with the GAP line, the tree and the paths it names, and resume the planner with each decision as written;

becomes

> After the second, resume the planner with every finding still open. For each `oracle:` block it returns, run the call the collect prints, spawn the agent, on the model and effort it prints, with the block, the tree and the paths it names, and resume the planner with the decision as written;

In `src/flows/inferno/agents/orchestrator/skills/orchestrate/SKILL.md`, "and what is open after the second to the oracle;" becomes "and asks the `oracle` tier only for its block;" In `src/flows/inferno/agents/scanner/agent.md` and `src/flows/inferno/commands/inferno-scanner.md`, "what is still open after the second goes to the oracle." becomes "what is still open after the second goes to the planner."

```diff
--- a/src/__tests__/unit/inferno/inferno-flow.test.ts
+++ b/src/__tests__/unit/inferno/inferno-flow.test.ts
@@ -510,17 +510,20 @@ describe('inferno flow', () => {
 
   // The cross-check's pass prints a dispatch line per cut of the plan, so every launcher spawns
   // them together and collects them all. At most two fix rounds follow, each one reader over the
-  // findings and the repair, and what is still open then goes to the oracle.
+  // findings and the repair. What is still open then is the planner's too, and only its `oracle:` block is asked on.
   // A plan every item of which waits on an unmerged intent waits for that merge; the Codex text keeps the words it had.
   it.each([
-    ['claude/commands/inferno-planner.md', /whose every item waits on an unmerged intent is checked after that merge/],
-    ['codex/skills/specsmd-inferno-planner/SKILL.md', /builds on an unmerged intent is not checked/],
-  ])('%s spawns every cut of the cross-check at once and ends after two fix rounds at the oracle', (rel, waits) => {
+    [
+      'claude/commands/inferno-planner.md', /whose every item waits on an unmerged intent is checked after that merge/,
+      /After the second, resume the planner with every finding still open\. For each `oracle:` block it returns, run the call the collect prints/,
+    ],
+    ['codex/skills/specsmd-inferno-planner/SKILL.md', /builds on an unmerged intent is not checked/, /oracle call for each finding still open/],
+  ])('%s spawns every cut of the cross-check at once and ends after two fix rounds at the planner', (rel, waits, ends) => {
     const text = readFileSync(path.join(INFERNO, rel), 'utf8');
     expect(text).toMatch(/every dispatch line it prints/);
     expect(text).toMatch(/every GAP line in it as one message/);
     expect(text).toMatch(/at most two fix rounds, and the plan is never checked whole again/);
-    expect(text).toMatch(/oracle call for each finding still open/);
+    expect(text).toMatch(ends);
     expect(text).not.toMatch(/LEGAL|MAKER|BUILD/);
     expect(text).toMatch(waits);
   });
--- a/S/run-call.cjs
+++ b/S/run-call.cjs
@@ -200,8 +200,8 @@ function itemScanCall(tree, id, collect = false, intent = null) {
 const probesCall = (tree, id, intent = null) => runCall('probes', tree, intent, [id]);
 
 /**
- * The oracle ask of a cross-check finding still open after both fix rounds. The plan's intent is
- * the positional one, so the call carries no other.
+ * The `--tier oracle` ask of a cross-check finding both fix rounds left open and the planner cannot
+ * decide. The plan's intent is the positional one, so the call carries no other.
  */
 function planOracleCall(tree, plan) {
   return `${RUNNER} dispatch-log ${plan} --tier oracle${flag('tree', tree)}${flag('config', called.config)}`;
--- a/S/run-scan-plan.cjs
+++ b/S/run-scan-plan.cjs
@@ -9,8 +9,9 @@
  * message, each with the brief and its cut to read in one batch. A fix round sends one, with
  * the earlier round's findings and the diff of what the repair changed (run-scan-rounds.cjs).
  * Every finding goes back to the planner through a gaps file, because the printout is capped
- * and the file is not. After the second fix round what is still open goes to the oracle, and
- * no later call dispatches anything.
+ * and the file is not. What is still open after the second fix round goes to the planner too, and the
+ * `oracle` tier is asked only for a finding it cannot decide, which it returns as an `oracle:` block. No
+ * later call dispatches anything.
  */
 
 const fs = require('fs');
@@ -141,12 +142,17 @@ function fixBrief(tree, context, entry, round, earlier, changes) {
   ].join('\n');
 }
 
-/** The end of the cross-check: what is still open goes to the oracle, and the plan to build. */
-function oracleSteps(tree, context) {
+/**
+ * The end of the cross-check. The planner closes what is still open as after any round, so a finding with one grounded
+ * answer costs no ask, and no round reads that repair: each item's check at its dispatch and its cold review do.
+ */
+function lastSteps(tree, context) {
   return [
-    `ask the oracle about each GAP line in ${gapsFileOf(context.dir)}, one at a time: ${planOracleCall(tree, context.intent)}, ` +
-      'then spawn the agent and model it prints',
-    'resume the planner with each decision as written, and the plan goes to build',
+    `resume the planner with every GAP line in ${gapsFileOf(context.dir)} as one message: it repairs each one it can decide, ` +
+      'and returns an `oracle:` block for one it cannot',
+    `for each block it returns, one at a time: ${planOracleCall(tree, context.intent)}, then spawn the agent and model it prints, ` +
+      'and resume the planner with the decision as written',
+    'then the plan goes to build',
   ];
 }
 
@@ -162,10 +168,10 @@ function planDispatch(tree, context) {
     return {
       spent: {
         exit: 3,
-        payload: { ok: false, intent, owed: 'oracle', gapsFile: gapsFileOf(dir) },
+        payload: { ok: false, intent, owed: 'planner', gapsFile: gapsFileOf(dir) },
         out: [
           `the cross-check of ${intent} has had its pass and both fix rounds, so it never checks this plan again`,
-          ...oracleSteps(tree, context),
+          ...lastSteps(tree, context),
           `only an owner who captured this plan anew removes ${rounds.recordFile(dir)} to start over; a repair never does`,
         ],
       },
@@ -192,7 +198,7 @@ function planDispatch(tree, context) {
 
 /**
  * The collect of a round: a clean one ends the cross-check, a round with findings hands every
- * one to the planner for the next fix round, and the last one to the oracle.
+ * one to the planner, for the next fix round or, after the last one, for good.
  */
 function planCollect(tree, context, sent, results) {
   const { intent, dir } = context;
@@ -214,14 +220,14 @@ function planCollect(tree, context, sent, results) {
   rounds.recordRound(tree, dir, intent, round, lines);
   const last = round >= rounds.MAX_ROUNDS;
   const tail = last
-    ? [`the cross-check of ${intent} has had its pass and both fix rounds, so the plan is never checked again`, ...oracleSteps(tree, context)]
+    ? [`the cross-check of ${intent} has had its pass and both fix rounds, so the plan is never checked again`, ...lastSteps(tree, context)]
     : [
       `${rounds.roundName(round)} found ${plural(lines.length, 'finding')}: ${rounds.roundName(round + 1)} checks each of them and only what the repair changes`,
       `resume the planner with every GAP line in ${gapsFile} as one message, then run ${scanCall(tree, context.options.plan)} again`,
     ];
   return {
     exit: 2,
-    payload: { ok: false, intent, gaps: lines, gapsFile, round, oracle: last },
+    payload: { ok: false, intent, gaps: lines, gapsFile, round, last },
     out: [...lib.capLines(gaps, context.maxLines - tail.length), ...tail],
   };
 }
--- a/S/run-scan-rounds.cjs
+++ b/S/run-scan-rounds.cjs
@@ -4,7 +4,7 @@
  * The cross-check's rounds, counted by the script so no agent text has to. A plan is read whole
  * once, in the pass. Each round after it is a fix round: one reader over the earlier round's
  * findings and the parts the repair changed. There are at most two, and what is still open
- * after the second goes to the oracle, so the plan is never read whole again.
+ * after the second goes to the planner, so the plan is never read whole again.
  *
  * Measured on the old plan-time scan: one intent ran six whole-plan rounds and its open gaps
  * rose from 25 to 44; in another, 19 of the last round's 30 gaps sat in text earlier repairs had
--- a/S/run-scan-rounds.test.cjs
+++ b/S/run-scan-rounds.test.cjs
@@ -8,8 +8,8 @@ const { READER_WORDS } = require("./run-scan-slices.cjs");
 
 // The cross-check's end: one pass over the whole plan, then at most two fix rounds. A fix round
 // is one reader over the earlier findings and the parts the repair changed, never the whole plan
-// again, and what is still open after the second goes to the oracle. The script counts the
-// rounds, so no agent text has to.
+// again. What is still open after the second goes to the planner too, and only what it cannot
+// decide is asked of the `oracle` tier. The script counts the rounds, so no agent text has to.
 
 const INSTALLED = { ".claude/agents/specsmd-inferno-scanner.md": "---\nname: specsmd-inferno-scanner\n---\n" };
 const PLAN = ".specs-inferno/intents/beta";
@@ -46,7 +46,7 @@ function round(fixture, lines) {
   return { sent, briefs, texts: briefs.map((brief) => fs.readFileSync(brief, "utf8")), collect: scan(fixture, ["--collect"]) };
 }
 
-test("the plan is read whole once, each fix round is one reader over the earlier findings and the repair, and the second ends at the oracle", () => {
+test("the plan is read whole once, each fix round is one reader over the earlier findings and the repair, and the last findings are the planner's", () => {
   const fixture = twoCuts();
   const pass = round(fixture, LINE("a-two caps the list at 10 and b-two at 20"));
   assert.equal(pass.briefs.length, 2, pass.sent.out);
@@ -75,16 +75,19 @@ test("the plan is read whole once, each fix round is one reader over the earlier
   assert.equal(second.collect.code, 2, second.collect.out + second.collect.err);
   assert.match(second.collect.out, /^GAP r3-1 conflict /m);
   assert.match(second.collect.out, /never checked again/);
-  assert.match(second.collect.out, /run\.cjs dispatch-log beta --tier oracle --tree /);
+  // One grounded answer is the planner's to write; the `--tier oracle` call is for the block it returns.
+  assert.match(second.collect.out, /^resume the planner with every GAP line in \S+ as one message: it repairs each one it can decide, and returns an `oracle:` block for one it cannot$/m);
+  assert.match(second.collect.out, /^for each block it returns, one at a time: run\.cjs dispatch-log beta --tier oracle --tree /m);
   assert.doesNotMatch(second.collect.out, /then run run\.cjs scan/);
   const payload = JSON.parse(scan(fixture, ["--collect", "--json"]).out);
   assert.equal(payload.round, 3);
-  assert.equal(payload.oracle, true);
+  assert.equal(payload.last, true);
 
   const spent = scan(fixture);
   assert.equal(spent.code, 3, spent.out + spent.err);
   assert.equal(dispatchLines(spent.out).length, 0, spent.out);
   assert.match(spent.out, /pass and both fix rounds/);
+  assert.match(spent.out, /^resume the planner with every GAP line in /m);
   assert.match(spent.out, /--tier oracle/);
   const record = /^only an owner who captured this plan anew removes (\S+) to start over; a repair never does$/m.exec(spent.out);
   assert.ok(record && fs.existsSync(record[1]), spent.out);
```
