# Handoff: the contract and quality reviewers have no Skill tool, so a review of what a skill governs never loads that skill, while the builder it judges does

Row 0ay. Met on the first host on 2026-11-21 by its session `skoft-cra-6e` on Alpha, on the build at `a8873ebb`; the tip `1eb4a145` ships the same `tools:` lines.

## What is wrong

1. **The reviewers cannot invoke a skill.** `src/flows/inferno/commands/inferno-reviewer.md:4` and `inferno-reviewer-quality.md:4` give `tools: Read, Grep, Glob, Bash, Write`; the builders have `Skill` (`inferno-builder.md:4`). The installed copies on the host are the same (`.claude/agents/specsmd-inferno-reviewer.md` and `-quality.md`, read 2026-11-21).
2. **So the review is held to a lower bar than the build.** A host whose rule for reader-facing copy is a skill gets builders that load it and reviewers that judge their copy without it. The quality reviewer walks each `standards` file rule by rule (`inferno-reviewer-quality.md:44`), but a standard that says "apply skill X" reaches it only as a sentence, and the contract reviewer gets no standards at all.

## Evidence

- The session's FLOW line, verbatim: "FLOW reviewers cannot load a skill: specsmd-inferno-reviewer and specsmd-inferno-reviewer-quality have tools Read, Grep, Glob, Bash, Write and no Skill, so the cold review of reader-facing copy never applies writing-for-the-reader. Measured over Alpha's transcripts since 2026-09-10: 616 reviewer runs, 0 loaded the skill, 41 opened its file by path, while 183 builder runs loaded it. Host workaround being built on branch direct/copy-floor: a rule in .specs-inferno/standards/copy.md that sends the reviewer to the skill file by path. Flow fix: give the reviewers the Skill tool, or have the reviewer read the skill files a standard names."
- The `tools:` lines above, read on the tip and in the host's install on Alpha, 2026-11-21.

## How to fix

1. **Both reviewers get `Skill`.** Add it to the `tools:` line of `inferno-reviewer.md` and `inferno-reviewer-quality.md`. That line stands in `commands/` alone; the bodies in `agents/` have none. Codex has no such tool: its reviewer reads the skill's `SKILL.md`, and the rule of point 2 says so in `codex/skills/specsmd-inferno-reviewer/` and `codex/skills/specsmd-inferno-reviewer-quality/`.
2. **The review procedure says when to load one.** One rule in each: a `standards` file, the brief or the item spec that names a skill for the changed paths is loaded with the Skill tool before those paths are judged, and a finding against it names the skill and its rule.
   - The quality reviewer loads a skill that a `standards` file, the brief or the item spec names. The contract reviewer loads one that the brief or the item spec names. The planner already puts it there for reader-facing copy: such an item "tells the builder to invoke the writing skill the host's rules name" (`agents/planner/agent.md:173`).
   - The contract reviewer's dispatch gets no `standards` lines. This file first asked for them "when a standard names a skill", but no script can read that from a rule file, and the contract lens judges the criteria and not the host's rules.
   - The rule stands in both bodies of each role, `agents/reviewer/agent.md` with `commands/inferno-reviewer.md` and the quality pair, which the parity tests hold equal. These roles have no word ceiling.
3. **A skill loaded by a reviewer changes no write rule.** The reviewers still write only their review file.

Tests, beside `src/__tests__/unit/inferno/inferno-flow.test.ts`:

- Two tests pin the exact list of tools and turn red, so they take `Skill` in: `inferno-flow.test.ts:143-146` and `reviewer-quality.test.ts:39-42`.
- Both installed reviewer agents list `Skill` in `tools:`.
- Each reviewer text holds its rule of point 2, the skill loaded before the paths it covers are judged.

## What it meets

Row 0ak adds a sentence to the same two reviewer texts. Both are one text change.

## Which part is the flow and which the host

The tools and the procedure are the flow's. The host's standard that names the skill (`.specs-inferno/standards/copy.md` on `direct/copy-floor`) stays the host's, and it works today by path.

## Until it is built

On the host: a standard that a reviewer must apply names the skill file by its path (`~/.claude/skills/<name>/SKILL.md` or the project's), so the reviewer reads it with `Read`.
