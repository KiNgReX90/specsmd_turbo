# Handoff: an item's dependents are released only at its integrate, because integrate and the review record prove the one tree a next builder would edit, so no two items of one chain overlap

Row 0bw. Met on the first host on 2026-11-26 on Omega and Delta, in the single chains of its running intents, on the build installed there, `a8873ebb`. The tip holds the same `src/`.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of the tip `49d32594`, whose orchestrator files equal the installed copy byte for byte. They hold at `1eb4a145` too (read on 2026-12-24). Row 0am, still open, makes `dispatch-log` refuse what frontier holds. This row moves the point frontier releases at, and so changes 0am's refusal. Widened on 2026-12-02 from the first host's harness decisions of 2026-12-01: the waits for a clean tree inside one intent, the prove on a committed item (step 9), and the record's lock, which that plan asked to narrow to its item (step 10). Step 10 was fitted to row 0ea on 2026-12-24, and its cost was met on Delta the evening before.

## What is wrong

1. **frontier releases at integrate.** `completedIds` holds the integrated items (`S/run-frontier.cjs:163`, `itemIntegrated` at `:55-57`), and `unblocked` asks every `depends_on` to be in it (`:169`). The rest print `waiting` (`:239`). The text dispatches the next item after the integrate (`src/flows/inferno/agents/orchestrator/agent.md:78`).
2. **Integrate proves the live tree.** It refuses an uncommitted file that a check it runs reads, since the check reads the working tree and a host wrapper mirrors it (`S/run-integrate.cjs:255-261`). A run whose scope moved under it fails (`:320-323`, `S/run-proofs.cjs:186-189`).
3. **The record proves the live tree too.** It refuses over an uncommitted file the item owns or its review lists (`S/run-review.cjs:305-317`, `DIRTY`). It runs no mutant while any other uncommitted work is in the tree, and its proposals move to the intent review (`busy`, `S/run-mutant-runs.cjs:59-68`, and `:235-237`). Its mutants are written into the tree in place (row 0at).
4. **So a next builder blocks or weakens each proof of the item before it.** Releasing the dependent only at the integrate is what keeps them apart. Row 0am measured what an early dispatch costs on today's code: a record with no mutant (five proposals moved to the intent review), a record refused `DIRTY`, and up to 4 h 31 min with no integrate.

## Evidence

The measurements are the item-speed oracle's of 2026-11-26, `/home/ruben/.local/share/skoft-agents/Skoft_CRA/tech-lead/oracle/oracle-item-speed-20261126.md`, over the five items integrated that day. The plans in flight are single chains on one cargo tree. An item's loop took 127 min: build 39.5, two cold reviews 18.2, the record with its mutants 8.3, corrections 12.5, oracle 4.1, integrate 29.3 and turns 15.3. The next item's build waits for all of it but the build, about 88 min an item. Released at the commit, that build would run beside the reviews, the record, the corrections and the integrate. The oracle counts up to 0.6 h an item, an expectation that depends on how often a correction changes what the next builder reads.

### Hours, as the host counted them on 2026-12-01

Up to 105 h over the 175 items it had left (0.6 h an item), and 12 to 25 h on the chain where it binds (0.2 to 0.4 h an item): Settings, Documents, First start and Dashboard, 62 items in four intents, each intent of width 1 and each waiting on the one before. The counts are expectations of `tech-lead/harness-spar/decisions.md` and of its second read, `data/astra-second-read.md`, under `/home/ruben/.local/share/skoft-agents/Skoft_CRA/` on Alpha.

### Met again on Delta on 2026-12-01: the waits for a clean tree

