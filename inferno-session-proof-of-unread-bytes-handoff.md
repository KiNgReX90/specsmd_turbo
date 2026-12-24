# Handoff: integrate and the gate exit 0 on a commit whose own check is red and run nothing, since a host session keeps the tree its open copied while each check's proof is filed under the live tree's bytes at that check's start

Row 0dk. Met on the first host on 2026-12-15 on Delta, in two integrates of the session of `an-identifier-the-maker-adds-stays-with-the-product-and-own-code-leaves-the-identifier-count`, on the build at `915c1677` (0.1.85), whose scripts the tip `f2ba9489` holds unchanged. Found while the evidence for row 0bw was checked. Reproduced on Alpha the same day with the script at the end of this file, for integrate and for the gate. Checked again on 2026-12-24 at the tip `1eb4a145`, whose scripts here are those of `915c1677`: two more ways to the same false green were found and reproduced (points 7 and 8), and the fix was made and run on a copy of the scripts.

**Build it as one work item with point 7 of row 0at** (`inferno-record-races-running-integrate-handoff.md`), a change put back while a command runs. Both change `runCommand`, and either alone leaves a way open. The fix below holds both. The other fix points of row 0at are its own item, later.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

## What is wrong

1. **A session holds the tree as it was at its open.** With `verification.session` the first check opens one session of the host's wrapper, which copies the tree to a test machine once, and every later check of that step runs in that copy (`S/run-check-session.cjs:4-9`). Nothing sends a later change, "since no check changes the tree it proves" (`:11-12`). A builder, an orchestrator and a reviewer do change it.
2. **A check's proof is filed under the live tree at that check's start.** `runCommand` hashes the command's scope in the live tree just before it runs the command and once more after it (`S/run-proofs.cjs:180`, `:186`). An edit made after the open and before the check's start is in both readings, so nothing reads as moved. The green is written as the proof of the edited bytes, and the machine ran the old ones.
3. **The flow's own message leads into that proof.** Integrate and the gate compare the whole scope at their end with its hash at their start, and end red: "the code changed while integrate ran. Re-run integrate." (`S/run-integrate.cjs:320-322`), "the code changed while the gate ran. Re-run the gate." (`S/run-gate.cjs:200`, `:216`). The proofs minted on the way stay. Once the edit is committed, the rerun reads each of them `GREEN (unchanged since ...)`, runs nothing, completes the item or passes the gate, and exits 0.
4. **The window is the whole step.** It runs from the copy the open makes to the start of the step's last check. A wrapper that copies the tree and then waits in the machine's queue puts that wait inside it.
5. **The same readings void a check that read the right bytes.** The first check's "before" is taken ahead of the open. An edit during the wait reads as moved, though the machine ran the copy made before it. Integrate then still walks every other check to its end and is red all the same.
6. **verify-item reads the bytes only afterwards.** It runs the item's checks (`S/run-item-proof.cjs:380`) and takes the hash of the item's diff after them (`:434`), with no reading before. An edit of the item's own files while its check runs or waits is in the proof and was in no run. Reproduced with the third script: the proof reads `current` on the commit of the edit, whose check exits 1. The proof's diff is also read before `real_app.prove` runs (`:434`, `:440`), so an edit under that run, often the longest, is seen by nobody until the commit.
7. **A step can pass on bytes that are gone when it ends.** An edit that lands before a check starts and is put back after that check ends moves nothing in that check, and the step's own compare reads the first bytes again. The check's green is filed under the edited bytes, rightly, and integrate completes the item or the gate prints `green` for bytes no check passed on. A proof read as `GREEN` while the edit stands does the same. A builder's undo, a line broken by hand and a record's mutants all write so. Reproduced for both steps, with no host session: exit 0 on a commit whose check exits 1.
8. **An edit put back while the open copies the tree is in the copy and in no reading.** The hash before the open and the hash after it are then equal, so comparing hashes around the open does not close point 1. Reproduced: exit 0 on a commit whose check exits 1, and the rerun reads the false proof as `GREEN`.

## Evidence

Times are UTC, read on Delta from the runs' logs, the flow's proof records under `~/.cache/specsmd-inferno/Skoft_CRA/green-commands/` and the builder's transcript.

