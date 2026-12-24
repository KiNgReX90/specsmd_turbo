# Handoff: a change made between two dispatches enters the next baseline unseen, and from then on a late correction of any older item can never be verified

Row 0ah. Found on the first host on 2026-11-19, at the intent review of `every-inventory-is-filed-through-one-store-register`, on the build at `a8873ebb`, the tip. Reproduced on `a8873ebb` and on `f3be640a` with the script at the end: both behave the same, so it is no transition case of an install. Met again on the first host's Omega on 2026-12-01, in a fold merge's own edit to a path that merged clean: the fourth host intent below. Met again on the first host's Omega on 2026-12-11, in a review correction committed before its own `dispatch-log`: the sixth host intent below. Met again on the first host's Delta on 2026-12-23, when a join with an older item pulled that item's baseline in: the seventh host intent below. Point 2 is proven there as a diff over the run's own records.

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of `a8873ebb`.

It is the shape of section 8 of the 0.1.83 handoff (built in `7bdf52ff`, text in history at `912c9feb`): a correction of a completed item after later items ran. Section 8 covered a later dispatch's change. This is a change no dispatch made.

## What is wrong

1. **`dispatch-log` takes the tree as it finds it.** The new record's `beforeSnapshot` is the tree now (`S/run-dispatch.cjs:188`). A product file changed after the last snapshot and before this `dispatch-log` (here the orchestrator's own `git mv`, which the next item's spec asked for and the host lets no builder run) becomes part of that baseline. `dispatch-log` says nothing: it refuses only an overlap with an open dispatch (`S/run-intents.cjs:355`, `S/run-dispatch-overlap.cjs:41-54`).
2. **No record can ever claim it.** The item whose baseline holds the change cannot report it: `accept-dispatch` takes a path only when it changed since this dispatch or since the lineage's first baseline (`S/run-dispatch.cjs:229-235`), and that baseline already holds it, so it is refused as "accepted paths have no dispatch patch". Only a lineage older than the change could carry it, and that lineage's items do not own it.
3. **Every older lineage reads it as nobody's.** `unexplainedChanges` walks an item's timeline from its first baseline (`S/run-peers.cjs:255-282`). No run spans the stretch between the last accept and the next baseline (`runAt`, `S/run-peers.cjs:243-247`), so the change is flagged, and a path the item does not own goes to `outside` (`S/run-attribute.cjs:117-120`), which fails the proof (`S/run-item-proof.cjs:376`).
4. **It shows only when nothing can clear it.** In the planned order no `verify-item` reads that stretch: the item that comes next has it in its baseline, and the items before were verified before it happened. It surfaces at a late correction of an earlier item, typically sent by the intent review. Then no call clears it: no record can claim it (point 2), `--since <ref>` reads the specs and not the correction's grants (section 1h says so), `--peers` takes current records only, and a join of the chains carries nothing, since no lineage of the items that own the paths can claim them. Its change is not the corrected item's either: it lies after one of its attempts was accepted and before the next began, when no builder of it ran.

## Evidence

The first host's Delta (Debian), intent `every-inventory-is-filed-through-one-store-register`, ten items, all integrated, tree `/home/ruben/dev/Skoft_CRA-inferno-every-inventory-is-filed-through-one-store-register`, its `flow.lock` at `a8873ebb`. Dispatch records in `~/.cache/specsmd-inferno/Skoft_CRA/dispatch/f9a15ed4.../`, sequence at 46. Times UTC, from the dispatch log and the session's transcript.

The orchestrator moved files with `git mv` right before three `dispatch-log` calls, in one shell call each:

| When | Move | The dispatch it ran before |
| --- | --- | --- |
| 2026-11-17 19:18:04Z | `storage/sbom/scan/database_setup.rs` and three test files to `vuln/scanner_database*.rs` | `31b75293`, item 4 `reg-the-scanner-database-setup-lives-in-the-watch`, seq 11 |
| 2026-11-18 14:27:15Z | `commands/agent_discard_record_tests.rs` to `storage/sbom/pending_discard_record_tests.rs` | `675dd023`, item 5 `reg-confirm-and-discard-live-in-the-store`, seq 18 |
| 2026-11-18 23:44:08Z | `storage/sbom/import/recovery.rs` to `storage/sbom/retained_imports.rs` | `1f4b1b25`, item 7 `reg-an-import-files-through-the-register`, seq 25 |

What the records hold, read with `node -e` (all paths under `src-tauri/src/`):

- Seq 17 is item 4's `dad59025` accepted at `374dab890`: `agent_discard_record_tests.rs` has bytes `7e2940a8`, `pending_discard_record_tests.rs` is absent. Seq 18 is item 5's `675dd023` before, at `9a736a15b`: the first is absent and the second holds `7e2940a8`, while the commit `9a736a15b` still holds the first. The move was staged, not committed. No record's window spans 17 to 18, and no record of item 5 claims either path.
- Seq 24 is item 6's `731a4357` accepted: `recovery.rs` holds `0c91a8c5`. Seq 25 is item 7's `1f4b1b25` before, at `f263df482`: `recovery.rs` is absent and `retained_imports.rs` holds `0c91a8c5`. No window spans 24 to 25. Item 7's `b4ee1aca` and `c7bdb11e` claim `retained_imports.rs`, for its later edits only.
- The intent review sent item 4 a two-line fix of `docs/first-update.md:100-101`. Dispatch `f98f1072`, 2026-11-19 13:29:53Z, seq 44 before at `eba4c97f4`, seq 45 accepted with `filesModified: [docs/first-update.md]`, the path granted to it. Committed as `b30c6bd9d` at 16:21:32Z.

`verify-item reg-the-scanner-database-setup-lives-in-the-watch`, 16:21:40Z to 16:22:15Z, exit 2:

```
PASS 0s bash .../remote-run.sh auto '<tree>' bash -c 'test ! -e src-tauri/src/storage/sbom/scan/database_setup.rs'
outside reg-the-scanner-database-setup-lives-in-the-watch ownership.editable: src-tauri/src/commands/agent_discard_record_tests.rs, src-tauri/src/storage/sbom/import/recovery.rs, src-tauri/src/storage/sbom/pending_discard_record_tests.rs, src-tauri/src/storage/sbom/retained_imports.rs
```

Item 2's correction (`22d851d5`, seq 43 to 46, first baseline seq 3) listed those four too, with item 4's own move of seq 10 to 11 beside them. Item 2 went through with `--since b30c6bd9d`, since its one path is in its spec. Item 4's cannot: its one path is a grant, so `--since` lists it as outside. The item review that follows needs a passing proof: reviewer rule 1 makes `passed: false` a blocker, and with no proof an item that owns a journey under `real_app.paths` is refused (`S/run-real-app-prove.cjs:92-96`).

The script's output on Alpha, 2026-11-19 16:4xZ, the same on `a8873ebb` and `f3be640a`: case 1 `dispatch-log` exits 0 over a staged move no dispatch made, where the test wants 2; case 2 the late correction of `a` exits 2 with `"outside":["b-new.cjs","b-old.cjs"]`, after `accept-dispatch` of `b` refused the moved paths; case 3, the control, the same move made right after `b`'s `dispatch-log` and reported by it, passes.

### A second host intent: an edit made before a dispatch-log and put back inside that item's window

Read on the first host's Omega (Linux) on 2026-11-21 about 09:47Z, read only: intent `a-licence-slot-is-taken-only-by-real-use-and-the-maker-reads-the-rule-first`, tree `~/dev/Skoft_CRA-inferno-a-licence-slot-is-taken-only-by-real-use-and-the-maker-reads-the-rule-first`, on `a8873ebb`. The orchestrator edited `src/lib/dossier/generate.ts` for a temporary `svelte-check` measurement and put it back by hand. Bytes of that path by sha256, from the records:

