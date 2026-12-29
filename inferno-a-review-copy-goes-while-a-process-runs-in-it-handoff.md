# Handoff: a review copy is removed or put back while a process still runs in it

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Read and run at `f8e87aa1`, whose code is that of `06d960a5`.

## What is wrong

`S/run-review-copy.cjs` never looks whether somebody is at work in a copy before it takes the files away:

1. **Removed.** `removeOne` calls `git worktree remove --force` for every copy that serves no item any more. A print of a new set (`run.cjs review --items`) gets there by `printedAnew`, and the record of a review by `recordedCopies`.
2. **Put back.** `place` runs `git reset --hard`, `git clean -fdq` and a checkout on a copy that stands at an older HEAD.

The process goes on in a folder that is gone, or on files that changed under it, and what it had written there is lost. Nothing is printed.

## Evidence

- **First host, 2026-12-29:** a print for a new set of items removed the joint copy of an older set while a held session walked breaks in it. The run ended at break 31 and 33 closing receipts were lost. Hours not counted. The session had put its own long run in a reviewer's copy, which is not what a copy is for. It gives such a run a tree of its own now. A reviewer that still walks its mutants in a copy when its item is printed in another set loses them the same way.
- **On a made repository at this tip:** a copy with a live `sleep` in it. `removeCopies` gave `[]`, the folder was gone and the process alive, with a cwd that reads `(deleted)`. After a new commit `reviewerCopy` put the copy back under a live process, and an untracked file it had written was gone.

## How to fix

1. **Look first.** `processesIn` in `S/run-owner.cjs` gives the pids whose cwd is inside a folder. Ask it before the removal in `removeOne` and before the put-back in `place`. Leave nothing out for being the asker's own: the run that was lost belonged to the session that printed. Where it answers null, go on as now.
2. **A copy in use stays, and the call says so:** `left the reviewer's copy <dir>: process <pid> runs in it, it goes with a later review call`. No exit code changes.
3. **It does go later.** Mark such a copy in its note as done, and let every later record and dispatch remove the marked ones in which nothing runs any more, as they do now for a joint copy whose list is empty. A copy is about 1 GB on the first host, so none may stay for good.
4. **A copy in use at an older HEAD is not put back.** The dispatch gets the line it already has for a path that is taken, `copy none: ...`, with the reason that a process runs in the copy.
5. **Ship and teardown stay as they are.** There the tree itself goes, and its copies with it.

## The tests, each red first

- A joint copy with a live child process in it, and then a print for another set: the folder and a file written there are still there, and the line names the pid. After the process ended, the next print removes it.
- The same for the record of one item's review.
- A copy at an older HEAD with a live process: its files are untouched, and the dispatch says `copy none` with the reason.
- With nothing running in it, a copy goes and is put back as today. Teardown removes one in use.

**Does any check run on less.** No. Nothing is judged differently, only files stay longer.

**What a host does until then.** A long run gets a tree of its own name and never a `-review-` copy.
