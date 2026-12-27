# Handoff: ship refuses a green intent once, because the intent's own close took one command's proof away

Row 0fm, at main `80fe3051`, here the tip. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

The orchestrator gates, then closes and archives, then ships (`src/flows/inferno/agents/orchestrator/agent.md`, steps 1, 5 and 6 of Finalize). The close writes `state.yaml` and `archive/state.yaml` and moves the intent's folder to `archive/intents/`.

A proof is keyed on the files its command's scope names. A host can have a finalize command whose scope names the ledger, because one of its tests reads it. The gate proved that command on the ledger as it was before the close. On the closed tree `green` finds no proof for it, and ship ends with exit 3 and `run gate first`, though nothing else moved.

So on such a host every ship that follows the steps is refused once. The refusal names no command, so the session first has to find out what is missing.

`verification.ship_runs` (`S/run-ship-runs.cjs`) answers just this when a fold took the proof away: ship runs the command itself, on the tree that merges. It does not look at the close.

## Evidence

- The first host, 27 December 2026, on `12ef5060`. The gate was green at 00:53:33Z over 28 finalize commands, and the close was committed at 00:53:58Z. The ship of 00:55:02Z was refused at 00:58:10Z. One command of 99 s was missing. It was proven by hand on the closed tree, and the merge stands at 01:06:04Z, 8 minutes after the refusal.
- That host's scope names both ledger files since 23 November, for a test that asks whether a named intent is open. Twelve intents shipped since. The refusal was measured on the last one and not counted on the others.
- At the tip, on the flow's own fixture: gate, close, ship ends with exit 3, `no green marker for <hash>` and `run gate first`. `S/run-ship-runs.cjs` is the same file at the tip and in `12ef5060`.

## How to fix

1. `beforeFold` also says which commands the close moved. Such a command has no proof at HEAD and has one on an earlier commit of the branch, and every commit since changed only what a close writes. A command that was red on what it reads now is not one of them. It stays the gate's, which asks for the cause.
2. `answerFold` runs these as it runs what a fold of `ship_runs` paths left: in the tree, before the merge, up to the first red, under the same mark and at the head of the merge slot.
3. `green` names the commands without a proof, at most five. A host without the key then sees what it owes.
4. The key's line in `config.example.yaml` and the head of `S/run-ship.cjs` say so.

What must not change: the same commands run on the tree that merges, and a red one merges nothing. Any other change of the branch behind its gate is the gate's. Without `verification.ship_runs` ship runs nothing.

Decided: the key stays the host's yes to a ship that runs commands, so a host without it gains only the names in the refusal.

Tried with the diff below. Four new tests in `run-ship-runs.test.cjs`, of which three are red on the tip: the close alone, a red on the closed ledger that no later ship runs again, and the close together with a fold. The fourth holds a tree no gate proved to the gate, before and after. Green with it: `run-ship-runs` 25, `run-ship` 15, `run-gate-rerun` 12, `run-gate-cli` 14. The rest of the suite did not run with it.

Beside the diff the line of `ship_runs` in `src/flows/inferno/agents/orchestrator/config.example.yaml` gains one clause after "where they must not reach the intent review;":

> a command that lost its proof to the intent's own close alone, such as one whose scope names state.yaml, runs at ship the same way;

