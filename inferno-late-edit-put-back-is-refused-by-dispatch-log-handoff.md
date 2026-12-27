# Handoff: verify-item says to put a late edit back, and dispatch-log refuses exactly that

Row 0fu, at main `09172333`, here the tip. It is the same at `80fe3051`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

Accepted bytes changed since their accept, and no dispatch made the change. `verify-item` refuses and names a way back: put the file back to what was accepted, log a dispatch, make the change again (`changedSinceAccept`, `S/run-outside.cjs:127`).

`dispatch-log` holds the tree to something else, to the newest snapshot any dispatch took (`refuseUndispatched`, `S/run-dispatch-doors.cjs`). When another item's dispatch ran after the edit, that snapshot holds the edited bytes. The file that was put back as told is now the one that "changed since the last dispatch of this tree", and `dispatch-log` says to put the edit back in. The two refusals send a session round in a circle.

## Evidence

- The first host, 27 December 2026, intent `what-the-maker-types-survives-a-save-a-hidden-question-an-unreadable-journal-and-an-exit`, its item 6. `verify-item` printed "set aside first: git checkout ..., then run ... dispatch-log", and `dispatch-log` refused that state. The session got on with a dispatch no builder takes, over the bytes as they stood, and an accept that lists them.
- The same in the flow's own fixture. Item a lands. Item b is dispatched, `a.cjs` is edited meanwhile, and b is accepted. `verify-item a` prints the way back, and run as printed its second call exits 2.

## How to fix

1. `changedSinceAccept` measures the change against the snapshot that `dispatch-log` measures against (`lastSnapshot`, which moves to `S/run-dispatch.cjs` so that both read one).
2. What changed after that snapshot is put back to it, as now.
3. When nothing did, nothing is put back, and the calls are those the session found: a dispatch no builder takes, the accept with the paths, and `verify-item`.

The item's review reads the edit as any other: its files moved since the review, so one is owed again. The item whose dispatch ran meanwhile still reads the edit as outside, with the calls it prints today.

What must not change: an edit made after the last dispatch goes the way it goes now, with the same words. A fold resolved by hand keeps its own text (`resolvedByHand`, `S/run-fold-hand.cjs`).

**A commit outside every item.** The host met the same refusal over a file that no item owns: a line the orchestrator wrote in a document of the project, between two dispatches. `dispatch-log` refuses each later dispatch, and what it names ends in a grant for a path that is nobody's work. This is right as far as it goes, since each older item reads the change as outside. The refusal could name what works: such a line is committed on the base and folded in, or written after the last dispatch. The diff does not hold this.

Tried with the diff below. The new test is red at the tip and green with it. It runs the calls as they are printed, and one more edit on top. Green with this diff and that of row 0ft in one tree: `run-attribution*`, `run-carry*`, `run-dispatch*`, `run-fold-hand`, `run-grant*`, `run-peers*` and `run-sibling*`, 36 files with 375 cases. The rest of the suite did not run with it.

