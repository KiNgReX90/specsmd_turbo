# Handoff: no Claude role text says how to wait for a command, so a builder's own loop over a finished run's output held its answer for two and a half hours

Row 0ak. Found on the first host on 2026-11-20, in a builder of `the-article-14-drafts-cite-ask-and-print-what-the-law-owes`, on the build at `a8873ebb`, the tip. Read in the builder's and the orchestrator's transcripts, and measured over every subagent transcript on that machine with the script at the end. Reworded on 2026-12-07 from the first host's count of the sentence first proposed here: as a dispatch line it drew background runs, and a foreground sentence drew none (Evidence, last part). Point 1 of How to fix now proposes that foreground sentence.

Line numbers are those of `163eb980`, and they hold at `1eb4a145`.

## What is wrong

1. **The Claude texts carry no rule for running a command or waiting for one.** A Claude Code subagent's Bash call that outlives its timeout is moved to the background, and the runtime notifies the subagent when it exits. In a headless session the runtime kills a subagent's own background command when the session's turn ends, and that subagent never reports (noted by the first host on Claude Code 2.1.322 on 2026-11-20, `~/.claude/scripts/intent-session.sh:80`). None of the six builder files says to run a command in the foreground or how to wait for one: a search for wait, poll, sleep, foreground, background, notification or timeout in `agents/builder/agent.md` finds only line 121 (`halted`), line 32 (`tail`) is its one line on a command's output, and the cheap and escalate files and the three `commands/inferno-builder*.md` are the same body. The reviewer and quality reviewer texts say nothing either, and the oracle's "never loop" (`agents/oracle/agent.md:24`) is about a killed run. The Codex builder has the rule (`codex/skills/specsmd-inferno-builder/references/procedure.md:74`: one `wait` at `yield_time_ms` 1800000, "never a shorter poll").
2. **So a subagent writes its own wait.** It loops over the output file of a run whose exit the runtime already reports, often for a line the run can never print, and often with no deadline. The runtime's own note invites it: "Read the file only if ... you need a line it prints before you can go on".
3. **A wait of its own outlives its report.** While a subagent's own background work runs, it gets one report per result: a second report is refused, and what it writes after is delivered only when that work ends. The orchestrator then waits for a notification that comes only when the loop dies.

## Evidence

The first host's Delta (Debian 13), session `art14` (Claude pid 1933445), transcript `~/.claude/projects/-home-ruben-dev-Skoft-CRA/a8374aea-75e7-4a45-8c2c-0204bf35fd32.jsonl`, builder `ad9d125b746456156` (`specsmd-inferno-builder`, Opus 5.5 at high, transcript `.../a8374aea-75e7-4a45-8c2c-0204bf35fd32/subagents/agent-ad9d125b746456156.jsonl`), item `a14-the-distributor-and-the-public-notice-duties-are-asked`, `flow.lock` at `a8873ebb`. Times UTC, from the two transcripts.

- 01:52:26Z, the orchestrator resumes the builder with a review correction.
- 01:53:46Z, the builder runs `bash ~/.local/share/skoft-agent-hooks/remote-run.sh auto $PWD node --test scripts/verify-quotes.test.mjs 2>&1 | grep -E '^ℹ (pass|fail)|^✖|actual:|expected:' | head -12` in the foreground with `timeout: 600000`. At 02:03:47Z the runtime moves it to the background as `bvt0tsag4`: "You will be notified when it completes."
- 02:04:31Z, with `run_in_background`: `until grep -q 'remote-run: delta' <tasks>/bvt0tsag4.output 2>/dev/null || ! [ -s <tasks>/bvt0tsag4.output -o 1 ]; do sleep 10; done; echo done`. The line can never come, since the run's own `grep` passes only the pass, fail and assertion lines, and `! [ -s f -o 1 ]` is false whatever the file holds.
- 02:06:58Z, the notification of `bvt0tsag4` arrives (`completed (exit code 0)`). The builder reads the output at 02:07:02Z and goes on. Its loop runs on.
- The same builder waited the same way three times more: a foreground `sleep 240` at 22:43:49Z and a background `until grep -q ... bv1q5o9m9.output; do sleep 10; done` at 22:44:03Z on 2026-11-19, and `until grep -q 'restored\|differ' <tasks>/bhi8bp374.output; do sleep 10; done` at 02:07:45Z. Each watched a run whose exit the runtime reports.
- 02:19:56Z, the builder's report reaches the orchestrator. 02:21:26Z, the orchestrator sends one more step. 02:22:04Z, the builder's second SubagentHandback is refused. 02:22:10Z, the orchestrator reads: `Agent "Build a14 item 4: distributor and public notice" is waiting on its own background work`, and "Anything it wrote at the end of that run was not delivered, because it gets one report until its background work ends." It waits.
- 04:52:36Z, the lead stops the loop (pid 848972, elapsed 2:47:36), and the orchestrator reads the builder's answer at 04:52:41Z. For 2 h 30 min the orchestrator waited on that answer, with Delta's load at 0.04.

