# INFERNO: what to build next

Ten rows are open, 0ev to 0fe. 0ei to 0eu are built, and `CHANGELOG.md` says what each change does. Their handoffs and their table are in history: `git show 130b5b65:inferno-build-next.md`.

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

A new finding from a host gets one handoff file of its own and one row in this file, on the branch `inferno-improvement`. The next free row is 0ff.

The list as it stood before it was emptied is in history: `git show 5af9a2a1:inferno-build-next.md`. It names the commit of every built row, what a host sees after the install (sections 1i to 1k), the candidates that were seen and not built (section 2), what is measured on the first host (section 4) and what was put off, with the reason (section 5).

## BUILD NOW: the rows from 0ev on

**No host installs `fc6d91b7` before 0fd and 0fe are built:** each lets a running test be muted where `12ef5060` stops it. A cold review found them, and no host has met them.

0ev to 0fb were met by sessions of the first host on 2026-12-26, on version `12ef5060`, and each was read again at `fc6d91b7`: none is cured there. 0fc is older. **0fd, 0fe and 0ev come first, in one version:** the first two hold back every install, and 0ev is the only one that stops a landing with no way round. All three change the reader of the switched-off tests, so one builder takes them. Their diffs were tried together, and the hunk of `run-test-changes.cjs` in which 0fe meets 0ev keeps both changes. 0fb stands on the diff of 0ey. The others touch different files, so they can be built side by side. 0fd, 0fe, 0ev to 0ez and 0fc hold a diff that was tried, 0fa and 0fb were only read.

| Row | What | Handoff | Hours on the first host | Counted by |
| --- | --- | --- | --- | --- |
| 0fd | A const by `skipIf` that the file hands on, or gives in a second group, is a switch-off on its own line, where now it mutes a running test and nothing stops it | `inferno-handed-on-const-mutes-a-running-test-handoff.md` | None yet. The whole version waits for it. | Cold review of `12ef5060..fc6d91b7`, 2026-12-26 |
| 0fe | A test that ran and comes back as a new skipped row of a table is a switch-off, where now it passes as a guard | `inferno-running-test-passes-as-new-skipped-row-handoff.md` | None yet. The whole version waits for it. | Cold review of `12ef5060..fc6d91b7`, 2026-12-26 |
| 0ev | A skip that the base itself holds on a test is no switch-off when an item puts that test back after a sibling took it out, where now it is void after a fold and the item has no clean record and no landing | `inferno-skip-the-base-holds-reads-as-switched-off-handoff.md` | Not counted. One finished item of an intent with 37 waits for it since 2026-12-26 and cannot land, and there is no way round. | real-app-tests, mail 132, 2026-12-26T09:37Z; replayed on its commits |
| 0ew | A caught Rust mutant is caught, also when cargo's own error line lands inside the test summary, where now it is recorded without a verdict and has to be proposed again | `inferno-caught-rust-mutant-reads-no-verdict-handoff.md` | Not counted. One mutant is left to the intent review to propose again. | 1 of 435 failed cargo logs on Delta, 0 of 70 on Omega, 2026-12-26T10:12Z |
| 0ex | The case gate reads the base from the config when a host's script names none, where now it refuses every landing that answered its cases | `inferno-case-gate-without-a-base-refuses-an-answered-landing-handoff.md` | Not counted. One landing window stopped on 23 answered cases, and the host built a change of its own. | The window of 2026-12-26, `fca3dcbb6` on the host |
| 0ey | One fresh reviewer may sign the small deltas of several items it was sent out over at once, where now its second record is refused as warm | `inferno-one-reader-over-several-deltas-is-refused-handoff.md` | About 28 reviewers for one round of small corrections, where a few would do. | a-scan-finds-what-ships, mail 49, and the journal of 2026-12-26T05:15:47Z |
| 0ez | A path granted for one item of a joined dispatch counts for that item, where now one line of a journey makes every item of the dispatch owe the real-app prove | `inferno-grant-on-a-joined-dispatch-owes-every-item-a-prove-handoff.md` | Not counted. 13 items owed a walk of the real app for one line of one of them. | a-scan-finds-what-ships, mail 50, dispatch `8a455367` |
| 0fa | A joint `verify-item` proves the items whose checks run here first, where now they wait in the machine's queue for the few that need it | `inferno-verify-item-holds-ready-proofs-behind-the-queue-handoff.md` | 13 minutes, stopped by hand at place 11 of the queue. Left alone it is the whole queue, for nine items that need no machine. | a-scan-finds-what-ships, mail 50, 2026-12-26 |
| 0fb | One printed call and one copy serve a round of small deltas over many items, where now each item makes two copies of the whole tree. Stands on 0ey | `inferno-each-review-makes-two-whole-copies-handoff.md` | No hours. 30 copies and about 29 GB for one round, on a disk with 45 GB free and seven sessions. | a-scan-finds-what-ships, mail 48; a copy measured on Delta, 2026-12-26T10:20Z |
| 0fc | A hook in a test of the push script commits under a name of its own, where now the suite is red on a machine without a git identity (AI-DLC Turbo) | `inferno-push-test-hook-has-no-identity-handoff.md` | One whole run of the suite on a test machine, 13 minutes on four cores. | Omega, 2026-12-24; Alpha, 2026-12-26T10:24Z |

