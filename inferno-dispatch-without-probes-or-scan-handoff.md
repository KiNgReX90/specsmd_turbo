# Handoff: dispatch-log takes a builder dispatch for an item no probes and no slice check ran for, so a session that lost the Dispatch line after a compaction sends its builders out on the plan's numbers

Row 0cu. Met on the first host by a Delta session (Motion) from 2026-12-02 on, counted by the host's flow evaluation of 2026-12-07 and named by the session on 2026-12-07, on the build at `a8873ebb`, which the tip holds unchanged, and read in the code of the tip. Widened on 2026-12-07 with a count over every builder dispatch of the host's fourteen sessions on three machines that week (Evidence, "Across the sessions").

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Host paths are under `/home/ruben/.local/share/skoft-agents/Skoft_CRA/` on Alpha.

## What is wrong

1. **The rule lives in the text alone.** "Run `run.cjs probes {item-id} --tree {path}` for every item you are about to dispatch, and again after every fold in integrate step 3 for the items still open. [...] Then run `run.cjs scan --item {item-id} --tree {path}` once per item and paste each `SLICE` line like a `drift` line" (`agents/orchestrator/agent.md:44`).
2. **`dispatch-log` asks for neither.** Before it records (`S/run-intents.cjs:358`) it refuses only bad arguments, an overlap (`refuseOverlap`, `S/run-intents.cjs:355`, `S/run-dispatch-overlap.cjs:41`) and a bad rule file (`:357`).
3. **`probes` leaves no trace.** It measures in a temporary folder and removes it (`S/run-probes.cjs:203`, `:217`), so nothing can tell later whether it ran, or on which fold.
4. **`scan --item` leaves one only sometimes.** It keeps its lines in `<state>/scan/item-<id>-done.txt` once a check was collected (`S/run-scan-item.cjs:101-102`, the folder `S/run-scan.cjs:247`, `:269`), and writes nothing for an item with no predecessor (`S/run-scan-item.cjs:87`).
5. **So the rule holds only while the orchestrator remembers it.** A long run compacts its context, and the procedure it carries afterwards keeps the steps the runner asks for (`dispatch-log`, `grant`, `accept-dispatch`) and can drop the one nothing asks for.

## Evidence

- **The session's FLOW line**, Delta outbox #22, 2026-12-07 13:06Z, verbatim: "Probes and scan --item were skipped because my carried procedure after each compaction kept dispatch-log, grant and accept-dispatch but dropped the agent.md Dispatch line, and dispatch-log does not refuse a dispatch with no probes or scan record for the item on the tree (fix: dispatch-log refuses until both ran)."
- **The count.** The host's flow evaluation over the session's main transcript (intent `every-machine-starts-on-the-cut-and-earns-its-motion`, Delta): one `probes` and one `scan --item`, both on 2026-12-02 at 17:14Z for the first item, against 13 builder dispatches over 12 items; at least ten completed items had no pre-dispatch pair (`tech-lead/flow-eval-20261207/opus-review/review.md` line 185, `astra-review/review.md` line 118, the count script `astra-review/work/operations.py`). Over the same window the Settings session (Delta) ran 11 probes and 20 scans for 10 dispatches.
- **Across the sessions.** A cold review on the host counted the pair per item over every builder dispatch of the week to 2026-12-07 14:07Z, read from the launcher's session streams on Alpha, Delta and Omega with a JSON parse (`tech-lead/flow-eval-20261207/build/review/keep-rules-delta.md`, section "dispatch_checks, re-derived per session", written 14:29Z). A dispatch is a main-thread `Agent` call of a builder or an escalation, so a new builder thread; a correction sent to a builder at work is none. A builder owes `probes` and `scan --item` for its item, an escalation `probes` alone, and a check counts only for the item it ran for. 64 of the 98 dispatches went out without them, in 10 of the 14 sessions:

| Session | Name, machine | Dispatches without the pair for their item |
| --- | --- | --- |
| `08baf377` | motion, Delta | 16 of 17 |
| `d71041d6` | settings, Delta | 4 of 13 |
| `2b3bbac2` | checklist-arcs, Delta | 16 of 16 |
| `43041ee4` | readiness, Delta | 1 of 7 |
| `dee34351` | inventory, Delta | 0 of 2 |
| `7f597985` | maintain-licence, Delta | 0 of 2 |
| `542dcc56` | declaration-acts, Alpha | 6 of 7 |
| `99b8bdb3` | inventory, Alpha | 1 of 2 |
| `58c95b2f` | inventory, Omega | 0 of 1 |
| `5a3bdb47` | site-maintain, Omega | 1 of 5 |
| `7966642f` | support-period, Omega | 3 of 4 |
| `97fd11b6` | scan-files, Omega | 1 of 1 |
| `f02d59e3` | my-products, Omega | 0 of 6 |
| `fe021268` | rules-watch, Omega | 15 of 15 |

