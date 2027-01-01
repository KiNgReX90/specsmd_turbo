# Handoff: after a fold, a clean item is read again only where a hand resolved it

Row 0gy, read at main `80fb9229`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Written on 2027-01-01. Holds for new intents only (row 0h3).

## What is wrong

When a fold of the base conflicts in a file of an item whose review was clean, `S/run-review-hash.cjs` owes the item's reviews again, over the whole item.

## Evidence, first host

- Since 15 December 248 readings again of work that was clean, mostly after a fold of the base. They cost 13% of what the build agents cost (about 32 points), more than all third and later rounds together over that period.
- They found 45 findings: 31 in a test or a document, and 2 blockers. The suites that run on the fold caught the one blocker in code, and the other lay in a hand-resolved line.

## How to fix

1. **After such a fold** the item's own tests and checks run on the folded tree, as the landing does today.
2. **The review owed is a delta over the hand-resolved hunks only:** the lines where the fold's result is neither side as it was. `S/run-review-hash.cjs` hashes the item's files outside those hunks as they stood at the clean review, and owes nothing for them.
3. **A fold that resolved nothing by hand owes no reading,** only the tests.

## The red tests

In `S/run-review-hash.test.cjs`, for a new intent:
- A clean item, a fold that changes one of its files on both sides with a hand resolution of one hunk: the review owed names that hunk alone. Red today, it owes the whole item.
- A fold that touches an item file without a conflict: no reading owed, the tests owed.

## What must not change

The intent review still reads the whole intent at its end. An old intent is read again as today.
