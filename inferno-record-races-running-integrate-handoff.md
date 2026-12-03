# Handoff: a review record started while an integrate or a gate runs on the same tree plants its mutants under that run's checks, since a running record keeps the other steps out but nothing keeps a record out of a running integrate or gate

Row 0at. Met on the first host on 2026-11-21 by the Beta session of `the-lane-machine-and-lint-scripts-prove-every-refusal`, on the build at `a8873ebb`, and read in the code there; the tip `d46c3ae5` holds the same `src/`. Row 0am is the other face of the one tree: a builder's uncommitted edits ahead of an integrate. This row is a record's mutants inside a running integrate. Widened on 2026-12-02 with a third writer, a reviewer that breaks a line by hand (points 6 and 7), and with a verdict that becomes a proof of bytes the command never read.

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of `a8873ebb`.

## What is wrong

1. **The guard runs one way.** A record job keeps `verify-item`, `integrate` and `gate` out of its tree while it runs (`KEPT_OUT`, `S/run-review-job.cjs:43`; `refuseRacing` `:63-68`; `keepOut` `:71-73`, called before every step at `S/run.cjs:256`). Nothing refuses the record itself, foreground or `--detach`, while an integrate or a gate already runs there. The file's own reasoning, "a caller blocked on the record started nothing beside it" (`:16-17`), holds for one shell and not for a session that runs an integrate in the background and records reviews meanwhile.
2. **An integrate leaves no sign that it runs.** A detached gate and its lanes have job files (`S/run-jobs.cjs:19-28`); a foreground integrate or gate has none a record could read.
3. **A builder's edits do the same.** A builder dispatched or sent a correction while an integrate runs edits files that integrate's checks read, and nothing in `dispatch-log` asks whether one runs. Integrate refuses dirt a check reads only when it starts (`S/run-integrate.cjs:255-261`) and finds the change only at its end, as no verdict (`S/run-proofs.cjs:188`, "verification inputs changed").
4. **The refusal names nothing.** A command whose inputs moved ends as a fail with one line, "verification inputs changed while the command ran. Run it again." (`S/run-proofs.cjs:186-189`), naming neither the paths that moved nor the job that was alive in the tree. The scope counts untracked files git does not ignore (`S/run-proofs.cjs:39`), so a lane the gate itself starts beside its commands (`gate --detach`) moves them as soon as its tests write into the tree, and the session finds the writer only by hand.
5. **The mutants change the files the running checks read.** The batch writes each mutant into the tree in place and puts it back after (`S/run-mutate-batch.cjs`). A check that runs meanwhile reads the mutant: a red that is not the branch's work, or a check whose inputs changed under it.
6. **A reviewer writes into the tree by hand.** Both reviewer texts make the review file the only file a reviewer writes (`reviewer/agent.md:11`, `reviewer-quality/agent.md:11`), and the contract text says of a mutant "never run one yourself: the runner does" (`reviewer/agent.md:20`). Neither says that the checks of the commit it reads may be running on that tree, and neither names another place to see a test go red on a broken line. Under row 0bu's order, which the first host has run by hand since 2026-11-26, both reviewers read beside `integrate --tree`. No step of the runner stands between a reviewer and the file, so no refusal of this row reaches it.
7. **A change put back before the command ends is not seen, and its verdict becomes a proof.** `runCommand` compares the scope's hash at the command's start with the one at its end (`S/run-proofs.cjs:180` and `:186`). A line broken after the start and put back before the end leaves both equal. The command may have read the broken bytes, as a host wrapper does that mirrors the tree seconds after the start. Its green is then minted as the proof of the clean bytes, which the landing and the gate reuse, and its red goes to a builder as the item's own.

## Evidence

