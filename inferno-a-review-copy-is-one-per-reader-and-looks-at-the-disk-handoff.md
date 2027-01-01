# Handoff: a review copy is one per reader and commit, and looks at the disk first

Row 0h7, read at main `80fb9229`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Written on 2027-01-01. A defect, not a new rule: it holds for every intent, old or new, and needs no fence of row 0h3.

## What is wrong

- The copy a reviewer reads in is named per item and lens (`copyName`, `S/run-review-copy.cjs:354`), so a first review of many items at the same HEAD makes one full worktree per item and per lens, also when one pair of readers reads them all. Only the delta readers of `S/run-review-items.cjs` share one joint copy (`jointCopy`, `:369`).
- Nothing in `reviewerCopy` (`:243`) or `place` (`:196`) looks at the free space of the disk before it adds a worktree and runs the host's bootstrap in it.

## Evidence, first host

1 January 2027, on Delta: the intent `a-reporting-case-and-the-forms-that-open-it-wear-signal-arc` printed the reviews of 17 items from 19:58Z. At 20:12Z 28 copies of about 1.2 GB stood beside its tree, and the disk held 164 of its 165 GB. Then `remote-run` refused the last step of another intent's record on the same machine, two steps short of its end, and that intent lost 25 minutes.

## How to fix

1. **One copy per reader and commit.** When one reader is dispatched over several items at the same HEAD, as a shared pair of a first review is, the items share that reader's one copy per lens, as the joint copy of `S/run-review-items.cjs` already does for deltas: one note with the items under `for`, and the copy goes when its list runs empty. Readers that are different agents keep a copy each, since a reader breaks and runs code in its own.
2. **The copy looks at the disk first.** Before it adds a worktree, the step reads the free space of the filesystem the copy lands on. When the copy's size would bring it within the machine's reserve, the print refuses. It names the free space, the reserve and every copy of the host's trees that stands on that disk, with the review each serves and whether that review is recorded, and it prints the command that removes those whose review is recorded. The session clears them and prints again. A review never goes out weaker for want of a disk, since nothing in its record would show it. The reserve is a config key per host, default 10 GB. The size is that of the last copy of the same tree, or the tree's own size when there is none.
3. **When every copy that stands still serves a review in flight,** the print names them and the review waits for their records, which remove them.

## The red tests

In `S/run-review-copy.test.cjs`:
- One reader dispatched over three items at one HEAD, contract lens: one copy, its note naming the three. Red today, three copies.
- Two different readers at the same HEAD: two copies.
- A filesystem with less free space than the reserve plus the copy's size (a stubbed `statfs`): the print refuses, names free space, reserve and the copies that stand, and prints the removal command for the recorded ones only.

## What must not change

Each reader stays in a copy of its own; a copy is still known by its note, never taken from under a process at work in it, and removed by the record, the ship and the teardown.