- **The run.** `integ-item4b-20261215T103656Z` integrated item 4 over `eb78f0077`, and the tree was clean. The session's open copied 16,280 files to Delta at 10:37Z and then waited for the machine, "place 2 of 2", until 10:52:41Z.
- **The edits.** Item 6's builder got its correction at 10:38:03Z. It wrote in `dev/browser-bridge/`, `definitions/` and `scripts/` from 10:39:38Z to 10:40:50Z, inside that wait. At 10:40:40Z it added the case "each text that defines a partial match leaves the manufacturer's own code out of it" to `scripts/definition-copy.test.mjs`.
- **What integrate said.** The first check, `node scripts/hooks/secret-literals.mjs`, ran 2 s, exited 0 and failed with "verification inputs changed while the command ran". The other checks passed. The run ended at 11:20:15Z with exit 2, after 43 min.
- **A green for a case that never ran.** `npm run test:definitions` started at 10:58:22Z, 18 min after the case was written, and passed at 11:06:52Z with 10,209 tests. Its log does not name the case. Its proof is filed under the tree that holds it. The run of 12:12Z on the commit with the case ran 10,210 tests and names it.
- **All eight proofs of that run are for other bytes** than `eb78f0077`, the only bytes Delta had: `npm run check`, `npm test`, `npm run test:definitions`, `npm run test:docs`, `cargo check`, `cargo test`, `npm run verify:site` and the dash lint. So are three of the seven of `integrate5c-20261215T070349Z`, on Beta over `8b0a0d133`, where a builder wrote from 07:11:42Z: `npm run test:docs`, `cargo check` and the dash lint.
- **The comparison holds on a still tree.** It recomputes each proof's hash with the flow's own `scopeHash` on the commit the run stood on. All nine proofs of the green run of 09:21Z on `ff733f8c6` and all ten of the run of 12:12Z on `490d8ed44` match their commit.
- **How often.** The same comparison over the 46 runs of four intents whose folders Delta still holds, 2026-12-01 to 2026-12-15: 375 of their 386 proofs match the commit their run started on, and the other eleven are these.
- **None of the eleven was read again**, since the builder changed more files before its commit.
- **Once a green did land under a later commit's bytes.** On Delta on 2026-12-03 the motion intent's `integrate-20261203T001018Z` started on `d412ab4cd`. The proof of its first check, which reads the whole tree, matches that commit, so the tree was clean when the session had opened. Its last check, the dash lint at 00:32:28Z, is filed under the bytes of `2f5caa1d7`, committed at 00:46:52Z. An integrate on that commit would have read it green without running it. No log that Delta still holds shows a run that did.
- **On the flow's own fixture**, the script below printed on Alpha at 13:28Z, against the scripts of `f2ba9489`, which equal the installed ones byte for byte:

```
== integrate
1. src/input.txt is edited while the first check runs: integrate exits 2
2. on the commit of that edit, node check.cjs by hand exits 1
3. integrate on that commit exits 0 and runs 0 checks
   GREEN 0s node remote.cjs direct echo docs (unchanged since 2026-12-15T13:28:28.372Z)
   GREEN 0s node remote.cjs direct node check.cjs (unchanged since 2026-12-15T13:28:28.501Z)
== gate
1. src/input.txt is edited while the first check runs: gate exits 2
2. on the commit of that edit, node check.cjs by hand exits 1
3. gate on that commit exits 0 and runs 0 checks
   GREEN 0s node remote.cjs direct echo docs (unchanged since 2026-12-15T13:28:29.564Z)
   GREEN 0s node remote.cjs direct node check.cjs (unchanged since 2026-12-15T13:28:29.714Z)
```

## Hours

None of its own. The cost is in the proof. The 43 min of the run above are counted at row 0bw, and point 5 is their cause.

## How to fix

One rule: a green is filed under the bytes its command read, and a step passes only on greens of the tree as it stands at the end. Lines are those of the tip.

1. **One reading of the tree.** `scopeHash` (`S/run-proofs.cjs:27-62`) is split: `entriesOf` lists path and content, the hash is made from that list. Its result stays byte for byte what it is, since reviews are recorded under it. `readTree` takes the whole list once, with a stamp per path: the inode and the change time (`ctimeNs`). The modification time is not enough. `mv a b`, a new `a`, `mv b a` puts back the bytes, the inode and the modification time, and only the change time moves (measured on Alpha).
2. **A session's check is held to the open.** The session reads the tree just before its open and just after it. When no path of the check's scope differs or was written between the two, the copy holds exactly those bytes: the check runs, and its green is filed under them, whatever the live tree holds by then. An edit after the open voids nothing.
3. **A check whose scope moved during the open runs nothing**, ends `moved` and files nothing, since nobody can tell whether the copy holds the edit. In integrate the other checks run on and their proofs hold for the rerun. The gate stops at that first red, as today (`S/run-gate.cjs:194`).
4. **A command outside a session is held to its own run** (point 7 of row 0at): a path of its scope that differs or was written between its start and its end is `moved`, its bytes back or not, and the log names up to ten of them.
5. **The step's end reads every proof again.** Beside today's two compares (`S/run-integrate.cjs:320-321`, `S/run-gate.cjs:199-200`), each command that passed or read green must have a proof for the tree as it stands. One that has none ends the step as moved. This closes point 7 of the list above.
6. **A proof from before this fix is not read.** A false one looks like a true one. So the record gains a field, `read: 2`, and `readProof` takes no record without it, for every command and every lane, not only those `match` reaches: point 7 of row 0at filed false greens for local commands too. The key stays as it is, which `S/run-proofs-base.test.cjs:94-103` pins. It costs each open tree one run of each command after the install, what one `--force` costs. A runner of an older install can still read the new records, and what it writes itself is not read here.
7. **`verify-item` reads the item's files before its first check and after its last, the real-app run included.** When one was written between, it writes no proof, names the paths, exits 2 and leaves the last proof as it was.
8. **A lane too.** `laneNow` (`S/run-lanes.cjs:126-148`) makes the compare of point 4 over the lane's scope and files its green through the same writer.
9. **`verification.rewrites`**, a map from a command, a lane's name or an item's `finalize_check` to the globs it writes with the bytes they already hold. Without it such a command is red every time: `npm install` (npm 11.16.0, measured) writes `package-lock.json` anew on each run. It is checked for its shape and inherited by a `--config` file as `base_scoped` is. It is documented where `base_scoped` is: `src/flows/inferno/agents/orchestrator/config.example.yaml`, `src/flows/inferno/commands/inferno-config.md` and `src/flows/inferno/codex/skills/specsmd-inferno-config/references/procedure.md`.
10. **The headers say it.** `S/run-check-session.cjs:11-12` ("since no check changes the tree it proves"), the comment of `runCommand` (`S/run-proofs.cjs:171-178`), the header of `S/run-item-proof.cjs` and the usage line of `--force` where it explains itself (`S/run.cjs:126`) describe the rule above.

