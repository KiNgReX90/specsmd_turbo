# Handoff: a table over facts is the full product of what the code reads, and a rule in many files gets one owner first

Row 0h12, read at main `03b184bb`. Written on 2027-01-02. Holds for new intents only (row 0h3).

## What is wrong

Row 0gt asks every cell of a closed form's table to have an outcome, but only for text somebody else writes or the order of events. An item on its own data that combines facts (a report filed or not, its standing) gets a test table whose columns a person picks by hand, and nothing asks that they cover every combination the code branches on. And when the same rule over the same facts stands in several files, a correction closes the one sentence a reader named, not the rule it came from.

## Evidence, first host

Item `rpt-the-page-stands-its-six-chapters-in-the-order-of-the-work` of the intent `each-report-of-a-case-stands-on-its-own-page-in-signal-arc`, fourth miss, 2 January 2027: one contract and two quality majors, all repeats. Two facts, filed and standing, were combined anew in five chapter files, so each round fixed the named sentence only. The test table had its columns picked by hand and missed "filed and not decided yet". Run over all 30 combinations on the landed bytes, one sentence was wrong, in the five cells of that one column; every other cell was right. The plan stated the rule for every standing, so the plan was not at fault.

The same item came back once more, third filed round (two contract majors and one quality major, landed `7ff49b162`). The full product of 30 combinations held: no wrong cell, and the old finding was gone as a class. But the product was made of the facts the findings named (owed, filed, guide), not of the inputs the code reads. `filed` read the stored review alone, while its neighbour `standing` read the case's filing first, so a report that went out and whose review did not load read as not filed. The plan never said what `filed` is. And the guard on the chapters was a list of forbidden names, a set that never closes.

## How to fix

1. **A criterion or a correction over combinations of facts the code branches on gets a generated table.** The facts are the inputs the code reads, never the ones a finding named: each stored column, file or call it reads, each with its present values, its absent value and its failed value (a read that errors). The test builds the columns from those sets and goes red on a combination that has no expected outcome. It runs on the real store wrapped so that every read is recorded, and goes red when the code reads an input that is not in the set. A hand-picked list of columns does not meet it. The contract reviewer's mutant for such a criterion drops one value from one fact's set: the test must go red.
2. **A fact that two sources can answer gets one sentence in the plan that says which one wins,** and what the fact reads when the winner is absent or fails. Plan lint, or the cross-check, reports a fact the plan names with two sources and no such sentence.
3. **A guard on what the code reads or shows is a closed list of what may be read or shown,** never a list of what may not, as rows 0gt and 0h5 ask for texts.
4. **A rule over the same facts in more than one file gets one owner first.** The correction of a repeat on such a rule first moves it to one place, as the host's rule on shared behaviour asks (extract at the second use), and then fixes it there. The ladder line for a repeat whose findings name two or more files that combine the same facts says so.
5. The planner's text on criteria, and the escalate builder's text, say points 1 to 4 each in one sentence.

## The red tests

- A criterion over two facts with 5 and 6 values and a test table of 25 columns: the reviewer's dispatch names the 5 combinations missing.
- A repeat whose findings name three files that combine the same two facts: the ladder line asks for one owner before the fix.
- A table test whose code under test reads one column outside its set: red, the column named.
- A guard written as a list of forbidden names: reported by the contract reviewer's dispatch as not closed.

## What must not change

An item over a single fact, and an old intent, as today.
