# Handoff: a mark corrected in a commit of its spec alone still reads late, and one corrected beside other work reads as planned, because the late rule counts the mark's text in the spec and a line that only lost its end holds the same text

Row 0dx. Reported by a session of the first host on 2026-12-23 (its mail 16), in the intent `a-refused-or-refunded-buyer-keeps-no-key-and-the-portal-keeps-the-screened-address`, on the build at `915c1677`. Read in the code of the tip `6760416b`, which holds the same `src/`. Replayed on Alpha the same day on that session's commits, and reproduced with the flow's own fixture.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of `915c1677`, whose `src/` the branch's tip `1eb4a145` holds.

## What is wrong

1. **The rule asks for the commit that last changed the criterion's text.** Once the item's first review is committed, a gate or proof mark counts only when that commit came before the review, or changed nothing but the spec (`S/run-criterion-marks.cjs:26-31`, `planned` `:141-147`).
2. **It finds that commit by counting the text.** `lastChange` (`:135-138`) lets git's `-S` search the criterion's text, and `occurrences` (`:123-128`) counts it with `split`. Both count a piece of a line.
3. **A line that only lost its end holds the same text.** `... prints 0 (proof: code).` contains `... prints 0 (proof: code)`, so the commit that cuts the full stop leaves the count at one. git never lists that commit, and the rule judges the mark by an older one.
4. **So the orchestrator's correction does not count.** When the line itself had come after the first review beside other work, the mark reads late. The owed line then says that it came "outside a commit of its spec alone" (`S/run-mutant-coverage.cjs:184`), though the correction was such a commit.
5. **And a correction beside other work does count.** A line planned with a clause after its mark holds no mark. Cut that clause after the review, beside other work, and the mark reads as planned. That is the change the rule is there to refuse.

This is the edit that row 0al asks for: its workaround cuts the full stop, and its third fix point tells the orchestrator to "end the line on the mark in a commit of its spec alone".

## Evidence