```diff
--- a/S/run-fixture.cjs
+++ b/S/run-fixture.cjs
@@ -208,7 +208,7 @@ function opened(fixture) {
 
 // --- ship ----------------------------------------------------------------
 /** Take alpha all the way to the state ship expects: closed, archived, gated. */
-function closed(fixture) {
+function closed(fixture, between = null) {
   const { tree, branch } = opened(fixture);
   write(tree, "src/a.ts", "export const a = 7;\n");
   git(tree, ["commit", "-qam", "the work"]);
@@ -222,6 +222,12 @@ function closed(fixture) {
       { cwd: tree },
     );
   }
+  // What a session does with every item completed and the ledger still open, as the gate that comes before the close.
+  if (between) {
+    git(tree, ["add", "-A"]);
+    git(tree, ["commit", "-qm", "specsmd(alpha): every item complete"]);
+    between({ tree, branch });
+  }
   execFileSync(process.execPath, [WRITER, "close-intent", "--intent", "alpha", "--file", state], { cwd: tree });
   execFileSync(process.execPath, [WRITER, "archive-intent", "--intent", "alpha", "--file", state], { cwd: tree });
   git(tree, ["add", "-A"]);
--- a/S/run-gate-rerun.cjs
+++ b/S/run-gate-rerun.cjs
@@ -97,7 +97,7 @@ function causeUsage(command, options) {
 }
 
 /** The reds of this branch's verdict whose command reads in `reading` what it was red on; one that holds no inputs, on the code `hash` names. */
-function redOn(tree, config, selected, hash, reading) {
+function redOn(tree, config, selected, hash, reading = readTree(tree, config)) {
   const last = jobs.readJson(branchFile(tree, VERDICT));
   const reads = (command) => proofs.commandProof(tree, config, selected, command, undefined, reading).hash;
   return (last && Array.isArray(last.reds) ? last.reds : []).filter((red) => (red.hash ? red.hash === reads(red.command) : last.hash === hash));
@@ -245,4 +245,4 @@ function shipReruns(primary, base, tree, selected, out) {
   return { lines, spend: () => files.forEach((file) => fs.rmSync(file, { force: true })) };
 }
 
-module.exports = { causeUsage, detachRerun, pend, rerunOf, rerunOn, settle, shipReruns };
+module.exports = { causeUsage, detachRerun, pend, redOn, rerunOf, rerunOn, settle, shipReruns };
--- a/S/run-gate.cjs
+++ b/S/run-gate.cjs
@@ -446,7 +446,10 @@ function green(options) {
     const payload = merge.after.length > 0 ? { green: true, hash, after_ship: merge.after } : { green: true, hash };
     return { exit: 0, payload, out: [...restored, ...smoke.out, `green ${hash}`] };
   }
-  if (missing.length > 0) out.push(`no green marker for ${hash}`, 'run gate first');
+  if (missing.length > 0) {
+    const more = missing.length > 5 ? ` and ${missing.length - 5} more` : '';
+    out.push(`no green marker for ${hash}`, `without a proof on this tree: ${missing.slice(0, 5).join(', ')}${more}`, 'run gate first');
+  }
   return { exit: 3, payload: { green: false, hash, missing, owed }, out };
 }
 
--- a/S/run-ship-runs.cjs
+++ b/S/run-ship-runs.cjs
@@ -10,6 +10,11 @@
  * A ledger path that no scope of the config names, such as another intent's claim, is in no proof, so
  * beside those paths it counts for nothing. The tree is marked while the commands run (run-busy.cjs).
  *
+ * The close of the intent itself is answered the same way. It comes after the gate and changes the ledgers and the folders of
+ * intents alone, so a command whose scope names one of those had its proof on a ledger that was still open, and every ship of such
+ * a host ended owing a gate for that one command. A command with a proof on the commit the close was made on runs here on the
+ * closed tree, unless it was red on just that.
+ *
  * No command reads less for it: the same commands run on the same tree, at the ship in place of
  * the gate. So everything else stays the gate's, and ship then runs nothing and ends as it does
  * without the key: a fold that brought in any other path, or nothing since an earlier ship folded; a
@@ -28,33 +33,58 @@ const busy = require('./run-busy.cjs');
 const { stateDir } = require('./run-state-dir.cjs');
 const proofs = require('./run-proofs.cjs');
 const { changedPaths, describe, green, mergeBase } = require('./run-gate.cjs');
-const { settle } = require('./run-gate-rerun.cjs');
+const { redOn, settle } = require('./run-gate-rerun.cjs');
 const { mergeSlot, shipRuns } = require('./run-config-gates.cjs');
 const { configuredLanes } = require('./run-lane-config.cjs');
 const { checkRounds } = require('./run-check-session.cjs');
 const { noVerdictLine } = require('./run-check-refused.cjs');
 const { gateStartCall } = require('./run-call.cjs');
-const { readBy } = require('./run-tree-read.cjs');
+const { readBy, readCommit } = require('./run-tree-read.cjs');
 const slot = require('./run-slot.cjs');
 
+/** What close-intent and archive-intent write: the two ledgers and the folders of intents. */
+const CLOSES = [`${lib.SPECS_DIR}/state.yaml`, `${lib.SPECS_DIR}/archive/**`, `${lib.SPECS_DIR}/intents/**`];
+// Without rename detection a move names both its paths, and -z gives each as it is on disk.
+const between = (tree, from, to) => lib.git(tree, ['diff', '--name-only', '--no-renames', '-z', from, to]).split('\0').filter(Boolean);
+
+/**
+ * Those of `commands`, none proven at HEAD, that the close moved, with the files it changed: each has a proof on an earlier commit
+ * of this branch, every commit since changed nothing but what a close writes, and none was red on what it reads now.
+ */
+function closedOver(tree, config, selected, commands) {
+  const reds = redOn(tree, config, selected, lib.codeTreeHash(tree)).map((red) => red.command);
+  const asked = commands.filter((command) => !reds.includes(command));
+  let at = 'HEAD';
+  while (asked.length > 0) {
+    const earlier = lib.git(tree, ['rev-parse', '--verify', '--quiet', `${at}^`], { tolerate: true });
+    if (!earlier || !between(tree, earlier, at).every((file) => lib.matchesAny(file, CLOSES))) break;
+    at = earlier;
+    const reading = readCommit(tree, at, config);
+    const moved = asked.filter((command) => proofs.readProof(proofs.commandProof(tree, config, selected, command, undefined, reading)));
+    if (moved.length > 0) return { commands: moved, files: between(tree, at, 'HEAD') };
+  }
+  return { commands: [], files: [] };
+}
+
 /**
- * The tree right before ship's fold: its commit and the finalize commands proven on it, or null without the key.
+ * The tree right before ship's fold: its commit, the finalize commands proven on it and those the close moved, or null without the key.
  * A record running then is waited for here, since one refused after the fold would leave the next ship nothing to answer.
  */
 function beforeFold(tree, selected) {
   const config = lib.readConfig(tree, selected);
   if (shipRuns(config).length === 0) return null;
   busy.refuseRacing(tree);
-  const proven = (config.verification.finalize || [])
-    .filter((command) => proofs.readProof(proofs.commandProof(tree, config, selected, command)));
-  return { head: lib.git(tree, ['rev-parse', 'HEAD']), proven };
+  const commands = config.verification.finalize || [];
+  const proven = commands.filter((command) => proofs.readProof(proofs.commandProof(tree, config, selected, command)));
+  const closed = closedOver(tree, config, selected, commands.filter((command) => !proven.includes(command)));
+  return { head: lib.git(tree, ['rev-parse', 'HEAD']), proven, closed };
 }
 
