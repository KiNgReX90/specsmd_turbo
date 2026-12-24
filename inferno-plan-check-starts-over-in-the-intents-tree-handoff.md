# Handoff: the plan cross-check keeps its rounds per branch, so a plan checked on the base and repaired in its intent's tree is read whole again

Row 0dt. A session of the first host reported it on 2026-12-22 from Omega. Read in the code of the tip `3a215d35`, whose `src/` equals the build `915c1677` the host runs. Reproduced on Alpha the same day.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of the tip.

## What is wrong

1. **A plan is meant to be read whole once.** After the first pass come at most two fix rounds, each one cross-checker over the earlier findings and the repair, "so the plan is never read whole again" (`S/run-scan-rounds.cjs:6-7`).
2. **The rounds are kept per branch.** They stand beside `plan-<intent>` under the folder of the tree's branch (`S/run-scan.cjs:247`, `:269`, `S/run-state-dir.cjs:62`).
3. **A plan outlives the branch it was checked on.** It is committed and checked on the base. Its intent is then claimed, and the claim opens a branch and a tree of its own. A repair made there is checked there.
4. **That call finds no round.** It starts the first pass over the whole plan with every cross-checker, and says nothing about the pass that exists. The two fix rounds start over as well.

## Evidence

- **Reproduced** on Alpha on 2026-12-22 at 21:05Z. The first pass on the base sends two cross-checkers and collects one finding. The same command after a repair in the intent's tree prints "the pass over its whole plan, 2 cross-checkers".
- **Four of four starts on the host that day met it.** Each checked its plan on main, claimed the intent and repaired the plan in the intent's tree.

| Intent | Pass on main | What the call in its own tree did |
| --- | --- | --- |
| every-requirement-closes-only-on-every-limb-the-cra-names, Delta | 07:09Z, 2 cross-checkers, 14 findings | 08:02:38Z the whole plan again with 3, 8 findings at 08:07:37Z, then two fix rounds to the cap |
| the-intake-asks-every-limb-of-the-scope-and-class-tests-and-the-site-check-states-the-reach, Omega | 13:19Z, 2 cross-checkers, 9 findings | 17:22:02Z the whole plan again with 2, 9 new findings at 17:25:14Z, then one fix round |
| the-reports-the-policy-and-the-technical-file-print-every-limb-and-name-the-maker, Delta | 13:19Z, 1 cross-checker, 6 findings | 13:29:23Z the whole plan again, which the session did not send out |
| exploited-again-after-a-correction-owes-only-the-reports-the-platform-no-longer-holds, Omega | 19:45Z, 2 cross-checkers, 17 findings | 20:16:26Z the whole plan again with 3, which the session replaced by one scanner of its own |

Hours: about 8 min of wall time and five cross-checkers on the first two, on 2026-12-22. The other two sessions went around it by hand.

## How to fix

1. **Keep a plan's rounds per intent**, in one folder of the repository's cache that every tree of it shares. `.plans/<intent>` clashes with no branch, since no part of a branch name starts with a dot. The scan's own folder is `.plans/<intent>/plan`, one level deeper, because the rounds and the gaps file stand beside that folder and not in it (`<dir>-rounds.json`, `<dir>-rounds/`, `<dir>-gaps.txt`). All of a plan then stands under `.plans/<intent>`, and one removal clears it.
2. **Nothing else moves.** The scan of the diff and the item scans stay with their branch, whose code they read.
3. **The ship clears it.** Today the rounds go with the branch's folder, which the host's `ship_cleanup` removes. `removeWorktree` (`S/run-ship.cjs:178-200`), which ship and teardown share, removes the folder itself right after `git branch -d`: `fs.rmSync(path.dirname(planDir(primary, id)), { recursive: true, force: true })` with `id = intentOf(branch)`.
   - Only when `lib.readLedger(primary)` no longer holds the intent, or holds it as completed. A teardown of an intent that was given back as `pending` keeps its rounds, since its plan still stands.
   - It needs no host command, so a host without `ship_cleanup` is served too.
   - Read, not tried.
