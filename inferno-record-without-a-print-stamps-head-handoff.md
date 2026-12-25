# Handoff: a review recorded without a noted print is stamped at HEAD, also where its own `read:` line names an older commit, so the record claims commits nobody read

Row 0ei. Met on the first host on 2026-12-25 by two runs. Read, changed and tested at the tip `12ef5060`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

1. **The file says what was read, and the record does not look.** `holdRead` (`S/run-review-read.cjs:90`) returns `printed[0]` when no print is noted, so the file's own `read: <from>..<to>` line is dropped unread. `heldRanges` then hands `stampOf` (`:135`) an empty list, and that stamps HEAD.
2. **What came between is read by nobody.** `review_commit` names HEAD, so the next review call owes no delta over the commits after `<to>`. The files hash is taken at HEAD too, so the review holds for bytes its reviewer never saw. The intent review's whole range is the one reader left.
3. **It is no rare case.** A print is not noted when the session writes the reviewer's brief itself, when another machine printed it, and when the cache was removed. A session does the first when `review --item` is slow or when a correction is read by a warm reviewer.

`S/run-review-read.test.cjs:169` and `S/run-review-read-holds.test.cjs:289` pin today's answer. The first has no `read:` line in its files, the second one that names no commit.

## Evidence

- **Two runs named it the same day.** Title bar, mail 66, 2026-12-25T12:41:38Z: it held its records back until both lenses had read the last commit, so that HEAD was true. Exploited-again, mail 63, 14:26:31Z: "I recorded each file with the range its reader wrote", and the stamps are HEAD all the same.
- **Counted over the recorded item reviews of five run branches, 2026-12-25 17:50Z, from the host's git.** 69 records. 39 are stamped at the commit their file says it read, 11 files hold no `read:` line, and 19 are stamped later than they read: 9 in exploited-again, 8 in the title bar, 2 in Readiness.
- **One of the 19 covers a change no item review read.** `rcv-the-chip-draws-a-run-as-an-arc-its-words-and-one-press` was read to `705a6d77e` and is stamped `235ed3b0f`. Between the two, 11 lines of `src/lib/brand/earned-motion.test.ts` changed, a file its review lists. Only the intent review saw them. In the other 18 no listed file changed in between.

## How to fix

With no print noted, the `read:` lines of the files name the range. A line counts when git holds both its ends and HEAD's history holds the end. Of two lenses the older end counts, as with noted prints. Without a line that counts the record stamps HEAD, as now. The hash is taken at the commit read, and `afterRecord` then owes the delta by itself.

Tried on a scratch copy of `12ef5060`: the new test is red without the change and green with it, and the two test files, 29 tests, are green. The rest of the suite did not run.

```diff
--- a/S/run-review-read.cjs
+++ b/S/run-review-read.cjs
@@ -124,9 +124,24 @@ function heldRanges(tree, context, files) {
     if (file !== rel) holdStandards(tree, file, print);
     return print;
   });
+  if (ranges.length === 0) return namedRanges(tree, files);
   return read.every(Boolean) ? ranges.filter((one) => read.includes(one)) : ranges;
 }
 
+/**
+ * With no print noted, the ranges the `read` lines of `files` name, the one with the older end first. A line
+ * counts when git holds both its ends and HEAD's history holds the end; the record stamps HEAD without one.
+ */
+function namedRanges(tree, files) {
+  const holds = (end, rev) => lib.git(tree, ['merge-base', '--is-ancestor', end, rev], { tolerate: true }) !== null;
+  const endOf = ({ range }) => range.split('..')[1];
+  return files.map((file) => readDoc(tree, file)[READ_KEY])
+    .filter((named) => typeof named === 'string' && /^[0-9a-f]{7,40}\.\.[0-9a-f]{7,40}$/.test(named))
+    .map((named) => ({ range: fullRange(tree, named) }))
+    .filter((one) => /^[0-9a-f]{40}\.\.[0-9a-f]{40}$/.test(one.range) && holds(endOf(one), 'HEAD'))
+    .sort((left, right) => (endOf(left) === endOf(right) ? 0 : holds(endOf(left), endOf(right)) ? -1 : 1));
+}
+
 /**
  * The commit `read`, the end of the first of `ranges`, else HEAD, with the `commit` the record stamps
  * and the hash of `files` at the commit read. The stamp is the newest commit both that commit and
--- a/S/run-review-read.test.cjs
+++ b/S/run-review-read.test.cjs
@@ -184,6 +184,23 @@ test("a record with no range noted, as for a dispatch the released flow printed
   }
 });
 
+test("a record with no range noted stamps the end its files name under read, and owes the delta over what came after it", () => {
+  const h = host();
+  const first = h.review();
+  assert.equal(first.code, 3);
+  const { from, to } = rangeOf(first.out, LENSES[0]);
+  fs.rmSync(note(h));
+  write(h.tree, REVIEW, `${CLEAN}read: ${from}..${to}\n`);
+  write(h.tree, QUALITY, `${QCLEAN}read: ${from}..${to}\n`);
+  const at = commitOnly(h.tree, "src/a.ts", "export const a = 7;\n", "a later change");
+
+  const recorded = h.review();
+
+  assert.equal(recorded.code, 3, shown(recorded));
+  assert.doesNotMatch(ledger(h.tree), new RegExp(`review_commit: ${at}`));
+  assert.match(ledger(h.tree), new RegExp(`review_commit: ${to}`));
+});
+
 test("a read commit that HEAD's history no longer holds stamps the newest commit both hold, and the review holds only for the bytes read", () => {
   for (const [bytes, holds] of [["export const a = 8;\n", false], [null, true]]) {
     const h = host();
```

Two things for the builder:

- The comment at the head of the file (`:19-20`, "With no range noted ... the record stamps HEAD as it always did") changes with it.
- A second test: contract and quality name two different ends, and the record stamps the older one.

What must not change: a file without a `read:` line, or with one that names no commit, still records at HEAD, so the two pinned tests stay as they are.

**What a host does until then.** It prints the review with `run.cjs review --item` before it sends the reviewer, or commits nothing between the reading and the record.
