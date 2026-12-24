# Handoff: verify-item lets a fold explain a path for the item's whole window, so a sibling's uncommitted edit there makes the fold's change an older item's outside path, and a committed edit no dispatch made there passes

Row 0cn. Met on the first host on 2026-12-02 at 20:01Z by the Omega session of `every-rules-watch-finding-is-resolved-by-its-kind-and-the-rules-are-re-verified-and-published-every-28-days`, on the build at `a8873ebb`, and reproduced on Alpha with the flow's own fixture on that build and on the tip `4c7e1fc4`, which holds `S/run-attribute.cjs`, `S/run-peers.cjs` and `S/run-fold.cjs` byte for byte.

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of the tip.

## What is wrong

`foldedSince` (`S/run-attribute.cjs:45-59`, its one caller `:114`) collects, once for the whole window since the item's baseline, every path the base changed in a fold range (`:54-55`), and leaves out every path that is dirty now (`:52`, `git diff --name-only HEAD` plus untracked files). `unexplainedChanges` (`S/run-peers.cjs:255-282`) then skips such a path in every stretch of the snapshot timeline when the item does not claim it (`:268`), and flags any other stretch at a path that no run claims (`:259-263`, `:271-277`). The dirty test stands in for the function's own promise, "and nothing changed since" (`S/run-attribute.cjs:46`). It is wrong both ways:

1. **A sibling's uncommitted edit voids the fold.** A sibling that owns the path edits it after the fold and is accepted, not yet committed. The path is dirty, so it is not folded. The fold's stretch then has no run that claims the path, the sibling's run closes that stretch unclaimed, and the older item reads the base's change as its own outside path. The fold explains that stretch and the sibling's run the next one. Once the sibling commits, the path is clean and folded again, and the same verify-item passes.
2. **A committed edit no dispatch made passes.** A clean folded path is skipped in every later stretch too, so a commit after the fold that no dispatch made at that path is never flagged. `verifyDispatch`'s own rule says any other commit since the baseline "counts like an uncommitted change" (`S/run-attribute.cjs:79-80`). The same edit uncommitted is flagged (case d below), so the guard holds only until someone commits.

## Evidence

On Omega, from the run's dispatch records, `git` in the session's tree and the orchestrator's transcript, all on 2026-12-02, UTC:

- 18:20:33Z: item `rwr-the-queue-routes-every-open-finding-by-kind` is dispatched (`42003bee`, baseline `3efe55773`, seq 17), in one record with `rwr-a-missed-day-of-the-watch-or-the-resolver-shows`. Neither owns `docs/MACHINES.md`.
- 18:21:58Z: fold `54b778b22` (main at `23891fa41`), which does not touch the file.
- 19:08:39Z: fold `ae8161568`, second parent `6a9385ea9` on main, brings `c243342d2` ("Delta has weston", 3 lines added to `docs/MACHINES.md`). In the records the file goes from `b73ce6cf` at seq 22 to `cc324fb6` at seq 23, and no run spans that stretch.
- 19:37:22Z: the queue item's correction (`57522288`) starts at `09fdb7cb8`, seq 24.
- 19:39:35Z: the sibling `rwr-alpha-starts-the-resolver-every-day` (`1ecd0158`, seq 26), which owns `docs/MACHINES.md`, starts. At 19:46:07Z it adds 15 lines to the file.
- 19:59:43Z: both are accepted, the queue item at seq 27, the sibling at seq 28 with the file claimed and uncommitted.
- 20:01:26Z: `verify-item --items` over the queue item, the sibling and a third item exits 2 with `outside ... ownership.editable: docs/MACHINES.md`. Item by item at 20:02:34Z only the queue item is refused, since the other two start after the fold.
- 20:03:48Z: `f928fc283` commits the sibling, its 15 lines of `docs/MACHINES.md` included.
- 20:03:57Z: verify-item of the queue item exits 0, "ownership clean since 3efe55773".

