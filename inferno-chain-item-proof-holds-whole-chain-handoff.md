# Handoff: the proof of one item of a chain holds every path of the chain, so its verify-item walks the other items' journeys, its first review is sent their files, and a commit on one of them makes it stale, and after a join every item's review is sent what the others' dispatches claimed

Row 0dv. Met on the first host on 2026-12-22 on Delta and on Omega, on the build at `915c1677`, and found on 2026-12-23 while row 0cq's workaround was checked. Read in the sessions' logs, transcript and run caches there, all read only, and replayed on Alpha over a copy of the Omega run's records. Reproduced on Alpha with the flow's own fixture on the tip `061aab7b`, whose `S/` equals the host's installed scripts file for file. Widened on 2026-12-23 from a Delta session's chain of eight items that were built apart and joined afterwards: the section on a joined chain below.

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of the tip.

## What is wrong

A chain's dispatch claims for every item it built. `dispatchClaims` (`S/run-review-span.cjs:65-79`) knows that: for one item it leaves out each path another item of the chain owns by its spec and this one does not (`:74`).

`verify-item` adds more than those claims. `S/run-item-proof.cjs:432` first takes `entry.changed` of the dispatch, which is every path the chain's attempts reported. So `verify-item <id>` of one item of a chain writes a proof over every path of the chain. `proofAtHead` cuts a proof to the item only when it covers more than one item (`:161`), so nothing cuts this one.

Three things follow:

- On a host with `real_app.prove`, `verify-item` hands `proveItem` every path of the proof (`S/run-item-proof.cjs:440-441`). It then walks the journeys of the chain's other items on the real app, also when the item changed none itself.
- The item's first review takes its range and its paths from the proof (`S/run-review.cjs:152-157`), so its reviewers are sent the other items' files too. A delta review takes its paths from the last review.
- `headDiffHash` (`:158`) hashes every path of the proof. A commit on another item's file makes this item's proof stale, and its next review waits for one more `verify-item`.

## Evidence

On Delta, in the session of `real-app-tests-wait-on-one-readiness-contract-and-live-on-the-cheapest-layer`, times UTC:

- 2026-12-22 10:52:20Z to 12:03Z: `verify-item rtc-a-changed-test-is-shown-able-to-fail` alone, one item of a chain of three. Its proof holds 197 paths, and `dispatchClaims` gives the item 84 of them.
- `real_app.prove` ran over 40 files under `real_app.paths`, 6 of them the item's own. It took 4,216 s and ended with exit 10, so the proof reads `passed: false`.
- All 43 lines that failed the walk (`NOT RED FIRST`) name tests of `rtc-the-contract-says-what-ready-proves`, another item of the chain. None names a file of the item's own.

On Omega, in the session of `a-refused-or-refunded-buyer-keeps-no-key-and-the-portal-keeps-the-screened-address`, times UTC:

- 2026-12-22 23:50:19Z: one `dispatch-log` joined a fourth item to a chain of three. `verify-item rrk-clear-resumes-a-paused-renewal-on-the-address-it-is-charged-on` alone wrote its proof. At 23:50:37Z that item's first review printed `range 1311071fc..ac7af3ad6 paths 111`.
- The session cut the list by hand. Its brief to the reviewer says that most of the 111 paths belong to siblings that have their own reviews. The recorded review, `b27dd5d77` on the run's branch, lists 10 files.

On Alpha, 2026-12-23 from about 04:15Z, a scratch clone at `aaa0c0358` and a copy of the run's records signed again under a new key:

- The batch proof of the four items holds 113 paths. `:161` cuts it to 95, 21, 9 and 21 for the four. `verify-item <id>` of each alone writes all 113, for every one of them.
- With the change below, two were verified alone again: that item's proof holds 21 paths, and that of `rrk-every-portal-keeps-the-screened-address-and-vat-number` holds 9, the counts the batch proof is cut to.

Reproduced on Alpha on the tip with the flow's own fixture, on 2026-12-23 at 04:32Z: in a chain of `a` and `b`, `verify-item a` runs `real_app.prove` over `b/one.cjs` and `b/two.cjs`.

The cost on the host is the walk on Delta, 1.17 h of its real-app lane. That is an upper bound: the item's own six files would still have been walked, and how long that takes is not measured. The rest is not counted: what a reviewer reads of items that have their own review, and one more `verify-item` after a commit on another item's file. It also narrows the workaround of row 0cq, which verifies an item alone so that its print takes seconds.

