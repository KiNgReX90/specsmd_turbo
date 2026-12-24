# Handoff: `idleMinutes` skips the first changed file whenever git lists it with a leading space, so `select` can read a tree as idle while its newest edit is minutes old

Row 0cm. Found on the first host on 2026-12-02, in the same read as row 0cl, and measured on Alpha. No session has met it. The tip `1eb4a145` holds the same code.

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of the tip.

## What is wrong

`idleMinutes` (`S/run-lib.cjs:421-437`) reads the changed paths through `gitLines` (`:46-49`), which splits the output of `git()`, and `git()` trims that output (`:43`). The first line of `git status --porcelain` then loses its leading space whenever its index column is blank, as for every unstaged change. `line.slice(3)` (`:427`) cuts the path's first letter, `statSync` throws, and the loop skips the file (`:431-432`). The window `recovery.idle_minutes`, which `select` uses to hold back a recovery (`S/run-intents.cjs:148-152`), then counts the tip commit and the other changed files only. `statusPaths` (`:75-83`) splits git's output untrimmed and has no such fault.

## Evidence

Measured on Alpha at 12:06Z on 2026-12-02, in a scratch repository with the build's own `S/run-lib.cjs` and a tip commit at 09:00Z. One unstaged edit two minutes old (` M src/a.ts`) read 186 idle minutes. The same edit staged (`M  src/a.ts`) read 2.

## How to fix

`idleMinutes` runs its own `git status --porcelain -z --untracked-files=all` through `spawnSync`, untrimmed, and splits it on NUL. Each record is two status letters, a space and the path. A rename or copy (`R` or `C` in either letter) is followed by a second record that holds the old name alone, and that record is skipped. The cap of 2000 paths stays. When git fails, the changed files are left out and the tip commit alone decides, as today.

Not through `statusPaths`, which this file first proposed:

- It has no `--untracked-files=all`, so a new folder comes back as `new/` and the age of the files in it is lost.
- It throws where git fails, and `select` must go on.
- Neither it nor today's code reads a name git quotes. Measured on Alpha on 2026-12-24 at `1eb4a145`: a two-minute-old staged edit of a file with a space in its name reads 180, the tip's age.

The tests, in `S/run-lib.test.cjs`, each under a tip commit older than the window. The first two are red today, the last two are green and guard the new form:

- One unstaged edit reads the edit's age.
- One staged edit of a file with a space in its name reads the edit's age.
- One new file in a new untracked folder reads that file's age.
- A staged rename followed by another changed file reads the newest of the two, so the old name's record is skipped and nothing after it shifts.

What must not change: a clean tree reads its tip commit's age, and a folder that is no repository reads null.

Built with row 0ag, whose `busy` line prints the number this function returns.

## Until it is built

Nothing. A tree with a live process inside reads busy by that process, and a tree with more than one changed file still counts the others.
