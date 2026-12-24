# Handoff: `verify-item` and `integrate` have no detach-and-wait form while `gate` and `review` do, so a call whose checks or real-app prove run past two hours outlasts the agent's tool call cap

Row 0bo. Met on the first host on Delta on 2026-11-24, 2026-11-25 and 2026-11-26, on the build installed there, `a8873ebb`. The tip `c38b8b1b` holds the same `src/`, and the references below were read again on 2026-12-24 at `1eb4a145`. Widened on 2026-11-27 from the first host's background-deadline oracle of 2026-11-26, which held it a handoff because the host has a workaround. Widened again on 2026-12-02 with the waits its sessions wrote for a subagent. That part is the section "The orchestrator's wait for a subagent". It needs none of the points before it and can be built first, on its own: it is the largest number of hours this row holds.

## What is wrong

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

1. **Two long steps only block.** `verify-item` runs the item's own check and, on a host that sets `real_app.prove`, the real-app prove of the journeys the item changed (`proveItem`, the run at `S/run-real-app-prove.cjs:64`). `integrate --item` folds the base and runs every integrate command. Each returns only when its last command ends (usage `S/run.cjs:59-60` and `:71-73`).
2. **`gate` and `review` have the form.** `gate --detach` starts the gate as its own process, and `gate --wait` blocks at most `--minutes` (default 9) and exits 4 while it runs (`S/run.cjs:78`, `:83`, `:127`). `review --detach` and `review --wait` do the same for a record (`:67-68`, `S/run-review-job.cjs`). Only `S/run-gate*.cjs`, `S/run-review-job.cjs` and `S/run-snapshot.cjs` read `options.detach` or `options.wait`.
3. **The orchestrator calls run.cjs through a tool with a call cap.** A Claude Code Bash call ends at its timeout, two hours at most (7200000 ms on the first host). The tool then moves the call to the background and stops it later: two hours later on 2026-11-24, ten minutes later since 2026-11-26 (Evidence). A call the session starts in the background is stopped at two hours, a headless session can lose one when its turn ends, and the first host refuses `run_in_background` with a hook. So no tool call can hold a step that runs past two hours, and the orchestrate procedure names no other way to run it.
4. **The steps now run that long.** On the first host a real-app prove walks the item's journey files and their can-fail mutants on the real binary. Since the host's lane gives the machine lock to waiting runs between walks (`5ab96a3a5`), one prove of one journey file took 5926 s and another 7075 s. On 2026-11-25 the walk of one item took 10,837 s (3.0 h).

## Evidence

All on Delta, read from the sessions' transcripts in `~/.claude/projects/-home-ruben-dev-Skoft-CRA/`:

- **Checklist session, transcript `2b3bbac2`.** `verify-item cca-the-checklist-opts-into-signal-arc` started 2026-11-24T15:44:34Z in the foreground with timeout 7200000. At 17:44:34Z the tool answered: "Command did not complete within its 7200s timeout and was moved to the background (ID: bpoo67qqe). ... If it is still running after 2h in the background, it will be stopped". The session ran the same call again at 18:00:23Z (5929 s, `PASS 5926s real_app.prove`) and at 21:07:45Z (7079 s, `PASS 7075s real_app.prove`), which returned 121 s under the cap.
- **Vuln-policy session, transcript `8a800496`.** `integrate --item` started 2026-11-24T18:01:05Z. At 7201 s the tool moved it to the background (ID `b4c0y17ys`). Its log closed at 20:04:47Z with "1 of 21 integrate command(s) failed".
- **Checklist item 2.** `verify-item cca-the-checklist-stands-in-products-frame` started 2026-11-25T01:46:12Z in the foreground. The host's hook had refused `run_in_background` with "In this headless session a background command is stopped when the turn ends on some claude versions (an integrate died this way on 2026-11-23)". At 03:39:11Z the call was still running (pid 3038305, 6778 s).
- **A session's own guard.** Transcript `ac78d274`, a third intent, wraps its `integrate --item` in `timeout 7100` (2026-11-25T02:20:56Z). That guard kills a longer integrate and loses the run.
- **Checklist item 3, 2026-11-26, Claude Code 2.1.330.** The checklist session again, resumed by its launcher, stream `~/dev/intent-mail/sessions/checklist-arcs/run-20261126T132843-subscription.jsonl`. `verify-item` for item 3 started 18:35:25Z in the foreground with timeout 7200000. Line 332, 20:35:27Z: "moved to the background (ID: b2av2er9c). ... If it is still running after 10m in the background, it will be stopped and you will be notified." Line 406, 20:45:26Z: "Background command "Run verify-item for item 3 after the correction" was stopped after reaching its background time limit". 2.2 h of walk were lost. 1.8 h more, to 22:34:48Z, went to a wait on the step's log, which never got its exit line.
- **What the session did next.** It started the step again with a bare `setsid` (pid 3529889) and waited on its log. That keeps the proof, since run.cjs writes it and the exit line. It has no liveness check, and at 23:09Z the run held the machine's integration lock outside its launcher's stop.
- **The deadline is the harness's, and it moves.** The 2.1.330 binary on Delta gives a call moved at its timeout max(600000, `BASH_DEFAULT_TIMEOUT_MS`) ms more, whatever timeout the call set, and a background call at most max(7200000, `BASH_MAX_TIMEOUT_MS`), behind a flag that is on by default (its strings, read by the host's oracle on 2026-11-26). Omega ran 2.1.322 and Alpha 2.1.332 that day. A verdict that rests on a harness deadline is lost when the harness changes; a detached job with its own wait is not.