The dispatch carried the host's own constraint, "Nobody polls, ever. Never wait or poll for a port, and never write a loop like: until ! pgrep -f 'playwright test'." (the host's `.specs-inferno/config.yaml:658`). The builder looped anyway, as a wait for a line. A constraint that only forbids does not name the way to wait or why.

Every subagent transcript on Delta from 2026-11-17 05:04Z to 2026-11-20 05:49Z, read with the script below. A loop is a Bash call whose command holds `until` or `while`, then `do`, then `sleep`, each call counted once.

| Role | Subagents | With a loop | Loops | Under `timeout` | Over a task's output file |
| --- | --- | --- | --- | --- | --- |
| builder | 62 | 5 | 25 | 7 | 12 |
| builder-cheap | 5 | 3 | 7 | 2 | 7 |
| builder-escalate | 2 | 0 | 0 | 0 | 0 |
| reviewer | 99 | 21 | 115 | 71 | 56 |
| reviewer-quality | 76 | 6 | 14 | 7 | 13 |
| oracle | 11 | 1 | 4 | 0 | 3 |
| scanner | 80 | 0 | 0 | 0 | 0 |
| planner | 10 | 0 | 0 | 0 | 0 |

So 78 of 165 loops had no deadline, and every role that runs long commands writes them. The scanner and the planner run none.

**The sentence first proposed in point 1 drew background runs.** The first host put it in every builder, reviewer and oracle dispatch from 2026-11-20 on, as its workaround. Its launcher registers a guard in every headless session, `~/.claude/scripts/subagent-bg-guard.py` (`intent-session.sh:262`), that refuses a subagent's background Bash: "In this headless session a subagent's background command is killed when the session's turn ends, and the subagent then never reports". Every subagent thread of the four sessions with transcripts from 2026-12-02 11:45Z to 2026-12-07 10:07Z (settings and motion on Delta, declaration and inventory on Alpha), by what its dispatch carried:

| Dispatch carried | Threads | Refused a background Bash |
| --- | --- | --- |
| the old sentence ("exit notification"), not the words "in the foreground" | 86 | 44 |
| the words "in the foreground", the old sentence beside them | 10 | 0 |
| the words "in the foreground", not the old sentence | 49 | 0 |
| neither | 3 | 1 |

So 44 of the 86 threads whose dispatch carried the old sentence alone were refused a background Bash, against 0 of the 59 whose dispatch said "in the foreground". One refused thread of the 86 named the foreground in other words and carried the old sentence beside it: the declaration session's builder `a61e83d4b03b13743` on Alpha, dispatched 2026-12-03 07:07:56Z with "One command per call, argv form, foreground, Bash timeout 7200000" and "Never run_in_background", refused at 14:13:22Z. The old sentence was written for a call the runtime moves to the background at its timeout, and a subagent reads it as "start it in the background and wait for the notification". The settings session's own sentence, "Run every command in the foreground; a command that can run past 10 minutes names its own Bash timeout, up to 7200000 ms.", stood in 42 dispatches with no refusal.

The guard refused 50 calls in 45 threads in that window. 45 of them were test runs through the host's `remote-run.sh`, and 36 were followed at once by the same command in the foreground, one round each. 49 of the 50 came in threads whose dispatch carried the old sentence. Without the guard, a headless session kills such a run when its turn ends, and the subagent never reports.

Counted with the first host's `~/.local/share/skoft-agents/Skoft_CRA/tech-lead/flow-eval-20261207/build/rules/work/bg_crosstab.py` and `bg_refusals.py`, which only read: a dispatch counts as foreground by the words "in the foreground", a refusal by the guard's reason. Both rerun on Alpha on 2026-12-07 from 14:24Z with the same counts, about 4 s each.

## How to fix

1. **One rule in the builder's Constraints**, `agents/builder/agent.md`, after line 21 ("ALWAYS run relevant tests ..."):

   "- Run every command in the foreground: one that can run past 10 minutes names its own Bash timeout, up to 7200000 ms. A command its timeout stopped has no verdict. Never wait by a loop or `sleep` over a command's output. A wait for a line it prints runs under `timeout 1800` at most. Return only when nothing you started still runs: your result is held until it ends."

   70 words, the first host's dispatch line since 2026-12-07, verbatim. Not the "exit notification" sentence this point first proposed: it drew the background runs in Evidence. The parity tests carry it into `agents/builder-cheap/agent.md`, `agents/builder-escalate/agent.md` and the three `commands/inferno-builder*.md` (`src/__tests__/unit/inferno/inferno-flow.test.ts:37-51`). The flow's ceiling is 2353 words per builder file (`src/__tests__/unit/inferno/text-budget.test.ts:32-34`). The escalate builder, the largest, counts 2288 at `1eb4a145`, so 2358 after: the same commit cuts at least 5 words from the escalate builder's text, in the body the three builder files share or in its own part. 7200000 ms is the ceiling the first host's launcher sets in `BASH_MAX_TIMEOUT_MS`. Claude Code's own ceiling is 600000 ms, and a Bash call that names 7200000 in a session at that ceiling is taken without error (Alpha, 2026-12-07 14:26Z), so the number ships as it stands.
