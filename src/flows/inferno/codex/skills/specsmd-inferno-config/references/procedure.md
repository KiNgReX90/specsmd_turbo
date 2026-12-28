# Codex INFERNO configuration procedure

Configure only `.specs-inferno/config.codex.yaml`. The parent conversation owns display and confirmation; the delegated `specsmd_inferno_config` custom agent applies the approved change.

## Schema

All keys are optional except that a created file should include the Codex role matrix. The orchestrator has no role entry: it is the session's main thread and runs on the session's own model and effort.

```yaml
host: codex

autonomy:
  level: review

roles:
  planner:
    agent: specsmd_inferno_planner
    model: <pin>
    reasoning_effort: <pin>
  builder_strong:
    agent: specsmd_inferno_builder_strong
    model: <pin>
    reasoning_effort: <pin>
  builder_escalate:
    agent: specsmd_inferno_builder_escalate
    model: <pin>
    reasoning_effort: <pin>
  config:
    agent: specsmd_inferno_config
    model: <pin>
    reasoning_effort: <pin>
  builder_cheap:
    agent: specsmd_inferno_builder_cheap
    model: <pin>
    reasoning_effort: <pin>
  oracle:
    agent: specsmd_inferno_oracle
    model: <pin>
    reasoning_effort: <pin>
  reviewer_quality:
    agent: specsmd_inferno_reviewer_quality
    model: <pin>
    reasoning_effort: <pin>

verification:
  finalize:
    - <ordered shell command>
  finalize_scopes:
    "<one finalize command>": ["<path glob>"]
  lint:
    - <lint or analysis command>

worktree:
  bootstrap:
    - <command run once in a fresh intent worktree>

dispatch:
  constraints:
    - "<line pasted verbatim into every builder and tester dispatch>"
  tools:
    <tool>: "<version>"

delivery:
  mode: auto-close
  base_branch: <confirmed branch>

halt:
  flag_file: <optional path>
  wait_script: <optional path>

knowledge:
  index: <optional path>

real_app:
  paths: ["<glob of a helper or case text that drives the real app>"]
  prove: <optional command>
```

Allowed values:

- `host`: `codex`. `run.cjs` reads this file as the Codex host's by its name when the key is absent, and a role the file omits falls back to its Codex agent.
- `autonomy.level`: `review` or `full`. Accepted for compatibility; the planner never pauses either way.
- `delivery.mode`: `auto-close` or `merge-request`.
- `verification.finalize`: ordered non-empty command strings when present.
- `verification.finalize_scopes`: a map from one of those commands to the path globs that make it worth running. An unlisted command always runs.
- `verification.item_checks`: a block list of checks `verify-item` adds to an item's own, each with `paths` globs and one `check` command, run for every item whose change reaches one of its paths.
- `verification.lint`: ordered lint and analysis commands the quality reviewer runs once per item review, in its copy of the tree. It takes over only what they report on lines the item added.
- `verification.ship_runs`: path globs whose fold ship answers itself, such as a knowledge base pushed to the base branch. When the base brought in only such paths since the gate and left no lane or review owed, ship runs the finalize commands that fold left without a proof, in place of a new gate round.
- `verification.run_config`: one file by its path in the run's tree, the config every step of a run reads when its call names no `--config` and the run's branch has none recorded. A step is refused while the run's tree has no such file. Every step reads the key from `.specs-inferno/config.yaml` alone.
- `worktree.bootstrap`: ordered commands run inside a fresh intent worktree before the first dispatch. The same list installs the tree a commit is proven in; `[]` says nothing is needed.
- `dispatch.constraints`: machine rules pasted verbatim into every builder and tester dispatch.
- `dispatch.tools`: the tools the roles and checks use, each with the version every machine of the host installs; `run.cjs tools` prints a line for each one this machine lacks.
- `delivery.base_branch`: a real branch confirmed by the user, the default for an intent that names no `base_branch` of its own.
- `delivery.landings`: globs of the branches you order into a running intent before the base holds them; merge one with `--no-ff` and keep its branch until the ship, and it is no item's own work, as a fold of the base is none, while the intent review and the gate still prove it. Every step reads it from `.specs-inferno/config.yaml`, whatever `--config` it was given.
- `review.explain`: a map of `language`, the reader's, and optionally `rules`, a committed file with the host's own writing rules. With it each reviewer also explains a new finding to an owner who does not know the code, and the record keeps that text in `found/` of the intent.
- halt paths and knowledge index: project-relative paths when present.
- `real_app.paths`: globs of the helpers and case texts that drive the real app binary, which builders update and the reviewer checks. This file inherits the key from `.specs-inferno/config.yaml` when it sets none.
- `real_app.prove`: one command that runs the journeys an item changed on the real app binary. `verify-item` runs it with `INFERNO_JOURNEYS`, a file listing those paths, records the run in the item's proof and fails on a red. It runs last, not beside a failed check or a path its dispatch claimed outside the ownership, and the item's clean record and its landing wait for it; `INFERNO_SINCE` holds the commit the item's work starts from. It needs `real_app.paths` and is inherited with it.
- `mutate.sealed`: files the host seals with a manifest of their digests, each with the reseal command `run.cjs mutate` runs after a mutant lands in one; the seal itself gets an entry of its own with `reseal: "true"`, apart from the files it seals. `mutate.reseal_seconds`: the most seconds one reseal may run, default 300. `mutate.session`: for tests that run through a wrapper on another machine, the regex that marks such a test command and the wrapper's `open`, `send`, `run` and `close` commands, so every mutant of a batch whose test goes through the wrapper shares one session of it. `mutate.run`: the wrapper every mutant test runs through, with `{tree}` and `{test}` as its two parts, so a reviewer writes the bare test; it must exit 137 when the test machine ended a process of the run, since only it can see that. `mutate.wrapped`: a regex of the other ways recorded tests spell that wrapper, such as an environment prefix or its absolute or `~` path, so `mutate.run` never wraps one twice. `mutate.no_tests`: regexes of what the host's runner prints when its filter selected no test and it exits 0 all the same, so such a mutant reads no verdict. `mutate.checks`: the host's checks, each a regex of its command and of the line it prints on a finding, so a red check that printed that line reads caught; an entry may read `exit: true` in place of that line, for a heavy check or diagnosis probe that must run through `mutate.run` or `verification.run` and whose own exit stays its verdict. `verification.session`: for checks that go to another machine through a wrapper, the regex that marks such a command and the wrapper's `open`, `run` and `close`, so one integrate or one gate syncs the tree and takes that machine's slot once. `verification.groups`: a map from a group's name to finalize or integrate commands that share nothing; the groups run side by side after every command no group names, each in a session of its own whose commands also get `INFERNO_GROUP`. `verification.refused`: an optional regex of the line the host's test wrapper prints when it ran nothing; a check that fails with that line runs once more and never counts as a failed check. `verification.refused_exit`: the exit code the wrapper ends a refusal with; a refusal then counts only on that exit, and always only from a run's last non-empty line, so a suite that prints a refusal line and then fails is a red. `verification.waited`: a regex of the line that wrapper prints while it waits its turn; the runner's journal keeps up to three matching lines per check. `verification.run`: the wrapper an item's own check, its `finalize_check`, runs through in verify-item, written like `mutate.run`, so the check runs where the host's tests run; with `verification.refused`, a check the wrapper refused twice is no verdict: verify-item exits 5 and keeps the last proof. `verification.wrapped`: as `mutate.wrapped`, for the spellings in a check. `verification.base_scoped`: the finalize or integrate commands whose verdict reads the merge base, such as a ratchet that counts the head against the base; their proof is keyed by the merge base too, so a green earned at one base is not reused at another. `verification.rewrites`: per command, lane name or item's `finalize_check`, the globs it writes with the bytes they already hold, as `npm install` writes `package-lock.json`; a file written while a check ran voids its green, save these. `config.example.yaml` documents each. This file inherits the whole `mutate` block from `.specs-inferno/config.yaml` when it sets none.

