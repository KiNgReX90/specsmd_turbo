# Handoff: a path granted on a dispatch of several items counts for each of them, so one journey line owes every item a real-app prove

Row 0ez, at the tip `fc6d91b7` and in every version. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

`run.cjs grant` puts a path on the whole dispatch, and nothing says which of its items the path is for. `dispatchClaims` (`S/run-review-span.cjs:93`) gives a claimed path to the item whose spec owns it. A granted path is in no spec, so it goes to every item of the dispatch. When it lies under `real_app.paths`, each of them owes `real_app.prove` before its clean record and its landing (`proves`, `S/run-prove-owed.cjs:41`), and each review is sent a file the item never touched.

## Evidence

Delta, `a-scan-finds-what-ships-and-the-check-asks-the-right-question`, mail 50. Dispatch `8a455367-8839-46e6-af95-aad651384cd5` joined 13 items at 2026-12-26T05:53:01Z for one correction. The grant of `integration/corpus-watch.test.mjs` at 05:53:11Z was for one line of one item. All 13 then owed the walk.

Way round today: none after the grant. Before it, send the correction that needs the path out on a dispatch of its own.

## How to fix

`grant <dispatch-id> --path <file> --item <id>`: the grant's entry keeps the item, and the path counts as that item's as if its spec held it. The other items of the dispatch claim nothing over it. Without `--item` nothing changes. An item the dispatch does not cover is refused by name.

Tried with the diff below. The new test in `run-review-joined-claims.test.cjs` is red at `fc6d91b7`. Green with it: that file 6 of 6, `run-grant` 15, `run-item-proof-chain-paths` 3, `run-item-proof-granted` 7. The rest of the suite did not run with it.