4. A round kept under a branch before the update is not found after it, so a plan in between has one more first pass.

**Tried on an export of the tip** on Alpha on 2026-12-22, points 1 and 2. The first test below is red on the tip and green with the diff. The second proves the workaround: it copies the rounds by hand and passes on the tip. With the diff it has nothing to copy and returns at once, so it leaves with the fix. The seven test files on scans and state folders pass, 56 of 56. Tried again on 2026-12-24 on an export of `1eb4a145` with the deeper folder of point 1: both tests are green.

A collect that finds nothing clears the record, as today. An item added to a checked intent (row 0ba) then gets a pass over the whole plan, which is right, since nobody has read it.

```diff
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-scan.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-scan.cjs
@@ -22,7 +22,7 @@
 const path = require('path');
 
 const lib = require('./run-lib.cjs');
-const { stateDir } = require('./run-state-dir.cjs');
+const { planDir, stateDir } = require('./run-state-dir.cjs');
 const proofs = require('./run-proofs.cjs');
 const gate = require('./run-gate.cjs');
 const { resolveBase, unmetPrerequisites } = require('./run-intents.cjs');
@@ -266,7 +266,7 @@
     };
   }
   const root = scanRoot(tree);
-  const dir = options.item ? path.join(root, `item-${options.item}`) : options.plan ? path.join(root, `plan-${intent}`) : root;
+  const dir = options.item ? path.join(root, `item-${options.item}`) : options.plan ? planDir(tree, intent) : root;
   const { agent, model } = hostActor('scanner', config);
   const context = { intent, config, options, ids, dir, agent, model, maxLines: MAX_LINES };
   if (!options.plan && !options.item && !owed.scanOwed(tree, intent)) {
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-state-dir.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-state-dir.cjs
@@ -61,7 +61,14 @@
 /** The folder of the tree's run records. */
 const stateDir = (tree) => place(tree).dir;
 
+/**
+ * The folder of a plan's cross-check: one per intent, whatever tree or branch the call runs in, since
+ * a plan is checked on the base and repaired in its intent's own tree. No branch maps there either.
+ * The rounds and the gaps file stand beside it, so its parent folder holds all there is of a plan.
+ */
+const planDir = (tree, intent) => path.join(lib.cacheDir(tree), '.plans', intent, 'plan');
+
 /** The merge slot holder a tree takes, renews and releases by default: its branch, or its detached folder's name. */
 const holderOf = (tree) => place(tree).holder;
 
-module.exports = { branchDir, holderOf, sameTree, stateDir };
+module.exports = { branchDir, holderOf, planDir, sameTree, stateDir };
```

The test, `S/run-scan-plan-tree.test.cjs`:

```js
'use strict';
// A plan checked on the base and repaired in its intent's own tree has its fix round there, never a
// second pass over the whole plan.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { git, repo, run, write } = require('./review-fixture.cjs');
const { READER_WORDS } = require('./run-scan-slices.cjs');

const PLAN = '.specs-inferno/intents/beta';
const RUN_BRANCH = 'inferno-intent/beta-20261222T195150Z';
const item = (id, words) => `---\nid: ${id}\ntitle: "${id}"\nintent: beta\nstatus: pending\ndepends_on: []\n---\n\n# Work Item: ${id}\n\n` +
  `${Array.from({ length: words }, (_, index) => `w${index}`).join(' ')}\n`;
const briefs = (out) => [...out.matchAll(/^dispatch \S+(?: model \S+)? scan \S+ brief (\S+)$/gm)].map((line) => line[1]);
const answer = (brief, lines) => write(path.dirname(brief), path.basename(brief).replace(/\.md$/, '.yaml'), `question: cross-check\nlines:${lines}\n`);

