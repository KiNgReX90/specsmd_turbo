# INFERNO: what to build next

Nine rows are open, 0fq to 0fy. The rows before them, up to 0fp, are built, and `CHANGELOG.md` says what each change does. Their table and their handoffs are in history: `git show 8202d3ed:inferno-build-next.md`. The older ones are at `git show 9410da96:inferno-build-next.md`.

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

A new finding from a host gets one handoff file of its own and one row in this file, on the one handoff branch that is open. The next free row is 0fz.

## BUILD NOW: the rows from 0fq on

Read at main `09172333`. Its `src` is that of `15b3e6ef`, and the rows call it the tip. No row holds an install back. Their eight diffs apply on one tree as printed, in this order.

| Row | What | Handoff | Hours on the first host | Counted by |
| --- | --- | --- | --- | --- |
| 0fq | A walk stands when a fold moves a case that only folds had changed since the item's start, where now each case a fold brought before the walk counts as the item's own | `inferno-case-only-a-fold-brought-counts-as-the-items-own-handoff.md` | Not counted. An intent of two weeks holds its walks back until the landings before it are in, since each one that writes a case would void them. | real-app-tests-wait-on-one-readiness-contract, 2026-12-27T19:00Z; replayed on its commits by both versions |
| 0fr | On the commits that row 0fg was written for, a test put back under the base's skip still counts as switched off. A title the base had all along, a reworded step and the size of the files each do it, and the print says none of it | `inferno-put-back-test-still-stops-on-the-commits-of-0fg-handoff.md` | Not counted. One finished item cannot land since 2026-12-26T17:10Z. | real-app-tests, item `rtc-the-answering-cases-are-repaired`; read again on both its states, 2026-12-27T19:53Z |
| 0fs | `integrate` refuses a base that is the branch's own, where now every scoped check is skipped and the item lands. And it folds a base that moved over the checks a session ran ahead, so they run again: whether that stays is the flow's to judge | `inferno-integrate-runs-twice-and-a-wrong-base-skips-its-checks-handoff.md` | 64 minutes of checks for one landing, and its place in the line. Every session makes the same pair of runs. | a-product-added-late-to-maintain, 2026-12-27T19:52Z; the skip tried in the flow's fixture |
| 0ft | A file an item takes on later without changing it is held against the item that changed it, beside whose work an old attempt of the first ran. The only way on is to make them one chain | `inferno-carried-path-overlaps-the-item-that-changed-it-handoff.md` | Not timed. Ten items are one chain, where two were split off on purpose, so they prove and land together. | real-app-tests-wait-on-one-readiness-contract, 2026-12-27T09:08Z |
| 0fu | `verify-item` says to put a late edit back, and `dispatch-log` refuses exactly that once another dispatch ran after the edit | `inferno-late-edit-put-back-is-refused-by-dispatch-log-handoff.md` | Not timed. The session had to find the way that works by itself. | what-the-maker-types-survives-a-save, 2026-12-27, its item 6 |
| 0fv | `matchesAny` compiles every glob again for every path, so a review print over five items takes 367 seconds, 346 of them in that. Nine lines take it to under a second a round | `inferno-glob-compiled-again-for-every-path-handoff.md` | 268 minutes of review prints in three days on two machines, and 30 seconds in each round of `integrate` and the gate over their commands. | the-record-names-a-full-or-read-only-disk, 2026-12-27T19:57Z, 562 seconds |
| 0fw | A host names the config its runs read with one key, where now a run that never names one runs on the repository's without a word | `inferno-run-without-a-named-config-runs-bare-handoff.md` | 157 minutes of checks in two integrates of one run, all outside the queue of the test machine. | a-finding-carries-nvds-own-score, 2026-12-27T05:11Z and 20:26Z |
| 0fx | A job runs only while its own process does, by its pid and its start time. Now a job that ended weeks ago runs again once any other runner has its pid: steps are refused for it, and `gate --supersede` stops that other runner | `inferno-ended-job-reads-as-running-on-a-reused-pid-handoff.md` | 9 minutes, once. | real-app-tests-wait-on-one-readiness-contract, 2026-12-28T01:00Z; the stopped runner tried in the flow's fixture |
| 0fy | The set that proves a rule on a finding that came back also names each place a member can come from and, for each event, the line or call that leads to the rule. The section asks for neither now | `inferno-set-of-a-rule-lacks-its-sources-and-its-way-in-handoff.md` | 10 minutes of a review round, and a second ask that was not back after 46 minutes. | a-product-added-late-to-maintain, item `mkr-a-key-by-hand-carries-the-products-that-stay`, 2026-12-28T04:04Z |

## Seen while judging the tip, not built

They have no handoff, so they are not to be built until a host meets one.

- A running row of a table whose loop reads the row's own skip already, `{ skip: row.skip }`, gets `skip: true`, or a new row comes in with it. The test then never runs, and neither the tip nor `12ef5060` says so. The first host has no such table.
- An item puts a guard, `{ skip: noTill }`, on a live test that a sibling brought since the item's start. It is a guard for the reviewer and no switch-off, since the base and the item's start never held that test. `12ef5060` and the tip answer the same.
- One reader may sign the contract file of one item and the quality file of another. No print makes such a reader.
- `gate --detach --lane <name>` reads the tree's gate job, starts the lane, and writes that job back with the lane added (`startOneLane` in `S/run-lanes-only.cjs`). A `gate --detach` that starts in the same tree in between has its new job replaced by the old one, and `gate --wait` then reads a gate that is gone. Read in the code on 2026-12-27 and met by nobody. The write would read the job again and add the lane to what stands there.
- `verify-item --items` stops at the first item whose accepted bytes changed and names that item's files alone (`DISPATCH_PROOF`). A host with eleven such files under nine items took them in with three dispatches, minutes each.

What was seen before them and not built stands in `git show 9410da96:inferno-build-next.md`, under "Seen while building, not built" and "Found by a cold review".

## What holds for a new row

- **The handoff is the specification.** Its fix points, its red test and what must not change go into the work item. A diff printed in a handoff was tried on a scratch copy unless the file says it was only read, and it may need a refit after the groups before it.
- **The whole suite ran on the diff of 0fv alone.** On all eight together 148 test files ran green, 1,822 cases, each one that names a job among them (Linux, 28 December 2026). Tests a handoff names as turning red were found by reading. A test that turns red and is not named there is a finding, not a pin to loosen.
- **A path of another repository is evidence.** Files under `integration/`, `docs/` or `scripts/integration-*` belong to the first host. Nothing is built there and nothing is looked for here.
- **An "Open choice" is no question to the owner.** Build what the file advises. What was decided stands under "Decided" in the file.
- **No fix may make a check catch less than its handoff says.** The rows that do take something away name what still catches it, and the item's test proves that.
- **The word ceilings are full.** A text that grows gives up as many words elsewhere, and only what cannot be cut raises a ceiling.
- **No Codex.** The owner uses that host no longer. No row changes a Codex text, adds a Codex test or measures on it, and a new handoff has no Codex half. The Codex files that stand here stay as they are, and a test that already reads them stays green.