The readiness session built three items of one frontier at once in one tree (`data/delta-items.md` there, the rtc items, whose tiles add up to each item's wall clock). 4 h 18 m of the five items' time reads "waiting on a sibling item". Read tile by tile it is three things:

- **2 h 30 m waited for a clean tree.** Item C, committed and reviewed clean at 09:05:16Z, held its one real-app prove until A and B had landed, 11:28:11Z (2 h 23 m; B's integrate was red meanwhile on A's code and on a host fault). Item B's integrate waited 7 min for A's correction, in the session's words at 09:38:03Z: "its integrate needs a clean tree, so I'm waiting on item 1's correction first."
- **1 h 38 m an orchestrator sat in one foreground wait while another item's hand-back or verdict stood ready** (22, 51, 15 and 9 min). That is row 0bo's waiter, not this row.
- **11 min it was busy with another item.**

None of it is the record's lock on the tree. The harness decisions had read all of it as that lock (4.3 h, "the review record locks its item, not the tree"). Over every transcript on Alpha, Delta and Omega, searched on 2026-12-01 at 23:11Z, four calls were ever refused `RECORD_RUNNING`: Omega 2026-11-21 at 00:11Z and 01:58Z, Delta 2026-11-23 at 16:09Z and 2026-11-30 at 12:37Z, the last a record started twice.

### Met on Delta on 2026-12-15: a builder's edits void an integrate beside it

The session of `an-identifier-the-maker-adds-stays-with-the-product-and-own-code-leaves-the-identifier-count` had several items in one tree, on the build at `915c1677`. Two of its integrates ran while the builder of item 6 wrote there. Times are UTC, read from the runs' logs.

- **10:36:56Z to 11:20:15Z, 43 min, red on that alone** (`integ-item4b`). It waited 15 min for the machine. Item 6's builder got a correction at 10:38:03Z and wrote from 10:39:38Z to 10:40:50Z, inside that wait. The first check reads the whole tree. It ran 2 s, exited 0 and failed with "verification inputs changed while the command ran". Every other check passed. The next run, on the still tree after the correction's commit, took 41 min and was green.
- **07:03:49Z to 07:40:03Z, 36 min, red on that and on more** (`integrate5c`). `npm run test:definitions` ended with exit 0 after 606 s and was voided the same way. `cargo test` failed on two tests of its own in the same run ("no such column: sc.own_code"), a red that a fold of main took away. So the edit cost 10 min here, and not the 36.

The session's line (its outbox #11, 11:21:17Z) counts both runs whole, about 80 min. Read from the logs it is 53 min. Its own fix is to integrate only between two rounds of a builder. So item 4 stood still from 11:20:15Z until item 6's correction was committed at 12:09:25Z, and was green at 12:52:55Z. What it asks of the flow is step 2 below: "integrate running over a snapshot of HEAD rather than the live tree".

Both runs also minted greens for bytes no check had read. That is row 0dk, and it is built first. In the proof tree of step 2 the check, the machine's copy and the proof all hold the commit, so an edit in the live tree reaches none of them.

### Met on Delta on 2026-12-23: a record that only waits keeps verify-item out

The session of `the-catalogue-the-mails-the-feedback-and-the-publish-job-keep-what-was-sold-and-sent` stopped its own first review record twice, at 21:53:09Z and 21:57:24Z, on the build at `915c1677`. Each time it then committed the next item and ran its `verify-item`, which a record job keeps out of its tree (`KEPT_OUT`, `S/run-review-job.cjs:43`). The record had planted nothing either time. It stood in the machine's line, place 9 of 9 and then 10 of 10. The two calls ran 9 s and 20 s and were green. The record gave up about 4 min of waiting and joined the line again at its end. After step 3 such a `verify-item` runs in the live tree beside it.

## How to fix

1. **A proof tree.** `run.cjs worktree` also makes one detached worktree of the intent at a fixed path beside it (`<tree>.proof`). It runs `worktree.bootstrap` there once (`S/run-worktrees.cjs:124`), and `teardown` removes it. Its run records go to the detached folder `S/run-state-dir.cjs:11-16` already names. A fixed path keeps a host's remote copy of it warm.
2. **Integrate proves the commit there.** Every form folds the base into the live branch as today, then checks the proof tree out at that HEAD and runs every check there. Proofs are keyed by content in a folder every tree of the repository shares (`S/run-proofs.cjs:150-158`, `S/run-lib.cjs:370-373`), so a proof the proof tree mints holds for the live branch's commit. The landing reads each command's proof for the committed HEAD (`scopeHash` with `ref`, `S/run-proofs.cjs:25-40`) and runs a command that has none in the proof tree. The dirt refusal (`S/run-integrate.cjs:259-261`) and the moved check (`:320-323`) then read the proof tree, where only the run writes. The fold keeps its own refusal of a dirty file git will not merge across (`S/run-gate.cjs:89-93`).
3. **The review and the record read the commit there.** The lens dispatch names the proof tree as the tree to read, or the reviewer's own copy at that HEAD once row 0at's fix point 6 is built. The record runs its mutants there, after any run there ended (row 0at's mark, kept per tree), and binds the listed files as the commit holds them (`filesHash` with `ref`, `S/run-review-hash.cjs:37`). The landing reads the review at the committed HEAD too (`itemReviewCurrent`, `:230-239`, and the status check of `standsSince`, `:210`). The review file is written and committed in the live tree, as today.
4. **frontier releases at the commit.** `unblocked` (`S/run-frontier.cjs:169`) also takes a dependency that is committed: its verify-item proof is `current` at HEAD (`proofAtHead`, `S/run-item-proof.cjs:137-163`), its ladder has not ended, and none of its files is dirty. A dependent still waits while its `ownership.editable` meets the dependency's files, the editable list with every path a dispatch of it claimed or was granted (`S/run-item-proof.cjs:153`). It prints `waiting <item> on <dependency> (shares <path>)`, because a correction of the dependency may need that file.
5. **The refusals follow.** Row 0am's `WAITING` in `dispatch-log` refuses a dependent whose dependency is neither integrated nor committed as in step 4, or shares a file with it, naming the path. 0am's frontier line for a built item (`built <item> owes ...`) stays. `integrate --item` refuses `WAITING` while a dependency is not integrated, so items still land in dependency order. Today nothing in integrate reads `depends_on`.
6. **A correction of the dependency.** It cannot change a file the dependent owns. The dependent waits on a shared file (step 4), and a grant of one of its files to the correction is refused while the dependent's dispatch is open (`refuseOverlap`, `S/run-dispatch-overlap.cjs:41-53`), which offers to join the two as one chain (`:49`). When the correction's commit changes a file the dependent's `context` manifest names, frontier, run after that commit (step 8), prints `delta <dependent> <path>`. Those lines ride the dependent builder's next correction as its deltas from predecessors (`agent.md:53`, `:70`), so they add no round while its first review asks for a fix, as 5 of 5 did on 2026-11-26. A review of the dependent that lists such a file is owed again by the hash rule (`S/run-review-hash.cjs:14-17`). The dependent lands only on its own green integrate, after its dependency's.
7. **One compile tree still takes one builder at a time.** `agent.md:60` serializes builders that share a compile tree. So the dependency's correction goes to its warm builder once the dependent's builder has handed back, and neither compiles the other's half-made edit. That is one reason the 0.6 h is an upper bound.
8. **Text.** `agent.md:78` also runs frontier after each item's commit, and dispatches what it released in the round of that item's review.

   The Codex text of steps 4 and 8 is `src/flows/inferno/codex/skills/specsmd-inferno/references/procedure.md:57-66` and `:123`, with 4 words left in its budget, so a sentence there replaces one.
9. **A committed item's prove runs in the proof tree.** Row 0by's order walks the whole verify-item on the corrected commit. There `real_app.prove` (`S/run-real-app-prove.cjs:64`) gets the proof tree, at that HEAD, as its working folder and its `INFERNO_TREE`, and the proof binds HEAD's bytes, so no sibling's uncommitted file is in what it builds and it waits for none. It waits for what runs in the proof tree, or runs on another machine under row 0bv's groups. verify-item before the commit stays in the live tree, where the files it judges are.
10. **A record's lock goes where its mutants go.** The job file, `running()` and `refuseRacing` (`S/run-review-job.cjs:55-68`) are kept on the tree the mutants are planted in, the proof tree after step 3. So a verify-item in the live tree runs beside a record, of whichever item. Integrate, the gate and a prove, which use the proof tree, wait as today. A detached record of another item waits its turn there and takes over the host session the one before it leaves (row 0ea). While it waits, the proof tree stays at its commit when that commit holds the item's files as its review read them, so a commit in the live tree does not end that session. An early lane is in neither tree: row 0bd gives it one of its own, so it and a record never wait for each other. The lock is never narrowed to its item while the mutants stand in a tree another step reads. A sibling's verify-item would run its check over a planted mutant, and its verdict would be that mutant's (the file's own reason, `S/run-review-job.cjs:16-24`, and row 0at).

11. **The proof tree gives the live tree's key, or it proves nothing for it.** Added on 2026-12-24 from the code. Four things decide it:
    - **The config.** The key holds the config's path relative to the tree (`S/run-proofs.cjs:153`). A `--config` file git ignores, as the first host's `<tree>/.cache/gate-config.yaml`, is not in a detached checkout. The step copies it to the same relative path in the proof tree.
    - **The command line.** The key holds the command as written. A line that spells the live tree's absolute path would, run in the proof tree, still send the live tree to the test machine and file its green for the commit. The step refuses such a command before it runs anything, naming it and asking for `.` in its place. The first host's own script writes `.` since 2026-11-19 (`scripts/remote-config.mjs`, a file of that host).
    - **Leftovers.** An untracked file a run left there is part of the hash (`S/run-proofs.cjs:27-60`). Before each checkout the step removes what git calls untracked and not ignored, and it refuses when a tracked file is changed.
    - **Dependencies.** After each checkout it calls `bootstrap` again, which runs only the phases whose dependency files changed (`S/run-worktrees.cjs:124`).

Weighed and not chosen: a tree of its own for the next builder. It would leave integrate and the record as they are and spare step 7's wait. It would carry each dispatch record between trees, since `dispatchDirectory` keys them by the tree's real path (`S/run-snapshot.cjs:61-63`), and the dependent's review would wait until its commit joins the branch.

## Does any check run on less

No. Every command of an integrate, every mutant of a record and every real-app prove still runs, on the item's commit in place of the live tree. The commit is what ships. One thing a live-tree check could see is gone: an uncommitted file. Today a landing refuses that file, so no landed item was ever proven with one. The order of landing stays, by step 5.

## Order

This row needs a plan of its own. Rows 0dk and 0at (points 1 and 2) come first. Row 0ea comes before step 10. Rows 0am and 0by change the same refusals and the same verify-item, so they are planned with it or before it. Row 0bu's order and row 0bo's pair can be built before it and stay. Steps 1, 2 and 11 are one item and pay on their own: no builder's edit voids an integrate after them.

Tests:

- In `S/run-integrate-beside.test.cjs`: with a `--config` file git ignores, the proof tree's green is read by the landing. A command that spells the live tree's path is refused before any command runs. An untracked file an earlier run left in the proof tree does not change the key.
- In `S/run-frontier.test.cjs`: a dependency committed with a current verify-item proof releases its dependent as `ready`. A dependent that shares an editable or granted path prints `waiting ... (shares <path>)`. A dependency with no current proof keeps its dependent waiting.
- In `S/run-dispatch.test.cjs`: row 0am's cases under the new rule, and a dependent that shares a path is refused `WAITING` with the path.
- In `S/run-integrate-beside.test.cjs`: with a dependent's uncommitted file inside a running check's scope, integrate runs its checks in the proof tree, goes green and completes the item. A landing on the same commit runs nothing. `integrate --item <dependent>` is refused `WAITING` before its dependency integrates.
- In `S/run-review-mutants.test.cjs`: with another builder's uncommitted file in the live tree, an item's record runs its mutants in the proof tree and owes nothing to the intent review.
- In `S/run-review-fold.test.cjs`: a review recorded at the commit stays current at the landing while a file it lists is dirty in the live tree.
- In `S/run-real-app-prove.test.cjs`: with another builder's uncommitted file in the live tree, verify-item of a committed journey item runs `real_app.prove` in the proof tree, which does not hold that file, and its proof is current at HEAD.
- In `S/run-review-job.test.cjs`: while a record job of item `a` runs in the proof tree, `verify-item b` in the live tree is not refused, and `integrate`, `gate` and a foreground record of `b` are, each with the wait on that job. A detached record of `b` waits its turn, in the session of `a`'s record, also when the live tree got a commit of `c` meanwhile.

## Which part is the flow and which the host

All of it is the flow's. The host's part, not for the builder of the row: its wrapper sends the proof tree as any tree of the repository, since it keys on the root commit (`/home/ruben/.local/share/skoft-agent-hooks/remote-run.sh:170-172`). Each machine keeps a second copy per intent, with one cold compile (`cargo test` 1,265 s cold against 605 s warm, by the oracle) and its disk. Omega read 102.0 GiB against its 90.0 GiB prune line in support-period's `session-o67eke-open.log` at 15:25:22Z.

## Why row 0am's evidence no longer bites

- **The mutants that moved to the intent review.** The record runs them in the proof tree, at the item's commit, where no builder's file is.
- **The record refused `DIRTY` over `src-tauri/src/commands/license.rs`.** The next builder owns no file of the item before it, and the record binds the commit in the proof tree, so another builder's edit in the live tree is nothing it reads.
- **No integrate for hours.** Integrate's checks run in the proof tree. In the live tree a builder's file meets only the fold, which merges past every file the base did not change.

Row 0at keeps its rule inside each tree. Row 0bl is unchanged: a `check: true` mutant runs bare in the tree where the record runs, now the proof tree (`S/run-mutate-check.cjs:15-17`). Row 0bu's run at the commit is the run of step 2.

## Until it is built

Row 0am's workaround stands. The orchestrator dispatches only an item `frontier` prints `ready` that has no dispatch or review yet, and a dependent waits for its dependency's integrate. With row 0bu's brief line the integrate checks start at the commit, beside the reviews, so that wait is shorter. Items of a frontier that do not depend on each other go out in one round, as today (`agent.md:40`).
