# Handoff: the planner turns a shared file, a regenerated seal or a wanted order into a depends_on_intents edge, and nothing asks an edge what the later intent reads that the earlier one creates, so 17 of one host's 34 edges held intents back and moved its end estimate by five days

Row 0bk. Measured on the first host on 2026-11-24 in its open plan on `main`, written by five planner runs on the planner text of the build installed there. The tip `0f29e1b3` holds the same `src/` as that build, `a8873ebb` (`git diff --stat a8873ebb 0f29e1b3 -- src` is empty). Read again on 2026-12-25 at `2c6ab7cf`, after groups 1 to 11 were built: the defect stands, the fix below was corrected and cut into two work items, and every line number is that tip's. Nothing here asks for a Codex text or a Codex test, since the owner uses that host no longer. Nothing here was run on a scratch copy. Files under `src/lib/`, `docs/` and `definitions/` in the evidence are the first host's: nothing is built there.

## What is wrong

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

1. **"Depend" has no test, and the edge rule starts from a shared file.** "**depend**: a distinct deliverable that must run after another." (`src/flows/inferno/agents/planner/agent.md:91`). "A file shared with a pending intent is an intent-level `depends_on_intents` edge only when the later intent calls, tests, extends or rewrites what the earlier adds; it may point at an `on_hold` intent, never at a completed one or in a cycle." (`:164`, both the same in `src/flows/inferno/commands/inferno-planner.md`). Any later edit of a shared file extends or rewrites what the earlier adds, and "must run after" takes any order a planner prefers. The classify step meets other intents only through file overlap: "by title first: read an entry's printed lines, then sweep its files, only for a plausible overlap" (`agent.md:86`).
2. **An edge's reason is prose that nothing reads.** "every dependency names what makes it real" (`agent.md:15`) is the only demand for evidence. It lands in the entry comment's cross-intent decisions (`:182`), the handoff's `Depends on: <intent-id>, because <one line>` (`:199`) and a brief paragraph. The brief's front matter `depends_on` (`src/flows/inferno/agents/planner/templates/brief.md.hbs:5`) and the state's `depends_on_intents` hold ids only.
3. **A manifest cannot hold a real cross-intent read.** `pathErrors` (`S/run-manifest-paths.cjs:72`) refuses a `context.required` or `reads` path the base lacks unless an upstream item of the same intent owns it. So an item cannot cite the file another intent creates, and the one true reason for an edge has no place a script could check.
4. **Nothing checks an edge.** `S/run-plan-lint.cjs` reads the items' `depends_on` (`:242`, `:251-253`, `reach` at `:321`) and never `depends_on_intents` or a brief's `depends_on`. Its `overlaps` (`:332`) compares the items of one intent. `S/run-scan-plan.cjs` and the scanner's plan cross-check (`src/flows/inferno/agents/scanner/agent.md:36-52`) check no edge.
5. **Each edge holds the later intent through the earlier one's whole run.** `claim` refuses with `DEPENDS_UNMET` until every prerequisite is completed (`S/state-transition.cjs:267-287`), and `select` prints `blocked <id>  waiting on <ids>` (`S/run-intents.cjs:189`). The plan's cross-check waits with exit 3 while a prerequisite is unmerged (`unmergedBase`, `S/run-scan.cjs:243`, `:266-276`). A false edge so costs the earlier intent's build, reviews, gate and ship, and a chain of them runs a plan in series.

## Evidence

