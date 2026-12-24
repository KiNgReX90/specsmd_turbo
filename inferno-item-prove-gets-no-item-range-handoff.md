# Handoff: verify-item hands `real_app.prove` the tree and the item's journey files but not where the item's work starts, so a host lane that narrows by a range can only take the branch's, and each item's prove walks the earlier items' cases and mutants again

Row 0bq. Read on the first host on 2026-11-25 from a running prove on Delta, on the build at `a8873ebb`. The tip holds the same `src/`.

## What is wrong

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

1. **The prove gets two names.** `proveItem` runs the host's `real_app.prove` with `INFERNO_TREE` and `INFERNO_JOURNEYS` alone (`S/run-real-app-prove.cjs:64`). `INFERNO_JOURNEYS` lists the journey files the item's diff touched, as whole files.
2. **The item's own range is not among them.** verify-item knows where the item's work starts: the baseline of its dispatch, which `verifyDispatch` returns as `since` (`S/run-attribute.cjs:86-133`), or the `--since` it was given. A host command that walks only the cases and mutants changed in a range cannot ask for that range, so it takes the branch's.
3. **So the cost grows with the item's place in the intent.** The prove of item n walks every case block, red-first test and can-fail mutant that the items before it changed in the same journey file, and each of those was already proven at its own item.

## Evidence

- The first host's prove: `DF_GATE_LANE=smoke node scripts/real-app-lane.mjs --base main --changed`, the `real_app.prove` of its `.specs-inferno/config.yaml`. `--changed` reads the range from main.
- Delta, intent `the-checklist-wears-chapter-arcs`, item 2 `cca-the-checklist-stands-in-products-frame`. Its prove log is `~/.cache/specsmd-inferno/Skoft_CRA/inferno-intent/the-checklist-wears-chapter-arcs-20261124T113918Z/real-app-cca-the-checklist-stands-in-products-frame-20261125T014615Z.log`, started 2026-11-25T01:46:15Z. Its journeys file lists `integration/TEST-CASES.md` and `integration/checklist.test.mjs`. By about 03:42Z it had walked `integration/checklist.test.mjs` whole four times (four `TC-071` lines in 1790 lines). The later walks show reds on TC-064, TC-067, TC-069 and TC-237, as a mutant walk does, and the log shows two machine-lock yields between walks.
- The branch holds item 1's can-fail patches (`integration/can-fail/TC-064.patch`, `TC-065`, `TC-066`, `TC-067` and `TC-069`), which a range from main reaches at every later item of the intent. An oracle of the first host counted them as item 1's five mutants walked again for item 2. It put the repeated proving over the group of signal-arc intents at about 9 to 14 hours.

### Met again on Delta (added 2026-12-10)

- Intent `documents-wears-signal-arc`, build `e16eb920`, item 13 of 13, `dsa-the-docs-say-documents-wears-signal-arc`. Its journeys file listed `integration/TEST-CASES.md` alone. Its own commit `8c918884a` changed one case block there, TC-158, whose journey is `integration/smallest-window.test.mjs`. Between main's merge base `13c3f2134` and that commit's parent, the intent's earlier items had changed nine other blocks: TC-079, TC-080, TC-082, TC-084, TC-141, TC-203, TC-286, TC-345 and TC-364. Each block was compared line by line at the three commits, on Delta on 2026-12-10 after 21:00Z.
- Each of the item's two proves walked five journeys. The lane's own line read `5 journey(s) on the branch, 5 on base 13c3f21, 10 red first, 0 carried, 0 exempt, 2 not walked, 0 pressed again` both times, at `2780s` from 19:05Z and at `2091s` from 20:05Z. The verdicts of the first run (`~/.cache/dossierforge/lane-evidence/smoke/inferno-intent-documents-wears-signal-arc-20261209T034915Z-changed/2026-12-10T19-05-12.620Z/verdicts.json` on Delta) reach each journey by red-first entries. TC-158 reached `smallest-window.test.mjs`, walked in 208 s. The earlier items' blocks reached the other four: `dossier-preview.test.mjs` (TC-082, 589 s), `dossier-seal.test.mjs` (TC-080, 499 s), `dossier.test.mjs` (TC-079, TC-080, TC-084, TC-345 and TC-364, 273 s) and `rule-updates.test.mjs` (TC-286, 498 s). Each of those cases was proven at its own item. The second run's verdicts list the same five journeys, green.
- So 1859 s of the first run's 2067 s of walk lines went to the earlier items' cases, and the second run walked them again. With the item's start as `INFERNO_SINCE` and the host's lane reading it, each prove walks one journey. The two proves took 2785 s and 2192 s by their logs under Delta's one lane lock. That the second prove ran at all is row 0by, met again the same day and written in its handoff.

## How to fix

1. **Hand the item's range.** `proveItem` also sets `INFERNO_SINCE`: the commit the item's verify-item proves from, which is its dispatch baseline, or `--since`. It sits beside `INFERNO_TREE` and `INFERNO_JOURNEYS`. The header comment and the key's documentation say that a prove may narrow its cases, red-first tests and mutants to what changed since that commit. The gate's lanes keep walking whole.
2. **The test.** Beside `S/run-real-app-prove.test.cjs`: a `real_app.prove` that writes its environment to a file sees `INFERNO_SINCE` equal to the item's dispatch baseline, and equal to `<ref>` under `verify-item --since <ref>`.
3. **Where the value comes from.** `verifyItem` holds it as `from` (`S/run-item-proof.cjs:430`), the resolved commit of `since`. It goes to `proveItem` as one more argument, since the function gets only the paths today (`:440-441`). Without a readable baseline the variable is not set, and a host command that misses it walks the branch's range as it does now.
4. **The documentation has two places.** `src/flows/inferno/agents/orchestrator/config.example.yaml:103` and `src/flows/inferno/codex/skills/specsmd-inferno-config/references/procedure.md:93`, beside `INFERNO_JOURNEYS`.

**What must not change.** The journeys file, the proof's `real_app` record and what `owedProof` asks stay as they are. The flow itself narrows nothing.

**Neighbours.** Row 0dz makes `since` of a batch the earliest baseline of its items. Without it a batch would hand the first named item's baseline and a narrowed walk would miss the older item's cases, so row 0dz comes first.

## Open choice

A later item's code may break an earlier item's case. Today that later item's prove may find it first, because it walks the branch's range. On a host that narrows its walk to `INFERNO_SINCE`, only the gate's lanes find it, since they walk whole. Is that trade wanted?

Advice: build the variable, and leave the narrowing to the host. The flow's own proofs do not change by it. The builder of this row needs no answer first. The host decides before its lane reads the variable.

## Which part is the flow and which the host

The variable is the flow's part. Narrowing the walk to it is the host's: its lane (`scripts/real-app-lane.mjs --changed`, planned in `scripts/integration-lane-plan.mjs`) reads the range, and the first host's test-manager owns that change. None of the host's part is for this row's builder.

## Until it is built

The prove cannot learn the item's baseline today. On the first host, each item prove walks the branch's range, and the host plans that cost per item.
