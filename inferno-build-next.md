# INFERNO: what to build next

Five rows are open, 0fz to 0gd. The rows before them, 0fq to 0fy, are built, and `CHANGELOG.md` says what each change does. Their table and their handoffs are in history: `git show e56653e7:inferno-build-next.md`. The rows before them, 0ff to 0fp, are at `git show 8202d3ed:inferno-build-next.md`, and the older ones at `git show 9410da96:inferno-build-next.md`.

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

A new finding from a host gets one handoff file of its own and one row in this file, on the one handoff branch that is open. The next free row is 0ge.

## BUILD NOW: the rows from 0fz on

Read at main `9a4f7c39`, which the rows call the tip. No row holds an install back.

| Row | What | Handoff | Hours on the first host | Counted by |
| --- | --- | --- | --- | --- |
| 0ga | Beside a test put back under the base's skip, a step that stands word for word is no lost one because the harness function of its file says one row more. The item that 0fg and 0fr were written for still stops on it | `inferno-put-back-test-still-stops-on-an-unchanged-step-handoff.md` | Not counted. One finished item cannot land since 2026-12-26T17:10Z. | real-app-tests-wait-on-one-readiness-contract, item `rtc-the-answering-cases-are-repaired`, read on its commits with both versions, 2026-12-28 |
| 0gc | The test "a tree that lost its base fetches it" names an author in its clone, as its siblings do. Now the suite is red on every machine whose git has no global author | `inferno-a-landing-test-is-red-on-a-machine-without-a-git-author-handoff.md` | None yet, since it was found before the install. Every gate on such a machine would be red. | The version read before its install, on a test machine without an author, 2026-12-28 |
| 0fz | An intent review printed again asks its reader for the range it read, and the record binds that print, as an item's review does. Now it binds the first print, says nothing of it, and refuses the reader it sent to the new head | `inferno-intent-review-printed-again-binds-the-first-print-handoff.md` | One whole intent review read twice, 7 minutes and a reader's tokens each time. | a-finding-carries-nvds-own-score, 2026-12-28T06:37Z |
| 0gd | Asking for the intent review folds nothing: it says that the base has moved, and prints for the head as it stands or folds first, as the call says. Now the print merges the base into the branch and says so afterwards, also when it only answers that the scan is owed or that the review is clean | `inferno-asking-for-the-intent-review-folds-the-base-handoff.md` | Not counted. Three of about 130 answers in twelve days folded main. The last one cost a round of mail, on a head that was being walked for its ship. | an-import-says-what-it-replaced, 2026-12-28T15:26Z, and the journals of two machines, 16 to 28 December |
| 0gb | A check that goes under a put-back skip through a helper that is given what it looks at is `switched off` again, where the tip only shows it | `inferno-check-that-goes-under-a-put-back-skip-by-a-helper-is-only-shown-handoff.md` | None. Found by reading the version before its install, met by no session. | 1,016 shapes on both versions, 2026-12-28 |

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

What was seen before them and not built stands in `git show 9410da96:inferno-build-next.md`, under "Seen while building, not built" and "Found by a cold review".

## What holds for a new row

- **The handoff is the specification.** Its fix points, its red test and what must not change go into the work item. A diff printed in a handoff was tried on a scratch copy unless the file says it was only read, and it may need a refit after the groups before it.
- **The flow's own suite never ran on these diffs.** Tests a handoff names as turning red were found by reading. A test that turns red and is not named there is a finding, not a pin to loosen.
- **A path of another repository is evidence.** Files under `integration/`, `docs/` or `scripts/integration-*` belong to the first host. Nothing is built there and nothing is looked for here.
- **An "Open choice" is no question to the owner.** Build what the file advises. What was decided stands under "Decided" in the file.
- **No fix may make a check catch less than its handoff says.** The rows that do take something away name what still catches it, and the item's test proves that.
- **The word ceilings are full.** A text that grows gives up as many words elsewhere, and only what cannot be cut raises a ceiling.
- **No Codex.** The owner uses that host no longer. No row changes a Codex text, adds a Codex test or measures on it, and a new handoff has no Codex half. The Codex files that stand here stay as they are, and a test that already reads them stays green.
