# Handoff: a host's oracle pin reaches only the frontmatter and the route, so the oracle's own texts still name effort xhigh and turn away an asker the host's oracle outranks

Row 0cs. Met by the first host's flow evaluation of 2026-12-07 in its installed copies of the oracle, on the build at `a8873ebb`, which the tip holds unchanged, and read in the code of the tip.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Host paths are under `/home/ruben/.local/share/skoft-agents/Skoft_CRA/` on Alpha.

## What is wrong

1. **A pin changes two places and the texts name the default in five more.** The installer's role pin rewrites only the `model:` and `effort:` lines of a role's frontmatter (`renderFrontmatter`, `src/lib/install/roles.js:49-59`; on Codex the toml keys, `:61-67`), and the route takes the pinned effort (`S/run-oracle-route.cjs:85`). These keep the flow's default as words: the oracle's body, "You run on the frontier tier at effort xhigh because a mediocre implementation is caught by a test and a mediocre decision ships" (`agents/oracle/agent.md:11`, `commands/inferno-oracle.md:11`); its description's skip clause, "and its own thread is not already Opus 5.5 at effort xhigh" (`commands/inferno-oracle.md:3`, which the installed agent copy carries too); the route's rubric line `asker` (`S/run-oracle-route.cjs:45`); the orchestrator's ladder, "an `asker` on `claude-opus-5-5` at xhigh" (`agents/orchestrator/agent.md:89`); and the command's role list, "(`claude-opus-5-5`, effort xhigh)" (`commands/inferno.md:34`).
2. **So a pinned copy contradicts itself.** On the first host both installed copies read `effort: max` at line 6 and "at effort xhigh" at lines 3 and 11.
3. **The skip clause turns away the asker the pin was made for.** An asker on Opus 5.5 at xhigh reads that it should not ask, though the host's oracle runs above it at max. The host's own ladder skips the oracle only for a thread "at that effort or higher" (`docs/WORKING-AGREEMENT.md:149-150` in the host). Without a pin the clause and the ladder disagree with each other: the description tells that asker to skip, the ladder grades its call `complexity high` (`agents/orchestrator/agent.md:89`), and on a host with no `models.oracle_hard` that dispatches the same normal oracle (`oracleRoute`, `S/run-oracle-route.cjs:92`).

## Evidence

- **The host's pin.** `.specs-inferno/config.yaml:17-22` on the host's main: `roles.oracle` is `claude-opus-5-5` at `max` (`680a3c6a7`, Ruben, 2026-11-15), and Ruben kept it on 2026-11-30 at 11:06Z and 11:20Z for every machine (the lead's log, `tech-lead.md` lines 1821 and 1826). The install of the flow at `a8873ebb`, the host's `93c306b2d` of 2026-11-19, changed line 6 of `.claude/agents/specsmd-inferno-oracle.md` from `effort: xhigh` to `effort: max` and left lines 3 and 11, and the same in `.claude/commands/specsmd-inferno-oracle.md`.
- **Read on Alpha on 2026-12-07 at 12:47Z.** Both installed copies hold `effort: max` and two `xhigh`; the user-level copy `~/.claude/agents/specsmd-inferno-oracle.md` holds `effort: xhigh`, and in the host's sessions the project copy wins.
- **What the contradiction cost.** The host's flow evaluation found the definition contradicting itself (`tech-lead/flow-eval-20261207/findings/orchestrator.md` lines 107 to 109), its second reviewer read the same (`opus-review/review.md` line 125), and its lead had to ask which effort is meant. Product-session oracles cost 81.3 USD from 2026-12-02 11:45Z to 12-07 10:07Z, 4.1% of 1,960 USD, all at max (telemetry, the same review line). That spend is the host's choice and no part of this row.

## How to fix

1. **The texts name no effort a host can pin.** The body: "You run on the frontier tier, at the model and effort your dispatch passes, because ...". The description: "... and its own thread does not already run on this oracle's model at its effort or higher". The command's role list names the route's model and effort, as `dispatch-log --tier oracle` prints them.
2. **The rubric reads the route.** The `asker` line is built from `routes(config).normal`: "the asker already runs on `<model>` at effort `<effort>` or higher", so `dispatch-log` prints the host's values. `agents/orchestrator/agent.md:89` says "an `asker` already on the normal route's model at its effort or higher, as `dispatch-log` prints it".
3. **One rule for that asker in every text.** It skips the normal route: it asks the hard route when the host has one, and otherwise decides in its own thread. A call graded high on `asker` on a host with no hard route prints that line and no dispatch.

Tests:

- In `src/__tests__/unit/installer/role-pins.test.ts`: with `roles: {oracle: {effort: max}}` the installed oracle, agent and command copy, holds `effort: max` and no `xhigh` anywhere; without a pin it holds `xhigh` only in its frontmatter.
- In `S/run-oracle-route.test.cjs`: with `roles.oracle.effort: max` the rubric's `asker` line names `max`; a call graded high on `asker` on a host with no hard route prints the decide-in-your-own-thread line and no dispatch.
- In `src/__tests__/unit/inferno/inferno-flow.test.ts`: no text under `src/flows/inferno/` names effort xhigh outside a frontmatter `effort:` line and `DEFAULT_EFFORT`.

## Which part is the flow and which the host

The texts, the rubric and the route's print are the flow's. The pin and its value are the host's choice. The host's config comment still gives the reason of 2026-11-15, "while the Fable credit is out", which Ruben's word of 2026-11-30 replaced; that comment is the host's to correct, not this row's builder.

## Until it is built

Nothing changes in the host's sessions. Its ladder (`docs/WORKING-AGREEMENT.md:142-150`) passes the pinned model and effort at every spawn and skips the oracle only at that effort or higher, so an asker on Opus 5.5 at xhigh still asks. Line 11 of the installed oracle names the flow's default, not the host's.