The cost on the host: 2.5 min (20:01:26Z to 20:03:57Z) and 15 tool calls of the orchestrator, most of them reading `run-item-proof`, `run-attribute` and `run-peers` to find the way. Nothing was lost.

Reproduced on Alpha at 20:14Z on 2026-12-02 with the test at the end of this file, built on `S/run-attribution-fixture.cjs` from the case "a sibling verified after an earlier item landed and the base was folded in" (`S/run-attribution-peers.test.cjs:70`). The build at `a8873ebb` and the tip gave the same exits for verify-item of item A, which was accepted and landed before main changed `m.txt` and the run folded main:

| Case | After the fold | Exit | `outside` |
| --- | --- | --- | --- |
| (a) | sibling B, which owns `m.txt`, edits it and is accepted, uncommitted | 2 | `m.txt` |
| (a2) | as (a), with a correction of A running beside B, as on Omega | 2 | `m.txt` |
| (b) | as (a), after B's edit lands | 0 | none |
| (c) | B accepted with no edit | 0 | none |
| (d) | an uncommitted edit to `m.txt` that no dispatch made | 2 | `m.txt` |
| (e) | a committed edit to `m.txt` that no dispatch made | 0 | none |

## How to fix

1. **One reader, asked per stretch.** `unexplainedChanges` asks for each stretch whether a fold explains an unclaimed path's change, in place of one set for the whole window. A new `foldReader(tree, base)` in `S/run-fold.cjs` answers it, and `foldedSince` goes. It follows the path along the first-parent line from `before.head_sha` to `after.head_sha`. The path's state may move only at a commit that takes the base in (`foldRanges` up to that commit, through its `at`, `:35`), and only when the base's range changed the path. The state it ends on must be the one `after` holds.
2. **The fold's own bytes are read as they stand, never merged again.** A conflict that somebody resolved by hand in the merge is no clean merge. A test that merges both sides again, as `foldedAlone` does (`S/run-fold.cjs:154-169`), would make every hand-resolved path an outside path of each older item that neither owns nor claims it. Today those items pass (case f below). The item that claims the path still answers for the resolution, through `foldedAlone` at `S/run-attribute.cjs:103` (rows 0bb and 0cj).
3. **What stays outside.** An edit a fold makes to a path the base did not change, a commit of anybody else, and a change after the last fold. A later change to a folded path is judged in its own stretch like any other path: a run that claims it explains it, and a change no run claims is flagged, committed or not.

The change, as it ran on Alpha on 2026-12-24 in a copy of the tip's `S/`. It applies with `git apply` from the repository root:

