# Handoff: the record takes a review round from a reviewer an earlier round of the intent already used, so a resumed reviewer's delta reads as a cold review

Row 0ct. Met by the first host's flow evaluation of 2026-12-07 over four sessions of 2026-12-02 to 12-04, on the build at `a8873ebb`, which the tip holds unchanged, and read in the code of the tip.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Host paths are under `/home/ruben/.local/share/skoft-agents/Skoft_CRA/` on Alpha.

## What is wrong

1. **The rule has a name and no guard.** Every review is a fresh dispatch (`S/run-review.cjs:50`, the header of `S/run-review-warm.test.cjs`): a resumed reviewer carries every round's context into the next one, a fresh one reads the fix and nothing else. The dispatch prints a fresh spawn and never `resume`.
2. **The record keeps the id and compares it with nothing.** It writes the reviewer's id as the last line of each file it signs: the contract file `reviews/<item>.yaml` from `--reviewer` (`S/run-review-file.cjs:76-78`) and the quality file `reviews/quality/<item>.yaml` from `--quality-reviewer` (`S/run-review-quality.cjs:49-51`), committed with `state.yaml` in one commit (`S/run-review.cjs:245-253`). The intent record writes it into `review.yaml` and commits that file (`S/run-intent-review.cjs:141`, `:150-152`). The id is only checked for its shape (`S/run-review-file.cjs:84-88`, `S/run-review-quality.cjs:218-223`). "The intent review never names an item's reviewer" holds for the dispatch's text alone (`S/run-review-warm.test.cjs:143`, `:162`).
3. **So a warm round reads as a cold one.** An orchestrator that sends a delta's range to the last round's reviewer in a message, or an item to the thread that reviewed its sibling, gets a record no different from a fresh reviewer's.

## Evidence

- **32 warm assignments in four sessions.** The host's flow evaluation counted, over the orchestrators' transcripts of 2026-12-02 to 12-04, every message that gave an existing reviewer thread a new range, finding or item to review: Settings 2 and Motion 12 (Delta), Declaration 16 and Inventory 2 (Alpha), 18 to a contract reviewer and 14 to a quality reviewer, beside 41 fresh delta spawns. Addenda and a reviewer's repair of its own file are left out. Run again on Alpha on 2026-12-07 at about 12:40Z with `tech-lead/flow-eval-20261207/astra-review/work/dispatches.py`, the same counts. Both reviews of the evaluation agree (`astra-review/review.md` section 12, `opus-review/review.md` lines 91 to 93 and 181), and both note that a check against the previous round alone lets a session alternate between old threads.
- **The records carry the reused ids.** Read on Alpha on 2026-12-07 at about 12:50Z over all refs, the Delta run branches fetched for it: the four intents hold 146 records. 29 item records carry an id an earlier record of the same item carries (Settings 2, Motion 12, Declaration 13, Inventory 2). 2 carry another item's ids: Declaration's `18bd293d2` (2026-12-03 11:44Z) recorded its item 4 under the two ids of item 3. 2 of Declaration's 4 intent rounds carry the previous intent round's id (`37976f97c` at 12:48Z, `aab588fce1716c076`; `10ab0d389` at 19:51Z, `aa190b9a217056215`, both 2026-12-03).
- **One example.** Settings, item `sts-every-panel-stands-on-sections-and-rows-with-no-box`: record `e080fa824` at 2026-12-02 20:46:42Z, stamp `9a92d2e36`, reviewers `ab7637bf6ee33c973` and `a3a53c8eb32a594be`. At 20:47:12Z and 20:47:14Z the orchestrator asked both to examine `9a92d2e36..e080fa824` for a finding neither had written. Record `9a93910f7` at 20:48:12Z carries the same two ids. Motion's screen-crossing item carries one pair of ids, `a708543e747b36566` and `af1d38b774573d760`, in three records, `e5791c179`, `53193eb82` and `6a0779e80` (2026-12-03 14:35Z, 15:33Z, 19:34Z).
- **What the fix below would have refused.** The records of 30 of the 32 messages: 26 by the same item's ids, 2 by another item's, 2 intent rounds. The other 2 (Motion's transitions item, 2026-12-03 07:09:43Z and 07:09:50Z) went to reviewers whose first round was never recorded: its findings went to the builder at 06:32Z, and its record was refused at 07:09:06Z for a mutant on a comment line. Two later messages to the same pair (07:59:25Z, 07:59:27Z), outside the 32, end in record `8989b84d7` at 07:59:47Z, which the fix refuses.
- **What it costs.** Ruben refused warm re-review before. The money is small, about 3.44 USD over the window (`astra-review/review.md` section 12); the cost is the proof, a round that reads its own earlier verdict. Four contract threads compacted inside a warm delta (`findings/reviewers.md` line 84).

## How to fix

1. **The record refuses an id an earlier round used.** Before it writes (`S/run-review.cjs:245`), the item record reads every id the intent's recorded rounds carried: the `+reviewer:` lines of `git log HEAD -p --format= -- .specs-inferno/intents/<i>/reviews .specs-inferno/intents/<i>/review.yaml` (0.06 s on Alpha over Declaration's 52 records). A `--reviewer` or `--quality-reviewer` in that set refuses with `WARM_REVIEWER`, names the record that carried it, and prints the fresh dispatch to run. The intent record (`S/run-intent-review.cjs:141`) checks the same set, so an intent round takes neither an item's reviewer nor an earlier intent round's. The set is the intent's and not the item's, since two of the 32 went to a sibling's reviewer.
2. **The same round keeps its id.** Every refusal throws before the record stamps an id or commits (`S/run-review.cjs:223-236`, `:313-317`, `S/run-mutant-runs.cjs:209-219`), and `lensesWaiting` returns 3 with nothing recorded (`S/run-review-quality.cjs:190-215`), so a reviewer that mends its own refused file is no earlier round and passes. Two paths record a recorded round again: a file the gate or ship sent back (`S/run-review-file.cjs:102-106`, recorded again at `S/run-review.cjs:247-249` and `S/run-intent-review.cjs:146-147`), and the intent's `--rerun survivors` (`S/run-intent-review.cjs:169-181`, which reuses the id at `:176`). Both keep their id when it is the one the lens file at HEAD carries and no new round's range was noted since: a delta always passes `owed`, which notes one (`S/run-review.cjs:117`), and a sent-back file reaches the record with none (`:332`, the last record cleared the note at `:254`). The intent record has no such note to clear. There "no new round" means that the note's `after` is not the commit of the review on record at HEAD (`S/run-intent-read.cjs:45-52`).
3. **Every round is recorded before its findings go out.** The record can only compare recorded rounds. Under row 0by's order each round is recorded before the next, so its id is in the set. A round whose findings reach a builder before its record leaves no id, as the two misses above show.
4. **The texts.** Both reviewer texts and the orchestrator's review step say that a reviewer thread gets back its own refused file and nothing else: no new range, finding or item.

