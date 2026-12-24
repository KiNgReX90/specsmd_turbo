# Handoff: the mutate batch looks for a held signal after one `setImmediate`, which does not wait for a SIGTERM that another thread of the process handles late, so under load one more run starts and `run-mutate-check.test.cjs:101` reads red

Row 0be. Met on the first host on 2026-11-21 in a final gate on Delta, on the build at `a8873ebb`, which the branch's tip `1eb4a145` matches in these files. Line numbers are those of the tip.

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

## What is wrong

1. **The stop rests on one tick.** `baselines` (`S/run-mutate-check.cjs:54-65`) and each run of the batch (`S/run-mutate-batch.cjs:91-93`, called at `:114`, `:154`, `:186`, `:223`) ask `session.received()`. That yields one `setImmediate` and reads the flag the listener sets (`S/run-mutate-journal.cjs:283-285`). The listener runs only when the event loop reads the signal. A process-directed SIGTERM is handled by whichever thread of the process takes it, and on a loaded machine that thread may write libuv's signal pipe only after the tick has passed. So the next run starts.
2. **The test pins the contract and sees the race.** `a signal held during an unmutated run stops the batch before the next one` (`S/run-mutate-check.test.cjs:101`) sends `kill -TERM $PPID` from entry 1's check and expects only `a` in the log. On Delta under load it got `[a, 0]`: entry 2's unmutated run started.
3. **The cost in use is small, but the red is not.** Files are restored in the `finally` either way, so the extra run costs only time. But a red in `npm run test:inferno` inside a host's final gate costs a gate.

## Evidence

- The session's line, verbatim: "npm run test:inferno, 2144 pass 1 fail: run-mutate-check.test.cjs:101 "a signal held during an unmutated run stops the batch before the next one" got [a, 0] for [a] (the next entry ran before the SIGTERM stop; log .../gate-20261121T132637Z/5.log). The branch changes no .specsmd file (diff vs origin/main empty), so I re-gate with --cause."
- Delta (Debian, 4 cores), `~/.cache/specsmd-inferno/Skoft_CRA/inferno-intent/the-product-page-wears-chapter-arcs-20261117T050347Z/gate-20261121T132637Z/5.log`, read only on 2026-11-21: line 804 `✖ a signal held during an unmutated run stops the batch before the next one (231.174545ms)`, and at 2181-2186 the actual `['a', '0']`. The other signal tests beside it passed. Delta's load average read at the same time: 5.18 on 4 cores.

## How to fix

1. **Give a late signal a bounded wait, not one more turn.** `received()` (`S/run-mutate-journal.cjs:283-286`) waits 25 ms and one `setImmediate` when no signal is held yet, and answers at once when one is. It is the one place, so `baselines`, every run of the batch, the session and row 0dr's run on the tree as it is all get it.

   ```js
   /** How long a signal another thread of the process took may need to reach the listener. */
   const SETTLE_MS = 25;
   // in received()
   if (!release.received()) await new Promise((resolve) => setTimeout(() => setImmediate(resolve), SETTLE_MS));
   return release.received();
   ```

   Two turns of the loop, `setImmediate` and then `setTimeout(0)`, do not do it. In a run on Alpha on 2026-12-24 with a signal that arrives 10 ms after the first run ended, the next run started 10 of 10 times on the tip, 10 of 10 with the two turns, and 0 of 10 with the 25 ms. The cost is 25 ms for each run of a batch.
2. **The verdict of the run that overlapped the signal stands.** That run ended by itself, so its verdict is as good as any. `S/run-mutate-session-recover.test.cjs` pins it: the entry that ran while the SIGTERM came reads `caught yes`, in two cases. A run whose child ended on a signal (`run.signal`) still stops the batch at once and has no verdict.
3. **The test holds the contract without the race.** Entry 1's check sends the signal and then waits for it to be taken (`kill -TERM $PPID; sleep 1`), so the signal is held during the run, as the test's name says.

Tests, in `S/run-mutate-check.test.cjs`:

- The existing case of `:101` with the wait of point 3, still expecting `["a"]`.
- A second case, red on the tip: entry 1's check starts `(sleep 0.01; kill -TERM $PPID) > /dev/null 2>&1 &` and ends. Entry 2 reads `not run` and only `a` is in the log.

No wait closes this for good: a signal the machine delivers later than 25 ms still lets one more run start. That run is a whole one on a restored tree, so it costs time and no false verdict.

**Order.** Free of the other rows. Row 0dr adds two more callers of the same wait, so nothing in it has to change.

## Which part is the flow and which the host

All of it is the flow's. Nothing here is for the builder of the row on the host's side.

## Until it is built

On the host: a gate red only on this test, on a branch that changes no `.specsmd/` file, is an intermittent of the flow. Gate again with `run.cjs gate --tree <tree> --detach --cause "<why>" --by <who>`: the finalize commands whose proofs hold are not run again, so only `test:inferno` runs.
