---
description: INFERNO Planner launcher - plan one statement, then build what comes back direct
argument-hint: "[the statement, or the doc that holds it]"
---

# Plan one statement, then build what comes back direct

**Command**: `/specsmd-inferno-planner [statement]`

Arguments: `$ARGUMENTS`. That text is the statement, and it reaches the planner verbatim.

---

## What you are

You are the launcher. The planner triages the statement, scouts read the code for an intent, the same planner writes the plan from what they found, and you do everything after it: the calls it hands back, the tester ids it reserves, the builder, the commit and the checks. You run on this session's own model and effort, so nothing here pins one.

Run one verification at a time and never start a second while one is running.

---

## 1. The triage, the scouts, then the plan

**The planner triages first.** Dispatch one `specsmd-inferno-planner` subagent with the statement verbatim, and after it these words:

> Triage this first, by your own triage section, from the statement, the code map and a few greps, before the grounding pass. As soon as it is a new intent, return your `Triage:` line alone and stop: scouts read the code, and their dossiers come to you as the next message. A direct build, or an item for an intent that stands already, gets no scouts: go on to your handoff.

The planner pins its own model and effort. Never triage or plan inline, whatever the statement asks for: this session never reads the tree or writes the brief.

**Scouts go out for a new intent alone,** so only when a lone `Triage: intent` line comes back. Write the statement, word for word, to a file outside the tree; a statement that is a doc is that doc's own path. Then run `node .specsmd/inferno/agents/orchestrator/skills/orchestrate/scripts/run.cjs scout-plan --statement <file> --triage "intent (<letter>)"`, with the letter the planner named. It counts what the statement reaches and prints one dispatch line per scout: spawn every one in one message, each with its brief's path, then run the collect it prints. Exit 3 names a dossier not written yet. Exit 2 prints what each dossier lacks: send the scout of each part its lines as one message and collect again. Exit 0 prints one `dossier` line per part. When the call is refused, do what the refusal says. The scouts go out once per statement: never again for a resumed planner, a `direct:` recipe or a repair.

**Then the same planner plans.** Resume it with every `dossier` path, named as the dossiers verified against source this session. Where the call says `no scouts`, or a refusal is not yours to mend, resume it with the word that no dossier comes and that it reads the code itself, and say so in the readout. A `split:` line says the dossiers are too much for one planner: plan one group of parts it names after the other, the first by the planner you resume and each further one by a fresh planner with the statement, each with the dossiers of its own group, the ids the planners before it captured, and the word that it plans only what its dossiers hold.

Its handoff holds, in this order: a `Triage: direct | intent` line, an `Intent PLANNED` block per intent, `reserve:` lines, `direct:` recipes and `oracle:` paragraphs. A `direct:` recipe carries labelled lines `change`, `files`, `test` (file :: assertion), `proof`, `grade`, `hard` (yes or no) and `measured`.

After capture, for each `Intent PLANNED` block, run `node .specsmd/inferno/agents/orchestrator/skills/orchestrate/scripts/run.cjs plan-lint <intent-id>`. Exit 2 prints one finding per line: resume the planner with every line as one message and lint again until it exits 0. Only then run `node .specsmd/inferno/agents/orchestrator/skills/orchestrate/scripts/run.cjs scan --plan <intent-id>`, the cross-check of the plan's meaning. Its pass gives each cut of the plan one cross-checker: spawn every dispatch line it prints in one message, then run the collect it prints. Exit 0 sends the plan to build. Exit 2 names a gaps file: resume the planner with every GAP line in it as one message, then run the scan call the collect prints. There are at most two fix rounds, and the plan is never checked whole again. After the second, resume the planner with every finding still open. For each `oracle:` block it returns, run the call the collect prints, spawn the agent, on the model and effort it prints, with the block, the tree and the paths it names, and resume the planner with the decision as written; then the plan goes to build. A plan whose every item waits on an unmerged intent is checked after that merge, against the real tree.

## 2. The `oracle:` paragraphs

Each is a call the planner could not decide. Ask the oracle of the builder's fleet, headless or not: run `node .specsmd/inferno/agents/orchestrator/skills/orchestrate/scripts/run.cjs dispatch-log <intent-id> --tier oracle`, adding `--config .specs-inferno/config.codex.yaml` when a Codex builder will build it. Spawn the agent it prints, `specsmd-inferno-oracle` for a Claude builder and `specsmd_inferno_oracle` for a Codex one, on the model and effort it prints, with the planner's paragraph as written, plus the tree and the paths it names. When the oracle returns `blocked` because the artifact does not settle the call, run the call again with `--again <dispatch_id>`. When a third ask is refused, write the question, its readings and both answers to `.specs-inferno/halt-notes/<intent-id>.md`, pass it to the user, leave the scope it gates unplanned and go on with the rest.

