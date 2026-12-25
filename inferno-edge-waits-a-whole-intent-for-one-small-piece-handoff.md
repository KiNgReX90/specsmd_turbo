# Handoff: an intent edge waits through the earlier intent's whole run, gate and ship for the piece it reads, however small, and no plan prints that wait, so one class of one item held the next intent about 1.7 days

Row 0cy. A want the first host's lead measured on 2026-12-08 through a Fable oracle, in the open plan on the host's main, on the planner text and runner of the build at `e16eb920`. The tip `2cb2b33e` holds them unchanged: `agent.md`, `run-plan-lint.cjs`, `run-intents.cjs` and `state-transition.cjs` match the host's installed copies (`diff -q` on Alpha, 2026-12-08 22:1xZ). It builds on item 1 of row 0bk. Line numbers read again at `dc180384` on 2026-12-25.

## What is wrong

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

1. **The edge rule asks only whether the later intent reads what the earlier adds.** "A file shared with a pending intent is an intent-level `depends_on_intents` edge only when the later intent calls, tests, extends or rewrites what the earlier adds" (`src/flows/inferno/agents/planner/agent.md:166`; the Codex copy is `src/flows/inferno/codex/skills/specsmd-inferno-planner/references/procedure.md:59`). Row 0bk sharpens that test to a real read. Neither weighs the size of what is read against what the edge waits for.
2. **The piece stays where the compile chain puts it.** Items that recompile one tree form a linear chain (`agent.md:166`). A small piece another intent reads lands at its place in that chain, also when it reads nothing of its intent's other items.
3. **The edge waits for the earlier intent to complete.** `claim` refuses `DEPENDS_UNMET` until every prerequisite is completed (`S/state-transition.cjs:264-284`). The later intent so waits for every item of the earlier one, its intent review, its gate and its ship, and not for the piece. Item 2 of row 0bk moves the wait onto the reading item, and that item still waits for the earlier intent's ship.
4. **The planner has the cheaper form and never reaches for it here.** A `direct:` block is the recipe for one small change that the launcher builds on the base (`agent.md:59`, `:70-73`). Nothing sends a piece that one intent creates and another reads to it.
5. **No line prints what an edge costs.** The plan's handoff says `Depends on: <intent-id>, because <one line>` (`agent.md:201`), and `select` prints `blocked <id>  waiting on <ids>` (`S/run-intents.cjs:190`). Neither names the piece, nor how many items, reviews, gates and ships the edge waits through for it.

## Evidence

- **The edge.** The host's planner run `370f68260` (2026-11-21 13:46:46Z) planned `the-first-start-wears-signal-arc` with an edge to `documents-wears-signal-arc`. Its state entry on the host's main `ac4afe834` names the reason in its DEPENDS line: "Documents (.sg-band)". Row 0bk's audit `2cc90cb24` kept it as a real read, and row 0bk's handoff lists `.sg-band` among the 17 edges that stayed.
- **The piece.** `.sg-band` comes from `dsa-the-licence-band-stands-over-the-head-as-the-family-draws-it`, item 12 of the 14 in documents' compile chain (the CHAIN line of its state entry). It is one medium item with four editable paths: `src/lib/license/LicenseStrip.svelte`, `src/lib/license/strip-render.test.ts`, `src/lib/brand/signal-arc/` and `e2e/license-activation.spec.ts`. Its notes say "this item adds one class".
- **It reads nothing else of its intent.** Its `depends_on` names item 11 for compile serialization only. Each of the eight paths its manifest reads (`context.required`, `patterns` and `tests`) stands on the host's main `ac4afe834` (`git cat-file -e`, 2026-12-08), and no item of documents creates one.
- **The cost.** The host's lead asked a Fable oracle on 2026-12-08, whose decision the host keeps in `tech-lead/oracle-chain-cut-20261208.md` (written 19:33:46Z). It cut the edge and moved the band to a direct build on main once Settings lands, the one prerequisite of the band still open. Its count: the first start's chain runs about 110 h after Settings ships, against 150 h with the edge, about 1.7 days (expectation). The plan, plan-lint and `select` showed none of that number.
- **The host's own rule fits it.** The host builds one small change directly and keeps intents for batches ("Small work is built directly; a batch is an intent", its `CLAUDE.md`).

## How to fix

The rule lives in plan-lint, where the planner meets it as it draws the edge: the planner repairs every finding `run.cjs plan-lint <id>` prints before it returns (`agent.md:188`). Both planners stand at their ceiling, 3165 of 3165 words on Claude and 2946 of 2946 on Codex (`src/__tests__/unit/inferno/text-budget.test.ts` at `1eb4a145`), so this row adds no word to the planner text. One sentence there changes, word for word (point 3). It reads row 0bk's `builds_on:`, which names the piece and the item that creates it, so it is built after item 1 of row 0bk and before its item 2.

