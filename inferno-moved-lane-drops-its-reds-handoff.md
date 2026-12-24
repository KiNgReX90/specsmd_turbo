# Handoff: a lane the code moved under reads only "Re-run the gate" and drops the red lines of the head it walked, so its reds wait for the next whole walk

Row 0cr. Met on the first host on 2026-12-03 by the Alpha session of `the-declaration-names-every-act-body-and-language-it-owes`, on the build at `a8873ebb`. The host's test-manager read it in the lane's log and the session's transcript, and it is read here in the tip `23cb2ff4`, whose `S/run-lanes.cjs` equals the installed one byte for byte.

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of the tip, read again on 2026-12-24 at `1eb4a145`. Fix point 1 was corrected that day.

## What is wrong

1. **The moved verdict drops what the lane found.** `laneNow` (`S/run-lanes.cjs:122-151`) runs the lane's command and then marks the result `moved` when the lane's proof key changed while it ran (`:140-142`), whatever the command's exit. The payload still holds the exit code, the log and the head the lane walked (`:149`). `describeLane` prints a moved lane as one line, `RED lane <name>: the code changed while the lane ran. Re-run the gate.` (`:217`). That line names no log, and nothing reads the log the way a red result is read (`productRed` at `:216`, and the instrument red below `:219`). A lane that walked a head for three hours and found reds reports none of them. The session learns them only from a new walk, or by finding and opening the log itself.
2. **No early red after a move.** A running lane's red line ends a wait early only while HEAD is the head the lane walks (`walked`, `:180-181`). Once a commit lands, the line is not shown at all, though it still speaks for the walked head. `:178-179` give the reason: the wait would otherwise exit 2 on every call.

## Evidence

From test-manager's late-find study of 2026-12-03 on the first host (`test-manager/late-find-declaration/investigate.result` under `/home/ruben/.local/share/skoft-agents/Skoft_CRA/`), on Alpha. The state folder is `~/.cache/specsmd-inferno/Skoft_CRA-alpha-host/inferno-intent/the-declaration-names-every-act-body-and-language-it-owes-20261126T121429Z/`. Times UTC:

- 04:23:12Z: the smoke lane's first round starts on the intent's head after `0aaf3fa59` (transcript line 14118). The session commits in the same tree at 04:34Z, 06:35Z, 06:42Z and 07:07Z while the lane walks.
- 07:26:03Z: the round ends after 10,664 s with classified reds (`lane-smoke-20261203T042312Z.log`, line 1187), TC-055 among them: `BRANCH HARNESS RED [instrument] ... red on base 573ab2f too, and the branch changed the harness` (line 724).
- 09:51:17Z: the gate's wait prints only `RED lane smoke: the code changed while the lane ran. Re-run the gate.` (transcript line 16150).
- 12:48:57Z: the session starts another run, and kills it at 13:36Z to 13:37Z on its lead's mail. At 13:39:23Z it reads the first round's reds for the first time (transcript line 17258).

The cost: the reds sat unread from 09:51Z to 13:39Z, 3.8 h on the intent's critical path. Shown at 09:51Z, the fix starts 3.8 h earlier. The host's config sets no `red_line` for the lane, so the early path at `:181` could not have fired here either. That part is the host's, not this row's.

## How to fix

1. **A moved lane keeps its findings.** `describeLane` prints, for a `moved` result whose `code` is not 0, the lines the lane found: every line of its log the lane's `red_line` matches, at most ten, and the last five lines of the log. It does not go through `productRed` or the instrument branch, as this file first asked. Those two also decide: the instrument branch reads `unbounded`, so the wait would exit 3 and print an accept call for a tree the lane never walked, and `productRed` ends on `no product red of the lane on this tree to accept`. The lines stand under one head line that names the walked head and the log, for example `RED lane smoke at 0aaf3fa, the head it walked; the code moved since, so the gate walks again for HEAD -> <log>`. The verdict stays red. A moved lane that exited 0 says only that the gate walks again, and names its log.
2. **A red line after a move is shown as the walked head's.** While a lane runs and HEAD has moved, its entry stays `running` and carries the red line and the walked head. `describeLane` prints `lane smoke still running pid <pid>; red at the walked head <head>: <line> -> <log>`, and the wait goes on as `:178-179` want.

No check runs on less. The lane still owes its walk for HEAD, and no proof is written for either head. Row 0ax changes `waitAll` and `redLine` in the same file, so build the two as one item: point 2 here reads the red line row 0ax's point 3 keeps. Row 0dk makes a lane read `moved` in more cases, for an edit put back while it walked, so more lanes end here.

The tests, in `S/run-lanes-wait.test.cjs` with `S/run-lanes-fixture.cjs`:

- A lane whose command prints a red line and exits with the product red code, while a commit lands in its tree during the walk. `gate --wait` exits 2, and prints the red line, the walked head and the log beside the re-run.
- The same lane exiting with an instrument red code exits 2 too, never 3, and prints no accept call.
- The same lane exiting 0 after a commit prints its log and the re-run, never a red line.
- A running lane whose log holds a red line after a commit prints that line with the walked head, and the wait keeps running until the result.

## Until it is built

- No commit lands in a tree while its gate or a lane walks, as row 0at's workaround already asks.
- When a lane reads `the code changed while the lane ran`, the session reads that lane's red lines before it runs the gate again. The lane's result file, `lane-<name>-job.result.json` in the branch's state folder, names the log in its `log` field.
- On the first host, test-manager gives the smoke lane a `red_line` pattern in `.specs-inferno/config.yaml`, so a red shows while the lane walks.