Role and agent names above are fixed. An existing `<pin>` stays unless the user changes it; a created one copies `model` and `model_reasoning_effort` from `.codex/agents/<agent>.toml`. There is no writer role: the planner writes its own work items, so a `roles.writer` block from an older config is dropped.

## Parent-thread review

1. Read applicable `AGENTS.md` instructions and the current Codex config if it exists.
2. If absent, discover likely production build and full-test commands from project manifests and discover the repository default branch. Treat discoveries as proposals, not confirmed choices.
3. Display effective settings in plain language:
   - the roles and their pins;
   - ordered final verification commands, and any path scopes that let one be skipped;
   - worktree bootstrap commands and the machine rules pasted into every dispatch;
   - delivery mode and proposed base branch;
   - optional halt and knowledge integrations.
4. Run `node .specsmd/inferno/agents/orchestrator/skills/orchestrate/scripts/run.cjs tools --config .specs-inferno/config.codex.yaml`. It prints one proposal per line: read each to the user and ask which to accept.
5. Ask one compact confirmation question. If the user requests changes, show the revised effective values and confirm them. Keep this interaction in the parent conversation.
6. After confirmation, spawn `specsmd_inferno_config` with an exact approved value map, repository root, target path, and this procedure path. Do not delegate an unresolved choice.

## Delegated write

1. Read the target file when it exists.
2. Validate the approved values against the schema and verify any configured path or command source that can be checked without running a heavy build.
3. Preserve unknown top-level and nested keys, comments, and existing settings the user did not change.
4. Use a focused `apply_patch`; do not rewrite the entire file when a local edit is sufficient.
5. Run `node .specsmd/inferno/agents/orchestrator/skills/orchestrate/scripts/run.cjs tools --write <id,id> --config .specs-inferno/config.codex.yaml` with only the accepted tool ids; it writes their lines and nothing declined.
6. Write no file other than `.specs-inferno/config.codex.yaml`.
7. Parse the result using the project's available YAML parser or configuration consumer. Also confirm with `rg` that the file declares `host: codex`, that every role names its exact `agent` and its pins as approved, and that no `writer` role remains.
8. Return:

```yaml
status: configured
path: .specs-inferno/config.codex.yaml
validated: true
notes:
```

On invalid input or parse failure, return `status: failed`, `validated: false`, and a bounded error in `notes`. Do not leave a knowingly invalid partial configuration.

## First-run gate

The planner invokes this skill before planning when the Codex config is absent. The orchestrator invokes it before execution when absent. After configuration succeeds, return control to the original parent flow; configuration itself never captures, plans, or builds an intent.