The code, as it was tried. It lacks the texts of points 9 and 10 and the tests:

```diff
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-check-session.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-check-session.cjs
@@ -42,6 +42,7 @@
 const { alive, owner } = require('./run-mutate-journal.cjs');
 const { call, ending, exported, reach, validateSessionKey } = require('./run-host-session.cjs');
 const { refusal } = require('./run-check-refused.cjs');
+const { readTree } = require('./run-proofs.cjs');
 
 const KEYS = ['match', 'open', 'run', 'close'];
 
@@ -66,6 +67,7 @@
   const env = { INFERNO_TREE: tree, INFERNO_SESSION: null };
   const record = path.join(recordsOf(tree), `${lib.stamp()}-${process.pid}.json`);
   let opened = null;
+  let copy = null;
 
   // A step's log folder is named by the second, so two steps in one second share it; the session's folder is its own.
   const open = () => {
@@ -73,10 +75,13 @@
     env.INFERNO_SESSION = fs.mkdtempSync(path.join(dir, 'session-'));
     fs.mkdirSync(path.dirname(record), { recursive: true });
     fs.writeFileSync(record, `${JSON.stringify({ ...owner(), close: key.close, dir: env.INFERNO_SESSION, tree })}\n`);
-    return call(key.open, env, `${env.INFERNO_SESSION}-open.log`);
+    const before = readTree(tree, config);
+    const run = call(key.open, env, `${env.INFERNO_SESSION}-open.log`);
+    copy = { before, after: readTree(tree, config) };
+    return run;
   };
 
-  return {
+  const session = {
     shell(command, cwd, log, options = {}) {
       const inner = reach(match, command);
       if (inner === null) return lib.runShell(command, cwd, log, options.wrap === false ? { wrap: false } : {});
@@ -95,6 +100,13 @@
       return closed.code === 0 ? [] : [`the close of the host session ${ending(closed)}; close it on the host`];
     },
   };
+  /** The tree before and after the open of the session `command` runs in, opened now when it was not; null outside it or when it did not open. */
+  session.shell.copyOf = (command) => {
+    if (reach(match, command) === null) return null;
+    if (!opened) opened = open();
+    return opened.code === 0 ? copy : null;
+  };
+  return session;
 }
 
 /**
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-config-gates.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-config-gates.cjs
@@ -53,6 +53,11 @@
   validateRefused(verification, file);
   validateWrapper(verification, 'verification', file);
   validateBaseScoped(verification, file, inheritedScoped.has(config));
+  const { rewrites } = verification;
+  if (rewrites !== undefined && !(isMap(rewrites) && Object.values(rewrites).every(globList))) {
+    throw new RunError(`verification.rewrites in ${file} must be a map from a command or a lane to a list of path globs, none blank: ` +
+      '"npm install": ["package-lock.json"] under rewrites:.', 'BAD_CONFIG');
+  }
   const review = isMap(config.review) ? config.review : {};
   if (review.outside !== undefined && !globList(review.outside)) {
     throw new RunError(
@@ -83,7 +88,7 @@
 function inheritGates(config, defaults) {
   const keys = [['verification', 'merge_slot'], ['verification', 'ship_cleanup'], ['verification', 'session'], ['verification', 'refused'],
     ['verification', 'refused_exit'],
-    ['verification', 'base_scoped'],
+    ['verification', 'base_scoped'], ['verification', 'rewrites'],
     ['verification', 'run'], ['verification', 'wrapped'], ['review', 'outside'], ['review', 'external']];
   for (const [section, key] of keys) {
     const from = defaults[section];
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-gate.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-gate.cjs
@@ -197,7 +197,8 @@
   });
   const { ran: results, failed } = checked.value;
   const moved = !failed && checked.refused.length === 0 &&
-    (proofs.scopeHash(tree) !== started || JSON.stringify(lib.readConfig(tree, options.config).verification) !== definition);
+    (proofs.scopeHash(tree) !== started || proofs.unproven(tree, config, options.config, results).length > 0 ||
+      JSON.stringify(lib.readConfig(tree, options.config).verification) !== definition);
   // The verdict on this code is the next gate's to read; its lines and the close's ride in the result, so a detached gate's --wait prints them.
   const verdict = rerun.settle(tree, config, options.config, again, { hash: codeHash, dir, failed, green: !failed && checked.refused.length === 0 && !moved });
   const notes = [...checked.notes, ...verdict.notes];
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-integrate.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-integrate.cjs
@@ -317,7 +317,7 @@
   }
   out.push(...checked.notes);
 
-  if (proofs.scopeHash(tree, read) !== started ||
+  if (proofs.scopeHash(tree, read) !== started || proofs.unproven(tree, config, options.config, results).length > 0 ||
       JSON.stringify(lib.readConfig(tree, options.config).verification) !== definition) {
     return red([...out, 'the code changed while integrate ran. Re-run integrate.']);
   }
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-item-proof.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-item-proof.cjs
@@ -67,6 +67,7 @@
 const { runItemChecks } = require('./run-item-check.cjs');
 const { noVerdictLine } = require('./run-check-refused.cjs');
 const { NO_VERDICT } = require('./run-exit.cjs');
+const proofs = require('./run-proofs.cjs');
 const { verifyItemCall } = require('./run-call.cjs');
 
 const { RunError } = lib;
@@ -376,6 +377,7 @@
   let failed = outside.length > 0;
   const checks = [];
   const commands = [];
+  const before = proofs.readTree(tree, {});
   // Each check runs where the host's verification.run sends it, or here without the key (run-item-check.cjs).
   const ran = runItemChecks(tree, config, items.filter((entry) => entry.spec.manifest.finalize_check)
     .map((entry) => ({ item: entry.id, check: entry.spec.manifest.finalize_check })));
@@ -441,6 +443,21 @@
     read.diff ? read.diff.paths : [], items[0].id, (output) => ({ counts: parseCounts(output), tail: tailLines(output) }));
   if (realApp) out.push(...realApp.out);
   if (realApp && realApp.record && realApp.record.exit !== 0) failed = true;
+  // Read past the last command, the real-app run included: a file of the item written since the first one is in no run for certain.
+  const own = (file) => claimed.has(file) || lib.ownedBy(file, editable, tree);
+  const rewrites = items.flatMap((entry) => proofs.rewritesOf(config, entry.spec.manifest.finalize_check));
+  const moved = proofs.movedPaths(before, proofs.readTree(tree, {}), own, rewrites);
+  if (moved.length > 0) {
+    out.push(`no proof: ${moved.slice(0, 10).join(', ')} written while the checks of ${label} ran. Run it again: ${verifyItemCall(tree, items.map((entry) => entry.id))}`);
+    return {
+      exit: 2,
+      payload: {
+        items: items.map((entry) => entry.id), item: items[0].id, intent: items[0].intent, since, outside, unreported, checks,
+        dispatches: attributed, proof: null, tests_changed: read.tests_changed, moved,
+      },
+      out,
+    };
+  }
   const proof = {
     items: items.map((entry) => entry.id), passed: !failed, finished_at: new Date().toISOString(),
     head: lib.git(tree, ['rev-parse', 'HEAD']), since, outside, unreported, commands, ...read,
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-lanes.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-lanes.cjs
@@ -135,16 +135,17 @@
   writeRecord(jobs.jobPaths(tree, lane.name).run, { run: runId, log, started });
   // runShell inherits this one-shot process's environment, so the lane reads the config the gate used.
   process.env.INFERNO_GATE_CONFIG = proof.config;
+  const before = proofs.readTree(tree, {});
   const run = lib.runShell(lane.command, tree, log);
   const now = lib.readConfig(tree, options.config);
-  const moved = laneProof(tree, options.config, laneOf(now, lane.name), now).file !== proof.file;
+  const written = proofs.movedPaths(before, proofs.readTree(tree, {}), laneInputs(lane, config).scope, proofs.rewritesOf(config, lane.name));
+  const moved = written.length > 0 || laneProof(tree, options.config, laneOf(now, lane.name), now).file !== proof.file;
   let result = 'instrument-red';
   if (moved) result = 'moved';
   else if (run.code === 0) result = 'green';
   else if (run.code === PRODUCT_RED) result = 'product-red';
   if (result === 'green') {
-    const { file, ...identity } = proof;
-    writeRecord(file, { ...identity, stamp: new Date().toISOString(), seconds: run.seconds, branch: lib.currentBranch(tree) });
+    proofs.mint(tree, proof, run.seconds);
   }
   const payload = { lane: lane.name, run: runId, result, code: run.code, seconds: run.seconds, log, hash: proof.hash, head, started };
   return { exit: result === 'green' ? 0 : 2, payload, out: [`${result} lane ${lane.name} exit ${run.code} -> ${log}`] };
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-proofs.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-proofs.cjs
@@ -28,13 +28,20 @@
   const inScope = (file) => (options.exact ? scope.includes(file) : lib.matchesAny(file, scope));
   const included = (file) => !lib.inLedger(file) &&
     (!scope || inScope(file)) && !(options.skip && options.skip(file));
+  const entries = options.reading ? new Map([...options.reading.entries].filter(([file]) => included(file))) : entriesOf(tree, included, options.ref);
+  const sorted = [...entries].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
+  return digest(JSON.stringify([scope ? [...scope].sort() : null, sorted]));
+}
+
+/** Each path `included` takes, as `mode type object`: HEAD's with the working tree on top, or `ref`'s as committed. */
+function entriesOf(tree, included, ref) {
   const entries = new Map();
-  for (const row of gitFields(tree, ['ls-tree', '-rz', options.ref || 'HEAD'])) {
+  for (const row of gitFields(tree, ['ls-tree', '-rz', ref || 'HEAD'])) {
     const separator = row.indexOf('\t');
     const file = row.slice(separator + 1);
     if (included(file)) entries.set(file, row.slice(0, separator));
   }
-  const dirty = options.ref ? new Set() : new Set([
+  const dirty = ref ? new Set() : new Set([
     ...gitFields(tree, ['diff', '--name-only', '--no-renames', '-z', 'HEAD']),
     ...gitFields(tree, ['ls-files', '--others', '--exclude-standard', '-z']),
   ]);
@@ -57,8 +64,36 @@
     const mode = stat.isSymbolicLink() ? '120000' : stat.mode & 0o100 ? '100755' : '100644';
     entries.set(file, `${mode} blob ${object.stdout.trim()}`);
   }
-  const sorted = [...entries].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
-  return digest(JSON.stringify([scope ? [...scope].sort() : null, sorted]));
+  return entries;
+}
+
+/** When a path was last written, by its inode and its change time, which no tool puts back as it can a file's bytes and its mtime. */
+function stampOf(full) {
+  try {
+    const stat = fs.lstatSync(full, { bigint: true });
+    return `${stat.ino}:${stat.ctimeNs}`;
+  } catch (error) {
+    if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
+    return 'gone';
+  }
+}
+
+/** The tree at one moment: every path outside the ledger with its content and its stamp, and the merge base a base_scoped command reads. */
+function readTree(tree, config) {
+  const entries = entriesOf(tree, (file) => !lib.inLedger(file));
+  const stamps = new Map([...entries.keys()].map((file) => [file, stampOf(path.join(tree, file))]));
+  return { entries, stamps, bound: baseScoped(config).length > 0 ? readsBase(tree, config) : null };
+}
+
+/** The paths a command writes with the bytes they hold, `verification.rewrites`: a write of one between two readings is no move. */
+const rewritesOf = (config, command) => ((config.verification && config.verification.rewrites) || {})[command] || [];
+
+/** The paths of `scope`, globs or a test of a path, that differ between two readings, or were written between them and are none of `rewrites`. */
+function movedPaths(before, after, scope, rewrites = []) {
+  const differs = (file) => before.entries.get(file) !== after.entries.get(file) ||
+    (before.stamps.get(file) !== after.stamps.get(file) && !lib.matchesAny(file, rewrites));
+  return [...new Set([...before.entries.keys(), ...after.entries.keys()])]
+    .filter((file) => (!scope || (typeof scope === 'function' ? scope(file) : lib.matchesAny(file, scope))) && differs(file)).sort();
 }
 
 const REVOKED = '.flake-revoked.json';
@@ -142,17 +177,22 @@
   return sha ? { base: sha } : { base: lib.git(tree, ['rev-parse', 'HEAD']), rerun: true };
 }
 
+const scopeOf = (config, command) => config.verification && config.verification.finalize_scopes && config.verification.finalize_scopes[command];
+
+/** What a record's `read` holds since a proof is of bytes its command read; one without it is no proof. */
+const READ = 2;
+
 /**
  * A command's proof, keyed by its `finalize_scopes` entry unless the caller names a scope, as a lane
  * does, and by the merge base it reads when the config lists it in `base_scoped`. Any other command
  * keeps the key it always had, so none of its proofs goes stale.
  */
 function commandProof(tree, config, selected, command,
-  scope = config.verification && config.verification.finalize_scopes && config.verification.finalize_scopes[command]) {
+  scope = scopeOf(config, command), reading = null) {
   revokeFlakeProofs(tree);
   const file = path.relative(tree, path.resolve(tree, selected || DEFAULT_CONFIG));
-  const hash = scopeHash(tree, scope);
-  const bound = baseScoped(config).includes(command) ? readsBase(tree, config) : null;
+  const hash = scopeHash(tree, scope, { reading });
+  const bound = baseScoped(config).includes(command) ? (reading ? reading.bound : readsBase(tree, config)) : null;
   const key = digest(JSON.stringify(bound ? [command, file, hash, bound.base] : [command, file, hash]));
   return { command, config: file, hash, ...bound, file: path.join(lib.cacheDir(tree), 'green-commands', key) };
 }
@@ -160,7 +200,7 @@
 function readProof(proof) {
   try {
     const record = JSON.parse(fs.readFileSync(proof.file, 'utf8'));
-    return record.command === proof.command && record.config === proof.config && record.hash === proof.hash && record.base === proof.base &&
+    return record.read === READ && record.command === proof.command && record.config === proof.config && record.hash === proof.hash && record.base === proof.base &&
       Number.isFinite(record.seconds) && record.seconds >= 0 && Number.isFinite(Date.parse(record.stamp)) &&
       typeof record.branch === 'string' ? record : null;
   } catch (error) {
@@ -177,20 +217,51 @@
  * wrapper ran nothing, so it is no verdict and no failure (run-check-refused.cjs).
  */
 function runCommand(tree, config, selected, command, log, force = false, shell = lib.runShell) {
-  const proof = commandProof(tree, config, selected, command);
+  const scope = scopeOf(config, command);
+  const before = readTree(tree, config);
+  let proof = commandProof(tree, config, selected, command, scope, before);
   const previous = readProof(proof);
   if (previous && !force && !proof.rerun) return { command, result: 'green', seconds: previous.seconds, stamp: previous.stamp };
   fs.rmSync(proof.file, { force: true });
+  const movedResult = (paths, what, seconds) => {
+    fs.mkdirSync(path.dirname(log), { recursive: true });
+    fs.appendFileSync(log, `\n${what}: ${paths.slice(0, 10).join(', ') || 'the config'}\nverification inputs changed while the command ran. Run it again.\n`);
+    return { command, result: 'fail', seconds, log, moved: true };
+  };
+  // In a host session the command reads the copy the open made, so the open is what its bytes are held to.
+  const copy = shell.copyOf ? shell.copyOf(command) : null;
+  if (copy) {
+    const paths = movedPaths(copy.before, copy.after, scope);
+    proof = commandProof(tree, config, selected, command, scope, copy.before);
+    if (paths.length > 0 || commandProof(tree, config, selected, command, scope, copy.after).file !== proof.file) {
+      return movedResult(paths, 'written while the host session opened, so nobody knows which bytes its copy holds', 0);
+    }
+    fs.rmSync(proof.file, { force: true });
+  }
   const { run, line } = readRun(config, shell, command, tree, log);
   if (line) return { command, result: 'refused', seconds: run.seconds, log: run.log, line };
-  const moved = run.code === 0 && commandProof(tree, lib.readConfig(tree, selected), selected, command).file !== proof.file;
-  if (run.code !== 0 || moved) {
-    if (moved) fs.appendFileSync(log, '\nverification inputs changed while the command ran. Run it again.\n');
-    return { command, result: 'fail', seconds: run.seconds, log: run.log, ...(moved ? { moved: true } : {}) };
+  if (run.code !== 0) return { command, result: 'fail', seconds: run.seconds, log: run.log };
+  if (!copy) {
+    const now = lib.readConfig(tree, selected);
+    const after = readTree(tree, now);
+    const paths = movedPaths(before, after, scope, rewritesOf(config, command));
+    if (paths.length > 0 || commandProof(tree, now, selected, command, scopeOf(now, command), after).file !== proof.file) {
+      return movedResult(paths, 'written while the command ran', run.seconds);
+    }
   }
-  const { file, rerun, ...identity } = proof;
-  writeJson(file, { ...identity, stamp: new Date().toISOString(), seconds: run.seconds, branch: lib.currentBranch(tree) });
+  mint(tree, proof, run.seconds);
   return { command, result: 'pass', seconds: run.seconds };
 }
 
-module.exports = { commandProof, readProof, revokeFlakeProofs, runCommand, scopeHash };
+function mint(tree, proof, seconds) {
+  const { file, rerun, ...identity } = proof;
+  writeJson(file, { ...identity, read: READ, stamp: new Date().toISOString(), seconds, branch: lib.currentBranch(tree) });
+}
+
+/** The commands of `results` that passed or read green with no proof of the tree as it stands: their verdict is of other bytes. */
+function unproven(tree, config, selected, results) {
+  return results.filter((entry) => entry.result === 'pass' || entry.result === 'green')
+    .map((entry) => entry.command).filter((command) => !readProof(commandProof(tree, config, selected, command)));
+}
+
+module.exports = { commandProof, mint, movedPaths, readProof, readTree, rewritesOf, revokeFlakeProofs, runCommand, scopeHash, unproven };
```

