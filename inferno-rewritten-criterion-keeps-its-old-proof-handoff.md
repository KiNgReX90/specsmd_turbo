# Handoff: a criterion rewritten after its item's clean review, in a commit of the spec alone, is read by no item review, the mutant caught for its old words counts for the new ones, and an intent reviewer who sees it and proposes a mutant for the new words is refused

Row 0dy. Read on Alpha on 2026-12-23 beside the third meeting of row 0cx, which is the same blind spot from the other side: there a fixed spec keeps a review at `fix`, here a changed spec keeps it `clean`. Reproduced on the tip `0eb99022` and on the first host's installed scripts (`915c1677`, the same `src/`) with the script at the end, and measured on that host's history. No wrong product behaviour was traced to it there.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of `915c1677`, whose `src/` the branch's tip `1eb4a145` holds.

## What is wrong

1. **A clean item review is bound to files, and the spec is none of them.** `itemReviewCurrent` compares the hash of the files the review lists, without the ledger (`S/run-review-hash.cjs:230-237`). That is right for a ticked box or a mark. It also holds after a commit of the spec alone that rewrites a criterion. `review --item` then prints `clean for the current files`, and `integrate` takes the item (`owedReviews`, `S/run-review.cjs`).
2. **A caught mutant names its criterion by number.** `names` (`S/run-mutant-coverage.cjs:177-182`) credits an item entry to the criterion at its number, whatever that criterion says now. `itemProofs` drops an entry whose line of code was rewritten (`placed`, `:123-138`). It drops none whose criterion was. The mutant broke the behaviour the old words asked for, and its test was seen to catch that. Of the new words it says nothing.
3. **The intent review is not told, and may not repair it.** Its dispatch names the spec files and no criterion that changed since an item review read it (`S/run-intent-review.cjs:94-109`). Its record finds the criterion held and takes `verdict: clean`. A reviewer who does see it and proposes a mutant for the new words is refused: "mutants proposes one for a-one:2, which has a mutant its item review caught" (`refuseSecond`, `S/run-review-mutants.cjs:182-196`).
4. **Row 0aj covers another change of the list.** There a criterion is inserted or removed and the numbers move, and its fix reads the words an entry repeats under `says`. Those are the criterion's opening words alone. A rewrite that keeps the opening keeps the entry, with that fix too.

## Evidence

- **Reproduced on Alpha on 2026-12-23 at about 16:05Z.** An item review is recorded clean with a caught mutant for each of its two criteria. A commit of the spec alone turns criterion 2 from "a2 reads two" into "a2 reads two, and b reads nine", while `src/b.ts` reads 2. The script prints, on the tip and on the installed scripts alike:

  ```
  the item's review after the rewrite: exit 0, review a-one clean for the current files (read at 77b3328)
  the closing dispatch names criterion 2: false
  the closing review recorded clean: exit 0, intent review clean, recorded at 72b09d2
  ```

- **The host's clearest case.** Intent `every-machine-starts-on-the-cut-and-earns-its-motion`, item `mte-a-guard-steps-back-to-the-cut-at-the-first-late-transition`, on the host's main. Its last item review is `a2b462242` (2026-12-03), clean. `4f53b1d6c` (2026-12-07), specs and brief alone, reverses half of criterion 5: "a `pointerdown`, a `keydown` or an `animationcancel` while open asks it with `stopped`; no end by the longest duration plus 250 ms asks `stopped`" became "... an `animationcancel`, or no end by the longest duration plus 250 ms, asks `played`". The intent review was recorded clean in `4e0ba8961` (2026-12-14) with no mutant or pin of its own for criterion 5. It counted the item's mutant of 2026-12-03, which breaks the first limb, `span.playing.length === 0`. No recorded mutant broke a reversed limb.
- **What it cost there.** Nothing found. The code of the reversal came an hour later in another item's commit, `215a06cb0`, with a test for each reversed limb (`motion-guard.test.ts:234` and `:263` at `4e0ba8961`), and that item's own reviews list both files. The flow did not ask for either test.
- **How often on that host.** Read with the trial of the fix below at the last clean intent review of each of the host's 64 intents since 2026-11-10. Of 3,015 criteria in 419 reviewed items, 71 did not stand in the spec their item's last review read. 54 of them carry a gate or proof mark and owe no mutant. For 10 the intent review had a mutant or pin of its own. 7, in five items of two intents, stood on the item's older entry alone. Six of the seven name a moved test file, a longer list of files, other evidence or another quoted neighbour, and ask for what they asked before. The seventh is the reversal above. So in six weeks the fix would have asked for seven mutants, and one of them was the one that mattered.
- **The scripts of the measurement** are on Alpha, in `~/.local/share/skoft-agents/Skoft_CRA/inferno-manager/cut-dispatch-20261223/`: `after_clean.py` lists the commits and `cost.cjs` counts what held each criterion.

