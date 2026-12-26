# INFERNO: what to build next

Nine rows are open, 0em to 0eu. 0ei to 0el are built, and `CHANGELOG.md` says what each change does. Their handoffs and their table are in history: `git show 754d1127:inferno-build-next.md`.

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

A new finding from a host gets one handoff file of its own and one row in this file, on the branch `inferno-improvement`. The next free row is 0ev.

The list as it stood before it was emptied is in history: `git show 5af9a2a1:inferno-build-next.md`. It names the commit of every built row, what a host sees after the install (sections 1i to 1k), the candidates that were seen and not built (section 2), what is measured on the first host (section 4) and what was put off, with the reason (section 5).

## BUILD NOW: the rows from 0em on

**0er and 0es come first.** They mend 0ek and 0el, and the first host installs no version that holds those two before they stand: 0ek lets a test that runs be muted unseen.

The first host met 0em to 0eq on 2026-12-25, most of them in the first run of the tip's own suite on git 2.43. A cold review of the four built rows found 0er to 0et on 2026-12-26. 0et stands on the diff of 0er. The others touch different files, so they can be built side by side. The host holds 0em and 0eo as edits of installed files until the build that carries them. A host's next finding arrives here as a row.

| Row | What | Handoff | Hours on the first host | Counted by |
| --- | --- | --- | --- | --- |
| 0em | A tree that an earlier merge wrote is handed to `git merge-tree` as a commit, so with git 2.43 a run that folded two landings is no longer asked for what they answered | `inferno-bare-tree-merge-on-old-git-handoff.md` | One red whole run, 67 minutes on the machine after four hours in its queue, shared with 0en and 0eo. The false demand itself was not met in a run, only in the test. | Omega, 2026-12-25 22:33:56Z, and both git versions by hand |
| 0en | A fold that git could not write leaves no merge open, where git 2.43 leaves an empty one and the commit that git and the flow then ask for drops what the base changed | `inferno-failed-fold-leaves-an-empty-merge-open-handoff.md` | None yet: none of the host's 2,263 merges lost anything by it. What it can cost is another session's landed work, with no conflict that shows it. | The test on the tip, red for `ship` and `gate`, Alpha, 2026-12-25 23:15Z |
| 0eo | A fixture's fake value no longer stands as one long literal under a name with "secret" in it, which stops a host's own sweep for secrets | `inferno-fixture-literal-under-a-secret-name-handoff.md` | Part of the same red run. The sweep is the first command of the host's `integrate`. | Omega, 2026-12-25 21:29Z |
| 0ep | A bare `archive-intent --sweep` names the intents it leaves alone, and in the tree of a closed intent it is refused with the call that names that intent, where it now says "nothing to archive" and exits 0 | `inferno-bare-sweep-leaves-its-own-intent-unsaid-handoff.md` | Two minutes and one commit whose title is false, on the branch a ship waited for. | first-sale, mail 33, 2026-12-25T23:25:08Z |
| 0eq | The scripts read a tree's branch and its common git folder from the tree's own files, where each path question now starts a git process for both, more than half of all git a call starts | `inferno-each-path-question-starts-two-git-processes-handoff.md` | 30 minutes of the red whole run, cut at the host's cap, and about 40 to 60 minutes of one machine for each version it installs, since the suite only fits as four commands there. | Omega, 2026-12-25 22:33Z; git counted on Alpha, 23:50Z |
| 0er | An added skip is a rewording only when the whole call is the same code but for its title and its reason, where now a skip that mutes a test which ran passes `verify-item` when its words fit a skip of the base | `inferno-reworded-skip-mutes-a-running-test-handoff.md` | None: the host left the version that holds 0ek out. It keeps 0ei to 0el waiting there. | Three toy repositories, exit 2 at `12ef5060` and exit 0 at `c5b8a649`, 2026-12-26 |
| 0es | plan-lint ends a list at the first words that are no list, where a file named later in a sound criterion now stops the plan, and it names the item whose `editable` path it cannot read | `inferno-list-reading-stops-a-sound-plan-handoff.md` | None, as for 0er. | `plan-lint` and `frontier` on the flow's plan fixture, 2026-12-26 |
| 0et | A test muted by an option on a line below its call is switched off, where no version sees it | `inferno-skip-on-its-own-line-is-unseen-handoff.md` | None: the host has no test muted this way. | `node --test` 1 before and 0 after, with an empty `switched_off`, 2026-12-26 |
| 0eu | A mutate batch opens a host session only from the number of breaks the host names, where now one break opens one and waits behind every long run | `inferno-one-break-opens-a-whole-session-handoff.md` | 1.1 h for one record, and the same for every small record until the host found a way round. | what-the-maker-types, mail 8, 2026-12-26 |

## Seen while building, not built

They have no handoff yet, so they are not to be built.

- An `ownership.editable` entry whose own name holds a character of two code units, such as an emoji, covers nothing, in the scheduler as in `verify-item`.
- An item review recorded without a noted print, whose `read:` line names an end this clone does not hold at all, as in a fresh clone of a rewritten branch, still records at HEAD.
- A live test deleted from one file and put under a new title exactly where a skipped test stood in another reads as a rename of the skipped one. Only the two lines in the reviewer's dispatch show it. This one is part of 0er now.

## What holds for a new row

- **The handoff is the specification.** Its fix points, its red test and what must not change go into the work item. A diff printed in a handoff was tried on a scratch copy unless the file says it was only read, and it may need a refit after the groups before it.
- **The flow's own suite never ran on these diffs.** Tests a handoff names as turning red were found by reading. A test that turns red and is not named there is a finding, not a pin to loosen.
- **A path of another repository is evidence.** Files under `integration/`, `docs/` or `scripts/integration-*` belong to the first host. Nothing is built there and nothing is looked for here.
- **An "Open choice" is no question to the owner.** Build what the file advises. What was decided stands under "Decided" in the file.
- **No fix may make a check catch less than its handoff says.** The rows that do take something away name what still catches it, and the item's test proves that.
- **The word ceilings are full.** A text that grows gives up as many words elsewhere, and only what cannot be cut raises a ceiling.
- **No Codex.** The owner uses that host no longer. No row changes a Codex text, adds a Codex test or measures on it, and a new handoff has no Codex half. The Codex files that stand here stay as they are, and a test that already reads them stays green.
