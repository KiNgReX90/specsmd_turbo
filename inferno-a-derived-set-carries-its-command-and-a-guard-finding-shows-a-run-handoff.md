# Handoff: a set that mirrors the code carries the command that derives it, and a finding on a guard's strength reopens nothing without a run

Row 0h14, read at the tip of this branch. Written on 2027-01-02. Holds for new intents only (row 0h3). It adds to rows 0h12, 0gv and 0h8 as built.

## What is wrong

1. A closed set in a spec that mirrors something in the code (the types a value may hold, the columns a reader may touch, the members behind a name) is typed by hand, and its test holds the same typed list. The planner checks the list against the sources as they stand, not against what the list leads to, so a member behind a listed name is missed, and every reader finds the next one.
2. A finding that asks only for a stronger guard than the criterion needs, with no wrong state shown in a run, reopens the item and costs a round with two fresh readers, though nothing in the product is wrong.

## Evidence, first host

Item `rpt-the-page-stands-its-six-chapters-in-the-order-of-the-work` of the intent `each-report-of-a-case-stands-on-its-own-page-in-signal-arc`, last miss, landed `db65fd89e`, fourth filed round, 2 January 2027. What held: the page, 84 states as the product of the inputs, no untrue sentence, both readers agreed. Both readers gave one finding: the guard's closed list of allowed reads was typed in the spec and named the types one by one, and missed a member behind a listed name (`round.review.sharing.request.decision`). The host's lead cut the loop there: the spec promises what stands, and the next item that touches those facts takes the derived guard.

## How to fix

1. **A closed set that mirrors the code or the schema comes with the command that derives it,** in the spec beside the set (a type walk, a schema query, an export of an enum). Its test derives the set the same way at run time and never holds a typed copy, so a member added later joins the set by itself. A closed set that is a decision, such as what may come out under row 0gt's `Allowed`, stays typed, each entry with its source. The planner's text and the cross-check say which is which: a set whose entries all name code or schema is a mirror.
2. **A finding on the strength of a guard reopens an item only with a run.** It must show, by a run on the item's bytes, a wrong state the guard lets through on a path a user or a program reaches (row 0h8: a line is closed only by a run). Without that run it is a `note` with `harm: low`, and the intent review answers it as `follow-up`: a criterion for the next item that touches those facts, which the scouts of row 0gz and the planner read when they plan that item.
3. The contract and quality reviewer texts say point 2 in one sentence each; `S/run-review-file.cjs` refuses a heavy finding whose field says it is about a guard's strength (`guard: true`, or what the builder names) without a `run:` line.

## The red tests

- A spec whose mirror set has no derive command: reported by plan lint or the cross-check.
- A table test over a mirror set holding a typed copy: reported by the contract reviewer's dispatch.
- A heavy finding on a guard's strength without a `run:` line: refused; with one: recorded.
- The same finding without a run, recorded as a note: the intent review asks it answered as `follow-up` with the facts named.

## What must not change

A decision set stays typed with its sources. A finding that shows a wrong state in a run reopens as today. An old intent as today.
