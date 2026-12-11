# Handoff: review --item walks an item's whole signed lineage once for every path of a batch proof, so after a join one print takes five minutes

Row 0cq. Met on the first host on 2026-12-03 from 17:50Z by the Omega session of `every-rules-watch-finding-is-resolved-by-its-kind-and-the-rules-are-re-verified-and-published-every-28-days`, on the build at `a8873ebb`, right after the join that cleared row 0cp's refusal. Read there in the session's transcript and the run's signed records, both read only. Profiled on Alpha over a scratch clone of the run's branch and a re-signed copy of its cache, and reproduced on Alpha with the flow's own fixture on the tip `8b1b5eef`, whose `S/` equals the host's installed scripts (`diff -rq` against a `git archive` of the tip's `S/` is empty).

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of the tip.

## What is wrong

`proofAtHead` (`S/run-item-proof.cjs:137-163`) reads a proven item's files through `files` (`:153`), and each call runs `dispatchClaims` (`S/run-review-span.cjs:65-79`) again. `dispatchClaims` reads the current records and walks the item's whole signed lineage through `dispatch.lineage` (`S/run-dispatch.cjs:113-127`), and it validates every record it meets: the record (5.5 MB on the host, with two snapshots of about 15,000 files), `stable()`, its HMAC, and `key()`, which reads the key and runs git once a record. `:154` calls `files` once per item of the proof. `:161` calls it once per path of the proof whenever the proof holds more than one item, to keep the paths the printed item owns. So one print over a batch proof walks the lineage once from `S/run-review.cjs:298`, once per item and once per path.

An item that was never joined has a lineage of a few records, and the walks cost nothing anyone sees. After a join, each item's lineage is the intent's whole history, and every walk validates all of it.

## Evidence

On Omega (`ruben@100.71.50.51`, an i7-1185G7), 2026-12-03, from the session's transcript and the files each print wrote last, times UTC:

- 17:47Z: one `dispatch-log` over the intent's nine items joined them, so each item's lineage holds 39 records.
- 17:49:51Z: `verify-item --items` over three items wrote one batch proof: 3 items, 58 paths. Each print over it walks the lineage 1 + 3 + 58 = 62 times.
- The `review --item` prints: run-lands from 17:50:46 to 17:55:46, killed by the session's `timeout 300`; missed-day from 17:55:46 to 18:00:45, 299 s; cadence from 18:00:45 to 18:04:55, 250 s; run-lands again from 18:06:06 to 18:11:09, 303 s. None printed a line before its end. The session's "seconds for missed-day" was a misreading: its line landed two seconds before its tool call's own 600 s limit.
- At 15:24Z, before the batch proof and the join, the run-lands print took 6 s over a single-item proof (`verify-item` without `--items` at 15:23:46Z) and a lineage of 26 records: 2 walks.

On Alpha (an i7-7700HQ), 2026-12-03, a scratch clone of the run's branch at `9012b9c70` with a re-signed copy of the run's cache, times UTC:

- missed-day took 501.8 s under `--cpu-prof` (18:18:25Z to 18:26:47Z). Of it, 436 s are `dispatchClaims` called from `:161`, 22 s from `:154` and 7 s from `S/run-review.cjs:298`.
- run-lands took 480.8 s and cadence 491.9 s, 62 walks each, 58 of them from `:161`.
- With the change below the three took 33.3 s, 33.8 s and 32.9 s (18:36:22Z to 18:38:02Z), 4 walks each. The printed text is byte-equal but for the script's path.

The cost on the host: 1,152 s on the intent's critical path for the four prints from 17:50Z to 18:11Z, one round of three and the rerun of the print the timeout killed. Each later round of three costs about 15 min when its prints run one after another, and about 5 min when they run at once, an expectation from these four. With the change, about half a minute a print on Alpha.

## How to fix

1. **Each item's files once.** `proofAtHead` keeps what `files` computed for each id, so `:154` and `:161` reuse it. The change below does this in two lines: a print goes from 62 walks to 4, and from 481 s to 33 s on Alpha.
2. **Then one walk.** `dispatch.lineage` keeps each record it validated by `dispatchId` for the life of the process and reads `key()` once, or the review hands `proofAtHead` the claims it already read. That takes the 4 walks to 1.

The test is `S/run-item-proof-walks.test.cjs`, the reproduction below. It makes a batch proof over `--items a,b` with 40 paths, counts the calls of `dispatch.lineage`, and allows at most 2. On the tip it fails with 42 walks. With the change it passes, and the files `run-item-proof*.test.cjs` stay green, 21 of 21 tests with this one. A second test for point 2 counts the record validations of one print and allows each record once.

The change for point 1, proven in a copy of the tip's `S/` on Alpha (2026-12-03), applies with `git apply` from the repository root:

```diff
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-item-proof.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-item-proof.cjs
@@ -150,7 +150,8 @@
   const stale = { state: 'stale', file, items };
   if (!lib.git(tree, ['rev-parse', '--verify', '--quiet', `${from}^{commit}`], { tolerate: true })) return stale;
   // Each item's files as its review reads them: its spec's, and every path a dispatch of it claimed or was granted.
-  const files = (id) => [...editable(id), ...dispatchClaims(tree, intent, id)];
+  const known = new Map();
+  const files = (id) => known.get(id) || known.set(id, [...editable(id), ...dispatchClaims(tree, intent, id)]).get(id);
   const owned = items.flatMap(files);
   const changed = lib.gitLines(tree, ['diff', '--name-only', '--no-renames', from, 'HEAD'], { tolerate: true })
     .filter((entry) => !inLedger(entry) && lib.ownedBy(entry, owned, tree));
```

## Until it is built

- The prints of one round run at once. The path that prints an owed review takes no lock, and each print writes its own item's notes (`review-lenses`, `review-paths`, `review-none`) besides the same owner stamp and run config. A print took about 1 GB on the host. A round then takes as long as its longest print.
- An item verified alone (`verify-item <id>`, without `--items`) gets a proof of its own, which `:161` never filters, so its print walks the lineage twice: 6 s on the host at 15:24Z. That costs one `verify-item` for each item.

## The reproduction

Save it as `run-item-proof-walks.test.cjs` in `S/` of the build to test, and run `node --test --test-reporter=tap run-item-proof-walks.test.cjs` there, a few seconds. On the tip it fails with `proofAtHead walked the lineage 42 times for 2 items and 40 paths`.

```js
'use strict';

// proofAtHead reads each proven item's files once: a batch proof over many paths walks the
// signed lineage of each item once, never once per path. After a join every walk reads every
// attempt of the intent, so a walk per path made one review print take minutes on the host.

const assert = require('node:assert/strict');
const test = require('node:test');

const { fixture } = require('./run-attribution-fixture.cjs');
const dispatch = require('./run-dispatch.cjs');
const { proofAtHead } = require('./run-item-proof.cjs');

const PATHS = 20;
const files = (id) => Array.from({ length: PATHS }, (_, n) => `${id}/f${n}.cjs`);
const ITEMS = { a: { editable: ['a/'], check: 'node -e "0"' }, b: { editable: ['b/'], check: 'node -e "0"' } };

test('a batch proof over many paths walks each item\'s lineage once, whatever its path count', (t) => {
  const f = fixture(t, ITEMS);
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  t.after(() => { if (before === undefined) delete process.env.XDG_CACHE_HOME; else process.env.XDG_CACHE_HOME = before; });
  const chain = f.start('--items', 'a,b');
  const written = [...files('a'), ...files('b')];
  for (const file of written) f.write(file, 'module.exports = 1;\n');
  f.accepted(chain, written);
  assert.equal(f.verify('--items', 'a,b').code, 0);
  f.land(...written);

  const walk = dispatch.lineage;
  let walks = 0;
  dispatch.lineage = (...args) => { walks += 1; return walk(...args); };
  t.after(() => { dispatch.lineage = walk; });
  const proof = proofAtHead(f.root, 'alpha', 'a');
  assert.equal(proof.state, 'current');
  assert.equal(proof.paths.length, PATHS);
  assert.ok(walks <= 2, `proofAtHead walked the lineage ${walks} times for 2 items and ${2 * PATHS} paths`);
});
```
