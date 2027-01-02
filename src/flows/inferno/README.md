# INFERNO Flow

**Autonomous parallel execution.** INFERNO decomposes an intent into work items and runs parallel autopilot builder subagents inside one intent worktree, with dependency-frontier scheduling, file-ownership mutual-exclusion, claim-on-select intent locking, and an orchestrator-verified merge gate.

**Cross-intent reconciliation.** When the planner captures a new intent it reconciles it against the other open (non-completed) intents: it folds the new scope into an existing pending intent (*integrate*), records an intent-level `depends_on` (*depend*), or confirms it is *independent*. Such an edge holds back only the items that name under `builds_on` what the prerequisite makes, and the whole intent when no item does or none is free. A new intent is never queued blind to work already planned.

INFERNO is a standalone specsmd flow, chosen at install time *instead of* FIRE. It has its own `.specs-inferno/` artifact namespace and does not share state with any other flow.

## Surfaces

| Command | Role |
|---|---|
| `/specsmd-inferno` | Orchestrator: selects an intent, runs the parallel build to a verified merge |
| `/specsmd-inferno-intents` | Lists the open intents from state.yaml without activating the orchestrator |
| `/specsmd-inferno-planner` | Captures an intent and decomposes it into work items |
| `/specsmd-inferno-config` | Wizard for the optional `.specs-inferno/config.yaml` |
| `/specsmd-inferno-standards` | Drafts the project's rule files under `.specs-inferno/standards/` from its instruction files, for the owner to approve |

The orchestrator dispatches the roles below as subagents, and nobody types them. Claude Code gets each as an agent only, in `.claude/agents/`, so a session lists it once. A tool without subagents gets each as a command.

| Agent | Role |
|---|---|
| `specsmd-inferno-builder`, `specsmd-inferno-builder-cheap`, `specsmd-inferno-builder-escalate` | Builds exactly one work item |
| `specsmd-inferno-reviewer`, `specsmd-inferno-reviewer-quality` | Reviews an item cold through one lens, a large one with up to three others of that lens beside it, each over its own files; the first reviews the whole intent too |
| `specsmd-inferno-breaker` | Attacks an item once, at its first review, by tests it writes and runs in its own copy, and hands back every one that broke it |
| `specsmd-inferno-scanner` | Answers one scan question over an intent's diff, or cross-checks a plan written before the cross-check had its own role |
| `specsmd-inferno-cross-check` | Checks a plan before it is built, on another model than the planner, and what it shares with the other open intents |
| `specsmd-inferno-scout` | Reads one part of the code before the plan of an intent and writes the dossier the planner plans from; the planner command sends as many as `run.cjs scout-plan` counts, and none for a direct build |
| `specsmd-inferno-oracle` | Decision subagent, spawned only for a question the run hands over (an `oracle:` block, a `hard: yes` recipe or a line of `run.cjs`) or when the user asks for it by name; decides from the artifact, on the frontier tier, and a builder builds it |

## What's different from FIRE

- **No friction gates during planning.** Intent capture flows straight into work-item decomposition with no confirmation prompt. The planner writes the work items and STOPS; it never starts the build, which is always a separate, explicit step you run later with `/specsmd-inferno` (or `/schedule-inferno`). There is no review pause in any mode: the planner settles every choice the specs settle, returns what they leave open as an `oracle:` block in its summary, and returns a direct build as a `direct:` block for the launching session's builder, since a small change is built directly and anything larger, such as a batch of findings, is an intent that keeps each builder's context compact. `autonomy.level` in `.specs-inferno/config.yaml` no longer changes what the Claude planner does.
- **Every work item runs in autopilot.** Oversight is the specs and the oracle at planning time, and the orchestrator's verified finalize. No per-item checkpoints.
- **One planner body.** The planner grounds every claim in the live code, writes every brief and work item itself, and alone updates `state.yaml`. A high-complexity item carries its decisions under Technical Notes, so no separate design document is produced.

## Model tiers & effort

The orchestrator dispatches builders by complexity: medium/high → the strong tier, low → the cheap tier. A cold review follows every item, and each miss, a fix review with a blocker or major finding or a surviving mutant, climbs a ladder the item never starts over: the warm builder after the first (a cheap item goes to a fresh strong one), a fresh escalate builder (`claude-opus-5-6` at `xhigh`) that finds the root cause after the second, the oracle after the third, and the user after the fourth, while every item that does not depend on it keeps building. Minor findings alone go back to the warm builder, whose correction settles without a second review when it stays inside the files the review lists or its findings name and nobody resolved or edited one of them by hand in a merge since, and a finding that repeats an earlier round goes to the oracle at once. Claude pins the planner to `claude-opus-5-6` at `xhigh`, the strong builder to `claude-opus-5-6` at `high`, and the cheap builder and the config role to `claude-sonnet-5-6` at `high`; the orchestrator runs on the session's own model. A host changes a pin in `roles:` of `.specs-inferno/config.yaml`, which the installer renders into the installed files. The oracle runs on its own pin, `roles.oracle`, and is never tiered down: a mediocre implementation is caught by a test, a mediocre decision ships. The same question put once more, because the oracle returned `blocked` or its answer did not hold, runs at effort `max` on Claude, and a third ask is refused: the question goes with both answers to the user, and its item is held while the rest builds. Codex keeps its defaults in `.codex/agents/*.toml`, listed in `README.codex.md`, and a `roles:` entry in `.specs-inferno/config.codex.yaml` overrides them.

## Delivery modes

`delivery.mode` selects how an intent closes:

- **`auto-close`** (default, autonomous): items commit onto the intent branch; at finalize the orchestrator merges locally into the base branch, tears down the worktree, and pushes.
- **`merge-request`** (production): each item lands on the intent branch via a non-blocking per-item MR, and at finalize the orchestrator pushes the intent branch and opens one MR into a confirmed base branch as the single human review gate, then stops. Forge-aware (gh / glab), degrading gracefully when neither is present.

## Per-project config

Optional `.specs-inferno/config.yaml` carries worker model tiers (`strong` / `cheap`), the finalize verification gate, the delivery mode, and optional budget-halt / knowledge-base settings. First run shows the defaults in plain language and lets you confirm or adjust. See `agents/orchestrator/config.example.yaml` or run `/specsmd-inferno-config`. Every key is optional; without the file the flow runs on host/project defaults.

## The runner's journal

Every `run.cjs` call, and every call of `state-transition.cjs` as a program, appends one JSON line to `<cache>/journal/<UTC day>.jsonl`, where `<cache>` is `$XDG_CACHE_HOME/specsmd-inferno/<project>` (default `~/.cache/specsmd-inferno/<project>`): the step and its arguments, the tree, branch and head, the exit, the time it took, a refusal's code, the call it printed to run next, `script` on a line of `state-transition.cjs`, and per check its start, end, seconds, exit and log. A check that did not end 0 also keeps up to three lines of what it said, since its log goes: the first ones that name a failed test, or else its last ones. Under `mutate`, `probes` and `review` a red is the answer that was asked for, and it keeps none. A detached gate, lane or review record also writes when it started and when it ended. The folder sits outside every branch folder, so it stays when a ship cleanup removes the run's own logs.

A line holds words a person typed and lines a check printed, so a day file is readable by its user alone and no step prints it. A day file stops at 8 MB, and files older than 14 days go. `SPECSMD_INFERNO_JOURNAL=off` writes nothing, and `verification.waited` in the config adds the first and the last two wait lines of a host's test wrapper to each check. Of a log past 8 MB only its first and last 4 MB are read. No check and no proof reads the journal.
