# Handoff: each question about a tree's folder starts a git process for its branch and one for its common folder, which is more than half of all git the scripts start, and the suite has outgrown 30 minutes on four cores

Row 0eq. Met on the first host on 2026-12-25. Read, changed and tested at the scripts of `c5b8a649`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

`place`, `homeOf`, `branchDir` and `planDir` in `S/run-state-dir.cjs` (lines 77 to 110) answer where a tree's records stand. Each asks `lib.currentBranch` or `lib.cacheDir`, and those start `git rev-parse --abbrev-ref HEAD` and `git rev-parse --git-common-dir` every time (`S/run-lib.cjs:61`, `:67`, `:380`). `resolveBase` and `standsOn` ask the branch once more by themselves (`S/run-base.cjs:49`, `:81`). Since records moved to a folder per tree and a side tree reads its intent tree's, a call asks the same two things over and over, thirty times in the mean call of `run-sibling`. The answers stand in two small files of the tree.

## Evidence

Git processes one test file starts, counted by a `git` in front on the path, with the CPU of the whole run. Alpha, git 2.43.0, node 24.14.1, 2026-12-25 23:05Z to 23:50Z. "Old" is `915c1677`, which the host runs today.

| Test file | Old | Tip | Of those, for the branch and the common folder | With the change | CPU, tip and with the change |
| --- | --- | --- | --- | --- | --- |
| `run-sibling`, 28 tests, 153 calls | 4,600 | 7,919 | 4,704 | 3,395 | 62.0 s, 48.8 s |
| `run-review-fold`, 19 tests | not counted | 5,803 | 2,701 | 3,437 | 41.1 s, 32.0 s |
| `run-integrate`, 15 tests | not counted | 4,254 | 2,395 | 2,051 | 31.4 s, 22.5 s |

- The suite of `12ef5060` was cut at the host's cap of 1800 s on a machine of four cores with 195 of its 319 test files done (Omega, 2026-12-25 22:03Z to 22:33Z). The suite before it, 192 files, took 363 s on 22 December with six cores.
- The host now runs it as four commands, through a runner of its own that adds `--test-shard`. The first two took 614 and 583 s on an idle machine, the first 926 s on a busy one. That keeps every test, and costs about 40 to 60 minutes of one machine for each version the host installs.
- A light call gains little. `select` on the host's own ledger starts 17 processes with the old scripts, 22 at the tip and 18 with the change, `slot` 1, 4 and 3.

## How to fix

Read both answers from the tree's own files, as git finds them: `.git`, or the folder a linked tree's `.git` names with its `commondir`, and the `HEAD` in it. Nothing is remembered between two questions, so a tree that changed its branch answers right at once. git is still asked where the files do not settle it: a folder of a tree, a submodule, a branch that is packed or has no commit yet, another ref storage.

One answer differs from git's: where a tag has the name of the branch, git says `heads/<name>` and this says `<name>` (tried). Today such a tag moves the tree's records to another folder.

Tried on a scratch copy. Green with it: `run-lib` 22 with the two tests below, `run-base` 15, `run-state-dir` 5, `run-owner` 14, `run-proof-tree` 16, `run-sibling` 28, `run-review-fold` 19, `run-integrate` 15, `run-slot` 8, `run-slot-cli` 14, `run-slot-gate` 7, `run-tree-path` 5, `run-supersede` 15, `run-side-tree` 5, `run-ship-rerun` 13, `run-ship-cleanup` 15, `run-worktrees` 5, `run-dispatch` 16. In `run-ship` and `run-landing-cases` one test each is red, the same two as without the change: rows 0en and 0em on git 2.43. The rest of the suite did not run with it.