- Seq 24, `4ffa061a` accepted: `c3a6fada79`, the committed bytes of `2c3d66fbf`.
- Seq 25, 04:26:47Z, `96254cb4` of `slt-over-the-count-the-checks-and-new-complete-documents-pause`, which does not own the path, before: `a2256fe20d`, the edit. `dispatch-log` took it into that item's first baseline.
- Seq 26, 04:28:55Z, `4228e2a4` of `slt-a-previewed-product-offers-remove-and-the-shelf-names-the-rule-first`, which owns it, before: `c3a6fada79`, put back. That stretch lies inside the pause item's open window, and no run that claims the path spans it.
- Seq 26 to 30: `4228e2a4` changed the path to `83eddc8f88` and reported it, committed as `cafb76750` under its `Item:` trailer.

So the pause item's verify-item listed `outside [src/lib/dossier/generate.ts]`: its stretch from the first baseline found `a2256fe20d` and left `83eddc8f88`. The session then followed row 0av's repair, a fresh dispatch of the owner (`a21043c5`, seq 37 to 38, `carried: [src/lib/dossier/generate.ts]`). That carry claims the path for the owner's attempts from seq 26 on and not for the stretch 25 to 26, so the path stayed outside, and a grant to the pause item was refused as changed beside it by the owner. The session's FLOW line, verbatim: "FLOW a path the orchestrator edited and reverted by hand (a temporary svelte-check measurement on src/lib/dossier/generate.ts) while only one item's dispatch was open is charged to that item, and verify-item then refuses its proof as outside; following 0av (a fresh dispatch-log of the owning sibling, accept-dispatch with the path) charged it to the sibling too, so grant refuses and the item cannot pass until the sibling integrates | evidence: item-proofs/.../slt-over-the-count-the-checks-and-new-complete-documents-pause.json outside [src/lib/dossier/generate.ts], grant refusal naming dispatch a21043c5 | workaround: integrate the sibling slt-a-previewed-product-offers-remove-and-the-shelf-names-the-rule-first first, then verify the pause item again; no orchestrator edits a tracked file outside a dispatch from now on".

Point 1 below refuses the `dispatch-log` at seq 25, so a new tree never takes such a baseline. The second script below, run on the tip `f0b7eb9c` on Alpha at 2026-11-21 09:49Z, passes all three tests. The put-back edit is the item's outside path, and three things leave it there: the owner's carried accept, the owner marked `completed`, and a grant to the item, which is refused. A chain of the item and the owner whose accept carries the path verifies the item with `outside` empty.

### A third host intent: the owner's replay moves the flag onto a later item

Read on the first host's Beta (WSL) on 2026-11-25 about 03:30Z, read only: the same intent as the second, its tree now on Beta, on `a8873ebb`. The orchestrator edited the four wiki pages of `slt-the-wiki-pricing-page-records-the-new-place-rule` by hand and committed them as `066c65e20` before that item's next `dispatch-log`. The bytes of `wiki/claims.md`, `wiki/log.md`, `wiki/pricing.md` and `wiki/selling.md`, by sha256, from the records:

- Seq 19 to 20, `9b17cace` of the wiki item: `log.md` and `pricing.md` change inside its window.
- Seq 20 to 21, no window: all four change to the committed edit, X (`6c59e1f`, `d0afddf`, `b7b0f6d`, `21352a7`).
- Seq 21 to 22, `77b33d0f` of the wiki item, logged as `orchestrator-in-place-copy`: nothing changes, and its accept carries all four.
- Seq 23 to 25, `b031b693`, a correction of the strip item (`slt-the-strip-and-the-limit-offer-cover-what-the-maker-has-open`, root seq 1), and seq 24 to 26, `d6cb3ba8`, the first attempt of `slt-one-time-purchases-add-up-and-a-closed-product-frees-at-the-renewal`: the four stay X.
- Seq 26 to 27, no window: the orchestrator puts the four back to their seq 20 bytes by hand.
- Seq 27 to 28, `cf71c63f`, a fresh dispatch of the wiki item: the four change to X again, reported and not carried. The tree ends on X, clean against HEAD.

