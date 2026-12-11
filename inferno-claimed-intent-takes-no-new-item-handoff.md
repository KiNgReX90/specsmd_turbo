# Handoff: a claimed intent has no documented way to take a new item, since the planner appends only into a pending intent and `state-transition.cjs` has no verb for it

Row 0ba. Met on the first host on 2026-11-21 by the Omega session `licence-forbids` (its outbox line 96), on the build at `a8873ebb`; the tip `aa221d96` holds the same texts.

## What is wrong

1. **The planner's append is for a pending intent.** Its `integrate` class extends "a `pending` intent" in APPEND mode (`src/flows/inferno/agents/planner/agent.md:92`, the same at `src/flows/inferno/commands/inferno-planner.md:92`). A claimed intent is `in_progress`, so no text covers it.
2. **The single writer has no verb for it.** `state-transition.cjs` takes claim, unclaim, block, unblock, complete, defer, review, close, archive and check (`S/state-transition.cjs:349-364`), and the orchestrator is told never to hand-edit the ledger. A run that finds it needs one more item has no named path.
3. **Mechanically it already works.** The session's planner appended the item on the run branch, and `plan-lint` and `frontier` read it clean. A session that does not think of that hand-edits `state.yaml`, which the orchestrator's rules forbid.

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Row 0ba is not P5 in section 4, which decides whether new scope found in the review loop should become a new item. This row is only how an item is added to a claimed intent once that is decided.

## Evidence

- The session's FLOW line, verbatim: "FLOW state-transition.cjs has no add-item for a claimed intent | evidence: its usage lists claim/unclaim/block/complete/review/defer/close/archive/check only | workaround: the planner appended nru-the-update-host-and-the-scope-check-reserve-the-content-from-mining in APPEND mode on my branch (plan-lint clean, frontier 0), committed as spec bcc4ae3c1".
- The lines above, read on the tip 2026-11-21.

### Met again, 2026-12-09: an edge of a claimed intent's item that no writer may drop

On Omega, intent `a-help-says-what-to-enter-first-and-a-long-one-folds-behind-read-more`, build `e16eb920`, whose planner and orchestrator texts and `S/state-cli.cjs` the tip holds unchanged.

- **The session's FLOW line**, Omega outbox, 16:2xZ, verbatim: "FLOW no writer drops a depends_on edge of a claimed intent's item whose reason the base already holds, and the planner may not hand-edit state.yaml | evidence: item 1 hlp-the-free-check-keeps-a-helps-line-breaks went INVALID (the free check intent landed its pre-line rules), the repaired plan (dda3106ec) has item 2 needing no file of item 1, yet the edge item2->item1 stays | workaround: item 1 shrank to its node guard and runs first; item 2 waits on it, about 45 min on the critical path".
- **The repair.** The intent was claimed at `da963d557` (16:11Z). Another intent had landed `white-space: pre-line` on both help rules on the base, so the repair `dda3106ec` (16:28Z) shrank item 1 to one file, `site/test/check.test.mjs`. Item 2, `hlp-scope-helps-lead-with-what-to-enter-and-every-limit`, edits none of item 1's files, and its own spec says so: "The ledger edge on `hlp-the-free-check-keeps-a-helps-line-breaks` carries no file and no behaviour" and "held by the ledger only; the two items share no file". The ledger and the spec front matter still hold `depends_on: [hlp-the-free-check-keeps-a-helps-line-breaks]`.
- **No writer may drop it.** The planner writes an entry `pending` and "preserve[s] every work-item dependency" (`src/flows/inferno/agents/planner/agent.md:183`, the same at `src/flows/inferno/commands/inferno-planner.md:183`). The orchestrator may never hand-edit `state.yaml` (`agents/orchestrator/agent.md:22`). The one verb that rewrites an item edge is `defer-item --rewire`, and only for a deferred item that no builder was dispatched on (`S/state-cli.cjs:60-68`). Item 1 stays in the intent and was built at `eff88d234` (16:31Z).
- **The cost.** Item 2 waits for item 1's review and integrate before its builder may start. The session's expectation is about 45 min on the critical path, which depends on how long that integrate's suites run.

## How to fix

1. **The planner's append takes a claimed intent.** In `agent.md` and `inferno-planner.md`, `integrate` covers an `in_progress` intent too. It writes in that intent's run tree and on its run branch, never on the base, and wires the new item behind the items it depends on. `plan-lint` and the plan-time cross-check run as for a pending intent.
2. **The orchestrator names it.** One line in the orchestrator's procedure: a new item for the claimed intent goes through the planner launcher in the run tree, and the ledger is never edited by hand.
3. **A repair of a claimed intent rewires an edge whose reason is gone (added 2026-12-09).** A new verb, `state-transition.cjs rewire-item --intent <id> --item <a> --depends-on <b,c|none> --reason "<why>"`, changes one pending item's `depends_on` in the ledger and in its spec front matter together, the way `defer-item --rewire` does (`parseRewires` and `specEdits`, `S/state-defer.cjs:55-73`, `:178-196`, specs written first and put back when the ledger write is refused, `:24-25`), and refuses an item a builder was dispatched on, a completed one, an id outside the intent and a cycle. The planner text's line 183 names it as the one way a repair drops or moves an edge of a claimed intent, with the evidence that the dependent no longer reads a file, symbol or behaviour its dependency creates (row 0bk's evidence rule, for items). `plan-lint` and `frontier` run after it as after any repair.

Tests, beside `src/__tests__/unit/inferno/inferno-flow.test.ts`:

- The planner text's `integrate` class names an `in_progress` intent and its run branch.
- The orchestrator text names the planner for a new item of the claimed intent.
- Beside `S/state-transition-defer.test.cjs`, a new `S/state-transition-rewire.test.cjs` on `S/state-defer-fixture.cjs`: a pending item's edge dropped with `none` leaves the ledger and its spec with `depends_on: []`, frontier lists it ready, and the verb refuses a dispatched item, a completed item and an edge that closes a cycle.

## Which part is the flow and which the host

All of it is the flow's. Nothing here is for the builder of the row on the host's side.

## Until it is built

On the host: a new item for a claimed intent is written by the planner launcher in APPEND mode in the run tree, committed on the run branch, then checked with `plan-lint` and `frontier`. Never by a hand edit of `state.yaml`.

An edge of a claimed intent's item whose reason a repair took away stays in the ledger until the verb exists (2026-12-09). The dependent waits for its dependency's review and integrate as the edge says, and the dependency is kept as small as the repair leaves it, so that wait is short.