```diff
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-attribute.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-attribute.cjs
@@ -12,7 +12,7 @@ const path = require('path');
 
 const lib = require('./run-lib.cjs');
 const dispatch = require('./run-dispatch.cjs');
-const { foldRanges, foldedAlone } = require('./run-fold.cjs');
+const { foldReader, foldedAlone } = require('./run-fold.cjs');
 const { grantedPaths } = require('./run-grant.cjs');
 const { ownershipOverlaps, unexplainedChanges } = require('./run-peers.cjs');
 const { siblingCommits, siblingLines } = require('./run-sibling.cjs');
@@ -42,21 +42,6 @@ function gitNames(tree, args) {
   return (lib.git(tree, [...args, '-z']) || '').split('\0').filter(Boolean);
 }
 
-/**
- * Paths the fold of `base` brought in since the baseline at `head` and nothing changed since:
- * what the base changed in each fold range (run-fold.cjs), merged or fast-forwarded.
- */
-function foldedSince(tree, head, base) {
-  const ranges = foldRanges(tree, head, base);
-  if (ranges.length === 0) return new Set();
-  const dirty = new Set([...gitNames(tree, ['diff', '--name-only', '--no-renames', 'HEAD']), ...gitNames(tree, ['ls-files', '--others', '--exclude-standard'])]);
-  const folded = new Set();
-  for (const { held, tip } of ranges) {
-    for (const file of gitNames(tree, ['diff', '--name-only', '--no-renames', held, tip])) if (!dirty.has(file)) folded.add(file);
-  }
-  return folded;
-}
-
 /**
  * Paths `info/exclude` hides now that are new or changed since the baseline and that a
  * `.gitignore` or the user's global ignore file does not hide anyway. Another worktree's line
@@ -111,7 +96,7 @@ function verifyDispatch(tree, record, specEditable, options = {}) {
   }
   const after = (run, file) => run.start > record.acceptedSnapshot.seq &&
     siblings.some((entry) => entry.file === file && entry.items.some((id) => dispatch.itemsOf(run.peer).includes(id)));
-  const folded = foldedSince(tree, own.before.head_sha, options.base);
+  const folded = foldReader(tree, options.base);
   const peers = options.peers || dispatch.currentRecords(tree).filter((entry) => entry.phase === 'accepted');
   const flagged = unexplainedChanges(tree, own, editable, peers, snapshot, folded, options.open || [], after);
   const owned = (file) => lib.ownedBy(file, editable, tree) && lib.ownedBy(file, record.assignment.ownership.editable, tree);
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-fold.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-fold.cjs
@@ -17,6 +17,7 @@ const { createHash } = require('crypto');
 const { spawnSync } = require('child_process');
 
 const lib = require('./run-lib.cjs');
+const { identity } = require('./run-snapshot.cjs');
 const { parseAddedLines } = require('./run-test-files.cjs');
 
 const DIFF_FLAGS = ['--full-index', '--no-renames', '--no-color', '--no-ext-diff', '--no-textconv', '-U0'];
@@ -168,4 +169,53 @@ function foldedAlone(tree, base, accepted, now, file) {
   return sha256(merged) === after.hash;
 }
 
-module.exports = { baseLines, carried, foldRanges, foldedAlone, hunksOf };
+/** `file` at `commit` as a snapshot names it (`identity` in run-snapshot.cjs), its bytes as a checkout writes them. */
+function identityAt(tree, commit, file) {
+  const entry = lib.git(tree, ['--literal-pathspecs', 'ls-tree', commit, '--', file], { tolerate: true });
+  if (!entry) return 'none';
+  const [mode, type, id] = entry.split(/\s/);
+  if (type === 'commit') return `commit ${id} -`;
+  const read = mode === '120000' ? ['cat-file', 'blob', id] : ['cat-file', '--filters', `${commit}:${file}`];
+  const bytes = spawnSync('git', read, { cwd: tree, maxBuffer: 256 * 1024 * 1024 }).stdout;
+  return `${mode === '120000' ? 'symlink' : 'file'} ${sha256(bytes)} ${mode === '100755' ? 'x' : '-'}`;
+}
+
+/**
+ * Whether a fold of `base` made the change of a path between two snapshots, as a function of the
+ * two and the path. The state the earlier one holds moves along the first-parent line between their
+ * heads only at a commit that takes the base in (`foldRanges` up to that commit, merged or
+ * fast-forwarded), and only at a path the base's range changed. That commit's bytes are read as
+ * they stand, so a conflict resolved by hand is the fold's. An edit a fold makes to a path the base
+ * did not change, any other commit's change, and a change after the last fold are not the fold's.
+ */
+function foldReader(tree, base) {
+  const known = new Map();
+  const names = (left, right) => (lib.git(tree, ['diff', '--name-only', '--no-renames', '-z', left, right]) || '').split('\0').filter(Boolean);
+  const steps = (from, to) => {
+    if (foldRanges(tree, from, base, to).length === 0) return [];
+    return lib.gitLines(tree, ['rev-list', '--first-parent', '--reverse', '--parents', `${from}..${to}`]).map((row) => {
+      const [commit, first] = row.split(' ');
+      const changed = new Set(names(first, commit));
+      const ranges = changed.size === 0 ? [] : foldRanges(tree, first, base, commit);
+      return { commit, first, changed, taken: new Set(ranges.flatMap(({ held, tip }) => names(held, tip))) };
+    });
+  };
+  return (before, after, file) => {
+    const [from, to] = [before.head_sha, after.head_sha];
+    if (from === to) return false;
+    const key = `${from} ${to}`;
+    if (!known.has(key)) known.set(key, steps(from, to));
+    let state = identity(before, file);
+    let folded = false;
+    for (const { commit, first, changed, taken } of known.get(key)) {
+      const next = changed.has(file) ? identityAt(tree, commit, file) : state;
+      if (next === state) continue;
+      if (!taken.has(file) || identityAt(tree, first, file) !== state) return false;
+      state = next;
+      folded = true;
+    }
+    return folded && state === identity(after, file);
+  };
+}
+
+module.exports = { baseLines, carried, foldRanges, foldReader, foldedAlone, hunksOf, identityAt };
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-peers.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-peers.cjs
@@ -248,7 +248,7 @@ function runAt(runs, before, after, file, claimed) {
 
 /**
  * The paths that nobody's changes since the item's first baseline leave on other bytes. `now`
- * is the tree as verify-item reads it, and `folded` the paths the fold of the base brought in.
+ * is the tree as verify-item reads it, and `folded` tells whether a fold of the base made a change.
  * `peers` are accepted records, `open` the records still running beside the item, and `excused`
  * the overlaps a sibling's commit explains.
  */
@@ -265,7 +265,7 @@ function unexplainedChanges(tree, own, editable, peers, now, folded, open, excus
     const [before, after] = [timeline[index - 1], timeline[index]];
     for (const file of dispatch.snapshotDelta(before, after, true)) {
       const claimed = own.claimed.includes(file);
-      if (folded.has(file) && !claimed) continue;
+      if (!claimed && folded(before, after, file)) continue;
       const run = runAt(runs, before, after, file, claimed);
       if (run) checkPeerChange(tree, own, run, file, excused);
       if (run || claimed) {
```

