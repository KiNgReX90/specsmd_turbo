# Handoff: an intent review printed again after the code moved binds the first print, says nothing of it, and refuses the file of the reader it sent to the new head

Row 0fz, at main `9a4f7c39`, here the tip. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`. The item review holds the answer already (`S/run-review-read.cjs`, "A dispatch printed again"). This row carries it one level up.

## What is wrong

`noteIntentDispatch` (`S/run-intent-read.cjs:78`) keeps the head and the tree of the first print since the last record, and only adds the range of each later one. The record binds that first tree alone (`S/run-intent-review.cjs:267-280`). So this happens:

1. An intent review is printed over commit A. Its reader is sent, or was meant to be.
2. A correction lands as commit B, and `review` prints again, over B. The print looks like any other. It does not say that an earlier print is open, nor that a file which reads this one will be refused.
3. The reader reads the whole intent at B and writes `verdict: clean`. The record answers `the code moved since the dispatch at A, so ... reads another tree; nothing recorded`, and asks for a fresh dispatch of the same commit B.

The reason for the rule holds: the file may be the answer to the first print, and then nobody read B. What is missing is the question. An item's first review that is printed again asks its reader for the range it read (`readLine` with `again`), and its record stamps the print that the file names. The intent's print asks for that only in a delta, and its record holds the line to the printed ranges and then binds the first one all the same.

## Evidence

The first host, Omega, 28 December 2026, intent `a-finding-carries-nvds-own-score-and-a-check-holds-up-no-answer`. Times are UTC.

- 04:30 the first print, at `36c197a8f`. After it `d2652882b` changed the code.
- 06:30 the second print, `range 804fb623f..08e7ecd50`. A fresh reader read it whole, 0 findings.
- 06:37 the record refused it: `the code moved since the dispatch at 36c197a`.
- 08:03 the third print, of code that reader had read. 08:10 the record, clean, by a second reader.

So one whole intent was read twice, 7 minutes and the tokens of a reader each time. The item reviews of that host had no such case, since their print asks for the range.

## How to fix

1. **A print notes the tree it was made over**, beside its range: `head`, `hash`, `outside`, `base`, `base_commit` and `whole`.
2. **A print beside an open one asks for the range**, by the `read` line an item's print has. `again` goes into `reviewerLines`.
3. **The record binds the print that the file's `read` line names**, and holds the tree against that one. A file without the line binds the first print, as now. So does a note that an older version wrote.

**What must not change.** A file that names the first print is refused once the code moved after it. A file without the line binds the first print. A print between which only the ledger changed still stamps the first one.

**Does any check run on less.** No. A commit is on record as read only when the file says that its reader read the range that ends there, and that range was printed.

**What a host does until then.** After a code change, run the record of the old reader's file first. Its refusal drops the note, and the print after it binds the tree as it stands. With no old file there, since that reader was stopped or never sent, nothing drops the note: a record call without a file prints the dispatch again. The new reader's file is then refused once, and that refusal drops it. Print again and give that same reader its own refused file back, so nobody reads the intent a second time. Both ways were run on the tip in a fixture: the record is taken, at the later commit.

Tried with the diff below. The first new case is red at the tip, and all 11 of `run-intent-review-read.test.cjs` are green with it. The 48 script suites that touch a review or its record are green with it too, 497 cases, on the first host's test machine with git 2.43.0. The whole suite did not run on it.

```diff
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-intent-read.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-intent-read.cjs
index a7f66f76..2171be38 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-intent-read.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-intent-read.cjs
@@ -31,6 +31,7 @@ const proofs = require('./run-proofs.cjs');
 const slot = require('./run-slot.cjs');
 const { previousReview } = require('./run-review-delta.cjs');
 const { fullRange } = require('./run-review-quality.cjs');
+const { READ_KEY, readDoc } = require('./run-review-file.cjs');
 const { holdRead } = require('./run-review-read.cjs');
 const { foldedOn } = require('./run-base.cjs');
 
