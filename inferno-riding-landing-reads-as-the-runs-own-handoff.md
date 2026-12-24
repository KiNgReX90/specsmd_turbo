# Handoff: a landing merged into a run before the base holds it reads as the run's own work, so its files stand outside the item, its clean merge owes a review again, and its `Cases:` line answers for the branch

Row 0ed. Met on the first host on 2026-12-24 by the Delta session of `a-maintain-licence-is-rechecked-every-hour-and-a-pack-for-a-later-app-asks-for-an-update` (a `FLOW` line, 09:13Z), on the build at `915c1677` (0.1.85), whose scripts the tip `19f71608` holds unchanged. Reproduced on Alpha on those scripts. The fix was tried there on an export of the tip.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of the tip.

A landing here is a small branch of its own that the host orders into a running intent before the base holds it, because the run needs it now. It reaches the base with that run's ship.

## What is wrong

1. **A fold is a merge of the base and nothing else.** `foldRanges` knows two refs, the base and origin's base (`S/run-fold.cjs:46`). A merge on the run's own line counts as a fold only when a base ref holds its second parent, or a copy of each of its commits (`:53-56`, `:61-63`). A landing is neither until it has landed.
2. **So `verify-item` names the landing's files outside the item**, exit 2, though the item changed none of them.
3. **A review is owed again after a clean merge.** `foreign` lets a review stand over a clean merge from the base's own line only (`S/run-review-hash.cjs:150-153`, `:163-165`). When a landing changes a file a review lists, `review --item` and `integrate --item` exit 3, where the same merge through the base leaves the review standing.
4. **The landing's `Cases:` line answers for the branch.** The case check reads the answers in every commit since the merge base (`S/run-cases.cjs:233`, `:243`), and integrate and the gate ask it over the whole branch (`S/run-integrate.cjs:274`, `S/run-gate.cjs:152-154`). So a landing that says `Cases: none` for its own change also answers a case that the run changed and left open. This is the one point where a check catches less.

**What is right as it is.** The intent review, the lanes, the gate and the ship measure from the merge base with the base. So they read and prove the landing's files with the run's own. No base holds them yet, so somebody must.

## Evidence

**The case.** The run's commit `cc567dfa8` (2026-12-24T08:12:18Z) merges `30b8eb808`, the tip of origin's `direct/browser-compile-land`. It changes ten files. `verify-item` named the eight outside the ledger as outside, and passed with `--base direct/browser-compile-land`.

**The reproductions**, on the flow's own fixtures (`inferno-manager/landing-20261224/repro-landing-*.test.cjs` under the host's agent folder on Alpha):

| Asked | Through the base | Through a landing |
| --- | --- | --- |
| `verify-item`, the landing changes a file no item owns | exit 0 | exit 2, the file is outside |
| `verify-item`, the landing cleanly changes a file the item owns | exit 0 | refused, `accepted dispatch bytes changed` |
| the same two with `--base <the landing's branch>` | | exit 0 |
| the same once a newer base was folded on top | exit 0 | exit 2 both ways: without `--base` over the landing's files, with it over the base's |
| `review --item` and `integrate --item`, the landing cleanly changes a listed file | clean, it lands | exit 3 twice, `ITEM_REVIEW_OWED` |
| `integrate` and `gate`, the run left case TC-1 open, the landing says `Cases: none` | exit 2, `unanswered TC-1` | exit 0 twice |

The fourth line was replayed on the host's real branch in a scratch clone, with a base one commit further. Neither name covered both.

**How often.** Three times on the first host since 2026-11-01, all since 2026-12-22: `54c8ebd31`, `b6a6a61e4` and `cc567dfa8`, each a merge of a `direct/*` branch that its lead ordered.

## Hours

None on record. The session found `--base` at once: its correction was committed at 09:11:57Z and its proof passed at 09:12:36Z. The cost is in the proof (point 4), and in one review of both lenses for each listed file a landing touches, which has not happened yet.

