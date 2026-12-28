---
description: INFERNO Config - create or update .specs-inferno/config.yaml (worker model tiers, delivery mode, finalize verification)
model: claude-sonnet-5-6
effort: high
---

# INFERNO Config

**Command**: `/specsmd-inferno-config`

---

## Purpose

Create or update the optional per-project configuration at `.specs-inferno/config.yaml`, read by the INFERNO orchestrator (`.specsmd/inferno/agents/orchestrator/agent.md`) and planner (`.specsmd/inferno/agents/planner/agent.md`). Every key is optional. An absent file still yields a working flow on host/project defaults.

---

## Procedure

This is a **display-and-confirm** flow, not an interrogation. Show the defaults in
plain language, let the user accept everything at once or adjust the few things
they care about, and keep raw model IDs in the background. Do NOT walk the user
through every key one at a time.

1. Read the annotated template `.specsmd/inferno/agents/orchestrator/config.example.yaml`. If `.specs-inferno/config.yaml` already exists, read it so you display the user's CURRENT values instead of the defaults.
2. **Display the effective settings in plain language**, then ask one question: *"Use these, or adjust?"* Present them roughly like:
   - **Complex work items** (the reasoning-heavy ones) → handled by the strong model at high effort. *(default: `claude-opus-5-6`, high)*
   - **Simple work items** (mechanical: config, docs, small swaps) → handled by the fast model. *(default: `claude-sonnet-5-6`, high)*
   - **After planning** → the planner writes the work items and stops, with no review pause: what the specs leave open comes back as an `oracle:` block and a direct build as a `direct:` block for your builder. The build is a separate step you start later with `/specsmd-inferno`; the planner never starts it.
   - **Delivery** → *autonomous* (build, merge, and close automatically) or *production* (open merge requests for review, per work item into the intent and the whole intent into your base branch). *(default: autonomous)*
   - **Final check before closing** → the project's build + tests. *(propose what you discover from the repo, e.g. `package.json` scripts)*
   - **Skipping a check that cannot be affected** → per command, the paths that make it worth running. *(offer it only when the final check has more than one command; the orchestrator runs an unlisted command every time)*
   - **Preparing a fresh worktree** → commands run once in a new intent worktree, e.g. an install step. The same list installs the tree a commit is proven in, beside that worktree; `[]` says nothing is needed. *(propose what the repo needs, or none)*
   - **Machine rules for every worker** → lines pasted verbatim into each builder prompt: wrappers, caps, what may not run in parallel. *(offer it, do not invent one)*
   Keep the model IDs parenthetical/secondary: the user reasons about "complex vs simple work", not provider naming.
