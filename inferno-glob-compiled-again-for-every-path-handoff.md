# Handoff: every glob is compiled again for every path, so one review print takes minutes

Row 0fv, at main `09172333`, here the tip. It is the same at `80fe3051`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

`matchesAny` (`S/run-lib.cjs:335`) compiles each glob anew for each path it is asked about. `scopeHash` (`S/run-proofs.cjs:24`) asks every path of the tree, for every command. On a host with 18,000 files and 28 integrate commands, one round over the commands takes 25 to 38 seconds of CPU.

A review dispatch makes that round for its `green` lines (`greenLines`, `S/run-green.cjs:73`), once per item and per lens, and always over the same commit. Five items for two readers are ten rounds.

`integrate` and the gate go through the same function (`commandProof`) for each command they ask.

## Evidence

The first host, Delta, 27 December 2026.

- `review --items` over five items of `the-record-names-a-full-or-read-only-disk-at-start-update-restore-and-attach` took 562 seconds at 19:57Z. The same call was run again over the same commit, on `09172333`, in a layer that writes nothing, with a CPU profile: 367 seconds. Of these 346 were spent in `greenLines`, and about 300 in `globToRegExp`.
- The journals of three days on the two machines that run its sessions hold 138 review prints that ended with something owed, most of them a dispatch. They took 268 minutes together, the longest 589 seconds. The median for one item on Delta is 91 seconds. The orchestrator waits on each.
- One round for the `green` lines, over three live trees, with and without the diff below. The two printed the same lines on the trees where that was compared, the first two:

| Tree | Paths | Now | With the diff |
| --- | --- | --- | --- |
| five items owed, 1 line green | 17,891 | 29.1 s | 0.9 s |
| 11 lines green | 17,801 | 26.4 s | 0.7 s |
| the largest tree | 18,283 | 38.9 s | 1.0 s |

- The proofs of all 28 integrate commands on the first of these trees: 37.4 seconds, and 5.8 with the diff. The hashes are the same.

## How to fix

`globToRegExp` keeps each RegExp it compiled, by its glob. It carries neither the `g` nor the `y` flag, so it holds no place in a string and one object serves every caller. The globs come from the config and the specs, so the map stays small.

What must not change: which paths a glob takes, and every hash made with it.

Left out of the diff: a print still makes the round once per item and lens, now under a second each. One reading per print would do, since the commit and the config are the same for all.

Tried with the diff below. The new test is red at the tip and green with it. The flow's whole suite is green with it: 339 files, 5165 cases (Linux, Node, git 2.43, 27 December 2026, 20:58Z).

```diff
--- a/S/run-lib.cjs
+++ b/S/run-lib.cjs
@@ -307,12 +307,21 @@ function findIntent(ledger, id) {
 /** A glob as every reader takes it: a trailing slash is `/**`, a leading one is dropped, and any slash ties it to the root. */
 const readGlob = (pattern) => ({ source: pattern.replace(/\/+$/, '/**').replace(/^\/+/, ''), anchored: pattern.includes('/') });
 
+/** Each glob as it was compiled first. One call asks the same few globs of every path of the tree, for every command. */
+const compiled = new Map();
+
 /**
  * gitignore-style glob to RegExp: `**` spans path segments, `*` and `?` stay inside one,
  * and a pattern with no slash matches a name at any depth. A leading slash ties the rest to
  * the root, so `/package.json` is the root's file alone and `/src/**` reads as `src/**`.
+ * It carries no `g` or `y` flag, so one RegExp serves every caller.
  */
 function globToRegExp(pattern) {
+  if (!compiled.has(pattern)) compiled.set(pattern, compileGlob(pattern));
+  return compiled.get(pattern);
+}
+
+function compileGlob(pattern) {
   const { source, anchored } = readGlob(pattern);
   let out = '';
   for (let i = 0; i < source.length; i += 1) {
--- a/S/run-lib.test.cjs
+++ b/S/run-lib.test.cjs
@@ -396,3 +396,12 @@ test("a glob that starts with a slash names the root file alone", () => {
   // The root itself is every file, never a scope that binds none.
   assert.deepEqual(named("/"), ["package.json", "site/package.json"]);
 });
+
+test("a glob is compiled once, however many paths are asked of it", () => {
+  const first = lib.globToRegExp("src/**/*.ts");
+  for (const file of ["src/a.ts", "src/b/c.ts", "web/a.ts"]) lib.matchesAny(file, ["src/**/*.ts"]);
+  assert.equal(lib.globToRegExp("src/**/*.ts"), first);
+  assert.notEqual(lib.globToRegExp("/src/**/*.ts"), first);
+  // Asked twice, it answers the same: a RegExp that kept its place would miss the second time.
+  assert.deepEqual([first.test("src/a.ts"), first.test("src/a.ts"), first.test("web/a.ts")], [true, true, false]);
+});
```