- The Beta session's WASTE line, 2026-11-21, verbatim: "I recorded item reviews while an integrate ran on the same tree, and review mutants edit the tree in place, so integrate's test:definitions went red on a mutant (scanner-store.mjs existsSync dropped) and verify:site said its inputs changed | lost: 0.7 | fix: run.cjs review --detach should refuse while an integrate or gate holds the tree, and integrate should refuse while a mutate batch runs there; I now serialize them by hand".
- The Omega session of `the-flow-logs-its-day-and-an-evening-reader-finds-what-went-wrong`, 2026-11-21, verbatim: "WASTE a hook-item integrate ended \"verification inputs changed\" because a digest builder edited scripts/flowlog/ under it | lost: 0.2 h | fix: no correction inside an integrate check scope goes to a builder while an integrate runs on the tree (held from now on); same rule as 0at for records".
- The second half of the session's fix already holds: integrate, verify-item and the gate are refused while a record job runs (point 1). What it met is the first half.
- The Omega session of `the-dossier-store-names-a-full-disk-and-keeps-each-filed-version-read-only`, 2026-11-21, read on Omega read only about 05:27Z: the gate `gate-20261121T041842Z` ran `npm install` on Beta from 05:24:58Z, exit 0 in 14 s, then printed the moved line, while that gate's own smoke lane (`lane-smoke-20261121T041839Z.log`, alive) walked `integration/rule-updates.test.mjs` in the same tree. That journey makes its feed folders in the tree's root (`mkdtemp(join(ROOT, '.rule-feed-journey-'))`, the host's `integration/rule-updates.test.mjs:32`), and `.rule-feed-journey-1ljc95/` was made at 05:25:02Z, inside the command's run. The writer is the host's and its fix goes to the host; the flow's part is that the refusal named none of it. The session's FLOW line, verbatim: "FLOW the final gate's npm install ended FAIL \"verification inputs changed while the command ran\" while the smoke lane walked real-app journeys in the same tree, and the tree now holds untracked .rule-feed-journey-1ljc95/ and .rule-feed-journey-CnNbEQ/ | evidence: gate-20261121T041842Z/0.log (npm install exit 0 on beta, then the refusal), lane-smoke-20261121T041839Z.log walking integration/*.test.mjs, git status in the intent tree | workaround: let the lane finish, fold origin/main, gate again".
- **Delta, the session of `the-checklist-wears-chapter-arcs`, 2026-12-01 (points 4 and 6).** `integrate-checks-8b` ran on the correction `094c3d3b9` from 07:47:50Z, beside the item's two delta reviews, and ended exit 2 after 816 s. `npm test` (262 s) and `npm run test:definitions` (453 s) each ended with exit 0 on the test machine and failed on the moved line alone (the session's `runs/integrate-checks-8b-20261201T074750Z.log`). Both reviews were clean by 07:54:49Z. The session found the writer by reading, its line at 08:01:35Z: "The red was the reviewer's hand-broken line moving the tree mid-run, not a verdict, so I'm running the checks again." The next run took 1340 s. The host's count of that night is in `/home/ruben/.local/share/skoft-agents/Skoft_CRA/tech-lead/harness-spar/data/delta-items.md`, lines 114 and 595.
- **Point 7, reproduced on Alpha on 2026-12-01 at 23:28Z** on the host's installed scripts and on this branch's `S/`, with the script at the end of this file. A file is broken 0.5 s after a 3 s command starts and put back 1.5 s later, and the command copies it in between. Both print `pass | the command read: BROKEN | proof of the clean bytes minted: true` and exit 1.
- Cost: 0.7 h on Beta, 0.2 h on Omega and 0.2 h on Delta (the 816 s), a red integrate whose red was a planted mutant, a site check that read changed inputs and two suites voided by a hand-broken line. Every session that pipelines a record or a review beside a running integrate meets it. Point 7 has no hours: it is a proof that proves nothing.

## How to fix