Tests, in `S/run-review-warm.test.cjs` unless named:

- Beside "a review owed after a recorded one is a fresh dispatch" (`:82-106`): the delta file recorded with `rev-a1`, the first round's id, refuses with `WARM_REVIEWER` and records nothing, and `rev-a2` records as it does now (`:103`). A quality id equal to an earlier contract id refuses. A second item recorded under the first item's id refuses.
- Beside the intent cases (`:148-168`, with `intentStarted("rev-item")`, `:125-136`): an intent round recorded as `rev-item` refuses, and a second intent round under the first's id refuses.
- A record refused for its file (`BAD_REVIEW`), then the same id with the file mended, records.
- Beside `S/run-review-file-sent-back.test.cjs:20`: the sent-back file recorded again under its own id passes, where `:24` now uses `rev-2`. Beside `S/run-review-mutants-retest.test.cjs:115`: `--rerun survivors` keeps `rev-1` (`:133`).

The shared fixture turns many tests red first. `host().review` in `S/run-review-quality-fixture.cjs:77` records every round as `rev-1` and `rev-q`, and `S/run-review-settle.test.cjs` has a helper of its own that does the same. Both hand out a new id per recorded round, and a test that needs an old id passes it itself.

The orchestrator's text has 249 words left under its ceiling, shared by every row that adds to it. The Codex orchestrator has 4, so there the sentence replaces words (`src/__tests__/unit/inferno/text-budget.test.ts`).

**Neighbours.** Build it after row 0bh. Until 0bh is built its workaround sends the same reviewers a second time, which this row refuses. The first script of row 0cx records two rounds under one id and needs a second one then. Row 0by's order records every round before its findings go out, which point 3 rests on.

## Which part is the flow and which the host

The record's check and the texts are the flow's. The host's interim order for row 0by sends a journey item's first round to its builder before that round's record, which is why two of the 32 left no id; that order is the host's and ends with row 0by's install.

## Until it is built

Every review round, item or intent, a delta and a round after a fold among them, is a fresh spawn of its reviewer agent. A reviewer thread gets back only its own refused file, never a new range, finding or item.
