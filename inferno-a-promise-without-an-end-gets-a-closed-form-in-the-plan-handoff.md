# Handoff: a promise without an end gets a closed form in the plan

Row 0gt, read at main `80fb9229`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Written on 2027-01-01. Holds for new intents only (row 0h3).

## What is wrong

- The planner writes a criterion such as "the address of a server never stands in the document" over text that other programs write (lockfiles of pnpm, Cargo, stack) or that a person types. Such a set has no end. Each reviewer finds one more form, each builder recognises one more, and the item does not end.
- Nothing in `agents/planner/agent.md` or `agents/planner/templates/work-item.md.hbs` asks what may come out and what happens to all else. `S/run-plan-lint.cjs` checks the form of a plan and not whether a promise has an end.

## Evidence, first host

- Item 6 of the intent `a-maker-answers-for-the-components-no-database-can-check` took ten readings and 42 findings, all on one question: what may stand as the name of a component. The plan had eleven concrete criteria, and in round 1 the tests caught all nine planted faults.
- The closed list came only after round 6 (host commit `27188aa66d`, "The names a line prints"). After it no round found a new server or account.
- Of the 15 items with four or more rounds since 15 December, 11 promised something over a set without an end.
- The login build of the same host missed again on 1 January because its rule hung on one field, `version`, and not on every place a version stands. Its proof was a generator, which holds only the shapes somebody thought of. The proof that ended it works on the output.
- The same build missed once more at 15:09Z on 1 January: its plan named the ways in (a lockfile, an import, typed text) and never the ways out. So three readers took typed texts as done, and no test carried a typed answer, a product name, a file name or a note to the technical file, where a login from a website field stood in the PDF. The whole build's canary caught it, not a reader.
- Its next reading, 15:56Z the same day, found the store: a repository an earlier version saved with a login went out through the background sync, and reports filed before the fix read back as typed. The plan listed what a maker types now against every way out, and not what already stood in the store from before the rule.

## How to fix

1. **Every new item says what its code judges,** in its front matter: `input: own`, or one or more of `person`, `program` and `events`. Text the code only stores or shows as it is counts as `own`.
2. **An item whose input is not only `own` carries `## Closed form`** in the template, with eight fields:
   - `Input`: every way in, and who writes the text there, with the version. The ways in are the doors into the app and every stored column such a text can stand in, taken from the schema, so a row an earlier version wrote is an input too.
   - `Out`: every place the text can end up, also where code outside the item writes it (a document, an export, a request to another service), each with the file that writes it. `Input` against `Out` is a table, and every cell has an outcome from `Allowed` or `Else`.
   - `Allowed`: the closed list of what may come out, each entry with its source. Never a list of what is refused.
   - `Else`: per output field one fixed outcome for everything else.
   - `Lost`: what a real user loses by it, counted on real rows.
   - `Harm`: who suffers when it goes wrong. When nobody does, the promise goes.
   - `Finding`: what a reviewer may send back. Anything in the output that no source allows, with any input, and a real allowed name that drops out. A strange form that ends as the fixed outcome is no finding.
   - `Proof`: on the output. The first test walks the table of `Input` against `Out` end to end: it plants a marker in every field of every input form and in every stored column `Input` names, and searches every place `Out` names for it, and it stands red before the first builder starts. A test over real rows holds every allowed form.
   For `events`, `Allowed` is a table of state and event, and `Else` is one outcome for every cell the table does not hold.
3. **Each line of `Allowed`, and `Else`, gets a criterion of its own.** No other sentence of the item, its description included, promises more than the section.
4. **The planner's text** gets this paragraph, beside the acceptance criteria:
   > **A promise without an end gets a closed form.** When the changed code parses, classifies, cuts, filters or rewrites a text that a person or another program wrote, also when that text sits in our own database, or promises something over the order of events, the item carries a `## Closed form` section with the fields Input, Out, Allowed, Else, Lost, Harm, Finding and Proof. Storing or showing such a text as it is needs none. Allowed lists what may come out, each entry with its source, and never what is refused. Each line of Allowed, and Else, has a criterion of its own. No other sentence of the item, its description included, promises more than that section. Input names the doors into the app and every stored column such a text can stand in, from the schema. Out names every place the text can end up, also where code outside the item writes it, and every cell of Input against Out has an outcome. The proof runs on the output: a marker in every field of every input form, searched for in every place Out names, and that test walks the whole table before the first builder. Every other criterion names the start, the act, the value that must show and what stays as it is.
5. **`S/run-plan-lint.cjs` refuses** a new item without `input:`, and an item whose `input` is not only `own` while a field of its closed form is empty or missing. The cross-check reports an `input:` that the code contradicts as `deviation`.

## The red tests

In `S/run-plan-lint.test.cjs`, for a new intent (row 0h3):
- An item without `input:`: refused, the field named.
- `input: program` and no `## Closed form`: refused.
- `input: program` with an empty `Else`: refused, the field named.
- `input: person` with a closed form that has no `Out`: refused.
- `input: person` whose `Input` names no stored column while the item's text is stored: reported by the cross-check as `open_promise`.
- `input: own` and no section: passes.
- An old intent with neither: passes.

## What must not change

Items with `input: own` get nothing new. The reviewers do not change in this row (row 0gv does that).