1. **A running integrate and gate mark the tree.** Integrate and a foreground gate write a job file beside the gate's (`integrate-run.json`, `gate-run.json`: pid, started, command) for the length of their checks and remove it at the end; a dead pid reads as not running, as `jobs.alive` reads a job.
2. **A record refuses while one runs.** A `review` call that would run mutants (one that records: with `--reviewer`, or a job's own run) and a `mutate` call refuse with `TREE_BUSY` while an integrate's or a foreground gate's mark, a gate job or a lane job is alive in the tree, naming what runs and how to wait for it (the gate's `--wait`, or the integrate's pid and start). A `review --detach` refuses before it starts its job. The dispatch-only `review --item` call stays free, since it plants nothing.
3. **A builder waits too.** `dispatch-log`, for a new item or a correction, refuses with `TREE_BUSY` while an integrate's or a gate's mark is alive and the dispatch's ownership (its editable paths and grants) meets what that run's checks read (`checksRead` and `dirt.reads`, `S/run-integrate.cjs:258-259`), naming the wait. And integrate refuses to start while an open dispatch, one logged and not yet accepted, owns a path its checks read, since that builder may still write it.
4. **The moved line names the paths and the jobs.** When a command's scope hash moved, compare the scope's file list and hashes before and after, and print up to ten moved paths, with every record, lane, gate or integrate job alive in the tree then (`S/run-jobs.cjs`). A lane's own guide says a lane may write nothing in the tree that git does not ignore, since it runs beside the gate's commands.
5. **The guard is one table.** `KEPT_OUT` and the new refusal read one map of which step keeps out which, so both directions are tested together.
6. **A reviewer only reads.** Both reviewer texts get, after "The only file you write is the review file": "not for a moment another, since the checks of this commit may be running on this tree. To see a test go red on a broken line, break it in a copy (`git worktree add --detach <folder> HEAD` outside the tree) and remove the copy." The parity tests (`src/__tests__/unit/inferno/inferno-flow.test.ts:84-94`, `reviewer-quality.test.ts:30`) bring it into the command bodies. It stays needed under row 0bw, whose reviewers read the proof tree integrate runs in.
7. **The moved check reads when a file was written, beside what it holds.** `runCommand` notes each scope file's mtime and inode before the run and compares them after it. A path rewritten during the run is `moved`, its bytes the same or not, and point 4's line names it. A command that writes one of its own inputs with the same bytes (`npm install` and `package-lock.json`, on a host that runs it in the tree) is named in a host key, `verification.rewrites`, a map from a command to the paths this check leaves out for it.

Tests, beside `S/run-review-job.test.cjs`:

- With a gate job running a slow finalize command, `review --item <id> --reviewer <id>` and `review ... --detach` exit with `TREE_BUSY` and plant nothing; after the gate ends both record.
- With an integrate running a slow check in a child process, the same.
- `review --item <id>` with no reviewer, the dispatch, prints as today beside a running integrate.
- With an integrate running whose checks read `scripts/a/`, `dispatch-log` of an item that owns `scripts/a/x.mjs` exits with `TREE_BUSY`, and of an item that owns only `docs/b.md` is logged.
- An integrate whose checks read a path an open dispatch owns refuses to start, naming that dispatch.
- A finalize command during which a fake lane job writes an untracked file in the tree fails with the moved line, the file's path and that lane's name; a write into an ignored folder moves nothing.
- In `S/run-proofs.test.cjs`, the script below as a case: the command whose input is broken and put back while it runs ends `fail` with `moved: true`, its line names `src/a.txt`, and no proof is minted. With the path listed for that command under `verification.rewrites` it passes.
- In `src/__tests__/unit/inferno/inferno-flow.test.ts`: both reviewer texts hold the sentence of point 6.

## Which part is the flow and which the host

All of it is the flow's. The first host's own part, a journey that makes its folders in the tree, is the host's fix and not this row's. Point 7 takes nothing from a check: a verdict on bytes the command did not read is no proof of the bytes it is filed under.

## Until it is built

On the host: never record a review (`review --reviewer`, `--detach` included), run `mutate`, or send a builder a dispatch or a correction whose files that run's checks read while an integrate or a gate runs on the same tree. Wait for its exit, then record or dispatch. Every reviewer dispatch also carries this, since a cold reviewer reads no brief of the session's: "Write no file in this tree but your review file, not for a moment: the checks of this commit may be running on it. To see a test go red on a broken line, break it in a copy (`git worktree add --detach /tmp/<name> HEAD`) and remove the copy."

## The script

Run as `bash moved.sh <scripts folder>` with the host's installed scripts or the tip's `S/`. Exit 1 is the defect, exit 0 the fix.

```bash
S=$1; d=$(mktemp -d); mkdir $d/repo && cd $d/repo && git init -q -b main . && git config user.email t@t && git config user.name t && git config core.hooksPath /dev/null
mkdir -p src .specs-inferno && echo ok > src/a.txt && printf 'verification:\n  integrate:\n    - "sh check.sh"\n' > .specs-inferno/config.yaml
printf 'sleep 1\ncp src/a.txt ../seen.txt\nsleep 2\n' > check.sh && git add -A && git commit -qm base
(sleep 0.5; echo BROKEN > src/a.txt; sleep 1.5; echo ok > src/a.txt) &
S=$S XDG_CACHE_HOME=$d/cache node -e '
const lib = require(process.env.S + "/run-lib.cjs"), proofs = require(process.env.S + "/run-proofs.cjs"), fs = require("fs");
const tree = process.cwd(), config = lib.readConfig(tree);
const run = proofs.runCommand(tree, config, undefined, "sh check.sh", "../log.txt");
const minted = fs.existsSync(proofs.commandProof(tree, config, undefined, "sh check.sh").file);
console.log(run.result, "| the command read:", fs.readFileSync("../seen.txt", "utf8").trim(), "| proof of the clean bytes minted:", minted);
process.exit(minted ? 1 : 0);'
echo "exit $?"; rm -rf $d
```
