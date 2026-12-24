# Handoff: plan-lint reads no `finalize_check`, so a plan can carry a check that is green while the word it bans still stands, and one that is green because it read no file

Row 0ef. Met on the first host on 2026-12-24 by its tech lead, who read the checks of its 16 waiting intents and mended 17 of them (`f25606216`, on its branch `direct/window-after-the-legal-three`). The flow is `915c1677` (0.1.85), whose scripts the tip `19f71608` holds unchanged. Each form was run on Alpha, and the fix was tried there on an export of that tip.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of the tip.

## What is wrong

`verify-item` runs an item's `finalize_check` with `bash -c` and reads the exit code alone (`S/run-item-proof.cjs:380-397`, `runShell` in `S/run-lib.cjs`). `plan-lint` never looks at the key: no line of `S/run-plan-lint.cjs` names it. The planner's text calls it "one-line invariant" and says nothing of an exit code (`agents/planner/agent.md:145`). So four slips reach a builder:

1. **Prose behind a `git grep` is two more paths.** `git grep -n X -- src docs prints nothing` exits 0 while X stands, and 1 once it is gone. It is green exactly when it should be red.
2. **Words behind an npm script go to the script.** `npm run lint exits 0 and git grep ...` hands all of it to the script and never runs the `git grep`. A script that refuses unknown words can never pass.
3. **A `git grep` over a path that is not there finds nothing.** `! git grep -n X -- src/typo` is green, and so is `test $(git grep -n X -- src/typo | wc -l) -eq 0`. Without the `--` git stops with `fatal`, and the `!` makes that green too.
4. **A `git grep` skips the item's own new files.** The flow runs `verify-item` first and commits after it (`agents/orchestrator/agent.md:68-74`). Git does not track a new file until then, and `git grep` reads only tracked files unless it is told `--untracked`.

## Evidence

**The 17 checks**, all in plans no builder had taken:

| How many | As planned | What it does |
| --- | --- | --- |
| 6 | `git grep -nE 'RegisterSizers\|RegisterColumns' -- src e2e integration scripts prints nothing` | Slip 1 |
| 4 | `npm run validate:definitions exits 0`, `npm run lint:dashes exits 0 and git grep ... answer nothing` | Slip 2. The first could never pass |
| 7 | `test $(git grep -n 'mark_manual' -- <file> \| wc -l) -eq 0` | Slip 3 waits in it. Each path stood there that day |

**Every check on record.** The plans of three hosts hold 838, counted on 2026-12-24 on Alpha:

- 233 of them hold a `git grep` that names paths. 64 of these skip a file that their own item adds, none of them says `--untracked`, and five read nothing but such files.
- 208 say that a word is gone or count lines through a pipe. None first asks that its paths hold a file.
- One lost a path during the build. On the second host `src/app/file-list/compare-sync-overlay` was gone at 2026-07-21T17:38Z, and the item whose check named it landed at 17:50Z. The code had moved to a folder the check named too, so nothing was missed there.

## Hours

None on a run, since the 17 were mended before a builder took them. The cost is in the proof.

## How to fix

1. **`plan-lint` reads the check** and refuses three things, each with a line that says what to write: words handed to an npm script without a `--`, a `git grep` on a path that holds no file, and a `git grep` without `--untracked` over a file the item adds. A path that the item or an open item it depends on owns may still be made, so it is no finding. `frontier` makes the same check, as it does for the rest of the lint. An item a builder has taken is left out.
2. **`verify-item` looks at the paths once more** before it runs the check, since a build may move one. A path that holds no file is red, and the line says that the check needs correcting.
3. **The planner's example shows the form that holds**: `! git grep --untracked -n OldName -- src`. Two sentences beside it give back the three words it takes, so the ceiling stays where it is.

**Why the flow looks at the paths itself.** The host proposed to refuse every `! git grep` and every count that has no guard in front of it, `git grep -q . -- <path> && ...`. That would refuse the 208 checks above, whose paths were right when they were planned, and a running intent would stop at its next `frontier` until its checks were rewritten. The flow can ask the same question of the tree. Then no plan has to write it, and a path lost during the build is caught as well.