## How to fix

1. **An item entry counts for the words its review read.** `itemProofs` (`S/run-mutant-coverage.cjs:147-168`) reads the spec at the `commit` of the item's recorded review, from its live or its archived home (`homes`, `S/run-criterion-marks.cjs`). A criterion that does not stand among the criteria there, word for word with its gate or proof mark aside, is `rewritten`. An item mutant or pin that names a rewritten criterion counts for nothing. The intent review then owes that criterion a caught mutant or a checked pin, as it owes one whose line of code was rewritten, and `refuseSecond` takes a proposal for it. A proposal the item review left owed for it (`owedProposals`) is left out the same way. An item with no recorded review, or whose review's commit this clone does not hold, reads as today.
2. **The intent review's dispatch names each one.** One line per rewritten criterion beside the `settled` lines, `rewritten <item>:<n>`, and the same list in the payload. The intent reviewer's text says what it asks: no item review read these words, so judge them against the code and propose for them.
3. **No item review becomes owed by it.** The other fix makes the item's review owed again. That sends two reviewers for every corrected path or number in a spec, and a delta round proposes no mutant, so it would leave the credit of point 2 above as it is. The intent review reads every spec anyway and may propose. A rewritten criterion costs it one mutant.
4. **The commit is that of the last recorded review, not of the first.** A delta reviewer has read a rewrite made in a correction round against the code. Its entry was still caught for the older words, and this fix leaves that. Asking for the first review's words would owe a mutant for every criterion a review itself had corrected.
5. **Built after rows 0dx, 0al, 0dd and 0aj, before row 0cf.** Row 0aj changes which entry counts in the same function. After it an entry names the criterion its words open, and this question is asked of that criterion. `unmarked` strips a mark with the regexes of row 0al, so a mark that gained or lost its full stop rewrites nothing.
   The diff below is written on the bare tip. On top of row 0dx's diff two of its hunks fail, both on a list of names: the `module.exports` line of `S/run-criterion-marks.cjs` and the import from it in `S/run-mutant-coverage.cjs`. Each line takes the names of both rows. Merged so on Alpha on 2026-12-24, with row 0al's regexes and point 1 of row 0aj in, the script below exits 0 and the scripts of rows 0dx and 0aj are green.
6. **The tests**, in `S/run-review-mutants-stand.test.cjs` and `S/run-mutant-coverage-held.test.cjs`: the script as a case, where the closing dispatch prints `rewritten a-one:2`, a clean file without a proposal is refused with criterion 2 named, and the same file with a caught mutant for it is recorded. A criterion that only gained or lost a gate or proof mark, or whose box was ticked, keeps its entry. A pin on a rewritten criterion counts for nothing. An archived intent reads as it did before the archive.

Tried on an export of the tip on 2026-12-23 as points 1 and 2, about 25 lines in three files: the script exits 0, and the 26 test files of the marks, the mutants, the pins, the intent review and the gate review stay green as on the tip, 225 of 225. The diff stands at the end. Not in the trial: the owed proposals of point 1, the payload's list and the reviewer's text of point 2. The trial reads the whole count for its dispatch lines. A build calls `rewritten` alone there, since the count also reads every mark's history.

