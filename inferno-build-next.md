# INFERNO: what to build next

Nothing is open here. The last rows, 0ei to 0et, are built, and `CHANGELOG.md` says what each change does. Their handoffs and their table are in history: `git show 8cecacb5:inferno-build-next.md`.

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

A new finding from a host gets one handoff file of its own and one row in this file, on the branch `inferno-improvement`. The next free row is 0eu.

The list as it stood before it was emptied is in history: `git show 5af9a2a1:inferno-build-next.md`. It names the commit of every built row, what a host sees after the install (sections 1i to 1k), the candidates that were seen and not built (section 2), what is measured on the first host (section 4) and what was put off, with the reason (section 5).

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
