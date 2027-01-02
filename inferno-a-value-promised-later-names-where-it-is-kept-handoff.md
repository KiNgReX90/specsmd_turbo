# Handoff: a value a criterion promises at a later moment names where it is kept

Row 0h13, read at main `03b184bb`. Written on 2027-01-02. Holds for new intents only (row 0h3).

## What is wrong

A criterion may promise that a value or a sentence shows again at a later moment: after a retry, a restart, a second import, on another screen. No step asks where that value is kept. The builder then rebuilds it from what happens to be stored, often by a guess, and each review round closes one case of the guess.

## Evidence, first host

Item `iek-an-import-leaves-out-the-parts-its-file-marks-as-not-in-the-product` of the intent `an-inventory-and-its-evidence-keep-only-what-the-maker-filed`, fourth miss, 2 January 2027; the same place is the third miss of its sibling `iek-every-import-says-how-many-parts-it-left-out`. Criterion 13 promised that a second import of the same file says again how many parts were left out. Nothing stored that number, so the code asked the stored list for each marked part under every key an earlier build may have used. Each cure of the login leak gave a part one more key, so each round closed one key and left the guess. Proof in a run: one document answered 0 left out where the first import said 1, another answered 1 over a list that still held the part.

## How to fix

1. **A criterion that promises a value at a later moment carries a `Kept:` line:** the table and column that keep it, or the sum that gives it from stored rows alone. A later moment is anything after the act that made the value: a retry, a restart, a second run of the same input, another screen, an export.
2. **The planner's text** says it in one sentence beside the acceptance criteria. When no store holds the value and none should, the criterion says the value is absent at that moment, and what shows instead.
3. **The plan cross-check reports `gap`** for a criterion that promises such a value without a `Kept:` line, and for a `Kept:` line that names a column no item writes. The reviewers judge a missing one as ground `plan` (row 0gv).

## The red tests

- The cross-check brief asks for `Kept:` on a criterion that says "again" after a second import, and the flow text test holds that question.
- Plan lint on a new item whose criterion carries `Kept: parts.left_out` while no item of the intent writes that column: reported.

## What must not change

A criterion about the moment of the act itself, and an old intent, as today.