Resume the planner with the decision as written. A `user` verdict reaches the user in the two sentences the oracle wrote; beside it and a refused third ask, nothing in the run does. You never answer an oracle question yourself.

## 3. The `reserve:` lines

On a host with `integration/TEST-CASES.md`, the planner may return them. Each line reads `reserve: TC-<n> <title> for <intent-id>/<item-id>`. Land every one of them on the default branch before the plan is handed over, so no other plan can take the same id:

```bash
node scripts/tester/reserve-cases.mjs --intent <intent-id>/<item-id> TC-<n> "<title>"
```

One call carries every id and title of that item. Then commit on the default branch in place with the message `Reserve TC-<n> for <intent-id>` and push. Exit 2 is a collision: it prints `taken TC-<n>, next free TC-<k>` and writes nothing, so rerun with the replacement id and resume the planner with it, so the brief and the item carry the id that landed.

## 4. `Triage: direct`, build it

A direct recipe is built, here, now. Nobody is asked: the statement is the authorisation, and the triage decides the shape. The one statement that stops at the plan is one that explicitly asks for a plan or a decomposition and no build; say the plan is written and stop.

A recipe with `hard: yes` takes the route of step 2 first, and the decision goes into the assignment as written. Then dispatch ONE `specsmd-inferno-builder` subagent on `models.strong` from `.specs-inferno/config.yaml`. This launcher dispatches rather than builds, because this session has not read the recipe's files. Never drop a direct build to the cheap tier. The assignment carries the orchestrator's dispatch fields:

- work item id `direct/<slug>` and intent `direct`;
- the tree: this primary checkout, on the default branch;
- the recipe verbatim as the item, `change` and `measured` included;
- `context.required` from its `files` line, plus the pattern and test files it names;
- `ownership.editable` exactly the `files` line;
- the `test` line as the test that goes red first and green after;
- the verification budget: that test and the cheap checks by name from `verification.integrate` in `.specs-inferno/config.yaml`;
- `dispatch.constraints` from that config, pasted verbatim;
- the result contract, and that a builder never commits.

When the statement asked for an intent and the handoff opens `Triage: direct`, tell the user in one line that no intent is needed because no triage criterion holds, then build the recipe as above. Never resume the planner to wrap it as an intent. The request is not a reason an `INTENT.` line may cite, whoever makes it: `state-transition.cjs check` refuses a reason that names no triage criterion.

## 5. Land the direct build

1. Scope review: `git diff --stat`, every changed file inside the recipe's `files` line, every claim in the builder's `notes` grepped in the tree.
2. With `verification.merge_slot` set in `.specs-inferno/config.yaml`, take the merge slot before the commit: `node .specsmd/inferno/agents/orchestrator/skills/orchestrate/scripts/run.cjs slot --take --holder direct-<slug>`. Exit 4 is queued behind another holder: run the call it prints again until it exits 0.
3. One commit on the default branch in place, not pushed yet.
4. `node .specsmd/inferno/agents/orchestrator/skills/orchestrate/scripts/run.cjs integrate` on this primary checkout, before the push. It folds origin in and diffs the landing from `origin/<base>`, exactly your unpushed commits, so each cheap check runs unless the landing touched none of the trees it reads. Once origin holds the commit, pass `--since <the commit before yours>`, or every scoped check runs. It opens no browser: the browser suite runs once per intent at finalize.
5. With `verification.smoke` or `verification.windows` set, `node .specsmd/inferno/agents/orchestrator/skills/orchestrate/scripts/run.cjs gate --detach --lanes-only` starts the lanes the unpushed commits touched; run the `gate --wait` call it prints until it exits 0.
6. Push, then release the slot you took with `node .specsmd/inferno/agents/orchestrator/skills/orchestrate/scripts/run.cjs slot --release --holder direct-<slug>`.

A red at any step goes back to the same builder as a correction, warm, with the failing command. Never patch a builder's work by hand. Then report one line: what was built and that it is on the default branch.

## 6. Hand the readout over

An intent the planner wrote stays unclaimed: this command never claims one and never orchestrates. The user builds it later with `/specsmd-inferno`. An item added to a claimed intent is built by the session that holds the claim.

The readout ends with the planner's own blocks, unedited. Never switch this checkout off the default branch. Isolated work belongs in a linked worktree, which is the orchestrator's job.