## Until it is built

A session does not rewrite a criterion after its item's review has read clean. A gate or proof mark at the end of the line and a ticked box are free. Where the words must change, the session sends a fresh contract and quality pair over `<review_commit>..HEAD`, names the spec commit in the brief, asks whether a test catches a mistake in the new words, and records both with `review --item <id> --reviewer <id> --quality-reviewer <id>`. The record takes them over a clean review and stamps HEAD. A finding of that pair sits on the rewritten line of the spec, since the record refuses one on a file the range did not change. No mutant can be proposed for the new words, in that pair or in the intent review, so what the pair says of the test is the only proof they get.

## The script

Run as `node - <scripts folder> < rewrite.js` with the host's installed scripts or the tip's `S/`. Exit 1 is the defect, exit 0 the fix.

```js
const S = require('path').resolve(process.argv[2]), fs = require('fs'), path = require('path');
const { git, run, write } = require(S + '/review-fixture.cjs'), { caughtTree } = require(S + '/run-review-mutants-fixture.cjs');
const DIR = '.specs-inferno/intents/alpha/', SPEC = DIR + 'work-items/a-one.md';
const { fixture, tree } = caughtTree(), read = (file) => fs.readFileSync(path.join(tree, file), 'utf8');
const line = (r) => `exit ${r.code}, ${((r.out + r.err).match(/^(ERROR .*|review a-one .*|intent review .*)$/m) || [''])[0].replace(/^(.{210}).+/, '$1')}`;
// src/b.ts reads 2, so criterion 2 is false from here on. Its opening words, its `says`, stay.
write(tree, SPEC, read(SPEC).replace('- [ ] a2 reads two\n', '- [ ] a2 reads two, and b reads nine\n'));
git(tree, ['commit', '-qam', 'the spec of a-one alone: criterion 2 claims more']);
const item = run(fixture, ['review', '--item', 'a-one', '--tree', tree]), owed = run(fixture, ['review', '--tree', tree]);
write(tree, DIR + 'review.yaml', `read: ${/range (\S+)/.exec(owed.out)[1]}\nverdict: clean\n`);
const closing = run(fixture, ['review', '--tree', tree, '--reviewer', 'rev-2']);
console.log(`the item's review after the rewrite: ${line(item)}\nthe closing dispatch names criterion 2: ${/a-one:2|criterion 2/.test(owed.out)}\nthe closing review recorded clean: ${line(closing)}`);
process.exit(closing.code === 0 ? 1 : 0);
```

## The trial

Its diff against the tip `0eb99022`, applied from the repo's root with `git apply`.

```diff
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-criterion-marks.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-criterion-marks.cjs
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-criterion-marks.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-criterion-marks.cjs
@@ -66,4 +66,7 @@ function proofMark(text) {
 }
 
