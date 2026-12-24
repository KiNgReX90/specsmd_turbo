# Handoff: a first item review printed before the item's proof is current ranges from the merge base with the base, so the reviewers of every item after an intent's first judge the earlier items' changes to its files as its own

## What is wrong

`review --item` owes a first review in `step` (`S/run-review.cjs:331`), which calls `owed` with `forkPoint(tree, config, intent)` as the start of the range and the item's editable paths. `forkPoint` (`:74-80`) is `git merge-base HEAD <base>`, and its doc line says the item's work starts there. It is where the intent forked, or the base's tip at the intent's last fold. For the first item of an intent the two agree. For every later item the merge base lies before the earlier items' commits.

`lensDispatch` (`:150-154`) prints that start for both lenses unless the item has a current proof with paths. Such a proof's `from` is the first baseline of the item's signed dispatch (`S/run-item-proof.cjs:18`, `:366-371`, `S/run-attribute.cjs:122`, `:232`), where the item's work does start. So whether the reviewers read the item or the whole intent depends on whether `verify-item` finished before `review --item` printed. A session that sends the reviews beside `verify-item`, as an item with a long prove does and as row 0by's workaround orders for a journey item, always prints the merge base. Every earlier item's change to a file this item owns is then in the range both reviewers judge as this item's. That costs findings against work an earlier review settled, and a criterion credited with a test an earlier item wrote.

The fold is not the cause. Without one, the merge base is the intent's fork, which also lies before every earlier item. A fold only moves it to the base's tip at the fold.

The same start feeds four more choices:

- `qualityOwed` (`:115`, `S/run-review-quality.cjs:100-103`) owes the quality lens from the paths changed since the merge base, so an earlier item's change can owe it for an item whose own change owes none.
- `lensesWaiting` sends a missing first-review lens again from the merge base (`S/run-review-quality.cjs:196`, through `fork` at `S/run-review.cjs:217`).
- A quality lens that first reads an item beside a contract delta reads the whole item from the merge base (`whole`, `:153-154`).
- A delta of an item with a review and no `review_commit` starts there too (`:350`).

The tests pin it as intended. The fixture of `S/run-review-proof.test.cjs` puts a sibling's commit before the item "so the fork point is not the item's baseline" (`:29`), and the cases at `:164-181` and `:183-196` assert `range <merge base>..HEAD` with no proof and with a current proof that has no paths.

The tip of `inferno-improvement` holds `run-review.cjs`, `run-review-quality.cjs`, `run-review-read.cjs`, `run-item-proof.cjs` and `run-review-proof.test.cjs` byte for byte as the build at `a8873ebb` installed them on the first host.

## Evidence

Read on Omega on 2026-12-01 from 13:05Z to 13:12Z, read only, in the tree of the first host's intent `the-support-period-the-user-information-and-the-print-say-only-what-holds`, on the build at `a8873ebb`.

- `review --item sup-the-support-end-standings-cite-what-carries-them`, item 8 of 8, printed once for both lenses at 13:04:32Z: `c553d6f21..3e89ecc79`, as its note in `~/.cache/specsmd-inferno/Skoft_CRA/review-lenses/<intent>/<item>.json` holds. `verify-item` ran beside the reviews, so no proof was current.
- `c553d6f21` is the host's main, folded into the intent by `368d3dde4`, and `git merge-base 3e89ecc79 main` is `c553d6f21`.
- The item's own work is one commit, `3d9969c25`, on `adbbfbcbf`, the commit that completed item 7. It changes 25 files. `368d3dde4` is a clean fold (`git show --remerge-diff 368d3dde4` prints nothing) and changes none of those 25 files. `3e89ecc79` is an empty commit that carries the item's `Item:` trailer.
- `git log --no-merges c553d6f21..adbbfbcbf -- <the 25 files>` lists 15 commits of items 1 to 7, each of them completed with a recorded review. The printed range hands all 15 to item 8's reviewers.
- The session sent its finding at the print and told both reviewers to judge only `git diff adbbfbcbf 3d9969c25`. That diff holds all of item 8 up to the end the record stamps, `3e89ecc79` (`stampOf`, `S/run-review-read.cjs:78-81`).

