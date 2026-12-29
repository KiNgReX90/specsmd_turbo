# INFERNO: what to build next

Four rows are open, 0ge to 0gh. The rows before them, 0fz to 0gd, are built, and `CHANGELOG.md` says what each change does. Their table and their handoffs are in history: `git show 568083bf:inferno-build-next.md`. The rows before them, 0fq to 0fy, are at `git show e56653e7:inferno-build-next.md`, 0ff to 0fp at `git show 8202d3ed:inferno-build-next.md`, and the older ones at `git show 9410da96:inferno-build-next.md`.

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

A new finding from a host gets one handoff file of its own and one row in this file, on the one handoff branch that is open. The next free row is 0gi.

## BUILD NOW: the rows from 0ge on

Read at main `9a4f7c39` and at this branch's `3ba08e73`. No row holds an install back.

| Row | What | Handoff | Hours on the first host | Counted by |
| --- | --- | --- | --- | --- |
| 0gg | `verify-item` takes an answer for a test put back under the base's skip where it cannot prove that the tests beside it run on: the answer stands in the proof, and both readers get it. Now the item of 0fg, 0fr and 0ga still stops at `3ba08e73`, 27 of its tests are read as coming back, and nothing anybody says ends that | `inferno-verify-item-takes-no-answer-for-a-put-back-test-handoff.md` | Not counted. One finished item cannot land since 2026-12-26T17:10Z. | real-app-tests-wait-on-one-readiness-contract, item `rtc-the-answering-cases-are-repaired`, read on its commits with both versions, 2026-12-29 |
| 0ge | A batch gives its session on to the next record also when one of its tests ran by itself until now: an optional `mutate.session.joins` marks the tests the open session can run as well. Now one light test of a minute closes the session, and the next record joins the line of the long runs at its end | `inferno-batch-closes-the-session-the-next-record-waits-for-handoff.md` | 4.3 hours of waiting in one night: 142 and 118 minutes. | a-scan-reads-every-lock-and-member and a-check-tells-every-product-what-it-found, the batch logs on Delta, 2026-12-28T21:53Z to 2026-12-29T01:25Z |
| 0gf | A merge that brings several tips of the base is the fold of each of them, and the fold behind it starts from all of them. Now git's one answer of several counts, and what the other tips brought stands outside every item | `inferno-fold-of-several-base-tips-reads-one-handoff.md` | 5 minutes, once. | a-check-tells-every-product-what-it-found, 2026-12-29T01:32Z, and read on its commits |
| 0gh | The contract reviewer writes the five minute cache, as the quality reviewer does. Now it pays for an hour, and only 2% of its calls come after a wait that needs one | `inferno-contract-reviewer-pays-for-an-hour-of-cache-handoff.md` | No hours. 543 dollars in a week at API prices, 20% of this role. | Every call of the role on two machines, 2026-12-22 to 2026-12-29 |

## Seen while judging the tip, not built

They have no handoff, so they are not to be built until a host meets one.

- A running row of a table whose loop reads the row's own skip already, `{ skip: row.skip }`, gets `skip: true`, or a new row comes in with it. The test then never runs, and neither the tip nor `12ef5060` says so. The first host has no such table.
- An item puts a guard, `{ skip: noTill }`, on a live test that a sibling brought since the item's start. It is a guard for the reviewer and no switch-off, since the base and the item's start never held that test. `12ef5060` and the tip answer the same.
- One reader may sign the contract file of one item and the quality file of another. No print makes such a reader.
- `gate --detach --lane <name>` reads the tree's gate job, starts the lane, and writes that job back with the lane added (`startOneLane` in `S/run-lanes-only.cjs`). A `gate --detach` that starts in the same tree in between has its new job replaced by the old one, and `gate --wait` then reads a gate that is gone. Read in the code on 2026-12-27 and met by nobody. The write would read the job again and add the lane to what stands there.
- `verify-item --items` stops at the first item whose accepted bytes changed and names that item's files alone (`DISPATCH_PROOF`). A host with eleven such files under nine items took them in with three dispatches, minutes each.
- With no base branch named in the config or the intent, and no `origin/HEAD`, the doubles count, the case check and the browser selection of an intent's branch read only its unpushed commits. `integrate` runs every scoped check there and says to set `delivery.base_branch`, which ends it for all of them. Read in the code while row 0fs was built.
- git 2.54 starts its own maintenance after a commit, in the background, and that can take a worktree which is being added at that moment for a dead one: `git worktree add` then ends with `could not open '.git/worktrees/<name>/locked'`. It met two test fixtures on a busy machine, which now switch it off. A `claim` or a `gate` that commits and adds a worktree right after could meet it too, and passes when it runs again.
- `ship` on an intent whose tree is gone ends in a bare `ENOENT` stack (`linkedTree` in `S/run-processes.cjs`), and `teardown` of a merged one in `[GIT] git status failed`. Neither does any work, and neither says what to do. Seen while row 0fw was built, on a tree a test took away.
- A late file of an intent review can still be recorded at a commit its reader did not read, in one order: a reader is sent at A, a second one's review is recorded at B, a fix lands, one delta is printed at D, and only then the first reader's file comes in without a `read` line. To close it every delta file without the line would be refused, and those are recorded today. Seen while row 0fz was built, `9a4f7c39` does the same.
- `review` without `--base` prints an empty range (`X..X`) where neither the config, nor the ledger, nor `origin/HEAD` names a base, so its reader sees none of the work. `delivery.base_branch` ends it. Seen while row 0gd was built, `9a4f7c39` does the same.

What was seen before them and not built stands in `git show 9410da96:inferno-build-next.md`, under "Seen while building, not built" and "Found by a cold review".

## What holds for a new row

- **The handoff is the specification.** Its fix points, its red test and what must not change go into the work item. A diff printed in a handoff was tried on a scratch copy unless the file says it was only read, and it may need a refit after the groups before it.
- **The flow's own suite never ran on these diffs.** Tests a handoff names as turning red were found by reading. A test that turns red and is not named there is a finding, not a pin to loosen.
- **A path of another repository is evidence.** Files under `integration/`, `docs/` or `scripts/integration-*` belong to the first host. Nothing is built there and nothing is looked for here.
- **An "Open choice" is no question to the owner.** Build what the file advises. What was decided stands under "Decided" in the file.
- **No fix may make a check catch less than its handoff says.** The rows that do take something away name what still catches it, and the item's test proves that.
- **The word ceilings are full.** A text that grows gives up as many words elsewhere, and only what cannot be cut raises a ceiling.
- **No Codex.** The owner uses that host no longer. No row changes a Codex text, adds a Codex test or measures on it, and a new handoff has no Codex half. The Codex files that stand here stay as they are, and a test that already reads them stays green.