## A joined chain gives every item the claims of all

Met on the first host's Delta on 2026-12-23, in the session of `real-app-tests-wait-on-one-readiness-contract-and-live-on-the-cheapest-layer`, on the build at `915c1677`, whose `S/` equals the tip's. Read over a copy of the tree's signed records at `6fc4a5704`. No review was printed yet, so the counts are those of the runner's rules and no reviewer's.

`dispatchClaims` reads every attempt behind the item's current record (`S/run-review-span.cjs:69-78`), those of the items a join took in as well. It leaves out only what another item owns by its spec. `claimsOf` (`:53-57`) counts a grant on every later record that carries it, so the join's own record claims every grant of every item for each of them. The batch proof is cut to an item with these claims (`S/run-item-proof.cjs:153`, `:161`), so row 0cq's advice to keep the batch proof for a first review does not help here.

- The group of eight (`f40ec561`) holds 35 records and a proof over 238 paths, 109 of which no spec of the group owns. Its eight reviews are sent 120 to 146 paths each, 1,031 together. Their specs and their own attempts give them 18 to 60 each, 306 together, and those 306 hold all 238.
- 13 files are not sent to the item that changed them, since another item of the group owns them by its spec. Seven of them are of one item. Before the join each stood in that item's own review.
- Over one chain of the 14 area items that hold a record, each review would be sent 169 to 197 paths. The session had planned that chain, with a 15th item.

## A batch sent out as one lets one item's work into the other's file unseen

Read and run on 2026-12-23, when the host asked whether small items may go to one builder as one batch from the start. Of everything `verify-item`, the reviews, `integrate` and the gate read, one thing is checked less than for the same items on their own:

- Sent out apart, work for `b` in a file only `a`'s spec owns is named `outside` by `verify-item b`, and the grant that follows puts the file in the review of `b`. In a batch `verify-item --items a,b` holds both to the union of their specs, so it passes. `dispatchClaims` gives the file to its owner alone (`S/run-review-span.cjs:74`), so the review of `b` is not sent it. Both forms ran on Delta with the flow's own fixture (the third reproduction below).
- Met once in the five batches sent out as one whose proofs Delta still holds, of 2026-11-25 to 2026-12-23: `5fd3d10c1`, committed for one item, changes `src/lib/ui/runs.ts`, which only its sibling's spec owns. The change was a comment. 6 of the 13 commits of those batches name several items, and in those nobody can tell whose work a file holds.

## How to fix

`verify-item` takes the claims of the items it reviews and nothing beside them. `dispatchClaims` already holds each path their dispatches reported or were granted, but for one of another item's own. For an item dispatched alone and for a chain verified whole the set stays what it is today. A path no item's spec owns stays with each item of the chain.

The cut does not belong at `:161`. `S/run-review-proof.test.cjs:141` pins that the proof of one item keeps a path outside its spec, also when no dispatch record names it. A cut there turned that test red on Alpha, and it would drop such a path from a review in silence.

The test is `S/run-item-proof-chain-paths.test.cjs`, the reproduction below. Its three cases are red on the tip and green with the change. With the change and row 0cq's beside it, `run-item-proof*`, `run-sibling*`, `run-attribution*`, `run-review*`, `run-grant*`, `run-dispatch*` and `run-real-app*` are green on Alpha, 527 of 527 tests (2026-12-23 04:30Z). The third case was added after that run. The whole flow suite was not run.

The change, proven in a copy of the tip's `S/`, applies with `git apply` from the repository root, before or after the first point of row 0cq:

```diff
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-item-proof.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-item-proof.cjs
@@ -429,9 +429,9 @@ function verifyItem(itemId, options) {
 
   // The proof: what ran, and the item's diff since the same baseline the ownership was read from.
   const from = lib.git(tree, ['rev-parse', '--verify', '--quiet', `${since}^{commit}`], { tolerate: true });
-  // Every path a dispatch of the items claimed or was granted, the set proofAtHead reads, so a fresh proof is current.
-  const claimed = new Set([...attributed.flatMap((entry) => entry.changed || []),
-    ...items.flatMap((entry) => dispatchClaims(tree, entry.intent, entry.id))]);
+  // Every path a dispatch of the items claimed or was granted, the set proofAtHead reads, so a fresh proof is
+  // current. A path of another item of their chain is that item's, and its own proof holds it.
+  const claimed = new Set(items.flatMap((entry) => dispatchClaims(tree, entry.intent, entry.id)));
   const read = from ? readDiff(tree, from, itemFiles(tree, from, editable, claimed), foldRanges(tree, from, base))
     : { diff: null, tests_changed: null };
   const switchedOff = read.tests_changed ? read.tests_changed.switched_off : [];
```