Tried on Alpha on 2026-12-24 on a copy of the tip's scripts, with the three scripts below and the two of row 0at's handoff: each exits 1 on the tip and 0 with the diff. One run of row 0at's lane script stopped in the script itself, with no `seen` file, and seven later runs passed. A reading of the first host's tree (11,805 files) takes about 0.2 s, once or twice a command. No test file of the flow was run with the diff, so the builder runs the suite. By reading, no test reads back a proof written by hand.

Tests:

- In `S/run-integrate-session.test.cjs` and `S/run-gate-session.test.cjs`, on their fixture: the first script. The rerun on the edit's commit runs `node check.cjs` in a session and is red.
- The same with the edit taken back in place of committed: the rerun reads both checks green, since the bytes are the open's again.
- With the open held (`open@1=hold`) and `src/input.txt` edited meanwhile: in integrate the check with the docs scope runs and passes, the other ends as moved, no call of it reaches the session, and no proof of it is filed. The gate, with the moved check first, ends there.
- The second script, for both steps and both ways: the step exits 2, completes no item and prints no `green`.
- In `S/run-proofs.test.cjs`: row 0at's `moved.sh` as a case. A file renamed away and back while the command runs is `moved` too. A command listed under `verification.rewrites` that writes that path with the same bytes passes, and is `moved` when it writes others.
- A proof record without `read` is not read: `green` exits 3, and the next gate runs the command once and not again.
- In `S/run-item-check.test.cjs`: the third script. No proof is written, the one before it stays, and the line names the file. The same with the edit under `real_app.prove`, in `S/run-real-app-prove.test.cjs`.
- In `S/run-lanes.test.cjs`: row 0at's lane script as a case. The lane ends `moved` and the next call starts it again.
- `scopeHash` gives the hash it gave before for a scope, for none, for an exact list, for `skip` and for `ref`.

