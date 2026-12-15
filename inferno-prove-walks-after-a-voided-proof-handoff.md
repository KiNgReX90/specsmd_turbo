# Handoff: verify-item walks the whole real-app prove after its own ownership check has already failed the proof, and the verify-item after the fix walks it again at the same head

Row 0cz. Met on the first host by the Alpha session of intent `the-inventory-wears-signal-arc` on 2026-12-09 and 2026-12-10, on the build at `e16eb920` (0.1.85), whose `S/run-item-proof.cjs`, `S/run-real-app-prove.cjs`, `S/run-dispatch.cjs` and `S/run-grant.cjs` the tip holds unchanged. Reproduced on Alpha on 2026-12-10 with the test below.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

## What is wrong

1. **The cheap half fails the proof, and the prove runs anyway.** `verify-item` sets `failed` as soon as a path lies outside the item's ownership (`S/run-item-proof.cjs:376`). It goes on to the item checks and then to `proveItem` over the diff's journeys (`:440-443`), whatever `failed` holds. The proof is written with `passed: false` beside a passed `real_app` record. On a host whose prove walks for an hour, that hour holds the host's prove lock for a proof that was void before the prove began.
2. **The fix of an outside path changes no byte, and the prove walks again.** An item's own outside path is cleared by a grant: a `dispatch-log` no builder takes, `grant`, `accept-dispatch`, and verify-item again (row 0bm's line, row 0cw's point 4). The head and the journeys stay as they were, and that verify-item walks the same prove a second time.
3. **The accept knew first.** `acceptDispatch` (`S/run-dispatch.cjs:216-241`) holds the paths the builder reported and the dispatch's ownership (`effective`) while the dispatch still runs, the one moment a grant may go on it (`S/run-grant.cjs:13-15`, `grantable` at `:82-101`). It accepts a reported path outside that ownership in silence, so the first reader that names it is verify-item, after the prove.
4. **The builder texts make such paths on purpose.** The Ownership policy allows a small out-of-ownership edit named in `notes` (`agents/builder-escalate/agent.md:77`, the same in the other two builders), and the line-cap rule splits a file into a new one no plan listed (`:60`).

## Evidence

- **The session's FLOW line**, its outbox #12 relayed through Delta's outbox line 682, 2026-12-10 00:30Z, verbatim: "FLOW: verify-item computes 'outside ownership.editable' before real_app.prove but still runs the whole prove, and the grant route then owes a second verify-item that walks the same journeys again at the same head. Seen now: verify5 on 777b21b40 passed the prove in 4027 s and failed only on a new module the escalate builder made (src/lib/sbom/correction-address.svelte.ts); the grant route's verify6 repeats about 67 minutes of Delta lock. Fix in run-item-proof.cjs: refuse on an outside path before proveItem, or let a verify-item at an unchanged head and journey list carry the passed real_app record. I run the delta reviews beside verify6, so no wall time is lost here."
- **The run.** Item `inv-a-component-is-one-row-of-two-lines-that-opens-it`, commit `777b21b40` (2026-12-09 23:21Z), whose five paths include the new `src/lib/sbom/correction-address.svelte.ts`. Its verify-item ran from 23:22:02Z to 00:29Z, 4033 s, and printed `outside inv-a-component-is-one-row-of-two-lines-that-opens-it ownership.editable: src/lib/sbom/correction-address.svelte.ts`, then `PASS 4027s real_app.prove DF_GATE_LANE=smoke node scripts/real-app-lane.mjs --base main --changed over 7 journey files`, and exited 2. The verify-item after the grant started at 00:30:26Z on the same head.
- **The same shape before.** The same session, 2026-12-09 13:48Z to 15:58Z: item `inv-the-head-names-the-release-and-what-can-be-checked` walked a 7832 s prove that passed on a proof one outside path had already failed (row 0cw's 2026-12-09 meeting). On Delta, 2026-12-08: a `--since` proof that read six grants as outside walked a 396 s prove (row 0cw's evidence). On Delta, 2026-12-07: a proof that two guards had failed walked a 1157 s prove (row 0cv's evidence).
- **Reproduced** on Alpha on 2026-12-10 against a copy of the installed `S/`, on the fixture of `S/run-real-app-prove.test.cjs`. The test passes on `e16eb920` and pins the defect: the prove ran on a proof the ownership check had failed. Take lines 1 to 78 of that file and append:

```js
// Row 0cz on e16eb920: the ownership check has already failed the proof, and the prove walks anyway.
test('an outside path fails the proof, and verify-item still walks the prove', (t) => {
  const f = setup(t, HOST);
  configure(f, `${HOST}${PATHS}  ${f.prove(0)}`);
  work(f, { ...JOURNEY, 'b-new.cjs': 'module.exports = 1;\n' }, { land: false });
  const result = f.verify('a');
  assert.equal(result.code, 2, result.out);
  assert.deepEqual(result.data.outside, ['b-new.cjs']);
  // The fix asserts null here: no prove walks on a proof its cheap half voided.
  assert.equal(f.ran(), 'integration/a.journey.mjs\n');
  assert.equal(readItemProof(f.root, 'alpha', 'a').passed, false);
});
```

- **A grant before the accept leaves verify-item clean**, on the same build with `S/run-attribution-fixture.cjs`: a builder's new file granted on the running dispatch, then accepted with it, gives `outside: []` and exit 0, and the same file accepted without the grant reads outside.

- **Met again on Omega, 2026-12-15.** Intent `real-app-tests-wait-on-one-readiness-contract-and-live-on-the-cheapest-layer`, build `915c1677`. The document item's attempt `c40ee3a6` (seq 35 to 40) was granted `src/lib/product/LookupFact.svelte` and `src/lib/wizard/AnswerField.svelte`, and its accept took their tests `src/lib/product/lookup-fact-size.test.ts` and `src/lib/wizard/answer-field-size.test.ts` too, never granted, in silence. No reader named them until two sibling verify-items refused at 04:23:45Z and 04:43Z (row 0cw's 2026-12-15 meeting). With point 2 the accept would have printed both grants while one could still go on. The item's own verify-item would name both outside only after its whole prove; the licence item's last prove there walked 5872 s.