**Tried on 2026-12-24** on Alpha. Four new cases in `S/run-plan-lint.test.cjs` and two in the new `S/run-check-form.test.cjs`: four of the six are red without the change, and all are green with it. The other two pin what stays accepted. Each of 21 planted mistakes turns a case red. The 18 test files around the lint, the frontier and `verify-item` pass, 189 tests, and so do the unit tests on the word budgets, the printed calls and the planner's text. Read over the 838 checks at the commit that wrote each, the first two rules refuse the ten that hold prose and no other. The third refuses the 64. The flow's whole suite was not run on this change.

**Does any check run on less.** No.

## What it does not do

- A `git grep` without a `!`, whose author meant that the word is gone and wrote no prose, reads as a check that the word stands. Only the example helps there.
- Prose behind another command is not read. `node --test`, `cargo` and most others refuse words they do not know.
- A plain `grep` is not read. `! grep -q X <no file>` is green too, and 51 of the 838 have that form. Its file may be one that a build makes on another machine, so the tree cannot answer for it.
- A check that changes directory, `git -C <dir> grep` and a line inside `bash -c '...'` are not read.

## What it meets

- **Rows 0dk and 0as** (groups 1 and 5) change the same lines of `verify-item`. Build this after both, as one item.
- **Rows 0al, 0an, 0br, 0bp, 0db and 0de** change `S/run-plan-lint.cjs` at other lines.

## Which part is the flow and which the host

All of it is the flow's. A host's open plans get the new findings at their next `frontier` after the install, each mended with one word or one path in the spec.

## Until it is built

- A check says what it means by its exit code: `! git grep --untracked -n <word> -- <paths>` for a word that must be gone, and `git grep -q . -- <path> &&` in front of it for each path.
- Nothing stands behind an npm script but its arguments after `--`.

## The change

Against `19f71608`, with its tests.

