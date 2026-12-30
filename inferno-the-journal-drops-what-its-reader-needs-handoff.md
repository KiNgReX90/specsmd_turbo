# Handoff: the journal and two printed lines leave out what their reader needs

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Read at `1a8c0d5d`, whose code is that of `06d960a5`. Counted in the journal of one machine of the first host, 26 to 30 December 2026. Nothing here was built or tried.

## What is wrong

1. **A long wait reads as a short one.** `waitedIn` in `S/run-journal.cjs:191` keeps the first three wait lines of a check (`slice(0, WAITED_LINES)`). A wrapper that prints one every ten minutes is then cut at 20 minutes, however long it waited.
2. **A red check leaves no word of what failed.** `done` in `watch` (`S/run-journal.cjs:204-210`) writes the exit and the path of the log. The log goes with the branch, or is written over by the next run, and the reason goes with it.
3. **The last line of a step without a verdict can send its reader the wrong way.** `noVerdictLine` (`S/run-check-refused.cjs:113`) always says "a fault of the test machine and not of the code; run the step again". A wrapper also refuses for a setup its caller has to repair first, and then its own line, higher up, names the command. Who follows the last line gets the same refusal again.
4. **A plan finding leaves out the host's reason.** `walkFindings` (`S/run-plan-lint-walks.cjs:73`) prints that a lane never walks a case. The host's command may say why on the same line, and that word is dropped.
5. **A call of the ledger writer is in no journal.** `S/state-transition.cjs:385-395` calls neither `journal.begin` nor `journal.end`, as `S/run.cjs:334-353` does. A claim, a close or a refusal of the ledger that was called there leaves no line.

## Evidence

- **1:** 136 of the 299 checks with wait lines stand at the limit of three. One whose check took 41547 seconds reads "10 min", one of 29085 seconds reads "20 min".
- **2:** nearly every red check in the journal is red by design, a mutant or a probe under `review`, `mutate` and `probes`. Outside those three steps there were 65, of which 60 have no log any more. 38 of them are an `integrate` whose session was refused with exit 75, and nobody can tell now what the wrapper said.
- **2, which lines name the failure:** read on the three logs of a finished red that were left, from Node's runner, Vitest and Cargo. The last five lines named the test in one of the three. A line that opens as that runner marks a failed test named it in all three.
- **3 to 5:** read in the code. 3 was met on a gate config that was out of date, and how often is not counted. The first host has not set `walks` yet, so 4 costs it nothing today.

## How to fix

1. **Keep the first wait line and the last two.** The first says where the check stood in the queue, the last how long it waited. Three lines at most, as now.
2. **A check that did not end 0 keeps up to three lines, in a field `said`.**
   - Not under `mutate`, `probes` and `review`, where a red is the answer that was asked for. It would fill the day file for nothing.
   - The first three lines that open as a runner marks a failed test: Vitest's `FAIL  <file> > <test>`, Cargo's `test <name> ... FAILED`, Node's `✖ ` and `not ok <n>`, Playwright's `<n>) [`. Where none does, the last three non-empty lines.
   - Read from the byte this run started at, colour codes cut, lines the host's `verification.waited` matches left out, each cut to `TEXT_CHARS`, as the wait lines are.
   - It never costs a step: inside `quiet`, like the rest of the journal.
3. **The last line says what is known:** the wrapper ran nothing, twice, it is no fault of the code, its own line above says why, and where that line names a command, that command goes first. Then the call that runs the step again, as now. The exit stays. Check for each of the four callers of `noVerdictLine` that the wrapper's line does stand above it, and print it where it does not.
4. **The finding carries the host's line** in brackets behind the case, cut to 200 signs, when that line says more than the id. A host that prints bare ids reads what it reads today.
5. **`state-transition.cjs` journals its call when it is the program itself**, `begin` before it, `end` on each way out, a refusal with its code. Not when another script calls its functions: that call has its own line. `step` is the command as typed, and none may read as a step of `run.cjs`.

The head of `S/run-journal.cjs` and "The runner's journal" in the flow's `README.md` say what a line holds, so both change with it.

## The tests, each red first

- A check that prints five wait lines keeps the first, the fourth and the fifth. **One pin changes its meaning:** `a gate's line holds each check with its start, end, seconds, exit, log and at most three wait lines` in `S/run-journal.test.cjs` expects 1, 2, 3 of four lines, and becomes 1, 3, 4.
- A red gate check whose failing test stands far above its last lines has that test in `said`. One without such a line has its last three. A green check has no `said`, and neither has a caught mutant.
- Two runs into one log keep the `said` of each run apart, as the wait lines are kept apart now.
- A log that cannot be read leaves out `said`, and the step ends as it did.
- The line without a verdict, at integrate, the gate, `verify-item` and a ship's runs: it no longer calls the machine at fault, and the wrapper's line stands above it. **These pins hold the old words and follow the new ones:** `S/run-check-refused.test.cjs`, `S/run-check-refused-last.test.cjs`, `S/run-item-check.test.cjs` and `S/run-real-app-prove.test.cjs`.
- A host's line `TC-3 lives in no journey of this lane` stands in the finding. A bare `TC-3` gives the finding of today, to the letter.
- `claim-intent` and a refused `close-intent`, each called as a program, leave one line each with exit and code. The same claim through `run.cjs` leaves one line and not two.

**Does any check run on less.** No. No exit, no verdict and no proof changes. The journal is read by no check.