Met again on Delta on 2026-12-07 by the session of intent `every-machine-starts-on-the-cut-and-earns-its-motion`, on the same build (its FLOW line, Delta outbox #23, 15:26Z). Read on Alpha from the intent branch fetched from Delta at 15:4xZ.

- The item's own work is `bd6f9d954` (its spec) and `3a3e358d6` (14 files, among them `e2e/product-facts.spec.ts`), on `504d72919`, the commit that completed the item before it and the first baseline of its dispatch. `7b708735d` then folds the base.
- With no proof on record, `review --item` printed `9915e9a0f..HEAD`: 98 commits, 11 of them earlier commits of the intent on the item's 14 files. The session ran `verify-item` (10 s: the item carries no `finalize_check` and owns no path under `real_app.paths`), and the next print read `504d72919..HEAD`, 4 commits: the item's two, the fold and the base commit it brings.
- No proof stood because the session had skipped `verify-item` at the item's commit under the host's workaround for row 0by, which covers only an item that owns a path under `real_app.paths`. It read an `e2e/` spec as a journey file. Any dispatch on `none` reads this start, so row 0by builds with this row or refuses `none` for a journey item (its point 3).

## How to fix

1. One owner for where an item's work starts. `itemStart(tree, context)` returns the first baseline of the item's signed dispatch, the commit `attribute` gives `verify-item` as `since` (`S/run-attribute.cjs:198-232`, `S/run-dispatch.cjs:129-139`). Read it as `effective(tree, record).before.head_sha` of the item's record in `currentRecords(tree)`. `loadDispatch` does not serve here, since it refuses a dispatch that is still open. When history was rewritten since, take the `git merge-base` of that commit and HEAD. Only an item with no signed dispatch, or one whose lineage cannot be read, falls back to the merge base: a record of the released flow, or a dispatch that stayed on another machine (row 0bm).
2. `step` (`S/run-review.cjs:331`), the call of `qualityOwed` (`:115`), `fork` (`:217`), `whole` (`:154`) and the delta's fallback (`:350`) read `itemStart`. `forkPoint` keeps only a use that means the intent's fork, and its doc line no longer says an item starts there.
3. A current proof keeps `proof.from`, which is the same commit. A print before `verify-item` and one after it then name one range, and the record stamps the same end whichever came first.

A fold of the base inside the item's window still shows the base's lines on the item's files, as a current proof's range does today. This row changes neither.

The test, in `run-review-proof.test.cjs`, whose fixture already puts a sibling's commit before the item:

- The cases at `:164-181` and `:183-196` assert `range <the item's dispatch baseline>..HEAD`.
- A new case lands an earlier item's change to a file the item also owns, then the item's own change to it, and asserts that a first review with no proof prints the item's baseline, and that `git diff` over the printed range and paths holds only the item's line.
- A second new case folds the base after the item's commit and asserts the same start.
- A third asserts that `qualityOwed` reads only the item's own change: an item whose own change owes no quality lens owes none when an earlier item changed a source file it owns.

**What still reads the lines that leave the range.** They are commits of earlier items. Each of those had its own item review, and the intent review reads the whole range. An item with a current proof gets this same narrower range today.

**Neighbours.** Row 0by sends more first reviews out before a full proof, so this row comes before it or with it. The end of the range is row 0bh's. Row 0bm owns the dispatch that stayed on another machine.

## Until it is built

The first host's sessions keep the printed range and narrow the reading by hand. When a first `review --item` prints a range that starts before the item's own first commit, both reviewers judge only the item's own commits, plus `git show --remerge-diff <fold>` of any fold of the base after them. They write no `read:` line: `readLine` asks a first review for none (`S/run-review-read.cjs:44-47`), and `holdRead` passes a file without one (`:54-60`). The record stamps the end of the first range printed either way (`:78-81`), so the session prints the review once before the record, as row 0bh's workaround says. Running `verify-item` to its end before the print also gives the item's own start, at the cost of a serial wait.
