# Handoff: a large item gets more readers, who write one file together

Row 0h2, read at main `80fb9229`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Written on 2027-01-01. Holds for new intents only (row 0h3).

The owner's word, 1 January 2027, in Dutch: the number of reviewers follows the size of what was built, the spec and the code it made, with a limit per reviewer; past it one more reviewer comes, and they work together in one report and do not get in each other's way.

## What is wrong

One contract reviewer and one quality reviewer read an item, however large its spec and its diff. On a large item each reader holds the spec, the diff and the code each criterion rests on at once.

## Evidence, first host

Since 15 December the largest context of a contract review run passed 150,000 tokens in 820 of 1,019 runs, and 300,000 in 50; its mean was 192,000. The quality review passed 150,000 in 494 of 853 runs. So one reader per lens already holds a very large context on most items.

## How to fix

1. **The review step measures** the words of the item spec and the lines of the item's diff. Past a limit per reader (a config key; set it so one reader stays well below 150,000 tokens, and so most items keep one reader per lens), it prints more than one reader per lens.
2. **The readers split the diff by files,** keeping a file and the files it imports from the same diff together, and each reads the whole spec. No two readers of one lens get the same file.
3. **One file per lens.** Each reader writes its part; `run.cjs review` merges the parts into the one review file of that lens, drops a finding that two parts give on the same file and line, and records `clean` only when every part is clean. The mutants of the contract lens are proposed per part, one per criterion over all parts together.
4. **Delta rounds** read only the fix, as today, and count again: a small fix gets one reader.

## The red tests

- An item over the limit: two contract dispatches with disjoint files; under it, one.
- Two parts with the same finding on one line: one finding in the merged file.
- One clean part and one with a finding: verdict `fix`.

## What must not change

Each reader stays cold and fresh. An old intent keeps one reader per lens.