## How to fix

1. **`verify-item --detach` and `integrate --detach`.** Each starts the step as its own process in the tree through `S/run-jobs.cjs` (`detach()` `:81-100`, `alive()` `:41-54`), as `gate --detach` and `review --detach` do (`S/run-gate.cjs:295-302`, `S/run-review-job.cjs`). It writes the step's lines, payload and exit code where `--wait` reads them. A second `--detach` of the same step for the same item, or for the tree when `integrate` names no item, exits 2 while the first runs. `--detach --json` names the job's pid, as `gate --detach` does (`S/run-gate.cjs:300-301`), so a host can stop it. `verify-item --wait` and `integrate --wait [--minutes <n>]` block at most n minutes (default 9, as `gate --wait`). They exit 4 while the step runs, then print its lines and exit with its own code.
2. **A job that died reads as dead.** When the job is gone and left no result, `--wait` prints that it ended without a result, the log's last lines and the call that starts it again, and exits 5. The legend already gives 5 to a step with no verdict that runs again (`S/run.cjs:19`, `:139`). So a killed walk never reads as running, and never as a red a builder is sent to fix. Today `gate --wait` and `review --wait` read a died job as exit 2 (`S/run-gate.cjs:314-318`, `S/run-review-job.cjs:119-124`).
3. **The procedure names the pair.** `S/run-call.cjs` gets a start call and a wait call for each step beside `verifyItemCall` (`:98`), `integrateCall` (`:101`) and `integrateAgainCall` (`:104`). Every site that prints one of those prints the start call and then the wait call: `S/run-frontier.cjs:61`, `S/run-review.cjs:103`, `:187`, `:363`, `:399`, `S/run-item-proof.cjs:418`, `S/run-integrate.cjs:348`, `S/run-peers.cjs:200`, `S/run-gate-marks.cjs:55`, `S/run-mutant-coverage.cjs:161` and `S/state-transition.cjs:141`, `:191`. Wherever the orchestrator text runs `verify-item` or `integrate` (`orchestrator/agent.md:68`, `:76`), it runs `--detach` and then `--wait` until the exit is not 4. The Codex text is `src/flows/inferno/codex/skills/specsmd-inferno/references/procedure.md:113-123`, with 4 words left in its budget, so the pair replaces the plain call there. With it, row 0bu's integrate beside the reviews needs no host wrapper either.
4. **What a running job keeps out.** The job writes the run mark row 0at's points 1 and 2 read, so a review record waits for it as it waits for a foreground integrate. `detach()` registers it, so `teardown` may stop it (`S/run-jobs.cjs:93-95`). `everyJob` (`:57-61`) lists the gate and the lanes alone and stays so: `--supersede` reads it, and must not stop an integrate. `verify-item --detach` and `integrate --detach` do every refusal that needs no command before they detach, so a usage error or an owed review is told at once.
5. **The tests.** Beside the tests of `verify-item` and `integrate`: give the host a check that sleeps past a `--wait` of a fraction of a minute. Then `--detach` returns at once and its `--json` holds the pid, `--wait` exits 4 while the check runs and afterwards exits with the step's own code and prints its lines, and a second `--detach` while one runs exits 2. A job killed with SIGKILL reads 5 at the next `--wait`, never 4. The tests of the printing sites read the start call and the wait call where they read the call today.

## Does any check run on less

No. The same step runs in another process, and its exit code, its lines and its proofs are the step's own. A run that died reads as no verdict and is run again.

