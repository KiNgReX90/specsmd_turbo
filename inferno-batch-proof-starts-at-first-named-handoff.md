# Handoff: verify-item --items starts its one proof at the baseline of the item named first, so an older item's early changes are in no review and no walk, and the proof still reads current

Row 0dz. Found on 2026-12-23 in the code of the tip `dd1abdc2`, whose `S/` equals the first host's installed scripts file for file, while row 0ah was read. Met on the first host's Delta the same day, in a proof of the session of `real-app-tests-wait-on-one-readiness-contract-and-live-on-the-cheapest-layer`. Reproduced on Delta with the flow's own fixture and the test below.

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of the tip.

## What is wrong

`verify-item --items a,b` takes items that were dispatched apart, each against its own record. It writes one proof for them all.

- `attribute` returns `since: attributed[0].since` (`S/run-attribute.cjs:232`), the first baseline of the item that was named first. Nothing compares it with the others.
- `verifyItem` reads the diff from there (`S/run-item-proof.cjs:430-435`). When a later named item began earlier, its changes before that commit are in neither `diff.paths` nor the hash.
- `proveItem` gets those paths (`:440-441`), so a journey the older item changed before that commit is not walked. `tests_changed` misses a line switched off there.
- `proofAtHead` compares the files changed since the same late start (`:155-158`), so the proof reads `current`.
- The item's first review takes its range and its paths from that proof (`S/run-review.cjs:152-157`), and its reviewer is told nothing.

A chain that one `dispatch-log` covers is not hit: it has one record, whose baseline is its oldest (`firstAttempt`, `S/run-dispatch.cjs:134-139`).

## Evidence

On Delta, `item-proofs/<intent>/rtc-the-inventory-cases-are-repaired.json`, finished 2026-12-23T00:47:11Z at head `3752569be`:

- Its `items` are the background watch repair, the inventory repair and a third item, in that order. Its `from` is `388e77b64`, the first baseline of the background watch repair (dispatch `09dc7cb1`, 2026-12-22 23:10:03Z).
- The inventory repair was first dispatched at 12:50:53Z that day, on `ae1c840e8` (`60c346ca`). Its landing commit `1a5743ec3` (19:25:34Z, 31 files, 990 lines added) lies before `388e77b64`.
- Inventory's whole diff at that head holds 37 files. The proof holds 22 of them, and for 19 of those 22 the part before `388e77b64` is outside the range. 15 files are missing, among them two journeys, `integration/firmware-sbom.test.mjs` and `integration/prepared-inventories.test.mjs`. The prove walked 13 paths and not these two.
- The proof failed for another reason (`real_app` exit 11), and the item has no review file yet. A clean proof would have gone to its reviewer as it was.

A survey of the proofs on Delta, Alpha and Omega on 2026-12-23 (453 proofs, 75 files of batch proofs) found no other proof whose start fits this. Three more begin after the first dispatch of every item they name. What set their start is not on record, since a proof names no dispatch and no `--since`. A proof is overwritten by the next one, so an earlier one of this kind leaves no trace there.

It cost no hours on record. The cost is in the proof.

## How to fix

The call writes one proof, so it starts where the first of its items did: the smallest `seq` of the first baselines, which the records of one tree hold in order.

The test is `S/run-item-proof-batch-start.test.cjs` below. Of its two cases the one that names the younger item first is red on the tip, and both are green with the change (Delta, 2026-12-23). The 12 test files that read `attribute`'s result ran there with it, 133 of 133 cases green.

Row 0ah's diff changes the same `attributed.push` line, so `git apply` refuses the second of the two. The merged line carries both fields: `since: result.since, seq: result.seq, changed: ...` and `siblings: result.siblings, between: result.between`. Both scripts were green with that line on Alpha on 2026-12-24.

What must not change: `attributed` keeps the order the items were named in, and each entry keeps its own `since`. Only the `since` of the whole call moves.

Row 0cc is built beside it. Its point 3 lets a current proof's `from` stand for the item's own start, which for a batch holds only once the proof starts no later than any of its items.

```diff
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-attribute.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-attribute.cjs
@@ -120,6 +120,7 @@
   for (const file of flagged) (owned(file) ? unreported : outside).push(file);
   return {
     since: own.before.head_sha,
+    seq: own.before.seq,
     head_sha: record.acceptedSnapshot.head_sha,
     dispatch_id: record.dispatchId,
     changed: own.claimed,
@@ -225,11 +226,13 @@
     if (open.length > 0 && result.unclaimed.some((file) => !ledger(file))) throw stillOpen(open[0]);
     for (const file of result.outside) if (!ledger(file)) outside.add(file);
     for (const file of result.unreported) if (!ledger(file)) unreported.add(file);
-    attributed.push({ items: ids, dispatch_id: result.dispatch_id, since: result.since, changed: result.changed, granted: grantedPaths(record),
+    attributed.push({ items: ids, dispatch_id: result.dispatch_id, since: result.since, seq: result.seq, changed: result.changed, granted: grantedPaths(record),
       siblings: result.siblings });
     lines.push(...siblingLines(tree, record, result.siblings));
   }
-  return { since: attributed[0].since, outside: [...outside].sort(), unreported: [...unreported].sort(), attributed, lines };
+  // The call writes one proof, so it starts where the first of its items did, whatever the order they are named in.
+  const first = attributed.reduce((left, right) => (right.seq < left.seq ? right : left));
+  return { since: first.since, outside: [...outside].sort(), unreported: [...unreported].sort(), attributed, lines };
 }
 
 module.exports = { attribute, openDispatches, verifyDispatch };
```

## Until it is built

- `verify-item --items` over items that were dispatched apart names them in the order of their first dispatch, the oldest first. The order stands in the dispatch log, `dispatch/<intent>.log` in the run's cache.
- Before an item's first review, `diff.from` in its proof is held to the item's own first dispatch. A later commit means the proof is taken again, in the right order.

## The reproduction

Save it as `run-item-proof-batch-start.test.cjs` in `S/` of the build to test, and run `node --test --test-reporter=tap run-item-proof-batch-start.test.cjs` there, a few seconds.

```js
'use strict';

// verify-item --items over items that were dispatched apart: the one proof it writes starts at the
// oldest first baseline among them, whatever the order they are named in, so each item's first
// review reads its whole diff.

const assert = require('node:assert/strict');
const test = require('node:test');

const { fixture } = require('./run-attribution-fixture.cjs');
const { proofAtHead } = require('./run-item-proof.cjs');

for (const order of ['a,b', 'b,a']) {
  test(`the proof of ${order}, dispatched apart, holds the change of the older item`, (t) => {
    const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs'] });
    const before = process.env.XDG_CACHE_HOME;
    process.env.XDG_CACHE_HOME = f.cache;
    t.after(() => { if (before === undefined) delete process.env.XDG_CACHE_HOME; else process.env.XDG_CACHE_HOME = before; });
    for (const item of ['a', 'b']) {
      const id = f.start('--item', item);
      f.write(`${item}.cjs`, `${item}\n`);
      f.accepted(id, [`${item}.cjs`]);
      f.land(`${item}.cjs`);
    }
    const result = f.verify('--items', order);
    assert.equal(result.code, 0, result.out);
    const proof = proofAtHead(f.root, 'alpha', 'a');
    assert.equal(proof.state, 'current');
    assert.deepEqual(proof.paths, ['a.cjs']);
    assert.match(f.git('diff', '--name-only', proof.from, 'HEAD'), /^a\.cjs$/m);
  });
}
```