Before the put-back, the strip item's verify-item listed the four outside: its stretch found the seq 20 bytes and left X, and the carry of `77b33d0f` claims them only for the wiki item's attempts from seq 18 to 20, none of which spans 20 to 21. After the replay the strip item verifies: its stretch runs from the seq 20 bytes to X and back, so `found` equals `left` when `cf71c63f`'s run takes the paths over at seq 27. The one-time item, rooted at seq 24, now lists the four outside: its stretch found X at 26 and left the seq 20 bytes at 27, and it is judged there, though `cf71c63f` writes X back at 28 and the item's tree never leaves X. So no order of dispatches clears both items (the session's FLOW line, Beta outbox line 51, 2026-11-25). Point 1 below refuses the `dispatch-log` of `77b33d0f`, so a new tree never needs the replay, and point 2 clears the strip item; neither reaches the flag the replay left on the one-time item, which point 4 does.

### A fourth host intent: a fold merge's own edit to a path that merged clean

Read on the first host's Omega on 2026-12-01 between 21:33Z and 21:41Z, read only, on `a8873ebb`: the intent `the-support-period-the-user-information-and-the-print-say-only-what-holds` at HEAD `8196c9171`, items as the session names them. The attribution ran in-process, `attribute()` of `S/run-attribute.cjs` over a copy of the dispatch cache, removed after.

- The fold `8f00536d1` merges main `44f3ccdfa` into the run branch `83b7ce41f`, merge base `015e3c8f5`. Main never changed `definitions/requirements/support-period.json`: the base and main both hold blob `79c988df`, so `git merge-tree --write-tree 83b7ce41f 44f3ccdfa` takes the run branch's `1f16457d` and reports no conflict on it. The merge commit holds `d20df0ee`: the orchestrator also changed line 7, the notes line, from `intake/product-facts.json 10.5.0.` to `10.6.0.`, to match its resolution of the conflict on `intake/product-facts.json`.
- That edit is the stretch seq 76 to 77 (`83b7ce41f` to `8f00536d1`), which no record's window spans. `foldedSince` never lists the path (`S/run-attribute.cjs:49-59`) and `foldedAlone` skips it (`S/run-fold.cjs:163`, `from === to`), since the base did not change it.
- `sbom-the-floor`, rooted at seq 43 (`69e46d3b2`), had its attempt `bc0e6681` accepted at seq 54, and its correction `803bc4d0` began at seq 102. Its `verify-item` exits 2 with `outside ownership.editable: definitions/requirements/support-period.json`, its only outside path.
- The path's owner, `sup-the-support-end-standings`, passes on HEAD with `outside: []` and `unreported: []`: its accepts at seq 86 and 88 claim the path, and `close` closes every stretch of a claimed path (`S/run-peers.cjs:271`, `if (run || claimed)`). Its later carried accept (`f4e5f666`) clears the owner and never the older item.
- No installed call clears the older item. `--items sbom,sup` still lists the path, each record checked against its own ownership (`803bc4d0`, `f4e5f666`). `--peers []`, and `--peers` without the owner's records, list it and more. `--since` at `69e46d3b2`, `83b7ce41f`, `8f00536d1`, `dad7fa5ce` or `adbbfbcbf` lists it and dozens more. `--since 8196c9171^` lists the item's grant `integration/lib/checklist-case-setup.mjs`, since `sinceOutside` reads only the spec's editable list (`S/run-item-proof.cjs:337`).
- Point 2 below clears it: with the seq 76 to 77 change left out of the item's stretch, the same `attribute()` gives `outside: []` and `unreported: []`. Point 1 would have refused the `dispatch-log` at seq 77 (`d0bda1e6`), since the path differs from snapshot 76 and the base did not change it, so in a new tree the edit is made inside a dispatch of its owner.
- Row 0bb does not reach it: no merge attribute is involved and the base never changed the path.

The correction's `verify-item` waited on this from 21:27Z, the session's FLOW line, until its route; the item review ran meanwhile.

### A fifth host intent: a join's first verify reads three gap changes their owners had already carried

Met on the first host's Delta on 2026-12-10, intent `every-machine-starts-on-the-cut-and-earns-its-motion`, on the build at `e16eb920`, whose `S/` the tip holds unchanged; line numbers below are that build's. The intent review sent fixes to seven completed items, built as one dispatch, `9d46529b` (seq 130 to 131), which joined four lineages (`previous` holds `3b092554`, `4208b4fe`, `e0d48d78` and `e3d70c8c`), so the chain's first baseline is the intent's first snapshot, seq 1. Its `verify-item` at 22:58:34Z exited 2 with every other check passed, printing:

`outside mte-on-windows-the-guard-counts-with-what-the-readout-supports, mte-the-shell-judges-motion-frames-and-keeps-each-verdict, mte-the-shell-counts-real-transitions-without-making-them-wait, mte-the-tier-is-read-at-the-start-and-switches-only-at-rest ownership.editable: src/lib/brand/earned-motion.test.ts, src/lib/shell/deck-on-show.ts, src/lib/walkthrough/walkthrough.test.ts`

Read on Alpha between 23:12Z and 23:24Z from a read-only copy of the tree's 88 signed records (135 snapshots): each path changed in exactly one stretch that no record's window spans, and otherwise only inside runs that claim it.

| Path | Stretch, seq | Head at its end | Made by | Carried later by |
| --- | --- | --- | --- | --- |
| `src/lib/walkthrough/walkthrough.test.ts` | 65 to 66, `ec231dfe` accepted, `6d497b63` began | `bae1b2307` | the orchestrator's commit | `6d497b63`, 66 to 67 |
| `src/lib/brand/earned-motion.test.ts` | 105 to 106, `ab33f746` accepted, `3bd671e2` began | `cc871fdd4` | the orchestrator's commit | `3bd671e2`, 106 to 107 |
| `src/lib/shell/deck-on-show.ts` | 111 to 112, `0a4aa783` accepted, `9d2380cb` began | `15c0cf68d` | the fold merge's own edit | `1297e772`, 114 to 115 |

- Each carrier's accept gives the path to the attempts before it in its lineage (`windows`, `S/run-peers.cjs:108-118`), and each of those runs from its baseline to its acceptance (`span`, `:69-72`). None spans the stretch, `runAt` (`:243-247`) finds no run, and the path is flagged for every lineage whose timeline crosses it. The session's carried accepts, row 0av's way, cleared nothing, as point 3 below says they cannot.
- All three stretches lie between two of the batch's attempts: its four histories' last acceptance at seq 48 (`3b092554`) and the join's baseline at seq 130. Point 2 clears the batch, and point 1 would have refused the `dispatch-log` after each change.
- The session proposed instead that a carried path also claims the stretch from the previous attempt's acceptance to the carrier's baseline. As worded it reaches two of the three: `deck-on-show.ts` changed between `0a4aa783` and `9d2380cb`, one attempt before its carrier `1297e772`, so such a claim would have to reach every unspanned stretch between the attempts before the carrier. Points 1 to 3 cover the case without it.

The batch waited for its route from that verify, through the session's FLOW line at 23:07:40Z. The host's line for this case holds for it: settled on its commit with no fresh proof and no item review, and the intent review run again reads it.

### A sixth host intent: a review correction committed before its own dispatch-log, in the order the fix record prints

Met on the first host's Omega on 2026-12-11, intent `a-help-says-what-to-enter-first-and-a-long-one-folds-behind-read-more`, nine items, all integrated, tree `/home/ruben/dev/Skoft_CRA-inferno-a-help-says-what-to-enter-first-and-a-long-one-folds-behind-read-more`, on the build at `e16eb920`. The tree's installed `S/` equals the tip's byte for byte (`diff -rq` against `git archive origin/inferno-improvement`). Times UTC, from the session's transcript (`~/.claude/projects/-home-ruben-dev-Skoft-CRA/c4f30e76-9d16-4e80-9e36-249b359bc41e.jsonl` on Omega), the dispatch log and a read-only copy of the tree's signed records (`dispatch/57968068.../`) on Alpha.

| When | What |
| --- | --- |
| 13:47:29Z | Item 9, `hlp-the-mockups-and-the-design-doc-show-the-help`, first attempt `b2877cc8` accepted at seq 41 (`c5bdba39a`). Its review record prints `next strong claude-opus-5-5 specsmd-inferno-builder: send every finding to the warm builder of hlp-the-mockups-and-the-design-doc-show-the-help as one correction, then commit and run review again`. |
| 13:47:45Z | The orchestrator resumes the warm builder with the findings. The dispatch log holds no line between `b2877cc8` at 13:00:06Z and 14:20:33Z. |
| 14:20:21Z | The orchestrator commits the builder's three files as `cf96b725d`: `help-check.mjs`, `system/50-controls.css` and `system/RULES.md` under `mockups/app-signal-arc/`. |
| 14:20:27Z | `verify-item` of item 9 exits 2: `[DISPATCH_PROOF] accepted dispatch bytes changed at mockups/app-signal-arc/help-check.mjs: run dispatch-log before a correction resumes the builder, then accept-dispatch its result` (`S/run-attribute.cjs:105-106`). |
| 14:20:33Z | The orchestrator runs the step the refusal names: `dispatch-log` (`19eeb66b`, before at seq 42 on `cf96b725d`), then `accept-dispatch` with the three paths. The record reads `filesModified: []` and carries all three. Item 9's review goes on and records clean at `cf96b725d`. |
| 18:25:19Z | `verify-item` of item 8, `hlp-details-closes-only-the-folds-and-the-mark-goes`, on its correction `29bbff69a` for a red of the suite (dispatch `fb3996f3`, seq 44 to 45, lineage rooted at seq 30). Every check and `real_app.prove` over 9 journey files pass, in 7686 s. It exits 2 on `outside hlp-details-closes-only-the-folds-and-the-mark-goes ownership.editable: mockups/app-signal-arc/help-check.mjs, mockups/app-signal-arc/system/50-controls.css`. |

- Both paths changed in one stretch only, seq 41 to 42, which no window spans. `help-check.mjs` went from sha256 `3875a341` to `6c14e378`, `50-controls.css` from `27299f1d` to `d9bd9059`, and `git show c5bdba39a:<path>` and `git show HEAD:<path>` on `29bbff69a` hash to those bytes. `19eeb66b`'s carry gives both paths to `b2877cc8` (`windows`, `S/run-peers.cjs:108-118`), whose window ends at seq 41. `RULES.md` changed in the same stretch and is not listed, since the fold of main at seq 43 to 44 changed it too and a folded path is skipped in every stretch (row 0cn).
- The record's `next` line names no `dispatch-log`: `nextLine` at `S/run-review-ladder.cjs:143`, its minor form at `:140-141`, and the intent review's fix line at `S/run-intent-review.cjs:130`. The orchestrator's text asks for one right before each builder starts (`agents/orchestrator/agent.md:66`, `:70`). Item 8's four earlier corrections each have their own line in the dispatch log, and its correction for the suite's red was logged at 15:35:54Z, before its builder resumed at 15:39:23Z. Only item 9's correction, sent 16 s after its record printed, has none.
- `DISPATCH_PROOF` fires only once a correction is in the tree, and then the step it names comes too late. A `dispatch-log` run at that point takes the correction into its baseline, the accept carries it, and the stretch before it reads as nobody's to every lineage rooted earlier. Point 1 would refuse that `dispatch-log`; today it passes. The way that does reach the stretch: put the paths back to the bytes the lineage last accepted, run `dispatch-log`, restore them, then `accept-dispatch` with them.
- The third script reproduces it on the installed `S/`, which is the tip's, on Alpha on 2026-12-11 about 18:4xZ, in 10 s. Case 1 is red: the older item's late correction exits 2 with `outside: ["b.cjs"]`. Cases 2 to 4 are green. Case 2 is the put-back way at the refusal. Case 4 is the way for a tree that already holds such a carried accept: a replay of the paths under one dispatch of their owner that no builder takes clears the older item and keeps the owner's verify-item at exit 0.
- The session proposed again that a path a dispatch carried count as that dispatch's own over the stretch before it. Points 1, 2 and 5 cover the case without it, as the fifth host intent says.
- Cost here: about 2 min of the orchestrator's wall time, from the verdict at 18:25:19Z to the item's review dispatch at 18:27:07Z. The 7686 s prove was owed anyway and passed, but its proof reads `passed: false` for paths no builder of item 8 touched. A minor-only settle of item 8, the one runner step that reads `passed` (`S/run-review.cjs:380`), could take no proof of this tree until the replay.

### A seventh host intent: a join pulls an older item's baseline in, and no call undoes a join

Met on the first host's Delta on 2026-12-23, intent `real-app-tests-wait-on-one-readiness-contract-and-live-on-the-cheapest-layer`, 37 items, on the build at `915c1677`, whose `S/` equals the tip's file for file. Read in the session's transcript and dispatch log. Replayed on Alpha over a read-only copy of the tree's 111 signed records at `6fc4a5704`, with the signature check switched off in a scratch copy of `S/`: nothing was signed, and no check or walk ran. Times UTC.

| When | What |
| --- | --- |
| 12-22 19:22:14 | The orchestrator applies the inventory repair, 31 files, under dispatch `cbc8d1b0` and runs `accept-dispatch` to see which paths need a grant. The accept takes all 31 without a word, ten of them outside the item's ownership (row 0cz, point 2), and the record is frozen at seq 136. |
| 12-22 19:23:09 | `4d4edac5` is logged for the same item at seq 137. The snapshots show all 31 files put back in between to their bytes of before `cbc8d1b0`. The ten paths are granted, the same bytes are written again, and the accept closes at seq 138. |
| 12-23 16:26:27 | A rehearsal of `verify-item` over the document and product repairs reads `outside []`. The older of their two baselines is seq 182. |
| 12-23 20:00:11 | `e1e98414` joins the two with product's older verdict item. On its own that item is refused too, at `scripts/integration-closures.mjs` (replayed without the join), and the refusal prints a join as the way on. The chain's first baseline is now the verdict item's, seq 6. |
| 12-23 20:04:21 | The same rehearsal reads 33 paths outside. |
| 12-23 20:27:07 | The session mails its lead a plan to join all 15 area items, the only cut it found clean, and waits with signing. |

- 30 of the 33 are the put-back at seq 136 to 137, which no window spans. The other three (`scripts/tester/marks-screens.mjs`, its test and `scripts/tester/case-ledgers/first-start.md`) changed at seq 95 to 96 in the fold merge `75b805eea`, whose base side never touched them: the fourth host intent's shape.
- No call clears them. No record can claim either stretch. `--peers` would have to leave out inventory's current record, which since a join of 16:27Z is the record of five areas. `grant` refuses a path that inventory changed beside the item. No call splits a join.
- Neither stretch is the item's. The verdict item's last attempt was accepted at seq 38 and the chain's next attempt began at seq 182, so both lie between two of its attempts, which is point 2's case. The tip itself never holds inventory to its own put-back, since it claims those paths. It holds everybody older to it.
- Point 2 as a diff, over the run's records: the three groups that hold an older item read 33, 34 and 33 paths outside on the tip and 0 with it. The group that read clean stays clean. Point 4 alone leaves the three paths of the fold.
- The flow's one remedy, a join, then leads further in. Every group with an older item reads such a list until the owner of the flagged paths is joined too, and a false refusal of row 0cp stood in the way of the smaller joins. A chain of all 15 reads clean because it checks less. `verify-item` holds them all to one shared ownership. Over the 14 of them that hold a record, eight granted files leave the review of the item that changed them (row 0dv), and one fix makes a proof over 390 paths stale. The lead refused that join at 20:51:13Z. The groups stay as they are, and their reviewers are told the list.
- Cost: 0.8 h of the session's signing, from 20:04Z to the answer at 20:51Z. The session had left the machines at 20:00:42Z for another reason, so no walk waited on it.

## How to fix

1. **`dispatch-log` refuses a change no dispatch made.** Beside `refuseOverlap`, before anything is written (`S/run-intents.cjs:353-355`): take the tree's last snapshot, the highest `seq` among its records, and the tree now. A path whose bytes differ between them, outside the ledger, and that no fold of the base since that snapshot made, is the stretch `unexplainedChanges` would later flag. Exit 2, before the record, naming the paths and the way: put them back, run `dispatch-log`, then make the change, and list its paths, both ends of a move, in that dispatch's `accept-dispatch`. A correction is no exception, and a tree with no record yet has nothing to compare. While any record of the tree is open, this check refuses nothing: a changed path may be that builder's, a new file outside its ownership included, and to put it back would undo work in progress. Its accept and verify-item judge the path then, as today. Whether a change is the fold's is what `foldReader` answers (row 0cn, built first), never the merge commit's own diff: a conflict resolved by hand is the fold's, and an edit a fold merge makes to a path the base did not change is a change no dispatch made, and for it the refusal's way is a commit that puts the path back, then the dispatch of its owner that makes the edit.
2. **A late correction no longer answers for a change made between its attempts.** In `unexplainedChanges`, a change between two neighbouring snapshots that no run claims, lying after one of the item's attempts was accepted and before its next attempt began, is not added to the item's stretch for a path the item neither owns nor claims. `verify-item` prints such paths on a line of their own (`changed between dispatches, no dispatch claims: <paths>`) and keeps them out of `outside`, so the proof passes on what the item's own attempts did. This is the reading `ranBeside` gives a peer's run (`S/run-peers.cjs:79-82`). A change during one of the item's attempts or after its last one is read as today, and a path the item owns stays under `unreported` as today. Point 1 keeps new trees free of such changes; point 2 lets a tree from before the build finish.
3. **A change that no dispatch made and that sits in the item's first baseline names its repair.** When a path the item does not own leaves the item's timeline on other bytes than its first baseline held, and the first stretch that changed it lies in the item's own window with no run claiming it, verify-item names the case and the call that clears it: the chain of the item and the path's owner, whose accept carries the path. Where the owner has landed its change under its `Item:` trailer, a grant on a fresh dispatch of the item clears it too once row 0aw is built. It never names the owner's carried accept alone, which cannot reach that stretch.

4. **A stretch that a peer's run writes back is no change.** `close` in `unexplainedChanges` (`S/run-peers.cjs:259-263`, in `:255-282`) judges a stretch of nobody's changes when a run that claims the path takes it over, and flags it when `found !== left`, before that run's change. A stretch that the closing run writes back to the bytes the stretch found leaves nothing of nobody's in the item's tree: it is flagged only when `found !== left` and the bytes the run leaves differ from `found`. A stretch still open at the end of the timeline is read as today, and so is one the item's own claim closes. The stretches of point 2 keep their line. On point 2's diff this is three lines in `unexplainedChanges`, green on the third host intent's shape and red there on the tip (Alpha, 2026-12-24):

   ```js
   const close = (file, by = null) => {                                   // was (file)
   if (stretch && stretch.found !== stretch.left && (map === aside || stretch.found !== by)) found.add(file);
   close(file, run ? dispatch.identity(after, file) : null);               // where a run or the item's claim takes the path over
   ```

   One line of an existing test turns with it: in `S/run-attribution-peers.test.cjs:349`, the second fixture's first `outside: ['f.cjs']` becomes `[]`, since `a`'s correction wrote the bytes back. Read there, not run.

5. **The step a correction needs first is printed first, and a refusal met after a correction names the way back.** The fix record's `next` lines (`S/run-review-ladder.cjs:140-143`) and the intent review's fix line (`S/run-intent-review.cjs:130`) name the correction's `dispatch-log` for the item, with the tier and agent of the builder it goes to, before the message to that builder. The call is a named builder in `S/run-call.cjs`, the only file that may hold one (`src/__tests__/unit/inferno/printed-calls.test.ts`). `DISPATCH_PROOF` at `S/run-attribute.cjs:105-106` can only fire once a correction is in the tree, so it names the way for that case: put each named path back to the bytes the record accepted (`git checkout <acceptedSnapshot.head_sha> -- <path>` when that commit holds those bytes, else the hash to match), run `dispatch-log`, restore the correction, then `accept-dispatch` with those paths. With point 1 built, a `dispatch-log` run in the wrong order is refused anyway; point 5 keeps the right order from costing that refusal.

6. **A join says what it leaves outside before it is signed.** No call undoes a join, and today its price shows only at the next `verify-item`. A `dispatch-log` whose items hold more than one accepted record builds the joined record in memory first and reads its `outside`, as `verify-item` would, at the door point 1 uses (`S/run-intents.cjs:353-355`). When that names a path that no joined item reads as outside on its own, it exits 2 before anything is written. It names the paths and the item whose baseline brings them in. `--accept-outside` signs the join all the same. It takes no value, so it goes in `FLAGS` (`S/run.cjs:197-200`). `verifyDispatch` cannot read the joined record as it stands: `validateDispatch` asks that the record is current and `lineage` that it is signed (`S/run-dispatch.cjs:86-127`), so the check signs the record in memory and calls `unexplainedChanges` itself, with the superseded records left out of the peers. The replay above did this with the installed functions, about 28 s a join over the 111 records of that tree. With point 2 built most such joins read clean, and this stops the rest. Not tried as a change. It is a work item of its own, after points 1 to 5 and row 0cp.

Tests, beside `S/run-attribution.test.cjs`, with the fixture of `S/run-attribution-fixture.cjs`. The script's cases 1 and 2 are red on `a8873ebb`, and case 3 is green:

- Case 1: a staged `git mv` between `a`'s accept and `b`'s `dispatch-log` makes `dispatch-log` exit 2 naming both paths, and writes no record and no log line.
- Case 2: with `b`'s record written past the door, as the fixture's `startOverlapping` does, the late correction of `a` exits 0 with `outside: []` and prints both paths on the new line.
- Case 3, the control: the move made after `b`'s `dispatch-log` and reported in its accept still verifies `a`'s correction.
- A path `a` owns, changed between `a`'s attempts by no dispatch, is still under `unreported`, and a change after `a`'s last attempt with no attempt after it still reads as `outside`.
- The second script's case: the edit made before `p`'s `dispatch-log` makes that `dispatch-log` exit 2 naming the path; and with `p`'s record written past the door, verify-item of `p` names the chain call of point 3.
- The third case, from the third host intent: `w` edits a path by hand between two of its dispatches and carries it, `b` takes its first dispatch after that, then the path is put back by hand and a fresh dispatch of `w` writes the edit back. Verify-item of `b` exits 0 with `outside: []`, and an item rooted before the edit verifies as today. Met red on the host on `a8873ebb`; no script was run for it.
- The fourth case, from the fourth host intent: after `a`'s accept, a fold of a base that changed only `x` also edits `y`, owned by `b`, in the merge commit. The next `dispatch-log` exits 2 naming `y` and not `x`. With that record written past the door, the late correction of `a` exits 0 with `outside: []` and prints `y` on the new line, and verify-item of `b`, whose later accept carries `y`, exits 0 as today.
- The fifth case, from the sixth host intent (the third script): the fix record's `next` line, in each form that resumes or starts a builder, holds the item's `dispatch-log` before the builder's name, and so does the intent review's fix line. `verify-item b` after a correction committed with no `dispatch-log` refuses `DISPATCH_PROOF` naming the put-back way. The `dispatch-log` of `b` that follows the committed correction exits 2 naming `b.cjs`. With that record written past the door (`startOverlapping`) and accepted as carrying `b.cjs`, the late correction of `a` exits 0 with `outside: []` and prints `b.cjs` on point 2's line. Cases 2 and 3 of the third script stay green. Case 4 pins the refusal before its replay (`before.code` is 2), which point 2 turns to 0.
- The sixth case, from the seventh host intent, is the fourth script: a join of two items is not held to a put-back between two dispatches of an item it does not cover. Its three controls stay as they are today: what nobody claims while a joined item was at work, or after the last attempt, is outside, and a path a joined item owns is unreported.
- Point 6: the same join, with the put-back made during an attempt of a joined item, exits 2 at its `dispatch-log` naming the path, and writes no record and no log line. With `--accept-outside` it is signed.

- A path an open builder wrote outside its ownership does not refuse a `dispatch-log` of a disjoint item, and neither does a path that a fold's hand-resolved conflict left on new bytes.

Every script here makes its damage through `dispatch-log`, so point 1 stops it there. The cases of points 2 to 4 take the `dispatch-log` after the hand change past the door with the fixture's `startOverlapping`. Existing tests that change a file between two dispatches need the same.

No agent text changes: the refusal carries the way on.

Point 2 as it ran on 2026-12-23, in a copy of the tip's `S/`. It applies with `git apply` from the repository root, before or after row 0cp's change to the same file. Rows 0cn and 0dz change lines beside its own in `S/run-peers.cjs` and `S/run-attribute.cjs`, so there `git apply` refuses the second of the two and the merge is by hand: nothing of either is dropped. The `attributed.push` line then carries both `seq` (0dz) and `between`. The fourth script's first case is red on the tip and green with it, and its three controls are green on both. The 54 test files that read these functions ran on Delta with the changes of this row and of row 0dv in one copy: 543 cases, 542 green. The one red reads `config.example.yaml` from the repository, which that copy did not hold, and it is as red on the tip there.

```diff
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-peers.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-peers.cjs
@@ -250,16 +250,25 @@
  * The paths that nobody's changes since the item's first baseline leave on other bytes. `now`
  * is the tree as verify-item reads it, and `folded` the paths the fold of the base brought in.
  * `peers` are accepted records, `open` the records still running beside the item, and `excused`
- * the overlaps a sibling's commit explains.
+ * the overlaps a sibling's commit explains. A change nobody claims after one of the item's attempts
+ * was accepted and before its next began is no work of the item, so a path it neither owns nor claims
+ * goes to `between` and not to `flagged`. A dispatch over several items joins an older baseline to
+ * its own and then spans such changes, which no later record can claim.
  */
 function unexplainedChanges(tree, own, editable, peers, now, folded, open, excused) {
   const { runs, timeline } = layout(tree, own, peers, open, now, editable);
-  const flagged = new Set();
-  const stretches = new Map();
+  const next = successors(own.members);
+  const attempts = own.members.map((member) => span(member, next));
+  const apart = (before, after) => attempts.every((run) => run.end <= before.seq || after.seq <= run.start) &&
+    attempts.some((run) => run.end <= before.seq) && attempts.some((run) => after.seq <= run.start);
+  const [flagged, between] = [new Set(), new Set()];
+  const [stretches, aside] = [new Map(), new Map()];
   const close = (file) => {
-    const stretch = stretches.get(file);
-    if (stretch && stretch.found !== stretch.left) flagged.add(file);
-    stretches.delete(file);
+    for (const [map, found] of [[stretches, flagged], [aside, between]]) {
+      const stretch = map.get(file);
+      if (stretch && stretch.found !== stretch.left) found.add(file);
+      map.delete(file);
+    }
   };
   for (let index = 1; index < timeline.length; index += 1) {
     const [before, after] = [timeline[index - 1], timeline[index]];
@@ -272,13 +281,14 @@
         close(file);
         continue;
       }
-      const stretch = stretches.get(file) || { found: dispatch.identity(before, file) };
+      const held = apart(before, after) && !lib.ownedBy(file, editable, tree) ? aside : stretches;
+      const stretch = held.get(file) || { found: dispatch.identity(before, file) };
       stretch.left = dispatch.identity(after, file);
-      stretches.set(file, stretch);
+      held.set(file, stretch);
     }
   }
-  for (const file of [...stretches.keys()]) close(file);
-  return flagged;
+  for (const file of [...stretches.keys(), ...aside.keys()]) close(file);
+  return { flagged, between };
 }
 
 /**
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-attribute.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-attribute.cjs
@@ -113,7 +113,7 @@
     siblings.some((entry) => entry.file === file && entry.items.some((id) => dispatch.itemsOf(run.peer).includes(id)));
   const folded = foldedSince(tree, own.before.head_sha, options.base);
   const peers = options.peers || dispatch.currentRecords(tree).filter((entry) => entry.phase === 'accepted');
-  const flagged = unexplainedChanges(tree, own, editable, peers, snapshot, folded, options.open || [], after);
+  const { flagged, between } = unexplainedChanges(tree, own, editable, peers, snapshot, folded, options.open || [], after);
   const owned = (file) => lib.ownedBy(file, editable, tree) && lib.ownedBy(file, record.assignment.ownership.editable, tree);
   const outside = own.claimed.filter((file) => !owned(file));
   const unreported = [];
@@ -126,6 +126,7 @@
     outside: [...new Set(outside)].sort(),
     unreported: unreported.sort(),
     unclaimed: [...flagged].sort(),
+    between: [...between].filter((file) => !lib.inLedger(file)).sort(),
     siblings,
   };
 }
@@ -226,8 +227,9 @@
     for (const file of result.outside) if (!ledger(file)) outside.add(file);
     for (const file of result.unreported) if (!ledger(file)) unreported.add(file);
     attributed.push({ items: ids, dispatch_id: result.dispatch_id, since: result.since, changed: result.changed, granted: grantedPaths(record),
-      siblings: result.siblings });
+      siblings: result.siblings, between: result.between });
     lines.push(...siblingLines(tree, record, result.siblings));
+    if (result.between.length > 0) lines.push(`changed between dispatches of ${ids.join(', ')}, no dispatch claims: ${result.between.join(', ')}`);
   }
   return { since: attributed[0].since, outside: [...outside].sort(), unreported: [...unreported].sort(), attributed, lines };
 }
```

**Order.** Rows 0cn and 0aw, then 0cp, then points 2 to 5 here with rows 0dz and 0cw, then point 1 with rows 0av and 0cz (their accept checks), then point 6. The changes of 0cn, 0aw, 0cp, 0dz, 0dv, 0cq, point 1 of 0cw and of 0cz, and points 2 and 4 here stood in one copy of the tip's `S/` on Alpha on 2026-12-24. Each row's own script gave there what its file asks. The flow's own test files were not run on that copy.

**What still catches a change point 2 lets through.** Point 1 refuses it at the next `dispatch-log`. In a tree from before the build, verify-item prints the path, the path's owner answers for its bytes, and the intent review reads the whole diff.

## Which part is the flow and which the host

The trigger is the host's: its `dispatch.constraints` forbid a builder any git mutation (`.specs-inferno/config.yaml:657` on the host's main `cbdbf6799`), and the intent's brief asks every whole-file move to go by `git mv` so a lint reads it as a rename (`brief.md:60` of that intent). So the orchestrator staged the moves itself, before the `dispatch-log`. The flow's part is that it took them in without a word and then left no way to prove any older item again. Nothing here is for the builder of the row on the host's side. In the sixth host intent the trigger is the flow's own: the fix record printed a correction with no `dispatch-log`, and the refusal that caught it named a step that, run then, buried the change.