What must not change: the key and the hash of a proof, a green that opens no session, one open and one close a step, the refused round, and a red that stays a red.

## What a host may trust after it, and what not

A `GREEN` or `PASS` line, `green`, and ship's own reading of it then say this: that command exited 0 on exactly the bytes its scope holds in the tree now. It holds for a check here, in a host session and in a lane, whatever wrote in the tree meanwhile. So the final gate needs no `--force` any more: the first one after the install runs every command once by itself, and from then on it runs what changed. The first host pays about 75 min for each forced gate today.

It still says nothing about these:

- **What the key leaves out.** A path outside the command's `finalize_scopes`, a file git ignores, the tools and the state of the machine. Everything under `.specs-inferno/` but the rule files too, until row 0bg is built: a commit that changes only the host's config is gated with `--force`, or the commands that read it are run by hand.
- **A file that came and went.** An untracked file made and removed between two readings is in neither.
- **What the wrapper copies.** The flow holds the check to the tree at the open. That the copy equals it is the host's to prove.
- **Luck.** A command that is red now and then is green once. Its rerun at integrate leaves no trace (row 0ai).
- **A `verify-item` proof beyond the item's own files.** A sibling's uncommitted file may have been in what the check read. The landing's integrate reads the whole.
- **A mutant a record calls caught.** It is kept under its text and names no commit (`S/run-review-read.cjs:23-24`). It is no green of a command.

