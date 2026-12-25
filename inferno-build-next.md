# INFERNO: what to build next

Eight rows are open, 0ei to 0ep. Everything built up to 0.1.85 is on `main`, and `CHANGELOG.md` says what each change does.

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

A new finding from a host gets one handoff file of its own and one row in this file, on the branch `inferno-improvement`. The next free row is 0eq.

The list as it stood before it was emptied is in history: `git show 5af9a2a1:inferno-build-next.md`. It names the commit of every built row, what a host sees after the install (sections 1i to 1k), the candidates that were seen and not built (section 2), what is measured on the first host (section 4) and what was put off, with the reason (section 5).

## BUILD NOW: the rows from 0ei on

The first host met them on 2026-12-24 and 2026-12-25, and each fix was tried on a scratch copy of `12ef5060`. They touch different files, so they can be built side by side, as group 15. 0em to 0eo came from the first run of the tip's own suite on git 2.43, and the host holds 0em and 0eo as edits of installed files until the build that carries them. Every row before them is built and on `main`. A host's next finding arrives here as a row.

| Row | What | Handoff | Hours on the first host | Counted by |
| --- | --- | --- | --- | --- |
| 0ei | A review recorded without a noted print is stamped at the end of the range its own file names under `read`, so the next review call owes the commits after it, and at HEAD only where no file names one | `inferno-record-without-a-print-stamps-head-handoff.md` | None in hours. 19 of 69 recorded item reviews are stamped later than their reviewer read, and one of them covers 11 changed lines that no item review read. | `review_commit` against the `read:` line on five run branches, 2026-12-25 17:50Z |
| 0ej | `verify-item` reads a fold's ranges once per fold, a blob once and an ownership entry once, so a joint proof over a long intent starts its first check in seconds and not after three minutes | `inferno-attribution-asks-git-once-per-file-handoff.md` | Three minutes in each joint `verify-item` of a long run, against 27 s with the scripts before the round, and 42 s in each call that reads an item's proof. With the tried change 74 s and 10 s. Calls a day were not counted. | Three replays on the live run with 23 dispatch records, Delta, 2026-12-25 17:55Z to 18:14Z |
| 0ek | An item that rewords the title or the reason of a test the base already skips lists that line as a guard for its reviewer, so its proof passes, where it now voids the proof and stops the record and the landing | `inferno-renamed-skipped-test-reads-as-switched-off-handoff.md` | One red proof read by hand after a walk of 19,513 s. On the tip that red would have stopped the record of the item. | Title bar, mail 45, 2026-12-24T23:58:44Z |
| 0el | plan-lint names a criterion that lists, as what its command prints, a file that a later item of the intent may edit, since it is false on the tree that ships | `inferno-criterion-lists-what-a-later-item-edits-handoff.md` | One criterion amended after the intent review had read it. The rule finds that one in its plan and none in the 29 intents open today. | Title bar, mail 66, 2026-12-25T12:41:38Z |
| 0em | A tree that an earlier merge wrote is handed to `git merge-tree` as a commit, so with git 2.43 a run that folded two landings is no longer asked for what they answered | `inferno-bare-tree-merge-on-old-git-handoff.md` | One red whole run, 67 minutes on the machine after four hours in its queue, shared with 0en and 0eo. The false demand itself was not met in a run, only in the test. | Omega, 2026-12-25 22:33:56Z, and both git versions by hand |
| 0en | A fold that git could not write leaves no merge open, where git 2.43 leaves an empty one and the commit that git and the flow then ask for drops what the base changed | `inferno-failed-fold-leaves-an-empty-merge-open-handoff.md` | None yet: none of the host's 2,263 merges lost anything by it. What it can cost is another session's landed work, with no conflict that shows it. | The test on the tip, red for `ship` and `gate`, Alpha, 2026-12-25 23:15Z |
| 0eo | A fixture's fake value no longer stands as one long literal under a name with "secret" in it, which stops a host's own sweep for secrets | `inferno-fixture-literal-under-a-secret-name-handoff.md` | Part of the same red run. The sweep is the first command of the host's `integrate`. | Omega, 2026-12-25 21:29Z |
| 0ep | A bare `archive-intent --sweep` names the intents it leaves alone, and in the tree of a closed intent it is refused with the call that names that intent, where it now says "nothing to archive" and exits 0 | `inferno-bare-sweep-leaves-its-own-intent-unsaid-handoff.md` | Two minutes and one commit whose title is false, on the branch a ship waited for. | first-sale, mail 33, 2026-12-25T23:25:08Z |

What holds for a new row:

- **The handoff is the specification.** Its fix points, its red test and what must not change go into the work item. A diff printed in a handoff was tried on a scratch copy unless the file says it was only read, and it may need a refit after the groups before it.
- **The flow's own suite never ran on these diffs.** Tests a handoff names as turning red were found by reading. A test that turns red and is not named there is a finding, not a pin to loosen.
- **A path of another repository is evidence.** Files under `integration/`, `docs/` or `scripts/integration-*` belong to the first host. Nothing is built there and nothing is looked for here.
- **An "Open choice" is no question to the owner.** Build what the file advises. What was decided stands under "Decided" in the file.
- **No fix may make a check catch less than its handoff says.** The rows that do take something away name what still catches it, and the item's test proves that.
- **The word ceilings are full.** A text that grows gives up as many words elsewhere, and only what cannot be cut raises a ceiling.
- **No Codex.** The owner uses that host no longer. No row changes a Codex text, adds a Codex test or measures on it, and a new handoff has no Codex half. The Codex files that stand here stay as they are, and a test that already reads them stays green.
