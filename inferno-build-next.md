# INFERNO: what to build next

Eight rows are open, 0ev to 0fc. 0ei to 0eu are built, and `CHANGELOG.md` says what each change does. Their handoffs and their table are in history: `git show 130b5b65:inferno-build-next.md`.

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

A new finding from a host gets one handoff file of its own and one row in this file, on the branch `inferno-improvement`. The next free row is 0fd.

The list as it stood before it was emptied is in history: `git show 5af9a2a1:inferno-build-next.md`. It names the commit of every built row, what a host sees after the install (sections 1i to 1k), the candidates that were seen and not built (section 2), what is measured on the first host (section 4) and what was put off, with the reason (section 5).

## BUILD NOW: the rows from 0ev on

Seven of the eight were met by sessions of the first host on 2026-12-26, on version `12ef5060`, and each was read again at `fc6d91b7`: none is cured there. 0fc is older. **0ev comes first:** it is the only one that stops a landing with no way round. 0fb stands on the diff of 0ey. The others touch different files, so they can be built side by side. 0ev to 0ez and 0fc hold a diff that was tried, 0fa and 0fb were only read.

| Row | What | Handoff | Hours on the first host | Counted by |
| --- | --- | --- | --- | --- |
| 0ev | A skip that the base itself holds on a test is no switch-off when an item puts that test back after a sibling took it out, where now it is void after a fold and the item has no clean record and no landing | `inferno-skip-the-base-holds-reads-as-switched-off-handoff.md` | Not counted. One item of an intent with 37 cannot land until it is built, and the only way round is another title. | real-app-tests, mail 132, 2026-12-26T09:37Z; replayed on its commits |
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

## What holds for a new row

- **The handoff is the specification.** Its fix points, its red test and what must not change go into the work item. A diff printed in a handoff was tried on a scratch copy unless the file says it was only read, and it may need a refit after the groups before it.
- **The flow's own suite never ran on these diffs.** Tests a handoff names as turning red were found by reading. A test that turns red and is not named there is a finding, not a pin to loosen.
- **A path of another repository is evidence.** Files under `integration/`, `docs/` or `scripts/integration-*` belong to the first host. Nothing is built there and nothing is looked for here.
- **An "Open choice" is no question to the owner.** Build what the file advises. What was decided stands under "Decided" in the file.
- **No fix may make a check catch less than its handoff says.** The rows that do take something away name what still catches it, and the item's test proves that.
- **The word ceilings are full.** A text that grows gives up as many words elsewhere, and only what cannot be cut raises a ceiling.
- **No Codex.** The owner uses that host no longer. No row changes a Codex text, adds a Codex test or measures on it, and a new handoff has no Codex half. The Codex files that stand here stay as they are, and a test that already reads them stays green.
