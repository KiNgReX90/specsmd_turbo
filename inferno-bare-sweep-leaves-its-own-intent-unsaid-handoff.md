# Handoff: a bare `archive-intent --sweep` in the tree of a closed intent archives nothing of it, says "nothing to archive" and exits 0

Row 0ep. Met on the first host on 2026-12-25. Read, changed and tested at the tip `12ef5060`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

The sweep leaves every intent alone whose branch or worktree still stands, since another session may be shipping it (`shippingIds`, `S/state-archive.cjs:48`). In an intent's own tree that is the very intent the session has just closed.

1. `archiveIntent` returns the id it left under `skipped`, and `S/state-cli.cjs:274` prints that list only when something else was archived. With nothing else to take, the caller reads "nothing to archive - no change", which is false, and exit 0.
2. The next step of the procedure is one commit that says "close and archive". It then holds the close alone, and nothing notices.

The procedure has it right, `archive-intent --intent {id} --sweep` (`orchestrator/agent.md:107`). A session that gets the step in its own words, from a brief or a mail, leaves the id out.

## Evidence

- first-sale, its mail 33, 2026-12-25T23:25:08Z: "archive-intent --sweep alone takes no intent that still has its own branch or worktree, so it moved nothing, and I had already pushed the close as `64d75405f`, whose title wrongly says archived too." The order it followed had the bare form.
- That commit changes two lines of `state.yaml`. The archive came as `6f780fba8`, 91 seconds later, and the session had to mail "DO NOT SHIP 64d75405f" while the ship waited on its final sha.
- The two tests below on the tip: red, the first with "nothing to archive - no change" where the left intent should be named.

## How to fix

1. The line `left alone (still shipping): <ids>` is printed whenever the sweep left one, also when it took none.
2. A bare sweep in the tree of a completed intent is refused with exit 2, moves nothing, and prints the call that names it. `git branch --list` marks the branch that tree stands on. From the primary checkout nothing changes, and a sweep there still passes by what others ship.

Tried on a scratch copy: `state-transition-archive.test.cjs` 28 of 28 with the two below, `state-transactions` 16, `state-transition` 15, `state-transition-defer-close` 12 and `run-ship-cleanup` 15 green. The rest of the suite did not run with it.

```diff
--- a/S/state-archive.cjs
+++ b/S/state-archive.cjs
@@ -44,10 +44,12 @@
  * or a worktree named for one. The sweep leaves those alone, because archiving an intent
  * mid-ship rewrites the ledger under the session that owns it. A repo where git cannot
  * answer has no such branches to protect, so an empty set is the honest answer there.
+ * `own` is the one whose branch the ledger's own tree stands on, which `git branch` marks.
  */
 function shippingIds(stateFile) {
   const repo = path.dirname(path.dirname(path.resolve(stateFile)));
   const ids = new Set();
+  ids.own = null;
   let out = '';
   try {
     out += execFileSync('git', ['-C', repo, 'branch', '--list', 'inferno-intent/*'], {
@@ -62,6 +64,7 @@
     return ids;
   }
   for (const match of out.matchAll(/inferno-intent\/(.+?)-\d{8}/g)) ids.add(match[1]);
+  ids.own = (/^\* inferno-intent\/(.+?)-\d{8}/m.exec(out) || [])[1] || null;
   return ids;
 }
 
@@ -248,6 +251,13 @@
     for (const entry of entries) {
       if (targets.includes(entry)) continue;
       if (!isComplete(statusOf(lines, entry))) continue;
+      if (shipping.own === entry.id) {
+        throw new TransitionError(
+          `a sweep leaves an intent whose branch stands to the session that ships it, and ${entry.id} is this tree's own, so nothing was archived. ` +
+            `Name it: state-transition.cjs archive-intent --intent ${entry.id} --sweep`,
+          'OWN_INTENT'
+        );
+      }
       if (shipping.has(entry.id)) {
         skipped.push(entry.id);
         continue;
--- a/S/state-cli.cjs
+++ b/S/state-cli.cjs
@@ -284,10 +284,8 @@
         process.stdout.write(`  directory for ${entry.intent}: ${entry.result}\n`);
       }
       for (const entry of result.named) process.stdout.write(`  still named by ${entry.file}:${entry.line}\n`);
-      if (result.skipped.length > 0) {
-        process.stdout.write(`  left alone (still shipping): ${result.skipped.join(', ')}\n`);
-      }
     } else process.stdout.write(`${result.note} - no change\n`);
+    if (!options.json && result.skipped.length > 0) process.stdout.write(`  left alone (still shipping): ${result.skipped.join(', ')}\n`);
     return 0;
   }
 
```

The tests, for `state-transition-archive.test.cjs`, which then also requires `spawnSync` and `tempDir`:

```js
// The sweep leaves an intent whose branch stands to the session that ships it. That session itself
// has to name its own.
function shippingTree(branch) {
  const root = tempDir("inferno-shipping-");
  const file = path.join(root, ".specs-inferno", "state.yaml");
  fs.mkdirSync(path.dirname(file));
  writeFile(file, ARCHIVABLE, "utf8");
  const git = (...args) => execFileSync("git", ["-C", root, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { encoding: "utf8" });
  git("init", "-q", "-b", "main");
  git("add", "-A");
  git("commit", "-qm", "base");
  git("branch", "inferno-intent/second-shipped-20260702T100000Z");
  if (branch) git("checkout", "-q", branch);
  const run = (...args) => spawnSync(process.execPath, [path.join(__dirname, "state-transition.cjs"), "archive-intent", ...args, "--file", file], { encoding: "utf8" });
  return { file, run };
}

test("archive-intent names each intent the sweep leaves to another session, also when it takes none", () => {
  const { run } = shippingTree();
  const first = run("--sweep");
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stdout, /^archived 1 intent\(s\) to \S+: foundation$/m);
  assert.match(first.stdout, /^ {2}left alone \(still shipping\): second-shipped$/m);
  const second = run("--sweep");
  assert.equal(second.status, 0, second.stderr);
  assert.match(second.stdout, /^nothing to archive - no change$/m);
  assert.match(second.stdout, /^ {2}left alone \(still shipping\): second-shipped$/m);
});

test("archive-intent refuses a bare sweep in the tree of a closed intent, and moves nothing", () => {
  const { file, run } = shippingTree("inferno-intent/second-shipped-20260702T100000Z");
  const before = fs.readFileSync(file, "utf8");
  const bare = run("--sweep");
  assert.equal(bare.status, 2, bare.stdout + bare.stderr);
  assert.match(bare.stderr, /archive-intent --intent second-shipped --sweep/);
  assert.equal(fs.readFileSync(file, "utf8"), before);
  const named = run("--intent", "second-shipped", "--sweep");
  assert.equal(named.status, 0, named.stderr);
  assert.match(named.stdout, /^archived 2 intent\(s\) to \S+: second-shipped, foundation$|^archived 2 intent\(s\) to \S+: foundation, second-shipped$/m);
});
```