## The orchestrator's wait for a subagent

Added 2026-11-25 from the first host's stall oracle (its cause 6), on the same build. The orchestrator text names no wait for a subagent started in the background or resumed with a message. Neither `orchestrator/agent.md` nor `orchestrator/skills/orchestrate/SKILL.md` mentions `run_in_background`, a resumed agent or `SubagentHandback`. A subagent that hands back writes a `SubagentHandback` tool call and never an `end_turn`, so an orchestrator that waits for the turn to end reads the result late. The oracle measured the hand-backs of one session (techdoc) read 9 to 80 minutes after they were written.

Fix, with point 3 above: the orchestrate procedure dispatches builders and reviewers in the foreground where the tool allows it. After a background start or a message resume, it waits for the agent's hand-back, its `SubagentHandback` result, and never for an `end_turn`. That is one line in the orchestrator text, held by the role-text tests. The line names the waiter below.

### The waits the sessions wrote instead

Added 2026-12-02 from the first host's harness decisions of 2026-12-01 (change 1 and cache finding C4 of `tech-lead/harness-spar/decisions.md`), every number measured again. Host paths are under `/home/ruben/.local/share/skoft-agents/Skoft_CRA/` on Alpha.

With no wait named, each session writes its own over the agent's transcript, and one shape of it does not return at the hand-back: `tail -n +N -F F | grep --line-buffered A | grep -m1 B` sits out its `timeout`. The last `grep` exits at the match. `tail` and the middle `grep` live on until the middle one writes again, and the hand-back is the last line a finished agent writes, so it never does. A group `{ grep ... | grep -m1 ...; pkill -P $$ -x tail; }` does not help, since its `pkill` waits for the same pipeline. With no stage between (`tail -F F | grep -m1 B`) the wait returns, because `tail` sees its closed pipe.

- **Reproduced on Alpha on 2026-12-01 at 23:27Z** (coreutils 9.4) with the script at the end of this file. The hand-back line is written 2 s after the wait starts, under `timeout 20`. With no stage between, the wait ends after 2 s with exit 0. With a stage between, and with the group, it ends after 20 s with exit 124.
- **Measured over the orchestrators' transcripts of Alpha, Delta and Omega**, every wait that started from 2026-11-24T00:00Z to the measurement on 2026-12-01 at 23:23Z, each against the time of the hand-back line in the agent's own transcript (`inferno-manager/measure-20261202/wait-idle.sh`):

| The wait | Calls | Ended more than a minute after the hand-back | Idle after it |
| --- | --- | --- | --- |
| `tail`, `grep`, `grep -m1`: a stage between | 95 | 47 | 47.7 h: Alpha 28.3, Omega 14.3, Delta 5.1 |
| `tail`, `grep -m1`: none between | 47 | 2 | 0.3 h |
| another `tail -F` | 1 | 1 | 0.7 h |
| a script that polls the file | 82 | 0 | none |

- The longest ended 114 min after the hand-back (Alpha, transcript `542dcc56`, the wait that started 2026-11-30T17:42Z).
- **By item.** The host's item reports of 2026-12-01 sum 36.5 h of these waits with nothing of the item running, 0.4 h an item on Delta and 2.1 h on Alpha and Omega (`tech-lead/harness-spar/data/delta-items.md` and `alpha-omega-items.md`). Over the 175 items the host had left that day that is 70 h at 0.4 h an item and 228 h at 1.3 h, its mean over both.
- **It costs the cache as well.** A wait of 7000 s ends past the hour an orchestrator's cache lives, so the wake writes about 150k tokens again: 20 times at about 1.2 USD in one session, 1.1% of the host's spend (`tech-lead/harness-spar/data/cache-misses.md`, section 5, item 3).
- **Several agents in flight.** A wait on one agent holds the hand-back of another. In the readiness session on Delta on 2026-12-01, with three builders at once, finished hand-backs sat 22, 51, 15 and 9 min behind a foreground wait on another agent or run, 1.6 h in one intent (`delta-items.md`, the rtc items).

### How to fix the wait

