# INFERNO: what to build next

Four rows are open, 0gi to 0gl. The rows before them, 0ge to 0gh, are built, and `CHANGELOG.md` says what each change does. Their table and their handoffs are in history: `git show 47c773a9:inferno-build-next.md`. The rows before them, 0fz to 0gd, are at `git show 568083bf:inferno-build-next.md`, 0fq to 0fy at `git show e56653e7:inferno-build-next.md`, 0ff to 0fp at `git show 8202d3ed:inferno-build-next.md`, and the older ones at `git show 9410da96:inferno-build-next.md`.

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

A new finding from a host gets one handoff file of its own and one row in this file, on the one handoff branch that is open. The next free row is 0gm.

## BUILD NOW: the rows from 0gi on

Read and measured at this branch's `06d960a5`. **0gi holds the merge and the install of this whole branch.** 0gk and 0gl were read later, come last and hold nothing.

| Row | What | Handoff | Hours on the first host | Counted by |
| --- | --- | --- | --- | --- |
| 0gi | An answer for a test put back (0gg) is weighed against what that test really runs, ends on a real suite, and refuses only a lost step that surely stands under the skip. What only may stand there is told to both readers by its place. Now an import is found by its bare name in any folder, a skipped test "runs" half the tree by common words, the read does not end, and nearly each test of a shared harness is refused | `inferno-an-answer-is-weighed-against-half-the-tree-handoff.md` | Not counted. One finished item cannot land since 2026-12-26T17:10Z, and a whole ship waits for it. | real-app-tests-wait-on-one-readiness-contract, item `rtc-the-answering-cases-are-repaired`, measured on its commits at `06d960a5`, 2026-12-29 |
| 0gj | The way out for paths outside an item reads the timeline once for all of them, and what takes a file is asked of git once. Now both are read again for each path and each file | `inferno-the-way-out-of-many-paths-reads-the-timeline-each-time-handoff.md` | 17 minutes a call with 38 paths. | the same item, 2026-12-29 |
| 0gk | An item that missed three reviews is asked about with the same order as one with a repeated finding: the rule that ends the kind, the set that proves it, and for each thing left as it is the case that would break its reason. Now it is asked for a decision alone, and it gets no other ask | `inferno-the-ask-after-three-misses-owes-no-rule-handoff.md` | 3.1 hours on one item. 39 of 599 closed items got to that rung, 15 of them missed again. | item `srl-a-yarn-monorepo-leaves-its-development-packages-out`, 2026-12-29 |
| 0gl | A review copy in which a process still runs is not removed and not put back, and the call says so. Now a print of a new set of items takes the folder away under it, without a word | `inferno-a-review-copy-goes-while-a-process-runs-in-it-handoff.md` | Not counted. 33 closing receipts lost at once. | real-app-tests-wait-on-one-readiness-contract, 2026-12-29 |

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
- Where a merge brought several tips of the base that do not hold each other, three readers still ask git for one of them until the base itself is folded: `baseTips` in `S/run-test-put-back.cjs`, `ownReads` in `S/run-intent-fold.cjs` and `mergeBase` in `S/run-gate.cjs`. A skip another tip brought is then not known as the base's, and the intent review reads what that tip brought as the intent's own. Both name too much and hide nothing. Read in the code while row 0gf was built.
- On a branch that is its own base, the commit an intent review read can be gone from the clone, after a rebase and a `git gc --prune=now`. The next print is then an empty delta, and a clean file on it turns the gate green with the finding open. Seen while row 0gd was read again, `9a4f7c39` does the same.
- A clean file of an intent review that a late reader writes over a recorded one with findings, while no print is open, is recorded as clean. The gate asks one delta after it, where `9a4f7c39` went green at once. Seen while row 0gd was read again.
- A branch beside the run that holds nothing but merges reads as a rewritten base: it is cut from the base, or from the run before that has a commit of its own, takes landings in with a hand edit inside one of those merges, the run merges it, and the base takes the landings in. `verify-item` then does not name the edit. A branch that holds one commit of the run's own is refused. To close it the merges inside such a branch have to be read, since leaving its tip out would refuse a clean fold of a rewritten base with merges of its own. Seen while row 0gf was built, `9a4f7c39` does the same.
- Playwright's `test.skip(true, 'why')` and `test.fixme(true, 'why')` in the body of a test are read as tests of their own, so a step that moved below such a line is not seen as standing under a skip. With no other test gone, `verify-item` says nothing of it. An answer (`--put-back`) does read them as skips. A group with `test.skip(() => true, 'why')` in it is not read either, and a test put back in one cannot be answered. Seen while row 0gg was built, `9a4f7c39` does the same.

What was seen before them and not built stands in `git show 9410da96:inferno-build-next.md`, under "Seen while building, not built" and "Found by a cold review".

## What holds for a new row

- **The handoff is the specification.** Its fix points, its red test and what must not change go into the work item. A diff printed in a handoff was tried on a scratch copy unless the file says it was only read, and it may need a refit after the groups before it.
- **The flow's own suite never ran on these diffs.** Tests a handoff names as turning red were found by reading. A test that turns red and is not named there is a finding, not a pin to loosen.
- **A path of another repository is evidence.** Files under `integration/`, `docs/` or `scripts/integration-*` belong to the first host. Nothing is built there and nothing is looked for here.
- **An "Open choice" is no question to the owner.** Build what the file advises. What was decided stands under "Decided" in the file.
- **No fix may make a check catch less than its handoff says.** The rows that do take something away name what still catches it, and the item's test proves that.
- **The word ceilings are full.** A text that grows gives up as many words elsewhere, and only what cannot be cut raises a ceiling.
- **No Codex.** The owner uses that host no longer. No row changes a Codex text, adds a Codex test or measures on it, and a new handoff has no Codex half. The Codex files that stand here stay as they are, and a test that already reads them stays green.
