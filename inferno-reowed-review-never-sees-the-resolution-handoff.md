# Handoff: the review that a fold conflict re-owes never sees the hand resolution, since the item's range shows nothing of a side the resolution dropped, and a conflicted path whose items have all landed reaches only the intent review's diff, unmarked

Row 0ck. Met on the first host on 2026-12-02 at the fold of row 0cj, read on Delta, on the build at `a8873ebb`. The tip `1b9a5497` holds the same code: `S/run-review.cjs`, `S/run-review-hash.cjs`, `S/run-integrate.cjs`, `S/run-peers.cjs` and both reviewer texts equal the host's installed copies byte for byte. Reproduced on the tip on Alpha at 2026-12-02 01:54Z with the script at the end.

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of the tip.

## What is wrong

1. **A fold conflict re-owes the item's review so that a reviewer reads the hand resolution** (`S/run-review-hash.cjs:14-15`, `:168-172`), and row 0bb's point 2 keeps it so.
2. **The review it re-owes is shown the item's range, which hides a dropped side.** The range runs from the item's review commit to HEAD (`S/run-review.cjs:350`, `:154`), and the reviewer reads only that range (`commands/inferno-reviewer.md:35`, `commands/inferno-reviewer-quality.md:55`). When a resolution keeps the item's side of a conflict hunk, the item's lines stand as the reviewer last read them. The base's lines it dropped never appear. The one decision the re-owed review exists to judge never reaches the reviewer, and the review can be recorded clean over it.
3. **A conflicted path whose items have all landed is re-owed to no item review.** `owedReviews` reads only the items integrate lands (`S/run-integrate.cjs:222-224`). verify-item reads a path the base changed as the base's when the item does not claim it (`S/run-peers.cjs:268`). So only the intent review reads such a resolution, in its diff from the base (`commands/inferno-reviewer.md:39`). There a line the resolution wrote reads as the intent's own change, and a side it dropped reads as the intent's removal. That holds for an intent's first review only. A later one is a delta, and its dispatch leaves the merge out (`S/run-intent-fold.cjs:98`), so a line the resolution wrote in a file the base left alone reaches no reviewer at all.
4. **git prints exactly the resolution.** `git show --remerge-diff <fold>` diffs the merge against git's own conflicted merge of its parents. It shows what the resolution kept, dropped and wrote. No runner line and no reviewer text names it.

## Evidence

Read on Delta between 01:39Z and 01:49Z on 2026-12-02, read only, in the tree of `the-checklist-wears-chapter-arcs` and a scratch clone, removed after. No review of the chain had run since the fold.

- The fold `81fa5633a` merges `181fde986` (origin/main) into `7a06ed600` (the run branch), merge base `f17ed612b`. `e2e/product-facts.spec.ts` and `integration/lib/checklist-case-setup.mjs` conflicted (row 0cj).
- `e2e/product-facts.spec.ts` has blob `0c1bf7876` at the merge base (7065 lines), `61ced9e97` on the run branch (8576), `fd888d450` on main (7301) and `4c5d52f91` in the merge (8811). The merge equals `git merge-file --ours` of the three, byte for byte. Its one conflict hunk, in `othersLook`, kept the run branch's 5 lines (Inventory and the component filter). It dropped main's 7 lines (Checklist, "Any open duty's template well", `gap-template').first()`).
- The fold re-owes the reviews of both chain items, `cca-each-chapter-opens-with-its-arc` and `cca-the-checklist-index-counts-each-section-in-ticks`, measured in row 0cj. Their delta ranges are `b12936c86..HEAD` and `0496841e6..HEAD`, and every lens file lists the spec. In those ranges the file shows main's clean +243/-8 and none of the 7 dropped lines.
- In `integration/lib/checklist-case-setup.mjs` the merge is main's side plus line 38, which neither parent holds: `waitDone`'s pattern goes from `/\nDONE\n/` to `/\ndone\n/i`. No item of the chain claims the file, so verify-item reads it as the base's. The one item review that lists it belongs to an item of the intent integrated earlier, which no integrate asks again. Only the intent review reads it, in its diff from main, as one changed line with nothing that says a resolution wrote it.
- Met again on 2026-12-14 at the intent review of `every-machine-starts-on-the-cut-and-earns-its-motion`, which had a recorded review and then folded the intent ahead of it. The merge is `ea585df36`, with 15 files in its resolution, read on a scratch copy with the next main merged in. The delta dispatch names 26 folded files and tells the reviewer to read the intent's own commits with `git log -p --first-parent --no-merges` (`S/run-intent-fold.cjs:98`). The merge itself is in neither. Seven of the 15 files are named nowhere, because the base did not change them since the last review. One is a new source file of 33 lines, `src/lib/shell/look-boxes.svelte.ts`, with its test. The others are `deck-on-show.ts`, `deck-crossing.ts`, `frame.css` and two tests. The host hands its reviewer `git show --remerge-diff ea585df36` by hand.

## How to fix