```diff
--- a/S/run-lib.cjs
+++ b/S/run-lib.cjs
@@ -57,14 +57,41 @@
   return root;
 }
 
+/**
+ * What the files of the tree at `root` say of it: `common`, the git folder its worktrees share, and `head`, the text of
+ * its own HEAD. Null where they do not say it, as in a folder of a tree, a submodule or outside git: git is asked there.
+ */
+function gitFiles(root) {
+  const at = path.join(root, '.git');
+  try {
+    const linked = !fs.statSync(at).isDirectory();
+    const own = linked ? path.resolve(root, /^gitdir: (.+)$/m.exec(fs.readFileSync(at, 'utf8'))[1]) : at;
+    const common = linked ? path.resolve(own, fs.readFileSync(path.join(own, 'commondir'), 'utf8').trim()) : at;
+    return { common, head: fs.readFileSync(path.join(own, 'HEAD'), 'utf8').trim() };
+  } catch (error) {
+    return null;
+  }
+}
+
 /** The primary checkout, from anywhere: a linked worktree shares its common git dir. */
 function primaryRoot(cwd) {
+  const files = gitFiles(cwd);
+  if (files) return path.dirname(files.common);
   const common = git(cwd, ['rev-parse', '--git-common-dir'], { tolerate: true });
   if (!common) return repoRoot(cwd);
   return path.dirname(path.resolve(cwd, common));
 }
 
+/**
+ * The branch a tree stands on, or `HEAD` where it stands on none, read from the tree's own HEAD: every path question
+ * asks it, and a git process each time is most of a call. git answers where no file settles it: a branch that is
+ * packed or has no commit yet, another ref storage, a folder of a tree.
+ */
 function currentBranch(root) {
+  const { common, head } = gitFiles(root) || { head: '' };
+  if (/^[0-9a-f]{40,64}$/.test(head)) return 'HEAD';
+  const named = /^ref: refs\/heads\/(.+)$/.exec(head);
+  if (named && fs.existsSync(path.join(common, 'refs', 'heads', named[1]))) return named[1];
   return git(root, ['rev-parse', '--abbrev-ref', 'HEAD']);
 }
 
--- a/S/run-base.cjs
+++ b/S/run-base.cjs
@@ -46,7 +46,7 @@
  * branch `root` stands on, or the tree a side tree stands beside (run-side-tree.cjs), which is on none.
  */
 function resolveBase(config, intent, root) {
-  const id = intent || intentOf(lib.git(homeOf(root), ['rev-parse', '--abbrev-ref', 'HEAD'], { tolerate: true }));
+  const id = intent || intentOf(standsOn(homeOf(root)));
   const own = id && typeof id === 'object' ? id.base_branch : id && recordedBase(root, id);
   if (own) return own;
   const configured = config.delivery && config.delivery.base_branch;
@@ -78,7 +78,14 @@
 }
 
 /** The branch the checkout `root` stands on, or null outside git and before the first commit, where no other branch can be read. */
-const standsOn = (root) => lib.git(root, ['rev-parse', '--abbrev-ref', 'HEAD'], { tolerate: true });
+function standsOn(root) {
+  try {
+    return lib.currentBranch(root);
+  } catch (error) {
+    if (error instanceof lib.RunError) return null;
+    throw error;
+  }
+}
 
 /** Fetch `base` once for all who share `fetched`, the bases of one call. */
 function fetchOnce(root, base, fetched) {
```

The tests, for `run-lib.test.cjs`. The first is green without the change too and holds each answer to git's own. The second is red without it.

```js
// --- the branch and the primary checkout of a tree ---------------------------

/** A repository with one commit and, beside it, a linked worktree on a branch of its own and a detached one. */
function trees() {
  const root = path.join(fs.realpathSync(tempdir("inferno-lib-trees-")), "primary");
  const at = (cwd, ...args) => execFileSync("git", ["-C", cwd, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { encoding: "utf8" }).trim();
  fs.mkdirSync(path.join(root, "folder"), { recursive: true });
  at(root, "init", "-q", "-b", "main");
  writeFile(path.join(root, "folder", "a.txt"), "a\n");
  at(root, "add", "-A");
  at(root, "commit", "-qm", "base");
  const [linked, detached] = ["linked", "detached"].map((name) => path.join(path.dirname(root), name));
  at(root, "worktree", "add", "-q", "-b", "inferno-intent/alpha-20260101T000000Z", linked);
  at(root, "worktree", "add", "-q", "--detach", detached);
  return { root, linked, detached, at };
}

const said = ({ at }, tree) => [at(tree, "rev-parse", "--abbrev-ref", "HEAD"), path.dirname(path.resolve(tree, at(tree, "rev-parse", "--git-common-dir")))];

test("the branch and the primary checkout of a tree read as git says them, whatever state the tree is in", () => {
  const f = trees();
  const same = (tree, note) => assert.deepEqual([lib.currentBranch(tree), lib.primaryRoot(tree)], said(f, tree), note);
  same(f.root, "the primary checkout");
  same(f.linked, "a linked worktree on a branch with a slash");
  same(f.detached, "a detached worktree");
  same(path.join(f.root, "folder"), "a folder of a tree");
  f.at(f.root, "pack-refs", "--all");
  same(f.linked, "a branch that is packed");
  f.at(f.linked, "checkout", "-q", "--detach");
  same(f.linked, "a tree that left its branch between two questions");
  f.at(f.linked, "checkout", "-q", "-b", "next");
  same(f.linked, "a tree that took another");
  f.at(f.root, "checkout", "-q", "--orphan", "empty");
  assert.throws(() => lib.currentBranch(f.root), (error) => error.code === "GIT", "a branch before its first commit");
});

test("the branch and the primary checkout of a tree start no git process", () => {
  const f = trees();
  const kept = process.env.PATH;
  process.env.PATH = "";
  try {
    assert.deepEqual([f.root, f.linked, f.detached].map(lib.currentBranch), ["main", "inferno-intent/alpha-20260101T000000Z", "HEAD"]);
    assert.deepEqual([f.root, f.linked, f.detached].map(lib.primaryRoot), [f.root, f.root, f.root]);
  } finally {
    process.env.PATH = kept;
  }
});
```
