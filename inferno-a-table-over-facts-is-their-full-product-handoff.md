# Handoff: a table over facts is their full product, and a rule in many files gets one owner first

Row 0h12, read at main `03b184bb`. Written on 2027-01-02. Holds for new intents only (row 0h3).

## What is wrong

Row 0gt asks every cell of a closed form's table to have an outcome, but only for text somebody else writes or the order of events. An item on its own data that combines facts (a report filed or not, its standing) gets a test table whose columns a person picks by hand, and nothing asks that they cover every combination the code branches on. And when the same rule over the same facts stands in several files, a correction closes the one sentence a reader named, not the rule it came from.

## Evidence, first host

Item `rpt-the-page-stands-its-six-chapters-in-the-order-of-the-work` of the intent `each-report-of-a-case-stands-on-its-own-page-in-signal-arc`, fourth miss, 2 January 2027: one contract and two quality majors, all repeats. Two facts, filed and standing, were combined anew in five chapter files, so each round fixed the named sentence only. The test table had its columns picked by hand and missed "filed and not decided yet". Run over all 30 combinations on the landed bytes, one sentence was wrong, in the five cells of that one column; every other cell was right. The plan stated the rule for every standing, so the plan was not at fault.

## How to fix

1. **A criterion or a correction over combinations of facts the code branches on gets a generated table.** Its test builds the columns from each fact's full set of values, as the code or the schema gives them, and goes red on a combination that has no expected outcome. A hand-picked list of columns does not meet it. The contract reviewer's mutant for such a criterion drops one value from one fact's set: the test must go red.
2. **A rule over the same facts in more than one file gets one owner first.** The correction of a repeat on such a rule first moves it to one place, as the host's rule on shared behaviour asks (extract at the second use), and then fixes it there. The ladder line for a repeat whose findings name two or more files that combine the same facts says so.
3. The planner's text on criteria, and the escalate builder's text, say each in one sentence.

## The red tests

- A criterion over two facts with 5 and 6 values and a test table of 25 columns: the reviewer's dispatch names the 5 combinations missing.
- A repeat whose findings name three files that combine the same two facts: the ladder line asks for one owner before the fix.

## What must not change

An item over a single fact, and an old intent, as today.