1. **One reader of the folds in a range that conflicted in a file.** `autoMerge` (`S/run-review-hash.cjs:156-161`) is already the binding's reader. Run it over each merge on HEAD's first-parent line inside the range whose second parent is on the base's line (`onBaseLine`, `:150`). Keep the files the review reads that the merge conflicted in.
2. **The item review's dispatch prints the resolution.** `lensDispatch` (`S/run-review.cjs:145-180`) prints `git show --remerge-diff <fold> -- <files>` beside the range for each such fold, with one line: "<fold> resolved <files> by hand: read it as part of the change, and judge whether both sides' goals survive."
3. **So does the intent review's dispatch, for every fold of the intent that conflicted, and a delta dispatch for every fold in its range.** This holds whatever item claims the files, so a path whose items have all landed still reaches a reviewer. This point is needed for a second case too: a resolution that keeps the item's side whole leaves the files hash as it was, so no item review is owed and only the intent review can show what was dropped.
4. **Both reviewer texts read the printed resolution as part of the range** (`commands/inferno-reviewer.md:37` and `:41`, `agents/reviewer/agent.md:35` and `:39`, and line 55 of both quality copies). A side the resolution dropped is a finding unless the item's spec or the brief says that side goes.
5. **A finding on such a file is allowed.** `deltaProblem` (`S/run-review-delta.cjs:75`) refuses a new finding on a file the range did not change. A resolution that kept the item's side whole is not in `git diff --name-only`, so the finding of point 4 would be refused `BAD_REVIEW`. The files that a fold in the range conflicted in count as files of the range.
6. **The binding stays as it is.** It still re-owes the review for a conflicted fold; this row changes only what the re-owed review is shown. git prints `--remerge-diff` from 2.36 on, and the binding's `merge-tree --write-tree` already needs 2.38, so no host needs a newer git.

Tests, in `S/run-review-fold.test.cjs`:

- The script's case turns. The review that the fold re-owes for `a` prints the line with `spec.cjs`, and that line's output shows `-the base`.
- A clean fold in the range prints no such line.
- The intent review's dispatch prints the line for a fold that conflicted in a path only an integrated item claims.
- A delta records a `major` finding on a file whose resolution kept the item's side whole.

`autoMerge` and `onBaseLine` are private to `S/run-review-hash.cjs` today and need an export.

**Neighbours.** Rows 0cj and 0bb read the same folds: one reader of a conflicted fold serves all three. Rows 0bh and 0cx (item half) change `lensDispatch` and `deltaProblem` too, so this row comes after that group.

## Which part is the flow and which the host

All of it is the flow's. Nothing here is for the builder of the row on the host's side.

## Until it is built

On the host, a session whose fold conflicted hands `git show --remerge-diff <fold> -- <the conflicted paths>` to each reviewer of a re-owed item review and to the intent reviewer. With it goes one line: read it as part of the change, and judge whether both sides' goals survive. For `the-checklist-wears-chapter-arcs` the call is `git show --remerge-diff 81fa5633a`, which covers both paths.

## The script

Copy it to `S/` as `repro-reowed-review-range.test.cjs` and run `node --test repro-reowed-review-range.test.cjs` there. It passes today and shows the gap; it stays green after the fix, and the tests above pin the fix.

```js
'use strict';

// Reproduction for the handoff: the review a fold conflict re-owes reads from the item's review
// commit to HEAD, where a hand resolution that keeps the item's side of the conflict shows
// nothing of the base's side it dropped. git show --remerge-diff of the fold shows the drop.

const assert = require('node:assert/strict');
const test = require('node:test');
const { fixture } = require('./run-attribution-fixture.cjs');
const { foldBase } = require('./run-gate.cjs');

test('a resolution that keeps the item\'s side leaves the base\'s dropped line out of the re-owed review\'s range', (t) => {
  const f = fixture(t, { a: ['spec.cjs'] });
  f.moveBase('spec.cjs', 'module.exports = 1;\nline two\n\n\n\nend\n');
  f.git('merge', '-q', '--no-edit', 'main');
  const one = f.start('--item', 'a');
  f.write('spec.cjs', 'module.exports = 1;\nthe item\n\n\n\nend\n');
  f.accepted(one, ['spec.cjs']);
  f.git('add', 'spec.cjs');
  f.git('commit', '-qm', 'a lands\n\nItem: a');
  // The commit the item's review read: a delta review the fold re-owes starts here.
  const reviewed = f.git('rev-parse', 'HEAD');
  f.moveBase('spec.cjs', 'module.exports = 1;\nthe base\n\n\n\nend\nthe base, clean\n');
  assert.throws(() => foldBase(f.root, 'main'), /conflict folding main into intent: spec\.cjs/);

  // The hand resolution keeps the item's side of the conflict and the base's clean line.
  f.write('spec.cjs', 'module.exports = 1;\nthe item\n\n\n\nend\nthe base, clean\n');
  f.git('add', 'spec.cjs');
  f.git('commit', '-qm', 'fold main, resolved by hand');

  const range = f.git('diff', `${reviewed}..HEAD`, '--', 'spec.cjs');
  const remerge = f.git('show', '--remerge-diff', '--format=', 'HEAD', '--', 'spec.cjs');
  console.log(`the re-owed review's range ${reviewed.slice(0, 9)}..HEAD reads:\n${range}\n`);
  console.log(`git show --remerge-diff of the fold reads:\n${remerge}`);
  assert.match(range, /^\+the base, clean$/m);
  assert.doesNotMatch(range, /the base$/m);
  assert.match(remerge, /^-the base$/m);
});
```
