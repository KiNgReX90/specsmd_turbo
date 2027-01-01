# Handoff: scouts read the code before the plan, and a script counts them

Row 0gz, read at main `80fb9229`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Written on 2027-01-01. Holds for new intents only (row 0h3).

The owner's word, 1 January 2027, in Dutch: first a group of agents scans the code, their number set by the size of what must be read, so that no context rots while the code is explored and the plan is written; the plan is written from their findings.

## What is wrong

- The planner is a subagent and cannot spawn one, so it reads all code itself (`agents/planner/agent.md`, "You are a subagent and cannot spawn one, so research runs inline"). Its only brake is to stop past about fifteen source files on a two-item intent.
- It already accepts "a dossier verified against source this session" and then only spot-checks, but nothing makes one.
- AI-DLC Turbo has explorers (`src/flows/aidlc-turbo/commands/aidlc-turbo-explorer.md`), at most three, sent by hand by its inception agent. INFERNO has none.

## Evidence, first host

67 planner runs since 15 December. In 64 the context passed 150,000 tokens, in 27 it passed 250,000, and the mean of the largest context per run was 281,000 (`api_requests` of the host's telemetry, agent `specsmd-inferno-planner`).

## How to fix

1. **A script counts, no model.** The planner launcher (`commands/inferno-planner.md` and its installed copy) runs a new `run.cjs scout-plan` before it sends the planner. From the statement and the host's code map or knowledge base (a config key, else a grep of the paths and names the statement gives) it measures: which parts of the app the intent reaches, the lines of each part, and the open intents in `state.yaml` whose items own or read a file of that part.
2. **One scout per part.** A part past a budget of lines per scout (a config key, set so a scout stays well below 150,000 tokens) is split; small parts go together. The script prints the dispatches, and the launcher sends them all in one message.
3. **A new role, `scout`,** read-only, pinned in the config like the others, at `claude-opus-5-5` and effort `high` (the owner's choice). It takes Turbo's explorer as its pattern: exact questions, a budget of tool calls, grep before read, line ranges only.
4. **Each scout returns a dossier** the launcher writes into the intent's folder: the key files with one fact and `file:line` each, where a user sees or starts what changes, the existing structure to reuse, the host rule files that apply to its paths (from the config's `standards:` map, never guessed), and the open intents that touch its part.
5. **The planner reads the dossiers** as the verified dossier its text already names, and spot-checks two or three load-bearing citations itself.
6. **Too large for one planner:** when the dossiers together pass the planner's budget, the launcher splits the statement into more than one intent before planning.

## The red tests

- `run.cjs scout-plan` on a statement that reaches two parts of 2,000 and 30,000 lines with a budget of 10,000: three scouts, the large part split in two. On one of 300 lines: one scout.
- The open intents whose items own a file of a part appear in that part's dispatch.
- A dossier without `file:line` on a key file: refused by the launcher's record step.

## What must not change

The planner stays one agent on `claude-opus-5-6` at `xhigh`, and it decides what the dossiers leave open. A direct build needs no scouts.