```diff
diff --git a/src/__tests__/unit/inferno/inferno-flow.test.ts b/src/__tests__/unit/inferno/inferno-flow.test.ts
index 301e0de..24333ea 100644
--- a/src/__tests__/unit/inferno/inferno-flow.test.ts
+++ b/src/__tests__/unit/inferno/inferno-flow.test.ts
@@ -235,6 +235,11 @@ describe('inferno flow', () => {
     expect(skill).toContain('Read `.specsmd/inferno/agents/reviewer/agent.md` completely and follow it verbatim');
   });
 
+  // verify-item reads a check's exit code alone, so the example is a check that is green when the word is gone.
+  it.each(['agents/planner/agent.md', 'commands/inferno-planner.md'])('%s shows a finalize_check whose exit code says what it means', (file) => {
+    expect(readFileSync(path.join(INFERNO, file), 'utf8')).toMatch(/^finalize_check: "! git grep --untracked -n OldName -- src" {3}# optional$/m);
+  });
+
   // The oracle exists to end postponement: it returns one decision, never a menu,
   // and only one of the four verdicts.
   it('the oracle result contract names exactly the four verdicts', () => {
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-check-form.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-check-form.cjs
new file mode 100644
index 0000000..0ec81c6
--- /dev/null
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-check-form.cjs
@@ -0,0 +1,107 @@
+'use strict';
+
+/**
+ * What an item's own check, its `finalize_check`, says and its command does not do. verify-item judges
+ * the check by its exit code alone, and three slips give it an exit code its words do not mean:
+ *   - words behind an npm script without a `--` go to the script as arguments;
+ *   - a `git grep` over a path that holds no file finds nothing, so `! git grep` and a count of zero are
+ *     green over a path that is mistyped, moved or gone. Prose behind the last path is such a path;
+ *   - a `git grep` without `--untracked` skips the files the item adds, since verify-item runs before
+ *     the commit that makes git track them.
+ * plan-lint reads all three before a builder starts (run-plan-lint.cjs), and verify-item reads the paths
+ * again, since a build may move one (run-item-proof.cjs). They read `git grep` alone, whose files the
+ * tree can name on any machine, and no path of a check that changes directory.
+ */
+
+const { spawnSync } = require('child_process');
+
+const lib = require('./run-lib.cjs');
+
+/** Options of `git grep` that take the next word: a pattern or a file of them, and a number. */
+const PATTERN = /^-[a-zA-Z]*[ef]$/;
+const NUMBER = /^(?:-[a-zA-Z]*[ABCm]|--max-depth|--max-count|--threads)$/;
+/** Options of npm that take the next word. */
+const NPM_VALUE = /^(?:--prefix|--workspace|-w|-C)$/;
+/** A word only the shell can read, and a path `git grep` leaves out. */
+const NO_PATH = /[${}]/;
+const LEFT_OUT = /^:(?:[!^]|\(exclude\))\/?/;
+
+const TOKEN = /\\([\s\S])|'([^']*)'|"((?:\\[\s\S]|[^"\\])*)"|(\s+|(?<![^\s;&|()])\d*[<>]{1,2}&?\s*[^\s;&|()<>]+)|(\$\(|[`()&|;])|([\s\S])/g;
+
+/** The simple commands of a shell line, each a list of its words without quotes. A `$(` opens one, in double quotes too. */
+function commandsOf(line) {
+  const commands = [[]];
+  let word = null;
+  const close = (next) => {
+    if (word !== null) commands.at(-1).push(word);
+    word = null;
+    if (next) commands.push([]);
+  };
+  for (const [, escaped, single, double, space, operator, plain] of line.matchAll(TOKEN)) {
+    if (space !== undefined || operator !== undefined) {
+      close(operator !== undefined);
+      continue;
+    }
+    const quoted = double !== undefined && double.replace(/\\(["\\$`])/g, '$1');
+    if (quoted && quoted.includes('$(')) commands.unshift(...commandsOf(quoted));
+    word = (word || '') + (escaped ?? single ?? (double === undefined ? plain : quoted));
+  }
+  close(false);
+  return commands.filter((command) => command.length > 0);
+}
+
+/** The first npm script of a check that is handed words without a `--`, `{ script, words }`, or null. */
+function handedOn(check) {
+  for (const command of commandsOf(check)) {
+    const at = command.includes('npm') ? command.findIndex((word) => word === 'run' || word === 'run-script') : -1;
+    const after = at < 0 ? [] : command.slice(at + 1);
+    const end = after.indexOf('--');
+    const [script, ...words] = (end < 0 ? after : after.slice(0, end))
+      .filter((word, index, all) => !word.startsWith('-') && !NPM_VALUE.test(all[index - 1] || ''));
+    if (words.length > 0) return { script, words: words.join(' ') };
+  }
+  return null;
+}
+
+/** The paths the `git grep` of a command reads, or none when it has none. */
+function grepPaths(command) {
+  const at = command.findIndex((word, index) => word === 'git' && command[index + 1] === 'grep');
+  let pattern = false;
+  let ended = false;
+  let paths = [];
+  for (let index = at < 0 ? command.length : at + 2; index < command.length; index += 1) {
+    const word = command[index];
+    if (word === '--') {
+      if (pattern) paths = []; // what stood before it was a revision
+      ended = true;
+    } else if (!ended && word.startsWith('-')) {
+      if (PATTERN.test(word)) pattern = true;
+      if (PATTERN.test(word) || NUMBER.test(word)) index += 1;
+    } else if (!pattern) pattern = true;
+    else paths.push(word);
+  }
+  return paths.filter((word) => !NO_PATH.test(word)).map((word) => word.replace(/^:\//, '')); // a check runs at the top of the tree
+}
+
+/** Each `git grep` of a check: its paths, the ones among them it leaves out, and whether it reads a file git does not track. */
+function grepsOf(check) {
+  const commands = commandsOf(check);
+  if (commands.some((command) => command[0] === 'cd')) return [];
+  return commands.map((command) => {
+    const paths = grepPaths(command);
+    const out = paths.filter((word) => LEFT_OUT.test(word)).map((word) => word.replace(LEFT_OUT, ''));
+    return { paths, out, untracked: command.includes('--untracked') };
+  });
+}
+
+/** Whether a `git grep` over `spec` reads a line, a file git does not track yet included. A tree git cannot read says yes. */
+const holds = (tree, spec) => spawnSync('git', ['grep', '-q', '--untracked', '.', '--', spec], { cwd: tree, stdio: 'ignore' }).status !== 1;
+
+/** Each path a `git grep` of the check names where the tree holds nothing to read. */
+const lostPaths = (tree, check) => [...new Set(grepsOf(check).flatMap((grep) => grep.paths))].filter((spec) => !holds(tree, spec));
+
+/** The files of `adds`, which the item adds, that a `git grep` of the check covers and skips, since git does not track them yet. */
+const skippedFiles = (tree, check, adds) => adds.filter((file) => grepsOf(check).some((grep) =>
+  !grep.untracked && lib.ownedBy(file, grep.paths, tree) && !lib.ownedBy(file, grep.out, tree)));
+
+module.exports = { handedOn, lostPaths, skippedFiles };
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-check-form.test.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-check-form.test.cjs
new file mode 100644
index 0000000..762cc49
--- /dev/null
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-check-form.test.cjs
@@ -0,0 +1,43 @@
+'use strict';
+
+/**
+ * verify-item over a finalize_check whose `git grep` reads nothing: a build may move or delete the
+ * path the plan named, and `! git grep` and a count of zero are green over a path that is gone.
+ */
+
+const assert = require('node:assert/strict');
+const fs = require('node:fs');
+const path = require('node:path');
+const test = require('node:test');
+
+const { fixture } = require('./run-attribution-fixture.cjs');
+
+/** Item a, built: its module moved from src/old to src/new with the name its check says is gone. */
+function moved(t, check) {
+  const f = fixture(t, { a: { editable: ['src/old/a.cjs', 'src/new/a.cjs'], check: JSON.stringify(check) } });
+  const dispatch = f.start('--item', 'a');
+  fs.rmSync(path.join(f.root, 'src/old/a.cjs'));
+  f.write('src/new/a.cjs', 'module.exports = OldName;\n');
+  f.accepted(dispatch, ['src/old/a.cjs', 'src/new/a.cjs']);
+  return { ...f.verify('a'), printed: f.human('verify-item', 'a', '--tree', f.root).out, ran: fs.existsSync(path.join(f.root, 'ran')) };
+}
+
+test('verify-item is red over a check whose git grep names a path the build moved, and does not run it', (t) => {
+  for (const check of ['! git grep -n OldName -- src/old', 'test $(git grep -n OldName -- src/old | wc -l) -eq 0']) {
+    const result = moved(t, `touch ran && ${check}`);
+    assert.equal(result.ran, false, check);
+    assert.equal(result.code, 2, result.out);
+    assert.deepEqual(result.data.checks, [], check);
+    assert.match(result.printed, /^FAIL a: its finalize_check has a git grep on src\/old, where the tree holds no file, so it was not run; correct the path in the item's spec/m);
+  }
+});
+
+test('verify-item runs a check whose paths hold files, a new one git does not track yet among them', (t) => {
+  assert.equal(moved(t, '! git grep -n Nowhere -- src/new').code, 0);
+  assert.equal(moved(t, '! git grep -n OldName -- src').code, 2);
+  const f = fixture(t, { a: { editable: ['a.cjs', 'src/'], check: '"! git grep --untracked -n OldName -- src/new.cjs"' } });
+  const dispatch = f.start('--item', 'a');
+  f.write('src/new.cjs', 'module.exports = 2;\n');
+  f.accepted(dispatch, ['src/new.cjs']);
+  assert.equal(f.verify('a').code, 0);
+});
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-item-proof.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-item-proof.cjs
index 9ca4fe6..8818ba7 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-item-proof.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-item-proof.cjs
@@ -65,6 +65,7 @@ const { movedSwitchOffs } = require('./run-test-moves.cjs');
 const { owedProof, proveItem } = require('./run-real-app-prove.cjs');
 const { dispatchClaims } = require('./run-review-span.cjs');
 const { runItemChecks } = require('./run-item-check.cjs');
+const { lostPaths } = require('./run-check-form.cjs');
 const { noVerdictLine } = require('./run-check-refused.cjs');
 const { NO_VERDICT } = require('./run-exit.cjs');
 const { verifyItemCall } = require('./run-call.cjs');
@@ -376,10 +377,19 @@ function verifyItem(itemId, options) {
   let failed = outside.length > 0;
   const checks = [];
   const commands = [];
-  // Each check runs where the host's verification.run sends it, or here without the key (run-item-check.cjs).
-  const ran = runItemChecks(tree, config, items.filter((entry) => entry.spec.manifest.finalize_check)
-    .map((entry) => ({ item: entry.id, check: entry.spec.manifest.finalize_check })));
+  const own = items.filter((entry) => entry.spec.manifest.finalize_check)
+    .map((entry) => ({ item: entry.id, check: entry.spec.manifest.finalize_check }));
+  // A check whose `git grep` names a path the build moved or deleted finds nothing there and proves nothing.
+  const lost = new Map(own.map(({ item, check }) => [item, lostPaths(tree, String(check))]).filter(([, paths]) => paths.length > 0));
+  // Each other check runs where the host's verification.run sends it, or here without the key (run-item-check.cjs).
+  const ran = runItemChecks(tree, config, own.filter(({ item }) => !lost.has(item)));
   for (const entry of items) {
+    if (lost.has(entry.id)) {
+      out.push(`FAIL ${entry.id}: its finalize_check has a git grep on ${lost.get(entry.id).join(', ')}, where the tree holds no file, so it was not run; ` +
+        'correct the path in the item\'s spec to where the code went, or write `test ! -e <path>` for a path that must be gone');
+      failed = true;
+      continue;
+    }
     const done = ran.runs.find((one) => one.item === entry.id);
     if (!done) {
       out.push(`PASS ${entry.id} carries no finalize_check`);
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-plan-lint.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-plan-lint.cjs
index 17e79d5..4659944 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-plan-lint.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-plan-lint.cjs
@@ -24,6 +24,7 @@
  *   - every breaking test of the Test Plan is in the item's `ownership.editable`;
  *   - every `context.required` and `reads` path exists, or an open item the item depends on owns
  *     it (run-manifest-paths.cjs), the check the frontier makes before a dispatch;
+ *   - an item's `finalize_check` does what it says: the flow reads its exit code alone (run-check-form.cjs);
  *   - an after-ship mark is spelled `(after ship)` and sits on a success criterion of the brief
  *     alone (run-after-ship.cjs).
  * Two open items with no `depends_on` path between them that share an editable file are
@@ -50,8 +51,9 @@ const { isComplete, isDeferred } = require('./state-transition.cjs');
 const { acceptanceCriteria } = require('./run-mutant-coverage.cjs');
 const { gateHeld, gateMark } = require('./run-criterion-marks.cjs');
 const { MARK, NEAR } = require('./run-after-ship.cjs');
-const { pathCheck } = require('./run-manifest-paths.cjs');
+const { pathCheck, startedItems } = require('./run-manifest-paths.cjs');
 const { provesFindings } = require('./run-cases.cjs');
+const { handedOn, lostPaths, skippedFiles } = require('./run-check-form.cjs');
 
 const ITEM_SECTIONS = [
   'Description', 'Acceptance Criteria', 'Edge Cases', 'Out of Scope', 'Test Plan', 'Reuse',
@@ -327,6 +329,31 @@ function coverageFindings(brief, delivered, open, findings) {
   }
 }
 
+/**
+ * What an item's finalize_check says and its command does not do (run-check-form.cjs). `own` is the
+ * item's ownership.editable and `upstream` that of the open items it depends on: a path one of them has
+ * yet to make is no slip.
+ */
+function checkFindings(tree, id, check, own, upstream) {
+  const out = [];
+  const handed = handedOn(check);
+  if (handed) {
+    out.push(`finalize_check hands \`${handed.words}\` to the npm script \`${handed.script}\` as arguments; the flow reads the exit code alone, ` +
+      'so write the command alone, or its arguments after --');
+  }
+  const lost = lostPaths(tree, check).filter((spec) => ![...own, ...upstream].some((entry) => lib.overlaps(entry, spec, tree)));
+  if (lost.length > 0) {
+    out.push(`finalize_check has a git grep on ${lost.join(', ')}, where the tree holds no file, so it finds nothing there whatever the code says; ` +
+      'a word that must be gone reads `! git grep --untracked -n <word> -- <path>`, and a path that must be gone `test ! -e <path>`');
+  }
+  const skipped = skippedFiles(tree, check, own.filter((entry) => !/[*?[]/.test(entry) && !fs.existsSync(path.join(tree, entry))));
+  if (skipped.length > 0) {
+    out.push(`finalize_check has a git grep without --untracked over ${skipped.join(', ')}, which ${id} adds: ` +
+      'verify-item runs before the commit, and git skips a file it does not track');
+  }
+  return out.map((message) => `${id}: ${message}`);
+}
+
 /** Every item reachable from `id` through depends_on. */
 function reach(id, items, seen = new Set()) {
   const item = items.find((entry) => entry.id === id);
@@ -391,6 +418,13 @@ function lintPlan(tree, intent, configOf) {
   // The frontier's existence check, at plan time: a cited path exists or an open item it depends on creates it.
   const pathErrors = pathCheck(tree, intent);
   for (const [id, manifest] of manifests) findings.push(...pathErrors({ id, context: manifest.context, reads: manifest.reads }));
+  // An item a builder took is left to verify-item: its tree is the tree after its own build.
+  const started = startedItems(tree, intent.id, intent.items);
+  for (const [id, manifest] of manifests) {
+    if (!manifest.finalize_check || started.has(id)) continue;
+    const upstream = [...reach(id, intent.items)].flatMap((one) => editable.get(one) || []);
+    findings.push(...checkFindings(tree, id, String(manifest.finalize_check), editable.get(id), upstream));
+  }
   // A completed item whose spec is gone delivers what the Item Map says it does.
   for (const [id, ids] of delivered) {
     if (ids === undefined) {
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-plan-lint.test.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-plan-lint.test.cjs
index 55379d0..499453b 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-plan-lint.test.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-plan-lint.test.cjs
@@ -422,6 +422,60 @@ test("a dependency through a third item counts", () => {
   assert.deepEqual(findings(result.out), []);
 });
 
+// verify-item judges a finalize_check by its exit code alone, so what its words say must be what its command does.
+const checking = (check, items = ITEMS) => ({ ...items, "card-store": items["card-store"].replace("\n\n## Technical Notes", `\nfinalize_check: ${JSON.stringify(check)}\n\n## Technical Notes`) });
+/** The plan in a repository, where git can say which files a `git grep` reads. */
+function repository(options) {
+  const tree = plan(options);
+  spawnSync("git", ["init", "-q"], { cwd: tree.root });
+  return tree;
+}
+
+test("a finalize_check that hands an npm script words without a -- is a finding", () => {
+  assertOneFinding(repository({ items: checking("npm run lint exits 0") }),
+    /^FINDING card-store: finalize_check hands `exits 0` to the npm script `lint` as arguments; the flow reads the exit code alone, so write the command alone, or its arguments after --$/);
+  for (const check of ["npm run lint", "npm run -s lint && node a.mjs", "npm --prefix site run build", "npm run build --prefix site", "npm run test -- test/store.test.ts"]) {
+    assert.deepEqual(findings(lint(repository({ items: checking(check) })).out), [], check);
+  }
+});
+
+test("a finalize_check whose git grep names a path that holds no file is a finding, whatever stands around the call", () => {
+  const lost = (paths) => new RegExp(`^FINDING card-store: finalize_check has a git grep on ${paths}, where the tree holds no file, so it finds nothing there whatever the code says; ` +
+    "a word that must be gone reads `! git grep --untracked -n <word> -- <path>`, and a path that must be gone `test ! -e <path>`$");
+  assertOneFinding(repository({ items: checking("git grep -n OldName -- src prints nothing") }), lost("prints, nothing"));
+  for (const check of [
+    "! git grep -n OldName -- src/typo", "! git grep -qn OldName src/typo", "! git grep -n -e OldName src/typo", "test $(git grep -n OldName -- src/typo | wc -l) -eq 0",
+    'test "$(git grep -h OldName -- src/typo | wc -l)" = 0', "npm run lint && ! git grep -nE 'Old|Name && x' -- src src/typo ':!src/cards.ts'",
+  ]) assertOneFinding(repository({ items: checking(check) }), lost("src/typo"));
+  for (const check of [
+    "! git grep -n OldName -- src test", "! git grep -qn OldName src", "git grep -c -- '--dot' -- src/store.ts", "! git grep -n -e Old -e Name -- 'src/*.ts' ':!src/cards.ts'",
+    "test $(git grep -h -A 2 OldName src 2>/dev/null | wc -l) -eq 0", "! git grep -n -e Old -e Name src", "! git grep -n OldName HEAD -- src",
+    "! git grep -n OldName -- $WHERE src/{store,cards}.ts", "cd site && ! git grep -n OldName -- pages", "! git -C site grep -n OldName -- pages",
+  ]) assert.deepEqual(findings(lint(repository({ items: checking(check) })).out), [], check);
+  assert.deepEqual(findings(lint(plan({ items: checking("! git grep -n OldName -- src/typo") })).out), [], "a tree git cannot read");
+});
+
+test("a finalize_check may name a file its own item or one it depends on creates, and a builder that took the item ends the lint of it", () => {
+  const items = checking("! git grep --untracked -n OldName -- src/balance.ts :/src/new", { ...ITEMS, "card-store": ITEMS["card-store"].replace("    - src/store.ts\n", "    - src/store.ts\n    - src/balance.ts\n    - src/new/card.ts\n") });
+  assert.deepEqual(findings(lint(repository({ items })).out), []);
+  const later = { ...items, "card-store": items["card-store"].replace(/\nfinalize_check: .*/, ""), "show-balance": ITEMS["show-balance"].replace("\n\n## Technical Notes", '\nfinalize_check: "! git grep -n OldName -- src/balance.ts"\n\n## Technical Notes') };
+  assert.deepEqual(findings(lint(repository({ items: later })).out), []);
+  const taken = repository({ items: checking("! git grep -n OldName -- src/typo") });
+  write(taken.root, ".specs-inferno/intents/gift-cards/reviews/card-store.yaml", "item: card-store\nverdict: fix\n");
+  assert.deepEqual(findings(lint(taken).out), []);
+});
+
+test("a finalize_check whose git grep skips the files its own item adds is a finding, since verify-item runs before the commit", () => {
+  const adds = { ...ITEMS, "card-store": ITEMS["card-store"].replace("    - src/store.ts\n", "    - src/store.ts\n    - src/new/card.ts\n    - src/later/**\n") };
+  for (const check of ["! git grep -n OldName -- src test", "git grep --untracked -q Card -- src && ! git grep -n OldName -- src/new"]) {
+    assertOneFinding(repository({ items: checking(check, adds) }),
+      /^FINDING card-store: finalize_check has a git grep without --untracked over src\/new\/card\.ts, which card-store adds: verify-item runs before the commit, and git skips a file it does not track$/);
+  }
+  for (const check of ["! git grep --untracked -n OldName -- src", "! git grep -n OldName -- test src/store.ts", "! git grep -n OldName -- src ':!src/new'"]) {
+    assert.deepEqual(findings(lint(repository({ items: checking(check, adds) })).out), [], check);
+  }
+});
+
 // A success criterion whose instrument runs only after the landing ends in `(after ship)`; only the
 // brief carries that mark, spelled so the intent review's recorder reads it.
 test("a success criterion marked (after ship) lints clean, a misspelled mark and an item criterion marked so are findings", () => {
diff --git a/src/flows/inferno/agents/planner/agent.md b/src/flows/inferno/agents/planner/agent.md
index 3c093cd..1a9e196 100644
--- a/src/flows/inferno/agents/planner/agent.md
+++ b/src/flows/inferno/agents/planner/agent.md
@@ -142,7 +142,7 @@ diagnosis:                    # required on corrective items
 design_contract:              # optional
   - path: mockups/foo.html
     reason: authoritative design, match every value exactly
-finalize_check: "<one-line invariant the orchestrator runs>"   # optional
+finalize_check: "! git grep --untracked -n OldName -- src"   # optional
 ```
 
 `context.required` is minimal and holds every `design_contract` path; `run.cjs frontier` names a missing field. No `reason:` holds a colon followed by a space, and no placeholder path is saved. An item may own a host config under `.specs-inferno/`; its change stays outside the item's proof and what its review binds.
@@ -173,7 +173,7 @@ Every number that travelled with a command becomes a `probes:` entry on the item
 - An item that writes or changes a reader-facing string cites the host's reader profile in `context.required` and tells the builder to invoke the writing skill the host's rules name.
 - A design source the UI must reproduce is the fidelity contract: cite it in `design_contract` on every UI item it covers, with a criterion that every value matches it.
 - Platform work built on one OS verifies through code, gated tests and a cross-target compile. Hardware this machine lacks is never a merge gate; the item names what stands in.
-- No standalone verify item by default: a cheap, scoped invariant rides as `finalize_check:` on the item that owns the change. Emit a `kind: test` item only when verification needs reasoning one command cannot express.
+- No standalone verify item by default: a cheap, scoped invariant rides as `finalize_check:` on the item owning the change. A `kind: test` item only when verification needs reasoning no command expresses.
 
 ## state.yaml discipline
 
diff --git a/src/flows/inferno/commands/inferno-planner.md b/src/flows/inferno/commands/inferno-planner.md
index c88133b..73eb439 100644
--- a/src/flows/inferno/commands/inferno-planner.md
+++ b/src/flows/inferno/commands/inferno-planner.md
@@ -142,7 +142,7 @@ diagnosis:                    # required on corrective items
 design_contract:              # optional
   - path: mockups/foo.html
     reason: authoritative design, match every value exactly
-finalize_check: "<one-line invariant the orchestrator runs>"   # optional
+finalize_check: "! git grep --untracked -n OldName -- src"   # optional
 ```
 
 `context.required` is minimal and holds every `design_contract` path; `run.cjs frontier` names a missing field. No `reason:` holds a colon followed by a space, and no placeholder path is saved. An item may own a host config under `.specs-inferno/`; its change stays outside the item's proof and what its review binds.
@@ -173,7 +173,7 @@ Every number that travelled with a command becomes a `probes:` entry on the item
 - An item that writes or changes a reader-facing string cites the host's reader profile in `context.required` and tells the builder to invoke the writing skill the host's rules name.
 - A design source the UI must reproduce is the fidelity contract: cite it in `design_contract` on every UI item it covers, with a criterion that every value matches it.
 - Platform work built on one OS verifies through code, gated tests and a cross-target compile. Hardware this machine lacks is never a merge gate; the item names what stands in.
-- No standalone verify item by default: a cheap, scoped invariant rides as `finalize_check:` on the item that owns the change. Emit a `kind: test` item only when verification needs reasoning one command cannot express.
+- No standalone verify item by default: a cheap, scoped invariant rides as `finalize_check:` on the item owning the change. A `kind: test` item only when verification needs reasoning no command expresses.
 
 ## state.yaml discipline
 
```
