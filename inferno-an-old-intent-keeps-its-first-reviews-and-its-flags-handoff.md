# Handoff: an old intent keeps a reader per item for its first reviews, and its new flags refuse

Row 0h11, read at main `03b184bb`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Written on 2027-01-02. From the first host's judging of `03b184bb` against its three running intents, before the install: 4 of 3,549 answers differ between the versions, and these are the two that prove less or say nothing.

## What is wrong

1. **`review --items` now takes first reviews, for every intent.** `notJoint` (`S/run-review-items.cjs:51`) no longer refuses an item that owes its first review, with no `isNew` fence, so one reader per lens reads the first reviews of several items at once. At `491999e0` the same call refused (exit 2, `NO_DELTA`). Measured on three items of a running old intent in a scratch clone: `03b184bb` prints 2 readers where 6 are owed. Row 0h7 asked for one copy per reader, not for fewer readers: a first review of several items in one reader's context proves less per item, and nothing in the record says so.
2. **`accept-dispatch --owed-runs` and `--stays` are dropped without a word for an old intent.** Rows 0h8 and 0h5 gave them meaning for new intents only; an old intent takes the flags and ignores them, so a session believes it recorded an owed run or a kept sweep hit that nothing holds.

## How to fix

1. **For an intent of the old rules, `notJoint` refuses a first review as `491999e0` did** (`NO_DELTA`, the item named, its own `review --item` call printed).
2. **For a new intent, a joint first review holds only while one reader can carry it:** the summed lines of the items' specs and diffs, counted as row 0h2 counts them, stay within `review.reader_lines`. Past it, the call refuses and names the split into calls that each fit. The breaker still goes out per item.
3. **`accept-dispatch` refuses `--owed-runs` and `--stays` for an old intent,** exit 2, with one line: which rule set the intent runs and that the flag belongs to intents planned after the install.

## The red tests

- An old intent, three items that owe their first review, `review --items`: refused with `NO_DELTA`, as at `491999e0`. Red at `03b184bb`, it prints 2 readers.
- A new intent, three small items whose summed lines fit one reader: one reader per lens, one copy. Three whose sum passes `review.reader_lines`: refused, the split named.
- An old intent, `accept-dispatch --owed-runs <x>`: refused, exit 2. The same with `--stays`.

## What must not change

The joint delta reading of `--items` for every intent, as before row 0h7.
