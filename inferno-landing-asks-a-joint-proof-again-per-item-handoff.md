# Handoff: a landing asks a joint proof again for each of its items, and says last what it could say first

Row 0fi, at main `80fe3051`, whose `src` is that of `9410da96`, here the tip. It is what row 0ej left. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

`integrate --items` asks each item for its proof before it runs anything (`refuseUnproven`, `S/run-prove-owed.cjs:164`). Items that one `verify-item --items` proved share one proof, over the same paths and the same baseline. `proofAtHead` (`S/run-item-proof.cjs:167`) answers it from the start for every one of them.

Within one such answer the dear part comes first. It lists all that changed since the baseline and asks for each path whether an item of the proof owns it (`:178-180`), and only then compares one hash (`:181`). Where the bytes are others, the hash alone settles it: the proof is stale, and what was asked before is thrown away.

So a landing that owes proofs says so only after every item was asked. A session waits in silence for a refusal that the hashes give at once.

## Evidence

- Host Delta, intent `a-scan-finds-what-ships-and-the-check-asks-the-right-question`, 2026-12-26 about 18:30Z, 21 items proven as one unit, 1,491 ownership entries, 2,143 changed files. With `12ef5060` the start of `integrate --items` stayed silent for 58 minutes and more. With the scripts of `7b4c5063`, row 0ej, the same start took 58 s and ended the same: 20 items owe a proof, 1 stands. Of those 58 s about 35 go to asking the same joint proof again, by the count of the investigator who measured it.
- `integrate` asks this at its start and once more after a fold, and again when a commit landed beside its checks.
- Read at the tip: the order in `proofAtHead` and the question per item are as they were.

## How to fix

1. Compare the hash first. Ask who owns what only for a proof whose bytes stand.
2. Keep what is true of a proof for one pass over the items it checked: whether its bytes stand, what its items own, what changed beside its paths. The pass has no check, no fold and no write in it, and the next pass asks anew. What a commit beside it changes is asked by `stillLands`, as now.
3. In `refuseUnproven` tell the items whose proof is gone by its bytes first. When there is one, refuse on those and name the items that were not asked yet, still `ITEM_PROOF_OWED` with exit 3. When there is none, ask the rest as now.

What must not change: each answer of `proofAtHead`, with or without the shared pass, and that a landing goes on only when every item was asked in full. Outside a pass over several items nothing is kept.

Tried with the diff below. Two new tests in `run-item-proof-walks.test.cjs`: one diff for two items where there were two, no read of anyone's ownership for a proof of other bytes, and the refusal that names what it did not ask. Green with it: `run-item-proof-walks` 3, `run-item-prove-order` 12, `run-prove-void` 15, `run-review-prove-at-record` 17, `run-item-proof` 8, `run-integrate-review` 10, `run-integrate` 15. The time was not measured again on the host's tree, and the rest of the suite did not run with it.

