# Handoff: a removed test names the test that holds its case now, or the spec row that left with it

Row 0h15, read at the tip of this branch. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Written on 2027-01-02. Holds for new intents only (row 0h3).

## What is wrong

When a correction takes out code, it takes its tests along. `verify-item` accounts for a gone test by its steps (`S/run-test-went.cjs`: "it runs on" by more than half of its steps, or "another item's loss"), and the contract reviewer asks a deleted test for a criterion that changed the behaviour it checked (rule 7 of `agents/reviewer/agent.md`). Neither asks whether the case the test held still stands in the spec. So a test can go with code that was rightly removed, while one case it held is still promised and now has no test.

## Evidence, first host

Item `iek-an-import-leaves-out-the-parts-its-file-marks-as-not-in-the-product` of the intent `an-inventory-and-its-evidence-keep-only-what-the-maker-filed`, fifth return at `19b98b4410`, both readings, 2 January 2027, with no fault in the product code. The correction removed the guessing code (row 0h13's case) and its tests with it. One of those tests was the only one over an Edge Cases row that still stands: a file offered again over a list in which the maker typed a part. The reading of the builder's patch before the commit held the removed code against the decision, and not each removed test against the spec's rows.

## How to fix

1. **A hand-back that removes a test, or an assertion of one, names per removed one** either the test that holds its case now (file and title) or the criterion or Edge Cases row that left the spec with it (in the same range).
2. **The check before the commit refuses** a removed test or assertion without one of the two. `verify-item` reads the names: a named test must run in the item's proof; a named spec row must be gone from the spec at the range's end. A row that still stands with no test of its own is named in the refusal.
3. The builder texts say point 1 in one sentence; the contract reviewer's rule 7 reads the hand-back's names first.

## The red tests

- A correction that deletes a test over an Edge Cases row that still stands, with a hand-back naming nothing: refused, the row named.
- The same with a hand-back naming another running test for that row: passes.
- The same with the row removed from the spec in the same range and named: passes.
- An assertion removed from a test that stays, over a criterion that still stands: refused the same way.

## What must not change

The accounting of `S/run-test-went.cjs` for a test gone by its title, and an old intent, as today.
