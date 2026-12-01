# Handoff: a review dispatch names no proof of the suites integrate ran, so a reviewer runs tests again that a suite proved on the same commit, each through the host's test queue

Row 0cg. Named by the first host's harness decisions of 2026-12-01 as "to measure first", and measured on 2026-12-01 on Alpha, Delta and Omega, on the build installed there, `a8873ebb`. The tip holds the same `src/`.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Host paths are under `/home/ruben/.local/share/skoft-agents/Skoft_CRA/` on Alpha.

## What is wrong

1. **The reviewer's rule is right and has nothing to read.** The contract text says: "Read the `proof` of the item's checks and never rerun them; on one doubt, run one narrow test. [...] Without a `proof`, run each test narrowly: one file or test name." (`reviewer/agent.md:19`). The quality text runs "one narrow test only to settle a doubt" (`reviewer-quality/agent.md:31`).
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

These hours are an upper bound for what the row wins. Since 2026-11-26 the host's reviews run beside integrate's checks, and the host widens its light lane for one to five named test files (its change 8), which shortens the queue this waits in. The intent review runs beside nothing but row 0bd's early gate.

## How to fix

1. **A proof keeps its log.** `runCommand` writes the run's log path into the record it mints (`S/run-proofs.cjs:192`). `readProof` takes a record without one, as the released flow wrote it.
2. **Every review dispatch prints what is green on this tree.** For each command of `verification.integrate` whose scope the dispatch's range reaches (the selection of `S/run-integrate.cjs:253`) and whose proof at HEAD holds (`readProof(commandProof(...))`), one line: `  green <command> <log>`. It stands in the contract dispatch beside `proof` (`S/run-review.cjs:172`), in the quality dispatch beside `lint` (`S/run-review-quality.cjs:124-135`) and in the intent dispatch before `write` (`S/run-intent-review.cjs:106`), in the payload too. A proof with no log, or whose log is gone, prints no line. A dispatch printed while integrate's checks of that commit still run (row 0bu) prints none for those.
3. **The texts read it.** In `reviewer/agent.md:19`, before "Without a `proof`": "A `green` line names a command that passed on this very tree, with its log. Find the test in that log and judge what it asserts; never run it again. A test the log does not show, or one doubt, is one narrow test." The quality text gets its last two sentences beside its "one narrow test". A finding still comes from the code and the test, never from a run.
4. **No check is taken away.** A test is left out of the review's own runs only when the reviewer has seen it in the log of a run on the same inputs. What a first review proposes as mutants still runs at the record.

Tests:

- In `S/run-review-proof.test.cjs`: after a checks-only `integrate`, `review --item` prints one `green` line per command whose scope the range reaches, with a log that exists. After a commit in one command's scope that line is gone and the others stand. A log removed, or a record without one, prints no line.
- In `S/run-review-quality.test.cjs`: the quality dispatch prints the same lines. In `S/run-intent-review.test.cjs`: the intent dispatch after a green integrate prints them, and after a fold that moved a scope does not print that command's.
- In `src/__tests__/unit/inferno/inferno-flow.test.ts` and `reviewer-quality.test.ts`: both texts hold the sentences of point 3.

**Before anyone builds it:** this takes a second run of a test out of a cold review. The reading is that its proof is unchanged, since the suite ran that test on the same bytes and the reviewer sees the line. A Fable oracle at effort xhigh confirms or refuses that reading first, since the host accepts no change that makes a review walk less.

## Which part is the flow and which the host

The dispatch lines and the texts are the flow's. The queue a single test waits in is the host's and no part of this row: its test-manager holds the light lane (`tech-lead/harness-spar/decisions.md`, change 8). Row 0as puts a host's check into the item's own proof, and what it puts there is read by the `proof` line as today.

## Until it is built

None. A line in the host's brief that tells a reviewer to run less would be the same change without the judgment, so no session gets one before the oracle has read point 3.