For a joined chain `dispatchClaims` keeps each attempt with the items it covered, and `claimsOf` counts a grant at the attempt it was signed on, which each grant entry names (`dispatch`, `S/run-grant.cjs:135`). An attempt that covered several items claims for each of them, as today, and so does a grant signed on the join itself. The test is `S/run-review-joined-claims.test.cjs`, the second reproduction below, red on the tip and green with this change. The 54 test files that read these functions ran on Delta with the changes of this row and of row 0ah in one copy: 543 cases, 542 green. The one red reads `config.example.yaml` from the repository, which that copy did not hold, and it is as red on the tip there.

```diff
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-span.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-span.cjs
@@ -22,7 +22,7 @@
 
 const lib = require('./run-lib.cjs');
 const dispatch = require('./run-dispatch.cjs');
-const { grantedPaths } = require('./run-grant.cjs');
+const { grantsOf } = require('./run-grant.cjs');
 
 const { RunError } = lib;
 
@@ -49,27 +49,28 @@
   }
 }
 
-/** The paths one attempt claims: every grant it carries, and once accepted, what it reported. */
+/** The paths one attempt claims: every grant signed on it, and once accepted, what it reported. */
 function claimsOf(record) {
   const completion = record.phase === 'accepted' && record.completion ? record.completion : {};
-  return [...grantedPaths(record), ...(completion.filesModified || []), ...(completion.carried || [])]
-    .filter((file) => typeof file === 'string');
+  const granted = grantsOf(record).filter((entry) => entry.dispatch === record.dispatchId).map((entry) => entry.path);
+  return [...granted, ...(completion.filesModified || []), ...(completion.carried || [])].filter((file) => typeof file === 'string');
 }
 
 /**
  * The paths any dispatch of the item claimed, grants included, outside the ledger. A dispatch of a
  * chain claims for every item it built, so a path another item of the chain owns by its spec, and
- * this one does not, is that item's. A tree with no dispatch record, as one the released flow
- * built, claims nothing.
+ * this one does not, is that item's. An attempt before the join that made the chain claims for the
+ * items it covered and no other. A tree with no dispatch record, as one the released flow built,
+ * claims nothing.
  */
 function dispatchClaims(tree, intentId, itemId) {
   const own = specOwned(tree, intentId, itemId);
   const records = dispatch.currentRecords(tree)
     .filter((record) => record.assignment && record.assignment.intent === intentId && dispatch.itemsOf(record).includes(itemId));
   const claimed = new Set();
-  for (const record of records) {
-    const others = dispatch.itemsOf(record).filter((id) => id !== itemId).flatMap((id) => specOwned(tree, intentId, id));
-    for (const file of attempts(tree, record).flatMap(claimsOf)) {
+  for (const attempt of records.flatMap((record) => attempts(tree, record)).filter((entry) => dispatch.itemsOf(entry).includes(itemId))) {
+    const others = dispatch.itemsOf(attempt).filter((id) => id !== itemId).flatMap((id) => specOwned(tree, intentId, id));
+    for (const file of claimsOf(attempt)) {
       if (inLedger(file)) continue;
       if (!lib.ownedBy(file, own) && lib.ownedBy(file, others)) continue;
       claimed.add(file);
```

**Order with row 0cq.** Both diffs of this row go in first, then row 0cq's. Its cache of claims rewrites the same lines of `dispatchClaims` and is written on top of the second diff. It also keeps a grant claimed where it is carried when the cache no longer holds the attempt it was signed on. When this row is built alone, `claimsOf` needs that line too, or such a path drops out of the item's review in silence: `attempts` falls back to the current record alone when the lineage cannot be read, and that record carries grants signed on others.

**Order with row 0cz.** Its two points change what the reproductions here can set up:

- Its point 1 skips the prove when a dispatch claims a path outside its ownership. The first reproduction reports `shared.cjs`, which no spec owns, so its third case would find no walk for `b`. Its `turn` then grants the file right after `f.start`: `if (files.includes('shared.cjs')) f.call('grant', id, '--path', `${f.root}/shared.cjs`, '--tree', f.root);`. All three cases were green with that line and both rows (Alpha, 2026-12-24).
- Its point 2 refuses an accept that reports a path outside the ownership. The first case of the third reproduction then stops at the accept, and takes it past the door with the fixture's `acceptedPast` (row 0av).