```diff
--- a/S/run-attribute.cjs
+++ b/S/run-attribute.cjs
@@ -113,7 +113,7 @@ function readHistory(tree, record, own, specEditable, snapshot, options) {
     const byHand = resolvedByHand(tree, own, options.base, moved, snapshot);
     const other = moved.filter((file) => !byHand.files.includes(file));
     if (other.length === 0) throw refuse(byHand.text);
-    throw changedSinceAccept(tree, own, other, byHand.text);
+    throw changedSinceAccept(tree, own, other, snapshot, byHand.text);
   }
   const after = (run, file) => run.start > record.acceptedSnapshot.seq &&
     siblings.some((entry) => entry.file === file && entry.items.some((id) => dispatch.itemsOf(run.peer).includes(id)));
--- a/S/run-attribution-gap.test.cjs
+++ b/S/run-attribution-gap.test.cjs
@@ -210,6 +210,30 @@ test('verify-item names the way back for a correction made before its dispatch-l
   }
 });
 
+test('a late edit that another dispatch left in the tree is not put back, and run as told the calls clear the item', (t) => {
+  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs'] });
+  round(f, 'a', { 'a.cjs': 'a\n' });
+  f.land('a.cjs');
+  const two = f.startOverlapping('b');
+  f.write('a.cjs', 'edited while b ran\n');
+  f.write('b.cjs', 'b\n');
+  f.accepted(two, ['b.cjs']);
+  f.land('a.cjs', 'b.cjs');
+  const refused = f.verify('a');
+  assert.equal(refused.code, 2, refused.out);
+  assert.match(refused.out, /DISPATCH_PROOF\] accepted dispatch bytes changed at a\.cjs: /);
+  assert.doesNotMatch(refused.out, /set aside|git checkout/);
+  passes(runCalls(f, printedCalls(refused.out)));
+  assert.equal(fs.readFileSync(path.join(f.root, 'a.cjs'), 'utf8'), 'edited while b ran\n');
+  // The same with one more edit since: that one alone is put back, and both are carried.
+  f.write('a.cjs', 'edited once more\n');
+  const twice = f.verify('a');
+  assert.match(twice.out, /A correction already made is set aside first: git checkout [0-9a-f]{40} -- a\.cjs, then run/);
+  f.git('checkout', ...twice.out.match(/git checkout ([0-9a-f]{40}) -- (a\.cjs)/).slice(1, 2), '--', 'a.cjs');
+  assert.equal(fs.readFileSync(path.join(f.root, 'a.cjs'), 'utf8'), 'edited while b ran\n');
+  assert.equal(f.asPrinted(printedCalls(twice.out)[0]).code, 0);
+});
+
 test('a link that changed since its accept is told to be put back as it was, since no commit is searched for one', (t) => {
   const f = fixture(t, { a: ['a.cjs', 'link'] });
   const link = path.join(f.root, 'link');
--- a/S/run-dispatch-doors.cjs
+++ b/S/run-dispatch-doors.cjs
@@ -47,14 +47,6 @@ function refuseLost(tree, intent, items, { previous }) {
   }
 }
 
-/** The newest snapshot any record of the tree names, whole, or null when none does or HEAD is no longer built on its commit. */
-function lastSnapshot(tree, records) {
-  const taken = records.flatMap((record) => [record.beforeSnapshot, record.acceptedSnapshot]).filter((snapshot) => snapshot && Number.isInteger(snapshot.seq));
-  if (taken.length === 0) return null;
-  const last = taken.reduce((left, right) => (right.seq > left.seq ? right : left));
-  return lib.git(tree, ['merge-base', '--is-ancestor', last.head_sha, 'HEAD'], { tolerate: true }) === null ? null : dispatch.listed(tree, last);
-}
-
 /**
  * What the refusal says before its put-back when commits since `from` that changed one of `files` name an item of the
  * ledger in their `Item:` trailer: those commits and the carry of the items' intents. Else nothing. An id that two
@@ -81,7 +73,7 @@ function carriedFirst(tree, intent, files, from) {
 function refuseUndispatched(tree, items, { intent, ownership }, base) {
   const records = dispatch.currentRecords(tree);
   if (records.some((record) => record.phase !== 'accepted')) return;
-  const last = lastSnapshot(tree, records);
+  const last = dispatch.lastSnapshot(tree, records);
   if (!last) return;
   const now = dispatch.captureSnapshot(tree);
   const folded = foldReader(tree, base);
--- a/S/run-dispatch.cjs
+++ b/S/run-dispatch.cjs
@@ -294,6 +294,14 @@ function frozen(tree, options) {
   });
 }
 
+/** The newest snapshot any record of the tree names, whole, or null when none does or HEAD is no longer built on its commit. */
+function lastSnapshot(tree, records) {
+  const taken = records.flatMap((record) => [record.beforeSnapshot, record.acceptedSnapshot]).filter((snapshot) => snapshot && Number.isInteger(snapshot.seq));
+  if (taken.length === 0) return null;
+  const last = taken.reduce((left, right) => (right.seq > left.seq ? right : left));
+  return lib.git(tree, ['merge-base', '--is-ancestor', last.head_sha, 'HEAD'], { tolerate: true }) === null ? null : listed(tree, last);
+}
+
 /** How the records of `intent` come over from the machine that dispatched it, for a refusal of a tree that lacks them. */
 const carryOver = (tree, intent = '<intent-id>') =>
   `When another machine dispatched it, run there: ${carryOutCall(intent)}, then here: ${carryInCall(intent, tree)}`;
@@ -353,6 +361,7 @@ module.exports = {
   effective,
   everyRecord,
   itemsOf,
+  lastSnapshot,
   lastRecord,
   lineage,
   loadDispatch,
--- a/S/run-outside.cjs
+++ b/S/run-outside.cjs
@@ -121,16 +121,22 @@ function putBack(tree, held, files) {
 /**
  * The refusal of accepted bytes that changed at `files` since the accept of `own`'s record, with no
  * dispatch, fold or sibling to explain them. A dispatch-log run now would take a correction already
- * made into its baseline, where no record can claim it, so the way back puts the bytes back first.
- * `more` says what else changed since, on a line of its own.
+ * made into its baseline, where no record can claim it, so the way back puts the bytes back first, to what
+ * the last dispatch of the tree left, which is what dispatch-log holds the tree to. A change that dispatch
+ * left there itself is not put back, or dispatch-log refuses that: a dispatch no builder takes carries it.
+ * `now` is the tree as verify-item reads it, and `more` says what else changed since, on a line of its own.
  */
-function changedSinceAccept(tree, own, files, more = '') {
+function changedSinceAccept(tree, own, files, now, more = '') {
   const mine = dispatch.itemsOf(own.record);
+  const last = dispatch.lastSnapshot(tree, dispatch.currentRecords(tree)) || own.record.acceptedSnapshot;
+  const late = files.filter((file) => !dispatch.same(dispatch.listed(tree, last), now, file));
+  const log = chainDispatchCall(tree, own.record.assignment.intent, mine, false);
+  const ends = `${acceptDispatchCall(tree, ID, JSON.stringify(files))}; then ${verifyItemCall(tree, mine)}${more && `\n${more}`}`;
+  const way = late.length > 0
+    ? `A correction already made is set aside first: ${putBack(tree, last, late)}, then run ${log}; then make the correction again and, with the dispatch_id it prints, ${ends}`
+    : `The last dispatch of this tree (seq ${last.seq}) left ${them(files)} so, and nothing is put back. When the change is right, a dispatch no builder takes carries ${them(files)}: run ${log}; then ${ends}`;
   return dispatch.refuse(`accepted dispatch bytes changed at ${files.join(', ')}: run dispatch-log before a correction resumes the builder, ` +
-    'then accept-dispatch its result\n' +
-    `A correction already made is set aside first: ${putBack(tree, own.record.acceptedSnapshot, files)}, ` +
-    `then run ${chainDispatchCall(tree, own.record.assignment.intent, mine, false)}; then make the correction again and, with the dispatch_id ` +
-    `it prints, ${acceptDispatchCall(tree, ID, JSON.stringify(files))}; then ${verifyItemCall(tree, mine)}${more && `\n${more}`}`);
+    `then accept-dispatch its result\n${way}`);
 }
 
 module.exports = { changedSinceAccept, outsideLines, putBack };
```