## How to fix

1. **The host names its landings.** `delivery.landings` is a list of globs over branch names. Unset, everything reads as today. A fixed `direct/*` would be one host's habit in every host's flow. Taking every branch would let a merge of another item or intent pass as a fold, which three tests refuse with reason.
2. **`foldRanges` returns such a merge as a range of its own**, `{ held, tip, landing }`. The merge is a landing when its second parent stands on a branch, here or on origin, that the key names. A branch that holds the merge itself does not count: it was cut from the run afterwards. So `verify-item`, the sibling reader and the switched-off lines take it without a line of their own.
3. **`foreign` lets a review stand** over a clean merge of a landing, as over one of the base.
4. **The case check asks the run's own part alone too** when a landing rides, from the landing on. Today's range is still asked.
5. **The intent review keeps the landing's files as the intent's own.** `foldBound` therefore takes a landing for no fold of the base.

**What must not change.** A merge of any other branch stays the run's own change: `S/run-attribution-rewritten.test.cjs:91` and `:124`, `S/run-review-fold.test.cjs:200`.

**Tried on 2026-12-24** on Alpha. Of the seven cases of the new `S/run-landing.test.cjs`, five are red without the change, and all seven are green with it. The 28 test files around folds, attribution, siblings, item and intent reviews, cases, integrate and the gate pass with it, 312 tests. So do all the flow's unit tests in `src/__tests__/unit/inferno`, the whole script suite among them: 333 tests, none red. On the host's real branch `foldRanges` finds the landing as its own range, in 87 ms where it took 61 ms.

**Does any check run on less.** No. The case check runs on more.

## What it meets

- **Rows 0cn, 0ah and 0av** put `foldReader` before `foldRanges` and call it at more places. They take a landing with it.
- **Row 0eb** reads a commit without an `Item:` line as the item's own, and leaves out what the base holds. It must leave out the commits of each landing range as well (`held..tip`), or a landing on a file the item owns reads as unread work of the item.
- So build this after groups 4, 7 and 10, as one item. The diff below may need a refit then.

## What it does not do

When the base takes the landing first, by another road, and moves on, a run that then folds the base owes its intent review once more, though nothing that review binds has changed. The list of the intent's own files is in the hash (`S/run-intent-owed.cjs:109-124`) and has become shorter. A landing that reaches the base with its run does not meet this.

## Which part is the flow and which the host

The key and its readers are the flow's. The first host sets `landings: ["direct/**"]` under `delivery:` at the install.

## Until it is built

- `verify-item <id> ... --base <the landing's branch>`. Once a newer base is folded on top, first `git branch -f <the landing's branch> origin/<base>` in the run's tree, which makes that name stand for both. Then the same call, and `git branch -D` on that local branch. Tried, exit 0.
- `--base` goes to no other step. `gate --base origin/<the landing's branch>` exits 0 and leaves the base unfolded.
- Before integrate, the gate and the push: `run.cjs cases --range <the landing's tip>..HEAD` exits 0, or a case of the run's own is open.

## The change

Against `19f71608`, with its test.