**What still reads the files a proof no longer holds.** Each file belongs to an item of the chain that owns it, or to each item when no spec owns it. That item's own proof and review hold it, `integrate` asks both of every item, and the intent review reads the whole diff.

For a batch sent out as one, the review print of an item also lists what the item's own commits touched: a commit in the range whose message holds an `Item:` line for this item alone claims its files for it, a sibling's own file included. A commit that names several items claims nothing more than today, and the print says so in one line, since it hides whose work a file holds. Not tried as a change. It belongs in the range a review prints, beside `dispatchClaims`, and not in the proof: a commit of the item's own names the file, whatever the signed records claim. `trailerItems` in `S/run-sibling.cjs` already reads the `Item:` lines of a commit. It can be a work item of its own, after the two diffs.

## Until it is built

- A chain that changed a file under `real_app.paths` keeps its batch proof, `verify-item --items`, for every review. Each `verify-item` of one of its items walks the chain's journeys again.
- Before an item's first review the chain keeps its batch proof, `verify-item --items`, which is cut to the item.
- A session that verified the item alone names the item's own files in its brief to the reviewer.
- After a join it does so for every review of the chain: the files the item's spec owns and those its own dispatches reported or were granted. Together these lists hold every path of the proof.
- In a batch sent out as one, each item has its own commit under its own `Item:` line. Before the reviews the session compares each commit's files with that item's spec, and names a file only the sibling's spec owns to this item's reviewers too.

## The reproduction

Save it as `run-item-proof-chain-paths.test.cjs` in `S/` of the build to test, and run `node --test --test-reporter=tap run-item-proof-chain-paths.test.cjs` there, a few seconds. On the tip the first case shows `b/one.cjs` and `b/two.cjs` in the proof of `a`, the second reads `stale` where it wants `current`, and the third finds a walk over the journeys of `b` where it wants none.

```js
'use strict';

// A chain's dispatch claims for every item it built, and the proof of one of its items, taken with
// verify-item <id>, holds that item's paths: the ones the chain's proof cuts to it. A path no item's
// spec owns stays with each. So its first review reads no other item's files, a commit on another
// item's file leaves its proof current, and verify-item runs no other item's journeys.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');

const { fixture } = require('./run-attribution-fixture.cjs');
const { proofAtHead, proofPath } = require('./run-item-proof.cjs');

const WRITTEN = ['a/one.cjs', 'b/one.cjs', 'b/two.cjs', 'shared.cjs'];

/** Items a and b built and landed as one chain, with the proof of a as its review reads it. */
function chain(t) {
  const f = fixture(t, { a: { editable: ['a/'], check: 'node -e "0"' }, b: { editable: ['b/'], check: 'node -e "0"' } });
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  t.after(() => { if (before === undefined) delete process.env.XDG_CACHE_HOME; else process.env.XDG_CACHE_HOME = before; });
  const turn = (files, value) => {
    const id = f.start('--items', 'a,b');
    for (const file of files) f.write(file, `module.exports = ${value};\n`);
    f.accepted(id, files);
    f.land(...files);
  };
  turn(WRITTEN, 1);
  return { f, turn, proof: () => proofAtHead(f.root, 'alpha', 'a') };
}

test('the proof of one item of a chain names the paths the proof of the chain gives it', (t) => {
  const { f, proof } = chain(t);
  f.verify('--items', 'a,b');
  assert.deepEqual(proof().paths, ['a/one.cjs', 'shared.cjs']);
  f.verify('a');
  assert.equal(proof().state, 'current');
  assert.deepEqual(proof().paths, ['a/one.cjs', 'shared.cjs']);
});

test('a commit on another item\'s file leaves the proof of one item of the chain current', (t) => {
  const { f, turn, proof } = chain(t);
  f.verify('a');
  turn(['b/one.cjs'], 2);
  assert.equal(proof().state, 'current');
  turn(['shared.cjs'], 2);
  assert.equal(proof().state, 'stale');
});

test('verify-item of one item of a chain runs no journey of another item on the real app', (t) => {
  const { f } = chain(t);
  f.write('.specs-inferno/config.yaml', 'delivery:\n  base_branch: main\nreal_app:\n  paths: ["b/**"]\n  prove: "true"\n');
  f.land('.specs-inferno/config.yaml');
  const real = (item) => { f.verify(item); return JSON.parse(fs.readFileSync(proofPath(f.root, 'alpha', item), 'utf8')).real_app; };
  assert.deepEqual(real('b').journeys, ['b/one.cjs', 'b/two.cjs']);
  assert.equal(real('a'), null);
});
```