A record, a hand-broken line or a builder's edit beside a running step still costs that step its time. Fix points 1 to 6 of row 0at end that. No green depends on them once this is built.

## Which part is the flow and which the host

All of it is the flow's. The host's wrapper does what `verification.session` asks of it, one copy and one wait in the queue.

## Neighbours

- **Row 0at, point 7**: in this item, with the paths its point 4 wants named. Its fix points 1 to 6 stay a later item and lean on this one.
- **Rows 0bf and 0bg** change `scopeHash` and what is in a key. They come after this one, on the split of point 1.
- **Row 0bv** gives each group of commands its own session, so each group its own readings. The end check of point 5 stands over all of them.
- **Row 0bw** runs integrate in a tree only the run writes. It makes a moved check rare and takes nothing from this rule.
- **Row 0ea** holds mutants to the same rule across records.

## Until it is built

Nobody writes in an intent's tree from the start of an integrate, a gate or a verify-item until it has ended: no builder at work, no correction sent, no review record, no line broken by hand. Row 0at's workaround asks the same to save time, and here the proof depends on it.

When an edit did land under such a run, whatever the run's exit, its greens prove nothing about the next commit. Nobody can tell afterwards which greens those are, so the first host runs every final gate with `--force`, which revokes each standing proof and runs every command (`S/run.cjs:126`).