-/** True when the fold brought in a path under the key and no other that a check reads, and left without a proof only commands that had one. */
+/** True when the fold brought in no path a check reads but those under the key, and each command without a proof lost it to one of them, or to the close. */
 function answers(config, before, folded, missing) {
   const [read, named] = [readBy(config), (file) => lib.matchesAny(file, shipRuns(config))];
-  return folded.some(named) && folded.every((file) => named(file) || !read(file)) &&
-    missing.every((command) => before.proven.includes(command));
+  return folded.every((file) => named(file) || !read(file)) &&
+    missing.every((command) => before.closed.commands.includes(command) || (folded.some(named) && before.proven.includes(command)));
 }
 
 /** The lane the branch touched whose scope the fold reached: a gate starts it again, and `green` reads no lane but smoke. */
@@ -103,11 +133,11 @@ function answerFold(base, asked, before) {
   if (proof.exit === 0 || !before || proof.payload.owed.length > 0) return asBefore;
   const config = lib.readConfig(tree, selected);
   const { missing } = proof.payload;
-  // Without rename detection a move names both its paths, and -z gives each as it is on disk.
-  const folded = lib.git(tree, ['diff', '--name-only', '--no-renames', '-z', before.head, 'HEAD']).split('\0').filter(Boolean);
+  const folded = between(tree, before.head, 'HEAD');
   if (!answers(config, before, folded, missing)) return asBefore;
-  const lane = voidedLane(tree, config, base, folded.filter(readBy(config)));
-  if (lane) return { ...asBefore, lines: [`the fold changed what the ${lane.name} lane reads, so ship ran nothing`] };
+  const byClose = missing.filter((command) => before.closed.commands.includes(command));
+  const lane = voidedLane(tree, config, base, [...folded, ...(byClose.length > 0 ? before.closed.files : [])].filter(readBy(config)));
+  if (lane) return { ...asBefore, lines: [`the ${folded.length > 0 ? 'fold' : 'close'} changed what the ${lane.name} lane reads, so ship ran nothing`] };
   const turn = mergeSlot(config) ? slot.take(tree, { intent: asked.intent }) : { head: true, out: [] };
   if (!turn.head) return { ...asBefore, lines: [...turn.out, `queued behind ${turn.ahead[0]} (${turn.ahead.length} ahead), so ship ran nothing`] };
 
@@ -120,7 +150,11 @@ function answerFold(base, asked, before) {
     busy.end(tree, 'ship');
   }
   const { results, lines, passed } = ran;
-  const said = [...turn.out, `the fold of ${base} brought in no path a check reads but those of verification.ship_runs, so ship ran what it left without a proof:`, ...lines];
+  const why = [
+    ...(byClose.length > 0 ? [`the close changed the ledger after the gate, and ${byClose.join(', ')} read${byClose.length > 1 ? '' : 's'} it`] : []),
+    ...(byClose.length < missing.length ? [`the fold of ${base} brought in no path a check reads but those of verification.ship_runs`] : []),
+  ];
+  const said = [...turn.out, `${why.join(', and ')}, so ship ran what that left without a proof:`, ...lines];
   if (!passed) {
     // As a red gate --wait gives its ticket up: the next step is a fix or a gate, which takes one again.
     slot.release(tree);
--- a/S/run-ship-runs.test.cjs
+++ b/S/run-ship-runs.test.cjs
@@ -148,6 +148,85 @@ test("ship runs the one command a fold of ship_runs paths left without a proof,
   assert.equal(git(fixture.root, ["rev-parse", "main"]), git(fixture.root, ["rev-parse", "origin/main"]));
 });
 
+const LEDGER = ".specs-inferno/state.yaml";
+
+/** Alpha gated green while its ledger is still open, then closed and archived, the order the orchestrator's steps have; SCOPED reads the ledger. */
+function closedAfterGate(options) {
+  const fixture = hosted({ scoped: LEDGER, ...options });
+  const made = closed(fixture, ({ tree }) => {
+    intentReviewed(tree, "alpha", "verdict: clean\n", lib.readConfig(tree));
+    fixture.tree = tree;
+    const gate = run(fixture, ["gate", "--tree", tree]);
+    assert.equal(gate.code, 0, gate.out + gate.err);
+  });
+  ranSince(fixture);
+  return { fixture, ...made };
+}
+
+/** The commands a ship would hold for moved by the close, read from the cache the fixture's own runs wrote to. */
+function movedByClose(fixture, tree) {
+  const home = process.env.XDG_CACHE_HOME;
+  process.env.XDG_CACHE_HOME = fixture.cache;
+  try {
+    return beforeFold(tree).closed.commands;
+  } finally {
+    if (home === undefined) delete process.env.XDG_CACHE_HOME;
+    else process.env.XDG_CACHE_HOME = home;
+  }
+}
+
+test("ship runs the command that reads the ledger after the intent's own close, which comes behind the gate", () => {
+  const { fixture, tree } = closedAfterGate();
+  const at = fs.realpathSync(tree);
+
+  const result = ship(fixture, tree);
+
+  assert.equal(result.code, 0, result.out + result.err);
+  assert.deepEqual(ranSince(fixture), [`scoped ${at}`], "that one alone, on the closed tree");
+  assert.match(result.out, new RegExp(`^the close changed the ledger after the gate, and ${SCOPED} reads it, so ship ran what that left without a proof:$`, "m"));
+  assert.match(result.out, /^shipped$/m);
+});
+
+test("a red on the closed ledger merges nothing, and no later ship runs it again", () => {
+  const { fixture, tree } = closedAfterGate();
+  const before = main(fixture);
+  writeFile(fixture.mode, "scoped red");
+  assert.match(owesGate(fixture, tree, before).out, new RegExp(`^FAIL \\d+s ${SCOPED} -> \\S+\\.log$`, "m"));
+  assert.equal(ranSince(fixture).length, 1);
+
+  writeFile(fixture.mode, "");
+  owesGate(fixture, tree, before);
+  assert.deepEqual(ranSince(fixture), [], "a rerun of a red is a gate's, which asks for its cause");
+});
+
+test("the close and a fold of ship_runs paths are answered in one ship, and any other change behind the gate is the gate's", () => {
+  const both = closedAfterGate();
+  baseCommits(both.fixture, "kb/note.md");
+  const shipped = ship(both.fixture, both.tree);
+  assert.equal(shipped.code, 0, shipped.out + shipped.err);
+  assert.deepEqual(ranSince(both.fixture).map((line) => line.split(" ")[0]), ["scan", "scoped"]);
+
+  const edited = closedAfterGate();
+  assert.deepEqual(movedByClose(edited.fixture, edited.tree), [SCOPED]);
+  write(edited.tree, "kb/own.md", "a page of this branch, behind its close\n");
+  git(edited.tree, ["add", "-A"]);
+  git(edited.tree, ["commit", "-qm", "an edit behind the close"]);
+  assert.deepEqual(movedByClose(edited.fixture, edited.tree), [], "the close is not what moved them now");
+  owesGate(edited.fixture, edited.tree, main(edited.fixture), true);
+  assert.deepEqual(ranSince(edited.fixture), []);
+
+  const without = closedAfterGate({ key: "" });
+  owesGate(without.fixture, without.tree, main(without.fixture));
+  assert.deepEqual(ranSince(without.fixture), [], "a host without the key runs nothing at its ship");
+});
+
+test("a command no gate proved before the close is the gate's", () => {
+  const fixture = hosted({ scoped: LEDGER });
+  const { tree } = reviewed(fixture);
+  owesGate(fixture, tree, main(fixture));
+  assert.deepEqual(ranSince(fixture), []);
+});
+
 test("without the key the same fold owes the gate and ship runs nothing", () => {
   const { fixture, tree } = gated({ key: "" });
   assert.equal(beforeFold(tree), null, "nor does it read a proof before the fold");
--- a/S/run-ship.cjs
+++ b/S/run-ship.cjs
@@ -21,8 +21,8 @@
  * Without it, the branch's cache folder outlives the ship, and one line names it and the key.
  * The tree's dispatch records go with the tree, whatever the host set (run-dispatch-cleanup.cjs).
  *
- * With `verification.ship_runs`, a fold that brought in only the paths that key names is answered here:
- * ship runs the finalize commands it left without a proof before the merge (run-ship-runs.cjs).
+ * With `verification.ship_runs`, a fold that brought in only the paths that key names is answered here, and so is the
+ * intent's own close: ship runs the finalize commands either left without a proof before the merge (run-ship-runs.cjs).
  *
  * A lane red accepted as intermittent goes into the ship commit as one `exception:` line per lane,
  * written here so nobody writes it by hand; those lines on the base are the ledger a later accept
```
