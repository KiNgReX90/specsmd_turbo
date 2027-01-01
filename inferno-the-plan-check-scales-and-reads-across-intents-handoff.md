# Handoff: the plan check runs on another model, grows with the items and reads across intents

Row 0h0, read at main `80fb9229`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Written on 2027-01-01. Holds for new intents only (row 0h3).

## What is wrong

- The cross-check already sends one reader per cut of about 12,000 words of plan, cut along dependency chains (`READER_WORDS` in `S/run-scan-slices.cjs`). Each reader gets the same budget, 12 tool calls for the claims and 6 for reuse (`CALLS` in `S/run-scan-plan.cjs`), whether its items are low or high.
- It runs on the model of the planner, so it shares the planner's blind spots.
- It looks inside the intent only. Only the planner compares a new intent with the open ones, and nobody checks that cold.
- None of its five kinds asks whether a promise has an end.

## Evidence, first host

- Item 6's plan passed the cross-check on 28 December with the sentence that had no end.
- Readings again of clean work, mostly after a fold where another intent touched the same files, cost 13% of what the build agents cost since 15 December. One chain of another intent was held 9.4 hours by one finding on an item it shared.

## How to fix

1. **The plan cross-check gets a role of its own,** `cross-check`, pinned at `claude-opus-5-5` and effort `xhigh` (the owner's choice). The scans over a diff keep the `scan` role.
2. **The budget grows with the items.** `CALLS.claims` is counted per item of the cut by its grade, so a cut of high items gets more calls than a cut of low ones. Choose the numbers so the cut of today's lows keeps its budget.
3. **Two new kinds:**
   - `open_promise`: an item whose `input` is not only `own` without a complete `## Closed form` (row 0gt), or a sentence with never, nothing or always over a text somebody else writes, outside that section, or a place the code writes such a text to that the closed form's `Out` does not name, or a stored column that can hold such a text that its `Input` does not name.
   - `overlap`: a file in the cut's ownership that an item of an open intent (`state.yaml`, not completed) owns or reads, with the `depends_on_intents` edge or the order it asks for.
4. **One more reader when there is overlap.** When `S/run-scan-plan.cjs` finds a file shared with an open intent, it adds one cross-checker that reads only those items of both intents and answers `overlap`. Its findings go to the planner like the others.

## The red tests

In `S/run-scan-plan.test.cjs` and `S/run-scan-slices.test.cjs`:
- The printed dispatch names `claude-opus-5-5` and `xhigh` for a plan cross-check.
- A cut of three high items has a larger budget than a cut of three low ones; a cut of lows keeps 12 and 6.
- A plan whose item owns a file an open intent's item owns: one extra reader, with both items named.
- A line of kind `open_promise` or `overlap` is recorded; an unknown kind is refused.

## What must not change

The cut along dependency chains, the two fix rounds and the rule that what stays open goes to the planner.
