# Handoff: one fresh reviewer over the small deltas of several items is refused as warm at its second record

Row 0ey, at the tip `fc6d91b7`, since the build of 0ct. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

`refuseWarm` (`S/run-review-warm.cjs:45`) refuses a reviewer id that any recorded round of the intent carries. The rule is there so that no resumed reviewer judges its own verdict (row 0ct). It also stops a reader nobody resumed: one fresh reviewer sent out over the small deltas of three items writes three files, the first is recorded, and the second is refused, since its id now stands in the first. So each item's delta costs two fresh readers, however small, and each of them reads the same spec, brief and shared files again.

## Evidence

- Delta, `a-scan-finds-what-ships-and-the-check-asks-the-right-question`, mail 49. The journal of 2026-12-26T05:15:47.925Z: `review --item sfm-a-package-grype-cannot-place-counts-as-not-checked`, exit 2, `WARM_REVIEWER`, ids `a1d436866af1984f4` and `ad453aef49d2c2cae`, "whose id record c9f72e084 of .../sfm-a-go-project-is-read-without-starting-go.yaml carries". Both files were read at one commit, before that record.
- The price there: 12 readers before the next fold and about 16 after it, for corrections of a few lines on 13 items that share files.
- Row 0ct counted what the rule is for: 29 reuses on the same item, 2 across items.

## How to fix

An id is no warm one where every round it signed is another item's, and was recorded after the commit the file under record was read at. Then the reader had its dispatch before any verdict of its own stood. The same item again, the intent review, and a reader resumed after a record stay refused. The commit read is the end of the range the dispatch printed, or the one the file names under `read:` (row 0ei), and a file with neither is refused as now.

The orchestrator's step 2 (`agent.md:75`) gets the sentence that allows it, and gives up as many words: "One fresh reviewer may take the printed deltas of several items in one message."

Tried with the diff below: `run-review-warm.test.cjs` 15 of 15, its new test red at `fc6d91b7`. The rest of the suite did not run with it.

