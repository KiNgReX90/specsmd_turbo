# Handoff: a case that only a fold brought before the walk counts as the item's own, and the next landing that touches it voids the walk

Row 0fq, at main `09172333`, here the tip. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`. It finishes row 0fo. The fault was in point 2 of that handoff, and the build followed it.

## What is wrong

Since row 0fo a fold may move cases of others in the case registry while an item's walk stands. `ownCasesHold` (`S/run-review-hash.cjs:300`) holds the text of what is the proven items' own. It takes a case as theirs when it reads otherwise at the walk than at the items' start: `part(walked) !== part(before)`.

That difference also holds what each fold in between brought in. So a case that another intent changed or reserved in that stretch is the item's own from then on, and so are the lines outside every case. The next landing that touches one of them voids the walk.

An item that is walked within hours of its start is hardly hit. An item that is weeks old holds nearly all its base did since.

## Evidence

- The first host, Delta, 27 December 2026. Two items were walked as one unit over 68 paths, from their start of 15 December to the walk of 27 December. Between the two lie 273 commits of the line, 19 of them folds, 9 of which changed the registry. The diff between the two holds 149 changed cases and the lines outside every case. The line's own commits changed 4 of those cases, the two items' own commits 3.
- One running intent changes one case, and no other path of that walk. No spec of the two items names the case, and only a fold had brought it. Folded into a scratch copy of the tree, the tip owes the walk for both items. With the diff below both walks stand.
- Three running intents change 1, 3 and 10 cases. By the tip's reading 1, 1 and 9 of those are the two items' own. By the diff below none is.
- The smallest case: an item changes TC-1, and a fold brings TC-30, which another intent reserved. The item is walked. The other intent then writes the steps of TC-30 and lands. After that fold the tip owes a new walk.

## How to fix

1. What two texts of a registry hold otherwise gets one reading (`partsMoved`, `partOf`): a case block by its id, and `''` for the lines outside every block.
2. What a commit changed in a registry itself is read in one place (`partsBy`): all but what took the base's side where only the base had changed it. `registryForeign` holds that rule today, with the names on top of it. It now calls `partsBy`.
3. The first half of `foreign`, which files a commit left otherwise than a clean merge of a fold's two sides, gets a name of its own (`restOf`).
4. `ownCasesHold` holds each case a spec of the items names, as it does now. Of the other parts their diff changed it holds those that a commit of the line changed itself (`changedOnLine`, over `changesSince`, which gets an upper end). It reads the line only when such a part moved after the walk.

What must not change:

- A case that a commit of the line changed is held, whoever made that commit. The test `a commit of a sibling, or a fold resolved by hand` holds that today: a sibling's commit on a case that the item changed too owes the walk.
- A fold that was resolved by hand counts for the parts the hand changed, and for those alone.
- A case that a spec of the items names is held, also when only a fold brought it.
- A line that cannot be read owes the walk.

What it takes away: a walk is not repeated when a case moved that only the base ever changed. `foreignSince` still judges every commit since the walk. What else catches a wrong case there stands in the handoff of row 0fo: the landing's case check, the commands the landing runs on the folded tree, and the lanes the gate walks on the tree that ships.

Decided: a sibling's own case still owes the walk when a commit of the line changed it before the walk and the case moves again after it. Names cannot settle whose change that was, since a sibling's spec may name the case the item changed. On the first host that is 1 case of the 4.

Tried with the diff below on the tip. The two new tests in `run-prove-cases.test.cjs` are red at the tip and green with it. Three mutants of the fix turn tests of that file red: one that lets every such part go, one that takes a fold resolved by hand for a clean one, and one that no longer asks the names. Green with it on the final text: `run-prove-cases` 9, `run-review-fold` 19, `run-item-prove-order` 14, `run-integrate-review` 10, `run-review-commits` 9, `run-review-by-hand` 9, `run-review-dependents` 7 and `run-item-proof-walks` 3. Green on the same code before its comments were set: `run-review-prove-at-record` 17, `run-prove-void` 15, `run-prove-beside` 7, `run-item-proof` 8, `run-review-beside` 11, `run-landing` 20, `run-landing-cases` 13, `run-cases` 23, `run-gate` 21 and nine more that read the registry or the prove. The rest of the suite did not run with it.

The question costs more where such a part moved. For the two items above it took 17 s on Delta, where the tip took 9 s, once per pass for both.

```diff
--- a/S/run-prove-cases.test.cjs
+++ b/S/run-prove-cases.test.cjs
@@ -37,8 +37,8 @@ const quit = (text, ...ids) => ids.reduce((so, id) => recased(so, id, '4\\. Clos
 /** The registries of a host, each as its path and its case opener. */
 const registries = (...files) => `cases:\n  files:\n${files.map(([file, opener]) => `    - path: ${file}\n      case: '${opener}'\n`).join('')}`;
 
-/** Item a, or `ids` proven as one unit, walked green over its journey and what `change` makes of the registries in `base`; `says` is added to each spec. */
-function walked(t, { base = { [REGISTRY]: PLAN }, change = {}, named = registries([REGISTRY, OPENER]), says = { a: 'It walks TC-2.' }, items = ITEMS, ids = ['a'] } = {}) {
+/** Item a, or `ids` proven as one unit, walked green over its journey and what `change` makes of the registries in `base`; `says` is added to each spec, and `between` runs between the item's commit and its walk. */
+function walked(t, { base = { [REGISTRY]: PLAN }, change = {}, named = registries([REGISTRY, OPENER]), says = { a: 'It walks TC-2.' }, items = ITEMS, ids = ['a'], between = () => {} } = {}) {
   const f = setup(t, HOST, items);
   configure(f, `${HOST}${PATHS}  ${f.prove(0)}${named}`);
   for (const [file, body] of Object.entries({ [JOURNEY]: SOURCE, 'a.cjs': SOURCE, ...base })) f.moveBase(file, body);
@@ -56,6 +56,7 @@ function walked(t, { base = { [REGISTRY]: PLAN }, change = {}, named = registrie
     f.accepted(chain, Object.keys(files));
     f.land(...Object.keys(files));
   }
+  between(f);
   const proven = f.human('verify-item', ...(ids.length === 1 ? ids : ['--items', ids.join(',')]), '--tree', f.root);
   assert.equal(proven.code, 0, proven.out);
   assert.equal(owes(f), null);
@@ -155,6 +156,39 @@ test('each registry of the diff is held by itself, one written with other line e
   owed(f, () => fold(f, { [LARGE]: quit(large, 'TC-201').replace('\0', '') }), 'a registry that read as no text when it was walked');
 });
 
+test('what only a fold brought in between the item\'s start and its walk is the base\'s to change again, and what the item\'s line changed there itself is not', (t) => {
+  const planned = quit(PLAN, 'TC-10').replace('Read this first.', 'Read this now.').replace('## Hand checks', `${cases('TC-30', 'TC-40')}\n## Hand checks`);
+  const f = walked(t, { between: (run) => {
+    fold(run, { [REGISTRY]: planned });
+    work(run, { [REGISTRY]: recased(held(run), 'TC-40', '1. Open.', '1. Open it.') });
+  } });
+  const to = (body) => () => fold(f, { [REGISTRY]: body });
+  stands(f, to(quit(planned, 'TC-30')), 'a case the fold reserved, and its own intent writes now');
+  stands(f, to(recased(planned, 'TC-10', '1. Open.', '1. Start.')), 'a case the fold changed');
+  stands(f, to(planned.replace('Read this now.', 'Read this then.')), 'a line outside every case that the fold changed');
+  stands(f, () => {
+    fold(f, { [REGISTRY]: quit(planned, 'TC-30') });
+    fold(f, { [REGISTRY]: quit(planned, 'TC-30').replace(`${cases('TC-20')}\n`, '') });
+  }, 'one fold after another');
+  owed(f, to(quit(planned, 'TC-1')), 'the case it changed before the fold');
+  owed(f, to(quit(planned, 'TC-2')), 'the case it names, which no commit of its line changed');
+  owed(f, to(quit(planned, 'TC-40')), 'a case the fold brought and a commit behind it changed');
+  owed(f, to(quit(planned, 'TC-30', 'TC-40')), 'that one beside a case of others');
+});
+
+test('a case that a fold between the item\'s start and its walk was resolved in by hand is the item\'s', (t) => {
+  const planned = quit(recased(PLAN, 'TC-1', '1. Open.', '1. Start.'), 'TC-10');
+  const f = walked(t, { between: (run) => {
+    run.moveBase(REGISTRY, planned);
+    assert.throws(() => run.git('merge', '-q', '--no-edit', 'main'));
+    run.write(REGISTRY, recased(quit(PLAN, 'TC-10', 'TC-20'), 'TC-1', '1. Open.', '1. Open it.'));
+    run.land(REGISTRY);
+    run.accepted(run.call('dispatch-log', 'alpha', '--items', 'a', '--no-builder', '--tree', run.root).data.dispatch_id, [REGISTRY]);
+  } });
+  stands(f, () => fold(f, { [REGISTRY]: recased(planned, 'TC-10', '1. Open.', '1. Start.') }), 'the base\'s own case, which the hand left as the base wrote it');
+  owed(f, () => fold(f, { [REGISTRY]: recased(planned, 'TC-20', '1. Open.', '1. Start.') }), 'a case the hand changed');
+});
+
 test('the lines outside every case are held once the item changed them', (t) => {
   const f = walked(t, { change: { [REGISTRY]: `${recased(PLAN, 'TC-1', '1. Open.', '1. Open it.')}- HC-3 smell\n` } });
   stands(f, () => fold(f, { [REGISTRY]: quit(PLAN, 'TC-3') }), 'a case of others');
--- a/S/run-review-hash.cjs
+++ b/S/run-review-hash.cjs
@@ -126,26 +126,30 @@ function nowSpec(tree, intentId, itemId) {
   }
 }
 
+/** The part `id` of a registry's `view`: the case block of that id, null where it holds none, or the lines outside every block for ''. */
+const partOf = (view, id) => (id === '' ? view.outside : view.blocks.has(id) ? view.blocks.get(id) : null);
+/** The parts two views of a registry hold otherwise than each other. */
+const partsMoved = (one, other) => ['', ...new Set([...one.blocks.keys(), ...other.blocks.keys()])].filter((id) => partOf(one, id) !== partOf(other, id));
+
 /**
- * Whether a commit's change to one registry leaves the item's cases alone: every case block it
- * changed is named by a sibling and not by the item, or took the base's side where only the base
- * had changed it. `base` is the merge base of a fold's two sides, null for any other commit.
+ * The parts of the registry `file` under `openers` that a commit changed itself: all but what took the base's side where only the
+ * base had changed it. `base` is the merge base of a fold's two sides, null for any other commit. Null when a side reads as no text.
  */
-function registryForeign(scope, registry, commit, [ours, theirs], base) {
-  const revs = base ? [ours, commit, theirs, base] : [ours, commit];
-  const texts = textsAt(scope.tree, revs, registry.path);
-  if (texts.some((text) => text === null)) return false;
-  const [before, after, side, common] = texts.map((text) => registryView(text, registry.opener));
-  const brought = (part) => base !== null && part(before) === part(common) && part(after) === part(side);
-  if (after.outside !== before.outside && !brought((view) => view.outside)) return false;
-  let names = null;
-  for (const id of new Set([...before.blocks.keys(), ...after.blocks.keys()])) {
-    const part = (view) => (view.blocks.has(id) ? view.blocks.get(id) : null);
-    if (part(after) === part(before) || brought(part)) continue;
-    names = names || namers(scope, [ours, commit]);
-    if (names.own(id) || !names.sibling(id)) return false;
-  }
-  return true;
+function partsBy(tree, { path: file, openers }, commit, [ours, theirs], base) {
+  const texts = textsAt(tree, base ? [ours, commit, theirs, base] : [ours, commit], file);
+  if (texts.some((text) => text === null)) return null;
+  const [before, after, side, common] = texts.map((text) => registryView(text, ...openers));
+  const brought = (id) => base !== null && partOf(before, id) === partOf(common, id) && partOf(after, id) === partOf(side, id);
+  return partsMoved(before, after).filter((id) => !brought(id));
+}
+
+/** Whether a commit's change to one registry leaves the item's cases alone: each part it changed itself is a case block that a sibling names and the item does not. */
+function registryForeign(scope, { path: file, opener }, commit, parents, base) {
+  const parts = partsBy(scope.tree, { path: file, openers: [opener] }, commit, parents, base);
+  if (parts === null || parts.includes('')) return false;
+  if (parts.length === 0) return true;
+  const names = namers(scope, [parents[0], commit]);
+  return parts.every((id) => !names.own(id) && names.sibling(id));
 }
 
 /**
@@ -158,8 +162,8 @@ function onBaseLine(scope, commit) {
     lib.gitLines(scope.tree, ['rev-list', '--first-parent', ref, '--not', `${commit}^@`], { tolerate: true }).includes(commit));
 }
 
-/** Whether every change `commit` made to the listed files `changed` leaves the item's review standing. */
-function foreign(scope, commit, parents, changed) {
+/** The files among `changed` that `commit` left otherwise than a clean merge of a fold's two sides, `rest`, and the merge base of those two, `base`. Any other commit has all of them in `rest`, and no base. */
+function restOf(scope, commit, parents, changed) {
   const fold = parents.length === 2 && (onBaseLine(scope, parents[1]) || onLanding(scope.tree, parents[1], commit));
   let rest = changed;
   const merge = fold ? autoMerge(scope.tree, parents[0], parents[1]) : null;
@@ -168,8 +172,13 @@ function foreign(scope, commit, parents, changed) {
     const clean = entriesAt(scope.tree, merge.merged, changed);
     rest = changed.filter((file) => !held || !clean || merge.conflicted.has(file) || held.get(file) !== clean.get(file));
   }
-  const base = fold ? lib.git(scope.tree, ['merge-base', parents[0], parents[1]], { tolerate: true }) : null;
-  return rest.every((file) => siblingCases(scope, commit, parents, base || null, file) || scope.theirs(commit, parents, file));
+  return { rest, base: (fold && lib.git(scope.tree, ['merge-base', parents[0], parents[1]], { tolerate: true })) || null };
+}
+
+/** Whether every change `commit` made to the listed files `changed` leaves the item's review standing. */
+function foreign(scope, commit, parents, changed) {
+  const { rest, base } = restOf(scope, commit, parents, changed);
+  return rest.every((file) => siblingCases(scope, commit, parents, base, file) || scope.theirs(commit, parents, file));
 }
 
 /** Whether `file` is a case registry in which `commit` changed a sibling's case blocks alone (`registryForeign`). */
@@ -221,11 +230,11 @@ function standsSince(tree, context) {
 }
 
 /**
- * Each commit on HEAD's first-parent line since `from` that changed one of `files`, oldest first, as `{ commit, parents, changed }`,
+ * Each commit on the first-parent line of `to` since `from` that changed one of `files`, oldest first, as `{ commit, parents, changed }`,
  * and null in place of the rest once that line cannot be read, or starts elsewhere.
  */
-function* changesSince(tree, from, files) {
-  const chain = lib.gitLines(tree, ['rev-list', '--first-parent', '--parents', `${from}..HEAD`]).map((row) => row.split(' '));
+function* changesSince(tree, from, files, to = 'HEAD') {
+  const chain = lib.gitLines(tree, ['rev-list', '--first-parent', '--parents', `${from}..${to}`]).map((row) => row.split(' '));
   if (chain.length === 0 || chain[chain.length - 1][1] !== from) {
     yield null;
     return;
@@ -291,22 +300,43 @@ function itemReviewCurrent(tree, context) {
     itemReviewCurrent(tree, { ...context, files: files.filter((file) => !lib.inStandards(file)) });
 }
 
+/**
+ * The parts of a registry that the commits of the first-parent line from `from` to `at` changed themselves, whoever made them
+ * (`partsBy`), and so not what a fold brought in. Null when that line cannot be read.
+ */
+function changedOnLine(tree, context, registry, from, at) {
+  const own = new Set();
+  let scope = null;
+  for (const change of changesSince(tree, from, [registry.path], at)) {
+    if (!change) return null;
+    scope = scope || scopeOf(tree, context);
+    const { rest, base } = restOf(scope, change.commit, change.parents, change.changed);
+    const parts = rest.length > 0 ? partsBy(tree, registry, change.commit, change.parents, base) : [];
+    if (parts === null) return null;
+    for (const id of parts) own.add(id);
+  }
+  return own;
+}
+
 /**
  * Whether what is the proven `items`' own in the registry `file` reads at HEAD as at `at`, the commit their prove walked: each
- * case block their diff since `from` changed or a spec of theirs names, and the lines outside every block once that diff changed
- * them. The rest is `foreignSince`'s to judge, which takes a clean fold whole and so reads no block of it. A path the config lists
- * more than once is read under each of its openers.
+ * case block a spec of theirs names, and each part, a case block or the lines outside every block, that a commit of the line
+ * changed itself since `from` (`changedOnLine`). Their diff since `from` holds more, what folds brought in: that is the base's,
+ * which may change it again. The rest is `foreignSince`'s to judge, which takes a clean fold whole and so reads no block of it. A
+ * path the config lists more than once is read under each of its openers.
  */
 function ownCasesHold(tree, { intent, items, config }, file, from, at) {
-  const openers = registriesOf(config).filter((entry) => entry.path === file).map((entry) => entry.opener);
+  const registry = { path: file, openers: registriesOf(config).filter((entry) => entry.path === file).map((entry) => entry.opener) };
   const texts = textsAt(tree, [from, at, 'HEAD'], file);
   if (texts.slice(1).includes(null)) return false;
-  const [before, walked, now] = texts.map((text) => registryView(text || '', ...openers));
-  const holds = (part, own) => part(now) === part(walked) || (part(walked) === part(before) && !own());
+  const [before, walked, now] = texts.map((text) => registryView(text || '', ...registry.openers));
+  const moved = partsMoved(walked, now);
   const named = items.map((item) => namers({ tree, intent, item }, [at, 'HEAD']));
-  return holds((view) => view.outside, () => false) &&
-    [...new Set([before, walked, now].flatMap((view) => [...view.blocks.keys()]))].every((id) =>
-      holds((view) => (view.blocks.has(id) ? view.blocks.get(id) : null), () => named.some((one) => one.own(id))));
+  if (moved.some((id) => id !== '' && named.some((one) => one.own(id)))) return false;
+  const theirs = partsMoved(before, walked).filter((id) => moved.includes(id));
+  if (theirs.length === 0) return true;
+  const own = changedOnLine(tree, { intent, item: items[0], config }, registry, from, at);
+  return own !== null && !theirs.some((id) => own.has(id));
 }
 
 module.exports = { beyondSiblings, filesHash, foreignSince, itemReviewCurrent, ownCasesHold, registriesOf, withoutDependents };
```