## Until it is built

On the host: a move the builder may not stage is staged by the orchestrator after `dispatch-log` and before the builder starts, and both paths of the move go into that dispatch's `accept-dispatch`. Nothing else changes in the tree between an accept and the next `dispatch-log` but the ledger and the fold: no orchestrator edits a tracked file outside a dispatch, and a measurement runs in a scratch worktree. An item whose verify-item lists as outside a path that was edited by hand before its `dispatch-log` and put back is cleared by the chain of the item and the path's owner, `dispatch-log <intent> --items <item>,<owner>`, then `accept-dispatch` with that path, then verify-item. The owner's carried accept and the owner's integrate do not clear it. A late correction whose `verify-item` lists as outside only paths that changed between two dispatches, at a stretch no record's window spans, is settled on its commit without a fresh proof: the intent review run again reads it in its delta.

An item flagged after such a replay (a hand put-back between dispatches, then the owner's fresh dispatch writing the same bytes back), whose last attempt was accepted before the put-back: `verify-item <item> --peers '<every current accepted record but the replay's, as a JSON array of full ids>'`. A peer left out adds none of its snapshots to the item's timeline, so the item reads the path across the replay by its bytes at both ends. An item rooted before the edit keeps the default peers. Relayed to the third host intent on 2026-11-25, with `cf71c63f` left out.

A fold whose resolution calls for an edit in a path that merged clean, such as a version that a resolved file names, is committed with the conflicted paths only. The edit goes into a dispatch of the path's owner after the fold, whose accept carries it. A late correction already flagged by such an edit in a merge commit is settled as above once the owner's `verify-item` passes on the current head, which proves the path's bytes (Omega, 2026-12-01).

An accept that froze without a grant needs no put-back. Run `dispatch-log` for the item again on the tree as it stands, `grant` each path on the new id, then `accept-dispatch` with the full list, which carries the paths. The item and every older one then verify clean (the flow's fixture on Delta, 2026-12-23).

A group whose `verify-item` lists as outside only such stretches is joined no further. Its list is written down once. Every later proof of the group is held to it: `outside` in the proof file equals the list path for path, every command and the real-app run exit 0, and no line is switched off. Each path on the list has a reader of its own, which is checked by name. The reviewers are told where `passed: false` comes from. A review with minor findings alone cannot settle on such a proof, so its correction gets a delta review. `verify-item` for the group starts while no dispatch is open, since an open one makes it refuse (Delta, 2026-12-23).

Before a correction goes to a builder, warm or fresh, its `dispatch-log` runs, whatever the printed `next` line leaves out. A correction already in the tree without one is never logged after the fact: put its paths back to the bytes the lineage last accepted, run `dispatch-log` with no builder (`--tier join --agent orchestrator-join`), restore the paths from `HEAD`, then `accept-dispatch` with them. A tree that already holds such a carried accept gets the same replay of the owner's paths, once nothing runs in it and before the next `verify-item` that must pass (Omega, 2026-12-11, the third script's case 4). An older item's proof already flagged by such a stretch stays that item's proof for its record and `integrate --item`, which read no `passed`.

## The script

Run with `S=<scripts folder of the flow> node --test --test-reporter=tap <file>`. About 6 seconds on Alpha.

```js
'use strict';

// A change made between two dispatches, as the store intent met it: item a lands, the
// orchestrator moves b-old.cjs to b-new.cjs with git mv before b's dispatch-log, b lands, and a
// late correction of a is verified. Run with S=<the scripts folder of the flow to test>.

const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { fixture } = require(path.join(process.env.S, 'run-attribution-fixture.cjs'));

function setUp(t) {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs', 'b-old.cjs', 'b-new.cjs'] });
  f.git('rm', '-q', 'b-new.cjs');
  f.git('commit', '-qm', 'b-new.cjs is the target of a move');
  const first = f.start('--item', 'a');
  f.write('a.cjs', 'module.exports = 2;\n');
  f.accepted(first, ['a.cjs']);
  assert.equal(f.verify('a').code, 0);
  f.land('a.cjs');
  return f;
}

function lateCorrectionOfA(f) {
  const again = f.start('--item', 'a');
  f.write('a.cjs', 'module.exports = 3;\n');
  f.accepted(again, ['a.cjs']);
  f.land('a.cjs');
  return f.verify('a');
}

test('dispatch-log refuses a change no dispatch made since the last snapshot', (t) => {
  const f = setUp(t);
  f.git('mv', 'b-old.cjs', 'b-new.cjs');
  const logged = f.call('dispatch-log', 'alpha', '--item', 'b', '--tier', 'strong', '--agent', 'builder', '--tree', f.root);
  assert.equal(logged.code, 2, logged.out);
  assert.match(logged.out, /b-old\.cjs/);
});

test('a late correction verifies when the only unclaimed change lies between two of its attempts', (t) => {
  const f = setUp(t);
  f.git('mv', 'b-old.cjs', 'b-new.cjs');
  const second = f.start('--item', 'b');
  f.write('b.cjs', 'module.exports = 2;\n');
  const moved = f.accept(second, ['b.cjs', 'b-old.cjs', 'b-new.cjs']);
  assert.notEqual(moved.code, 0, 'the move made before the dispatch-log cannot be reported');
  f.accepted(second, ['b.cjs']);
  assert.equal(f.verify('b').code, 0);
  f.land('b.cjs', 'b-new.cjs');
  const result = lateCorrectionOfA(f);
  assert.deepEqual(result.data && result.data.outside, [], result.out);
  assert.equal(result.code, 0, result.out);
});

test('control: the same move made after b\'s dispatch-log lets the late correction verify', (t) => {
  const f = setUp(t);
  const second = f.start('--item', 'b');
  f.git('mv', 'b-old.cjs', 'b-new.cjs');
  f.write('b.cjs', 'module.exports = 2;\n');
  f.accepted(second, ['b.cjs', 'b-old.cjs', 'b-new.cjs']);
  assert.equal(f.verify('b').code, 0);
  f.land('b.cjs', 'b-new.cjs');
  const result = lateCorrectionOfA(f);
  assert.equal(result.code, 0, result.out);
});
```

## The second script

Copy it to `S/` as `repro-hand-edit.test.cjs` and run `node --test repro-hand-edit.test.cjs` there. Today all three tests pass; once point 1 holds, `setUp` fails at `p`'s `dispatch-log`.

```js
'use strict';

// Reproduction for row 0ah's addition: an orchestrator's edit made before an item's dispatch-log
// and put back inside that item's window is charged to the item as outside, and neither the
// owner's carried accept nor the owner's completion clears it; a chain of both items does.

const assert = require('node:assert/strict');
const test = require('node:test');
const { fixture } = require('./run-attribution-fixture.cjs');

function setUp(t) {
  const f = fixture(t, { z: ['z.cjs'], p: ['p.cjs'], s: ['s.cjs', 'shared.cjs'] });
  const zero = f.start('--item', 'z');
  f.write('z.cjs', 'module.exports = 2;\n');
  f.accepted(zero, ['z.cjs']);
  f.git('add', 'z.cjs');
  f.git('commit', '-qm', 'z lands\n\nItem: z');
  f.write('shared.cjs', 'a temporary measurement\n');
  const one = f.start('--item', 'p');
  f.write('shared.cjs', 'module.exports = 1;\n');
  const two = f.start('--item', 's');
  f.write('shared.cjs', 'changed by s\n');
  f.accepted(two, ['shared.cjs']);
  f.git('add', 'shared.cjs');
  f.git('commit', '-qm', 's lands\n\nItem: s');
  f.write('p.cjs', 'module.exports = 2;\n');
  f.accepted(one, ['p.cjs']);
  f.git('add', 'p.cjs');
  f.git('commit', '-qm', 'p lands\n\nItem: p');
  return f;
}

test('the put-back edit is p\'s outside path, and the owner\'s carried accept and its completion leave it there', (t) => {
  const f = setUp(t);
  const first = f.verify('p');
  console.log('verify p:', first.code, JSON.stringify(first.data && first.data.outside));
  assert.notEqual(first.code, 0);
  assert.deepEqual(first.data.outside, ['shared.cjs']);
  const carry = f.start('--item', 's');
  f.accepted(carry, ['shared.cjs']);
  const second = f.verify('p');
  console.log('after the owner carries it:', second.code, JSON.stringify(second.data && second.data.outside));
  assert.deepEqual(second.data.outside, ['shared.cjs']);
  f.write('.specs-inferno/state.yaml', f.git('show', 'HEAD:.specs-inferno/state.yaml').replace(/(- id: s\n\s+status: )pending/, '$1completed'));
  f.git('commit', '-qam', 's completed');
  const third = f.verify('p');
  console.log('after s is completed:', third.code, JSON.stringify(third.data && third.data.outside));
  assert.deepEqual(third.data.outside, ['shared.cjs']);
});

test('a grant of the path to a correction of p is refused as changed beside p by s', (t) => {
  const f = setUp(t);
  const fix = f.start('--item', 'p');
  const granted = f.call('grant', fix, '--path', 'shared.cjs', '--tree', f.root);
  console.log('grant to p:', granted.code, granted.out.trim().slice(0, 120));
  assert.notEqual(granted.code, 0);
  assert.match(granted.out, /changed it beside this item/);
});

test('a chain of p and s that carries the path verifies p', (t) => {
  const f = setUp(t);
  const chain = f.call('dispatch-log', 'alpha', '--items', 'p,s', '--tier', 'strong', '--agent', 'builder', '--tree', f.root);
  assert.equal(chain.code, 0, chain.out);
  const accepted = f.accept(chain.data.dispatch_id, ['shared.cjs']);
  console.log('chain accept:', accepted.code, accepted.out.trim().slice(0, 160));
  const result = f.verify('p');
  console.log('verify p after the chain:', result.code, JSON.stringify(result.data && result.data.outside));
  assert.equal(accepted.code, 0, accepted.out);
  assert.equal(result.code, 0, result.out);
  assert.deepEqual(result.data.outside, []);
});
```

## The third script

Run with `S=<scripts folder of the flow> node --test --test-reporter=tap <file>`. About 10 seconds on Alpha. Today case 1 fails and cases 2 to 4 pass. Once point 1 holds, case 1 stops at `b`'s late `dispatch-log`, which is the point, and the fifth case above takes its place.

```js
'use strict';

// Row 0ah, sixth host intent: b's review correction is made and committed before its
// dispatch-log, as a fix record's printed next line allows. verify-item of b refuses
// DISPATCH_PROOF and names dispatch-log; logged and accepted after the fact, the correction
// reads carried, and a late correction of the older item a lists b's path outside.
// Run with S=<the scripts folder of the flow to test>.

const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { fixture } = require(path.join(process.env.S, 'run-attribution-fixture.cjs'));

function setUp(t) {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs'] });
  const first = f.start('--item', 'a');
  f.write('a.cjs', 'module.exports = 2;\n');
  f.accepted(first, ['a.cjs']);
  assert.equal(f.verify('a').code, 0);
  f.land('a.cjs');
  const second = f.start('--item', 'b');
  f.write('b.cjs', 'module.exports = 2;\n');
  f.accepted(second, ['b.cjs']);
  assert.equal(f.verify('b').code, 0);
  f.land('b.cjs');
  return f;
}

function lateCorrectionOfA(f) {
  const again = f.start('--item', 'a');
  f.write('a.cjs', 'module.exports = 3;\n');
  f.accepted(again, ['a.cjs']);
  f.land('a.cjs');
  return f.verify('a');
}

test('a correction committed before its dispatch-log leaves a late correction of an older item outside', (t) => {
  const f = setUp(t);
  f.write('b.cjs', 'module.exports = 3;\n');
  f.land('b.cjs');
  const refused = f.verify('b');
  assert.notEqual(refused.code, 0, refused.out);
  assert.match(refused.out, /DISPATCH_PROOF/);
  assert.match(refused.out, /run dispatch-log before a correction resumes the builder/);
  const late = f.start('--item', 'b');
  const taken = f.accept(late, ['b.cjs']);
  assert.equal(taken.code, 0, taken.out);
  assert.equal(f.verify('b').code, 0, 'the after-the-fact dispatch clears b itself');
  const result = lateCorrectionOfA(f);
  assert.deepEqual(result.data && result.data.outside, [], result.out);
  assert.equal(result.code, 0, result.out);
});

test('the refusal\'s way for a correction already made: put the path back, dispatch-log, restore, accept', (t) => {
  const f = setUp(t);
  f.write('b.cjs', 'module.exports = 3;\n');
  f.land('b.cjs');
  assert.notEqual(f.verify('b').code, 0);
  f.git('checkout', 'HEAD~1', '--', 'b.cjs');
  const late = f.start('--item', 'b');
  f.git('checkout', 'HEAD', '--', 'b.cjs');
  f.accepted(late, ['b.cjs']);
  assert.equal(f.verify('b').code, 0);
  const result = lateCorrectionOfA(f);
  assert.equal(result.code, 0, result.out);
});

test('control: the same correction with its dispatch-log first lets the late correction verify', (t) => {
  const f = setUp(t);
  const fix = f.start('--item', 'b');
  f.write('b.cjs', 'module.exports = 3;\n');
  f.accepted(fix, ['b.cjs']);
  assert.equal(f.verify('b').code, 0);
  f.land('b.cjs');
  const result = lateCorrectionOfA(f);
  assert.equal(result.code, 0, result.out);
});

test('after the carried accept: a replay of b\'s path under one dispatch no builder takes clears a and keeps b', (t) => {
  const f = setUp(t);
  f.write('b.cjs', 'module.exports = 3;\n');
  f.land('b.cjs');
  const late = f.start('--item', 'b');
  f.accepted(late, ['b.cjs']);
  assert.equal(f.verify('b').code, 0);
  const before = lateCorrectionOfA(f);
  assert.equal(before.code, 2, before.out);
  f.git('checkout', 'HEAD~2', '--', 'b.cjs');
  const logged = f.call('dispatch-log', 'alpha', '--item', 'b', '--tier', 'join', '--agent', 'orchestrator-join', '--tree', f.root);
  assert.equal(logged.code, 0, logged.out);
  f.git('checkout', 'HEAD', '--', 'b.cjs');
  assert.equal(f.git('status', '--porcelain').trim(), '');
  f.accepted(logged.data.dispatch_id, ['b.cjs']);
  const again = f.verify('a');
  assert.deepEqual(again.data && again.data.outside, [], again.out);
  assert.equal(again.code, 0, again.out);
  assert.equal(f.verify('b').code, 0);
});
```

## The fourth script

Save it as `run-attribution-joined-gap.test.cjs` in `S/` of the build to test, and run `node --test --test-reporter=tap run-attribution-joined-gap.test.cjs` there, a few seconds. On the tip the first case fails with `i.cjs` outside and the other three pass.

```js
'use strict';

// A join takes the oldest first baseline of the items it joins. A change no dispatch made, between
// two dispatches of a third item, then lies in the joined timeline though neither joined item was at
// work, and no later record can claim it. verify-item names it and fails nothing. What nobody claims
// while a joined item was at work, or after the last attempt, is outside as before.

const assert = require('node:assert/strict');
const test = require('node:test');

const { fixture } = require('./run-attribution-fixture.cjs');

const ITEMS = { old: ['p/'], repair: ['p/', 'q.cjs'], other: ['i.cjs'] };

/** Item `old`, then `other`, whose files the orchestrator puts back between its two dispatches. */
function putBack(t) {
  const f = fixture(t, ITEMS);
  const build = (item, files, value) => {
    const id = f.start('--item', item);
    for (const file of files) f.write(file, value);
    f.accepted(id, files);
  };
  build('old', ['p/one.cjs'], 'old\n');
  build('other', ['i.cjs'], 'built\n');
  f.write('i.cjs', 'module.exports = 1;\n');
  build('other', ['i.cjs'], 'built\n');
  const join = () => f.accepted(f.start('--items', 'old,repair'), []);
  return { f, build, join, verify: () => f.verify('--items', 'old,repair') };
}

test('a join is not held to a put-back between two dispatches of an item it does not cover', (t) => {
  const { f, build, join, verify } = putBack(t);
  build('repair', ['p/one.cjs'], 'repaired\n');
  assert.equal(f.verify('repair').code, 0, 'the younger item alone passes');
  join();
  const result = verify();
  assert.deepEqual(result.data.outside, []);
  assert.equal(result.code, 0, result.out);
  assert.deepEqual(result.data.dispatches[0].between, ['i.cjs']);
  assert.match(f.human('verify-item', '--items', 'old,repair', '--tree', f.root).out, /changed between dispatches of .*, no dispatch claims: i\.cjs/);
});

test('a path nobody claims that changed while a joined item was at work is still outside', (t) => {
  const { f, join, verify } = putBack(t);
  const id = f.start('--item', 'repair');
  f.write('p/one.cjs', 'repaired\n');
  f.write('i.cjs', 'an escape\n');
  f.accepted(id, ['p/one.cjs']);
  join();
  const result = verify();
  assert.equal(result.code, 2, result.out);
  assert.deepEqual(result.data.outside, ['i.cjs']);
});

test('a path nobody claims that changed after the join is still outside', (t) => {
  const { f, build, join, verify } = putBack(t);
  build('repair', ['p/one.cjs'], 'repaired\n');
  join();
  f.write('i.cjs', 'late\n');
  const result = verify();
  assert.equal(result.code, 2, result.out);
  assert.deepEqual(result.data.outside, ['i.cjs']);
});

test('a path a joined item owns, changed between its attempts by no dispatch, is still unreported', (t) => {
  const { f, build, join, verify } = putBack(t);
  f.write('q.cjs', 'by hand\n');
  build('repair', ['p/one.cjs'], 'repaired\n');
  join();
  assert.deepEqual(verify().data.unreported, ['q.cjs']);
});
```