/** The pass on main, collected with one finding; then the intent's tree on its own branch, with the plan repaired there. */
function repairedInItsTree() {
  const words = Math.floor(READER_WORDS / 2) + 100;
  const fixture = repo({ files: {
    '.claude/agents/specsmd-inferno-scanner.md': '---\nname: specsmd-inferno-scanner\n---\n',
    [`${PLAN}/brief.md`]: 'b b b', [`${PLAN}/work-items/b-one.md`]: item('b-one', words), [`${PLAN}/work-items/b-two.md`]: item('b-two', words),
  } });
  const pass = run(fixture, ['scan', '--plan', 'beta', '--tree', fixture.root]);
  const sent = briefs(pass.out);
  assert.equal(sent.length, 2, pass.out + pass.err);
  answer(sent[0], '\n  - file: src/a.ts\n    line: 1\n    kind: gap\n    claim: nobody owns the producer\n    proof: "rg -n producer src"');
  answer(sent[1], ' []');
  const collected = run(fixture, ['scan', '--collect', '--plan', 'beta', '--tree', fixture.root]);
  assert.equal(collected.code, 2, collected.out + collected.err);
  const tree = path.join(path.dirname(fixture.root), 'beta-tree');
  git(fixture.root, ['worktree', 'add', '-q', '-b', RUN_BRANCH, tree]);
  fs.appendFileSync(path.join(tree, PLAN, 'work-items/b-one.md'), 'the producer is owned here\n');
  git(tree, ['commit', '-qam', 'the plan repaired']);
  return { fixture, tree, folder: path.dirname(path.dirname(sent[0])) };
}

test('a plan repaired in its intent\'s tree gets its fix round there, over the earlier findings and the repair', () => {
  const { fixture, tree } = repairedInItsTree();
  const again = run(fixture, ['scan', '--plan', 'beta', '--tree', tree]);
  assert.match(again.out, /fix round 1 of 2, one cross-checker over the earlier findings and the repair/);
  const [brief] = briefs(again.out);
  const text = fs.readFileSync(brief, 'utf8');
  assert.match(text, /^- earlier r1-1 gap src\/a\.ts:1: nobody owns the producer/m);
  assert.match(text, /^- changed work-items\/b-one\.md: read only the hunks of diff -u /m);
  assert.doesNotMatch(text, /b-two\.md: read/);
});

test('until then the first round, copied by hand to the intent\'s branch, gives the same fix round', () => {
  const { fixture, tree, folder } = repairedInItsTree();
  const to = path.join(path.dirname(path.dirname(folder)), RUN_BRANCH, 'scan');
  if (!fs.existsSync(path.join(folder, 'plan-beta-rounds.json'))) return;
  fs.mkdirSync(to, { recursive: true });
  for (const name of ['plan-beta-rounds.json', 'plan-beta-rounds']) fs.cpSync(path.join(folder, name), path.join(to, name), { recursive: true });
  const again = run(fixture, ['scan', '--plan', 'beta', '--tree', tree]);
  assert.match(again.out, /fix round 1 of 2, one cross-checker/);
});
```

A third test, in `S/run-ship-cleanup.test.cjs`: a ship of a completed intent leaves no `.plans/<intent>` in the cache, without `ship_cleanup` too, and a teardown of an intent the ledger holds as `pending` leaves it. Red without point 3.

What must not change: a second first pass still starts when the whole plan has no round on record. What the shorter pass no longer reads twice is still held by the fix round over the earlier findings and every changed hunk, by each item's own check at its dispatch and by its cold review.

## Which part is the flow and which the host

The flow's: the rounds follow the branch and not the plan. The host's: its session briefs order the check on main before the claim and the repair after it. A brief that orders the claim first, and then the check with `--tree <the intent's tree>`, never meets this.

## Until it is built

Claim the intent before its plan is checked, and give `scan --plan <intent>` the intent's tree every time. When the first pass already ran on the base, copy its rounds before the next call. Both names start with `plan-<intent>-rounds` and stand in `~/.cache/specsmd-inferno/<repository>/<base>/scan/`:

`mkdir -p <cache>/<the intent's branch>/scan && cp -r <cache>/<base>/scan/plan-<intent>-rounds <cache>/<base>/scan/plan-<intent>-rounds.json <cache>/<the intent's branch>/scan/`
