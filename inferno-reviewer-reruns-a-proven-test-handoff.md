# Handoff: a review dispatch names no proof of the suites integrate ran, so a reviewer runs tests again that a suite proved on the same commit, each through the host's test queue

Row 0cg. Named by the first host's harness decisions of 2026-12-01 as "to measure first", and measured on 2026-12-01 on Alpha, Delta and Omega, on the build installed there, `a8873ebb`. The tip holds the same `src/`.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Host paths are under `/home/ruben/.local/share/skoft-agents/Skoft_CRA/` on Alpha.

## What is wrong

1. **The reviewer's rule is right and has nothing to read.** The contract text says: "Read the `proof` of the item's checks and never rerun them; on one doubt, run one narrow test. [...] Without a `proof`, run each test narrowly: one file or test name." (`reviewer/agent.md:21`). The quality text runs "one narrow test only to settle a doubt" (`reviewer-quality/agent.md:31`).
2. **An item's proof holds no test on most items.** The dispatch names the proof verify-item wrote (`S/run-review.cjs:150`, `:172`). Its `commands` hold the item's own `finalize_check` and nothing else (`S/run-item-proof.cjs:380-396`). An item without one has a proof with no command (185 of the host's 201 open items, row 0as), so the reviewer runs each test itself. A dispatch with no proof at all goes out without the line and asks for the same: 47 of the 134 contract dispatches of an item counted below named none.
3. **The intent dispatch names no proof at all** (`S/run-intent-review.cjs:97-107`), though the integrate before it was green on that very tree. Each of its commands has its proof in the folder every tree of the repository shares (`S/run-proofs.cjs:150-158`), and the gate that follows the review reuses them (`:179-182`).
4. **On a host that sends its tests to shared machines each such run waits for a machine.** It waits behind the suites that prove the same test: under row 0bu's order integrate's checks of that commit hold the machine while the reviewers read.

## Evidence

- **Counted over 278 reviewer transcripts**, all that were last written from 2026-11-24T00:00Z on (Alpha 23, Delta 158, Omega 97), on 2026-12-01 at 23:2xZ with `inferno-manager/measure-20261202/reviewer-tests2.sh`. A test call is a Bash call that runs cargo, vitest, `node --test`, Playwright or a host check. The time is the call's wall time.

| Reviewer | Transcripts | Test calls | Wall time | Calls over 5 min |
| --- | --- | --- | --- | --- |
| contract, item | 134 | 493 | 34.7 h | 94, 31.4 h |
| contract, intent | 13 | 24 | 4.2 h | 7, 4.1 h |
| quality, item | 131 | 55 | 4.1 h | 15, 3.9 h |
| all | 278 | 572 | 43.0 h | 116, 39.4 h |

- **Almost none of it is testing.** 386 of these calls print the host wrapper's own run time. They took 35.3 h, and the runs inside them 1.9 h. The rest is the machine's queue and the sync.
- **They are single tests, as the text asks.** A first pass over the same transcripts (23:13Z) classed the calls: 13 ran a whole suite, 0.3 h in all. So the waste is not a suite run twice but one test at a time, each waiting for a machine, of suites that run whole on the same bytes.
- **One intent review, on the critical path.** `the-app-keeps-one-maintain-licence-and-says-when-its-term-ended`, Delta. Its last item integrated green at `46ac255c0` (2026-12-01T02:23:49Z), with `npm test` (267 s) and `cargo test` (504 s) among its commands. The two commits after it, `bd0ae72dd` and `266b7680e`, changed three files under `.specs-inferno/` and no scope. The intent reviewer (`aacc931047d7b8b79`, session `7f597985`) then ran `npx vitest run src/lib/settings/licence-panel-render.test.ts` at 02:29:45Z (1518 s, of which the run 5 s), `cargo test ... license::` at 02:55:05Z (2269 s, the run 2 s) and `npx vitest run` on two files at 03:35:04Z (1801 s, then 443 s more, then stopped with no verdict). 1 h 41 m of a review of 1 h 48 m, for tests that the run an hour before had proven on that tree.
- **The logs name what they ran**, so a reviewer can read what it would have run. Read on Delta in `integrate-20261201T074752Z` and `integrate-20261201T080139Z` of the checklist intent: vitest prints one line per file with its test count (688 file lines), `node --test` one line per test, cargo one line per test (6,487 `... ok` lines).
- **By commit, 30 of 53 reruns tested code a green integrate had walked (2026-12-07).** The host's flow evaluation of 2026-12-07 matched every reviewer test call of two Delta sessions of 2026-12-02 to 12-04 (Settings and Motion, on the build at `a8873ebb`) with an integrate run of the same session whose log printed that suite's pass, started from an hour before the reviewer's first round to ten minutes after the call: 53 calls, 9.0 h of wall time with each call capped at 2 h. Its second reviewer then compared the code commit each had tested. 30 calls, 4.0 h (44%), ran on the code that green integrate had walked: 15 (2.4 h) began after the suite's pass line, 15 (1.6 h) while that run still walked the suite. The other 23 (5.0 h) tested newer code than any green run and were no duplicates; a `green` line keyed to the tree, as in point 2, leaves them out. The two Alpha sessions of the same window had 58 matched calls, 4.1 h, not compared by commit. Source: `tech-lead/flow-eval-20261207/opus-review/review.md` lines 35 to 41 and `opus-review/work/sha_check.out`; the matching script and its rows are kept in `inferno-manager/measure-20261207/` (`q2.py`, `q2.json`, `integ.json`, `sha_check.out`).

These hours are an upper bound for what the row wins. Since 2026-11-26 the host's reviews run beside integrate's checks, and the host widens its light lane for one to five named test files (its change 8), which shortens the queue this waits in. The intent review runs beside nothing but row 0bd's early gate.

## How to fix

1. **A proof keeps its log.** `runCommand` writes the run's log path into the record it mints (`S/run-proofs.cjs:192`). `readProof` takes a record without one, as the released flow wrote it.
2. **Every review dispatch prints what is green on this tree.** For each command of `verification.integrate` whose scope the dispatch's range reaches (the selection of `S/run-integrate.cjs:253`) and whose proof at HEAD holds (`readProof(commandProof(...))`), one line: `  green <command> <log>`. It stands in the contract dispatch beside `proof` (`S/run-review.cjs:172`), in the quality dispatch beside `lint` (`S/run-review-quality.cjs:124-135`) and in the intent dispatch before `write` (`S/run-intent-review.cjs:106`), in the payload too. A proof with no log, or whose log is gone, prints no line. A dispatch printed while integrate's checks of that commit still run (row 0bu) prints none for those.
3. **The texts read it.** Both reviewer texts forbid a second run of a test that a `green` line's log shows, with two named exceptions. The words:

   "A `green` line names a command that passed on this very tree, with its log. Find the test there, by name, or by its file and count where the runner prints no names. Judge what it asserts by reading it, and do not run it again. One narrow run is left when the log does not show that it ran, or when its outcome rests on time, order, chance, the network or another process. Name that cause in the finding: a green rerun does not take it away."

   - **Contract text**, `agents/reviewer/agent.md:21` and its copy `commands/inferno-reviewer.md:23`: the words stand before "Without a `proof`". That sentence becomes "Without a `proof` or a `green` line that shows it, run each test narrowly: one file or test name."
   - **Quality text**, `agents/reviewer-quality/agent.md:31` and its copy `commands/inferno-reviewer-quality.md:31`: the words stand after "run one narrow test only to settle a doubt", which stays for a test no `green` line shows.
   - **Codex**, `src/flows/inferno/codex/skills/specsmd-inferno-reviewer/SKILL.md:12` and the same paragraph of `specsmd-inferno-reviewer-quality/SKILL.md`: both skills load the agent text itself, so the words reach them there. Each gets one sentence beside its "You judge and never fix": "Never rerun a test that a `green` line's log shows, but for the two cases the procedure names." The sentence "Never rerun the proof's checks or break a line yourself" stays as it is, since `inferno-flow.test.ts:233` pins it.

4. **What this lets through.** What a first review proposes as mutants still runs at the record. One test can pass unseen: one that is red now and then, has no mutant, sits in an unchanged scope and shows no cause on reading. How often a reviewer's rerun ever found one is not measured. The gate reads the same proof (`S/run-proofs.cjs:179-182`), so it does not catch it. Row 0dr catches the rest, since it runs each mutant's test once more unmutated at the record. So does any commit or fold that moves the scope, which runs the suite again.
5. **A reviewer reads the green lines again before it runs a test.** Under row 0bu a review runs beside integrate, so a suite can pass after the dispatch printed, and point 2 alone reaches only a suite that passed before it. `run.cjs review --item <id> --green --tree <path>`, and `review --green --tree <path>` for the intent, prints the dispatch's `green` lines as they stand at that moment and nothing else: no dispatch, no record, no fold. Both texts, beside point 3's sentences: "Before you run a test, print the green lines again. A suite that integrate still walks on this commit is read in its log once its line is there." The call is answered before `review` looks for an interrupted mutant (`S/run-review.cjs:312`) and before it notes a print, since it runs beside a live record and must not count as a dispatch. `--green` goes into `FLAGS` and the usage of `S/run.cjs`. Half of the 30 reruns of proven code of 2026-12-07 began before their suite's pass line.

Tests:

- In `S/run-review-proof.test.cjs`: after a checks-only `integrate`, `review --item` prints one `green` line per command whose scope the range reaches, with a log that exists. After a commit in one command's scope that line is gone and the others stand. A log removed, or a record without one, prints no line.
- In `S/run-review-proof.test.cjs`: `review --item <id> --green` prints no `green` line before a checks-only `integrate` and one per command after it, and changes no file and records nothing.
- In `S/run-review-quality.test.cjs`: the quality dispatch prints the same lines. In `S/run-intent-review.test.cjs`: the intent dispatch after a green integrate prints them, and after a fold that moved a scope does not print that command's.
- In `src/__tests__/unit/inferno/inferno-flow.test.ts` and `reviewer-quality.test.ts`: both texts hold the sentences of point 3, and both Codex skills hold theirs. `inferno-flow.test.ts:183` pins the old "Without a `proof`" sentence and takes the new one.

**Neighbours.** Build it after rows 0dk and 0dr. Until 0dk is built a green can be filed under bytes no check read, and the rerun is the only run that could still show it. Row 0bn comes first too, since these lines lengthen a dispatch the cap already cuts. Row 0bu makes point 5 needed. Row 0as puts a host check into the item's own proof.

## Which part is the flow and which the host

The dispatch lines and the texts are the flow's. The queue a single test waits in is the host's and no part of this row: its test-manager holds the light lane (`tech-lead/harness-spar/decisions.md`, change 8). Row 0as puts a host's check into the item's own proof, and what it puts there is read by the `proof` line as today.

## Until it is built

None. A line in the host's brief that tells a reviewer to run less would be the same change without rows 0dk and 0dr under it, so no session gets one before this row is built.
