# Handoff: a reading of a change to the spec alone is no miss

Row 0h4, read at main `80fb9229`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Written on 2027-01-01. Holds for new intents only (row 0h3). **Build it before row 0gw**, which makes such spec-only commits the rule after a repeat.

## What is wrong

- `attempted` (`S/run-review-answer.cjs:107`) calls every file changed since the record a tried correction, the item's own spec included. So `untried` in `S/run-review.cjs:280` is false after a commit that changes only the spec.
- `reviewItem` (`S/state-review.cjs:142`) then adds a miss for every serious `fix`, and the ladder (`S/run-review-ladder.cjs:101`) moves the item up a tier, though no builder touched its code.

## Evidence, first host

Item `rpt-no-screen-text-fixes-a-date-or-a-version-a-definition-carries`, 1 January 2027, on Omega. Review 1 said `fix` at host commit `0ae7ab4b3` (record `aa34aff72`). Commit `bfeb8aa6e` changed only the spec and answered the one finding on the spec. `dispatch-log` then refused the builder until a reading of `0ae7ab4b3..bfeb8aa6e` was recorded. That record (`25bf10c2e`) says 2 misses over the same two open findings, with no new one. So the item went to the escalate builder, and it stands one step nearer the cause ask of row 0gs, while its builder never tried a fix. The host counted it at one real miss by hand.

## How to fix

1. **A range that changes no file of the item's own code is a plan reading.** `attempted` leaves out the item's spec and every other file under the intent's folder. A reading over such a range records `untried` for the miss count: it adds no miss and keeps the tier, and its open findings stay open as they are.
2. **Findings the spec change answered are closed** by that reading, as today.
3. **A new finding on the new spec text adds no miss either,** since no builder wrote it. It goes to the planner or the orchestrator that changed the spec, not to a builder.
4. **The loop still ends.** A finding that a plan reading leaves open on the same point is a repeat, and goes to the oracle as the repeat rule says today. The cause file of row 0gs lists plan readings beside the misses in its proof.
5. `run.cjs review` prints `plan reading, no miss` on such a record, so the host sees why the count stayed.

## The red tests

In `S/run-review.test.cjs` or `S/run-review-answer.test.cjs`:
- A fix review with two serious findings, then a commit that changes only the item spec, then a reading that is still fix on the same two: the miss count stays 1 and the tier stays. Red today, it goes to 2 and escalate.
- The same with a commit that also changes one code file of the item: miss 2, as today.
- A plan reading that finds a new serious finding on the spec text: no miss, and the next actor is not a builder.

## What must not change

A correction that touches code counts as today. An old intent counts as today.