```diff
diff --git a/src/flows/inferno/agents/orchestrator/config.example.yaml b/src/flows/inferno/agents/orchestrator/config.example.yaml
index a914572..2b4a1f9 100644
--- a/src/flows/inferno/agents/orchestrator/config.example.yaml
+++ b/src/flows/inferno/agents/orchestrator/config.example.yaml
@@ -156,6 +156,7 @@ dispatch:
 # delivery:
 #   mode: auto-close              # auto-close or merge-request
 #   base_branch: main             # the branch an intent merges into; omit to have the orchestrator propose and confirm
+#   landings: ["landing/**"]      # branches you order into a run before the base holds them: their merge reads as a fold, so their files are no item's own
 
 # recovery:
 #   idle_minutes: 60                                     # an in_progress intent is offered for recovery only after this long with no process, edit or commit in its worktree
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-cases.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-cases.cjs
index 391ec7b..6841b38 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-cases.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-cases.cjs
@@ -32,6 +32,7 @@ const { declared, finder, names } = require('./run-real-app-keys.cjs');
 const realApp = require('./run-real-app.cjs');
 const { blockAt, caseBlocks, labelPattern, namesId, testBlocks, trailers } = require('./run-cases-blocks.cjs');
 const { idShape, otherTokens, testerProves, tokens } = require('./run-cases-proves.cjs');
+const { pastLandings } = require('./run-fold.cjs');
 
 const { RunError } = lib;
 
@@ -262,14 +263,17 @@ function cases(options, config) {
 
 /**
  * The check a landing runs over `range`, with the ids the brief's `Tester proves:` line names when
- * an intent gate passes its brief: null when it holds, else the result whose lines refuse.
+ * an intent gate passes its brief: null when it holds, else the result whose lines refuse. A landing
+ * that rides in the branch of `base` answers for its own change, so the branch's own is asked alone too.
  */
-function refusal(tree, config, range, brief) {
+function refusal(tree, config, range, brief, base) {
   if (!config.cases) return null;
   const shape = idShape(casesConfig(config, HOST_CONFIG));
   const proves = brief && fs.existsSync(brief) ? testerProves(fs.readFileSync(brief, 'utf8'), shape) : [];
-  const result = cases({ tree, range, proves }, config);
-  return result.exit === 0 ? null : result;
+  const [from, to] = range.split('..');
+  const own = base ? pastLandings(tree, base, from, to) : null;
+  const results = [range, ...(own ? [`${own}..${to}`] : [])].map((part) => cases({ tree, range: part, proves }, config));
+  return results.find((result) => result.exit !== 0) || null;
 }
 
 /**
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-config-gates.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-config-gates.cjs
index dd8738f..dcc1b32 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-config-gates.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-config-gates.cjs
@@ -11,7 +11,8 @@
  * the globs whose folded changes keep the intent review current where the intent never touched the
  * file, such as a knowledge base the base branch syncs; `["**"]` binds the review to the files the
  * intent changed (run-intent-fold.cjs), and `review.external`, the paths an external proof of an
- * item criterion binds: `scope`, a glob list, less `except`, a glob list (run-criterion-proofs.cjs).
+ * item criterion binds: `scope`, a glob list, less `except`, a glob list (run-criterion-proofs.cjs),
+ * and `delivery.landings`, the branches whose merge into a run is a fold beside the base's (run-fold.cjs).
  *
  * It sits apart from run-lib.cjs, as run-lane-config.cjs does, so the config reader validates
  * and inherits both keys and every reader asks one place for their values. The YAML reader has
@@ -62,6 +63,12 @@ function validateGates(config, file) {
     );
   }
   validateExternal(review.external, file);
+  if (isMap(config.delivery) && config.delivery.landings !== undefined && !globList(config.delivery.landings)) {
+    throw new RunError(
+      `delivery.landings in ${file} must be a list of branch globs, each one not empty: "landings: [\\"landing/**\\"]" under delivery:.`,
+      'BAD_CONFIG'
+    );
+  }
 }
 
 /** `review.external` is a map of `scope`, a glob list, and optionally `except`, a glob list, and nothing else. */
@@ -146,6 +153,12 @@ function reviewOutside(config) {
   return globList(value) ? [...value] : [];
 }
 
