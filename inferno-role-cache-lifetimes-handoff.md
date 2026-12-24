# Handoff: the quality reviewer asks for the one-hour cache, which 98% of its calls never use and every write of it pays for, and the cheap builder, resumed warm as its siblings are, does not ask for it

Row 0ci. **Half of it is built.** `e16eb920` (2026-12-07) took the two lines out of the quality reviewer and filed it under five minutes in the pins test with the comment below. What is left is the cheap builder: point 2 of How to fix, and its half of point 3. The rest of this file is kept for its measurement.

Named by the first host's cache analysis of 2026-12-01 and its harness decisions (cache finding C5), and measured again that day on the host's call data, on the build installed there, `a8873ebb`. `What is wrong` point 1 tells how it was then.

Host paths are under `/home/ruben/.local/share/skoft-agents/Skoft_CRA/` on Alpha. Prices are list prices for Opus 5.5: a five-minute cache write 5 USD a million tokens, a one-hour write 8 USD, a read 0.20 USD.

## What is wrong

1. **The quality reviewer pays for an hour it does not use.** `src/flows/inferno/commands/inferno-reviewer-quality.md:7-8` asks for `experimental: cacheTtl: 1h`. The role came with that line (`5cc77700`, 2026-11-10), a copy of the contract reviewer's. The reason for the line is that "their warm resumes come after gaps longer than five minutes" (`7b7e1219`). A quality review is short and mostly without such gaps: it reads a diff and writes one file. The hour adds 3 USD to every million tokens written and saves 4.80 USD on a million it would otherwise write again after a gap, so it pays only when those rewrites come to more than 62% of what the role writes once.
2. **The cheap builder does not ask for it.** `src/flows/inferno/commands/inferno-builder-cheap.md` has no `experimental` key, and the pins test files the role under five minutes (`src/__tests__/unit/installer/role-pins.test.ts:50`). The orchestrator resumes a cheap builder exactly as the other two (`agent.md:70`), so the three builder files differ in a line that has no reason to differ.

## Evidence

The host's `tech-lead/harness-spar/data/cache-settings-scripts/gaps.py` prices every call of a thread under both lifetimes from its real gaps. Run again on 2026-12-01 at 23:2xZ on both saved copies of the call data (48,066 calls from 2026-11-26T00:15Z to 2026-12-01T17:01Z, 4,103.5 USD), with the same result:

| Role | Calls | After a gap of 5 to 60 min | Over 60 min | Cache cost as it ran | All at 5 min | All at 1 h |
| --- | --- | --- | --- | --- | --- | --- |
| quality reviewer | 2,196 | 1.1% | 0.7% | 98.0 USD | 81.9 USD | 98.7 USD |
| contract reviewer | 6,273 | 1.8% | 0.2% | 280.4 USD | 298.5 USD | 281.3 USD |
| builder and escalate | 7,706 | 3.4% | 0.6% | 470.7 USD | 593.6 USD | 470.8 USD |
| cheap builder | 38 | 5.3% | 0.0% | 1.0 USD | 1.0 USD | 1.0 USD |

- The quality reviewer at five minutes saves 16.8 USD, 0.4% of the spend. The other three keep or are given the hour: the contract reviewer saves 17.2 USD by it and the builders 122.8 USD.
- The cheap builder's 38 calls cost the same either way, so its line is for one rule over the three builders and no saving is claimed.

## How to fix

1. Built in `e16eb920`: delete lines 7 and 8 (`experimental:` and `  cacheTtl: 1h`) of `src/flows/inferno/commands/inferno-reviewer-quality.md`.
2. Add the same two lines to `src/flows/inferno/commands/inferno-builder-cheap.md`, after `effort: high`.
3. In `src/__tests__/unit/installer/role-pins.test.ts`: `CACHE_1H_ROLES` (`:49`) becomes `['builder', 'builder-cheap', 'builder-escalate', 'reviewer']` and `CACHE_5M_ROLES` (`:50`) `['config', 'oracle', 'planner', 'reviewer-quality', 'scanner']`. The test at `:96` is renamed to "the builders and the contract reviewer only". Red on the tip for the cheap builder, green after. The comment (`:48`) already says why the quality reviewer is out.

Nothing else reads the key: the installer copies a role's front matter and writes only `model` and `effort` from the host's `roles` (the test at `:107-114` keeps the key for a role a host pins).

No proof moves. The reviewer reads and judges the same diff, and the builder builds the same item.

## Open choice

Build the cheap builder's half, or strike the row? No saving is measured for it: its 38 calls cost the same either way. Advice: build it beside row 0dp, which opens the same file. It is two lines and one test list, and then the three builders follow one rule.

## Which part is the flow and which the host

The two files are the flow's, and an install overwrites a host's copy, so no host edits its own. On the first host the launcher sets `CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL=1h` for its sessions (`~/.claude/scripts/intent-session.sh:264`), which outranks the front matter. Until its test-manager's change (cache finding C5) drops that variable, point 1 saves nothing there.

## Until it is built

Nothing. No session and no host file changes.
