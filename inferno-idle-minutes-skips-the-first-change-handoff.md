# Handoff: `idleMinutes` skips the first changed file whenever git lists it with a leading space, so `select` can read a tree as idle while its newest edit is minutes old

Row 0cm. Found on the first host on 2026-12-02, in the same read as row 0cl, and measured on Alpha. No session has met it. The tip `5c99a718` holds the same code.

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of the tip.

## What is wrong

`idleMinutes` (`S/run-lib.cjs:421-437`) reads the changed paths through `gitLines` (`:46-49`), which splits the output of `git()`, and `git()` trims that output (`:43`). The first line of `git status --porcelain` then loses its leading space whenever its index column is blank, as for every unstaged change. `line.slice(3)` (`:427`) cuts the path's first letter, `statSync` throws, and the loop skips the file (`:431-432`). The window `recovery.idle_minutes`, which `select` uses to hold back a recovery (`S/run-intents.cjs:148-152`), then counts the tip commit and the other changed files only. `statusPaths` (`:75-83`) splits git's output untrimmed and has no such fault.

## Evidence

Measured on Alpha at 12:06Z on 2026-12-02, in a scratch repository with the build's own `S/run-lib.cjs` and a tip commit at 09:00Z. One unstaged edit two minutes old (` M src/a.ts`) read 186 idle minutes. The same edit staged (`M  src/a.ts`) read 2.

## How to fix

`idleMinutes` takes its paths from `statusPaths`, or splits an untrimmed `git status --porcelain -z`. The test, in `S/run-lib.test.cjs`: one unstaged edit younger than the window, under a tip commit older than it, reads the edit's age.

## Until it is built

Nothing. A tree with a live process inside reads busy by that process, and a tree with more than one changed file still counts the others.
