# Handoff: the record takes the first reviews of two items from one reader, where the print keeps them apart

Row 0fh, at main `80fe3051`, whose `src` is that of `9410da96`, here the tip. It came with the build of 0ey. `12ef5060` refuses it. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

A first review stays one item's, for either lens. `review --items` says so and refuses an item that owes one (`S/run-review-items.cjs:12`, `:48`, `:51`). The record does not hold it. `beside` (`S/run-review-warm.cjs:60`) lets one id sign for a second item when no round of that id stood yet at the commit the file was read at. It asks nothing of whether the file is a delta. So a session that prints `review --item a` and `review --item b`, sends one reader over both and records the two files under one id gets both, exit 0 and 0. `12ef5060` refuses the second as `WARM_REVIEWER`.

What the item loses is the cold read: the reader of the second whole item has just read the first one, its brief and its shared files.

## Evidence

- Run on both versions in the fixture of `run-review-warm.test.cjs`, 2026-12-26, Linux desktop, git 2.43.0: two items, each printed by its own call, both files written, both recorded under `rev-both`. `9410da96`: 0 and 0. `12ef5060`: 0, then `WARM_REVIEWER`.
- Found by the host that judged the tip before it installed it. No session has met it: that host runs `12ef5060`. It is one of the points where the tip stops less than `12ef5060`, and the host put a rule of its own over it until this is built: a first review keeps its own fresh reader per item, only corrections share one.

## How to fix

`beside` holds only for a file whose item has an earlier round of that lens, `previousReview(tree, file)`. The warm rule then refuses the second first review with the line it has, and a fresh reader records it.

The same text keeps the review of a whole item again with one reader, as after a lost commit. The diff leaves that as it is, and the record can ask it the same way.

What must not change: one reader over the deltas of several items signs them all, as row 0ey built it. Three tests of `run-review-warm.test.cjs` made their point on an item without an earlier round, so `bothCorrected()` now records one first.

Tried with the diff below. The new test is red at the tip and green with it. Green too: `run-review-warm` 18, `run-review-items` 13, `run-review-read` 15, `run-review` 32. The rest of the suite did not run with it.

