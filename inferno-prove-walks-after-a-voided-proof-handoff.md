# Handoff: verify-item walks the whole real-app prove after its own ownership check has already failed the proof, and the verify-item after the fix walks it again at the same head

Row 0cz. Met on the first host by the Alpha session of intent `the-inventory-wears-signal-arc` on 2026-12-09 and 2026-12-10, on the build at `e16eb920` (0.1.85), whose `S/run-item-proof.cjs`, `S/run-real-app-prove.cjs`, `S/run-dispatch.cjs` and `S/run-grant.cjs` the tip holds unchanged. Reproduced on Alpha on 2026-12-10 with the test below. Counted again on 2026-12-22 over fifteen days of the host's run logs, on the build at `915c1677`, whose `S/run-item-proof.cjs:376` and `:440` the tip `4ad48140` holds unchanged. That count and a trial changed fix point 1: a stop on every failed proof would hold items for good.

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
- **The silent accept left a gap nobody can clear.** On Delta on 2026-12-22 at 19:22:14Z the session of `real-app-tests-wait-on-one-readiness-contract-and-live-on-the-cheapest-layer` ran `accept-dispatch` with 31 files to see which of them needed a grant. Ten lay outside the ownership, and the accept took them. To sign them again it put the files back between two dispatches, and a day later that put-back stood outside for every older item (row 0ah's seventh host intent). Point 2 would have refused that accept with the ten grant calls.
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

**Counted from 2026-12-07 to 2026-12-22.** Every run log with a `real_app.prove` line under `~/dev/intent-mail/sessions` on Delta and Alpha, read on 2026-12-22 about 15:35Z with `inferno-manager/void-proves-20261222/voids.py`. Omega's logs were not read. 56 of 188 proves walked on a proof the cheap half had already failed. The seconds are the clock's, waits for the host's machine lock included.

| What had failed the proof before the prove | Proves | On the clock |
| --- | --- | --- |
| A path outside the item's signed dispatch | 16 | 48,670 s, 13.5 h |
| A path outside, read under `--since` | 18 | 92,056 s, 25.6 h |
| A switched-off line alone | 22 | 44,229 s, 12.3 h |
| An item check | 0 | |

- The host's flow evaluation counts what was lost for certain: in 7 cases the same item walked again within 1.5 h with nothing red before it, 4.6 h for the second walks (`tech-lead/flow-eval-20261222/findings/rework.md`, F4). In the other cases the tree changed first and owed its walk anyway, so there the verdict came late and no walk was wasted for certain. The 16 red runs in its later finding are the week of 2026-12-15 to 12-22 alone (`not-followed-not-rung.md`, row 5).
- Three of the 16 signed ones also held a switched-off line, all on one Motion item whose spec asks for its guards (row 0cv).

**A stop on every failed proof holds an item for good, tried on 2026-12-22** on an export of the tip on Alpha:

- Under `--since` the outside line names the item's own grants and every file a fold brought in, and no grant clears it there (row 0bm, point 3). With a stop on any outside path such an item gets a proof without a prove, and its review refuses: "verify-item owed for a before its review: its proof <file> holds no run of real_app.prove over integration/a.journey.mjs". The next verify-item ends the same way.
- A stop on a switched-off line does the same to an item whose spec asks for a machine guard, until row 0cv is built. Today such an item walks, and its review goes out on a proof that reads `passed: false`.
- A stop on a path outside the signed dispatch passes all three cases below, and one prove walks after the grant.
- With that change `run-real-app-prove*.test.cjs`, `run-item-proof*.test.cjs` and `run-review-proof*.test.cjs` are green, 41 of 41 with the new cases.

## Hours

About 4.6 h of second walks from 2026-12-07 to 12-22, the host's evaluation, inside 13.5 h of proves on a path outside a signed dispatch and the `--since` walks beside them (the count above). The first three days alone: about 3.7 h of the host's prove lock on proofs their cheap half had already voided: 7832 s, 4027 s, 396 s and 1157 s, 13,412 s in all. Each of those proves had to walk again once the cheap half passed, unless the item landed on its failed proof (row 0by, point 4). The Delta lock serves every session of the host, so a voided prove delays the next session's prove by its length. The session that met it lost no wall time of its own, since its delta reviews ran beside the second prove.

## How to fix

1. **verify-item walks no prove over a path outside the signed dispatch.** In `S/run-item-proof.cjs`, when the ownership was read from signed dispatches (`attribution` holds, `:366-371`) and a path that one of the item's dispatches claimed lies outside it, or an item check failed, skip `proveItem` (`:440`). Print `SKIP real_app.prove: <paths> lies outside the item's dispatch, so this proof is red whatever the prove says`, and only where the prove would have walked. The proof holds no `real_app` record, so `proofAtHead` reads it stale for a journey item, and the verify-item after the grant walks the prove once. The outside line names the grant calls for each path (row 0cw's point 4).
   - **No stop under `--since`**, until row 0bm's fix has it take the item's grants and the base's fold.
   - **No stop on a path no dispatch claims.** Such a path is outside too, and no grant clears it (row 0ah), so a stop would leave a journey item without a prove, and so without a review, for good. On Delta on 2026-12-23 three groups of one session read 33 or 34 such paths, and their proofs must still walk. The first form of this point stopped on every path outside. The fourth case below is red on that form.
   - **No stop on a switched-off line**, until row 0cv's fix tells a guard from a mute. The line is still printed before the prove and still fails the proof.
2. **accept-dispatch names an outside path while a grant may still go on.** In `acceptDispatch` (`S/run-dispatch.cjs:216-241`), a reported path the dispatch's effective ownership lacks, a ledger path excepted (row 0cw, point 2), refuses the accept. The check is a door: `acceptDispatch` of `S/run-intents.cjs` passes it in, the function of `S/run-dispatch.cjs` does not run it on its own, and row 0av's point 1 uses the same door. The refusal prints `grant <dispatch_id> --path <file>` for each such path and then the same accept call. The orchestrator text's accept line (`agents/orchestrator/agent.md:66`) says that the builder's out-of-ownership edits named in `notes` are granted before the accept. Then a builder's new file never reaches verify-item as outside, and no grant route follows.
   - **When the grant itself is refused.** Another item may own the path or have changed it beside this dispatch. The grant then says so. The accept's refusal names the two ways on: the joined chain the grant prints, or the edit taken back.
   - **Tried on Alpha on 2026-12-24** in a copy of the tip's `S/`: a reported path outside the ownership is refused until it is granted, and a ledger path is free.
3. **Not proposed: carrying a passed record.** A verify-item at the same clean head, over the same journeys and the same prove command, could carry the last proof's passed `real_app` record instead of walking again. That holds only while not one byte the prove read has changed, and it is a proof change. With points 1 and 2 no prove walks twice at one head, so it buys nothing more.

Tests: the four cases below go into `S/run-real-app-prove.test.cjs`, on its lines 1 to 78, in place of the test above. In `S/run-dispatch.test.cjs`, an accept that reports a path outside the dispatch's ownership exits with `DISPATCH_PROOF` and prints the grant call. The grant it prints, run as printed, followed by the same accept, ends in exit 0. A ledger path reported beside it stays outside the refusal.

These existing cases report a path outside the ownership through the accept, as read and not run. They take the accept past the door with the fixture's `acceptedPast` (row 0av): `S/run-attribution.test.cjs:130`, `S/run-peers-after.test.cjs:108`, `S/run-peers-joined.test.cjs:137` and `:154`, `S/run-grant.test.cjs:61`, `S/run-item-proof-move.test.cjs:86` and `:97`, and the scripts of row 0cw.

The change of point 1 as it ran, the ownership half alone. It prints its line on every host, which the builder narrows to a diff that holds a journey:

```diff
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-item-proof.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-item-proof.cjs
@@ -437,8 +437,12 @@
   if (switchedOff.length > 0) failed = true;
   for (const entry of switchedOff) out.push(`switched off: ${entry.file}:${entry.line}: ${entry.text}`);
   // On a host with real_app.prove the journeys the diff changed run here, and a red fails the item.
-  const realApp = proveItem(tree, config, options.config || path.join(lib.SPECS_DIR, 'config.yaml'),
+  // A path a dispatch of the items claimed outside its ownership voids the proof whatever the prove says, and a grant
+  // clears it. No grant clears a path nobody claims, nor what --since names, and a switched-off line may be a guard.
+  const stop = outside.some((file) => attributed.some((entry) => (entry.changed || []).includes(file)));
+  const realApp = stop ? null : proveItem(tree, config, options.config || path.join(lib.SPECS_DIR, 'config.yaml'),
     read.diff ? read.diff.paths : [], items[0].id, (output) => ({ counts: parseCounts(output), tail: tailLines(output) }));
+  if (stop) out.push(`SKIP real_app.prove: ${outside.slice(0, 3).join(', ')} lies outside the item's dispatch, so this proof is red whatever the prove says`);
   if (realApp) out.push(...realApp.out);
   if (realApp && realApp.record && realApp.record.exit !== 0) failed = true;
   const proof = {
```

The four cases. On the tip the first is red and the other three are green. With the change all four are green (Delta, 2026-12-23):

```js
test('a path outside the signed dispatch stops the prove, and one prove walks after its grant', (t) => {
  const f = setup(t, HOST);
  configure(f, `${HOST}${PATHS}  ${f.prove(0)}`);
  work(f, { ...JOURNEY, 'b-new.cjs': 'module.exports = 1;\n' }, { land: false });
  const first = f.verify('a');
  assert.equal(first.code, 2, first.out);
  assert.deepEqual(first.data.outside, ['b-new.cjs']);
  assert.equal(f.ran(), null, 'no prove walks on a proof its ownership check voided');
  assert.match(f.human('verify-item', 'a', '--tree', f.root).out, /^SKIP real_app\.prove: b-new\.cjs lies outside/m);
  const route = f.start('--item', 'a');
  const granted = f.call('grant', route, '--path', 'b-new.cjs', '--tree', f.root);
  assert.equal(granted.code, 0, granted.out);
  f.accepted(route, []);
  const second = f.verify('a');
  assert.equal(second.code, 0, second.out);
  assert.equal(f.ran(), 'integration/a.journey.mjs\n', 'one prove');
});

test('under --since a grant reads outside, so the prove walks and the review goes out on that proof', (t) => {
  const f = setup(t, HOST);
  configure(f, `${HOST}${PATHS}  ${f.prove(0)}`);
  const base = f.git('rev-parse', 'HEAD').toString().trim();
  const one = f.start('--item', 'a');
  const files = { ...JOURNEY, 'b-new.cjs': 'module.exports = 1;\n' };
  for (const [file, body] of Object.entries(files)) f.write(file, body);
  assert.equal(f.call('grant', one, '--path', 'b-new.cjs', '--tree', f.root).code, 0);
  f.accepted(one, Object.keys(files));
  f.land(...Object.keys(files));
  const result = f.verify('a', '--since', base);
  assert.equal(result.code, 2, result.out);
  assert.deepEqual(result.data.outside, ['b-new.cjs']);
  const printed = review(f);
  assert.doesNotMatch(printed.out, /verify-item owed/, printed.out);
  assert.match(printed.out, /review owed for a/);
  assert.equal(f.ran(), 'integration/a.journey.mjs\n');
});

test('a switched-off line alone does not stop the prove', (t) => {
  const f = setup(t, HOST);
  configure(f, `${HOST}${PATHS}  ${f.prove(0)}`);
  work(f, { 'integration/a.test.mjs': "test('needs a display', { skip: await noDisplay() }, async () => {});\n" });
  const result = f.verify('a');
  assert.equal(result.code, 2, result.out);
  assert.equal(result.data.tests_changed.switched_off.length, 1);
  assert.equal(f.ran(), 'integration/a.test.mjs\n');
});

test('a path no dispatch claims does not stop the prove, since no grant clears it', (t) => {
  const f = setup(t, HOST);
  configure(f, `${HOST}${PATHS}  ${f.prove(0)}`);
  work(f, JOURNEY);
  f.write('other.cjs', 'by hand\n');
  f.land('other.cjs');
  const result = f.verify('a');
  assert.equal(result.code, 2, result.out);
  assert.deepEqual(result.data.outside, ['other.cjs']);
  assert.equal(f.ran(), 'integration/a.journey.mjs\n');
  assert.match(review(f).out, /review owed for a/);
});
```

**Neighbours.**

- Row 0av's point 1 and row 0cw's point 2 change the same accept. The three go in one work item, after row 0cn.
- Row 0bz changes what a red real-app run prints, on the lines right below point 1's. Build this row first.
- Row 0dv changes `claimed` a few lines above. The two diffs apply in either order. Its first reproduction needs one more line with point 1, which its file gives.
- The stop under `--since` waits for row 0bm, and the stop on a switched-off line for row 0cv.

**Does any check run on less.** No. Point 1 leaves out only a prove whose proof is red already, and the review of a journey item still asks for a proof that holds a prove.

## Which part is the flow and which the host

All of it is the flow's. The host's prove lane and its lock stay as they are.

## Until it is built

Before `accept-dispatch`, the session compares the builder's `changed_files` with the dispatch's ownership. It runs `grant <dispatch_id> --path <file>` on the still-running dispatch for each path outside it, before the accept, so verify-item walks the prove once. A path found only by verify-item takes the grant route, and its second prove runs beside the delta reviews.
