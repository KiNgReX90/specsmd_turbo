# Handoff: review --item walks an item's whole signed lineage once for every path of a batch proof, and verify-item once for every sibling line, so after a join one print takes five to thirty-eight minutes

Row 0cq. Met on the first host on 2026-12-03 from 17:50Z by the Omega session of `every-rules-watch-finding-is-resolved-by-its-kind-and-the-rules-are-re-verified-and-published-every-28-days`, on the build at `a8873ebb`, right after the join that cleared row 0cp's refusal. Read there in the session's transcript and the run's signed records, both read only. Profiled on Alpha over a scratch clone of the run's branch and a re-signed copy of its cache, and reproduced on Alpha with the flow's own fixture on the tip `8b1b5eef`, whose `S/` equals the host's installed scripts (`diff -rq` against a `git archive` of the tip's `S/` is empty).

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of the tip.

## What is wrong

`proofAtHead` (`S/run-item-proof.cjs:137-163`) reads a proven item's files through `files` (`:153`), and each call runs `dispatchClaims` (`S/run-review-span.cjs:65-79`) again. `dispatchClaims` reads the current records and walks the item's whole signed lineage through `dispatch.lineage` (`S/run-dispatch.cjs:113-127`), and it validates every record it meets: the record (5.5 MB on the host, with two snapshots of about 15,000 files), `stable()`, its HMAC, and `key()`, which reads the key and runs git once a record. `:154` calls `files` once per item of the proof. `:161` calls it once per path of the proof whenever the proof holds more than one item, to keep the paths the printed item owns. So one print over a batch proof walks the lineage once from `S/run-review.cjs:298`, once per item and once per path.

An item that was never joined has a lineage of a few records, and the walks cost nothing anyone sees. After a join, each item's lineage is the intent's whole history, and every walk validates all of it.

`verify-item` pays the same walk at a second site. `siblingLines` (`S/run-sibling.cjs:111-119`) calls `dispatchClaims` at `:114` once for every sibling line and every item of the chain. `S/run-item-proof.cjs:433` calls it once more for each item.

Three steps ask `proofAtHead`: the print of an owed review, the settle of a minor-only fix (`S/run-review.cjs:381`), and a record that still waits for a lens. The record of a complete round asks for no proof, so it walks once, at `S/run-review.cjs:298`, and stays quick.

## Evidence

On Omega (an i7-1185G7), 2026-12-03, from the session's transcript and the files each print wrote last, times UTC:

- 17:47Z: one `dispatch-log` over the intent's nine items joined them, so each item's lineage holds 39 records.
- 17:49:51Z: `verify-item --items` over three items wrote one batch proof: 3 items, 58 paths. Each print over it walks the lineage 1 + 3 + 58 = 62 times.
- The `review --item` prints: run-lands from 17:50:46 to 17:55:46, killed by the session's `timeout 300`; missed-day from 17:55:46 to 18:00:45, 299 s; cadence from 18:00:45 to 18:04:55, 250 s; run-lands again from 18:06:06 to 18:11:09, 303 s. None printed a line before its end. The session's "seconds for missed-day" was a misreading: its line landed two seconds before its tool call's own 600 s limit.
- At 15:24Z, before the batch proof and the join, the run-lands print took 6 s over a single-item proof (`verify-item` without `--items` at 15:23:46Z) and a lineage of 26 records: 2 walks.

On Alpha (an i7-7700HQ), 2026-12-03, a scratch clone of the run's branch at `9012b9c70` with a re-signed copy of the run's cache, times UTC:

- missed-day took 501.8 s under `--cpu-prof` (18:18:25Z to 18:26:47Z). Of it, 436 s are `dispatchClaims` called from `:161`, 22 s from `:154` and 7 s from `S/run-review.cjs:298`.
- run-lands took 480.8 s and cadence 491.9 s, 62 walks each, 58 of them from `:161`.
- With the change below the three took 33.3 s, 33.8 s and 32.9 s (18:36:22Z to 18:38:02Z), 4 walks each. The printed text is byte-equal but for the script's path.

The cost on the host: 1,152 s on the intent's critical path for the four prints from 17:50Z to 18:11Z, one round of three and the rerun of the print the timeout killed. Each later round of three costs about 15 min when its prints run one after another, and about 5 min when they run at once, an expectation from these four. With the change, about half a minute a print on Alpha.

**Met again on Delta on 2026-12-21, on the build at `915c1677`, over a chain.** The Delta session of `real-app-tests-wait-on-one-readiness-contract-and-live-on-the-cheapest-layer` sent it as its FLOW line #63 at 14:53:58Z. Read on Delta (a 4-core Xeon E3-1230 v6) in the session's transcript, the run's cache and the process table, all read only, times UTC. The host's installed `S/` equals the commit's file for file, and `:153`, `:154` and `:161` read as above.

- 14:11:47Z to 14:38:45Z: `verify-item --items` over three items one builder built as a chain wrote one batch proof: 3 items, 189 paths, from `91a2d0ae9` to `3ec957e9b`. Each print over it calls `dispatchClaims` 1 + 3 + 189 = 193 times.
- The chain's current record is accepted, and its lineage holds 33 of the tree's 56 signed records, about 6 MB each. Each call also reads the tree's 10 current records (60 MB) in `currentRecords`, and again in `isCurrent`, before it walks. One print so validates about 6,400 records.
- `rtc-the-contract-says-what-ready-proves` printed from 14:38:51Z at about 110% CPU and 1.1 GB. The session's tool call moved it to the background at 600 s and killed it at 1,200 s, 14:58:51Z, with its `--json` file empty, so the round owes it again.
- At 14:49:15Z a print under `timeout 180` ended at 124 with nothing printed. The session's `node --prof` over 60 s put the time in `dispatchClaims`, `attempts` and `lineage`, and in the git call `key()` makes for the cache root once a record, as the profile on Alpha did.
- The session started the other two prints at once at 14:53:51Z, outside any tool call: `rtc-a-changed-test-is-shown-able-to-fail` ran 1,360 s to 15:16:32Z and `rtc-a-verdict-is-checked-not-said` 1,412 s to 15:17:24Z, each at about 108% CPU.
- Replayed on Alpha at 14:57Z on a `git archive` of `915c1677`: the reproduction below fails with 42 walks. With the change for point 1 it passes, and `run-item-proof*.test.cjs` stay green, 21 of 21.

The cost on this host: 38.6 min on the intent's critical path, from the batch proof at 14:38:45Z to the last print at 15:17:24Z. The killed print is owed again, about 23 min alone, so the round costs about 1.0 h, an expectation. Each later round over this proof costs about 23 min with its prints at once. These prints walked at about 7 s a walk. With point 1 a print walks 4 times and not 193, about half a minute on Delta, an expectation from that rate. Ten more prints over the same chain followed until 12-22 10:40Z, 3.70 h of wall time, listed below.

**Every print over that chain since, on Delta from 2026-12-21 20:48Z to 2026-12-22 10:40Z.** Read on 2026-12-22 in the `.exit` files of the session's runs, `~/dev/intent-mail/sessions/readiness/runs/`, which hold the exit code and the seconds. Each ended with exit 3, a printed dispatch. Times are the starts, UTC.

| Started | Item | Range | Paths | Seconds |
| --- | --- | --- | --- | --- |
| 12-21 20:48:02 | `rtc-the-contract-says-what-ready-proves` | not in the log | | 1,580 |
| 12-21 20:48:02 | `rtc-a-verdict-is-checked-not-said` | not in the log | | 1,505 |
| 12-22 01:38:14 | `rtc-the-contract-says-what-ready-proves` | `91a2d0ae9..a7198ea63` | 103 | 2,143 |
| 12-22 01:38:14 | `rtc-a-changed-test-is-shown-able-to-fail` | `91a2d0ae9..a7198ea63` | 83 | 2,023 |
| 12-22 01:38:14 | `rtc-a-verdict-is-checked-not-said` | `91a2d0ae9..a7198ea63` | 73 | 2,071 |
| 12-22 05:58:14 | `rtc-a-changed-test-is-shown-able-to-fail` | `91a2d0ae9..229943f27` | 84 | 1,714 |
| 12-22 06:27:01 | `rtc-a-verdict-is-checked-not-said` | `91a2d0ae9..229943f27` | 74 | 1,609 |
| 12-22 08:51:42 | `rtc-a-changed-test-is-shown-able-to-fail` | `0ba1fc4b1..f189bbd6c` | 54 | 1,879 |
| 12-22 09:24:31 | `rtc-a-verdict-is-checked-not-said` | `fdefebe50..f189bbd6c` | 74 | 2,117 |
| 12-22 10:02:32 | `rtc-the-contract-says-what-ready-proves` | `ca9f95c70..f458d1202` | 104 | 2,276 |

- Ten prints took 18,917 s, 5.25 h added up. Where they ran at once they overlap, and they hold 3.70 h of the session's wall time.
- A later round costs more than the first ones: 23 to 26 min a print on 12-21, 27 to 38 min on 12-22. The proof stands over about 198 paths, and each dispatch of the chain adds a record to its lineage. At 15:20Z on 12-22 the chain's newest dispatch had 42 records in its lineage, where it had 33 on 12-21.
- The same session printed the second item in 26 s at 12:03:33Z, over a proof of that item alone. Prints of its other items took 4 to 8 s.

**Met again on Omega on 2026-12-22 and 2026-12-23, on the build at `915c1677`, over a chain of four items.** The Omega session of `a-refused-or-refunded-buyer-keeps-no-key-and-the-portal-keeps-the-screened-address` sent it as its FLOW line #13 on 12-23 at 02:03Z. Read in the session's transcript and the run's cache on Omega, read only, and replayed on Alpha. The 337 installed scripts of `S/` equal the tip's file for file. Times UTC.

- 01:30:26Z on 12-23: `verify-item --items` over the chain's four items wrote one batch proof: 4 items, 113 paths, from `1311071fc`. The chain's current record has 24 records in its lineage, 3 MB to 6 MB each. One print over it calls `dispatchClaims` 1 + 4 + 113 = 118 times, counted in the replay below.
- The print of `rrk-clear-resumes-a-paused-renewal-on-the-address-it-is-charged-on` took 587 s, timed alone from 01:52:05Z: 5.0 s a call. The record of the same item took 39 s, from 02:02:53Z.
- The session had started that print at 01:39:59Z. It took the silent print for hung and killed it at 01:50:09Z, after 610 s, with nothing printed.
- The session's `node --prof` was cut at 45 s, in about the second call of the loop over the paths. Of its samples 49% are the four calls of `:154`, 19% are `:161`, and 14% are the one call of `S/run-review.cjs:298`. So its line named the loop over the items, which is 4 of the 118 calls.
- At 13:55:07Z on 12-22 a `verify-item --items` over four items took 96 s, 81 s of it user CPU, though none of the four carries a `finalize_check`. It printed five sibling lines for a chain of three items: 15 calls at `S/run-sibling.cjs:114`.
- Ten calls of that session whose long step was such a print or such a proof took 3,289 s, 0.91 h, from 12-22 08:02Z to 12-23 02:01Z: 65, 358 (two prints), 262, 306, 165, 341 (the 96 s `verify-item` in it), 550, 610, 45 (the profile) and 587 s. The session waited on 2,702 s of it. The last print ran beside reviewers it had already sent by hand.

**Replayed on Alpha** (an i7-7700HQ) on 2026-12-23 from 04:08Z to 04:13Z: the print that took 587 s, in a scratch clone at the commit it read, `aaa0c0358`, over a copy of the run's 31 records signed again under a new key. Every run printed Omega's text, equal but for the paths of the tree, the cache, the config and the script.

| Runner | Calls of `dispatchClaims` | Walks | Seconds | Peak memory |
| --- | --- | --- | --- | --- |
| The tip, with each lineage kept for the life of the process | 118 | 1 | 163.5 | 1,020 MB |
| Point 1 below | 5 | 5 | 30.7 | 656 MB |
| Points 1 and 2 below | 5 | 1 | 12.8 | 496 MB |

A lineage cache alone is what both sessions proposed, #63 on Delta and #13 here. It leaves 2 min 43 s, since every call still reads the tree's current records twice and matches every claimed path against the items' ownership.

## How to fix

1. **Each item's files once, at both sites.** `proofAtHead` keeps what `files` computed for each id, so `:154` and `:161` reuse it. `siblingLines` reads each item's claims once before its lines, and not at all when there is no line. A print over the four-item chain goes from 118 calls to 5. The print of 2026-12-03 went from 62 walks to 4, and from 481 s to 33 s on Alpha.
2. **Then one walk for a chain.** `dispatchClaims` keeps what a record and the attempts behind it claim, by the record's id and signature, for the life of the process. The signature covers the record's grants, its report and the ids it superseded, so a record that changed is another key. Keep the paths and never the records, which hold two snapshots of the tree each. Point 2 does not replace point 1: the first line of the table above is what a cache wins alone.

The tests are the two reproductions below, both red on the tip `061aab7b`:

- `S/run-item-proof-walks.test.cjs` makes a batch proof over `--items a,b` with 40 paths, counts the calls of `dispatch.lineage`, and allows at most 2. The tip makes 42, point 1 makes 2, both points make 1.
- `S/run-sibling-walks.test.cjs` lets a sibling change 12 files of a chain of two items, runs `verify-item` over the chain, and allows at most 6. The tip makes 27, point 1 makes 5, both points make 2.

With both points built, set the two limits to 1 and 2. With the first form of both, `run-item-proof*`, `run-sibling*`, `run-attribution*`, `run-review*`, `run-grant*` and `run-dispatch*` are green on Alpha, 489 of 489 tests with these two (2026-12-23 04:07Z). With row 0dv's change beside them and `run-real-app*` too, 527 of 527 (04:30Z). The whole flow suite was not run.

The change for point 1, proven in a copy of the tip's `S/`, applies with `git apply` from the repository root, before or after row 0dv's:

```diff
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-item-proof.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-item-proof.cjs
@@ -150,7 +150,8 @@ function proofAtHead(tree, intent, item, config = null) {
   const stale = { state: 'stale', file, items };
   if (!lib.git(tree, ['rev-parse', '--verify', '--quiet', `${from}^{commit}`], { tolerate: true })) return stale;
   // Each item's files as its review reads them: its spec's, and every path a dispatch of it claimed or was granted.
-  const files = (id) => [...editable(id), ...dispatchClaims(tree, intent, id)];
+  const known = new Map();
+  const files = (id) => known.get(id) || known.set(id, [...editable(id), ...dispatchClaims(tree, intent, id)]).get(id);
   const owned = items.flatMap(files);
   const changed = lib.gitLines(tree, ['diff', '--name-only', '--no-renames', from, 'HEAD'], { tolerate: true })
     .filter((entry) => !inLedger(entry) && lib.ownedBy(entry, owned, tree));
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-sibling.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-sibling.cjs
@@ -109,9 +109,11 @@ function siblingCommits(tree, record, file, base) {
  * and the review owed for the range, of each item of `record` whose review reads the file.
  */
 function siblingLines(tree, record, found) {
+  if (found.length === 0) return [];
   const ids = dispatch.itemsOf(record);
+  const claims = new Map(ids.map((id) => [id, dispatchClaims(tree, record.assignment.intent, id)]));
   return found.map(({ file, items, commit, from }) => {
-    const owners = ids.filter((id) => dispatchClaims(tree, record.assignment.intent, id).includes(file));
+    const owners = ids.filter((id) => claims.get(id).includes(file));
     return `${file}: commit ${short(tree, commit)} of ${items.join(' and ')} changed it after the accepted dispatch of ${ids.join(', ')}, ` +
       `so verify-item took the proof again with no new dispatch, and the review of ${owners.join(', ')} is owed for ` +
       `${short(tree, from)}..${short(tree, commit)}: run ${owners.map((id) => itemReviewCall(tree, id)).join(' and ')}`;
```

Point 2, on top of both changes of row 0dv, which this row is built with and after:

```diff
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-span.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-span.cjs
@@ -49,13 +49,34 @@ function attempts(tree, record) {
   }
 }
 
-/** The paths one attempt claims: every grant signed on it, and once accepted, what it reported. */
-function claimsOf(record) {
+/**
+ * The paths one attempt claims: every grant signed on it, and once accepted, what it reported. A
+ * grant signed on an attempt the cache no longer holds, by `known`, is claimed where it is carried.
+ */
+function claimsOf(record, known) {
   const completion = record.phase === 'accepted' && record.completion ? record.completion : {};
-  const granted = grantsOf(record).filter((entry) => entry.dispatch === record.dispatchId).map((entry) => entry.path);
+  const granted = grantsOf(record).filter((entry) => entry.dispatch === record.dispatchId || !known.has(entry.dispatch)).map((entry) => entry.path);
   return [...granted, ...(completion.filesModified || []), ...(completion.carried || [])].filter((file) => typeof file === 'string');
 }
 
+/**
+ * What a record and each attempt behind it claim, with the items that attempt covered, walked once
+ * in a process: a record's signature covers its grants, what it reported and the ids it superseded,
+ * so a record that changed is another key. The paths are kept and never the records, whose
+ * snapshots are megabytes each.
+ */
+const walked = new Map();
+
+function claimsBehind(tree, record) {
+  const id = `${record.dispatchId} ${record.signature}`;
+  if (!walked.has(id)) {
+    const members = attempts(tree, record);
+    const known = new Set(members.map((entry) => entry.dispatchId));
+    walked.set(id, members.map((entry) => ({ items: dispatch.itemsOf(entry), files: claimsOf(entry, known) })));
+  }
+  return walked.get(id);
+}
+
 /**
  * The paths any dispatch of the item claimed, grants included, outside the ledger. A dispatch of a
  * chain claims for every item it built, so a path another item of the chain owns by its spec, and
@@ -64,15 +85,16 @@ function claimsOf(record) {
  * claims nothing.
  */
 function dispatchClaims(tree, intentId, itemId) {
-  const own = specOwned(tree, intentId, itemId);
+  const specs = new Map();
+  const owns = (id) => specs.get(id) || specs.set(id, specOwned(tree, intentId, id)).get(id);
+  const claimed = new Set();
   const records = dispatch.currentRecords(tree)
     .filter((record) => record.assignment && record.assignment.intent === intentId && dispatch.itemsOf(record).includes(itemId));
-  const claimed = new Set();
-  for (const attempt of records.flatMap((record) => attempts(tree, record)).filter((entry) => dispatch.itemsOf(entry).includes(itemId))) {
-    const others = dispatch.itemsOf(attempt).filter((id) => id !== itemId).flatMap((id) => specOwned(tree, intentId, id));
-    for (const file of claimsOf(attempt)) {
+  for (const { items, files } of records.flatMap((record) => claimsBehind(tree, record)).filter((attempt) => attempt.items.includes(itemId))) {
+    const others = items.filter((id) => id !== itemId).flatMap(owns);
+    for (const file of files) {
       if (inLedger(file)) continue;
-      if (!lib.ownedBy(file, own) && lib.ownedBy(file, others)) continue;
+      if (!lib.ownedBy(file, owns(itemId)) && lib.ownedBy(file, others)) continue;
       claimed.add(file);
     }
   }
```

**Why point 2 stands on row 0dv's.** Row 0dv's second diff rewrites the same lines of `dispatchClaims`, so `git apply` refuses the second of the two. The first form of point 2 kept one flat list of paths for a whole lineage. That would undo row 0dv, which needs to know which attempt covered which item. So the cache keeps the paths per attempt, with the items that attempt covered.

A grant whose signing attempt is gone from the cache is claimed where a later record carries it. Without that line the path would drop out of the item's review in silence.

On Alpha on 2026-12-24, in a copy of the tip's `S/` with both changes of row 0dv and both points here, the two tests below were green at the limits 1 and 2, and row 0dv's two were green too. The flow's own test files ran on the first form of point 2 alone, not on this one.

**What must not change.** The paths of a proof and of a review are the same before and after this row. It only reads them fewer times.

## Until it is built

- Before a delta review, the item of a chain is verified alone, right before its print: `verify-item <id>`, without `--items`. Its proof is then its own, which `:161` never filters, so the print walks the lineage twice. On Omega on 12-22 an item of the three-item chain took 244 s to print over the batch proof at 13:56Z. At 18:36Z its own `verify-item` took 18 s, and its print and another item's took 11 s together. This is for a chain that changed no file under `real_app.paths`. With one, each `verify-item` walks the chain's journeys on the real app again (row 0dv), so that chain keeps its batch proof and its prints run at once, beside other work.
- Before an item's first review the chain keeps its batch proof, since a proof of one item names every path of the chain until row 0dv is built. That print is short while the chain is young: 21 s on Omega at 06:28Z on 12-22, with four records in the lineage. After a join of longer histories it takes minutes, so it runs beside other work.
- A landing script that verifies a chain with `--items` writes the slow proof each time. The `verify-item` call the runner prints for a stale batch proof names `--items` too (`S/run-review.cjs:103`), so before a delta review it is run for the one item instead.
- A print that shows nothing is working and not hung. It writes its first line at its end.
- The prints of one round run at once. The path that prints an owed review takes no lock, and each print writes its own item's notes (`review-lenses`, `review-paths`, `review-none`) besides the same owner stamp and run config. A print took about 1 GB on the host. A round then takes as long as its longest print.
- Each print runs outside the session's tool calls, under the host's own run wrapper. On Delta a loop of prints in one tool call went to the background at 600 s and was killed at 1,200 s with nothing printed, and the loop's later items never ran.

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

The second one, for `verify-item`: `run-sibling-walks.test.cjs`, beside the first and run the same way. On the tip it fails with `verify-item walked the lineage 27 times for 2 items and 12 sibling lines`.

```js
'use strict';

// verify-item names, for each sibling commit it read at a chain's file, the items whose review
// reads that file. It reads each item's claims once for all of those lines: every reading walks the
// item's signed lineage, so one per line made a verify-item without a check take minutes on the host.

const assert = require('node:assert/strict');
const test = require('node:test');

const { fixture } = require('./run-attribution-fixture.cjs');
const dispatch = require('./run-dispatch.cjs');
const { verifyItem } = require('./run-item-proof.cjs');

const SHARED = 12;
const shared = Array.from({ length: SHARED }, (_, n) => `a/f${n}.cjs`);

test('verify-item over a chain walks each item\'s lineage a fixed number of times, whatever its sibling lines', (t) => {
  const f = fixture(t, { a: { editable: ['a/'] }, b: { editable: ['b/'] }, c: { editable: ['a/', 'c/'] } });
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  t.after(() => { if (before === undefined) delete process.env.XDG_CACHE_HOME; else process.env.XDG_CACHE_HOME = before; });
  const chain = f.start('--items', 'a,b');
  for (const file of [...shared, 'b/f.cjs']) f.write(file, 'module.exports = 1;\n');
  f.accepted(chain, [...shared, 'b/f.cjs']);
  f.land('a', 'b');
  const sibling = f.start('--item', 'c');
  for (const file of shared) f.write(file, 'module.exports = 2;\n');
  f.accepted(sibling, shared);
  f.git('add', 'a');
  f.git('commit', '-qm', 'c landed', '-m', 'Item: c');

  const walk = dispatch.lineage;
  let walks = 0;
  dispatch.lineage = (...args) => { walks += 1; return walk(...args); };
  t.after(() => { dispatch.lineage = walk; });
  const result = verifyItem(undefined, { tree: f.root, items: 'a,b' });
  const lines = result.out.filter((line) => /changed it after the accepted dispatch of a, b, /.test(line));
  assert.equal(lines.length, SHARED, result.out.join('\n'));
  assert.ok(lines.every((line) => /the review of a is owed for /.test(line)), lines[0]);
  assert.ok(walks <= 6, `verify-item walked the lineage ${walks} times for 2 items and ${SHARED} sibling lines`);
});
```
