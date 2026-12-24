# Handoff: the Claude installer puts every INFERNO role in `.claude/commands/` as well as `.claude/agents/`, so every session lists each role twice and nobody types the role commands

Row 0az. Met on the first host on 2026-11-21 by its session `skoft-cra-6e` on Alpha, on the build at `a8873ebb`; the tip `1eb4a145` installs the same.

## What is wrong

1. **The split exists for one flow only.** `ClaudeInstaller.js` sends a file whose frontmatter has `name:` to `.claude/agents/` only and every other file to `.claude/commands/` only, but just for `SPLIT_FLOWS = ['aidlc-turbo']` (`src/lib/installers/ClaudeInstaller.js:11`, `:42-45`, `:101`). INFERNO installs every file of `src/flows/inferno/commands/` as both (`:52-57`).
2. **So each role is a command too.** The eight files with `name:` (builder, builder-cheap, builder-escalate, oracle, planner, reviewer, reviewer-quality, scanner; the planner's command is already replaced by `claude/commands/inferno-planner.md`) land in `.claude/commands/` beside `.claude/agents/`. Every session's context lists each one twice, once as an agent type and once as a skill, with its full description. And `inferno.md` and `inferno-config.md`, which have no `name:`, land in `.claude/agents/` where no agent is read from them.

## Evidence

- The host's `.claude/commands/` on Alpha, 2026-11-21: `specsmd-inferno-builder.md`, `-builder-cheap.md`, `-builder-escalate.md`, `-oracle.md`, `-planner.md`, `-reviewer.md`, `-reviewer-quality.md`, `-scanner.md`, beside `specsmd-inferno.md`, `-config.md`, `-intents.md`, `-standards.md`.
- A session on the host lists `specsmd-inferno-builder`, `-builder-cheap`, `-builder-escalate`, `-oracle`, `-planner`, `-reviewer`, `-reviewer-quality` and `-scanner` both among its agent types and among its skills (this inferno-manager's own context, 2026-11-21).
- No text that a session follows calls a role as a command, and no skill on the host does. The flow's own `README.md:16-17` lists `/specsmd-inferno-builder` and `/specsmd-inferno-oracle` as commands, and an old entry of `CHANGELOG.md` (`:23`) names one.
- The session's FLOW line, verbatim: "FLOW every role is installed twice: each INFERNO role sits in .claude/agents/ and again in .claude/commands/ (builder, builder-cheap, builder-escalate, reviewer, reviewer-quality, scanner, oracle among them), so every session's context lists each role twice. Nobody types the role commands. Flow fix: install as commands only the ones a person invokes (specsmd-inferno, planner, config, intents, standards)."

## How to fix

1. **INFERNO is a split flow.** Add `inferno` to `SPLIT_FLOWS` (`src/lib/installers/ClaudeInstaller.js:11`). The roles then go to `.claude/agents/` only, and `inferno.md` and `inferno-config.md` to `.claude/commands/` only, with `intents`, `standards` and the planner launcher from `claude/commands/` as today.
2. **A reinstall removes what the old split left, and that is built.** `applyInstall` (`src/lib/install/transaction.js`) removes every file the old lock recorded and the new install no longer writes. That covers `.claude/commands/specsmd-inferno-<role>.md` for each role with `name:`, and `.claude/agents/specsmd-inferno.md` and `-config.md`. Only its test is owed.
3. **The README says how each role is reached.** `src/flows/inferno/README.md:16-17` moves the builder and the oracle out of the table of commands.
4. **What reads the doubled files today changes with it:**
   - `src/__tests__/unit/installer/role-pins.test.ts`: `CLAUDE_ROLE_FILES` (from `:8`) and `installed(role)` (`:59`) name both places. Each role keeps its agent file, and `config` its command file. The cache test at `:96` skips a file that is not there, so it stays green for nothing unless `installed` changes.
   - `src/__tests__/unit/installer/claude-layout.test.ts:71-82` asks the quality reviewer as an agent and as a command.
   - `evals/install-eval.sh`: the loop at `:73-75` asks every role in both places, `:112` reads `.claude/agents/specsmd-inferno.md`, and `claude_pin inferno-config` (`:138`) reads the agents folder.

Tests, beside the installer tests, both red today:

- An INFERNO install into an empty host writes each role to `.claude/agents/` and not to `.claude/commands/`, and `specsmd-inferno.md` and `-config.md` to `.claude/commands/` only.
- A reinstall over a host that holds the old doubled files, with the lock that recorded them, leaves only those.
- A tool without agents, such as Cursor, still gets every role as a command (`claude-layout.test.ts:84`, green today and after).

## What it meets

Rows 0dp, 0ci and 0ay edit files under `src/flows/inferno/commands/`. Those files stay, since `.claude/agents/` is written from them.

## Which part is the flow and which the host

All of it is the flow's. Nothing here is for the builder of the row on the host's side.

## Until it is built

Nothing for sessions: the doubled list costs context, not a wrong result. A host must not delete the role commands by hand, since the next install writes them again.