```diff
--- a/S/run-grant.cjs
+++ b/S/run-grant.cjs
@@ -10,6 +10,9 @@
  * granted path from one the dispatch started with. The item spec is never edited: the item
  * commit holds only code, and its review binds only code.
  *
+ * On a dispatch of several items `--item <id>` says which of them the path is for. It is then that item's as if
+ * its spec held it (`dispatchClaims` in run-review-span.cjs), so the others owe nothing over it, no real-app prove either.
+ *
  * An attempt whose builder edits less than its items own is signed with that alone (`narrowed`), and
  * a grant widens it like any other.
  *
@@ -30,7 +33,7 @@ const { refuseOtherRecord } = require('./run-worktrees.cjs');
 const { RunError } = lib;
 
 const SIGNER = 'orchestrator';
-const USAGE = 'grant <dispatch-id> --path <file> --tree <dir>';
+const USAGE = 'grant <dispatch-id> --path <file> [--item <id>] --tree <dir>';
 
 /** The grant entries a dispatch record carries, oldest first. */
 function grantsOf(record) {
@@ -168,9 +171,10 @@ function grant(id, options) {
   // Under the lock of every step that writes a record: an accept or a carry beside it would save the record without this grant.
   const { saved, named, owned } = dispatch.withSequenceLock(tree, () => {
     const { record, named: dispatched } = grantable(dispatch, tree, id);
+    if (options.item && !dispatch.itemsOf(record).includes(options.item)) throw dispatch.refuse(`grant ${file} --item ${options.item}: ${dispatched} does not cover it`);
     const already = lib.ownedBy(file, record.assignment.ownership.editable, tree);
     if (!already) checkBeside(dispatch, tree, record, file);
-    const entry = { path: file, signer: SIGNER, dispatch: id, granted_at: new Date().toISOString() };
+    const entry = { path: file, ...(options.item ? { item: options.item } : {}), signer: SIGNER, dispatch: id, granted_at: new Date().toISOString() };
     return { named: dispatched, owned: already, saved: already ? record : dispatch.saveDispatch(tree, {
       ...record,
       assignment: { ...record.assignment, ownership: withGrants(record.assignment.ownership, [entry]) },
@@ -179,7 +183,7 @@ function grant(id, options) {
   return {
     exit: 0,
     payload: { dispatch_id: id, path: file, granted: grantsOf(saved), started: startedWith(saved), tree },
-    out: [owned ? `${named} already owns ${file}` : `granted ${file} to ${named}`],
+    out: [owned ? `${named} already owns ${file}` : `granted ${file} to ${named}${options.item ? `, for ${options.item} alone` : ''}`],
   };
 }
 
--- a/S/run-review-joined-claims.test.cjs
+++ b/S/run-review-joined-claims.test.cjs
@@ -73,6 +73,27 @@ test('one review step reads what a joined lineage claims and whether a builder o
   assert.equal(walks, 1);
 });
 
+test('a path granted for one item of a joined dispatch is claimed by that item alone, and one granted for none by each', (t) => {
+  const f = pair(t);
+  const id = f.start('--items', 'a,b');
+  const granted = f.call('grant', id, '--path', `${f.root}/walk.test.cjs`, '--item', 'b', '--tree', f.root);
+  assert.equal(granted.code, 0, granted.out);
+  assert.equal(f.call('grant', id, '--path', `${f.root}/both.cjs`, '--tree', f.root).code, 0);
+  for (const file of ['a.cjs', 'b.cjs', 'walk.test.cjs', 'both.cjs']) f.write(file, 'once\n');
+  f.accepted(id, ['a.cjs', 'b.cjs', 'walk.test.cjs', 'both.cjs']);
+  assert.deepEqual(dispatchClaims(f.root, 'alpha', 'a'), ['a.cjs', 'both.cjs']);
+  assert.deepEqual(dispatchClaims(f.root, 'alpha', 'b'), ['b.cjs', 'both.cjs', 'walk.test.cjs']);
+  // A correction carries the grant and the item it is for.
+  const next = f.start('--items', 'a,b');
+  f.write('walk.test.cjs', 'twice\n');
+  f.accepted(next, ['walk.test.cjs']);
+  assert.deepEqual(dispatchClaims(f.root, 'alpha', 'a'), ['a.cjs', 'both.cjs']);
+  assert.deepEqual(dispatchClaims(f.root, 'alpha', 'b'), ['b.cjs', 'both.cjs', 'walk.test.cjs']);
+  const refused = f.call('grant', f.start('--items', 'a,b'), '--path', `${f.root}/late.cjs`, '--item', 'c', '--tree', f.root);
+  assert.equal(refused.code, 2, refused.out);
+  assert.match(refused.out, /--item c: dispatch \S+ for a, b does not cover it/);
+});
+
 test('a grant whose own attempt left the cache is claimed where a later record carries it', (t) => {
   const f = pair(t);
   const first = f.start('--item', 'a');
--- a/S/run-review-span.cjs
+++ b/S/run-review-span.cjs
@@ -77,7 +77,7 @@ function attemptsBehind(tree, record) {
     const members = attempts(tree, record);
     const known = new Set(members.map((entry) => entry.dispatchId));
     walked.set(id, members.map((entry) => ({
-      items: dispatch.itemsOf(entry), files: claimsOf(entry, known), phase: entry.phase, tier: entry.tier, head: (entry.beforeSnapshot || {}).head_sha,
+      items: dispatch.itemsOf(entry), files: claimsOf(entry, known), granted: grantsOf(entry), phase: entry.phase, tier: entry.tier, head: (entry.beforeSnapshot || {}).head_sha,
     })));
   }
   return walked.get(id);
@@ -85,18 +85,20 @@ function attemptsBehind(tree, record) {
 
 /**
  * The paths any dispatch of the item claimed, grants included, outside the ledger. A dispatch of a
- * chain claims for every item it built, so a path another item of the chain owns by its spec, and
- * this one does not, is that item's. An attempt before the join that made the chain claims for the
+ * chain claims for every item it built, so a path another item of the chain owns by its spec or was granted
+ * for (`grant --item`), and this one does not, is that item's. An attempt before the join that made the chain claims for the
  * items it covered and no other. A tree with no dispatch record, as one the released flow built,
  * claims nothing.
  */
 function dispatchClaims(tree, intentId, itemId) {
   const specs = new Map();
-  const owns = (id) => specs.get(id) || specs.set(id, specOwned(tree, intentId, id)).get(id);
+  const owns = (id) => specs.get(id) || specs.set(id, [...specOwned(tree, intentId, id),
+    ...behind.flatMap(({ granted }) => granted.filter((entry) => entry.item === id).map((entry) => entry.path))]).get(id);
   const records = dispatch.currentRecords(tree)
     .filter((record) => record.assignment && record.assignment.intent === intentId && dispatch.itemsOf(record).includes(itemId));
+  const behind = records.flatMap((record) => attemptsBehind(tree, record));
   const claimed = new Set();
-  for (const { items, files } of records.flatMap((record) => attemptsBehind(tree, record)).filter((attempt) => attempt.items.includes(itemId))) {
+  for (const { items, files } of behind.filter((attempt) => attempt.items.includes(itemId))) {
     const others = items.filter((id) => id !== itemId).flatMap(owns);
     for (const file of files) {
       if (inLedger(file)) continue;
--- a/S/run.cjs
+++ b/S/run.cjs
@@ -107,7 +107,7 @@ const USAGE = `INFERNO orchestrator runner
   node run.cjs dispatch-log <intent-id> --item <id> | --items <a,b> --no-builder [--accept-outside] [--tree <dir>] the one no builder takes, over accepted dispatches alone: it joins their items into one chain, or takes a grant for a path one of them claimed
   node run.cjs dispatch-log <intent-id> --tier oracle [--item <id>] [--again <dispatch-id> | --new "<what differs>"] [--tree <dir>] log an oracle ask, print its agent, model, effort and dispatch id
   node run.cjs accept-dispatch <dispatch-id> --changed-paths <json-array> [--tree <dir>] freeze the result it reported
-  node run.cjs grant <dispatch-id> --path <file> [--tree <dir>] add one file to a running dispatch's ownership, signed by the orchestrator
+  node run.cjs grant <dispatch-id> --path <file> [--item <id>] [--tree <dir>] add one file to a running dispatch's ownership, signed by the orchestrator, for one of its items alone
   node run.cjs carry <intent-id> --out <file> [--tree <dir>] the intent's dispatch records in one file outside the repository, for the machine its run branch goes on at, and that file's digest
   node run.cjs carry <intent-id> --in <file> --digest <sha256> [--tree <dir>] take them in there before the first dispatch-log, by the digest the other call printed: checked whole, then signed again; 2 refused, nothing written
   node run.cjs wait-agent <agent-id>[:<line>] ... [--minutes <n>] block on background or resumed subagents of a Claude host until the first hands back, read from that line of its transcript: 0 its message, 3 no transcript within 5 min, 4 none yet (default 9 min, at most 55)
```
