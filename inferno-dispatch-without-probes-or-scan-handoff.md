# Handoff: dispatch-log takes a builder dispatch for an item no probes and no slice check ran for, so a session that lost the Dispatch line after a compaction sends its builders out on the plan's numbers

Row 0cu. Met on the first host by a Delta session (Motion) from 2026-12-02 on, counted by the host's flow evaluation of 2026-12-07 and named by the session on 2026-12-07, on the build at `a8873ebb`, which the tip holds unchanged, and read in the code of the tip.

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
- **What it cost** is not measured: the evaluation found no product defect that escaped through it. What a skipped pair loses is the measured fact that replaces the plan's number (`drift`, `real-app`) and the claim no one measured about a predecessor's code (`SLICE`), so the builder works from the plan.

## How to fix

1. **Both steps keep a receipt on the tree.** `probes` writes `<state>/probes/<item>.txt`: the base's merge base with the tree it measured (`gate.mergeBase`, as `S/run-scan-item.cjs:89` reads it) and its printed lines. `scan --item` writes its done file for an item with no predecessor too, with that line.
2. **`dispatch-log` refuses a builder dispatch without them.** For each item of `--item` or `--items`, never for `--tier oracle`, before `refuseOverlap`: no probes receipt, or one whose merge base is not the tree's merge base now (a fold came after it), refuses with `PROBES_OWED`; no scan receipt refuses with `SCAN_OWED`. Each refusal prints the command to run and leaves no record, as every refusal there does.
3. **`dispatch-log` prints what the receipts hold.** Under the dispatch id, each receipt's `drift`, `real-app` and `SLICE` lines, with the line "paste these into the dispatch", so they reach the builder whatever the orchestrator still remembers. The same holds for a correction's `dispatch-log` after a fold.
4. **The text names the guard.** `agents/orchestrator/agent.md:44` says `dispatch-log` refuses until both ran.

Tests, beside the dispatch-log tests on the overlap fixture (`S/run-dispatch-overlap.test.cjs`):

- An item with no probes receipt is refused with `PROBES_OWED` and no record; after `probes` and `scan --item` it records, and its answer carries the receipts' lines.
- A fold of the base after `probes` refuses the next `dispatch-log` of that item until `probes` runs again.
- An item with no predecessor records after `scan --item` has written its no-predecessor receipt.
- `--tier oracle` records with no receipt.

## Until it is built

Before every builder `dispatch-log`, run `run.cjs probes <item> --tree <path>` and `run.cjs scan --item <item> --tree <path>`, and paste their `drift`, `real-app` and `SLICE` lines into the dispatch; after a fold, probes again for every open item. A session keeps this line in the procedure it carries through a compaction.