- **The audit.** Host commit `2cc90cb24` on `main` (2026-11-24 12:30:04Z, "cut 17 intent edges that only shared files or an order") took 17 of the 34 edges out of `.specs-inferno/state.yaml`. The 34 stood on the 29 entries not completed (20 pending, 4 in progress, 5 blocked). Of the 17 cut, 12 pointed at pending intents, 2 at intents in progress, 1 at a blocked one and 2 at shipped ones. Counted with a parse of the file at `2cc90cb24^` and at `2cc90cb24` (each entry's `- id:`, `status:` and `depends_on_intents` list). Nine briefs say, per cut edge, why it went.
- **What the cut edges stood on**, quoted from those briefs before and after the audit:
  - A regenerated seal. "The first update's regulatory intents run in one chain because each reseals `definitions/pack-manifest.json`." Three edges: the declaration intent after the vulnerability policy, the technical documentation after the declaration, the support period after the technical documentation. The audit: "no item here reads what it adds; the two share the declaration template and the pack seal, and the second to land folds the other in and reseals."
  - Shared files, lists and pins. The Inventory restyle after My products: "the compound lists and `scope.test.ts` are shared files each opt-in adds its root to". The presses sweep after the help intent: "`HelpPress.svelte` and `Field.svelte` are shared files". The Maintain licence after Settings, which "owns `LicencePanel.svelte` and creates `LicenceValidity.svelte`": "the panel item edits whichever of `LicencePanel.svelte` and `LicenceValidity.svelte` holds the row when it runs". A site intent after a site intent blocked until the launch, over one heading pin that "already stands on main": "whichever lands second moves the pin".
  - What the earlier restyle landed. Documents after My products, the Inventory and the licence slot: "it routes the heads that stand on main when it runs, and whichever of the three lands later draws its head through `HeadReading`", and "the head's press carries the lines on the tree it starts from".
  - A sweep mid-chain. Documents and the first start after the presses sweep: "each draws its presses through today's `Button` and styles none, and this sweep holds them whichever lands first". The sweep itself stays after the five page intents whose scoped press rules it lifts.
- **What stayed.** 17 edges, where the later intent reads a file, role or field the earlier one creates: `form-frame.css` and `checklist-chapters.css`, `roles.css` and `Notice`'s title, `.sg-band`, `capacity.ts` and `LicenseStrip`'s band state, the field `basis`, migration 0057 (the audit's commit message).
- **Where the cut edges came from.** Five planner runs, all on a planner text that carried the rule of `agent.md:166` (on the host since its reinstall `8f2f76530` of 2026-11-10): `068356f2b` (2026-11-17, the first update planned as 13 intents: the seal chain and two site edges), `d32be2820` (2026-11-20, the Inventory: 1), `c713354ac` (2026-11-20, Maintain: 1), `7936dce64` (2026-11-21, the presses and Documents: 5) and `370f68260` (2026-11-21, the first start: 3). Found as the first commit whose brief front matter holds each cut id. The other two are the Inventory's edge to Settings, which stood in its state entry only, and the first start's edge to the product page, which had shipped.
- **The cost.** The host's lead puts the end of the open plan at about 3 Dec with the edges cut and at about 8 Dec with them standing (its FLOW line of 2026-11-24). Each cut edge held its intent's claim until the prerequisite shipped.
- **The host asks for none of it.** No host file names intent edges or orders intents by file (grep for `depends_on_intents`, `reseal`, `one chain` and `intent-level` over `CLAUDE.md`, `AGENTS.md`, `docs/WORKING-AGREEMENT.md`, `.specs-inferno/config.yaml` and `.specs-inferno/standards/` on `main`). The config's `reseal` (`.specs-inferno/config.yaml:37-42`) serves the mutant runner. The host's working agreement says the opposite: "A merge conflict, a rebase, a file another branch also touched: those you read, reconcile so both goals survive, verify, and move on" (`docs/WORKING-AGREEMENT.md:122-125`).

## How to fix

One test decides an edge: an item of the later intent reads a file, symbol, field or migration that an item of the earlier intent creates and the base lacks. A shared file, a shared list or pin, a regenerated seal or manifest and a look one restyle extends are folds the second to land resolves. A sweep waits for the surfaces whose rules it lifts, since it reads what they create, and no surface waits for a sweep it reads nothing from, so a sweep goes last and never mid-chain.

**Two work items, in this order.** Item 1 is the evidence: the rule text, `builds_on:` and the lint. Item 2 moves the hold from the intent to the item that reads. Row 0cy goes between them, since it stands in item 1's code and item 2 changes the line of `select` it prints on.

### Item 1: an edge names what it reads (size M)

1. **The rule text.** In `agent.md` and its copy `commands/inferno-planner.md`:
   - `:91`: "must run after another" becomes "reads what another creates". Ten words before and after.
   - `:164` becomes: "**Ownership is recorded truthfully.** Items that recompile one tree form a linear chain, labelled compile serialization in the technical notes. A `depends_on_intents` edge needs an item whose `builds_on:` names a file, symbol, field or migration that an item of the prerequisite creates and the base lacks; shared files, lists, pins and regenerated manifests are folds the second to land resolves, never edges, and a sweep goes last. Prefer disjoint ownership." Seventy words before and after.
   - The `on_hold`, completed and cycle clause leaves the text. The lint holds it (point 4).
2. **The budget.** The Claude planner stands at its ceiling, 3165 of 3165 words (`src/__tests__/unit/inferno/text-budget.test.ts:35`), and point 1 spends nothing.
3. **The evidence.** An item's manifest gets `builds_on:`, a list of entries with `intent`, `item`, `path` and an optional `symbol`, written as `reads:` is.
   - The template `src/flows/inferno/agents/planner/templates/work-item.md.hbs` gets the block after the `reads` block (`:102-110`), with a comment that names the four keys. No planner text carries the form. The lint's finding does (point 4).
   - `lib.readItemSpec` parses the manifest already. `loadItems` (`S/run-frontier.cjs:80`) and the call at `S/run-plan-lint.cjs:386` pass `builds_on` on to `pathErrors` (`S/run-manifest-paths.cjs:72`).
   - `pathErrors` lets a missing path pass when the item's own `builds_on` names it and that intent is live and not completed in the tree's ledger. Once the intent is completed or archived the check holds again, as it does for an owner in the same intent (`check`, `:77`), so a file nobody created is still caught before the item starts. The same check then holds the entry's `symbol`: a file that lacks it as a whole word is refused, and the message names the intent that was to add it.
4. **The lint.** A new module `S/run-plan-edges.cjs` with `edgeFindings(tree, ledger, intent, manifests)`. `editableReader` (`S/run-manifest-paths.cjs:50`) gets exported for it. For each id in the linted intent's `depends_on_intents` that is live and not completed:
   - an open item names that intent in `builds_on`;
   - each entry has `intent` and `path`, and names an item of that intent whose `ownership.editable` holds the path. A prerequisite that has no work item yet, such as an `on_hold` entry, needs no `item`;
   - the tree lacks the path, or the file lacks the named symbol as a whole word;
   - the item's own `context.required`, `reads` or `ownership.editable` cites the path.

   It also refuses an id neither the ledger nor the archive holds, and a cycle over `depends_on_intents`. An edge to a completed or archived intent is history and passes. It reads the archive through `archivePaths` and `archivedIds` (`S/state-archive.cjs`) and never through `S/run-intents.cjs`, which would close a require cycle through `S/run-frontier.cjs`. The findings, in the file's form:
   - `FINDING brief: depends on <A>, but no item names it in builds_on (entries of intent, item, path and symbol); a shared file, list, pin or manifest is a fold, never an edge`
   - `FINDING <item>: builds_on <path>, which the base already holds; name the symbol <A>/<item> adds, or drop the edge`
5. **The edge a plan leaves out.** `edgeFindings` also reads each open item's `ownership.editable`. An entry that is one file, no folder and no glob, that the tree lacks and that an item of another live intent, not completed, owns too, is a finding: `FINDING <item>: owns <path>, which the base lacks and <B>/<item> creates; name it in builds_on with an edge to <B>, or take it out of ownership`. The item passes when it names that intent in `builds_on` and the linted intent's `depends_on_intents` holds it. No finding when the other intent already waits on this one, directly or through others, since the edge would then close a cycle.
6. **Where it runs.** `planLint` (`S/run-plan-lint.cjs:413`) runs it, after its return for an old-form plan, which is never refused (`:418`). `frontierFindings` (`:409`) does not. The edges are judged when a plan is written. A run under way must not stop because a piece landed on the base meanwhile, and the frontier keeps its own check of the paths (point 3). The module's head comment says the frontier "runs the same check" (`:6`), so it gets this one exception.
7. **The tests**, in a new `S/run-plan-edges.test.cjs`, on the helpers of `S/run-plan-lint-fixture.cjs` (`item` at `:61`, `ledger` at `:152`, `plan` at `:180`, `assertOneFinding` at `:206`). `ledger` takes a prerequisite intent `card-ledger` with an item `ledger-store`. Each is red on the tip:
   - an edge whose `builds_on` names a symbol the base lacks in a file the base holds passes, and so does a new path that `context.required` cites;
   - an edge whose only evidence is a path both intents own and the base holds is refused, `/the base already holds/`;
   - a regenerated manifest the base holds (`definitions/pack-manifest.json`, written in the fixture) is refused, with no symbol and with a symbol the file already holds;
   - an edge no item names in `builds_on` is refused, `/no item names it in builds_on/`;
   - a path no item of the prerequisite owns is refused, and so are an unknown id and a cycle;
   - a completed prerequisite gives no finding;
   - an owned new path that `ledger-store` owns too gives the one finding of point 5 without `builds_on` and edge, passes with both, passes with the path on the base, and passes when `card-ledger` waits on the linted intent;
   - `frontier` on a claimed intent prints no edge finding, and names a `builds_on` path that is still missing once its intent is completed.

   The text pin goes into `src/flows/inferno/agents/planner/scripts/team-work-item-contract.test.cjs` beside the `writes` pin (`:144`), for `agentPath` alone: the planner text holds `builds_on:` and "never edges", and the template holds the block.

`evals/planner-ab` is not owed here. The standing rule under section 2 of the index asks for it before a text is ported to the other host, and nothing is ported.

### Item 2: an edge holds the item that reads (size M, after item 1 and row 0cy)

The second section below has the case. Without this item a true edge still holds every item of the later intent.

1. **One function decides**, `heldItems` in a new `S/state-holds.cjs`: which open items name an unmet intent in `builds_on`, and which reach such an item through `depends_on`. It reads the specs with `S/run-item-spec.cjs`, which loads only the error and YAML modules, so `S/state-transition.cjs` can load it without a cycle. The whole intent stays held, as today, when an unmet intent is named by no open item, when a spec cannot be read, or when no open item is free. So a plan from before `builds_on` keeps its refusal.
2. **`claim`** (`claimIntent`, `S/state-transition.cjs:280-287`) refuses `DEPENDS_UNMET` only when the whole intent is held. It reads the specs beside the ledger file it writes. Else it claims, and `run.cjs claim` prints `held <item> on intent <A>` for each item that waits.
3. **`select`** asks the same function. The intent stands under `claimable`, with `holds <item> for <A>` behind it. An `in_progress` intent whose open items are all held, read in its own worktree's ledger, prints `waiting <id>  on <A> for <item>` and no `recover` line (`S/run-intents.cjs:160`, `:180`), since no session has to recover it.
4. **The hold itself stands in `releases`** (`S/run-release.cjs:53`), the one rule `frontier` prints as `waiting` and `dispatch-log` refuses with. Its `holds(item)` (`:66`) also returns `{ intent: <A>, path }` for each `builds_on` entry whose intent is live and not completed in the tree's ledger.
   - `frontier` prints `waiting <item> on intent <A>` (`S/run-frontier.cjs:259-260`). `loadItems` hands `builds_on` on already, by item 1.
   - `refuseWaiting` (`S/run-dispatch-round.cjs:46`) hands `builds_on` on beside `ownership` (`:54`), and `heldWhy` (`:35`) gets the words for an intent: "intent <A>, which has not shipped".
   - The tree's ledger changes only when a fold brings the base in, and that fold brings the piece too. When nothing is ready, dispatched or built and only such items are left, one line more says how: `once <A> has shipped, run <integrate call without an item> to fold the base in` (`integrateAgainCall(tree, [])`, `S/run-call.cjs:157`).
5. **The wiring check keeps its hold.** `prerequisiteManifests` (`S/run-prerequisites.cjs`) counts what a prerequisite provides as landed, "since the claim refuses the consumer's intent until each prerequisite is complete". That reason goes with this item. So the manifests of an intent that is live and not completed count only for the items it holds, and those behind them. `frontier` (`S/run-frontier.cjs:164-165`) calls `wiringErrors` twice: once for the held items with every manifest, once for the free ones without those of an unmet intent. A free item that consumes such a command, table or event is then `INVALID`, and its fix is a `builds_on` entry.
6. **The cross-check.** `unmergedBase` (`S/run-scan.cjs:243`) returns nothing for an intent `claim` would take, so its plan is read before it is built. `passBrief` (`S/run-scan-plan.cjs:69`) then names each held item with its `builds_on` paths, and says that such a path missing from the tree is no finding. What the item claims about that piece is read at its dispatch, when the piece stands in the tree.
   - That is the slice check, `scan --item`, and today it skips an item with no `depends_on` predecessor (`itemDispatch`, `S/run-scan-item.cjs:110`). An item with a `builds_on` entry gets it too, and a kept line that says it has no predecessor does not count for it (`sliceReceipt`). Its brief names each entry's path and symbol beside the predecessors, and says that they came in with the base, since `git diff <base>..HEAD` (`:84`) does not show them.
   - The sentence "A plan that builds on an unmerged intent is not checked: its cross-check waits for that merge, then runs against the real tree." in `claude/commands/inferno-planner.md:28` becomes "A plan whose every item waits on an unmerged intent is checked after that merge, against the real tree."
7. **The place in the chain.** An item that waits holds every item behind it. `plan-lint` prints one line for it, beside the `overlap` lines and no finding: `hold <item> waits for <A>, and <n> items wait behind it: put it last in its chain unless they read what it makes`. So the planner text needs no word for it.
8. **The tests**, each red on the tip:
   - `S/state-transition-claim.test.cjs`: the case at `:57` keeps its refusal, and a new one claims an intent with one held item and one free one. An intent whose edge no item names is still refused.
   - `S/run-release.test.cjs` and `S/run-dispatch-round.test.cjs`: the held item waits while its sibling is ready, `dispatch-log` refuses it with `WAITING` and names the intent, and both let it go once the prerequisite is completed in the tree's ledger. The fold line stands when nothing else is left.
   - A free item that consumes what an unmet intent provides is `INVALID`, and a held one is not.
   - `S/run.test.cjs`, where the tests of `select` stand: the three lines of point 3.
   - `S/run-scan-plan.test.cjs`: exit 3 for an intent that is held whole, and a pass brief with the held item for one that is not. `S/run-scan-item.test.cjs`: an item with `builds_on` and no predecessor gets its check, with the entry in the brief.
   - `S/run-plan-edges.test.cjs`: the `hold` line, and none when the item is last.

### What must not change

- `claim` still refuses an unknown prerequisite with `DEPENDS_UNKNOWN`, and an intent that is held whole.
- No builder gets an item before the piece it reads stands in its tree.
- An old-form plan and an edge to a completed or archived intent give no finding.
- An intent with a held item ends as one with any open item does: `ship` refuses it until the intent is completed (`S/run-ship.cjs:76`).

### Decided on 2026-12-25

- **Edge findings at `plan-lint` only, not at `frontier`.** The other way stops a whole run when a piece reaches the base early by a direct build. What still catches a missing piece at the frontier is `pathErrors`, and what still holds the item is `releases`.
- **The release of a held item is the prerequisite's completion in the tree's ledger**, and not the path alone. A path can stand in the tree half built, on a fold of something else.
- **The cross-check runs before the claim, with the held items in it.** The other way, waiting for the merge, would let an intent be built with no cross-check.

## Two more gaps in the first host's open plan

Met on the first host on 2026-11-25 by its lead's oracle (03:42Z), in the open plan on its `main` at `6eb7cef7a`. The host's lines are of that commit, the flow's lines of the tip `2c6ab7cf`.

### A real cross-intent edit stands with no edge, and nothing finds the edge missing

The row's lint checks each edge a plan writes. It finds no edge a plan leaves out.

- The item `fsa-the-introduction-has-two-steps-and-welcome-names-the-four-tasks` of the intent `the-first-start-wears-signal-arc` holds `src/lib/walkthrough/step-slide.test.ts` in `ownership.editable` (its spec, line 121).
- `main` lacks that file (`git cat-file -t origin/main:src/lib/walkthrough/step-slide.test.ts` fails).
- The item `mte-the-walkthrough-step-slides-when-motion-is-earned` of the pending intent `every-machine-starts-on-the-cut-and-earns-its-motion` creates it (its spec, line 33, "(new, injected clock and `earnedNow`)", and its ownership, line 105).
- The first item rewrites what the second creates: "Breaks: `src/lib/walkthrough/step-slide.test.ts` :: the motion intent's cases that slide to How it works and Watch, rewritten to Welcome and Appearance" (its spec, line 64).
- Its notes still say the file was "landed before this intent by its edge" (line 152).
- The host's audit `2cc90cb24` (2026-11-24 12:30:04 UTC), made by hand as this row's "Until it is built" asks, cut that edge as "shared files only".
- `state.yaml` on `main` holds no edge from the first intent to the second (`depends_on_intents`, lines 2185-2188).
- Of the 14 items of the first intent, this is the only one that owns a path `main` lacks and an item of the motion intent owns, measured with a parse of both intents' `ownership.editable` on `main`. The seven other paths both intents own stand on `main` and are folds.
- `pathErrors` checks only `context.required` and `reads` (`S/run-manifest-paths.cjs:87-89`), and `lintPlan` hands it only those two (`S/run-plan-lint.cjs:386`).
- `overlaps` compares the items of one intent (`S/run-plan-lint.cjs:332-345`).
- So an owned path the base lacks reads as a file the item creates, also when an item of another open intent creates it.
- The row's `builds_on` check and its `pathErrors` change read `context.required`, `reads` and the edges that exist, so this item, which cites the file only in its ownership, passes them.

The fix is point 5 of item 1.

### An edge holds every item of the later intent for one item's read

- With the edge restored as the host's oracle asks (`every-machine-starts-on-the-cut-and-earns-its-motion: src/lib/walkthrough/step-slide.test.ts`, in the row's own form), one item of 14 reads what the motion intent creates.
- `claim` still refuses the whole intent with `DEPENDS_UNMET` until the motion intent is completed (`S/state-transition.cjs:280-287`), and `select` prints it `blocked` (`S/run-intents.cjs:189`).
- An item's `depends_on` names only items of its own intent: the frontier readies an item when `releases` finds each of them landed or committed (`S/run-release.cjs:66-73`). A host has no way to hold one item on another intent.
- The motion intent has 15 items and walks its cases on machines that still need weston, per the same oracle. Its run, gate and ship are the hold.
- The 14 items form one linear compile chain, and the reading item is its root (`depends_on: []`, every other item reaches it through `depends_on`). So an item-level hold pays here only when the planner places the reading item last in its chain.
- The first intent also waits on three other open intents (`state.yaml` lines 2186-2188), so on this plan the edge costs time only when the motion intent ships after all three.

The fix is item 2.

**Until it is built.** An owned path the base lacks that an item of another open intent creates keeps its edge; the first host restores `every-machine-starts-on-the-cut-and-earns-its-motion` for `src/lib/walkthrough/step-slide.test.ts`, which its audit `2cc90cb24` had cut. The planner places the item that reads such a path last in its compile chain.

## Until it is built

The host's planner briefs carry: "An intent edge stands only where an item of the later intent reads a file, symbol, field or migration that an item of the earlier intent creates and `main` lacks. Name it in the brief's order paragraph as `<intent>: <path>:<symbol>`. A shared file, a reseal of the pack, a shared list or pin, a look one restyle extends and a sweep are folds the second to land resolves, never edges, and a sweep goes after the surfaces it rewrites." The lead checks each new edge of a plan against that before the plan lands.