## Seen while building, not built

They have no handoff yet, so they are not to be built.

- An `ownership.editable` entry whose own name holds a character of two code units, such as an emoji, covers nothing, in the scheduler as in `verify-item`.
- An item review recorded without a noted print, whose `read:` line names an end this clone does not hold at all, as in a fresh clone of a rewritten branch, still records at HEAD.
- A wrapper of a host's own around a test, whose title is no literal and whose body is passed by name, as in `smoke(TITLE, ship)`, is read as no test, so a skip on a line of its own there goes unseen.
- A fast forward of the primary checkout whose git is killed in its post-merge hook leaves no `MERGE_HEAD`: ship puts the edits back and still says that nothing was merged there. Read, not run.

## Found by a cold review of `12ef5060..fc6d91b7`, not met by a host

Rows 0fd and 0fe came out of this review too. The rest was read on 2026-12-26, each run twice on both versions. The first three let through what `12ef5060` stops, in shapes no host has. They have no handoff, so they are not to be built until a host meets one.

- `run-test-changes.cjs`, the rewording of a skipped test: it takes the title or the body of a live test that goes, spelled so that the reader does not see they are one, such as an escaped letter, a title joined with `+`, a body that stood in a helper const, or a live test in a `.svelte` or `.vue` file. It is listed as `already off` with both lines, and stops nothing.
- `run-test-changes.cjs:126-160`: `fit(` or `cond && t.skip()` on the line on which a guarded call that began above ends is a `guard`.
- `run-test-changes.cjs:126-160`: two groups hold a test of one title, and the guard goes from the one to the other, whose body changes too. Nothing is said. `12ef5060` says it only when the guard stood on a line of its own, and misses it on one line as well.
- `run-test-changes.cjs:407`: a new row of a table under a literal skip, `skip: true` or a reason, is a `guard`, where the same new test by itself is a switch-off. `12ef5060` stops it when the loop reads `one.skip` and says nothing when it reads `{ skip }`.
- `run-test-bodies.cjs:138-142`: taking the guard off a group stops an item on an untouched test in it that has a guard of its own, and so does a new name for a group that is guarded through a const.
- The reader takes more than ten seconds longer than `12ef5060` only on very large changes: 930 files went from 3.4 s to 13.1 s, 737 files with one fold from 5.4 s to 29 s. One made-up line of 300 KB with 10,000 regular expressions took 104 s, and five real minified libraries at most 1.3 s.
- `run-owned.cjs:132`: an `ownership.editable` entry that names a folder with brackets and a hyphen, `src/routes/[user-id]/`, covers nothing below it, and no check says so. Another item may own a file in it at the same time. `src/routes/[user-id]/**` works, and `accept-dispatch` refuses the file as outside later on.
- `run-plan-lint-lists.cjs:100-101, 130-132`: a criterion that lists what a fixture or an older release holds, said in the clause before the command (`The fixture holds one page: ...`), is stopped as a list of this tree.
- `run-plan-lint-lists.cjs:174, 214`: a printed path with a bracket over a slash, or a later item that owns `../x.ts` beside any printed list, stops `plan-lint` and `frontier` with an ownership error that names no item.
- `run-dirt.cjs:114-117, 164-173`: a fold gives up a merge that did hold something when a `pre-merge-commit` hook stages every file the merge brings again and then refuses. No byte is lost, but what the base brought then stands staged as an edit.
- `run-dirt.cjs:164-173`: `MERGE_HEAD` is not read again right before `git merge --quit`, so another git merge in the same tree that ends in a conflict inside those few calls loses its second parent. It took a stopped process to make it happen, 0 of 116 runs without.

## What holds for a new row

- **The handoff is the specification.** Its fix points, its red test and what must not change go into the work item. A diff printed in a handoff was tried on a scratch copy unless the file says it was only read, and it may need a refit after the groups before it.
- **The flow's own suite never ran on these diffs.** Tests a handoff names as turning red were found by reading. A test that turns red and is not named there is a finding, not a pin to loosen.
- **A path of another repository is evidence.** Files under `integration/`, `docs/` or `scripts/integration-*` belong to the first host. Nothing is built there and nothing is looked for here.
- **An "Open choice" is no question to the owner.** Build what the file advises. What was decided stands under "Decided" in the file.
- **No fix may make a check catch less than its handoff says.** The rows that do take something away name what still catches it, and the item's test proves that.
- **The word ceilings are full.** A text that grows gives up as many words elsewhere, and only what cannot be cut raises a ceiling.
- **No Codex.** The owner uses that host no longer. No row changes a Codex text, adds a Codex test or measures on it, and a new handoff has no Codex half. The Codex files that stand here stay as they are, and a test that already reads them stays green.