**Neighbours.** Build this row first of the rows that change attribution.

- Row 0ah's `dispatch-log` check (its point 1) and row 0av's accept check (its point 1) each ask whether a change is the fold's. Both call `foldReader`, so one owner answers it.
- Row 0aw uses `identityAt` from this change.
- Row 0ah's diff changes neighbouring lines of `S/run-peers.cjs` and `S/run-attribute.cjs`, so `git apply` refuses the second of the two. Both changes stay, merged by hand.
- Row 0cw skips a ledger path one line above the changed line in `unexplainedChanges`.

The test, in `S/run-attribution-peers.test.cjs` beside the case at `:70`, with the fixture's `start`, `write`, `accepted`, `land`, `moveBase` and a merge of main: cases (a), (a2), (b) and (c) above exit 0 with nothing outside, and (d) and (e) exit 2 with `m.txt` outside. Three more cases pass on the tip and must stay green:

- (f) `b` lands an edit of `m.txt`, main changes the same line, and the merge is resolved by hand. verify-item of `a` exits 0.
- (g) The base adds one file, deletes one and makes one executable. verify-item of `a` exits 0.
- (h) The merge commit also edits `other.cjs`, which the base did not change. verify-item of `a` exits 2 with that file outside.

With the change (a), (a2) and (e) turned, and (b), (c), (d), (f), (g) and (h) held (Alpha, 2026-12-24). So did a base rebased after the fold, a base commit dropped after it, an octopus merge, and a merge of a branch that had folded the base. `S/run-attribution-rewritten.test.cjs` pins forms like these four. The flow's own test files were not run with it: run `run-attribution*`, `run-fold*`, `run-peers*` and `run-sibling*` first.

## Until it is built

When verify-item names as outside a path that a fold of the base changed inside the item's window, while a sibling that owns the path holds an accepted, uncommitted edit to it, the orchestrator verifies that sibling and commits it first, then verifies the item again. A committed edit no dispatch made at a folded path stays unseen until the fix, so the orchestrator makes no change of its own between dispatches, as row 0ah already asks.

