# Handoff: verify-item asks git for the same fold and the disk for the same path once per file, so a joint proof over a long intent waits three minutes before its first check

Row 0ej. Met on the first host on 2026-12-25 and measured there on the tip `12ef5060`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

1. **A fold is read again for every file it brought.** `takes` in `foldReader` (`S/run-fold.cjs:285`) reads the ranges with `step.taken && step.merges ? [] : foldRanges(...)` and returns at `step.taken.has(file)`, before it fills `step.merges`. As long as every path asked for is one the fold took, `step.merges` stays empty, and each path asks `foldRanges` again, some ten git processes a time.
2. **A blob is read once per question.** `holds` (`:211`) starts one or two `git cat-file` per question, and one path asks three or four of them (`stands(is)`, `stands(was)`, the last `holds`). The same blob is read again for each.
3. **An ownership entry is resolved on the disk for every file.** `ownedBy` (`S/run-owned.cjs:130`) calls `realpathSync` and `existsSync` for each entry of the list each time it is asked. `proofAtHead` (`S/run-item-proof.cjs:177`) asks it for every path between the proof's start and HEAD against the claims of every item of the batch. `run-peers.cjs` does so for every path of every snapshot.

The first is new since `b18f0d2f`. The scripts the host runs today, installed from `915c1677`, answer the same question in 27 s.

## Evidence

Measured read-only on Delta (4 cores, nice 19), 2026-12-25 17:55Z to 18:14Z, with each version's own `attribute` and `proofAtHead` over the live run `exploited-again-after-a-correction...` at `ca7422ff6`: seven items in one call, 23 dispatch records of together 285 MB, base `52688e71b`.

| Step | Installed today, `915c1677` | Tip `12ef5060` | Tip with the change below |
| --- | --- | --- | --- |
| `attribute`, before the first check of `verify-item --items` | 25.4 and 27.3 s | 179.7, 181.7 and 178.8 s | 73.5 s |
| `proofAtHead` for one item | 76.6, 80.6 and 86.3 s | 41.9, 43.6 and 44.7 s | 9.8 s |

- The three versions give the same start and the same two paths outside.
- Profile of the tip (`node --cpu-prof`), of 176.5 s in `attribute`: 88 s in `foldRanges` called from `takes`, 48 s in `bytesOf`. Of 42 s in `proofAtHead`: 36 s in `ownedBy`, 31 s of it in `lstat`.
- The run itself met the older half of it: mail 63, 2026-12-25T14:26:31Z, "`review --item` does not come back: I stopped it after 11 minutes at full CPU". Its cause then, each lineage walked once per item, is gone since `93c2246`. What the table shows for `proofAtHead` is what is left.

## How to fix

1. `foldReader` keeps the ranges of a step on the step.
2. `foldReader` keeps the digest of a blob for as long as it lives, by blob id and by how it was read.
3. `owner(editable, tree)` gives a function of the file that resolves each entry once, and a plain path under a plain folder is compared as a prefix. `ownedBy` stays and calls it. The loops of `run-item-proof.cjs` and `run-peers.cjs` take the function.
4. **Not tried:** of the 73.5 s left, 46 s are one `git cat-file` per blob. `foldReader` can read the blobs of a step's changes in one `git cat-file --batch`, and only a blob whose raw bytes do not match needs the `--filters` read. That should bring it under the 27 s of the scripts before.

Tried on a scratch copy: the table's last column, with the same answer. Of the 355 tests in the 40 test files that read folds, peers, proofs and ownership, 184 ran green and none red. That run was stopped halfway because the machine was needed, so the other 171 did not run with the change.

