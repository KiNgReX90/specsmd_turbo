# INFERNO: what to build next

Nothing is open here. The last rows, 0ei to 0fe, are built, and `CHANGELOG.md` says what each change does. Their handoffs and their tables are in history: `git show 130b5b65:inferno-build-next.md` for 0ei to 0eu, `git show f26fca03:inferno-build-next.md` for 0ev to 0fe.

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

A new finding from a host gets one handoff file of its own and one row in this file, on the branch `inferno-improvement`. The next free row is 0ff.

The list as it stood before it was emptied is in history: `git show 5af9a2a1:inferno-build-next.md`. It names the commit of every built row, what a host sees after the install (sections 1i to 1k), the candidates that were seen and not built (section 2), what is measured on the first host (section 4) and what was put off, with the reason (section 5).

## Seen while building, not built

They have no handoff yet, so they are not to be built.

- An `ownership.editable` entry whose own name holds a character of two code units, such as an emoji, covers nothing, in the scheduler as in `verify-item`.
- An item review recorded without a noted print, whose `read:` line names an end this clone does not hold at all, as in a fresh clone of a rewritten branch, still records at HEAD.
- A wrapper of a host's own around a test, whose title is no literal and whose body is passed by name, as in `smoke(TITLE, ship)`, is read as no test, so a skip on a line of its own there goes unseen.
- A row of a table that stands in a file of cases, as `web/phone-cases.js` or a JSON file, and a test that a function in another file runs, are not seen to go: one that goes there and comes back muted, beside a new `skipIf` const or as a new skipped row, passes. For a new skipped row out of `web/phone-cases.js` it was run: `12ef5060` stops it, `fc6d91b7` does not.
- A row that stands in its list still and runs no more, by a `continue` or a `.filter(` the item put in the loop, or that goes from a list a function of the file gives, is not seen to go either. `12ef5060` stops the new `skipIf` const beside it, `fc6d91b7` does not.
- Beside a new `skipIf` const `verify-item` refuses three sound edits, as `12ef5060` does and `fc6d91b7` does not: another value in a row whose title the file does not show (`${UNIT} pays ${name}`, `name.toUpperCase()`, `'pays ' + name`, an `each` whose title names no value), rows that move to a file that is no test file, and rows that move to a const each.
- A file whose own name holds a double quote, a backslash or a tab is still left out of an item's diff by `verify-item`, so a test switched off in it goes unseen.
- A fast forward of the primary checkout whose git is killed in its post-merge hook leaves no `MERGE_HEAD`: ship puts the edits back and still says that nothing was merged there. Read, not run.
- A live test that becomes a skipped row of a table goes unseen where the loop hands the test its options by a spread, as in `({ name, input, ...rest }) => test(name, rest, ...)`. `12ef5060` and `fc6d91b7` say nothing of it either.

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