## The scripts

Run as `node replay.cjs <scripts folder> <integrate|gate>`. Exit 1 is the defect, exit 0 the fix. The fixture's fake wrapper copies the whole tree at `open` and holds the first check until `release` is written.

```js
'use strict';
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const S = path.resolve(process.argv[2]);
const { calls, commit, configOf, hostTree, run, start, until, write } = require(`${S}/run-check-session-fixture.cjs`);
const CHECKS = ['node remote.cjs direct echo docs', 'node remote.cjs direct node check.cjs'];
const step = process.argv[3] || 'integrate';
const f = hostTree({ after: () => {} }, configOf({ finalize: CHECKS, integrate: CHECKS, scopes: { [CHECKS[0]]: ['docs/**'] } }));
write(f.tree, 'check.cjs', "process.exit(require('fs').readFileSync('src/input.txt', 'utf8') === 'one\\n' ? 0 : 1);\n");
write(f.tree, 'docs/a.md', 'a\n');
commit(f.tree, 'a check that reads src/input.txt');
const say = (out) => out.split('\n').filter((line) => /^(PASS|FAIL|GREEN|the code changed)/.test(line)).map((line) => `   ${line}`).join('\n');
(async () => {
  const held = start(f, [step, '--tree', f.tree], { act: 'run@1=hold' });
  await until(() => calls(f, 'run').some((entry) => entry.action === 'hold'));
  write(f.tree, 'src/input.txt', 'two\n');
  write(f.dir, 'release', 'go\n');
  console.log(`1. src/input.txt is edited while the first check runs: ${step} exits ${await held.ended}`);
  commit(f.tree, 'the edit');
  console.log(`2. on the commit of that edit, node check.cjs by hand exits ${spawnSync('node', ['check.cjs'], { cwd: f.tree }).status}`);
  const before = calls(f, 'run').length;
  const again = run(f, [step, '--tree', f.tree]);
  console.log(`3. ${step} on that commit exits ${again.code} and runs ${calls(f, 'run').length - before} checks\n${say(again.out)}`);
  process.exit(/GREEN \d+s node remote\.cjs direct node check\.cjs/.test(again.out) ? 1 : 0);
})();
```

