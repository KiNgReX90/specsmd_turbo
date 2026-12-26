# Handoff: plan-lint reads a file named later in the sentence as printed by the command, and stops a sound plan

Row 0es, on the build of 0el. Found by the same cold review as 0er, on 2026-12-26. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

1. **A sound criterion is refused.** Once a list has begun, `printedFiles` (`S/run-plan-lint-lists.cjs:113`) takes every later path of the sentence as one more file of the list, unless the words before it deny it or end the sentence. A criterion that names the printed file, and then says what another file does with it, is a finding. `plan-lint` and `frontier` both exit 2, so the item cannot start until its sentence is written differently.
2. **An editable path with an open bracket stops both commands without a name.** The list reading asks `lib.ownedBy` for every later item (`:145`), which throws on `src/routes/[id`. The planner reads `ERROR [OWNERSHIP] Unclosed ownership character class: [id` and not whose path that is.

## Evidence

`plan-lint` and `frontier` on the flow's own plan fixture. Alpha, node 24.14.1, 2026-12-26T00:17Z.

| Criterion 2 of `card-store` | `12ef5060` | `c5b8a649` |
| --- | --- | --- |
| `` `git grep -l 'balance' -- 'src/**/*.ts'` prints only `src/store.ts`, so `src/cards.ts` takes the balance from there `` | both exit 0 | both exit 2, "says its command prints src/cards.ts" |
| the case 0el was built for, `` prints `src/cards.ts` and no other `` | both exit 0 | both exit 2, as wanted |
| any list, beside a later item that may edit `src/routes/[id` | both exit 0 | both exit 2, the error above |

## How to fix

1. A list goes on only over what stands between two paths of a list: a comma, a semicolon, `and`, `or`, a remark in brackets. Any other words say something of the next path.
2. A path of `editable` that cannot be read is a finding that names its item and the path, in `plan-lint` itself, whether or not a criterion prints a list.

The diff below does the first. Tried on a scratch copy: the sound criterion passes, the case 0el was built for is still refused, and 12 of the 13 tests in `run-plan-lint-lists.test.cjs` are green. The last one holds a single sentence that no longer reads as a list, ``They are `src/store.ts`, as `the store` says, and `src/cards.ts` ``. Drop that sentence or let the glue take an aside. The other four plan-lint test files are green.

The sentence that pins it goes into "a path behind the end of the list": ``, so `src/cards.ts` takes the balance from there``.

```diff
--- a/S/run-plan-lint-lists.cjs
+++ b/S/run-plan-lint-lists.cjs
@@ -93,6 +93,9 @@
 /** What stands behind a path that is a test's, or of which the sentence says something of its own. */
 const OTHERWISE = /^\s*::|^\s+(?:is|has|holds|reads|stays|does|no|not|never)\b/;
 
+/** What stands between two paths of one list. Any other words say something of the next path, not of what the command prints. */
+const GLUE = /^(?:[\s,;]|\([^()]*\)|\b(?:and|or|plus|also|both|then|the|its|files?)\b)*$/i;
+
 /** Whether the text between a command and a path says for certain that the command prints the path. */
 function claimsPrint(between) {
   const said = between.replace(/(`+)(.+?)\1/g, '``').replace(GOES_ON, '').replace(CLOSES, '');
@@ -122,7 +125,7 @@
     for (let i = at + 1; i < spans.length; i += 1) {
       const span = spans[i];
       const gap = criterion.slice(spans[i - 1].to, span.from);
-      if (begun && (COMMAND.test(span.text) || BREAKS.test(gap) || DENIES.test(gap) || EXAMPLE.test(gap))) return;
+      if (begun && (COMMAND.test(span.text) || !GLUE.test(gap))) return;
       const file = OTHERWISE.test(criterion.slice(span.to)) ? null : fileOf(tree, span.text);
       if (file === null || (!begun && !claimsPrint(criterion.slice(command.to, span.from)))) continue;
       begun = true;
```