```diff
--- a/S/run-review-warm.cjs
+++ b/S/run-review-warm.cjs
@@ -9,12 +9,13 @@
  * keep every id the intent's rounds carried, the items' and the intent review's alike. An id among
  * them is refused, whichever lens or item it reviewed.
  *
- * But for one reader sent out over several items at once, as over the small deltas of a joined correction
+ * But for one reader sent out over several items at once, over the small deltas of a joined correction
  * (run-review-items.cjs). Its file for the second item was read at a commit that holds no record of the first, so
  * nobody resumed it after a round of its own, and it judges another item than any it signed. So an id is no warm one
  * where every round it signed is another item's and no commit the file under record may have been read at holds one
  * of them (`readEnds` in run-review-read.cjs). Each such commit is asked for the rounds of its own history, so an
- * amended record or a squash since, which HEAD holds under another commit, hides none.
+ * amended record or a squash since, which HEAD holds under another commit, hides none. An item's first review is no
+ * delta, so its reader reads nothing beside it.
  *
  * The same round recorded again keeps its id: a recorded file the gate or the ship sent back to its
  * reviewer, a mutant without a verdict its reviewer answers, and the intent's `--rerun survivors`,
@@ -56,10 +57,13 @@
   return dir ? path.posix.basename(file, '.yaml') : null;
 }
 
-/** Whether one reader read `file` beside every round it signed under `id`, `rounds`: each is another item's, and none stood yet at any of `ends`. */
+/**
+ * Whether one reader read `file`, a delta over an earlier round of its item, beside every round it signed under `id`,
+ * `rounds`: each is another item's, and none stood yet at any of `ends`.
+ */
 function beside(tree, intentId, { file, id }, rounds, ends) {
   const item = itemOf(intentId, file);
-  if (rounds.some((round) => [null, item].includes(itemOf(intentId, round.file)))) return false;
+  if (!previousReview(tree, file) || rounds.some((round) => [null, item].includes(itemOf(intentId, round.file)))) return false;
   const holds = (end) => lib.git(tree, ['cat-file', '-e', `${end}^{commit}`], { tolerate: true }) === null || roundsOf(tree, intentId, end).has(id);
   return ends.length > 0 && !ends.some(holds);
 }
--- a/S/run-review-warm.test.cjs
+++ b/S/run-review-warm.test.cjs
@@ -221,15 +221,28 @@
 const TWO_CLEAN = CLEAN.replace("a-one", "a-two").replace("src/a.ts", "docs/b.md");
 const recordItem = (at, item, id) => run(at.fixture, ["review", "--item", item, "--tree", at.tree, "--reviewer", id]);
 
-/** Both items corrected and committed, over a-one's review by `rev-other`; `read` is the range a reader of that commit names. */
+/** Both items corrected and committed, over a-one's review by `rev-other` and a-two's by `rev-before`; `read` is the range a reader of that commit names. */
 function bothCorrected() {
   const at = intentStarted("rev-other");
+  write(at.tree, TWO_REVIEW, TWO_CLEAN);
+  assert.equal(recordItem(at, "a-two", "rev-before").code, 0);
   write(at.tree, "src/a.ts", "export const a = 5;\n");
   write(at.tree, "docs/b.md", "b, once more\n");
   git(at.tree, ["commit", "-qam", "both corrected"]);
   return { ...at, read: `read: ${git(at.tree, ["rev-parse", "HEAD~1"])}..${git(at.tree, ["rev-parse", "HEAD"])}\n` };
 }
 
+test("the first reviews of two items are never one reader's, also when both were printed before either was recorded", () => {
+  const fixture = repo();
+  for (const item of ["a-one", "a-two"]) assert.equal(run(fixture, ["review", "--item", item, "--tree", fixture.root]).code, 3);
+  write(fixture.root, ITEM_REVIEW, CLEAN);
+  write(fixture.root, TWO_REVIEW, TWO_CLEAN);
+  const at = { fixture, tree: fixture.root };
+  assert.equal(recordItem(at, "a-one", "rev-both").code, 0);
+  warm(fixture.root, recordItem(at, "a-two", "rev-both"), `${TWO_REVIEW} under rev-both, whose id record `, ` of ${ITEM_REVIEW} carries`);
+  assert.equal(recordItem(at, "a-two", "rev-two").code, 0);
+});
+
 test("one reviewer sent out over two items at once signs both, and one resumed after its first record signs no more", () => {
   const at = bothCorrected();
   const { tree } = at;
@@ -254,9 +267,11 @@
 test("a reader resumed after its first record gets no item past the rule with an older read line, once the runner noted a newer print", () => {
   const at = bothCorrected();
   const { tree } = at;
+  let base = null;
   const print = () => {
     const printed = run(at.fixture, ["review", "--item", "a-two", "--tree", tree]);
     assert.equal(printed.code, 3, shown(printed));
+    base = git(tree, ["rev-parse", /^ {2}read (\w+)\.\./m.exec(printed.out)[1]]);
     return git(tree, ["rev-parse", "HEAD"]);
   };
   const first = print();
@@ -264,7 +279,6 @@
   assert.equal(recordItem(at, "a-one", "rev-both").code, 0);
   const second = print();
   assert.notEqual(first, second);
-  const base = git(tree, ["merge-base", "HEAD", "main"]);
   // Both ends were printed, so the read line itself holds.
   write(tree, TWO_REVIEW, `${TWO_CLEAN}read: ${base}..${first}\n`);
   warm(tree, recordItem(at, "a-two", "rev-both"), `${TWO_REVIEW} under rev-both, whose id record `);
```