```diff
--- a/S/run-item-proof-walks.test.cjs
+++ b/S/run-item-proof-walks.test.cjs
@@ -11,8 +11,10 @@
 const test = require('node:test');
 
 const { fixture } = require('./run-attribution-fixture.cjs');
+const lib = require('./run-lib.cjs');
 const dispatch = require('./run-dispatch.cjs');
 const { proofAtHead } = require('./run-item-proof.cjs');
+const { refuseUnproven } = require('./run-prove-owed.cjs');
 
 const PATHS = 20;
 const files = (id) => Array.from({ length: PATHS }, (_, n) => `${id}/f${n}.cjs`);
@@ -54,3 +56,56 @@
   }
   assert.ok(walks <= 1, `proofAtHead walked the lineage ${walks} times for 2 items and ${2 * PATHS} paths`);
 });
+
+test('one pass over the items of a joint proof holds it to HEAD once, and asks who owns a path only where its bytes stand', (t) => {
+  const f = fixture(t, ITEMS);
+  const before = process.env.XDG_CACHE_HOME;
+  process.env.XDG_CACHE_HOME = f.cache;
+  t.after(() => { if (before === undefined) delete process.env.XDG_CACHE_HOME; else process.env.XDG_CACHE_HOME = before; });
+  const chain = f.start('--items', 'a,b');
+  const written = [...files('a'), ...files('b')];
+  for (const file of written) f.write(file, 'module.exports = 1;\n');
+  f.accepted(chain, written);
+  assert.equal(f.verify('--items', 'a,b').code, 0);
+  f.land(...written);
+  const { gitLines } = lib;
+  const current = dispatch.currentRecords;
+  let [diffs, reads] = [0, 0];
+  lib.gitLines = (tree, args, ...rest) => { if (args[0] === 'diff') diffs += 1; return gitLines(tree, args, ...rest); };
+  dispatch.currentRecords = (...args) => { reads += 1; return current(...args); };
+  t.after(() => { lib.gitLines = gitLines; dispatch.currentRecords = current; });
+  const asked = (seen) => { [diffs, reads] = [0, 0]; return ['a', 'b'].map((id) => proofAtHead(f.root, 'alpha', id, null, seen)); };
+  const apart = asked();
+  assert.deepEqual(apart.map(({ state }) => state), ['current', 'current']);
+  assert.equal(diffs, 2);
+  assert.deepEqual(asked(new Map()).map(({ state, paths }) => [state, paths]), apart.map(({ state, paths }) => [state, paths]));
+  assert.equal(diffs, 1, 'what changed since the baseline was listed once for the two items');
+  f.write('a/f0.cjs', 'module.exports = 2;\n');
+  f.land('a/f0.cjs');
+  assert.deepEqual(asked(new Map()).map(({ state, beyond }) => [state, beyond]), [['stale', undefined], ['stale', undefined]]);
+  assert.deepEqual([diffs, reads], [0, 0], 'a proof of other bytes is told by its hash');
+});
+
+test('a landing is refused on the proofs whose bytes are gone before any other is asked, and names those it did not ask', (t) => {
+  const f = fixture(t, ITEMS);
+  const before = process.env.XDG_CACHE_HOME;
+  process.env.XDG_CACHE_HOME = f.cache;
+  t.after(() => { if (before === undefined) delete process.env.XDG_CACHE_HOME; else process.env.XDG_CACHE_HOME = before; });
+  for (const id of ['a', 'b']) {
+    const dispatchId = f.start('--item', id);
+    f.write(`${id}/f0.cjs`, 'module.exports = 1;\n');
+    f.accepted(dispatchId, [`${id}/f0.cjs`]);
+    assert.equal(f.verify(id).code, 0);
+    f.land(`${id}/f0.cjs`);
+  }
+  const config = { ...lib.readConfig(f.root), real_app: { prove: 'node walk.cjs', paths: ['a/**', 'b/**'] } };
+  const refused = () => { try { refuseUnproven(f.root, ['a', 'b'], {}, config); } catch (error) { return error; } return null; };
+  const both = refused();
+  assert.equal(both.code, 'ITEM_PROOF_OWED');
+  assert.match(both.message, /nothing integrated: a: [^;]*; b: [^;]*; then /);
+  f.write('b/f0.cjs', 'module.exports = 2;\n');
+  f.land('b/f0.cjs');
+  const { code, exit, message } = refused();
+  assert.deepEqual([code, exit], ['ITEM_PROOF_OWED', 3]);
+  assert.match(message, /nothing integrated: b: its proof \S+ was taken over an older state of its paths, run [^;]*; not asked yet: a; then /);
+});
--- a/S/run-item-proof.cjs
+++ b/S/run-item-proof.cjs
@@ -149,6 +149,35 @@
  */
 const itemOwns = (tree, intent, id) => [...(((lib.readItemSpec(tree, intent, id).manifest || {}).ownership || {}).editable || []), ...dispatchClaims(tree, intent, id)];
 
+/** What `ask` says of a proof, asked once for all items proven as one unit while `seen` lasts: one pass over them, with no check, no fold and no write in it. */
+function onceFor(seen, what, intent, { items, diff }, ask) {
+  const unit = JSON.stringify([what, intent, items, diff]);
+  if (!seen.has(unit)) seen.set(unit, ask());
+  return seen.get(unit);
+}
+
+/** Whether the paths of a proof hold the bytes at HEAD that it was taken over. It reads nobody's ownership, so it comes before what does. */
+const bytesHold = (tree, intent, proof, seen) => onceFor(seen, 'bytes', intent, proof, () => {
+  const { from, paths, sha256: proven } = proof.diff;
+  return lib.git(tree, ['rev-parse', '--verify', '--quiet', `${from}^{commit}`], { tolerate: true }) !== null && headDiffHash(tree, from, paths) === proven;
+});
+
+/** `files`, which gives the paths an item of a proof owns, and `beyond`, those of its items that changed since its baseline outside its paths. */
+const ownedSince = (tree, intent, proof, seen) => onceFor(seen, 'owned', intent, proof, () => {
+  const { items, diff: { from, paths } } = proof;
+  const known = new Map();
+  const files = (id) => known.get(id) || known.set(id, itemOwns(tree, intent, id)).get(id);
+  const [owns, held] = [lib.owner(items.flatMap(files), tree), new Set(paths)];
+  const changed = lib.gitLines(tree, ['diff', '--name-only', '--no-renames', from, 'HEAD'], { tolerate: true });
+  return { files, beyond: changed.filter((entry) => !held.has(entry) && !inLedger(entry) && owns(entry)) };
+});
+
+/** Whether the proof of `item` is on record and of the bytes HEAD holds, by its hash alone. */
+function provenBytes(tree, intent, item, seen) {
+  const proof = readItemProof(tree, intent, item);
+  return Boolean(proof && proof.diff) && bytesHold(tree, intent, proof, seen);
+}
+
 /**
  * The proof of `item` as its review would read it, at HEAD, where the review reads the item.
  * `current` when it was taken over the item's paths as HEAD holds them: its baseline is a
@@ -162,9 +191,10 @@
  * the proof's, cut to the item's own for a batch, `guarded` its guards and reworded switch-offs, and `explained` what it excused.
  * The real-app run is judged apart, in `prove`: on a host with `real_app.prove` in `config` (the
  * tree's own config when none is given), why a current proof holds no run of the journeys its diff
- * changed, or no proof of an item owning a journey is on record, else null (run-real-app-prove.cjs).
+ * changed, or no proof of an item owning a journey is on record, else null (run-real-app-prove.cjs). `seen` is one Map for one
+ * pass over several items: what is true of a proof is then asked once for all items it checked.
  */
-function proofAtHead(tree, intent, item, config = null) {
+function proofAtHead(tree, intent, item, config = null, seen = new Map()) {
   const file = proofPath(tree, intent, item);
   const proof = readItemProof(tree, intent, item);
   const host = config || lib.readConfig(tree);
@@ -172,14 +202,8 @@
   if (!proof.diff) return { state: 'none', file, items: [item], prove: null };
   const { items, diff: { from, paths } } = proof;
   const stale = { state: 'stale', file, items };
-  if (!lib.git(tree, ['rev-parse', '--verify', '--quiet', `${from}^{commit}`], { tolerate: true })) return stale;
-  const known = new Map();
-  const files = (id) => known.get(id) || known.set(id, itemOwns(tree, intent, id)).get(id);
-  const owns = lib.owner(items.flatMap(files), tree);
-  const changed = lib.gitLines(tree, ['diff', '--name-only', '--no-renames', from, 'HEAD'], { tolerate: true })
-    .filter((entry) => !inLedger(entry) && owns(entry));
-  if (headDiffHash(tree, from, paths) !== proof.diff.sha256) return stale;
-  const beyond = changed.filter((entry) => !paths.includes(entry));
+  if (!bytesHold(tree, intent, proof, seen)) return stale;
+  const { files, beyond } = ownedSince(tree, intent, proof, seen);
   if (beyond.length > 0) return { ...stale, beyond };
   const own = items.length > 1 ? paths.filter(lib.owner(files(item), tree)) : paths;
   return { state: 'current', file, items, from, paths: own, explained: proof.explained, guarded: (proof.tests_changed || {}).guarded || [], prove: owedProof(tree, host, proof, file, () => []) };
@@ -488,4 +512,4 @@
   };
 }
 
-module.exports = { TAIL_LINES, diffHash, itemOwns, parseCounts, proofAtHead, proofPath, readItemProof, tailLines, verifyItem };
+module.exports = { TAIL_LINES, diffHash, itemOwns, parseCounts, proofAtHead, proofPath, provenBytes, readItemProof, tailLines, verifyItem };
--- a/S/run-prove-owed.cjs
+++ b/S/run-prove-owed.cjs
@@ -76,12 +76,13 @@
 
 /**
  * Why HEAD holds no passed prove of the item, `{ why, items }` with `items` the unit its verify-item
- * call names, or null when it does or the item owes none. `red` and `what` say that the proof does not stand.
+ * call names, or null when it does or the item owes none. `red` and `what` say that the proof does not stand. `seen` is
+ * proofAtHead's, for a caller that asks this of several items in one pass.
  */
-function proveOwed(tree, intentId, itemId, config) {
+function proveOwed(tree, intentId, itemId, config, seen) {
   if (!proves(tree, intentId, itemId, config)) return null;
   const { proofAtHead, readItemProof } = itemProofs();
-  const { state, file, items, prove, beyond } = proofAtHead(tree, intentId, itemId, config);
+  const { state, file, items, prove, beyond } = proofAtHead(tree, intentId, itemId, config, seen);
   const proof = readItemProof(tree, intentId, itemId);
   if (state === 'stale') {
     return proveStands(tree, intentId, proof, beyond, config) ? null : { why: `its proof ${file} was taken over an older state of its paths`, items };
@@ -163,18 +164,22 @@
  */
 function refuseUnproven(tree, ids, options, config, after = null) {
   if (ids.length === 0) return [];
-  const past = [];
   const ledger = lib.readLedger(tree);
-  const lines = ids.flatMap((id) => {
-    const intent = ledger.intents.find((entry) => (!options.intent || entry.id === options.intent) && entry.items.some((item) => item.id === id));
-    if (isComplete(intent.items.find((item) => item.id === id).status)) return [];
-    const owed = proveOwed(tree, intent.id, id, config);
-    if (owed) return [`${id}: ${owed.why}${owed.red ? ', so send the red to its builder, then run' : ', run'} ${verifyItemCall(tree, owed.items)}`];
-    past.push(...redPast(tree, { intent, item: { id }, config }));
-    return [];
+  const seen = new Map();
+  const open = ids.map((id) => ({ id, intent: ledger.intents.find((entry) => (!options.intent || entry.id === options.intent) && entry.items.some((item) => item.id === id)) }))
+    .filter(({ id, intent }) => !isComplete(intent.items.find((item) => item.id === id).status));
+  const owedOf = (some) => some.flatMap(({ id, intent }) => {
+    const owed = proveOwed(tree, intent.id, id, config, seen);
+    return owed ? [`${id}: ${owed.why}${owed.red ? ', so send the red to its builder, then run' : ', run'} ${verifyItemCall(tree, owed.items)}`] : [];
   });
-  if (lines.length === 0) return past;
-  throw new RunError(`${after ? `${after}, so ` : ''}item prove owed, nothing integrated: ${lines.join('; ')}; then ${integrateAgainCall(tree, ids, options.since)}`,
+  // Who owns what changed is asked over the whole diff, so an item whose proof is gone by its bytes alone is told before that.
+  const stale = open.filter(({ id, intent }) => !itemProofs().provenBytes(tree, intent.id, id, seen));
+  const first = owedOf(stale);
+  const rest = open.filter((one) => !stale.includes(one));
+  const lines = first.length > 0 ? first : owedOf(rest);
+  if (lines.length === 0) return open.flatMap(({ id, intent }) => redPast(tree, { intent, item: { id }, config }));
+  const unasked = first.length > 0 && rest.length > 0 ? `; not asked yet: ${rest.map(({ id }) => id).join(', ')}` : '';
+  throw new RunError(`${after ? `${after}, so ` : ''}item prove owed, nothing integrated: ${lines.join('; ')}${unasked}; then ${integrateAgainCall(tree, ids, options.since)}`,
     'ITEM_PROOF_OWED', 3);
 }
 
```