Points 7 and 8, run as `node during.cjs <scripts folder> <integrate|gate> <command|open>`. Exit 1 is the defect, exit 0 the fix.

```js
'use strict';
// node during.cjs <scripts folder> <integrate|gate> <command|open>: the commit's own check is red. A line that turns it green
// stands in the tree around one whole command, or only while a host session's open copies the tree, and is put back.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const [S, step, how] = [path.resolve(process.argv[2]), process.argv[3], process.argv[4]];
const { commit, configOf, hostTree, run, start, until, write } = require(`${S}/run-check-session-fixture.cjs`);
const open = how === 'open', held = (name) => `touch ../${name}; while [ ! -f ../${name}-go ]; do sleep 0.05; done`;
const list = open ? ['node remote.cjs direct node check.cjs'] : [held('a'), 'node check.cjs', held('b')];
const scopes = open ? {} : { [list[0]]: ['docs/**'], [list[2]]: ['docs/**'] };
const f = hostTree({ after: () => {} }, configOf({ finalize: list, integrate: list, session: open, scopes }));
const line = (value) => write(f.tree, 'src/input.txt', `${value}\n`);
write(f.tree, 'docs/a.md', 'a\n');
write(f.tree, 'check.cjs', "process.exit(require('fs').readFileSync('src/input.txt', 'utf8') === 'two\\n' ? 0 : 1);\n");
if (open) {
  const put = (value) => `if (mode === 'open') fs.writeFileSync(tree + '/src/input.txt', '${value}\\n');\n`;
  const copy = "if (mode === 'open' || mode === 'direct') {";
  write(f.tree, 'remote.cjs', fs.readFileSync(path.join(f.tree, 'remote.cjs'), 'utf8').replace(copy, put('two') + copy).replace('\nlog();\n', `\n${put('one')}log();\n`));
}
commit(f.tree, 'a commit whose own check is red');
(async () => {
  const first = start(f, [step, '--tree', f.tree]);
  for (const [name, value] of open ? [] : [['a', 'two'], ['b', 'one']]) {
    await until(() => fs.existsSync(path.join(f.dir, name)));
    line(value);
    write(f.dir, `${name}-go`, '');
  }
  const code = await first.ended;
  const hand = spawnSync('node', ['check.cjs'], { cwd: f.tree }).status;
  console.log(`${step}, ${how}: exits ${code} on a commit whose check exits ${hand} by hand, and run again it exits ${run(f, [step, '--tree', f.tree]).code}`);
  process.exit(code === 0 ? 1 : 0);
})();
```

Point 6, run as `node verify.cjs <scripts folder>`. Exit 1 is the defect, exit 0 the fix.

```js
'use strict';
// node verify.cjs <scripts folder>: a file the item owns is edited after its check read it and before the check ends.
const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const S = path.resolve(process.argv[2]);
const { fixture } = require(`${S}/run-attribution-fixture.cjs`);
const { proofAtHead } = require(`${S}/run-item-proof.cjs`);
const f = fixture({ after: () => {} }, { a: { editable: ['a.cjs'], check: 'node a-check.cjs; r=$?; touch ../read; while [ ! -f ../go ]; do sleep 0.05; done; exit $r' } });
const beside = (name) => path.join(path.dirname(f.root), name);
process.env.XDG_CACHE_HOME = f.cache;
f.write('a-check.cjs', "process.exit(require('./a.cjs') === 2 ? 0 : 1);\n");
f.land('a-check.cjs');
const dispatch = f.start('--item', 'a');
f.write('a.cjs', 'module.exports = 2;\n');
f.accepted(dispatch, ['a.cjs']);
const child = spawn(process.execPath, [`${S}/run.cjs`, 'verify-item', 'a', '--tree', f.root], { cwd: f.root, stdio: 'inherit' });
const look = setInterval(() => {
  if (!fs.existsSync(beside('read'))) return;
  clearInterval(look);
  f.write('a.cjs', 'module.exports = 3;\n');
  fs.writeFileSync(beside('go'), '');
}, 25);
child.on('exit', (code) => {
  f.land('a.cjs');
  const { state } = proofAtHead(f.root, 'alpha', 'a');
  const hand = spawnSync('node', ['a-check.cjs'], { cwd: f.root }).status;
  console.log(`verify-item exits ${code}; on the commit of the edit its proof reads ${state}, and its check by hand exits ${hand}`);
  process.exit(code === 0 && state === 'current' ? 1 : 0);
});
```