## The reproduction

Save it as `run-fold-dirty.test.cjs` in `S/` of the build to test, and run `node --test --test-reporter=tap run-fold-dirty.test.cjs` there, about 5 s. Each case prints its exit and its `outside` list as a diagnostic. Its assertions hold the build's exits today. With the fix, (a), (a2) and (e) turn, and the lines that assert them are the ones to flip.

```js
'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');

const { fixture } = require('./run-attribution-fixture.cjs');

const ITEMS = { a: ['a.cjs'], b: ['b.cjs', 'm.txt'] };

/** Item A dispatched, accepted and landed; then main changes m.txt and the intent branch folds main. */
function foldedAfterA(t) {
  const f = fixture(t, ITEMS);
  const one = f.start('--item', 'a');
  f.write('a.cjs', 'module.exports = 2;\n');
  f.accepted(one, ['a.cjs']);
  f.land('a.cjs');
  f.moveBase('m.txt', 'moved on the base\n');
  f.git('merge', '-q', '--no-edit', 'main');
  return f;
}

function report(t, name, result) {
  const data = result.data || {};
  t.diagnostic(`case ${name}: exit=${result.code} outside=${JSON.stringify(data.outside)} unreported=${JSON.stringify(data.unreported)}`);
  return data;
}

test('(a) sibling B owns m.txt, dispatched after the fold, edits it and is accepted, uncommitted', (t) => {
  const f = foldedAfterA(t);
  const two = f.start('--item', 'b');
  f.write('m.txt', 'written by b\n');
  f.accepted(two, ['m.txt']);
  const result = f.verify('a');
  const data = report(t, 'a', result);
  assert.equal(result.code, 2, result.out);
  assert.deepEqual(data.outside, ['m.txt']);
});

test('(a2) as on Omega: a correction of A runs beside B after the fold, B uncommitted', (t) => {
  const f = foldedAfterA(t);
  const fix = f.start('--item', 'a');
  const two = f.start('--item', 'b');
  f.write('a.cjs', 'module.exports = 3;\n');
  f.write('m.txt', 'written by b\n');
  f.accepted(fix, ['a.cjs']);
  f.accepted(two, ['m.txt']);
  const result = f.verify('a');
  const data = report(t, 'a2', result);
  assert.equal(result.code, 2, result.out);
  assert.deepEqual(data.outside, ['m.txt']);
});

test('(b) the same after B\'s edit is committed', (t) => {
  const f = foldedAfterA(t);
  const two = f.start('--item', 'b');
  f.write('m.txt', 'written by b\n');
  f.accepted(two, ['m.txt']);
  f.land('m.txt');
  const result = f.verify('a');
  const data = report(t, 'b', result);
  assert.equal(result.code, 0, result.out);
  assert.deepEqual(data.outside, []);
});

test('(c) control: the fold with B dispatched and accepted but no edit by B', (t) => {
  const f = foldedAfterA(t);
  const two = f.start('--item', 'b');
  f.accepted(two, []);
  const result = f.verify('a');
  const data = report(t, 'c', result);
  assert.equal(result.code, 0, result.out);
  assert.deepEqual(data.outside, []);
});

test('(d) control: after the fold, an uncommitted edit to m.txt that no dispatch made', (t) => {
  const f = foldedAfterA(t);
  f.write('m.txt', 'written by nobody\n');
  const result = f.verify('a');
  const data = report(t, 'd', result);
  assert.equal(result.code, 2, result.out);
  assert.deepEqual(data.outside, ['m.txt']);
});

test('(e) after the fold, a committed edit to m.txt that no dispatch made: passes, a hole', (t) => {
  const f = foldedAfterA(t);
  f.write('m.txt', 'written by nobody\n');
  f.land('m.txt');
  const result = f.verify('a');
  const data = report(t, 'e', result);
  assert.equal(result.code, 0, result.out);
  assert.deepEqual(data.outside, []);
});
```
