# Handoff: a fold that changes somebody else's case voids the walk of every item that changed a case

Row 0fo, at main `80fe3051`, here the tip. It is the same at `12ef5060`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

A proof holds one hash over the diff of all its paths, and `proofAtHead` (`S/run-item-proof.cjs:181`) reads it as stale once one byte of them moved. `proveStands` (`S/run-prove-owed.cjs:71`) can leave the real-app run standing over a fold. It lets the item's other paths move as a clean fold or a sibling's case block moves them (`foreignSince`), and asks for the same bytes on every path in the proof's own diff.

A case registry (config `cases.files`) is one file that every intent writes in. An item that changes its own case has that file in its diff. So a landing on the base that touches any case voids the item's walk at the next fold, and the record and the landing both ask for a new one (`ITEM_PROOF_OWED`). The item's review survives that same fold (`itemReviewCurrent`). Only its walk does not.

## Evidence

- The first host, Delta, 27 December 2026, on `80fe3051`. Two items were proven together over 32 paths, and their walk was green at 03:16:24Z. The fold of 04:33:25Z changed one of the 32 paths, the registry. No case it moved is one that the two items changed or name. Integrate refused with `ITEM_PROOF_OWED`. The second walk ran from 04:36:25Z to 05:41:31Z, 3,904 s, of which 830 s were its lane and the rest was the machine's line.
- What moved in the registry came from two landings: the cases of an intent that shipped that night, 27 lines in and 13 out, and fourteen texts of one line. Either one alone voids the walk.
- Replayed on those commits in a scratch clone, with the proof set back to what the first walk proved: the tip owes a walk for both items, the diff below owes none and says so in 0.6 s per item.
- The smallest case: an item changes case TC-001, is proven and reviewed, and the base then changes one step of TC-003. After the fold the tip owes a new walk.

## How to fix

1. `proofAtHead` says of a stale proof whether only case registries among its own paths moved, and since which commit. That commit is the newest on HEAD's first-parent line whose diff over the proof's paths still hashes as the proof's. The proof file needs no new field, and a proof taken before its item's commit is read the same way.
2. `proveStands` leaves the walk standing over such a move when two things hold. Every commit since moved the registry as a clean fold of the base or as a sibling's case block does (`foreignSince`, from that commit). And what is the proven items' own in it reads as it did when it was walked (`ownCasesHold`, new): each case their diff changed, each case a spec of theirs names, and the lines outside every case once their diff changed those.
3. The answer is one for all items of a proof, so it is asked once per pass, under the `seen` of row 0fi. A joint proof would otherwise ask it for each of its items, over each of its items.

Point 2 needs its second half. `foreignSince` takes a clean fold whole and reads no case of it. With `foreignSince` alone, as the host asked for it, a landing that rewrites the last step of the item's own case leaves the walk of the old text standing. The second new test is red on that.

What must not change: any other path of the proof's diff that moved owes a new walk, and so does a commit of the intent on a case that nobody names. A red run and a run of another command stand for nothing. A review still goes out on a current proof only, so its cheap half runs again after such a fold.

What it takes away: a walk is no longer repeated when only cases of others moved. The run read none of them for this item, and a fold that moves sources outside the item leaves it standing today. What still catches a wrong case there is the landing's case check, the commands the landing runs on the folded tree, and the lanes the gate walks on the tree that ships.

Decided: a case the item's spec names holds its text even when the item did not change it. It is then owed a walk as it reads now. In a registry the item did not change at all such a case may move today, and that stays.

Tried with the diff below, which lies over row 0fi's: both change `proofAtHead` and `proveOwed`. Two new tests in `run-item-prove-order.test.cjs`. The first is red at the tip, the second holds what must stay owed, before and after. Green over the nine open diffs: `run-item-prove-order` 14, `run-item-proof-walks` 3, `run-item-proof` 8, `run-review-prove-at-record` 17, `run-prove-void` 15, `run-review-fold` 19, `run-integrate-review` 10. Green without them, on the tip alone: the first, third, fourth and sixth of these, and `run-prove-beside` 7, `run-review-dependents` 7, `run-item-check-split` 19, `run-review-commits` 9 and the six other `run-item-proof-*` files. The rest of the suite did not run with it.

