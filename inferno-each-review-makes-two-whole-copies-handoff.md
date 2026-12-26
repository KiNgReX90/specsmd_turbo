# Handoff: each printed item review makes two whole copies of the tree, so a round over fifteen items asks for thirty

Row 0fb. Read at the tip `fc6d91b7`, not tried. Stands on row 0ey. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

`reviewerCopy` (`S/run-review-copy.cjs:109`) makes a worktree per item and per lens, each with the host's `worktree.bootstrap`. They stay until that item's record. A correction that touches many items owes each of them a delta, so all of those copies stand at once, while a few readers would do for the whole round.

## Evidence

- Delta, 2026-12-26T10:20Z, `du` of a copy: 964 MB, of which 120 MB is `node_modules`, hard links to the primary's. Of the checkout's 848 MB, 381 MB is `promo/`, 73 MB `research/` and 31 MB `mockups/`, which no review of a code item opens.
- `a-scan-finds-what-ships-and-the-check-asks-the-right-question`, mail 48: 15 deltas were owed at once, so 30 copies and about 29 GB, on a disk that had 45 GB free and seven sessions on it. The session wrote the 30 dispatches by hand over exact ranges and let one copy serve all readers. That gives up what the runner's print is for: the noted range, the rule files and the green lines.

## How to fix

1. `run.cjs review --items a,b,c`, for items that each owe a delta: per lens one dispatch for one fresh reader. It holds each item's own block as `review --item` prints it (`previous`, `range`, `spec`, `brief`, `standards`, `write`, `read`) and one `copy` line for all. The ranges are noted per item, as now. Each item keeps its own file, its own verdict and its own record, which row 0ey lets one reader sign.
2. The copy's note names the items it serves, `for: [a, b, c]`. A record takes its item out of that list, and removes the copy when none is left. A second reader of the same lens gets a copy of its own.
3. An optional `worktree.review_without`, globs of tracked folders a review's copy is checked out without (`git sparse-checkout` in that worktree alone). The `copy` line names them and how to read one: `git show HEAD:<path>`. Never in the proof tree, whose checks read every scope.

Tests, in `run-review-copy.test.cjs` and `run-review.test.cjs`: three items owing deltas print two dispatches and make two copies; the record of the first two leaves the copy, the third removes it; an item that owes a first review or nothing is refused by name; a copy made without a folder has a clean `git status` and holds no file of it.

What must not change: a first review stays one item's, each lens reads in a copy no other lens writes in, and what a reader left there never reaches a proof.