1. **The cost line.** For each live edge of the linted intent, row 0bk's `edgeFindings` (`S/run-plan-edges.cjs`) also prints one line: `EDGE <intent> on <A> for <path>[:<symbol>]: <A>/<item> is item <k> of <n>; the edge waits for <open> open items of <A>, its intent review, its gate and its ship`. `<k>` is the item's place in A's ledger order and `<open>` counts A's items not completed. `select` prints the same wait on its blocked line, `blocked <id>  waiting on <A> (<open> of <n> items open) for <path>` (`S/run-intents.cjs:190`). A host that knows its hours per item reads the days from it.
   - The EDGE line is no finding. It prints as the `overlap` lines do (`overlapLine`, `S/run-plan-lint.cjs:405`) and leaves the exit at 0.
   - `select` reads the piece from the `builds_on` of the blocked intent's own item specs. A spec that is missing or cannot be read, or an edge without a `builds_on`, leaves the line as it prints today. `select` never fails on it.
2. **The extraction finding.** The item that `builds_on` names can land on the base first when it reads no path that another item of its own intent creates and the base lacks. That is the test `pathErrors` makes for an upstream owner (`S/run-manifest-paths.cjs:67-86`), here over the item's `context.required`, `context.patterns`, `context.tests`, `reads` and `builds_on`. plan-lint then prints `FINDING brief: <A>/<item> creates <path> and reads nothing else of <A>; plan it as a direct: block on the base ahead of both and drop the edge, or name why the edge stays in its builds_on keep:`. The finding applies only while A is pending, since a claimed intent's plan is its session's. A `builds_on` entry with `keep: <reason>` passes and still prints its EDGE line. A `builds_on` that names more than one item of A gives no such finding.
3. **The planner's way out.** On the finding, the planner writes the item as a `direct:` block (`agent.md:70-73`), takes it out of A (its spec, its state entry, and the `depends_on` of the item after it, which takes the item's own `depends_on`), and drops the later intent's edge. A `keep:` reason covers what a path cannot show, such as a symbol an earlier item of A adds to a file the base holds. The finding's own text carries these steps.
   - **It meets one rule of the planner text.** The planner may "never overwrite blind or rewrite another intent's entry" (`agent.md:186` and its copies), and this step takes an item out of A's entry. The sentence there gains the exception, in place of words it holds now: another intent's entry only where a plan-lint finding names it.
   - **The item's success criterion goes with it.** An `SC-<n>` that only this item delivers is then delivered by nobody, which `coverageFindings` reports (`S/run-plan-lint.cjs:309`). Its criterion and its Item Map row leave A's brief and go into the `direct:` block. A criterion another item also delivers stays.
   - **Nothing waits for the direct build in the ledger.** The later intent's reading item gets a `probes:` line on the symbol, so its dispatch shows it when the direct build has not landed.
4. **The tests**, in row 0bk's `S/run-plan-edges.test.cjs` on its `card-ledger` fixture, with a second item in `card-ledger`:
   - an edge whose `builds_on` names `ledger-store`, which reads only paths the base holds, gives the one extraction finding and its EDGE line;
   - the same edge with `keep:` gives no finding and the EDGE line;
   - a creating item that reads a path the other item of its intent creates gives the EDGE line and no finding;
   - a prerequisite in progress gives the EDGE line and no finding;
   - in `S/run.test.cjs`, where the tests of `select` stand, it prints the blocked line with the open count and the path, and the line of today when the item's spec is gone;
   - an A whose item is taken out with its criterion and Item Map row passes plan-lint, and one whose criterion stayed behind gives the coverage finding.

## What it meets

- **Item 1 of row 0bk** comes first: this row reads its `builds_on:` and stands in its `edgeFindings`. That check runs at `plan-lint` and never at `frontier`, so the EDGE line and the extraction finding do too.
- **Item 2 of row 0bk** comes after: it keeps the blocked line of `select` for an intent that is held whole, and this row's text stands on that line.
- **Row 0ag** changes the order of the lines `select` prints and adds a `busy` list. This row changes the text of one line there.
- **Rows 0ba, 0bi and 0bj** change the same planner text. The one sentence of point 3 goes in with them.

## Until it is built

The host's lead reads each new intent edge of a plan before the plan lands. When the piece an edge waits for is one item that reads nothing else of its intent, that item goes to main as a direct build ahead of both intents and the edge goes, as on 2026-12-08. Each edge the lead keeps gets its wait in items in the brief's DEPENDS line.