- **It stopped the record of a clean intent review** on Omega on 2026-12-23 at 06:00Z. The record was refused on a missing lint proof and "on 13 proof marks" (the session's halt note). At 02:57:49Z four commits, each of one spec alone, had cut the full stop after 26 proof marks (`18a300207`, `a7fa710fc`, `696025250`, `2df715401`). Thirteen counted and thirteen read late.
- **Replayed on Alpha** on the branch as it stood before that record, `7cd273bcc`. The installed `lateMarks` names the same thirteen, in three items. For each of them `-S` finds an older commit of 4 to 42 files, while `git blame` names one of the four commits as the line's last writer. With the change below none is late.
- **Rewording was the way out.** At 06:01Z three commits of one spec each reworded the thirteen, as "prints 4" to "prints exactly 4" (`2395c9ea5`, `8586ba68b`, `ecebf2196`). The new line stands in no old one, so `-S` finds the commit, and no mark is late.
- **Each shape on the flow's fixture**, on Alpha on 2026-12-23:

| The marked line | Its correction after the first review | Today | With the change |
| --- | --- | --- | --- |
| Came after the review beside other work, a full stop after the mark | Cut, in a commit of the spec alone | late | counts |
| The same, a clause after the mark | Cut, in a commit of the spec alone | late | counts |
| Came after the review beside other work, a full stop after the mark | Reworded, in a commit of the spec alone | counts | counts |
| Planned, a full stop after the mark | Cut, in a commit of the spec alone | counts | counts |
| Planned, a full stop after the mark | Cut beside other work | counts | late |
| Planned, a clause after the mark | Cut beside other work | counts | late |
| Planned without a mark | Marked beside other work | late | late |

- **The change moves these thirteen verdicts and no other on the host.** Both versions judged all 1,076 marked criteria: 728 on the host's main at `747cd5d9a` and 348 in its seven open intents, this one at `7cd273bcc`. No mark on the host counts today by way of point 5.
- **It is no slower.** 26.7 s against 27.8 s over the 374 items on main with a mark, and 1.1 s against 3.3 s over this intent's four.

Hours: none to speak of. One refused record and three commits, in the last hour before the machine went off.

## How to fix

1. **Compare whole criteria.** The last change of a criterion is the last commit after which the spec holds that criterion, as `acceptanceCriteria` reads it, more or less often than before.
2. **Ask every commit that touched the spec**, in either home, newest first, and leave merges out as `-S` does. Each version of the spec is read once for all marks of the item.
3. **One reader of criteria.** `acceptanceCriteria` moves to `S/run-criterion-marks.cjs`, and `S/run-mutant-coverage.cjs` hands it on to its readers.
4. **Build it with row 0al**, whose advice leads into it. Row 0dd changes the last line of `planned`, which this leaves as it is. This row goes in first of the rows on criteria: 0dx, 0al, 0dd, 0aj, 0dy, then 0cf. Row 0dy's diff meets this one on two lines that list names, and says how they join.

**Tried on an export of the tip** on Alpha on 2026-12-23. The four tests below are red on the tip and green with the diff. The flow's 18 test files that name marks or criteria pass with it, 205 of 205. The diffs of rows 0du, 0ds, 0dw and this one apply on each other in that order, and with all four the 75 test files that name mutants, marks or criteria pass, 834 of 834. Checked again on 2026-12-24 at the tip `1eb4a145`: the diff applies, and its four tests are red without it and green with it.

```diff
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-criterion-marks.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-criterion-marks.cjs
@@ -102,4 +102,14 @@
 }
 
+/** The criteria under `## Acceptance Criteria`, one per list line, checkbox or not. */
+function acceptanceCriteria(content) {
+  const section = /\n## Acceptance Criteria[ \t]*\n([\s\S]*?)(?=\n## |$)/.exec(content);
+  if (!section) return [];
+  return section[1].split('\n')
+    .map((line) => /^\s*[-*]\s+(?:\[[ xX]\]\s+)?(.+?)\s*$/.exec(line))
+    .filter(Boolean)
+    .map((match) => match[1]);
+}
+
 /** The two homes of a spec, live and archived, from its path in either. */
 function homes(rel) {
@@ -120,25 +130,33 @@
 }
 
-/** How often `text` stands in the spec at `ref`, in whichever of its homes it has there. */
-function occurrences(tree, specs, text, ref) {
-  return specs.reduce((sum, spec) => {
-    const body = lib.git(tree, ['show', `${ref}:${spec}`], { tolerate: true });
-    return sum + (body === null ? 0 : body.split(text).length - 1);
-  }, 0);
+/**
+ * The commits that touched the spec in either home, newest first, and `at`, the criteria it held at
+ * a ref, each ref read once. A merge is left out: what came through it is found on the side that
+ * wrote it.
+ */
+function history(tree, specs) {
+  const held = new Map();
+  const at = (ref) => {
+    if (!held.has(ref)) {
+      held.set(ref, specs.flatMap((spec) => acceptanceCriteria(lib.git(tree, ['show', `${ref}:${spec}`], { tolerate: true }) || '')));
+    }
+    return held.get(ref);
+  };
+  return { commits: lib.gitLines(tree, ['log', '--no-renames', '--no-merges', '--format=%H', '--', ...specs]), at };
 }
 
 /**
- * The last commit that changed how often the criterion's text stands in the spec, over both homes,
- * or null. The pickaxe never lists a merge, which shows no diff of its own, so the commit found
- * always changed a file: a mark that came through a merge is found on the side that wrote it.
+ * The last commit that changed how often `text` stands in the spec as a whole criterion, or null. A
+ * search for the text itself (git's -S) passes over a commit that only cut the end off a line: the
+ * old line holds the new one, so the count of the text stays.
  */
-function lastChange(tree, specs, text) {
-  const commits = lib.gitLines(tree, ['log', '--no-renames', '--format=%H', `-S${text}`, '--', ...specs]);
-  return commits.find((commit) => occurrences(tree, specs, text, commit) !== occurrences(tree, specs, text, `${commit}^`)) || null;
+function lastChange({ commits, at }, text) {
+  const times = (ref) => at(ref).filter((criterion) => criterion === text).length;
+  return commits.find((commit) => times(commit) !== times(`${commit}^`)) || null;
 }
 
 /** Whether a marked criterion's text came before the review, or in a commit that changed its spec alone. */
-function planned(tree, specs, text, review) {
-  const commit = lastChange(tree, specs, text);
+function planned(tree, specs, past, text, review) {
+  const commit = lastChange(past, text);
   if (!commit) return false;
   if (commit !== review && lib.git(tree, ['merge-base', '--is-ancestor', commit, review], { tolerate: true }) !== null) return true;
@@ -158,6 +176,7 @@
   if (!review) return [];
   const specs = homes(path.relative(tree, specFile).split(path.sep).join('/'));
-  return marked.filter((entry) => !planned(tree, specs, entry.text, review)).map((entry) => entry.index);
+  const past = history(tree, specs);
+  return marked.filter((entry) => !planned(tree, specs, past, entry.text, review)).map((entry) => entry.index);
 }
 
-module.exports = { gateCommand, gateHeld, gateMark, integrateCommand, integrateProof, lateMarks, markGap, proofMark };
+module.exports = { acceptanceCriteria, gateCommand, gateHeld, gateMark, integrateCommand, integrateProof, lateMarks, markGap, proofMark };
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutant-coverage.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutant-coverage.cjs
@@ -41,18 +41,8 @@
 const lib = require('./run-lib.cjs');
 const { pinProblem, testPaths } = require('./run-review-pins.cjs');
-const { gateMark, lateMarks, markGap, proofMark } = require('./run-criterion-marks.cjs');
+const { acceptanceCriteria, gateMark, lateMarks, markGap, proofMark } = require('./run-criterion-marks.cjs');
 const { integrateAgainCall } = require('./run-call.cjs');
 const { changedSince, locate } = require('./run-mutant-runs.cjs');
 
-/** The criteria under `## Acceptance Criteria`, one per list line, checkbox or not. */
-function acceptanceCriteria(content) {
-  const section = /\n## Acceptance Criteria[ \t]*\n([\s\S]*?)(?=\n## |$)/.exec(content);
-  if (!section) return [];
-  return section[1].split('\n')
-    .map((line) => /^\s*[-*]\s+(?:\[[ xX]\]\s+)?(.+?)\s*$/.exec(line))
-    .filter(Boolean)
-    .map((match) => match[1]);
-}
-
 /** The review file at `parts` under the intent's folder, live or archived, as data; null when there is none. */
 function reviewDoc(tree, intentId, parts) {
```

The test, `S/run-criterion-marks-corrected.test.cjs`:

```js
'use strict';
// A mark is judged by the commit that last changed its criterion as a whole line. One that only cut
// the end off the line, a full stop or a clause after the mark, is such a commit.
const assert = require('node:assert/strict');
const test = require('node:test');

const { git, write } = require('./review-fixture.cjs');
const { MARKED, SPEC, UNMARKED, aOne, archived, itemReviewed, planned } = require('./run-criterion-marks-fixture.cjs');
const { itemProofs } = require('./run-mutant-coverage.cjs');

const late = (tree) => itemProofs(tree, 'alpha', ['a-one'])[0].late;

/** Criterion 2 written as `text`, in a commit of the spec alone, or beside another file. */
function amended(tree, text, { alone }) {
  write(tree, SPEC, aOne(text));
  if (!alone) write(tree, 'docs/b.md', `beside: ${text}\n`);
  git(tree, ['commit', '-qam', alone ? 'the mark as the runner reads it' : 'a mark beside other work']);
}

for (const [what, end] of [['the full stop', '.'], ['a clause', ', on every platform']]) {
  test(`a mark that came late counts once a commit of its spec alone cut ${what} after it`, () => {
    const { fixture, tree } = planned(UNMARKED);
    itemReviewed(fixture, tree);
    amended(tree, `${MARKED}${end}`, { alone: false });
    amended(tree, MARKED, { alone: true });

    assert.deepEqual(late(tree), []);
    archived(tree);
    assert.deepEqual(late(tree), [], 'after the archive too');
  });

  test(`a planned line whose mark only reads once ${what} after it was cut beside other work is late`, () => {
    const { fixture, tree } = planned(`${MARKED}${end}`);
    itemReviewed(fixture, tree);
    amended(tree, MARKED, { alone: false });

    assert.deepEqual(late(tree), [1]);
    archived(tree);
    assert.deepEqual(late(tree), [1], 'after the archive too');
  });
}
```

## Which part is the flow and which the host

The flow's, all of it. The host changes nothing.

## Until it is built

- Reword the criterion in the commit that corrects its mark, so that the new line stands in no old one: one more word before the mark is enough. The commit changes that spec alone, as before.
- An owed line that says a mark came "outside a commit of its spec alone" while its last commit was one: this row. Reword it in a second commit of that spec alone.