```diff
--- a/S/run-review-warm.cjs
+++ b/S/run-review-warm.cjs
@@ -9,6 +9,11 @@
  * keep every id the intent's rounds carried, the items' and the intent review's alike. An id among
  * them is refused, whichever lens or item it reviewed.
  *
+ * But for one reader sent out over several items at once, as over the small deltas of a joined correction. Its file for
+ * the second item was read at a commit that holds no record of the first, so nobody resumed it after a round of its own,
+ * and it judges another item than any it signed. So an id is no warm one where every round it signed is another item's
+ * and was recorded after the commit the file under record was read at (`readAt`).
+ *
  * The same round recorded again keeps its id: a recorded file the gate or the ship sent back to its
  * reviewer, a mutant without a verdict its reviewer answers, and the intent's `--rerun survivors`,
  * which no reviewer reads at all. That is the id the file at HEAD carries, with no dispatch printed
@@ -21,43 +26,55 @@ const { previousReview } = require('./run-review-delta.cjs');
 const { notedRanges } = require('./run-review-quality.cjs');
 const { intentReviewCall, itemReviewCall } = require('./run-call.cjs');
 
-/** Every reviewer id a recorded round of the intent carries, each with its first record: `{ commit, file }`. */
-function recordedRounds(tree, intentId) {
+/** Every recorded round of the intent by the id of its reviewer, newest first, each `{ commit, file }`. */
+function roundsOf(tree, intentId) {
   const dirs = [['intents'], ['archive', 'intents']].map((base) => [lib.SPECS_DIR, ...base, intentId].join('/'));
   const rounds = new Map();
   let [commit, file] = [];
-  // Newest first, so the last one read of an id is its first record.
   for (const line of lib.gitLines(tree, ['--literal-pathspecs', 'log', 'HEAD', '-p', '-U0', '--no-color', '--no-ext-diff', '--no-renames',
     '--format=commit %h', '--', ...dirs.flatMap((dir) => [`${dir}/reviews`, `${dir}/review.yaml`])])) {
     const [, key, value] = /^(commit |\+\+\+ b\/|\+reviewer: )(\S+)\s*$/.exec(line) || [];
     if (key === 'commit ') commit = value;
     else if (key === '+++ b/') file = value;
-    else if (key) rounds.set(value, { commit, file });
+    else if (key) rounds.set(value, [...(rounds.get(value) || []), { commit, file }]);
   }
   return rounds;
 }
 
+/** Every reviewer id a recorded round of the intent carries, each with its first record. */
+const recordedRounds = (tree, intentId) => new Map([...roundsOf(tree, intentId)].map(([id, rounds]) => [id, rounds.at(-1)]));
+
+/** The item a lens file is of, or null for the intent review's. */
+const itemOf = (file) => (/\/reviews\/(?:quality\/)?([^/]+)\.yaml$/.exec(file) || [null, null])[1];
+
 /**
  * Refuse the record of `signed`, each `{ file, id, again }`, when an id is one an earlier round carries.
  * `again` says no dispatch of that file's lens went out since the last record, so the id the file holds
- * at HEAD is that round's own. `call` prints the fresh dispatch.
+ * at HEAD is that round's own. `readAt` gives the commit a file was read at, or null, and `call` prints the fresh dispatch.
  */
-function refuseWarm(tree, intentId, signed, call) {
-  const rounds = recordedRounds(tree, intentId);
+function refuseWarm(tree, intentId, signed, call, readAt = () => null) {
+  const rounds = roundsOf(tree, intentId);
   const own = ({ file, id }) => (previousReview(tree, file) || {}).reviewer === id;
-  const warm = signed.filter((one) => rounds.has(one.id) && !(one.again && own(one)));
+  /** Whether one reader read this file beside every round it signed, each of another item. */
+  const beside = ({ file, id }) => {
+    if (rounds.get(id).some((round) => itemOf(round.file) === null || itemOf(round.file) === itemOf(file))) return false;
+    const at = readAt(file);
+    return Boolean(at) && rounds.get(id).every(({ commit }) => lib.git(tree, ['merge-base', '--is-ancestor', commit, at], { tolerate: true }) === null);
+  };
+  const warm = signed.filter((one) => rounds.has(one.id) && !(one.again && own(one)) && !beside(one));
   if (warm.length === 0) return;
-  const said = warm.map(({ file, id }) => `${file} under ${id}, whose id record ${rounds.get(id).commit} of ${rounds.get(id).file} carries`);
+  const first = ({ id }) => rounds.get(id).at(-1);
+  const said = warm.map((one) => `${one.file} under ${one.id}, whose id record ${first(one).commit} of ${first(one).file} carries`);
   throw new lib.RunError(`refusing to record ${said.join(' and ')}: every review round is a fresh dispatch, and a reviewer of an earlier ` +
     `round of this intent judges its own verdict. Discard the unrecorded ${warm.map(({ file }) => file).join(' and ')}, then run ${call} for a fresh dispatch.`,
   'WARM_REVIEWER');
 }
 
-/** The item record's, `signed` its lens files each with the id it is recorded under. */
-function refuseWarmItem(tree, { intent, item, qualityRel }, signed) {
+/** The item record's, `signed` its lens files each with the id it is recorded under, `readAt` the commit each was read at. */
+function refuseWarmItem(tree, { intent, item, qualityRel }, signed, readAt) {
   const printed = notedRanges(tree, intent.id, item.id).map(({ lens }) => lens);
   refuseWarm(tree, intent.id, signed.map(([file, id]) => ({ file, id, again: !printed.includes(file === qualityRel ? 'quality' : 'contract') })),
-    itemReviewCall(tree, item.id));
+    itemReviewCall(tree, item.id), readAt);
 }
 
 /** The intent record's, `again` true for a round recorded before (newRound in run-intent-read.cjs). */
--- a/S/run-review-warm.test.cjs
+++ b/S/run-review-warm.test.cjs
@@ -216,6 +216,34 @@ test("a second item is refused under the first item's reviewer", () => {
   assert.equal(record("rev-two").code, 0);
 });
 
+test("one reviewer sent out over two items at once signs both, and one resumed after its first record signs no more", () => {
+  const { fixture, tree } = intentStarted("rev-other");
+  const [one, two] = [ITEM_REVIEW, ITEM_REVIEW.replace("a-one", "a-two")];
+  const record = (item, id) => run(fixture, ["review", "--item", item, "--tree", tree, "--reviewer", id]);
+  write(tree, "src/a.ts", "export const a = 5;\n");
+  write(tree, "docs/b.md", "b, once more\n");
+  git(tree, ["add", "-A"]);
+  git(tree, ["commit", "-qm", "both corrected"]);
+  const read = git(tree, ["rev-parse", "HEAD"]);
+  const range = `read: ${git(tree, ["rev-parse", "HEAD~1"])}..${read}\n`;
+  // Read at one commit by one reader, and recorded one after the other.
+  write(tree, one, `# read again\n${CLEAN}${range}`);
+  write(tree, two, `item: a-two\nverdict: clean\nfiles: [docs/b.md]\n${range}`);
+  for (const item of ["a-one", "a-two"]) {
+    const recorded = record(item, "rev-both");
+    assert.equal(recorded.code, 0, shown(recorded));
+  }
+  // The same item again, and another one read after a record of its own.
+  write(tree, "docs/b.md", "b, a last time\n");
+  git(tree, ["commit", "-qam", "b corrected"]);
+  const again = run(fixture, ["review", "--item", "a-two", "--tree", tree]);
+  assert.equal(again.code, 3, shown(again));
+  write(tree, two, `# read again\nitem: a-two\nverdict: clean\nfiles: [docs/b.md]\nread: ${/^ {2}read (\S+): /m.exec(again.out)[1]}\n`);
+  warm(tree, record("a-two", "rev-both"), `${two} under rev-both, whose id record `);
+  warm(tree, record("a-two", "rev-other"), `${two} under rev-other, whose id record `, ` of ${one} carries`);
+  assert.equal(record("a-two", "rev-last").code, 0);
+});
+
 test("neither lens takes the other's earlier reviewer, and one refusal names both files", () => {
   const h = quality.host();
   const as = (contract, second) => h.at(["review", "--item", "a-one", "--reviewer", contract, "--quality-reviewer", second]);
--- a/S/run-review.cjs
+++ b/S/run-review.cjs
@@ -263,7 +263,7 @@ async function record(tree, context, ledger) {
   // The runner runs the review's mutants and writes what they said into the file (run-record-tree.cjs),
   // beside every file this record signs.
   const signed = [[rel, reviewer], ...(both ? [[qualityRel, qualityReviewer]] : [])];
-  refuseWarmItem(tree, context, signed);
+  refuseWarmItem(tree, context, signed, (file) => heldRanges(tree, context, [file]).map(({ range }) => range.split('..')[1])[0] || null);
   // The ranges the lenses read, each file's read line held to them before anything runs (run-review-read.cjs).
   const ranges = heldRanges(tree, context, signed.map(([file]) => file));
   // A clean verdict records only over the prove its item owes, asked before a mutant runs.
```
