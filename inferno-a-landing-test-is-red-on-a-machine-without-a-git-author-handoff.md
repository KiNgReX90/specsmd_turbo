# Handoff: a test of a landing's start merges in a fresh clone that has no author, so the suite is red on a machine whose git names none

Row 0gc, at main `9a4f7c39`, here the tip. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

"a tree that lost its base fetches it before it judges a branch, and one without any says how" (`S/run-integrate-start.test.cjs:292`) clones the fixture's remote and lands in that clone. The landing folds `ahead` with a merge commit. A clone takes no `user.name` and no `user.email` from the repository it came from, so git takes them from the machine. Where the machine has none, the merge ends without a conflicted file, and the test reads:

```
--base ahead: ERROR [FOLD_FAILED] merging origin/ahead into inferno-intent/alpha-... failed with no conflicted file; run git merge origin/ahead in ... to see why, fix that, then run the step again.
```

The test came with 0fs. Every sibling that commits in a clone names an author there first (`run-base.test.cjs:36`, `run-integrate-held.test.cjs:247`, `run-integrate-start-named.test.cjs:382`). This one does not.

## Evidence

The first host, 28 December 2026, read before its install.

- Its test machine without a global git author: red with git 2.43.0 and with 2.47.3. With an author given for that one run through `GIT_CONFIG_GLOBAL`: green with both.
- A desktop with an author: green, and red once `GIT_CONFIG_GLOBAL=/dev/null` hides it.
- The eight suites that clone, run with `GIT_CONFIG_GLOBAL=/dev/null`: 1 of 159 cases is red, this one.
- 110 more suites of the tip ran on that test machine under git 2.47.3 without an author, and none of them is red.

On such a machine the part of the suite that holds this file is red at every gate and every landing, for a reason that lies in no code of the host.

## How to fix

The two lines its siblings have, behind the clone. Tried with the diff below: 25 of 25 with a global author and without one.

**So that no later test does it again:** the suite runs once with `GIT_CONFIG_GLOBAL=/dev/null` and `GIT_CONFIG_NOSYSTEM=1`. Then a test that leans on a setting of the machine is red where it is written. That run was not tried over the whole suite.

**What a host does until then.** The machine that runs the suite gets a global `user.name` and `user.email`.

**Does any check run on less.** No.

```diff
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-integrate-start.test.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-integrate-start.test.cjs
index 7cd5bf68..a0c7f4da 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-integrate-start.test.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-integrate-start.test.cjs
@@ -295,6 +295,8 @@ test("a tree that lost its base fetches it before it judges a branch, and one wi
   git(fixture.root, ["push", "-q", "origin", "main", "ahead", branch, `${work}:refs/heads/copy`]);
   const clone = path.join(fixture.dir, "clone");
   git(fixture.dir, ["clone", "-q", "--branch", branch, `file://${fixture.remote}`, clone]);
+  // The fold commits in this clone, which takes no author from the repository it came from.
+  for (const [key, value] of [["user.email", "test@example.com"], ["user.name", "Test"]]) git(clone, ["config", key, value]);
   for (const ref of ["origin/HEAD", "origin/main"]) git(clone, ["update-ref", "--no-deref", "-d", `refs/remotes/${ref}`]);
   read(fixture, clone, ["--base", "ahead"]);
   refused(fixture, clone, ["--base", "copy"], online(tree, work));
```
