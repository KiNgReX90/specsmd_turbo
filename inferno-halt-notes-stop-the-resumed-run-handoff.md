# Handoff: the halt notes a halted run writes stay in its tree as untracked files that nothing removes, and every whole-tree dirt check refuses them, so the resumed run stops at its intent review until someone deletes them by hand

Row 0cl. Found on the first host on 2026-12-02, in a read of the build at `a8873ebb` for the host's question whether a halted intent can resume on another machine, and measured on Alpha. No session has met it yet. Since 2026-12-02 the host halts the run on its Omega machine before each power-off, so every such resume will meet it. The tip `1eb4a145` holds the same code and texts, read there on 2026-12-24.

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of the tip.

## What is wrong

1. **The halt writes notes into the tree and nothing takes them out.** On a budget denial the orchestrator writes `.specs-inferno/halt-notes/_intent-{id}.md` (`agents/orchestrator/agent.md:105`), and a builder writes `.specs-inferno/halt-notes/<work_item_id>.md` (`agents/builder/agent.md:111`, and line 111 of the cheap and escalate builders). Neither is committed, since the halt allows "no other tool call, no ledger edit" (`agent.md:105`). The recovery reads them: "A halt note under `.specs-inferno/halt-notes/` for that intent is where the resume starts" (`:37`), and "On re-invocation or recovery, read the halt note" (`:105`). No text says to remove them, and no script reads, moves or deletes them. `S/run-oracle-route.cjs:105-112` names them only in a refusal's words.
2. **Every whole-tree dirt check refuses them.** `dirtyPaths` returns every path of `git status --porcelain` but the prefixes its caller allows (`S/run-lib.cjs:75-90`). `refuseDirty` allows none (`S/run-gate.cjs:39-53`). The gate and the steps beside it call it (`:162`, `:251`, `:365`, `:396`), and so does the intent review before its fold (`S/run-intent-review.cjs:221`). The intent review's record leaves out only its own review file (`:199-203`). Mutate (`S/run-mutate.cjs:58`, `S/run-mutate-batch.cjs:344`), the ship (`S/run-ship.cjs:95`) and the teardown (`:245`) refuse them the same way. The ledger rule keeps them out of integrate's scope and out of an item's own files, so the resumed run builds and integrates every item and then stops at its intent review.
3. **The refusal's way on loses the record or ships it.** The refusal says "commit or discard it". A note committed on the run branch reaches the base at the ship. A note deleted before each resumed builder has read its own loses what that builder was told to assess. A note left in the tree is read by the next recovery of that intent as where it starts (`agent.md:37`), though it tells of an older halt.

## Evidence

- Measured on Alpha at 12:06Z on 2026-12-02, in a scratch repository with the build's own `S/run-lib.cjs`. With every change committed and only `.specs-inferno/halt-notes/_intent-x.md` written, `git status --porcelain` printed `?? .specs-inferno/halt-notes/` and `dirtyPaths` returned `[".specs-inferno/halt-notes/"]`, which `refuseDirty` refuses as `DIRTY`.
- Replayed on Alpha between 11:51Z and 12:02Z on 2026-12-02 with the flow's own fixture (`S/run-fixture.cjs`, intent `gamma`), halted with two items' edits uncommitted and the notes written. `gate` printed `ERROR [DIRTY] ... src/b.ts, .specs-inferno/halt-notes/, src/g.ts`.
- The host ignores nothing under `.specs-inferno/`: `git check-ignore` of the note's path exits 1 in its primary checkout.

## How to fix

1. **The resume takes the notes out of the tree once it has read them.** `state-transition.cjs check --intent <id>`, the first step of a recovery (`agent.md:37`), moves that intent's halt notes into the tree's git dir (`git rev-parse --git-path inferno-halt-notes/<stamp>/`) and prints each new path. The orchestrator text points each resumed builder at its note's new path (`agent.md:105`). After that no dirt check meets a note, and the next recovery finds no stale one.
   - **Only that intent's notes**: `_intent-<id>.md` and `<item-id>.md` for each item its ledger entry holds. The primary checkout may hold the note of another intent.
   - **Only in the command.** The move stands in the `command === 'check'` branch of `S/state-cli.cjs:265`, never in the `check` function of `S/state-check.cjs`. `select` calls that function for every recovery candidate (`checkLine`, `S/run-intents.cjs:84`), so a move there would take the notes away before anyone resumes. The module's own doc says that it never writes, and that stays true.
   - `--json` carries the new paths under `notes`, and the exit code stays that of the drift.
   - The orchestrator runs `check` again when it reconciles (`agent.md:114`). There is no note left then, and it prints none.
   - **The question note goes the same way.** An oracle that settles nothing leaves its question in `.specs-inferno/halt-notes/<item-id>.md` (`agent.md:97`) while the rest builds. That note is also untracked, and it is written in a run that is not halted. The same command takes it out once it is written, and `agent.md:97` says so in one clause.
   - The Codex procedure runs `check` at the same step (`codex/skills/specsmd-inferno/references/procedure.md:41-47`), so it needs no more words.
2. **A note left in the tree is named with that step.** `refuseDirty` and the intent review's record name a path under `.specs-inferno/halt-notes/` apart from the rest: "a halt note no resume has taken out: run `state-transition.cjs check --intent <id>`".
3. **The tests.** In `S/state-transition-check.test.cjs`: a fixture run halted with the intent's note and one item's note, then `check`. The tree holds no note, both read back at the printed paths, and the intent review and `gate` meet no `DIRTY`. A note of another intent beside them stays where it is, and `run.cjs select` alone moves nothing. In `S/run-gate.test.cjs`: a note written after `check` is refused, and the refusal names the step.

## Until it is built

A resumed session deletes `.specs-inferno/halt-notes/` from its tree once every resumed builder has read its note, before the intent review, and never commits it. A run moved to another machine never restores the notes into its tree and reads them from the commit that carried them.