3. If the user accepts, you're done, write only the non-default keys. If they want to adjust, change only what they name; everything else keeps its default. Map their plain-language choices to keys: complex→`models.strong`, simple→`models.cheap`, delivery→`delivery.mode`, final check→`verification.finalize`, skipping→`verification.finalize_scopes`, fresh worktree→`worktree.bootstrap`, machine rules→`dispatch.constraints`.
4. **If delivery = production (`merge-request`)**, propose the base branch the intent should merge into, either the branch you are currently on or the repo default branch, and let the user confirm or change it. Record it as `delivery.base_branch` (omit it to let the orchestrator propose-and-confirm at finalize instead). It is the default for an intent that names no `base_branch` of its own.
5. Offer the optional extras only if asked: `halt.flag_file` + `halt.wait_script` (budget-halt), `recovery.idle_minutes` (how long a claimed intent's worktree may sit with no process, edit or commit before `select` offers it for recovery, default 60), `knowledge.index`, `worktree.review_without` (globs of tracked folders, such as films or mockups, that every reviewer's copy of the tree is checked out without), `real_app.paths` (globs of the helpers and case texts that drive the real app binary, which builders update and the reviewer checks), `real_app.prove` (the command that runs the journeys an item changed on the real app binary, which verify-item runs last, not beside a failed check or a path its dispatch claimed outside the ownership, and records; the item's clean record and its landing wait for it; `INFERNO_SINCE` holds the commit the item's work starts from; it needs `real_app.paths`), `mutate.sealed` (files the host seals with a manifest of their digests, each with the reseal command `run.cjs mutate` runs after a mutant lands in one; the seal itself gets an entry of its own with `reseal: "true"`, apart from the files it seals), `mutate.reseal_seconds` (the most seconds one reseal may run, default 300), `mutate.session` (for tests that run through a wrapper on another machine: the regex that marks such a test command and the wrapper's open, send, run and close commands, so every mutant of a batch whose test goes through the wrapper shares one session of it, as the template documents), `mutate.run` (the wrapper every mutant test runs through, with `{tree}` and `{test}` as its two parts, so a reviewer writes the bare test; it must exit 137 when the test machine ended a process of the run, since only it can see that), `mutate.wrapped` (a regex of the other ways recorded tests spell that wrapper, such as an environment prefix or its absolute or `~` path, so `mutate.run` never wraps one twice), `mutate.no_tests` (regexes of what the host's runner prints when its filter selected no test and it exits 0 all the same, so such a mutant reads no verdict), `mutate.checks` (the host's checks, each a regex of its command and of the line it prints on a finding, so a red check that printed that line reads caught; an entry may read `exit: true` in place of that line, for a heavy check or diagnosis probe that must run through `mutate.run` or `verification.run` and whose own exit stays its verdict), `verification.session` (for checks that go to another machine through a wrapper: the regex that marks such a command and the wrapper's `open`, `run` and `close`, so one integrate or one gate syncs the tree and takes that machine's slot once), `verification.groups` (for finalize or integrate commands that share nothing: a map from a group's name to its commands, which run side by side after every command no group names, each group in a session of its own whose commands also get `INFERNO_GROUP`), `verification.item_checks` (checks verify-item adds to an item's own, each a map of `paths` globs and one `check` command, run for every item whose change reaches one of its paths), `verification.refused` (the regex of the line the host's test wrapper prints when it ran nothing: a check that fails with that line runs once more and never counts as a failed check), `verification.refused_exit` (the exit code the wrapper ends a refusal with: a refusal then counts only on that exit, and always only from a run's last non-empty line, so a suite that prints a refusal line and then fails is a red), `verification.waited` (a regex of the line that wrapper prints while it waits its turn: the runner's journal keeps up to three matching lines per check), `verification.run` (the wrapper an item's own check, its `finalize_check`, runs through in verify-item, written like `mutate.run`, so the check runs where the host's tests run; with `verification.refused`, a check the wrapper refused twice is no verdict: verify-item exits 5 and keeps the last proof), `verification.wrapped` (as `mutate.wrapped`, for the spellings in a check), `verification.ship_runs` (path globs whose fold ship answers itself, such as a knowledge base pushed to the base branch: when the base brought in only such paths since the gate and left no lane or review owed, ship runs the finalize commands that fold left without a proof, in place of a new gate round, and so those the intent's own close left without one, such as a command whose scope names `state.yaml`), `verification.run_config` (one file by its path in the run's tree, the config every step of a run reads when its call names no `--config` and the run's branch has none recorded, for a host whose runs read another config than this one: that file holds itself what a `--config` file does not inherit, and a step is refused while the run's tree has no such file), `verification.base_scoped` (the finalize or integrate commands whose verdict reads the merge base, such as a ratchet that counts the head against the base: their proof is keyed by the merge base too, so a green earned at one base is not reused at another), `verification.rewrites` (per command, lane name or item's `finalize_check`, the globs it writes with the bytes they already hold, as `npm install` writes `package-lock.json`: a file written while a check ran voids its green, save these), `delivery.landings` (globs of the branches you order into a running intent before the base holds them; merge one with `--no-ff` and keep its branch until the ship, and it is no item's own work, as a fold of the base is none, while the intent review and the gate still prove it), and `review.explain` (`language`, and optionally `rules`, a committed file with the host's own writing rules: each reviewer also explains a new finding to an owner who does not know the code, and the record keeps that text in `found/` of the intent). Skip silently otherwise.
6. Write `.specs-inferno/config.yaml`, preserving any existing keys you did not touch. Keep the file minimal: only keys that differ from the documented defaults. Every key stays optional; `autonomy.level` changes nothing in the planner either way, and an omitted `delivery.mode` behaves as `auto-close`. A `models.writer` key from an older config is ignored, never an error. The planner writes its own work items, so drop it.
7. **Tools for the roles.** Run `node .specsmd/inferno/agents/orchestrator/skills/orchestrate/scripts/run.cjs tools`. It prints one proposal per line: read each to the user and ask which to accept. Then run it again with `--write <id,id>` naming only the accepted ids; it writes their lines and nothing declined.
8. Show the final file and note: `models` apply only to Claude Code subagent dispatch, `roles` set a role's model and effort at the next install, and Codex uses `.specs-inferno/config.codex.yaml`.

---

## Routing Targets

- **To INFERNO Orchestrator**: `/specsmd-inferno`

---

## Begin

Activate now. Read the template, then start the questions.