## The second reproduction

Save it as `run-review-joined-claims.test.cjs` in `S/` and run it the same way. On the tip the review of `a` is sent `helper-b.cjs` and not `shared.cjs`.

```js
'use strict';

// Two items built apart and joined afterwards. Every attempt before the join was one item's alone,
// so its claims and the grants signed on it stay that item's: the review of the other is not sent
// them, and a file the item changed under a grant stays in its own review though the other owns it.

const assert = require('node:assert/strict');
const test = require('node:test');

const { fixture } = require('./run-attribution-fixture.cjs');
const { proofAtHead } = require('./run-item-proof.cjs');

test('the review of an item of a joined chain is sent what its own attempts claimed', (t) => {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs', 'shared.cjs'] });
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  t.after(() => { if (before === undefined) delete process.env.XDG_CACHE_HOME; else process.env.XDG_CACHE_HOME = before; });
  const build = (item, files, granted) => {
    const id = f.start('--item', item);
    for (const file of granted) assert.equal(f.call('grant', id, '--path', `${f.root}/${file}`, '--tree', f.root).code, 0);
    for (const file of files) f.write(file, `${item}\n`);
    f.accepted(id, files);
    f.land(...files);
  };
  build('a', ['a.cjs', 'helper-a.cjs', 'shared.cjs'], ['helper-a.cjs', 'shared.cjs']);
  build('b', ['b.cjs', 'helper-b.cjs'], ['helper-b.cjs']);
  f.accepted(f.start('--items', 'a,b'), []);
  const result = f.verify('--items', 'a,b');
  assert.equal(result.code, 0, result.out);
  const sent = (item) => proofAtHead(f.root, 'alpha', item).paths;
  assert.deepEqual(sent('a'), ['a.cjs', 'helper-a.cjs', 'shared.cjs']);
  assert.deepEqual(sent('b'), ['b.cjs', 'helper-b.cjs', 'shared.cjs']);
});
```

## The third reproduction

Save it as `run-batch-sibling-file.test.cjs` in `S/` and run it the same way. Both cases pass on the tip, and the second is the defect.

```js
'use strict';

// verify-item on work done for one item inside a file only the other item's spec owns: named
// outside when the two were sent out apart, and passed when they went out as one batch.

const assert = require('node:assert/strict');
const test = require('node:test');

const { fixture } = require('./run-attribution-fixture.cjs');
const { proofAtHead } = require('./run-item-proof.cjs');

/** Items a and b with one file each, and the cache where proofAtHead reads it. */
function pair(t) {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs'] });
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  t.after(() => { if (before === undefined) delete process.env.XDG_CACHE_HOME; else process.env.XDG_CACHE_HOME = before; });
  return f;
}

test('sent out apart, work for b in the file of a is outside', (t) => {
  const f = pair(t);
  const one = f.start('--item', 'a');
  f.write('a.cjs', 'a\n');
  f.accepted(one, ['a.cjs']);
  f.land('a.cjs');
  assert.equal(f.verify('a').code, 0);
  const two = f.start('--item', 'b');
  f.write('b.cjs', 'b\n');
  f.write('a.cjs', 'a for b\n');
  f.accepted(two, ['a.cjs', 'b.cjs']);
  f.land('a.cjs', 'b.cjs');
  const result = f.verify('b');
  assert.equal(result.code, 2, result.out);
  assert.deepEqual(result.data.outside, ['a.cjs']);
});

test('sent out as one, the same work passes and the review of b is not sent the file', (t) => {
  const f = pair(t);
  const both = f.start('--items', 'a,b');
  f.write('a.cjs', 'a for b\n');
  f.write('b.cjs', 'b\n');
  f.accepted(both, ['a.cjs', 'b.cjs']);
  f.land('a.cjs', 'b.cjs');
  const result = f.verify('--items', 'a,b');
  assert.equal(result.code, 0, result.out);
  assert.deepEqual(result.data.outside, []);
  assert.deepEqual(proofAtHead(f.root, 'alpha', 'b').paths, ['b.cjs']);
});
```
