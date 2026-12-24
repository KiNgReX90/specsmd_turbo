# Handoff: verify-item reads a real-app prove that the host's wrapper refused as a red item with `passed: false`, though it reads the same refusal of an item check as no verdict

Row 0bz. Met on the first host four times in one night, three times on Omega on 2026-11-30 and once on Delta on 2026-12-01, on the build installed there, `a8873ebb`. The tip `579d0967` holds the same `src/`: `run-real-app-prove.cjs`, `run-item-proof.cjs` and `run-check-refused.cjs` are byte for byte the host's installed copies.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of the tip `579d0967`.

## What is wrong

1. **The prove is read by its exit alone.** `proveItem` runs `real_app.prove` with `lib.runShell` (`S/run-real-app-prove.cjs:64`), records its exit (`:71`) and prints `FAIL` for every exit but 0 (`:73-75`). verify-item sets `failed` on every exit but 0 (`S/run-item-proof.cjs:443`), writes each item's proof with `passed: false` (`:444-451`) and exits 2 (`:454`).
2. **The flow reads the same refusal of an item check as no verdict.** `S/run-check-refused.cjs` is the flow's one reader of a refusal: a run whose last line matches `verification.refused`, on the exit `verification.refused_exit`, ran nothing (`refusal`, `:91-98`; `readRun`, `:106-110`). Its doc says integrate, the gate and verify-item read a refusal only there (`:103-104`). An item check goes through it (`S/run-item-check.cjs:59`) and runs once more in a fresh session (`checkRounds`, `S/run-item-check.cjs:56`, `S/run-check-session.cjs:128`). A second refusal ends verify-item with NO_VERDICT, exit 5, writes no proof and leaves the last one as it was (`S/run-item-proof.cjs:415-424`). The prove never reaches the reader.
3. **So a machine fault writes a red item.** A prove whose wrapper ran nothing (a lock that stayed busy past its bound, a sync that failed twice, a machine taken out, a disk at its ceiling) prints `FAIL`, exits 2 and leaves a proof that says the item is red. Nothing in the verdict tells the orchestrator that nothing ran; only the lines under the `FAIL` do.
4. **The orchestrator's text names no exit 5 from verify-item.** `src/flows/inferno/agents/orchestrator/agent.md:76` and its Codex copy `src/flows/inferno/codex/skills/specsmd-inferno/references/procedure.md:137` read "Exit 5, from integrate or the gate, is no verdict". verify-item already exits 5 for a refused check, and with this row for a refused prove too.

## Evidence

The host's prove is `DF_GATE_LANE=smoke node scripts/real-app-lane.mjs --base main --changed` (`real_app.prove`, its `.specs-inferno/config.yaml:106`). The host sets `verification.refused: '^(remote-run: (REFUSED |.*no verdict$)|claude-build: REFUSED )'` and `refused_exit: 75` (`:713`, `:716`). Its lane relaunches itself under the host wrapper's `remote-run.sh hold`, whose refusal is one line and exit 75 (`hold_refuse`, `remote-run.sh:1871`). The lane then maps that 75 to its own exit 11 and prints a line of its own after hold's (the host's `scripts/real-app-lane.mjs:266-271`).

Omega (`df-stress`), session `support-period`, intent `the-support-period-the-user-information-and-the-print-say-only-what-holds`, item `print-the-documents-show-no-internals`. Its verify-item logs are `~/dev/intent-mail/sessions/support-period/runs/verify7-<stamp>.log` beside a `.exit` file, read 2026-12-01 about 01:50Z. The first, `verify7-20261130T210230Z.log`, whole, with the long paths cut:

```
PASS print-the-documents-show-no-internals carries no finalize_check
outside print-the-documents-show-no-internals ownership.editable: <paths>
FAIL 1802s real_app.prove DF_GATE_LANE=smoke node scripts/real-app-lane.mjs --base main --changed -> <cache>/inferno-intent/<branch>/real-app-<item>-<stamp>.log
remote-run: still waiting for the machine lock /home/ruben/dev/remote-run/.run.lock, place 3 of 3, work line, 10 min
remote-run: still waiting for the machine lock /home/ruben/dev/remote-run/.run.lock, place 1 of 2, work line, 20 min
remote-run: still waiting for the machine lock /home/ruben/dev/remote-run/.run.lock, place 1 of 4, work line, 30 min
remote-run: REFUSED [machine] df-stress: the machine lock stayed busy past 1800s, so this ran nothing; no verdict
REFUSED [machine] lane: the locked lane ended with exit 75 before it printed a verdict; remote-run's hold refused the machine lock (its line above says why), so this run proved nothing.
proof <cache>/item-proofs/<intent>/print-the-documents-show-no-internals.json
```

| # | Machine | Run | Lock wait, UTC | What verify-item did |
| --- | --- | --- | --- | --- |
| 1 | Omega | `verify7-20261130T210230Z.log` | 2026-11-30 21:02:50 to 21:32:53 | `FAIL 1802s real_app.prove`, exit 2 after 1822 s (its `.exit` reads `2 1822`) |
| 2 | Omega | `verify7-20261130T224229Z.log` | 2026-11-30 22:42:49 to 23:12:53 | `FAIL 1803s real_app.prove`, `.exit` `2 1823` |
| 3 | Omega | `verify7-20261130T231341Z.log` | 2026-11-30 23:14:04 to 23:44:07 | `FAIL 1803s real_app.prove`, `.exit` `2 1826` |
| 4 | Delta (`Debian13`) | intent `the-app-keeps-one-maintain-licence-and-says-when-its-term-ended`, lane log `~/.cache/specsmd-inferno/Skoft_CRA/inferno-intent/<branch>/real-app-mla-the-licence-panel-says-the-day-maintain-ended-and-asks-for-the-renewal-key-20261201T005205Z.log` | 2026-12-01 00:52:05 to 01:22:07 | the same two `REFUSED` lines, at its lines 7 and 8; verify-item read `FAIL` |