+/** The globs of the branches a run may fold in before the base holds them (`onLanding`, run-fold.cjs), or none. */
+function landings(config) {
+  const value = isMap(config.delivery) ? config.delivery.landings : undefined;
+  return globList(value) ? [...value] : [];
+}
+
 /** The paths an external proof binds: the key's scope less its except, or every path when it is unset. */
 function reviewExternal(config) {
   const value = isMap(config.review) ? config.review.external : undefined;
@@ -153,4 +166,4 @@ function reviewExternal(config) {
   return { scope: [...value.scope], except: globList(value.except) ? [...value.except] : [] };
 }
 
-module.exports = { baseScoped, configFile, inheritGates, mergeSlot, reviewExternal, reviewOutside, shipCleanup, validateGates };
+module.exports = { baseScoped, configFile, inheritGates, landings, mergeSlot, reviewExternal, reviewOutside, shipCleanup, validateGates };
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-fold.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-fold.cjs
index c09124a..3481bd7 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-fold.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-fold.cjs
@@ -17,6 +17,7 @@ const { createHash } = require('crypto');
 const { spawnSync } = require('child_process');
 
 const lib = require('./run-lib.cjs');
+const { landings } = require('./run-config-gates.cjs');
 const { parseAddedLines } = require('./run-test-files.cjs');
 
 const DIFF_FLAGS = ['--full-index', '--no-renames', '--no-color', '--no-ext-diff', '--no-textconv', '-U0'];
@@ -28,20 +29,24 @@ const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
  * that `head` did not. First per ref of `base`, the base tip `at` holds. Then per two-parent merge
  * on `at`'s own line since `head` whose second parent no base ref holds but was the base: every
  * commit it holds beyond a ref has a commit of the same patch on that ref, git's own test, so a
- * base rebased or amended since the fold (`merge` names that merge). A range holds no commit
- * `head` or an earlier range holds, so no reader sees a commit twice, and one they cover is
- * dropped. On the base branch itself nothing is a fold.
+ * base rebased or amended since the fold (`merge` names that merge). Last per merge of a landing
+ * (`onLanding`), oldest first, what it holds beyond its first parent (`landing` names that merge). A
+ * range holds no commit `head` or an earlier range holds, so no reader sees a commit twice, and one
+ * they cover is dropped. On the base branch itself nothing is a fold.
  */
 function foldRanges(tree, head, base, at = 'HEAD') {
   if (!base || !head || lib.currentBranch(tree) === base) return [];
   const ranges = [];
   const refs = [];
   const holds = [head];
-  const take = (tip, merge) => {
-    const held = lib.git(tree, ['merge-base', tip, ...holds], { tolerate: true });
-    if (!held || held === tip || (merge && !refs.some((ref) => samePatches(tree, ref, tip)))) return;
-    ranges.push(merge ? { held, tip, merge } : { held, tip });
+  /** Take the range that ends at `tip`; false when `is` says that tip is no fold. */
+  const take = (tip, named = {}, is = () => true, beside = []) => {
+    const held = lib.git(tree, ['merge-base', tip, ...beside, ...holds], { tolerate: true });
+    if (!held || held === tip) return true;
+    if (!is()) return false;
+    ranges.push({ held, tip, ...named });
     holds.push(tip);
+    return true;
   };
   for (const ref of [base, `origin/${base}`]) {
     const tip = lib.git(tree, ['merge-base', at, ref], { tolerate: true });
@@ -53,10 +58,37 @@ function foldRanges(tree, head, base, at = 'HEAD') {
   const merges = lib.gitLines(tree, ['rev-list', '--first-parent', '--min-parents=2', '--max-parents=2', '--parents', `${head}..${at}`],
     { tolerate: true }).map((row) => row.split(' '));
   const beyond = new Set(merges.length > 0 ? lib.gitLines(tree, ['rev-list', ...merges.map((row) => row[2]), '--not', ...refs]) : []);
-  for (const [merge, , second] of merges) if (beyond.has(second)) take(second, merge);
+  const others = merges.filter(([merge, , second]) => beyond.has(second) &&
+    !take(second, { merge }, () => refs.some((ref) => samePatches(tree, ref, second))));
+  for (const [merge, first, second] of others.reverse()) take(second, { landing: merge }, () => onLanding(tree, second, merge), [first]);
   return ranges;
 }
 
+/**
+ * Whether `merge` folded in a landing, a change the host orders into a run before the base holds it:
+ * its second parent `tip` stands on a branch, here or on origin, that `delivery.landings` names. A
+ * branch that holds the merge itself was cut from the run and says nothing of where `tip` came from.
+ */
+function onLanding(tree, tip, merge) {
+  const globs = landings(lib.readConfig(tree));
+  return globs.length > 0 && lib.gitLines(tree, ['for-each-ref', '--format=%(refname)', '--contains', tip, '--no-contains', merge,
+    'refs/heads', 'refs/remotes/origin']).some((ref) => lib.matchesAny(ref.replace(/^refs\/(heads|remotes\/origin)\//, ''), globs));
+}
+
+/**
+ * Where the branch's own work starts in `from..to` when a landing rides in it: `from` with each one
+ * merged in, a commit no ref holds; null when none rides. Two landings that conflict leave the
+ * markers in it, so what resolved them reads as the branch's own.
+ */
+function pastLandings(tree, base, from, to) {
+  const tips = foldRanges(tree, from, base, to).filter((range) => range.landing).map((range) => range.tip);
+  return tips.length === 0 ? null : tips.reduce((start, tip) => {
+    if (lib.git(tree, ['merge-base', '--is-ancestor', start, tip], { tolerate: true }) !== null) return tip;
+    const merged = spawnSync('git', ['merge-tree', '--write-tree', '--no-messages', start, tip], { cwd: tree, encoding: 'utf8' }).stdout.split('\n')[0];
+    return lib.git(tree, ['-c', 'user.name=inferno', '-c', 'user.email=inferno', 'commit-tree', merged, '-p', start, '-p', tip, '-m', 'landings']);
+  }, from);
+}
+
 /** Whether every commit `commit` holds beyond `ref` has a commit of the same patch on `ref`. */
 function samePatches(tree, ref, commit) {
   return lib.git(tree, ['rev-list', '--count', '--cherry-pick', '--right-only', '--no-merges', `${ref}...${commit}`]) === '0';
@@ -168,4 +200,4 @@ function foldedAlone(tree, base, accepted, now, file) {
   return sha256(merged) === after.hash;
 }
 
-module.exports = { baseLines, carried, foldRanges, foldedAlone, hunksOf };
+module.exports = { baseLines, carried, foldRanges, foldedAlone, hunksOf, onLanding, pastLandings };
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-gate.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-gate.cjs
index 050aeef..af59428 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-gate.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-gate.cjs
@@ -151,7 +151,7 @@ function ignoredKeys(config) {
  */
 function casesRefusal(tree, config, base, intent, folded, shown) {
   const brief = path.join(tree, lib.SPECS_DIR, 'intents', intent, 'brief.md');
-  const stale = cases.refusal(tree, config, `${mergeBase(tree, base)}..HEAD`, brief);
+  const stale = cases.refusal(tree, config, `${mergeBase(tree, base)}..HEAD`, brief, base);
   if (!stale) return null;
   return { exit: 2, payload: { ok: false, tree, branch: lib.currentBranch(tree), folded, results: [], cases: stale.payload }, out: [...shown, ...stale.out] };
 }
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-integrate.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-integrate.cjs
index 8c022b5..b6cfdc8 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-integrate.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-integrate.cjs
@@ -271,7 +271,7 @@ function checkAndLand(tree, options, initial) {
       : checkDoubles({ ...options, tree, base, since: landing ? landing.ref : undefined }, config);
   if (doubles && doubles.exit !== 0) return red([...lead, ...doubles.out]);
   // The tester cases the branch changes the truth of are edited or answered before any command runs.
-  const stale = cases.refusal(tree, config, `${since || gate.mergeBase(tree, base)}..HEAD`);
+  const stale = cases.refusal(tree, config, `${since || gate.mergeBase(tree, base)}..HEAD`, null, base);
   if (stale) return red([...lead, ...stale.out]);
 
   // Every command runs, red or not, and one red result names every failure. Stopping at the
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-intent-fold.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-intent-fold.cjs
index d318778..1aca506 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-intent-fold.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-intent-fold.cjs
@@ -66,14 +66,14 @@ function ownFiles(tree, base, at = 'HEAD') {
 
 /**
  * The files a fold of the base since `from` changed that the review binds: each the intent
- * changed then or now, or outside the key's globs. Null when the key is unset, no fold came in
- * since `from`, or the intent's files cannot be told: the review then reads the range whole.
+ * changed then or now, or outside the key's globs. Null when the key is unset, no fold of the base
+ * came in since `from`, or the intent's files cannot be told: the review then reads the range whole.
  */
 function foldBound(tree, config, from, base) {
   const globs = reviewOutside(config || {});
   if (globs.length === 0 || !from) return null;
   const ranges = foldRanges(tree, from, base);
-  const now = ranges.length > 0 && ownFiles(tree, base);
+  const now = ranges.some((range) => !range.landing) && ownFiles(tree, base);
   const then = now && ownFiles(tree, base, from);
   if (!then) return null;
   const folded = new Map();
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-landing.test.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-landing.test.cjs
new file mode 100644
index 0000000..8243480
--- /dev/null
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-landing.test.cjs
@@ -0,0 +1,149 @@
+'use strict';
+
+/**
+ * A landing that rides in a run: a branch the host orders into the run before the base holds it, named
+ * by `delivery.landings`. verify-item and the item review read its merge as a fold, the case check asks
+ * the branch's own part without it, and the intent review goes on binding its files as the intent's own.
+ */
+
+const assert = require('node:assert/strict');
+const path = require('node:path');
+const test = require('node:test');
+
+const { fixture } = require('./run-attribution-fixture.cjs');
+const { fold, side } = require('./run-fold-fixture.cjs');
+const review = require('./review-fixture.cjs');
+const lanes = require('./run-lanes-fixture.cjs');
+const { foldRanges } = require('./run-fold.cjs');
+const { ownFiles } = require('./run-intent-fold.cjs');
+
+const KEY = 'delivery:\n  base_branch: main\n  landings: ["direct/**"]\n';
+const spread = (first, last) => `${first}\n\n\n\n\n\n\n\n${last}\n`;
+
+/** Item a landed with `a.cjs`, on a host that names its landings unless `key` says otherwise. */
+function built(t, key = KEY) {
+  const f = fixture(t, { a: ['a.cjs'] });
+  f.moveBase('a.cjs', spread('one', 'two'));
+  f.moveBase('.specs-inferno/config.yaml', key);
+  fold(f);
+  const dispatch = f.start('--item', 'a');
+  f.write('a.cjs', spread('one', 'the item'));
+  f.accepted(dispatch, ['a.cjs']);
+  f.land('a.cjs');
+  return f;
+}
+
+/** The landing direct/x, on origin alone as a session that fetched it holds it, merged into the run. */
+function ride(f, ...files) {
+  const tip = side(f, 'direct/x', ...files).at(-1);
+  f.git('worktree', 'remove', '--force', path.join(path.dirname(f.root), 'direct/x'));
+  f.git('update-ref', 'refs/remotes/origin/direct/x', tip);
+  f.git('branch', '-q', '-D', 'direct/x');
+  f.git('merge', '-q', '--no-ff', '-m', 'the landing rides', tip);
+  return tip;
+}
+
+function outside(f, expected) {
+  const result = f.verify('a');
+  assert.equal(result.code, expected.length > 0 ? 2 : 0, result.out);
+  assert.deepEqual(result.data.outside, expected);
+}
+
+test('a landing the host names is a fold for verify-item, in a file the item owns too, and stays one after main moved and was folded', (t) => {
+  const f = built(t);
+  ride(f, ['y.cjs', 'the landing\n'], ['a.cjs', spread('the landing', 'two')]);
+  outside(f, []);
+  f.moveBase('m.cjs', 'main moved\n');
+  fold(f);
+  outside(f, []);
+});
+
+test('without the key, or on a branch it does not name, the landing\'s files stay outside', (t) => {
+  for (const key of ['delivery:\n  base_branch: main\n  mode: auto-close\n', KEY.replace('direct/**', 'landing/**')]) {
+    const f = built(t, key);
+    ride(f, ['y.cjs', 'the landing\n']);
+    outside(f, ['y.cjs']);
+  }
+});
+
+test('a branch cut from the run after a merge vouches for nothing that merge brought', (t) => {
+  const f = built(t);
+  side(f, 'side', ['z.cjs', 'no landing\n']);
+  fold(f, 'side');
+  f.git('branch', '-q', 'direct/later');
+  outside(f, ['z.cjs']);
+});
+
+test('a landing cut from the run holds none of the run\'s own work, and a second merge of it adds only what is new', (t) => {
+  const f = built(t);
+  const from = f.git('rev-parse', 'HEAD');
+  f.write('o.cjs', 'nobody claims this\n');
+  f.land('o.cjs');
+  const ranges = [];
+  for (const file of ['p.cjs', 'q.cjs']) {
+    const run = f.git('rev-parse', 'HEAD');
+    f.git('checkout', '-q', ...(ranges.length === 0 ? ['-b', 'direct/x'] : ['direct/x']));
+    const held = f.git('rev-parse', 'HEAD');
+    f.write(file, 'the landing\n');
+    f.land(file);
+    ranges.push({ held, tip: f.git('rev-parse', 'HEAD') });
+    f.git('checkout', '-q', 'intent');
+    f.git('merge', '-q', '--no-ff', '-m', 'the landing rides', 'direct/x');
+    ranges.at(-1).landing = f.git('rev-parse', 'HEAD');
+    assert.notEqual(run, ranges.at(-1).landing);
+  }
+  assert.deepEqual(foldRanges(f.root, from, 'main'), ranges);
+  outside(f, ['o.cjs']);
+});
+
+test('an item review stands over a landing merged cleanly into a file it lists, and the landing\'s files stay the intent\'s own', () => {
+  const host = review.repo({ config: review.CONFIG.replace('delivery:\n  base_branch: main\n', KEY), editable: ['src/a.ts'], files: { 'src/a.ts': spread('one', 'two') } });
+  const tree = review.worktree(host);
+  const commit = (root, files) => {
+    for (const [rel, body] of Object.entries(files)) review.write(root, rel, body);
+    review.git(root, ['add', '-A']);
+    review.git(root, ['commit', '-qm', 'a change']);
+  };
+  commit(tree, { 'src/a.ts': spread('one', 'the item') });
+  review.reviewed(review.run, host, tree, ['a-one'], ['src/a.ts']);
+  review.git(host.root, ['checkout', '-qb', 'direct/x']);
+  commit(host.root, { 'src/a.ts': spread('the landing', 'two'), 'docs/y.md': 'the landing\n' });
+  review.git(host.root, ['checkout', '-q', 'main']);
+  review.git(tree, ['merge', '-q', '--no-ff', '-m', 'the landing rides', 'direct/x']);
+  const landed = review.run(host, ['integrate', '--item', 'a-one', '--tree', tree]);
+  assert.equal(landed.code, 0, landed.out + landed.err);
+  assert.deepEqual([...ownFiles(tree, 'main')].filter((file) => !file.startsWith('.specs')).sort(), ['docs/y.md', 'src/a.ts']);
+});
+
+test('a landing\'s Cases line answers nothing for the branch it rides in, at integrate and at the gate', (t) => {
+  const cases = `cases:\n  files:\n    - path: integration/TEST-CASES.md\n      case: '^### (TC-\\d+)'\n  tests: ["integration/*.test.mjs"]\n  sources: ["src/**"]\n`;
+  const f = lanes.fixture(t, `${lanes.config({ smoke: '0' })}${cases}`.replace('base_branch: main', 'base_branch: main\n  landings: ["direct/**"]'));
+  const block = (want) => `test("TC-1 the card page shows the balance", () => {\n  shows("${want}");\n});\n`;
+  const git = (...args) => lanes.git(f.tree, ...args);
+  git('checkout', '-q', 'main');
+  lanes.write(f.tree, 'integration/TEST-CASES.md', '### TC-1 The gift card balance\nThe card page shows 25.\n');
+  lanes.write(f.tree, 'integration/card.test.mjs', block('25'));
+  lanes.commit(f.tree, 'the case and its test');
+  git('checkout', '-q', '-b', 'direct/x');
+  lanes.write(f.tree, 'docs/landing.md', 'the landing\n');
+  git('add', '-A');
+  git('commit', '-q', '-m', 'a landing', '-m', 'Cases: TC-1');
+  git('checkout', '-q', lanes.BRANCH);
+  lanes.write(f.tree, 'integration/card.test.mjs', block('30'));
+  lanes.commit(f.tree, 'balance');
+  git('merge', '-q', '-X', 'ours', '--no-ff', '-m', 'the landing rides', 'direct/x');
+  for (const step of ['integrate', 'gate']) {
+    const asked = lanes.run(f, step);
+    assert.equal(asked.code, 2, `${step}: ${asked.out}${asked.err}`);
+    assert.match(asked.out, /^unanswered TC-1 /m, step);
+  }
+  git('commit', '-q', '--allow-empty', '-m', 'read it', '-m', 'Cases: TC-1');
+  for (const step of ['integrate', 'gate']) assert.equal(lanes.run(f, step).code, 0, step);
+});
+
+test('delivery.landings must be a list of branch globs', (t) => {
+  const f = built(t, KEY.replace('["direct/**"]', 'direct'));
+  const result = f.verify('a');
+  assert.notEqual(result.code, 0);
+  assert.match(result.out, /delivery\.landings in \S+ must be a list of branch globs/);
+});
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-hash.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-hash.cjs
index f4bcf4e..88fa3ca 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-hash.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-hash.cjs
@@ -7,8 +7,8 @@
  * recorded by, so a review on record reads the same after an upgrade. While that hash holds, the
  * review is current. When it does not, the review stays current only when every commit since
  * the review commit that changed a listed file did so in one of two ways:
- * - a fold of the base, whose merge holds that file exactly as the clean merge of both sides, so
- *   every hunk it changed came from the base and none from a resolution;
+ * - a fold of the base or of a landing (run-fold.cjs), whose merge holds that file exactly as the
+ *   clean merge of both sides, so every hunk it changed came from there and none from a resolution;
  * - a change to a case registry (config `cases.files`) confined to case blocks a sibling item of
  *   the intent names in its spec and this item does not, or to blocks a fold brought in.
  * Every other change re-owes the review: the branch's own change to a listed file, a fold that
@@ -30,6 +30,7 @@ const proofs = require('./run-proofs.cjs');
 const { blobs } = require('./run-real-app.cjs');
 const { casesConfig } = require('./run-cases.cjs');
 const { caseBlocks, namesId } = require('./run-cases-blocks.cjs');
+const { onLanding } = require('./run-fold.cjs');
 
 /** The largest text read from history. A larger registry reads as unreadable, which re-owes. */
 const MAX_TEXT = 64 * 1024 * 1024;
@@ -162,7 +163,7 @@ function autoMerge(tree, ours, theirs) {
 
 /** Whether every change `commit` made to the listed files `changed` leaves the item's review standing. */
 function foreign(scope, commit, parents, changed) {
-  const fold = parents.length === 2 && onBaseLine(scope, parents[1]);
+  const fold = parents.length === 2 && (onBaseLine(scope, parents[1]) || onLanding(scope.tree, parents[1], commit));
   let rest = changed;
   const merge = fold ? autoMerge(scope.tree, parents[0], parents[1]) : null;
   if (merge) {
```
