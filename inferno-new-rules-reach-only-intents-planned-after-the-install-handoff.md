# Handoff: the new rules reach only intents planned after the install

Row 0h3, read at main `80fb9229`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Written on 2027-01-01. **Build this row first:** rows 0gs to 0h2 read what it adds.

The owner's word, 1 January 2027, in Dutch: the intents that run now go on as they do; the new way holds for the next intents, so that it gets in the way of nothing that runs.

## What is wrong

A flow version lands in a host by an install, and a running intent takes it in at its next fold of the base. Rows 0gs to 0h2 add refusals: a plan without a closed form, a review finding without a ground, a builder after a repeat before the item changed. An intent that was planned and half built under the old rules would then be refused for files it wrote under them.

## How to fix

1. **The planner stamps every intent it writes.** The `state.yaml` entry gets `flow: <version>`, the version of the installed flow as the install records it (`flow.lock` on the host). The planner writes it, `state-transition.cjs check` refuses a new entry without it, and nothing else writes or changes it.
2. **One reader says which rules hold.** A function in `S/run-lib.cjs` or a module of its own, `rulesOf(intent)`, reads that field. An entry without it, or with a version before the one that brings these rows, is `old`. Every check of rows 0gs to 0h2 asks it first and does nothing for an `old` intent, so that intent runs exactly as today.
3. **An item added to an old intent by a repair or an APPEND stays old**, with its intent. The rules follow the intent, never the item.
4. **`run.cjs select` and `frontier` print the rule set beside each intent,** `rules: old` or `rules: <version>`, so a host sees which one runs.

## The red tests

- An entry without `flow:` passes every new check of rows 0gs to 0h2: a plan without a closed form is not refused, a review file with a heavy finding and no `ground` is recorded, a builder with `--why` after a repeat goes out. Each is red today only once those rows land, so write them beside each row.
- A new entry written by the planner holds `flow:`, and `state-transition.cjs check` refuses one without it.
- An item appended to an old intent reads `old`.

## What must not change

Every rule that exists today holds for old and new intents alike. This row only fences off what rows 0gs to 0h2 add.