- Each Omega log ends with `proof <path>`: verify-item wrote the item's proof with `passed: false` (`S/run-item-proof.cjs:443-451`), and the next run overwrote it.
- These four were every lock-wait refusal on the host's four machines in the seven days to 2026-12-01 01:30Z, all of them the item prove inside verify-item. Source: the host's investigation `tech-lead/faults/lock-wait-20261201.md`, sections (1) and (3), under `/home/ruben/.local/share/skoft-agents/Skoft_CRA/` on Alpha. Lines 7 and 8 of the Delta log and the three Omega logs were read again for this handoff.
- Why the lane's exit 11 is no signal: on 2026-11-30 at 14:01Z an item prove from Alpha got Delta's lock and died on `MODULE_NOT_FOUND` (exit 1, 397 s). The lane exits 11 for it as for a refusal, and that red is one a builder may owe (the same file, end of section (1)).
- Hours: the sessions ran verify-item again by hand 14.7 min, 48 s, 9 s and 16 s after the four `FAIL` lines, about 0.27 h in all, with a red proof on record in between (section (3), steps 4 and 5). The 2.8 h the four waits took are the host's wait bound, not this row's. The host drops its 30-minute bound at the door (decided 2026-12-01, `tech-lead/oracle/oracle-lock-wait-20261201.md`, part B1), and no wait on its machines met a refusal at the longer bound in those seven days. The row stays a correctness fault on every host: any refusal a prove meets writes a red item.

**The host's half.** By mapping 75 to 11 and printing its own line last, the host's lane hides the refusal from the reader this row asks for. The host changes that half with its install of the version that holds this row: a `--changed` run ends with hold's 75 and remote-run's line last (`scripts/real-app-lane.mjs:266-271`), and `verdictOf` passes a routed 75 on (`scripts/integration-remote.mjs:256-262`). Built before, nothing would read it (the oracle's part D). The flow's half needs nothing from the host to be built and tested.

## How to fix

- **Read the prove through the one reader.** In `proveItem` (`S/run-real-app-prove.cjs:64`), run `host.command` through `readRun(config, lib.runShell, host.command, tree, log, { env })` (`S/run-check-refused.cjs:106`) in place of `lib.runShell` alone. A run whose `line` is set ran nothing: run it once more, as a refused check runs once more, so a refusal has one rule in the flow. `lib.runShell` appends to its log, so the second run stands below the first in the same file. The record's `counts` and `tail` and the lines printed under `FAIL` read the log from the `from` that `readRun` returns for the run that counts, never the whole file. A second refusal gives no record and its refusal line, and prints `NO VERDICT <command> -> <log>` and that line where `FAIL` stood.
- **verify-item ends on it as on a refused check.** At `S/run-item-proof.cjs:442-443`, a prove refused twice returns NO_VERDICT (exit 5) with `proof: null`, `no_verdict` naming `real_app.prove` and the line `noVerdictLine` builds with the verify-item call, and writes no proof, so the last proof stays as it was (`:415-426` do this for a check, and the return has the same fields). `noVerdictLine('item', 1, 1, <the call>)` prints its count as `1 of 1 item check(s)`. A green prove after one refusal is recorded as today. A real red keeps `FAIL`, `passed: false` and exit 2.
- **Only the reader decides.** A host without `verification.refused` sees no change. A prove that exits 75 without a refusal line last, or prints one last and exits with another code under `refused_exit`, is a red, as a check is. Do not read the lane's exit 11 as a refusal: on the first host it also covers the real instrument red above.
- **The orchestrator's text.** `agent.md:76` and `procedure.md:137` name verify-item beside integrate and the gate in the exit 5 rule: run the printed step again and send nothing to the builder. In both texts "from integrate or the gate" becomes "from verify-item, integrate or the gate", one word more. The Codex orchestrator holds 3402 of 3406 words, so it fits.
- **Tests,** in `S/run-real-app-prove.test.cjs` beside "a red real-app proof fails verify-item" (`:107`). The config sets `verification.refused` and `refused_exit: 75`. The fake prove (`:28-36`) gets a mode in which its first N runs, counted in a file beside it, print `remote-run: REFUSED [machine] m: the machine lock stayed busy past 1800s, so this ran nothing; no verdict` last and exit 75.
  1. Refused twice: verify-item exits 5 and prints `NO VERDICT` and the no-verdict line, the prove ran twice (`ran.txt` holds two lines), and the item's earlier proof file is unchanged byte for byte.
  2. Refused once, then green: `PASS`, exit 0, the proof's `real_app.exit` is 0, and the prove ran twice.
  3. A red stays red: the refusal line followed by another line, or exit 11 with the line last, gives `FAIL`, exit 2 and `passed: false`, as today.
- **Neighbours.** Row 0cz's point 1 changes the lines right above and skips the prove on a proof that is red already. Build it first. Its skip is no refusal and keeps exit 2. Row 0bw moves the prove of a committed item into a proof tree, and reads it through this same reader.
- **The host's workaround until then.** A verify-item `FAIL ... real_app.prove` whose lines end with `remote-run: REFUSED [machine] <host>: ...; no verdict` and the lane's `... ended with exit 75 before it printed a verdict ...` is read as no verdict: no builder, no review, and verify-item again at once.