@@ -76,15 +77,28 @@ function basesRead(tree, a, b, head) {
  * print was given: the `--base`, the commit of it the range starts at, and whether the range is the whole intent.
  */
 function noteIntentDispatch(tree, context, range, held, given = {}) {
+  const open = openPrint(tree, context.rel, held);
   const after = recordedAt(tree, context.rel);
-  const open = held && held.after === after ? held : null;
-  const at = open || dispatchedTree(tree, context.config, given.base);
+  const own = dispatchedTree(tree, context.config, given.base);
+  const at = open || own;
   const read = { whole: Boolean(given.whole || at.whole), base_commit: basesRead(tree, at.base_commit, given.base_commit, at.head) };
-  const ranges = [...(open ? open.ranges : []), { range: fullRange(tree, range), printed: range }];
+  const ranges = [...(open ? open.ranges : []), { range: fullRange(tree, range), printed: range, ...own, whole: Boolean(given.whole), base_commit: given.base_commit || null }];
   fs.mkdirSync(path.dirname(dispatchPath(tree)), { recursive: true });
   fs.writeFileSync(dispatchPath(tree), `${JSON.stringify({ intent: context.intent, head: at.head, hash: at.hash, outside: at.outside, base: at.base, ...read, after, ranges })}\n`);
 }
 
+/** `held`, the note of the last dispatch, where no record followed it yet: a print now is its reader's second one, or that of another reader beside it. */
+const openPrint = (tree, rel, held) => (held && held.after === recordedAt(tree, rel) ? held : null);
+
+/**
+ * What the file at `rel` was read over: the print its `read` line names, with the tree that print was made over, and the first since
+ * the last record for a file without the line, which may be the answer to either. One noted before each print kept its tree is `sent`.
+ */
+function printRead(tree, rel, sent) {
+  const named = holdIntentRead(tree, rel, sent);
+  return named && named.head && readDoc(tree, rel)[READ_KEY] !== undefined ? { ...sent, ...named } : sent;
+}
+
 /** Whether `sent`, the note of the last dispatch, follows the review on record, so the file being recorded is a new round. */
 const newRound = (tree, rel, sent) => Boolean(sent) && sent.after === recordedAt(tree, rel);
 
@@ -95,6 +109,6 @@ const dropIntentDispatch = (tree) => fs.rmSync(dispatchPath(tree), { force: true
 const holdIntentRead = (tree, rel, held) => holdRead(tree, rel, Array.isArray(held.ranges) ? held.ranges : []);
 
 module.exports = {
-  dispatchHolds, dispatchedTree, dropIntentDispatch, holdIntentRead, noteIntentDispatch, onItsBase,
+  dispatchHolds, dispatchedTree, dropIntentDispatch, noteIntentDispatch, onItsBase, openPrint, printRead,
   newRound,
 };
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-intent-review-read.test.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-intent-review-read.test.cjs
index 3384b784..0376daf9 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-intent-review-read.test.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-intent-review-read.test.cjs
@@ -75,6 +75,38 @@ test("an intent dispatch printed again over a later commit keeps the first print
   assert.match(read(tree, REVIEW), new RegExp(`^commit: ${later}$`, "m"));
 });
 
+test("a first intent review printed again over a later commit asks for the range it read, and a file that names the second print is recorded at its commit", () => {
+  const { fixture, tree } = started();
+  const first = intentReview(fixture, tree);
+  assert.equal(readLine(first.out), undefined, "the first print has one range alone");
+  const later = commitOnly(tree, "src/a.ts", "export const a = 5;\n", "landed after the dispatch");
+  const again = intentReview(fixture, tree);
+  const range = rangeOf(again.out);
+  assert.equal(readLine(again.out), `  read ${range}: write read: ${range} into the file, also when the earlier verdict still holds`);
+  write(tree, REVIEW, `verdict: clean\nread: ${range}\n`);
+
+  const recorded = record(fixture, tree);
+
+  assert.equal(recorded.code, 0, shown(recorded));
+  assert.match(read(tree, REVIEW), new RegExp(`^commit: ${later}$`, "m"));
+  assert.match(intentReview(fixture, tree).out, /^intent review clean for the current tree/m);
+});
+
+test("a file that names the first of two intent prints is refused, since the code moved after the tree its reader read", () => {
+  const { fixture, tree } = started();
+  const range = rangeOf(intentReview(fixture, tree).out);
+  const first = head(tree);
+  const later = commitOnly(tree, "src/a.ts", "export const a = 5;\n", "landed after the dispatch");
+  intentReview(fixture, tree);
+  write(tree, REVIEW, `verdict: clean\nread: ${range}\n`);
+
+  const refused = record(fixture, tree);
+
+  assert.equal(refused.code, 3, shown(refused));
+  assert.match(refused.out, new RegExp(`the code moved since the dispatch at ${first.slice(0, 7)}`));
+  assert.equal(head(tree), later, "nothing recorded");
+});
+
 test("a commit between two prints that changes only the ledger moves nothing the record binds, and the record stamps the first print", () => {
   const { fixture, tree } = started();
   const firstRange = rangeOf(intentReview(fixture, tree).out);
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-intent-review.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-intent-review.cjs
index c04d9ba0..27dd0a38 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-intent-review.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-intent-review.cjs
@@ -40,7 +40,7 @@ const { deferredItems } = require('./state-defer.cjs');
 const { proofOwed } = require('./run-review-aside.cjs');
 const { rewrittenNames } = require('./run-mutant-coverage.cjs');
 const { strayedNames } = require('./run-mutant-strayed.cjs');
-const { dispatchHolds, dropIntentDispatch, holdIntentRead, newRound, noteIntentDispatch, onItsBase } = require('./run-intent-read.cjs');
+const { dispatchHolds, dropIntentDispatch, newRound, noteIntentDispatch, onItsBase, openPrint, printRead } = require('./run-intent-read.cjs');
 const { refuseWarmIntent } = require('./run-review-warm.cjs');
 const { removeCopies, reviewerCopy } = require('./run-review-copy.cjs');
 const { readBy } = require('./run-review-sparse.cjs');
@@ -105,7 +105,9 @@ function dispatch(tree, context, reasons, from, folded, previous = null, base =
   const rewritten = rewrittenNames(tree, intent, items);
   // The caught mutants whose find stands on a line their run never read, or whose test changed since, which this review's record runs again.
   const { strayed, changed } = strayedNames(tree, intent, items);
-  noteIntentDispatch(tree, context, range, readDispatch(tree, intent), {
+  const held = readDispatch(tree, intent);
+  const again = Boolean(openPrint(tree, rel, held));
+  noteIntentDispatch(tree, context, range, held, {
     base: given, base_commit: given && readFrom(tree, config, intent, base), whole: !previous,
   });
   const copy = reviewerCopy(tree, config, 'intent', { read: readBy(tree, config, from) });
@@ -140,7 +142,7 @@ function dispatch(tree, context, reasons, from, folded, previous = null, base =
         copy.line,
         `  write ${path.join(tree, rel)}`,
         ...explain,
-      ]),
+      ], 'reviewer', again),
       `then ${recordStartCall(tree)} records it as its own process, and ${recordWaitCall(tree)} blocks on it`,
     ],
   };
@@ -264,7 +266,8 @@ function reviewIntent(options) {
           nameDirt(tree, dirty, ': commit or discard it, then run this command again.')), 'DIRTY');
     }
     if (owed.scanOwed(tree, intent)) return scanRefusal(tree, context, restored);
-    const sent = readDispatch(tree, intent);
+    const noted = readDispatch(tree, intent);
+    const sent = noted && printRead(tree, rel, noted);
     if (!sent || !dispatchHolds(tree, config, sent)) {
       const since = sent ? `moved since the dispatch at ${sent.head.slice(0, 7)}` : 'has no dispatch on record';
       dropIntentDispatch(tree);
@@ -275,7 +278,6 @@ function reviewIntent(options) {
           `discard the unrecorded ${rel}, then run ${intentReviewCall(tree)} for a fresh dispatch of the delta`],
       };
     }
-    holdIntentRead(tree, rel, sent);
     // The record binds what its dispatch read, so the base is the one that dispatch was given, whatever this call names.
     const read = { config: onItsBase(config, sent.base), base_commit: sent.base_commit, whole: sent.whole };
     return record(tree, { ...context, ...read }, sent.head, restored, !newRound(tree, rel, sent));
```