```diff
--- a/S/run-item-proof.cjs
+++ b/S/run-item-proof.cjs
@@ -77,6 +77,7 @@ const { changedPaths, treeOf } = require('./run-gate.cjs');
 const { guardWords, testsChanged } = require('./run-test-changes.cjs');
 const { baseTips } = require('./run-test-put-back.cjs');
 const { owedProof, proveItem, voidedBy } = require('./run-real-app-prove.cjs');
+const { registriesOf } = require('./run-review-hash.cjs');
 const { dispatchClaims } = require('./run-review-span.cjs');
 const { checksOf, checksRead, reportChecks, runItemChecks } = require('./run-item-check.cjs');
 const { noVerdictLine } = require('./run-check-refused.cjs');
@@ -135,10 +136,10 @@ function writeProof(file, proof) {
 
 const sha256 = (text) => createHash('sha256').update(text).digest('hex');
 
-/** The hash `diffHash` gave the item's diff, read once it is committed: from `from` to HEAD over `files`, or null. */
-function headDiffHash(tree, from, files) {
+/** The hash `diffHash` gave the item's diff, read once it is committed: from `from` to `to` over `files`, or null. */
+function headDiffHash(tree, from, files, to = 'HEAD') {
   if (files.length === 0) return sha256('');
-  const result = spawnSync('git', ['diff', ...DIFF_FLAGS, from, 'HEAD', '--', ...files.map(literal)],
+  const result = spawnSync('git', ['diff', ...DIFF_FLAGS, from, to, '--', ...files.map(literal)],
     { cwd: tree, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
   return result.status === 0 ? sha256(result.stdout) : null;
 }
@@ -172,6 +173,21 @@ const ownedSince = (tree, intent, proof, seen) => onceFor(seen, 'owned', intent,
   return { files, beyond: changed.filter((entry) => !held.has(entry) && !inLedger(entry) && owns(entry)) };
 });
 
+/**
+ * What moved of a proof's own paths, when that is case registries alone (config `cases.files`): `{ at, files }`, the newest commit
+ * on HEAD's first-parent line that holds what it proved, and the registries that moved after it. Null when another path moved too.
+ */
+const movedCases = (tree, intent, proof, config, seen) => onceFor(seen, 'cases', intent, proof, () => {
+  const { head, diff: { from, paths, sha256: proved } } = proof;
+  const registries = registriesOf(config).map((entry) => entry.path).filter((file) => paths.includes(file));
+  if (registries.length === 0) return null;
+  const git = (...args) => lib.gitLines(tree, ['--literal-pathspecs', ...args, '--', ...paths], { tolerate: true });
+  const at = [...git('rev-list', '--first-parent', `${head}..HEAD`).slice(1), head].find((commit) => headDiffHash(tree, from, paths, commit) === proved);
+  if (!at) return null;
+  const files = git('diff', '--name-only', '--no-renames', at, 'HEAD');
+  return files.every((file) => registries.includes(file)) ? { at, files } : null;
+});
+
 /** Whether the proof of `item` is on record and of the bytes HEAD holds, by its hash alone. */
 function provenBytes(tree, intent, item, seen) {
   const proof = readItemProof(tree, intent, item);
@@ -185,8 +201,8 @@ function provenBytes(tree, intent, item, seen) {
  * and the diff from it to HEAD over those paths hashes as the proof's. An item owns the paths its
  * spec lists and those a dispatch of it claimed or was granted (`dispatchClaims`), so a commit on
  * a granted file after the proof makes it stale. `stale` for a proof of
- * any other state, with `beyond`, those other paths, when its own still hold what it proved, and
- * `none` when there is no proof or it holds no diff. A path of the ledger (`inLedger`) is in neither
+ * any other state, with `beyond`, those other paths, when its own still hold what it proved or moved in case registries alone,
+ * those as `cases` (`movedCases`), and `none` when there is no proof or it holds no diff. A path of the ledger (`inLedger`) is in neither
  * the proof nor this comparison. `items` are the items the proof checked as one unit, and `paths`
  * the proof's, cut to the item's own for a batch, `guarded` its guards and reworded switch-offs, and `explained` what it excused.
  * The real-app run is judged apart, in `prove`: on a host with `real_app.prove` in `config` (the
@@ -202,7 +218,10 @@ function proofAtHead(tree, intent, item, config = null, seen = new Map()) {
   if (!proof.diff) return { state: 'none', file, items: [item], prove: null };
   const { items, diff: { from, paths } } = proof;
   const stale = { state: 'stale', file, items };
-  if (!bytesHold(tree, intent, proof, seen)) return stale;
+  if (!bytesHold(tree, intent, proof, seen)) {
+    const cases = movedCases(tree, intent, proof, host, seen);
+    return cases ? { ...stale, beyond: ownedSince(tree, intent, proof, seen).beyond, cases } : stale;
+  }
   const { files, beyond } = ownedSince(tree, intent, proof, seen);
   if (beyond.length > 0) return { ...stale, beyond };
   const own = items.length > 1 ? paths.filter(lib.owner(files(item), tree)) : paths;
@@ -512,4 +531,4 @@ function verified(tree, itemId, options) {
   };
 }
 
-module.exports = { TAIL_LINES, diffHash, itemOwns, parseCounts, proofAtHead, proofPath, provenBytes, readItemProof, tailLines, verifyItem };
+module.exports = { TAIL_LINES, diffHash, itemOwns, onceFor, parseCounts, proofAtHead, proofPath, provenBytes, readItemProof, tailLines, verifyItem };
--- a/S/run-item-prove-order.test.cjs
+++ b/S/run-item-prove-order.test.cjs
@@ -282,3 +282,59 @@ test('verify-item --no-prove repeats itself in the calls it prints, and never th
   assert.equal(moved.code, 2, moved.out);
   assert.match(moved.out, new RegExp(`^no proof: a\\.cjs written while .* Run it again: ${verifyCall(f, 'a', ' --no-prove')}$`, 'm'));
 });
+
+const REGISTRY = 'integration/TEST-CASES.md';
+const CASES = ['TC-001', 'TC-002', 'TC-003'].map((id) => `### ${id} A case\n1. Open.\n2. Read.\n3. Save.\n4. Close.\n`).join('\n');
+/** `text` with the step `was` of the case `id` reading `now`. */
+const recased = (text, id, was, now) => text.replace(new RegExp(`(### ${id} [^#]*?)${was}`), `$1${now}`);
+
+/** Item a proven and reviewed over its journey and its own case TC-001 of a registry the host names, its spec naming TC-002; proven before its commit with `early`. */
+function cased(t, early = false) {
+  const f = seeded(t);
+  configure(f, `${HOST}${PATHS}  ${f.prove(0)}cases:\n  files:\n    - path: ${REGISTRY}\n      case: '^### (TC-\\d+)'\n`);
+  f.moveBase(REGISTRY, CASES);
+  f.git('merge', '-q', '--no-edit', 'main');
+  const spec = '.specs-inferno/intents/alpha/work-items/a.md';
+  f.write(spec, `${fs.readFileSync(path.join(f.root, spec), 'utf8')}\nThe tester walks TC-002.\n`);
+  f.land(spec);
+  const files = { ...CHANGED, [REGISTRY]: recased(CASES, 'TC-001', '1. Open.', '1. Open it.') };
+  work(f, files, { land: !early });
+  assert.equal(whole(f).code, 0);
+  if (early) f.land(...Object.keys(files));
+  lensFiles(f, owedReview(f), 'clean');
+  assert.equal(record(f).code, 0);
+  assert.equal(owes(f), null);
+  return f;
+}
+
+/** Fold a base that holds `files` into the item's branch. */
+function folded(f, files) {
+  for (const [file, body] of Object.entries(files)) f.moveBase(file, body);
+  f.git('merge', '-q', '--no-edit', 'main');
+  return owes(f);
+}
+
+test('a fold that changes only a case of others leaves standing the prove of an item that changed the same registry, and lands it with no second one', (t) => {
+  for (const early of [false, true]) {
+    const f = cased(t, early);
+    const walked = f.heads();
+    assert.equal(folded(f, { [REGISTRY]: recased(CASES, 'TC-003', '4. Close.', '4. Quit.') }), null);
+    assert.equal(folded(f, { [REGISTRY]: `Read this first.\n\n${recased(CASES, 'TC-003', '4. Close.', '4. Leave.')}\n### TC-004 A new case\n1. Open.\n` }), null);
+    f.moveBase(REGISTRY, `Read this first.\n\n${CASES}`);
+    const landed = f.human('integrate', '--item', 'a', '--tree', f.root);
+    assert.equal(landed.code, 0, landed.out);
+    assert.deepEqual(f.heads(), walked, 'no second prove');
+  }
+});
+
+test('a change to a case the item changed or its spec names, to another path of the prove\'s diff, or by the item itself, owes a new prove', (t) => {
+  const older = /was taken over an older state of its paths/;
+  const others = recased(CASES, 'TC-003', '4. Close.', '4. Quit.');
+  assert.match(folded(cased(t), { [REGISTRY]: recased(others, 'TC-001', '4. Close.', '4. Quit.') }).why, older, 'the case it changed, merged in clean');
+  assert.match(folded(cased(t), { [REGISTRY]: recased(others, 'TC-002', '4. Close.', '4. Quit.') }).why, older, 'the case its spec names');
+  assert.match(folded(cased(t), { [REGISTRY]: others, 'a.cjs': FIVE.replace('five', 'moved') }).why, older, 'a source beside the registry');
+  const f = cased(t);
+  f.write(REGISTRY, recased(fs.readFileSync(path.join(f.root, REGISTRY), 'utf8'), 'TC-003', '4. Close.', '4. Quit.'));
+  f.land(REGISTRY);
+  assert.match(owes(f).why, older, 'a case nobody names, by its own hand');
+});
--- a/S/run-prove-owed.cjs
+++ b/S/run-prove-owed.cjs
@@ -21,14 +21,15 @@
  *
  * A fold since the prove leaves it standing when the bytes of the proof's diff are the ones it walked
  * and each other path of the item moved only as the base's or a sibling's (`foreignSince` in
- * run-review-hash.cjs). A fix verdict lands nothing and owes no prove, and an item that owes none passes
+ * run-review-hash.cjs). A case registry in that diff may move the same way, as long as every case that is
+ * the item's own reads as it did (`ownCasesHold`). A fix verdict lands nothing and owes no prove, and an item that owes none passes
  * as before.
  */
 
 const lib = require('./run-lib.cjs');
 const busy = require('./run-busy.cjs');
 const { owedProof, provesItem } = require('./run-real-app-prove.cjs');