```diff
--- a/S/run-fold.cjs
+++ b/S/run-fold.cjs
@@ -138,6 +138,12 @@ function bytesOf(tree, id, how = ['blob']) {
   return result.status === 0 ? result.stdout : null;
 }
 
+/** The hash of what `bytesOf` reads, or null. */
+function digestOf(tree, id, how) {
+  const bytes = bytesOf(tree, id, how);
+  return bytes === null ? null : sha256(bytes);
+}
+
 /** The newest commit of HEAD's own line since `since`, `since` included, whose `file` hashes to `hash`. */
 function commitHolding(tree, since, file, hash) {
   const commits = [...lib.gitLines(tree, ['rev-list', '--first-parent', `${since}..HEAD`], { tolerate: true }), since];
@@ -208,12 +214,12 @@ function foldedAlone(tree, base, accepted, now, file) {
  * git holds under `mode` and `id`: a file's bytes as git stores them or as a checkout writes them,
  * and a submodule by its commit, or with no checkout of its own, as a fold that adds one leaves it.
  */
-function holds(tree, [mode, id], file, named) {
+function holds(tree, [mode, id], file, named, digest = digestOf) {
   if (!mode || /^0+$/.test(mode)) return named === 'none';
   if (mode === '160000') return [`commit ${id} -`, 'commit null -'].includes(named);
-  const is = (kind, bytes) => bytes !== null && named === `${kind} ${sha256(bytes)} ${mode === '100755' ? 'x' : '-'}`;
-  if (mode === '120000') return is('symlink', bytesOf(tree, id));
-  return is('file', bytesOf(tree, id)) || is('file', bytesOf(tree, id, ['--filters', `--path=${file}`]));
+  const is = (kind, sha) => sha !== null && named === `${kind} ${sha} ${mode === '100755' ? 'x' : '-'}`;
+  if (mode === '120000') return is('symlink', digest(tree, id));
+  return is('file', digest(tree, id)) || is('file', digest(tree, id, ['--filters', `--path=${file}`]));
 }
 
 /** Whether a snapshot that names `file` as `named` holds there what `commit` holds. */
@@ -276,17 +282,24 @@ function mergeOf(tree, ours, tip) {
  */
 function foldReader(tree, base) {
   const known = new Map();
+  // One reading asks for the same blob under several commits, and each ask is a git process.
+  const digests = new Map();
+  const digest = (root, id, how = ['blob']) => {
+    const key = `${id} ${how.join(' ')}`;
+    if (!digests.has(key)) digests.set(key, digestOf(root, id, how));
+    return digests.get(key);
+  };
   const steps = (from, to) => {
     if (foldRanges(tree, from, base, to).length === 0) return [];
     return lib.gitLines(tree, ['rev-list', '--first-parent', '--reverse', `${from}..${to}`])
-      .map((commit) => ({ commit, changes: changesOf(tree, `${commit}^`, commit), taken: null, merges: null }));
+      .map((commit) => ({ commit, changes: changesOf(tree, `${commit}^`, commit), ranges: null, taken: null, merges: null }));
   };
   // Read at the first path that asks: a commit whose paths nobody asks for costs one diff.
   const takes = (step, file) => {
-    const ranges = step.taken && step.merges ? [] : foldRanges(tree, `${step.commit}^`, base, step.commit);
-    step.taken = step.taken || new Set(ranges.flatMap(({ held, tip }) => [...changesOf(tree, held, tip).keys()]));
+    step.ranges = step.ranges || foldRanges(tree, `${step.commit}^`, base, step.commit);
+    step.taken = step.taken || new Set(step.ranges.flatMap(({ held, tip }) => [...changesOf(tree, held, tip).keys()]));
     if (step.taken.has(file)) return true;
-    step.merges = step.merges || ranges.map(({ tip }) => mergeOf(tree, `${step.commit}^`, tip));
+    step.merges = step.merges || step.ranges.map(({ tip }) => mergeOf(tree, `${step.commit}^`, tip));
     return step.merges.some((left) => left(file, step.changes.get(file).is));
   };
   return (before, after, file) => {
@@ -294,14 +307,14 @@ function foldReader(tree, base) {
     const key = `${from} ${to}`;
     if (!known.has(key)) known.set(key, steps(from, to));
     let state = null;
-    const stands = (entry) => (state ? String(state) === String(entry) : holds(tree, entry, file, identity(before, file)));
+    const stands = (entry) => (state ? String(state) === String(entry) : holds(tree, entry, file, identity(before, file), digest));
     for (const step of known.get(key).filter(({ changes }) => changes.has(file))) {
       const { was, is } = step.changes.get(file);
       if (stands(is)) continue;
       if (!takes(step, file) || !stands(was)) return false;
       state = is;
     }
-    return state !== null && holds(tree, state, file, identity(after, file));
+    return state !== null && holds(tree, state, file, identity(after, file), digest);
   };
 }
 
--- a/S/run-item-proof.cjs
+++ b/S/run-item-proof.cjs
@@ -172,13 +172,13 @@ function proofAtHead(tree, intent, item, config = null) {
   if (!lib.git(tree, ['rev-parse', '--verify', '--quiet', `${from}^{commit}`], { tolerate: true })) return stale;
   const known = new Map();
   const files = (id) => known.get(id) || known.set(id, itemOwns(tree, intent, id)).get(id);
-  const owned = items.flatMap(files);
+  const owns = lib.owner(items.flatMap(files), tree);
   const changed = lib.gitLines(tree, ['diff', '--name-only', '--no-renames', from, 'HEAD'], { tolerate: true })
-    .filter((entry) => !inLedger(entry) && lib.ownedBy(entry, owned, tree));
+    .filter((entry) => !inLedger(entry) && owns(entry));
   if (headDiffHash(tree, from, paths) !== proof.diff.sha256) return stale;
   const beyond = changed.filter((entry) => !paths.includes(entry));
   if (beyond.length > 0) return { ...stale, beyond };
-  const own = items.length > 1 ? paths.filter((entry) => lib.ownedBy(entry, files(item), tree)) : paths;
+  const own = items.length > 1 ? paths.filter(lib.owner(files(item), tree)) : paths;
   return { state: 'current', file, items, from, paths: own, explained: proof.explained, guarded: (proof.tests_changed || {}).guarded || [], prove: owedProof(tree, host, proof, file, () => []) };
 }
 
--- a/S/run-lib.cjs
+++ b/S/run-lib.cjs
@@ -433,6 +433,7 @@ module.exports = {
   onPath,
   overlaps: owned.overlaps,
   ownedBy: owned.ownedBy,
+  owner: owned.owner,
   parseYaml,
   primaryRoot,
   readConfig,
--- a/S/run-owned.cjs
+++ b/S/run-owned.cjs
@@ -126,16 +126,35 @@ function overlaps(left, right, tree) {
   return patternsOverlap(pattern(left, tree), pattern(right, tree));
 }
 
-/** Whether `file` falls under one of an item's `ownership.editable` entries. */
-function ownedBy(file, editable, tree) {
-  let target;
-  try {
-    target = canonical(file, tree);
-  } catch (error) {
-    if (error instanceof RunError && /escapes the tree/.test(error.message)) return false;
-    throw error;
-  }
-  return (editable || []).some((entry) => patternsOverlap(target, pattern(entry, tree)));
+/** Whether the path `target` matches `glob`: a plain path under a plain folder is a prefix, anything else a search. */
+function under(target, glob) {
+  const folder = glob.slice(0, -3);
+  if (!glob.endsWith('/**') || GLOB.test(folder) || GLOB.test(target)) return patternsOverlap(target, glob);
+  return target === folder || target.startsWith(`${folder}/`);
 }
 
-module.exports = { canonical, overlaps, ownedBy };
+/**
+ * Whether a file falls under one of the entries `editable`, as a function of the file: the entries are read
+ * from the disk once, so a caller that asks about many files pays for them once.
+ */
+function owner(editable, tree) {
+  const patterns = [];
+  return (file) => {
+    let target;
+    try {
+      target = canonical(file, tree);
+    } catch (error) {
+      if (error instanceof RunError && /escapes the tree/.test(error.message)) return false;
+      throw error;
+    }
+    return (editable || []).some((entry, at) => {
+      patterns[at] = patterns[at] || pattern(entry, tree);
+      return under(target, patterns[at]);
+    });
+  };
+}
+
+/** Whether `file` falls under one of an item's `ownership.editable` entries. */
+const ownedBy = (file, editable, tree) => owner(editable, tree)(file);
+
+module.exports = { canonical, overlaps, ownedBy, owner };
--- a/S/run-peers.cjs
+++ b/S/run-peers.cjs
@@ -139,7 +139,7 @@ function windows(tree, peer, open = false) {
       queue.push(...(prior.previous || []));
     }
   }
-  const frozen = { frozen: true, has: (file) => lib.ownedBy(file, peer.assignment.ownership.editable, tree) };
+  const frozen = { frozen: true, has: lib.owner(peer.assignment.ownership.editable, tree) };
   const unaccepted = open ? [members[0]] : [];
   while (unaccepted.length > 0) {
     const member = unaccepted.shift();
@@ -184,7 +184,7 @@ function histories(tree, own, editable) {
   const trunk = segment(byId, own.record);
   const split = trunk[trunk.length - 1];
   if (!split || (split.previous || []).length < 2) return null;
-  const owned = (file) => lib.ownedBy(file, editable, tree);
+  const owned = lib.owner(editable, tree);
   const along = trunk.map((member) => span(member, next));
   const claimed = claimsOf(trunk);
   const lines = [{ attempts: along, holds: (file) => claimed.has(file) || owned(file) }];
@@ -194,7 +194,8 @@ function histories(tree, own, editable) {
     for (const id of join.previous) {
       const branch = segment(byId, byId.get(id));
       const claims = claimsOf(branch);
-      const ownedHere = (file) => owned(file) && branch.some((member) => lib.ownedBy(file, member.assignment.ownership.editable, tree));
+      const owners = branch.map((member) => lib.owner(member.assignment.ownership.editable, tree));
+      const ownedHere = (file) => owned(file) && owners.some((owns) => owns(file));
       const attempts = [...after, ...branch.map((member) => span(member, next))];
       lines.push({ attempts, holds: (file) => claims.has(file) || ownedHere(file) });
       const end = branch[branch.length - 1];
@@ -228,9 +229,10 @@ function layout(tree, own, peers, open, now, editable = []) {
   const next = successors(own.members);
   const attempts = own.members.map((member) => span(member, next));
   const lines = histories(tree, own, editable);
+  const owned = lib.owner(editable, tree);
   const overlapping = (run) => (lines
     ? (file) => lines.some((line) => line.holds(file) && ranBesideAt(tree, run, line.attempts, file))
-    : (file) => (own.claimed.includes(file) || lib.ownedBy(file, editable, tree)) && ranBesideAt(tree, run, attempts, file));
+    : (file) => (own.claimed.includes(file) || owned(file)) && ranBesideAt(tree, run, attempts, file));
   const runs = [];
   for (const [records, accepted] of [[peers, true], [open, false]]) {
     for (const peer of records) {
@@ -292,6 +294,7 @@ function betweenAttempts(attempts, before, after) {
 function unexplainedChanges(tree, own, editable, peers, now, folded, open, excused) {
   const { runs, attempts, timeline } = layout(tree, own, peers, open, now, editable);
   const [flagged, between] = [new Map(), new Set()];
+  const owned = lib.owner(editable, tree);
   const strays = [];
   const stretches = new Map();
   // `by` is what the run that takes the path over leaves there.
@@ -320,7 +323,7 @@ function unexplainedChanges(tree, own, editable, peers, now, folded, open, excus
       }
       const [found, left] = [before, after].map((snapshot) => dispatch.identity(snapshot, file));
       const stretch = stretches.get(file) || { found, parts: [] };
-      const apart = betweenAttempts(attempts, before, after) && !lib.ownedBy(file, editable, tree);
+      const apart = betweenAttempts(attempts, before, after) && !owned(file);
       const last = stretch.parts[stretch.parts.length - 1];
       const part = last && last.apart === apart ? last : { apart, found, changes: [] };
       if (part !== last) stretch.parts.push(part);
```

**The test that pins it.** A fixture folds a base that changed 40 files into an intent, and asks `foldReader` for each of them. Count the git processes with a `git` on `PATH` that logs its calls: `merge-base` runs as often for 40 files as for one, and no blob id is read twice. A second test asks `owner` for 40 files against one entry and counts `fs.realpathSync`: one call for the entry, one for each file. Both are red today.

What must not change: which path reads as a fold's, a peer's or outside. The tests of `run-fold*`, `run-attribution*`, `run-peers*` and `run-owned*` hold that, and none of them may be loosened.

**What a host does until then.** It waits: three minutes before the checks of a joint `verify-item`, and 40 s in each call that reads an item's proof. A run with a short history pays seconds.
