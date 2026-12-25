# Handoff: a criterion may list files that a later item of the same intent changes, so it is false on the tree that ships and nobody sees it before the intent review

Row 0el. Met on the first host on 2026-12-25. Read, changed and tested at the tip `12ef5060`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

A criterion like "`git grep -l 'RunStrip' -- 'src/**/*.test.ts'` prints these six files and no other" is true between two items. The item behind it takes the last six out. Its own review reads the criterion on the item's commit and finds it true, and the intent review reads it on the last commit and finds it false. Plan-lint holds all that is needed to see it when the plan is written: the paths the criterion names, `depends_on`, and each item's `ownership.editable`. The plan's cross-check is asked for contradictions (`agents/scanner/agent.md:44`) and read over this one.

## Evidence

- Title bar, mail 66, 2026-12-25T12:41:38Z: criterion 3 of `rcv-the-chip-opens-a-panel-with-every-run` listed six test files, and `rcv-the-title-bar-carries-the-run-and-no-screen-moves`, which depends on it, owns all six. It came out at the record of the intent review. The session amended the criterion in a commit of its own (`1eb43d186`).
- **How often the rule below speaks, 2026-12-25 18:23Z.** Over the plan as it was written that day (`c2ad0b8f2` on the host, every open intent then) it finds this criterion and no other. Over the 29 intents open on the host today, which hold 33 such criteria, it finds none.

## How to fix

A finding of `plan-lint`: a criterion whose first command lists files (`grep -l`, `grep -c`, their long forms, with or without `git`, and no pipe behind it) names, among the code spans after that command, a path that an item behind this one may edit. The line names the criterion, the paths and the later item, and says what to write in its place. A started or completed item is not read, as with the other criterion findings.

Tried on a scratch copy: the two counts above, and `run-plan-lint.test.cjs` (25 tests), `run-plan-lint-criteria.test.cjs` (8) and `run-plan-lint-check.test.cjs` (8) are green. The rest of the suite did not run.

```diff
--- a/S/run-plan-lint.cjs
+++ b/S/run-plan-lint.cjs
@@ -337,6 +337,29 @@ function reach(id, items, seen = new Set()) {
   return seen;
 }
 
+/** A command that prints the files a pattern stands in, one per line or with a count each. */
+const LISTS = /\b(?:git\s+)?grep\b[^|;&]*\s(?:-[a-zA-Z]*[lc][a-zA-Z]*|--files-with-matches|--count)(?![\w-])[^|]*$/;
+const PATH = /^[\w@.[\]()+-]+(?:\/[\w@.[\]()+-]+)+\.\w+(?::\d+)?$/;
+
+/**
+ * A criterion that names, in what its listing command prints, a file an item behind this one may edit: the list is
+ * true only between the two, so the criterion is false on the tree that ships and nobody reads that before the intent review.
+ */
+function listFindings(tree, items, marked, editable) {
+  return marked.flatMap(({ id, criteria }) => {
+    const later = [...editable].filter(([other]) => reach(other, items).has(id));
+    return criteria.flatMap((text, at) => {
+      const [command = '', ...printed] = codeSpans(text);
+      if (!LISTS.test(command)) return [];
+      return later.flatMap(([other, owned]) => {
+        const files = printed.filter((span) => PATH.test(span)).map((span) => span.replace(/:\d+$/, '')).filter((file) => lib.ownedBy(file, owned, tree));
+        return files.length === 0 ? [] : [`${id}: criterion ${at + 1} lists ${files.join(', ')} as what its command prints, and ${other}, which builds on it, ` +
+          'may edit them: state what holds on the tree that ships, or leave the count to the last item that changes it'];
+      });
+    });
+  });
+}
+
 function overlaps(tree, intent, editable) {
   const open = intent.items.filter((item) => editable.has(item.id));
   const out = [];
@@ -390,6 +413,7 @@ function lintPlan(tree, intent, configOf) {
     manifests.set(item.id, manifest);
   }
   findings.push(...walkFindings(tree, marked, configOf));
+  findings.push(...listFindings(tree, intent.items, marked, editable));
   // The frontier's existence check, at plan time: a cited path exists or an open item it depends on creates it.
   const pathErrors = pathCheck(tree, intent);
   for (const [id, manifest] of manifests) findings.push(...pathErrors({ id, context: manifest.context, reads: manifest.reads, builds_on: buildsOn(manifest) }));
```

**The tests that pin it**, with the one-defect plan of `S/run-plan-lint-fixture.cjs`:

- An item whose criterion prints `src/a.test.ts`, and an item that depends on it and owns that file: one finding, which names both.
- The same two items without the dependency, with the file owned by an earlier item, and with a criterion that `prints nothing`: no finding each.

`S/run-plan-lint.cjs` stands at 439 lines and gets 28 more. A new file beside `run-plan-lint-walks.cjs` keeps it under 450.

**What a host does until then.** Its planner writes such a criterion for the tree that ships, or gives it to the last item that changes the list.
