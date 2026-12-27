# Handoff: a file an item takes on later without changing it overlaps with the item that changed it long before

Row 0ft, at main `09172333`, here the tip. It is the same at `80fe3051`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

A dispatch may take on a file it does not change. `accept-dispatch` then keeps that path as `carried`: it changed since the item's first attempt, and not since this one began (`frozen`, `S/run-dispatch.cjs:268`). The usual case is a fold that a person resolved by hand. `verify-item` prints that very route for it, a dispatch no builder takes.

`windows` (`S/run-peers.cjs:125`) lets every attempt before it in the lineage claim that path too, back to the first. One of those may have run beside another item that changed the file itself. That earlier attempt neither reported the file nor owned it. The other item is then refused, `dispatch ownership overlaps at ...`, with the two made into one chain as the only way on.

No order of landing clears it. `integratedBefore` (`S/run-sibling.cjs`) excuses a run that landed before the item took the path. It helps the item that took the file on later, and not the one that changed it first.

## Evidence

- The first host, 27 December 2026, 09:08Z, on `80fe3051`, intent `real-app-tests-wait-on-one-readiness-contract-and-live-on-the-cheapest-layer`. A test file was resolved by hand in a fold, and a dispatch over eight items took it on without changing it. The first attempt in the lineage of the eight, of 1 December, had run beside the first attempt of two other items, which changed that file. `verify-item --no-prove` of those two refused with `DISPATCH_PROOF` at it. The host had to join the ten into one chain, which undid a split it had made on purpose: they prove and land together since.
- The same in the flow's own fixture. Items a and b are dispatched beside each other, and a changes `shared.cjs`. The base changes it too, the fold is resolved by hand, and b, which owns the file by then, takes it on without a change. `verify-item a` refuses, and `verify-item b` passes.

## How to fix

1. `windows` keeps such a claim apart as `lent`: a path an accepted attempt has only because a later one carried it, which it neither reported nor owned.
2. A lent claim yields where the item under review changed that path itself: one of its accepted attempts ran across that stretch and lists the path as changed (`runsAcross`, `runAt`).

What must not change:

- A lent claim still tells every other item who made the change. That is what the carry is for: an attempt that left a path out of its report, and a later one that puts it right.
- An attempt nobody accepted claims what its successors claim, as it does now.
- An earlier attempt that owned the path when it ran keeps its full claim, so two items that both could write it are still held against each other.
- Two dispatches that both report the file as changed are an overlap.

What it takes away: one refusal, in the case where the earlier attempt did write in the other item's file, and a later attempt of it carried that. The accept of that attempt could not tell either. Without the later carry nothing told it before, and with it both items carry the file to their own reviewers.

Tried with the diff below. It adds two tests. The first is red at the tip and green with it. The second is green at both, and red once either half of the lent claim is left out: that it was not owned, and that it yields only where the reviewed item changed the path. Green with this diff and that of row 0fu in one tree: `run-attribution*`, `run-carry*`, `run-dispatch*`, `run-fold-hand`, `run-grant*`, `run-peers*` and `run-sibling*`, 36 files with 375 cases. The rest of the suite did not run with it.

