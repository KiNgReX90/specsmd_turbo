# Handoff: after a repeat, the decision stands in the item before the next builder

Row 0gw, read at main `80fb9229`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Written on 2027-01-01. Holds for new intents only (row 0h3).

## What is wrong

- After a finding with `repeat: true`, `refuseRound` (`S/run-dispatch-round.cjs`) refuses a builder until the oracle was asked. It does not look whether the answer came into the plan. With `--why` the builder goes out in any case.
- The oracle's answer goes to the builder as a correction and into the commit message as one `oracle:` line. The item spec stays as it was, so the next reviewer reads the old promise.

## Evidence, first host

- Item 6: in rounds 2 to 6 all 24 findings carried `repeat: true`. The item spec stayed word for word the same until after round 6.
- After round 3 the oracle chose to recognise the bad forms, "one parser from the left, a closed set of signs". Rounds 4, 5 and 6 found 15 more.
- With a refusal on the first finding of ground `plan` (row 0gv) the stop had come after round 1, 26 hours before the list stood in the item. On `repeat: true` alone it had come after round 2, 21 hours earlier.

## How to fix

1. **After a repeat, no builder before the item changed.** `refuseRound` refuses the next builder until a commit that changes no code changed the item spec since the finding's review: for an item whose `input` is not only `own` (row 0gt), a complete `## Closed form`; for an item on its own data, a changed criterion or a new row of Edge Cases.
2. **The same from the first review on** for a finding of ground `plan` (row 0gv): the item gets its closed form, or the sentence leaves the item.
3. **`--why` does not open this refusal.** It opens the others as today.
4. **The oracle's answer to a repeat lists what may come out, each entry with its source.** The orchestrator commits it into the item's closed form before the next builder starts. An answer without that list goes back to the same oracle, and counts as the same ask in `S/run-oracle-route.cjs`, not as a new one.
5. **The brief text** of the repeat rule changes in two sentences, and gets a third:
   - was "The set never limits what a reviewer may call a finding.", becomes "The form binds the reviewer, the rows of its test do not."
   - was "A reader, scan or check whose spec names no closed set gets one before its first builder.", becomes "An item whose code parses, classifies, cuts, filters or rewrites a text somebody else wrote, also from our own database, or promises something over the order of events, gets its `## Closed form` before its first builder."
   - new: "The set stands in the item as its `## Closed form`, in a commit that changes no code, before the next builder starts. An answer that does not list what may come out, each entry with its source, goes back to the same oracle. The same holds from the first review on for a finding that names a sentence of the item which promises over a set without an end (ground `plan`)."

## The red tests

In `S/run-dispatch-round.test.cjs`, for a new intent:
- A repeat, then `dispatch-log` with `--why "go on"` and no change of the item: refused. Red today, it goes out.
- The same after a commit that fills the closed form: goes out.
- A first review with one finding of ground `plan`, then a builder: refused.
- An oracle answer without an `Allowed` list: sent back, and the next ask counts as the same.

## What must not change

The ladder's rungs stay as they are: warm builder, escalate builder, oracle, and the stop at miss 4 (row 0gs). An old intent dispatches as today.
