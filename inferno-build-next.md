# INFERNO: what to build next

Three rows are open, 0er to 0et. 0ei to 0eq are built, and `CHANGELOG.md` says what each change does. Their handoffs and their table are in history: `git show 8cecacb5:inferno-build-next.md`.

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

A new finding from a host gets one handoff file of its own and one row in this file, on the branch `inferno-improvement`. The next free row is 0eu.

The list as it stood before it was emptied is in history: `git show 5af9a2a1:inferno-build-next.md`. It names the commit of every built row, what a host sees after the install (sections 1i to 1k), the candidates that were seen and not built (section 2), what is measured on the first host (section 4) and what was put off, with the reason (section 5).

## BUILD NOW: the rows from 0er on

**0er and 0es come first.** They mend 0ek and 0el, and the first host installs no version that holds those two before they stand: 0ek lets a test that runs be muted unseen.

A cold review of 0ei to 0el found them on 2026-12-26. 0et stands on the diff of 0er. A host's next finding arrives here as a row.

| Row | What | Handoff | Hours on the first host | Counted by |
| --- | --- | --- | --- | --- |
| 0er | An added skip is a rewording only when the whole call is the same code but for its title and its reason, where now a skip that mutes a test which ran passes `verify-item` when its words fit a skip of the base | `inferno-reworded-skip-mutes-a-running-test-handoff.md` | None: the host left the version that holds 0ek out. It keeps 0ei to 0el waiting there. | Three toy repositories, exit 2 at `12ef5060` and exit 0 at `c5b8a649`, 2026-12-26 |
| 0es | plan-lint ends a list at the first words that are no list, where a file named later in a sound criterion now stops the plan, and it names the item whose `editable` path it cannot read | `inferno-list-reading-stops-a-sound-plan-handoff.md` | None, as for 0er. | `plan-lint` and `frontier` on the flow's plan fixture, 2026-12-26 |
| 0et | A test muted by an option on a line below its call is switched off, where no version sees it | `inferno-skip-on-its-own-line-is-unseen-handoff.md` | None: the host has no test muted this way. | `node --test` 1 before and 0 after, with an empty `switched_off`, 2026-12-26 |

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