The 98 are every builder thread that started in the window in these sessions, the same number per session as the host's telemetry database holds. At least 10 of the 64 had one of the two: `fe021268` ran `probes` for 8 items and never a scan, and Settings items 9 and 10 had scans and no probes. The count holds a second cold builder of an item to a scan again, where `agent.md:44` asks for one scan per item, so a few of the 64 may stand on an earlier scan. Motion's 16 and Settings' 4 were read item by item and stand. Motion ran one pair before its first dispatch (2026-12-02 17:14Z) and the next on 2026-12-07 13:06Z, four hours after its item's dispatch. Settings missed probes for the escalations of items 2 and 7 and for items 9 and 10.

- **The week to 2026-12-21, with the line in the briefs.** The host's weekly count of the same rule, over the seven days to 2026-12-21 08:04Z, read on Alpha, Delta and Beta (Omega not reached) with the same reading of a dispatch: 31 of 67 builder dispatches of 9 product sessions went out without the pair for their item. Readiness on Delta (`3eb80647`) sent 11 of 12, and its brief carried no line of this row. Presses (`c9556157`) sent 8 of 17, identifier (`3b957d48`) 6 of 9, first-start (`1cd4c585`) 3 of 16 and gpu (`1d5525fd`) 2 of 6, all on Delta. Each of those four briefs carried the line of "Until it is built" word for word. So at least 19 of the 31 went out from sessions the line had told. The share fell from 65% to 46% in two weeks of the line, and a line a session must recall does not bring it to 0.
- **What it cost** is not measured: the evaluation found no product defect that escaped through it. What a skipped pair loses is the measured fact that replaces the plan's number (`drift`, `real-app`) and the claim no one measured about a predecessor's code (`SLICE`), so the builder works from the plan.

## How to fix

1. **Both steps keep a receipt on the tree.** `probes` writes `<state>/probes/<item>.txt`: the HEAD of the tree it measured and its printed lines. Not the merge base with the base branch: after a fold of `origin/<base>` that merge base stands still while the local base lags, and it moves with no fold when the local base catches up. `scan --item` writes its done file for an item with no predecessor too, with that line. A receipt that says "no predecessor" is read again when the item has one now.
2. **`dispatch-log` refuses a builder dispatch without them.** For each item of `--item` or `--items`, never for `--tier oracle`, before `refuseOverlap`: no probes receipt, or one with a fold between its HEAD and HEAD now (`foldRanges`, `S/run-fold.cjs:35`), or whose HEAD is no ancestor of HEAD now, refuses with `PROBES_OWED`. No scan receipt refuses with `SCAN_OWED`, and only for an item that has no dispatch on record yet: the slice check runs once, and an item in flight when the flow is upgraded is not stopped. A dispatch no builder takes (`--no-builder`, tier `none`, rows 0cp and 0cj) is asked for neither. Each refusal prints the command to run and leaves no record, as every refusal there does.
3. **`dispatch-log` prints what the receipts hold.** Under the dispatch id, each receipt's `drift`, `real-app` and `SLICE` lines, with the line "paste these into the dispatch", so they reach the builder whatever the orchestrator still remembers. That answer is printed whole (row 0bn), since the cap of 30 lines would cut it. The same holds for a correction's `dispatch-log` after a fold.
4. **The text names the guard.** `agents/orchestrator/agent.md:44` says `dispatch-log` refuses until both ran. The Codex orchestrator has 4 words left under its ceiling, so there the sentence replaces words.

Tests, beside the dispatch-log tests on the overlap fixture (`S/run-dispatch-overlap.test.cjs`):

- An item with no probes receipt is refused with `PROBES_OWED` and no record; after `probes` and `scan --item` it records, and its answer carries the receipts' lines.
- A fold of the base after `probes` refuses the next `dispatch-log` of that item until `probes` runs again.
- An item with no predecessor records after `scan --item` has written its no-predecessor receipt.
- `--tier oracle` records with no receipt.
- An item with a dispatch on record and no scan receipt records.

About 27 test files and fixtures call `dispatch-log` with no receipt today and turn red. Give the shared fixtures one helper that writes both receipts, and start there: `S/run-attribution-fixture.cjs`, `S/run-sibling-fixture.cjs` and the `run-dispatch*`, `run-frontier-*` and `run-sibling*` tests. That makes this row larger than its code.

**Neighbours.** Row 0bn comes first. Rows 0dq and 0aq change `dispatch-log` too, and row 0cj logs the dispatch that is exempt here.

## Until it is built

Before every builder `dispatch-log`, run `run.cjs probes <item> --tree <path>` and `run.cjs scan --item <item> --tree <path>`, and paste their `drift`, `real-app` and `SLICE` lines into the dispatch; after a fold, probes again for every open item. A session keeps this line in the procedure it carries through a compaction.