## Hours

About 3.7 h of the host's prove lock in three days on proofs their cheap half had already voided: 7832 s, 4027 s, 396 s and 1157 s, 13,412 s in all. Each of those proves had to walk again once the cheap half passed, unless the item landed on its failed proof (row 0by, point 4). The Delta lock serves every session of the host, so a voided prove delays the next session's prove by its length. The session that met it lost no wall time of its own, since its delta reviews ran beside the second prove.

## How to fix

1. **verify-item proves only a proof its cheap half passed.** In `S/run-item-proof.cjs`, when `failed` holds once the ownership check, the item checks and the switched-off read have run (`:376` to `:438`), skip `proveItem` (`:440`) and print `SKIP real_app.prove (the proof failed before it: <outside paths or the failed check>)`. The proof holds no `real_app` record, so `proofAtHead` reads it stale for a journey item and the next verify-item walks the prove once. The outside line names the grant calls for each path (row 0cw's point 4).
2. **accept-dispatch names an outside path while a grant may still go on.** In `acceptDispatch` (`S/run-dispatch.cjs:216-241`), a reported path the dispatch's effective ownership lacks, a ledger path excepted (row 0cw, point 2), refuses the accept. The refusal prints `grant <dispatch_id> --path <file>` for each such path and then the same accept call. The orchestrator text's accept line (`agents/orchestrator/agent.md:66`) says that the builder's out-of-ownership edits named in `notes` are granted before the accept. Then a builder's new file never reaches verify-item as outside, and no grant route follows.
3. **Not proposed: carrying a passed record.** A verify-item at the same clean head, over the same journeys and the same prove command, could carry the last proof's passed `real_app` record instead of walking again. That holds only while not one byte the prove read has changed, and it is a proof change. With points 1 and 2 no prove walks twice at one head, so it buys nothing more.

Tests: the test above, with its last assertions changed to `f.ran()` equal to `null` and the output matching `SKIP real_app.prove`, goes into `S/run-real-app-prove.test.cjs`. One more case runs the grant route after it and asserts one prove in `ran.txt`. In `S/run-dispatch.test.cjs`, an accept that reports a path outside the dispatch's ownership exits with `DISPATCH_PROOF` and prints the grant call. The grant it prints, run as printed, followed by the same accept, ends in exit 0. A ledger path reported beside it stays outside the refusal.

## Which part is the flow and which the host

All of it is the flow's. The host's prove lane and its lock stay as they are.

## Until it is built

Before `accept-dispatch`, the session compares the builder's `changed_files` with the dispatch's ownership. It runs `grant <dispatch_id> --path <file>` on the still-running dispatch for each path outside it, before the accept, so verify-item walks the prove once. A path found only by verify-item takes the grant route, and its second prove runs beside the delta reviews.