1. **One waiter the flow ships, for Claude hosts.** A Codex orchestrator has `wait_agent`, whose floor `S/run-codex-wait.cjs` holds. `run.cjs wait-agent <agent-id>[:<line>] ... [--minutes <n>]`, in a leaf script `S/run-agent-wait.cjs`, finds each `agent-<id>.jsonl` under `projects/*/*/subagents/` of `CLAUDE_CONFIG_DIR` (default `~/.claude`) and polls it once a second, whole lines only, from the line given. A hand-back is a line of type `assistant` whose content holds a `tool_use` named `SubagentHandback`, never a line that only names it. The step returns at the first hand-back of the agents it names, with exit 0, that agent's id, the line and the first 300 characters of its message, and prints the call that waits on for the others. At its cap it exits 4 with the call to run again, as every `--wait` does. The cap defaults to 9 minutes and is at most 55, so a wake falls inside the hour the orchestrator's cache lives. A file that does not appear within 5 minutes exits 3. An agent that ended without a hand-back, on an error or a stop, writes no such line, so the exit 4 line names how long ago each transcript last grew. The orchestrator then asks after that agent and does not wait again blind.
2. **The line to start from.** `run.cjs wait-agent --mark <agent-id>` prints `<agent-id>:<line>`, the file's line count plus one, taken before a message is sent. So a hand-back written between the message and the wait counts, and an older one does not.
3. **The text names it.** In `orchestrator/agent.md:70`, after "Send it back to the SAME builder with a message": "After a message or a background start, wait with `run.cjs wait-agent {agent-id}:{line}`, the line from `--mark` before the message, again while it exits 4. Never a pipe over the transcript." About 35 words. The file counts 3136 of its 3385 (`src/__tests__/unit/inferno/text-budget.test.ts`). In a run where the runtime wakes the orchestrator at a hand-back, ending the turn is the wait, as today.
4. **Tests**, in a new `S/run-agent-wait.test.cjs` over a temp folder of transcripts. A hand-back written 1 s after the start returns within 2 s with exit 0. A user line and an assistant text line that name `SubagentHandback` do not count. Of two agents the first to hand back returns, and the printed call names only the other. A hand-back before the given line does not count, and one on it does. A half-written line counts only once its newline is there. With no hand-back the step exits 4 at its cap and prints its own call. A file that never appears exits 3. `--mark` prints the count plus one. In `src/__tests__/unit/inferno/inferno-flow.test.ts` the orchestrator text holds the sentence of point 3.

No proof moves: the wait reads the same hand-back.

The first host's own `~/.claude/scripts/wait-handback.py` and its test are a working model of all of it but two: it returns only once every agent it names handed back (two files with hand-backs at 2 s and 9 s returned at 9.05 s, Alpha, 2026-12-01 23:2xZ), and it takes a path and a line by hand.

### Meanwhile

Sessions dispatch builders and reviewers with `run_in_background: false`. After a resume, the first host's sessions wait with `~/.claude/scripts/wait-handback.py <transcript>:<line>` in the foreground, on its four machines since 2026-12-01, in place of the `agent-wait.py` this section named before. Its cap is 55 minutes and exit 4 means run it again. With more than one agent in flight they wait for the first: `bash -c 'W=~/.claude/scripts/wait-handback.py; $W <a>:<n> & $W <b>:<m> & wait -n; r=$?; kill $(jobs -p) 2>/dev/null; exit $r'`, which returned at 2.06 s in the same test.

### The reproduction

```bash
f=$(mktemp); H='{"type":"assistant","message":{"content":[{"type":"tool_use","name":"SubagentHandback","input":{}}]}}'
try() { : > "$f"; (sleep 1; echo '{"type":"user"}' >> "$f"; sleep 1; echo "$H" >> "$f") & s=$SECONDS; F=$f timeout 20 bash -c "$1" > /dev/null; echo "exit $? after $((SECONDS - s)) s: $1"; wait; }
try 'tail -n +1 -F $F | grep -m1 SubagentHandback'
try 'tail -n +1 -F $F | grep --line-buffered assistant | grep -m1 SubagentHandback'
try 'tail -n +1 -F $F | { grep --line-buffered assistant | grep -m1 SubagentHandback; pkill -P $$ -x tail; }'
rm -f "$f"
```

## Until it is built

The first host's workaround, decided on 2026-11-26: a helper of its own, `~/.claude/scripts/intent-run.sh`, starts every `verify-item` and `integrate`, and any other command of a session that can run past ten minutes, as a detached run with its own log, pid and exit record. The session reads the run with the helper's `wait`, in the foreground and inside the hour, and a run that died without an exit reads as `KILLED`. A stop of the session ends every process that carries the session's mark. The wait on the log's closing line that stood here before cost 1.8 h on a dead log on 2026-11-26. No session wraps either step in a `timeout` shorter than the step. How long the prove takes on the first host (machine lock waits and yields, the walks of earlier items' mutants) is the host's concern, not this row's builder's.