```diff
--- a/S/run-attribution-peers.test.cjs
+++ b/S/run-attribution-peers.test.cjs
@@ -7,7 +7,7 @@ const fs = require('node:fs');
 const path = require('node:path');
 const test = require('node:test');
 
-const { fixture } = require('./run-attribution-fixture.cjs');
+const { fixture, spec } = require('./run-attribution-fixture.cjs');
 
 test('a batch dispatched item by item is reviewed as one, each item against its own dispatch', (t) => {
   const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs'] });
@@ -52,6 +52,59 @@ test('a partial correction is judged on the files it changed and the first attem
   assert.match(refused.out, /no dispatch patch: b\.cjs/);
 });
 
+test('a file an item takes on later without changing it is no overlap with the item that changed it beside its first attempt', (t) => {
+  const f = fixture(t, { a: ['a.cjs', 'shared.cjs'], b: ['b.cjs'] });
+  const one = f.start('--item', 'a');
+  const two = f.start('--item', 'b');
+  for (const file of ['a.cjs', 'shared.cjs', 'b.cjs']) f.write(file, 'module.exports = 2;\n');
+  f.accepted(one, ['a.cjs', 'shared.cjs']);
+  f.accepted(two, ['b.cjs']);
+  f.git('add', '-A');
+  f.git('commit', '-qm', 'both\n\nItem: a');
+  // The base changes the file as well, a person resolves the fold, and each of the two takes the file on as it stands then.
+  f.moveBase('shared.cjs', 'module.exports = 9;\n');
+  assert.throws(() => f.git('merge', '-q', '--no-edit', 'main'));
+  f.write('shared.cjs', 'module.exports = 29;\n');
+  f.write('.specs-inferno/intents/alpha/work-items/b.md', spec('b', ['b.cjs', 'shared.cjs']));
+  f.git('add', '-A');
+  f.git('commit', '-qm', 'the fold\n\nItem: b');
+  for (const item of ['b', 'a']) {
+    f.accepted(f.call('dispatch-log', 'alpha', '--items', item, '--no-builder', '--tree', f.root).data.dispatch_id, ['shared.cjs']);
+  }
+  for (const item of ['a', 'b']) {
+    const result = f.verify(item);
+    assert.equal(result.code, 0, `${item}: ${result.out}`);
+    assert.deepEqual([result.data.outside, result.data.unreported], [[], []]);
+  }
+});
+
+test('a path a later attempt carries for its first is still told to the item beside that one, and held against one that could write it too', (t) => {
+  // Nobody owned stray.cjs when a's builder wrote it. Its later accept says so, and b, which did not change it, reads that.
+  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs'] });
+  const one = f.start('--item', 'a');
+  const two = f.start('--item', 'b');
+  for (const file of ['a.cjs', 'b.cjs', 'stray.cjs']) f.write(file, 'module.exports = 2;\n');
+  f.acceptedPast(one, ['a.cjs']);
+  f.accepted(two, ['b.cjs']);
+  f.write('.specs-inferno/intents/alpha/work-items/a.md', spec('a', ['a.cjs', 'stray.cjs']));
+  f.git('add', '-A');
+  f.git('commit', '-qm', 'both');
+  const carry = (g, file) => g.accepted(g.call('dispatch-log', 'alpha', '--items', 'a', '--no-builder', '--tree', g.root).data.dispatch_id, [file]);
+  carry(f, 'stray.cjs');
+  const beside = f.verify('b');
+  assert.deepEqual([beside.code, beside.data && beside.data.outside], [0, []], beside.out);
+  // Both owned shared.cjs while both ran, and a's first accept left it out.
+  const g = fixture(t, { a: ['a.cjs', 'shared.cjs'], b: ['b.cjs', 'shared.cjs'] });
+  const [three, four] = [g.startOverlapping('a'), g.startOverlapping('b')];
+  for (const file of ['a.cjs', 'b.cjs', 'shared.cjs']) g.write(file, 'module.exports = 2;\n');
+  g.acceptedPast(three, ['a.cjs']);
+  g.acceptedPast(four, ['b.cjs', 'shared.cjs']);
+  g.git('add', '-A');
+  g.git('commit', '-qm', 'both');
+  carry(g, 'shared.cjs');
+  assert.match(g.verify('b').out, /DISPATCH_PROOF\] dispatch ownership overlaps at shared\.cjs/);
+});
+
 test('a correction cannot launder an escape its first attempt made', (t) => {
   const f = fixture(t, { a: ['a.cjs'] });
   const first = f.start('--item', 'a');
--- a/S/run-peers.cjs
+++ b/S/run-peers.cjs
@@ -117,7 +117,8 @@ function ranBesideAt(covers, run, own, file) {
  * The windows the attempts of a peer lineage ran in. An accepted attempt runs from its baseline
  * to its acceptance and claims what it changed. An attempt nobody accepted runs until the next
  * attempt started, and claims what the attempts after it claim, back to the nearest accepted
- * one. A path an attempt carried is claimed by every attempt before it in the lineage. The tail
+ * one. A path an attempt carried is claimed by every attempt before it in the lineage, and is `lent` to an
+ * accepted one that neither reported nor owned it: such a claim yields where the reviewed item changed the path itself. The tail
  * of an `open` lineage, still running, runs to the end of the timeline, and it and every attempt
  * nobody accepted before it, back to the nearest accepted one, claim every path the tail's frozen
  * ownership covers. Such a claim is `frozen`: it yields to a path the reviewed item claims.
@@ -128,6 +129,7 @@ function windows(tree, peer, open = false) {
   const byId = new Map(members.map((member) => [member.dispatchId, member]));
   const next = successors(members);
   const claims = new Map(members.map((member) => [member, new Set(member.phase === 'accepted' ? dispatch.claimedPaths(member) : [])]));
+  const lent = new Map(members.map((member) => [member, new Set()]));
   for (const member of members.filter((entry) => entry.phase === 'accepted')) {
     const reported = [...dispatch.claimedPaths(member), ...(member.completion.carried || [])];
     const queue = [...(member.previous || [])];
@@ -145,7 +147,10 @@ function windows(tree, peer, open = false) {
       const prior = byId.get(queue.shift());
       if (!prior || seen.has(prior)) continue;
       seen.add(prior);
-      for (const file of member.completion.carried) claims.get(prior).add(file);
+      for (const file of member.completion.carried) {
+        if (prior.phase === 'accepted' && !claims.get(prior).has(file) && !covers(prior, file)) lent.get(prior).add(file);
+        claims.get(prior).add(file);
+      }
       queue.push(...(prior.previous || []));
     }
   }
@@ -157,7 +162,7 @@ function windows(tree, peer, open = false) {
     claims.set(member, frozen);
     unaccepted.push(...(member.previous || []).map((id) => byId.get(id)));
   }
-  return members.map((member) => ({ peer, ...span(member, next), claims: claims.get(member), owned: (file) => answersFor(covers, member, next, file) }));
+  return members.map((member) => ({ peer, ...span(member, next), claims: claims.get(member), lent: lent.get(member), owned: (file) => answersFor(covers, member, next, file) }));
 }
 
 /** The paths the accepted attempts among `members` changed or carried. */
@@ -261,10 +266,16 @@ function layout(tree, own, peers, open, now, editable = []) {
   return { runs, attempts, timeline: [...[...snapshots.keys()].sort((left, right) => left - right).map((seq) => snapshots.get(seq)), now] };
 }
 
-/** The peer runs across the stretch between two neighbouring snapshots that claim `file`. A frozen claim yields to a path the item claims. */
-function runsAcross(runs, before, after, file, claimed) {
-  return runs.filter((entry) => entry.start <= before.seq && after.seq <= entry.end && entry.claims.has(file) &&
-    !(claimed && entry.claims.frozen));
+/** Whether a run lay across the stretch between two neighbouring snapshots. */
+const across = (run, before, after) => run.start <= before.seq && after.seq <= run.end;
+
+/**
+ * The peer runs across the stretch between two neighbouring snapshots that claim `file`. A frozen claim yields to a path the
+ * item claims, and a lent one to a path that `made` tells the item changed itself in that stretch.
+ */
+function runsAcross(runs, before, after, file, claimed, made = false) {
+  return runs.filter((entry) => across(entry, before, after) && entry.claims.has(file) &&
+    !(claimed && entry.claims.frozen) && !(made && entry.lent.has(file)));
 }
 
 /**
@@ -272,9 +283,9 @@ function runsAcross(runs, before, after, file, claimed) {
  * across that stretch and claims the path, an overlap that `excused` does not explain before a run
  * beside the item, and that before one after it.
  */
-function runAt(runs, before, after, file, claimed, excused) {
-  const across = runsAcross(runs, before, after, file, claimed);
-  return across.find((entry) => entry.overlaps(file) && !excused(entry, file)) || across.find((entry) => entry.beside) || across[0];
+function runAt(runs, before, after, file, claimed, excused, made) {
+  const found = runsAcross(runs, before, after, file, claimed, made);
+  return found.find((entry) => entry.overlaps(file) && !excused(entry, file)) || found.find((entry) => entry.beside) || found[0];
 }
 
 /**
@@ -323,7 +334,8 @@ function unexplainedChanges(tree, own, editable, peers, now, folded, open, excus
         close(file);
         continue;
       }
-      const run = runAt(runs, before, after, file, claimed, excused);
+      const made = attempts.some((own) => across(own, before, after) && own.member.phase === 'accepted' && dispatch.claimedPaths(own.member).includes(file));
+      const run = runAt(runs, before, after, file, claimed, excused, made);
       if (run) checkPeerChange(tree, own, run, file, excused, strays);
       if (run || claimed) {
         close(file, run ? dispatch.identity(after, file) : null);
@@ -335,10 +347,9 @@ function unexplainedChanges(tree, own, editable, peers, now, folded, open, excus
       const last = stretch.parts[stretch.parts.length - 1];
       const part = last && last.apart === apart ? last : { apart, found, changes: [] };
       if (part !== last) stretch.parts.push(part);
-      const across = (run) => run.start <= before.seq && after.seq <= run.end;
       // An open record's accepted attempts are no run of the builder it still waits for.
-      const ran = runs.filter((run) => across(run) && (run.peer.phase === 'accepted' || run.claims.frozen)).map((run) => run.peer.dispatchId);
-      part.changes.push({ from: before.seq, to: after.seq, during: attempts.some(across), ran });
+      const ran = runs.filter((run) => across(run, before, after) && (run.peer.phase === 'accepted' || run.claims.frozen)).map((run) => run.peer.dispatchId);
+      part.changes.push({ from: before.seq, to: after.seq, during: attempts.some((run) => across(run, before, after)), ran });
       part.left = stretch.left = left;
       stretches.set(file, stretch);
     }
```