-const { foreignSince } = require('./run-review-hash.cjs');
+const { foreignSince, ownCasesHold } = require('./run-review-hash.cjs');
 const { integrateAgainCall, itemReviewCall, recordStartCall, recordWaitCall, verifyItemCall, verifyItemCheapCall } = require('./run-call.cjs');
 const { isComplete } = require('./state-transition.cjs');
 
@@ -66,12 +67,17 @@ function redOf(tree, proof, file) {
 /**
  * Whether the prove of a proof that is no longer current still covers HEAD: it stands and holds the run
  * the host proves now, the proof's own paths hold the bytes it walked, and `beyond`, the other paths of
- * the item that changed since, moved only as a fold of the base or a sibling's case block moves them.
+ * the item that changed since, moved only as a fold of the base or a sibling's case block moves them. So
+ * did `cases`, the case registries among its own paths, and the items' own cases in them read as they did.
  */
-function proveStands(tree, intentId, proof, beyond, config) {
+function proveStands(tree, intentId, proof, { beyond, cases }, config) {
   if (!beyond || !stands(proof) || owedProof(tree, config, proof, '', () => []) !== null) return false;
   const intent = lib.findIntent(lib.readLedger(tree), intentId);
-  return proof.items.every((id) => foreignSince(tree, { intent, item: intent.items.find((one) => one.id === id), config }, proof.head, beyond));
+  const items = proof.items.map((id) => intent.items.find((one) => one.id === id));
+  // No path at all would read as every path.
+  const foreign = (from, files) => files.length === 0 || items.every((item) => foreignSince(tree, { intent, item, config }, from, files));
+  return foreign(proof.head, beyond) && (!cases || (foreign(cases.at, cases.files) &&
+    cases.files.every((file) => ownCasesHold(tree, { intent, items, config }, file, proof.diff.from, cases.at))));
 }
 
 /**
@@ -79,13 +85,15 @@ function proveStands(tree, intentId, proof, beyond, config) {
  * call names, or null when it does or the item owes none. `red` and `what` say that the proof does not stand. `seen` is
  * proofAtHead's, for a caller that asks this of several items in one pass.
  */
-function proveOwed(tree, intentId, itemId, config, seen) {
+function proveOwed(tree, intentId, itemId, config, seen = new Map()) {
   if (!proves(tree, intentId, itemId, config)) return null;
-  const { proofAtHead, readItemProof } = itemProofs();
-  const { state, file, items, prove, beyond } = proofAtHead(tree, intentId, itemId, config, seen);
+  const { onceFor, proofAtHead, readItemProof } = itemProofs();
+  const { state, file, items, prove, beyond, cases } = proofAtHead(tree, intentId, itemId, config, seen);
   const proof = readItemProof(tree, intentId, itemId);
   if (state === 'stale') {
-    return proveStands(tree, intentId, proof, beyond, config) ? null : { why: `its proof ${file} was taken over an older state of its paths`, items };
+    // One answer for every item of the proof: each of them is asked in it.
+    const holds = onceFor(seen, 'prove', intentId, proof, () => proveStands(tree, intentId, proof, { beyond, cases }, config));
+    return holds ? null : { why: `its proof ${file} was taken over an older state of its paths`, items };
   }
   if (state === 'none') return { why: prove || `its proof ${file} holds no diff, since its baseline names no commit: name one with --since`, items };
   if (!stands(proof)) return { ...redOf(tree, proof, file), red: true, items };
--- a/S/run-review-hash.cjs
+++ b/S/run-review-hash.cjs
@@ -291,4 +291,21 @@ function itemReviewCurrent(tree, context) {
     itemReviewCurrent(tree, { ...context, files: files.filter((file) => !lib.inStandards(file)) });
 }
 
-module.exports = { beyondSiblings, filesHash, foreignSince, itemReviewCurrent, withoutDependents };
+/**
+ * Whether what is the proven `items`' own in the registry `file` reads at HEAD as at `at`, the commit their prove walked: each
+ * case block their diff since `from` changed or a spec of theirs names, and the lines outside every block once that diff changed
+ * them. The rest is `foreignSince`'s to judge, which takes a clean fold whole and so reads no block of it.
+ */
+function ownCasesHold(tree, { intent, items, config }, file, from, at) {
+  const registry = registriesOf(config).find((entry) => entry.path === file);
+  const texts = textsAt(tree, [from, at, 'HEAD'], file);
+  if (!registry || texts[1] === null || texts[2] === null) return false;
+  const [before, walked, now] = texts.map((text) => registryView(text || '', registry.opener));
+  const holds = (part, own) => part(now) === part(walked) || (part(walked) === part(before) && !own());
+  const named = items.map((item) => namers({ tree, intent, item }, [at, 'HEAD']));
+  return holds((view) => view.outside, () => false) &&
+    [...new Set([before, walked, now].flatMap((view) => [...view.blocks.keys()]))].every((id) =>
+      holds((view) => (view.blocks.has(id) ? view.blocks.get(id) : null), () => named.some((one) => one.own(id))));
+}
+
+module.exports = { beyondSiblings, filesHash, foreignSince, itemReviewCurrent, ownCasesHold, registriesOf, withoutDependents };
```
