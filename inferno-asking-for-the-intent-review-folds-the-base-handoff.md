# Handoff: asking for the intent review merges the base into the branch, also when it prints no dispatch

Row 0gd, at main `9a4f7c39`, here the tip. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

`run.cjs review --tree <tree>` without `--item` prints the reviewer's dispatch, and it is also the call that says how the intent review stands. On a tree with no unrecorded review file it first runs `gate.foldBase(tree, base)` (`S/run-intent-review.cjs:287`). When the base has moved, that merges the base into the branch, and the call says so afterwards: `folded main into ...`. The line stands before every answer the call can give, so each of them folds:

| Asked after one commit on the base | Answer | The branch |
| --- | --- | --- |
| The first print | The dispatch | Has a merge commit more |
| The scan is still owed | `the scan of alpha is owed`, no dispatch | Has a merge commit more |
| The review is recorded clean, `review.outside: ["**"]`, the commit touches no file of the intent | `clean for the current tree` | Has a merge commit more, and a finalize command that was green is owed again |
| The same without `review.outside` | The clean review is owed again | Has a merge commit more |

Nothing says this to a session before it asks. The header of the script does. The text an orchestrator reads names the gate as the step that folds, and this call only as "the intent's cold review" (`agent.md`, "Finalize and ship", step 1).

The fold also works against the step it follows. That text starts `gate --detach --early` first, which folds and stands a tree beside at that commit. When the base moves between the two calls, the print folds a second time. The early checks then prove one commit while the reviewer reads another, and the gate runs again whatever the second fold reached.

## Evidence

The first host, 28 December 2026, 15:26Z, intent an-import-says-what-it-replaced. Its branch stood on a head whose copies were being walked for the ship, and main was to come in once, at a word. The session asked for the print and read `folded main into ...` as its first line. It had pushed nothing, and the landing it waited for was minutes away, so the merge stayed for one round of mail. Pushed in any other hour, it would have made every walk owed again that main's commits reach.

The journals of that host's two machines, 16 to 28 December: of about 130 answers of this call, three folded main, on 23 December 20:41Z, 28 December 04:31Z and 28 December 15:26Z. It is rare, so a session does not expect it.

The table was measured at the tip on the suite's own fixture (`S/review-fixture.cjs`).

## How to fix

**1. Asking folds nothing.** In `reviewIntent`, behind the part for an unrecorded file:

- The scan that is owed and a review that is current are answered on the head as it stands, and so is `--rerun survivors`. When the base has moved, one line says so: `main has moved by 12 commits; the gate folds it`.
- A dispatch that is owed while the base has moved is not printed. Exit 3, `owed: "fold"`, with how many commits the base moved, how many files of the intent they change, and two calls. `run.cjs review --tree <tree> --fold` folds as the call does now and prints. `run.cjs review --tree <tree> --base <merge base>` prints for the head as it stands, which works today. The choice hangs on the number of files: with none, the read outlives the gate's fold under `review.outside`, and with some it owes a delta after it.
- A `--base` the call names keeps its fold. The caller said what to take in, and a stacked intent needs it.

`foldBase` holds the question already, `refs.some(moves)` (`S/run-gate.cjs:95`). It becomes a function of its own, which fetches and returns the refs that HEAD does not hold, for `foldBase` and for the review.

Decided: a refusal and not a print that goes on without the fold. It costs one more call in three of 130, and a print that goes on would send a reader to a head that the gate changes under it.

**2. The merge base is no base to name again.** A dispatch printed with `--base <merge base>` names that `--base` in its record call. A record made with it names the gate with it too, and that gate folds nothing: on the fixture it ends green on a branch that lacks main's commit. `readFrom` (`S/run-intent-review.cjs`) already keeps no `base_commit` for a commit the intent's own base holds. The same answer leaves that `--base` out of the calls the print and the record name.

**No agent text grows.** The refusal carries both calls.

**Tests.** With the fold taken out of line 287, the 23 suites that print this review and move a base were run at the tip. Eight cases turn red. Five are about the intent's own base and change with point 1:

- `S/run-intent-review.test.cjs`: "review folds the base in before it dispatches" and "the intent dispatch names each integrate command green on its tree, and after a fold not the one whose scope moved" pass `--fold`.
- `S/run-intent-fold.test.cjs`: "with review.outside ** a delta dispatch after a fold that touched no file of the intent says to read none of the base" passes `--fold`.
- `S/run-mutant-tests.test.cjs`: "after a fold of the base that changed the test, the intent review's own mutant and an item's run again, once" passes `--fold`.
- `S/run-review-outside.test.cjs`: "run.cjs review records tree_outside" asks for a clean review on a moved base and reads `folded main into`. It reads the line of point 1 there, and `--fold` or the gate folds.

The other three name a `--base` that the branch does not hold, so they stay green as point 1 is written: two in `S/run-gate-base.test.cjs` ("a finding put aside keeps the commit the stacked review read from", "a review given a base names it in the record call, and a record that names none binds the base its dispatch was given") and one in `S/run-review-mutants-retest.test.cjs` ("a rerun of a review given a base keeps the commit of it the reviewer read from").

New cases pin that HEAD stands for each row of the table, that `green` answers the same before and after a clean review was asked for, that the refusal prints both calls and the number of files, and that no call after a print with the merge base names a `--base`.

**What a host does until then.** To print for the head as it stands: `run.cjs review --tree <tree> --base "$(git -C <tree> merge-base HEAD origin/main)"`. Its record and every later call go without that `--base`. Tried on the fixture with `review.outside: ["**"]` through a fix round, a delta, the record and the gate: HEAD stands until the gate folds main, and the review is still clean after it when main changed no file of the intent.

**Does any check run on less.** No. The gate folds as it does now and holds the review to the folded tree (`gateRefusal`).

No diff was tried for points 1 and 2.
