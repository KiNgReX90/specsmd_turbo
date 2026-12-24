# Handoff: a clean or settled item review follows only the files it lists, so the item's own later commit on another of its files lands without either lens reading it

Row 0eb. Met on the first host on 2026-12-24 by the Delta session of `the-catalogue-the-mails-the-feedback-and-the-publish-job-keep-what-was-sold-and-sent` (its mail #18, 04:05Z), on the build at `915c1677` (0.1.85), whose scripts the tip `3aba34c7` holds unchanged. Reproduced on Alpha on the host's installed scripts. The fix was tried there on an export of the tip that holds row 0di's diff.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of the tip.

## What is wrong

1. **`review --item` says clean over a commit no lens read.** `step` asks `itemReviewCurrent` about the files the review lists (`S/run-review.cjs:336`). What else the item changed since, it reads for a `fix` review only (`:344`). So after a clean or a settled review a later commit of the item on another of its files changes nothing. The call prints the verdict and the integrate line.
2. **`integrate` asks the same narrow question.** `owedReviews` looks at the listed files alone (`:419-444`, asked at `:439`). Its caller says that an item lands only over a clean review of the files as they stand (`S/run-integrate.cjs:220-222`). For such a file that does not hold.
3. **A clean record looks no further either.** `afterRecord` holds a fix review to every file of the item and a clean one to its list (`S/run-review-read.cjs:93-94`). A new file committed while the reviewers read goes unseen.
4. **A delta that is owed leaves the file out.** When a listed file changed as well, both lenses are sent the old list as `paths` (`S/run-review.cjs:344`, `:349`), though the range holds the new file too.

The file can be one granted during a correction, one a dispatch reported, or one the spec owns that the item had not changed before its review.

**The boundary was drawn for another case.** The head of `S/run-review.cjs` gives the reason: items build in parallel in one worktree, "and another item's commit must not void this one's review" (`:17-18`). That speaks of a sibling's commit. Two tests pin the wider form, that the item's own commit leaves the review standing: `S/run-review-read.test.cjs:127` and one line of the test at `S/run-review-settle.test.cjs:207` (`:214`).

**The intent review still reads such a commit.** Its range runs from the merge base to HEAD, and `gate` and `green` exit 3 until it has read the tree as it stands. So nothing reaches the base that nobody read. What is lost is both item lenses. The quality lens is lost for good, since the intent review has none. The intent reviewer is not told either: it gets a line for the range of a settled item (`S/run-intent-owed.cjs:232`) and none for this one.

## Evidence

- **The case.** `cmf-the-answer-after-dropped-attachments-names-what-was-dropped` read clean at `2889c4b33`. Its commit `4c9cd7d1c` (2026-12-24T03:51Z, the item in its trailer) adds `integration/TEST-CASES.md` and `integration/can-fail/TC-131.patch`, both on a grant. `review --item --json` went on answering `clean`. The session saw it itself and sent both lenses by hand over `2889c4b33..4c9cd7d1c`.
- **The reproduction**, eight cases on the host's installed scripts with the flow's own fixture (`inferno-manager/unread-20261224/repro-clean-*.test.cjs` under the host's agent folder on Alpha):
  - A granted file committed after a clean review: `review --item` exits 0 with `clean`, and `integrate --item` lands the item. The same for a file the spec owns, and after a settled review.
  - The control, a fix review: the delta is owed, exit 3, and its `paths` name the new file.
  - A clean review owed again over a listed file: both dispatches print `paths src/a.ts`, where the range also changed `src/gift-card-guard.ts`.
  - The intent review's range holds the file, and `gate` and `green` exit 3 until that review is recorded.
- **How often.** On the host's main since 2026-11-01, 584 items have a recorded review. Eight of them landed over a commit of their own, named by its `Item:` trailer, on a file that no recorded review of the intent lists. All eight had read clean.

| Commit | Files no recorded review lists |
| --- | --- |
| `988b23e29` | `.github/scripts/release-order.test.mjs` |
| `b67376d3e` | `src/lib/a11y/data-names.ts`, `src/lib/brand/fade-coverage.fixture.ts` |
| `5d9b91b0a` | `scripts/rules-watch/sources.json`, 164 lines of data |
| `1a5a41ade` | `src-tauri/src/wizard/questions.rs` (a test in it), `src/lib/product/fact-row.test.ts` |
| `4aa35bdc2` | `src/lib/settings/categories.ts`, `src/lib/settings/category-ids.ts`, production code |
| `7fd99fdb8` | `src/lib/i18n/restart-advice.test.ts` |
| `898f41f20` | `.github/scripts/release-order.test.mjs` |
| `0fdb3f36e` | `scripts/validate-definitions.test.mjs` |

For the first two a later review of the item read past the commit, with only the old files in its `paths`. Fourteen more commits came after their item had landed. Nobody asks integrate about those again, and this change leaves them to the intent review, as today. Counted with `unlisted.py` and `landed.py` in the same folder. A round written by hand is on no record, so one may have read a file of the table. Whether a defect came of one of the eight was not looked for.

On Delta's live branches on 2026-12-24, 57 items had a recorded review, and the count names three. One is the case above. The other two do not count: rounds written by hand had read the file of the one, and the file of the other was gone before its next recorded review. Omega and Beta were not read.

## Hours

None on a critical path. The cost is in the proof.

## How to fix

1. **One helper names the files that were missed.** `unreadFiles(tree, context, listed)` in `S/run-review-span.cjs` answers the item's own files (`itemFiles`: owned by its spec, granted or reported) outside `listed` that a commit of the item changed since `review_commit`. It leaves out what a fold of the base brought, a commit whose `Item:` trailers name other items alone, and the ledger. A commit without a trailer counts, as in row 0di's `ownCommits`.
2. **`step` owes the delta over them** after a clean or settled review. The files join `paths`, and the reason names them: "src/gift-card-guard.ts changed since the last review, which does not list it". When a listed file changed too, today's reason stays and the new file still joins `paths`.
3. **`integrate` refuses the item over them**, through `owedReviews`, and names them.
4. **A clean record** prints that the change is read before the item lands, also when the commit that came while its reviewers read touched such a file.
5. **The head of `S/run-review.cjs` says it.** No text of a role changes.

It cannot loop. A record stamps the commit its reviewers read, and the next question starts there, whether or not the new review lists the file.

**Tried on 2026-12-24** on Alpha, on an export of `3aba34c7` with row 0di's diff. Of the seven cases of the new test six are red without the change, and the one that owes nothing is green. All seven are green with it. The flow's review, integrate, sibling and intent review tests ran on it as well: 492 tests, 4 red, and those four are red with row 0di's diff alone. The dispatch, item proof and gate review tests ran on a first form that differed in the reason line only, with no further red.

**Tests that turn.** The two pins named above, on purpose. Both are in the diff.

**For whoever builds row 0di's diff.** Two of the four reds stand in no handoff: `S/run-review-quality.test.cjs:136`, where the printed dispatch gains the `read` line, and `S/run-sibling-review.test.cjs:166`, which expects the delta where the findings now come first, as at `:105` and `:110`.

**What it costs.** One more pair of delta reviews for each such commit, at most eight over the 584 items above. One more `dispatchClaims` per item at each integrate. That call is quick for an item that was never joined, and took about 7 s over a chain's joined history on Delta (row 0cq: 1,360 s for 193 calls).

**Does any check run on less.** No. It only asks for a review that is skipped today.

## What it meets

- **Row 0di** and the rows in its diff change `step` and `afterRecord` too. Build this as part of that item, after that diff: the change below applies on it and not on the bare tip. `ownCommits` there reads the first-parent line alone. This helper leaves out the commits of the base instead, so a commit that came in through a merge of the item's own branch counts.
- **Rows 0ck and 0cj** hold what a hand resolution of a fold wrote into a file the review does not list. This row leaves that to them.
- **Row 0cq** changes who calls `dispatchClaims` and how often. This call at integrate is one more to count there.

## Which part is the flow and which the host

All of it is the flow's. A host has nothing to change.

## Until it is built

- After a review reads clean or settled, and before `integrate`, compare `git diff --name-only <commit>..HEAD`, with the `commit:` of the review file, to the `files:` of the item's two review files. When a file of the item stands in neither, send both lenses by hand over that range. Each writes its file anew, with `read: <range>` and the new file under `files`, and `review --item` records them. On Alpha that round was recorded clean at HEAD, and a later change of the new file then owed the review.
- In a delta printed after a clean review, add such a file to `paths` by hand.

## The change

Against `3aba34c7` with the diff of row 0di's handoff on it. The new test is in it.

```diff
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-late.test.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-late.test.cjs
new file mode 100644
index 0000000..94c02a3
--- /dev/null
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-late.test.cjs
@@ -0,0 +1,135 @@
+'use strict';
+
+/**
+ * A commit of the item after its clean or settled review, on a file of the item that review does not
+ * list: the delta is owed over it, and no landing passes it by.
+ */
+
+const assert = require('node:assert/strict');
+const test = require('node:test');
+
+const { git, write } = require('./review-fixture.cjs');
+const { CLEAN, QCLEAN, QUALITY, REVIEW, block, contractFix, host, ledger, shown } = require('./run-review-quality-fixture.cjs');
+
+const GUARD = 'src/gift-card-guard.ts';
+const OWNED = 'src/a2.test.ts';
+const LENSES = ['specsmd-inferno-reviewer', 'specsmd-inferno-reviewer-quality'];
+const field = (h, key) => new RegExp(`${key}: (\\S+)`).exec(ledger(h.tree))[1];
+const verify = (h) => assert.equal(h.at(['verify-item', 'a-one']).code, 0);
+
+/** One builder's turn on a-one: logged, its grants, written, accepted and committed under a-one's trailer. */
+function turn(h, files, granted = []) {
+  const id = JSON.parse(h.at(['dispatch-log', 'alpha', '--item', 'a-one', '--tier', 'cheap', '--agent', 'b', '--json']).out).dispatch_id;
+  for (const file of granted) assert.equal(h.at(['grant', id, '--path', file]).code, 0);
+  for (const [file, body] of Object.entries(files)) write(h.tree, file, body);
+  const accepted = h.at(['accept-dispatch', id, '--changed-paths', JSON.stringify(Object.keys(files))]);
+  assert.equal(accepted.code, 0, shown(accepted));
+  git(h.tree, ['add', '-A']);
+  git(h.tree, ['commit', '-qm', 'a turn\n\nItem: a-one']);
+}
+
+function recorded(h, contract, quality = QCLEAN) {
+  write(h.tree, REVIEW, contract);
+  write(h.tree, QUALITY, quality);
+  return h.review();
+}
+
+/** a-one built, its first review printed over src/a.ts alone. */
+function printed() {
+  const h = host();
+  turn(h, { 'src/a.ts': 'export const a = 3;\n' });
+  assert.equal(h.review().code, 3);
+  return h;
+}
+
+/** a-one with a clean review on record that lists src/a.ts alone. */
+function clean() {
+  const h = printed();
+  const result = recorded(h, CLEAN);
+  assert.equal(result.code, 0, shown(result));
+  return h;
+}
+
+/** The delta is owed for `why`, each lens is sent the file, and integrate refuses the item with `refusal`. */
+function owes(h, file, why = `${file} changed since the last review, which does not list it`, refusal = `${file} changed since its review, which does not list it, run `) {
+  verify(h);
+  const owed = h.review();
+  assert.equal(owed.code, 3, shown(owed));
+  assert.ok(owed.out.split('\n').includes(`review owed for a-one: ${why}`), shown(owed));
+  for (const lens of LENSES) assert.match(block(owed.out, lens).join('\n'), new RegExp(`^ {2}range \\S+ paths src/a\\.ts ${file.replace(/[.]/g, '\\.')}$`, 'm'));
+  const landed = h.at(['integrate', '--item', 'a-one']);
+  assert.equal(landed.code, 3, shown(landed));
+  assert.ok(shown(landed).includes(`a-one: ${refusal}`), shown(landed));
+}
+
+test('a granted file committed after a clean review owes the delta, and a clean one over it lands the item', () => {
+  const h = clean();
+  turn(h, { [GUARD]: 'export const guard = 1;\n' }, [GUARD]);
+  owes(h, GUARD);
+  const read = `files: [src/a.ts, ${GUARD}]`;
+  const again = recorded(h, CLEAN.replace('files: [src/a.ts]', read), QCLEAN.replace('files: [src/a.ts]', read));
+  assert.equal(again.code, 0, shown(again));
+  assert.equal(h.at(['integrate', '--item', 'a-one']).code, 0);
+});
+
+test('a file the spec owns that the item first changes after its clean review owes the delta', () => {
+  const h = clean();
+  turn(h, { [OWNED]: '// a new proof\n' });
+  owes(h, OWNED);
+});
+
+test('the same after a settled review', () => {
+  const h = printed();
+  assert.equal(recorded(h, contractFix('minor')).code, 2);
+  turn(h, { 'src/a.ts': 'export const a = 4;\n' });
+  verify(h);
+  assert.equal(h.review().code, 0);
+  assert.equal(field(h, 'review'), 'settled');
+  turn(h, { [GUARD]: 'export const guard = 1;\n' }, [GUARD]);
+  owes(h, GUARD);
+});
+
+test('a clean review owed again over a listed file names the new file beside it', () => {
+  const h = clean();
+  turn(h, { 'src/a.ts': 'export const a = 5;\n', [GUARD]: 'export const guard = 1;\n' }, [GUARD]);
+  owes(h, GUARD, 'the item changed since the last review', 'a file it lists changed since its review, run ');
+});
+
+test('a commit between the read and a clean record takes the place of the landing line', () => {
+  const h = printed();
+  turn(h, { [OWNED]: '// while its reviewers read\n' });
+  const result = recorded(h, CLEAN);
+  assert.equal(result.code, 3, shown(result));
+  assert.match(result.out, /the item changed after its reviewer read it at \S+, and that change is read before the item lands$/m);
+});
+
+test('a sibling\'s commit, a fold of main and a commit of the ledger owe nothing', () => {
+  const changes = {
+    sibling: (h) => { write(h.tree, OWNED, '// a peer\n'); git(h.tree, ['add', '-A']); git(h.tree, ['commit', '-qm', 'a peer\n\nItem: a-two']); },
+    fold: (h) => {
+      write(h.fixture.root, OWNED, '// main\n');
+      git(h.fixture.root, ['add', '-A']);
+      git(h.fixture.root, ['commit', '-qm', 'main']);
+      git(h.tree, ['merge', '-q', '--no-edit', 'main']);
+    },
+    ledger: (h) => { write(h.tree, '.specs-inferno/intents/alpha/notes.md', 'a note\n'); git(h.tree, ['add', '-A']); git(h.tree, ['commit', '-qm', 'a note\n\nItem: a-one']); },
+  };
+  for (const [name, change] of Object.entries(changes)) {
+    const h = clean();
+    change(h);
+    const still = h.review();
+    assert.equal(still.code, 0, `${name}: ${shown(still)}`);
+    assert.equal(h.at(['integrate', '--item', 'a-one']).code, 0, name);
+  }
+});
+
+test('a commit that reaches the branch through a merge of the item\'s own branch owes the delta', () => {
+  const h = clean();
+  git(h.tree, ['checkout', '-q', '-b', 'inferno-item/alpha/a-one']);
+  write(h.tree, OWNED, '// on the item\'s own branch\n');
+  git(h.tree, ['add', '-A']);
+  git(h.tree, ['commit', '-qm', 'a turn\n\nItem: a-one']);
+  git(h.tree, ['checkout', '-q', '-']);
+  git(h.tree, ['merge', '-q', '--no-ff', '--no-edit', 'inferno-item/alpha/a-one']);
+  owes(h, OWNED);
+});
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-read.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-read.cjs
index 4e6c374..497efb3 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-read.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-read.cjs
@@ -31,7 +31,7 @@
 const lib = require('./run-lib.cjs');
 const { READ_KEY, bad, readDoc } = require('./run-review-file.cjs');
 const { fullRange, notedRanges } = require('./run-review-quality.cjs');
-const { changedSince } = require('./run-review-span.cjs');
+const { changedSince, unreadFiles } = require('./run-review-span.cjs');
 const { filesHash, itemReviewCurrent } = require('./run-review-hash.cjs');
 const { itemReviewCall } = require('./run-call.cjs');
 
@@ -94,7 +94,7 @@ function afterRecord(tree, context, commit, review, result, read = commit) {
   const listed = [...review.files, ...review.findings.map((finding) => finding.file)];
   const from = lib.git(tree, ['cat-file', '-e', `${read}^{commit}`], { tolerate: true }) === null ? commit : read;
   const holds = fix ? changedSince(tree, context, from, listed).length === 0
-    : itemReviewCurrent(tree, { intent, item, files: review.files, config });
+    : itemReviewCurrent(tree, { intent, item, files: review.files, config }) && unreadFiles(tree, context, review.files).length === 0;
   if (holds) return result;
   return {
     exit: 3,
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-read.test.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-read.test.cjs
index 5c07eac..ea361c8 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-read.test.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-read.test.cjs
@@ -124,8 +124,8 @@ test("the record's line for a clean review read before a change says the change
   assert.doesNotMatch(recorded.out, /integrate --item/);
 });
 
-test("a file of the item the review does not list, changed after the read, owes a fix review its delta and leaves a clean one standing", () => {
-  for (const [body, quality, code] of [[contractFix("major"), qualityFix("major"), 3], [CLEAN, QCLEAN, 0]]) {
+test("a file of the item the review does not list, changed after the read, owes a fix review and a clean one its delta", () => {
+  for (const [body, quality, before] of [[contractFix("major"), qualityFix("major"), "a builder takes a finding"], [CLEAN, QCLEAN, "the item lands"]]) {
     const h = host();
     assert.equal(h.review().code, 3);
     write(h.tree, REVIEW, body);
@@ -135,9 +135,9 @@ test("a file of the item the review does not list, changed after the read, owes
 
     const recorded = h.review();
 
-    assert.equal(recorded.code, code, shown(recorded));
-    if (code === 0) assert.match(recorded.out, /^then run\.cjs integrate --item a-one /m);
-    else assert.match(recorded.out, /that change is read before a builder takes a finding$/m);
+    assert.equal(recorded.code, 3, shown(recorded));
+    assert.match(recorded.out, new RegExp(`that change is read before ${before}$`, "m"));
+    assert.doesNotMatch(recorded.out, /integrate --item/);
   }
 });
 
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-settle.test.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-settle.test.cjs
index 514c387..58a3681 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-settle.test.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-settle.test.cjs
@@ -211,7 +211,7 @@ test("a settled item whose listed file changes again is owed a delta review from
   write(host.tree, "src/a2.test.ts", "// a test of the later change\n");
   git(host.tree, ["add", "-A"]);
   git(host.tree, ["commit", "-qm", "a test beside it"]);
-  assert.equal(host.review().code, 0, "a file of the item the review does not list leaves it settled, as it leaves a clean one");
+  assert.equal(host.review().code, 3, "a file of the item the review does not list owes the delta, as it does after a clean one");
   // The later change the way the flow makes one: a builder's turn, then verify-item, then the commit.
   corrected(host, { "src/a.ts": "export const count = 3; // later\n" });
 
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-span.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-span.cjs
index bc8ff48..c1ef509 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-span.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-span.cjs
@@ -93,6 +93,29 @@ function changedSince(tree, context, from, listed, to = 'HEAD') {
     .filter((file) => (inLedger(file) ? planFile(context.intent.id, file) && listed.includes(file) : lib.ownedBy(file, owned) || listed.includes(file)));
 }
 
+/**
+ * The item's own files outside `listed`, the files its clean or settled review lists, that a commit of
+ * the item changed since the commit that review is recorded at. The review binds the files it lists, so no
+ * lens read such a change. What a fold of the base brought is the base's, and a commit whose `Item:`
+ * trailers name other items alone is theirs. A commit with no trailer counts.
+ */
+function unreadFiles(tree, context, listed) {
+  const { intent, item, config } = context;
+  const late = item.review_commit ? changedSince(tree, context, item.review_commit, []).filter((file) => !listed.includes(file)) : [];
+  if (late.length === 0) return [];
+  // Required here, not at the top: run-intents loads run-frontier, which loads run-review and so this file.
+  const { resolveBase } = require('./run-intents.cjs');
+  const base = resolveBase(config, intent, tree);
+  const held = base === lib.currentBranch(tree) ? [] : [base, `origin/${base}`]
+    .filter((ref) => lib.git(tree, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], { tolerate: true }));
+  const own = lib.gitLines(tree, ['--literal-pathspecs', 'log', '--no-merges', '--format=%H %(trailers:key=Item,valueonly,separator=%x2C)',
+    `${item.review_commit}..HEAD`, ...held.map((ref) => `^${ref}`), '--', ...late])
+    .map((row) => row.split(' '))
+    .filter(([, named]) => !named || named.split(',').includes(item.id));
+  const changed = new Set(own.flatMap(([commit]) => lib.gitLines(tree, ['diff-tree', '--no-commit-id', '--name-only', '-r', '--no-renames', commit])));
+  return late.filter((file) => changed.has(file));
+}
+
 /** The most paths a range line lists itself. */
 const LISTED_PATHS = 40;
 
@@ -154,4 +177,4 @@ function goneLine(gone) {
   return [`  gone ${gone.join(' ')}: the range deleted ${it}, so read the removal in the range and leave ${it} out of files`];
 }
 
-module.exports = { changedSince, dispatchClaims, goneLine, itemFiles, rangeLines, readsNone, splitGone };
+module.exports = { changedSince, dispatchClaims, goneLine, itemFiles, rangeLines, readsNone, specOwned, splitGone, unreadFiles };
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review.cjs
index 4a3f7f6..df83ac2 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review.cjs
@@ -15,7 +15,8 @@
  * verify-item proved it, this step records the item `settled` and integrate lands it.
  *
  * The review binds the files it lists, never the whole tree: items build in parallel in one
- * worktree, and another item's commit must not void this one's review.
+ * worktree, and another item's commit must not void this one's review. A commit of the item itself
+ * on a file of its own that the review does not list owes the delta too (run-review-span.cjs).
  */
 
 const fs = require('fs');
@@ -38,7 +39,7 @@ const { previousReview } = require('./run-review-delta.cjs');
 const { otherItemCommit } = require('./run-sibling.cjs');
 const ladder = require('./run-review-ladder.cjs');
 const lens = require('./run-review-quality.cjs');
-const { changedSince, dispatchClaims, goneLine, itemFiles, rangeLines, splitGone } = require('./run-review-span.cjs');
+const { changedSince, dispatchClaims, goneLine, itemFiles, rangeLines, specOwned, splitGone, unreadFiles } = require('./run-review-span.cjs');
 const { afterRecord, heldRanges, readLine, stampOf } = require('./run-review-read.cjs');
 
 const { builtBy, hostActor, nextActor, nextLine } = ladder;
@@ -340,15 +341,18 @@ function step(tree, context, { ledger, exists, pending, current }) {
   const listed = listedBy(current);
   const since = (from, to) => changedSince(tree, context, from, listed, to);
   const holds = Boolean(item.review) && itemReviewCurrent(tree, { intent, item, files: bound(item, current), config });
+  // A clean or settled review binds the files it lists, so a later commit of the item on another of its files owes the delta.
+  const late = reviewLands(item.review) ? unreadFiles(tree, context, bound(item, current)) : [];
+  const lateWhy = holds && late.length > 0 && `${late.join(', ')} changed since the last review, which does not list ${late.length > 1 ? 'them' : 'it'}`;
   if (item.review === 'settled') {
-    if (holds) return settledResult(tree, context, `review ${item.id} settled for the current files (settled at ${short(tree, item.review_commit)})`);
+    if (holds && !lateWhy) return settledResult(tree, context, `review ${item.id} settled for the current files (settled at ${short(tree, item.review_commit)})`);
     // The delta reads from the commit the settled review read, so the correction nobody re-read is in it.
     const recorded = previousReview(tree, context.rel);
     const from = recorded ? recorded.commit.trim() : item.review_commit;
-    return owed(tree, context, 'a file the settled review lists changed since it settled', from, [...new Set([...bound(item, current), ...since(from)])]);
+    return owed(tree, context, lateWhy || 'a file the settled review lists changed since it settled', from, [...new Set([...bound(item, current), ...since(from)])]);
   }
-  const touched = item.review === 'fix' && item.review_commit ? since(item.review_commit) : [];
-  const answered = touched.length > 0 ? answer(tree, context, current, since) : null;
+  const touched = item.review === 'fix' && item.review_commit ? since(item.review_commit) : late;
+  const answered = item.review === 'fix' && touched.length > 0 ? answer(tree, context, current, since) : null;
   if (answered && !answered.early && !answered.commit && !answered.dispatch) {
     return verdictResult(tree, context, current, `review ${item.id} ${current.verdict}, read at ${short(tree, item.review_commit)}: no correction of its findings since`);
   }
@@ -367,7 +371,7 @@ function step(tree, context, { ledger, exists, pending, current }) {
     if (unlisted.length === 0) return settle(tree, context, ledger, current, touched);
     return owed(tree, context, `the correction of the minor findings touches ${unlisted.join(', ')}, which the review does not list`, from, paths);
   }
-  return owed(tree, context, 'the item changed since the last review', from, paths);
+  return owed(tree, context, lateWhy || 'the item changed since the last review', from, paths);
 }
 
 /** The files a review lists and those its findings name: a correction in any of them is one the review asked for. */
@@ -478,7 +482,11 @@ function owedReviews(tree, ledger, ids, options) {
     }
     if (!itemReviewCurrent(tree, { intent, item, files: bound(item, reviewed), configFile: options.config })) {
       lines.push(`${id}: a file it lists changed since its review, run ${command}`);
+      continue;
     }
+    const files = { editable: specOwned(tree, intent.id, id), claimed: dispatchClaims(tree, intent.id, id) };
+    const late = unreadFiles(tree, { intent, item, config: lib.readConfig(tree, options.config), ...files }, bound(item, reviewed));
+    if (late.length > 0) lines.push(`${id}: ${late.join(', ')} changed since its review, which does not list ${late.length > 1 ? 'them' : 'it'}, run ${command}`);
   }
   return lines;
 }
```