+/** A criterion's text without the mark its line ends in. */
+const unmarked = (text) => text.replace(MARK, '').replace(PROOF_MARK, '');
+
 /** The command of `verification.<list>` a mark's name stands for under this config, as the header says, or null. */
 function listed(config, list, name) {
@@ -161,3 +164,3 @@ function lateMarks(tree, intentId, itemId, specFile, criteria) {
 }
 
-module.exports = { gateCommand, gateHeld, gateMark, integrateCommand, integrateProof, lateMarks, markGap, proofMark };
+module.exports = { gateCommand, gateHeld, gateMark, homes, integrateCommand, integrateProof, lateMarks, markGap, proofMark, unmarked };
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-intent-review.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-intent-review.cjs
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-intent-review.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-intent-review.cjs
@@ -25,4 +25,5 @@ const { reviewerId } = require('./run-review-file.cjs');
 const { unrecorded } = require('./run-intent-review-file.cjs');
 const owed = require('./run-intent-owed.cjs');
+const { itemProofs } = require('./run-mutant-coverage.cjs');
 const { gateStartCall, intentRecordCall, intentReviewCall, itemReviewCall, scanCall } = require('./run-call.cjs');
 const { recordStartCall, recordWaitCall } = require('./run-call.cjs');
@@ -66,4 +67,8 @@ function scanRefusal(tree, context, folded) {
 }
 
+/** One line per criterion whose words no item review read, which this reviewer judges against the code. */
+const rewrittenLines = (tree, intent, items, config) => itemProofs(tree, intent, items, config)
+  .flatMap((item) => item.rewritten.map((index) => `  rewritten ${item.id}:${index + 1}`));
+
 /**
  * The review owed, from `from` to HEAD; a delta names the recorded review it answers as `previous`,
@@ -104,4 +109,5 @@ function dispatch(tree, context, reasons, from, folded, previous = null, base =
         ...(scanned ? [`  scan ${scan}`] : []),
         ...settled.map((entry) => `  settled ${entry.item} ${entry.range}`),
+        ...rewrittenLines(tree, intent, items, config),
         `  write ${rel}`,
       ]),
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutant-coverage.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutant-coverage.cjs
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutant-coverage.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutant-coverage.cjs
@@ -41,5 +41,5 @@ const path = require('path');
 const lib = require('./run-lib.cjs');
 const { pinProblem, testPaths } = require('./run-review-pins.cjs');
-const { gateMark, lateMarks, markGap, proofMark } = require('./run-criterion-marks.cjs');
+const { gateMark, homes, lateMarks, markGap, proofMark, unmarked } = require('./run-criterion-marks.cjs');
 const { integrateAgainCall } = require('./run-call.cjs');
 const { changedSince, locate } = require('./run-mutant-runs.cjs');
@@ -128,4 +128,20 @@ function placed(tree, intentId, itemId, spec) {
 }
 
+/**
+ * The 0-based indexes of the criteria that do not stand in the spec the item's last review read, their
+ * marks aside: nobody judged those words, and no entry of that review was proposed for them. Without a
+ * review, or a commit this clone holds, none is.
+ */
+function rewritten(tree, intentId, itemId, specFile, criteria) {
+  const doc = reviewDoc(tree, intentId, ['reviews', `${itemId}.yaml`]);
+  const commit = doc && doc.commit ? String(doc.commit).trim() : null;
+  if (!commit) return [];
+  const read = homes(path.relative(tree, specFile).split(path.sep).join('/'))
+    .map((rel) => lib.git(tree, ['show', `${commit}:${rel}`], { tolerate: true })).find((body) => body !== null);
+  if (read === undefined) return [];
+  const then = new Set(acceptanceCriteria(read).map((text) => norm(unmarked(text))));
+  return criteria.flatMap((text, index) => (then.has(norm(unmarked(text))) ? [] : [index]));
+}
+
 /** The 0-based indexes of the criteria whose mark, not late, counts for nothing on the tree, under `unheld` or `unproven` (markGap). */
 function markGaps(tree, criteria, late, configOf) {
@@ -154,14 +170,17 @@ function itemProofs(tree, intentId, ids, config) {
     const where = placed(tree, intentId, id, spec);
     const late = lateMarks(tree, intentId, id, spec.file, criteria);
+    const fresh = rewritten(tree, intentId, id, spec.file, criteria);
+    const held = (entry) => !fresh.some((index) => names(entry, { id, criteria }, index, true));
     return {
       id,
       criteria,
       late,
+      rewritten: fresh,
       ...markGaps(tree, criteria, late, configOf),
       integrate: integrateAgainCall(tree, []),
       tested: tests.length > 0,
       tests,
-      mutants: movedMutants(tree, intentId, id, criteria, moves).filter((entry) => entry.caught === 'yes' && !where(entry).why),
-      pins: recorded(tree, intentId, id, 'pins').filter((pin) => pinProblem(tree, pin, { item: id, tests }) === null),
+      mutants: movedMutants(tree, intentId, id, criteria, moves).filter((entry) => entry.caught === 'yes' && held(entry) && !where(entry).why),
+      pins: recorded(tree, intentId, id, 'pins').filter((pin) => held(pin) && pinProblem(tree, pin, { item: id, tests }) === null),
     };
   });
```