2. **The same sentence in the other roles that run commands**: the opening paragraph of `agents/reviewer/agent.md` (line 11) and of `agents/reviewer-quality/agent.md`, and the Constraints of `agents/oracle/agent.md` beside line 24, with their command bodies by the parity tests (`inferno-flow.test.ts:84-94`, `src/__tests__/unit/inferno/reviewer-quality.test.ts:30`). These roles have no ceiling in the budget test.
3. **Nothing else.** No new tool: `Monitor` or `TaskStop` would give a subagent a second way to keep work past its return, while a foreground call with its own timeout is the one way to wait. No script, no key, no orchestrator text. The Codex texts keep their own rule.

Test, in `src/__tests__/unit/inferno/inferno-flow.test.ts`: one `it.each` over `agents/builder/agent.md`, `agents/reviewer/agent.md`, `agents/reviewer-quality/agent.md` and `agents/oracle/agent.md` that each text contains the sentence and none contains "exit notification". Red on the tip, green after. The parity tests then hold it in every wrapper and command. `text-budget.test.ts` stays green once the 5 words are cut, and reads the escalate builder at 2358 of 2353 without the cut.

## What it meets

Row 0ay changes the reviewers' tools and text, and row 0dp the model names in the same files. Neither touches the lines this row adds, and the three can be one text change.

## Which part is the flow and which the host

The texts are the flow's. On the host, Delta's guard `~/.local/share/skoft-agent-hooks/subagent-wait-guard.py` (live since 2026-11-20 05:41:55Z) refuses, in a subagent, a wait whose deadline is missing or over 1800 s, and the launcher's `subagent-bg-guard.py` refuses a subagent's background Bash in a headless session. Both stay as the enforcement after the build. The host's own budget for a Claude builder reads 4100 of 4100 on its main at `9915e9a0f` (2026-12-07: `CLAUDE.md` 1427, the escalate builder 2289, `dispatch.constraints` 384), so at its install the host makes room for the 70 words in its own `dispatch.constraints`, first its poll line (`config.yaml:833`), which the flow's sentence then holds. Nothing here is for the builder of the row on the host's side.

## Until it is built

On the host: Delta's guard refuses the loop, and the launcher's guard refuses a subagent's background Bash. An orchestrator adds the sentence of point 1 to every builder, reviewer and oracle dispatch, in its foreground wording since 2026-12-07. When a subagent's report has reached the orchestrator and a later notification reads `is waiting on its own background work`, a wait of its own still runs: the lead finds it with `ps` and stops it.

## The script

Run on the machine that holds the transcripts, from `~/.claude/projects/<project folder>/`, with `node - < <file>`. 2 s on Delta.

```js
const fs = require('fs'), path = require('path');
const since = Date.parse('2026-11-17T00:00:00Z'), out = {};
for (const s of fs.readdirSync('.')) {
  const d = path.join(s, 'subagents');
  if (!fs.existsSync(d) || !fs.statSync(d).isDirectory()) continue;
  for (const f of fs.readdirSync(d)) {
    if (!f.endsWith('.meta.json')) continue;
    const type = JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')).agentType || '';
    const j = path.join(d, f.replace('.meta.json', '.jsonl'));
    if (!fs.existsSync(j) || fs.statSync(j).mtimeMs < since) continue;
    const r = out[type] ||= { subagents: 0, withLoop: 0, loops: 0, timeout: 0, taskOutput: 0 };
    r.subagents++;
    const seen = new Set(); let loops = 0;
    for (const line of fs.readFileSync(j, 'utf8').split('\n')) {
      if (!line.includes('"tool_use"')) continue;
      let o; try { o = JSON.parse(line); } catch { continue; }
      for (const u of o.message?.content || []) {
        if (u.type !== 'tool_use' || u.name !== 'Bash' || seen.has(u.id)) continue;
        seen.add(u.id);
        const cmd = String(u.input?.command || '');
        if (!/\b(until|while)\b[\s\S]*?\bdo\b[\s\S]*?\bsleep\b/.test(cmd)) continue;
        loops++; r.loops++;
        if (/\btimeout\s+[0-9]/.test(cmd)) r.timeout++;
        if (/tasks\/[a-z0-9]+\.output/.test(cmd)) r.taskOutput++;
      }
    }
    if (loops) r.withLoop++;
  }
}
console.log(JSON.stringify(out, null, 1));
```
