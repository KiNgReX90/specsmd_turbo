# Handoff: an answer for a test put back does not end on the first host, since a comment is read as code and the same code is read again every time

Row 0gn, read at this branch's `28fc8e01`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Rewritten at 01:45Z on 2026-12-31, with what the first host measured until then. It takes the place of all that stood here before.

**What this row asks: a diff that is written and tried, a limit that one call can set, and an error that says what it is.** Row 0go, a graph behind this one, is withdrawn: what it was for was made of comments.

## What is wrong

1. **A comment in a component is read as code.** `readCode` (`S/run-test-calls.cjs:388`) gives a file that does not read as code to its end line by line, and a comment stays in that. No component with markup reads to its end. So each word of its comments is a name that it says, and each path in backticks a file that it takes: "`./mini-shell-repaint.test.ts` holds the bar" in `MiniShell.svelte` makes that component hand on its own test, and all that test takes.
2. **Each name is looked up anew.** `follow` in `S/run-test-followed.cjs:333` calls `targetsOf` with every name the walk has said so far. Where the other file is taken as a whole (`import * as desk`), line 250 asks `sourcesOf` for each of those, through every file that hands on others, and keeps nothing it found.
3. **Each path is held against every file of the tree.** `filesAt` and `filesOf` (`S/run-test-states.cjs:105-126`) run up to four tests over all tracked files for one path, and `takersOf` (`:205`) asks them by the thousand.
4. **Each step under the skip gets a walk of its own.** `far` in `saidAt` (`S/run-test-under.cjs:146-149`) calls `walk(state, by, [step], does)` for nearly each entry of that place, the base's side too.
5. **A name that two files hand to each other is followed without end.** `open` in `doneIn` (`S/run-test-done.cjs:389-400`) stops at itself (`next !== other || name !== own`) and not at a circle of two files. It ends when the stack of node is full.
6. **Each place that says a name is held against every other one, and prose is read as a loop.** `asOften` (`S/run-test-often.cjs:246-260`) looks through all places that say a name, three times, for each that said it before, and `hushes` reads the whole step at each. A file of data is one step: `category-map.json` of the first host has 10,662 tokens. `placesOf` (`:230-243`) keeps for each place all that stands before it as a text, 140 KB each. And it looks for ` for `, ` do ` and ` while ` in that text, also in what stands in quotes, so a sentence in the data puts every name behind it in a loop. Such a name is only kept with the very same text before it. So a data file that changed anywhere says each of its names "less often", and each place under the skip that says one is told as a place that may hold a lost step.
7. **Every lost step asks everything that stands under the skip.** `leftOf` (`S/run-test-under.cjs:175`) goes over all entries there, some 34,000 on the first host, for each name and each sign of each lost step: some 190 times for one test, and 811 tests are asked. `hiddenBy` and `handsIn` (`S/run-test-may.cjs`) work out the same of an entry each time.
8. **Memory goes to texts nobody asks for again.** `readAll` (`S/run-test-states.cjs:269-270`) keeps each text by a name cut out of what git printed, and in node a piece cut from a text keeps the whole text alive. `outerOf` (`S/run-test-behind.cjs:215`) asks `opensOf` with all that stands before each brace, and that keeps each such text as a key. `farOf` makes two sets of words for each list, of which many are never asked.
9. **Another error is told as the size.** `S/run-test-went.cjs:473` takes every `RangeError` for the limit, and `Maximum call stack size exceeded` is one. So the caller hears "too large to judge", at any limit.
10. **The read can end without a word.** The limit counts neither a lookup nor a path nor a place that is held against another, and nothing guards the memory: a quarter of an hour of silence, or a dead process.
11. **Where the limit is too low for an item, there is no way on.** Such an item waits for a next version of the flow, though a longer read would answer it.
12. **A shared helper that a script takes as well counts as the product.** `productBy` (`S/run-test-states.cjs:238`) takes a file for the tests' own where its path says so, or where tests alone take it. `integration/lib/journeys.mjs` of the first host is taken by a script that counts the journeys, so `doneIn` stops at it. What a test does by such a helper is then not read: a step that moved from the test into it reads as lost, and one that is lost out of it is not seen.

## Evidence

The first host, item `rtc-the-answering-cases-are-repaired`, `verify-item` with its answer on the real commits, 6,860 tracked files. The limit is 40 million, node's own heap limit on that machine is 4.29 GB.

| Version | How it ended |
| --- | --- |
| `28fc8e01` | no verdict, ended by hand at 823 s, 3.6 GB, nothing printed. 94% of the time in point 2 |
| 2 mended | ended by hand at 356 s, before the first walk. 97% in point 3 |
| 2, 3, 4 and a part of 8 mended | "too large" after 720 s |
| the same with no limit and 20 GB of heap | "too large" after 2,024 s. The proof keeps the reason: `Maximum call stack size exceeded` |
| 5 and all of 8 mended too, no limit | the stack stays free, but the circle is 107 names in 8 files wide: past 300 million at one test of 30 steps, ended by hand |
| 1 mended too, no limit | through all that in 223 s. Then 6, some 160 s and 2 GB for each test that reads that data file: at test 89 of 811 after 1,708 s, ended by hand, with 3,558 places in `may` |
| 6 mended too, no limit | the same places without the wrong ones. Then 7, 10 to 35 s a test, so hours for all 811 (expectation), ended by hand |
| 7 mended too, no limit | **the first verdict, held by one line that is false**, after 1,992 s, 335.7 million, 12.1 GB on the machine: TC-140 is told to have lost `t.wait('settings-modal', { element: true })`. It says `openSettings(t, 'Licence', ...)` now, and that helper in `integration/lib/journeys.mjs` does the same step, behind nothing. That is 12 |
| **the whole diff below**, no limit | comes under "What the first host found" in the pull request |

- **What the comments cost.** 257 of the 308 components of that host do not read to their end, and 13 of its 48 `.astro` files. Without their comments the components say 22,718 names where they said 60,134, and 179 paths where they said 1,002. What the steps under the skip run fell from 20.5 million in 1,250 s to 1.5 million in 47 s, and what is alive behind it from 9.1 to 1.8 GB.
- **Only comments leave the text.** Over the 5,631 code files of that commit 269 are read otherwise, and no character that stands outside a comment is gone or other.
- **The circle needs no large tree.** Three small files show it at `28fc8e01`: a test that calls `lands` of `desk.cjs`, where `desk.cjs` has `const { land } = require('./hall.cjs')` and `module.exports = { land, lands }`, and `hall.cjs` has `const { land } = require('./desk.cjs')` and `module.exports = { land }`. The answer is "its files are too large to judge". With the diff the test that is gone is told.
- **The item is past 40 million still.** All that the tests run and say comes to 20.6. The skipped test itself is one of 37 steps whose helpers run over tables: 206,029 entries in one commit and about as many in the other, some 60 million for each.
- **Point 6 on that one file**, its two versions, eight names: 101 s and 1.6 GB, and all eight told as said less often, though each is said more often now. With the diff 0.9 s and 38 MB, and all eight are kept.
- **Point 12 needs four small files**: a test that said two steps itself and says them by `openSettings` of `desk.cjs` now, a script `ledger.cjs` that takes `openSettings` too, and the second step in the test put back. Held at `28fc8e01`, and free without the script or with the diff. The other way round, the step taken out of that helper and put under the skip: **no word at `28fc8e01`**, and held without the script or with the diff.
- On the first host 277 of the 425 files under `integration/`, `e2e/` and `scripts/tester/` that are no test count as the product, and tests take 220 of those themselves.
- The made trees here do not show any of it: they have no component, no circle and no file of data with prose in it, and the large one hands nothing on with `export *`.

## How to fix

1. **The diff below mends 1 to 8 and 12.** All test files of this reading and those of `verify-item`, 109, are green on it. On the made trees its answers are those of `28fc8e01`, byte for byte, `may` included. Its comments are yours to word. What it does:
   - A file that does not read to its end is read as a component: each script, and what stands between the fences of an `.astro` file, by itself as code, a sheet without its comments, and the markup line by line without `<!-- -->` and lines that begin with `//`.
   - What gives a name of a file is found once, and only what was asked from outside is kept, never what a call inside the recursion found: that one leaves out the files in `seen`.
   - A path is looked for among the files of its last name, in the order of the tree's own list.
   - What a step runs is a list of parts, one for each name it says or may call, and a part is walked once for all steps of a file that lead to the same places. What is only called further in, by a name that shows no file, is in none: each such step stands at the place as an entry of its own.
   - `open` keeps what it has met on its way, and passes each name of a file once. A circle never ended before, so no answer that was given changes by it.
   - `asOften` holds kinds of places against each other, a kind being all places that are alike in what it reads of them. The three rounds, and which place is taken first, are as they were: 243,638 random cases against the old one, 0 differ, 137,999 of them true.
   - A token in quotes makes no loop. A template does as before. `hushes` is kept by its step, and what stands before a place is kept as a digest where it is long.
   - `named`, `inPart`, `mayTell`, `says` and `mayBeOf` ask only the entries that can tell anything: those that say the name, that say or run a sign that went, that say a name of the step beside a name whose value does not show, that have the rarest word of it, or that make the same call, in the order they stand in. Each such ask was held against the full one in the tests, on the made trees and on two real test files of the first host: 29,750 asks and 2,503 of `mayTell`, 0 differ. What an entry gives by itself is kept by that entry. `leftOf` weighs the entries that it reads.
   - What the config names under `real_app.paths`, "the helpers and tests that drive the real app", is the tests' own, whatever else takes something of it. `verify-item` hands that on, and only `doneIn` reads it. Who takes a file cannot tell it at any depth: 37 scripts lead to that one helper of the first host. A host without that key reads as before.
   - The words and the signs of a list are each made when they are first asked for. `outerOf` reads a brace by its tokens, so 11 of 179,234 braces of the first host are read otherwise, each one an `if` or a loop that was taken for a function.
2. **One call can set the limit:** `verify-item ... --read-most <millions>`.
   - It counts only where an answer is weighed, given in that call or standing in the proof. Beside anything else, or under 40, it is `BAD_ARGS`. Without it the limits stay 25 and 40.
   - The refusal says how far the read came and prints the call that reads on, with ten times the limit: `its files are too large to judge within 40 million; to let one call read on: ... --read-most 400`. It says that such a read may take long, and names node's heap limit as it stands with `NODE_OPTIONS=--max-old-space-size=<MB>`.
   - The limit that was used stands in the proof beside `load`, and a later `verify-item` of that item takes it from there, so nobody has to know it again. The readers of the review get one line with it.
   - It decides nothing about a step. A verdict past 40 million is the same verdict.
3. **Only the limit is called the size.** What `weigh` throws is told apart from every other error, by more than its class. Any other one is `unread`, with its own words.
4. **The read always ends with a word.** Lookups, paths, parts and the kinds that are held against each other count for the limit too. Where the heap comes within a tenth of node's limit, the read ends as too large and says that it was the memory.

## The tests, each red first

1. A component with markup whose script says in a comment, by `//` and by `/* */`, that `./cart.test.ts` holds it, with a path in backticks, and the same in a comment of its markup, of its sheet and between the fences of an `.astro` file: none is a file that it takes, no word of it a name that it says, and the lines of all other steps stay the same. What the script and the markup do say stays read, a `//` inside a string and an address with `https://` among them.
2. A made tree whose harness hands on through an index of a folder, three deep, with `export * from` and `module.exports = { ...require() }`, taken as a whole by forty test files, and whose tests and helpers say some 4,000 different names: the lookups stay within a count. Count them, since a clock tells nothing on a busy machine.
3. A tree of some 7,000 tracked files, most of them of no use to the tests: the files that a path is held against stay within a count.
4. The same answer as before: on the made trees that stand here, `gone`, `may`, `rest`, `refused` and the held lines are to the letter those of `28fc8e01`.
5. A lost step whose parts stand apart, one in the step under the skip and one in what that calls: by a method of a thing that shows no file, by a function that calls such a method, and by helpers that call each other in a circle. Each is told.
6. The three small files above, with the circle in names by `require`, by `export { land } from`, and between two components that take each other whole: each is answered, and the test that is gone is told. `export *` both ways, asked for one name from either side and in either order: both find it.
7. For `filesOf` and `filesAt`: a file with two endings (`cart.svelte.ts`), an index of a folder, a path of a folder alone, a name for a folder (`$lib/cart`), a name without a file and two files of one name in two folders each give what they give now, in the same order.
8. `asOften` for 100,000 places on each side, all in one of three kinds and in none of the same words before the name: the number of times that one is held against another stays under a hundred. For each of its three rounds one case that only that round tells. And a file of data with 200 rows of prose, ` for ` and ` do ` in it, of which the first row changed: no name of it is said less often, and a name that a row lost is.
9. A place under the skip with 5,000 steps of which three say a name or a sign of a lost step: `leftOf` reads those three, and what is told is the same, in the same order. One case for each way to be such an entry: its own sign, a sign of what only it runs, a name beside a name whose value does not show, a lost step that says no name at all, and a lost step in a loop, that is told by the same call with a name where it has a value, one with a template before its first bracket among them.
10. An answer that is refused as too large prints the call with `--read-most`, that call is taken, its limit stands in the proof, and a later call without it reads as far. `--read-most` beside no answer is `BAD_ARGS`.
11. The four small files of point 12, with `real_app.paths` naming the helper: free. Without that key: held as now. And a check that goes out of such a helper and stands under the skip: held, where it is silent now.
12. A read past the limit by lookups alone, with light texts, is refused as too large. One that fails by another error, a full stack among them, says that error and not the size.

**The seven mutes of row 0gi stay the condition**, each held with an answer given, also with `--read-most`: `git show aeb77360:inferno-an-answer-is-weighed-against-half-the-tree-handoff.md`.

**Does any check run on less.** No step that runs is asked less. What leaves the reading is what stands in a comment, and that runs nothing.

**What a host does until then.** The item waits. There is no way round it.

## The diff, on `28fc8e01`

```diff
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-item-proof.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-item-proof.cjs
index 4f28970..7fb2c51 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-item-proof.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-item-proof.cjs
@@ -81,6 +81,7 @@ const { guardWords, testsChanged } = require('./run-test-changes.cjs');
 const { baseTips, offLines } = require('./run-test-put-back.cjs');
 const { answerFlags, answeredLines, answersOver, ownFlags, refuseUnknown, unansweredLines } = require('./run-test-answer.cjs');
 const { DIFF_FLAGS, inLedger, itemOwns, literal, proofAtHead, proofPath, readItemProof, sha256 } = require('./run-item-proof-head.cjs');
+const { realAppPaths } = require('./run-real-app.cjs');
 const { proveItem, voidedBy } = require('./run-real-app-prove.cjs');
 const { dispatchClaims } = require('./run-review-span.cjs');
 const { checksOf, checksRead, reportChecks, runItemChecks } = require('./run-item-check.cjs');
@@ -223,12 +224,12 @@ function diffHash(tree, from, files) {
   return withScratchIndex(tree, files, (git) => hashOf(git, from, files));
 }
 
-/** The item's diff and the tests it changed (run-test-changes.cjs), both from one scratch index, the second beside what the base `base` holds and what folds of it brought, for the ids `items`, with their `answers`. */
-function readDiff(tree, from, files, base, items, answers) {
+/** The item's diff and the tests it changed (run-test-changes.cjs), both from one scratch index, the second beside what the base `base` holds and what folds of it brought, for the ids `items`, with their `answers`, where `helps` tells a file that is there for the tests. */
+function readDiff(tree, from, files, base, items, answers, helps) {
   const ranges = foldRanges(tree, from, base);
   return withScratchIndex(tree, files, (git) => ({
     diff: { from, paths: files, sha256: hashOf(git, from, files) },
-    tests_changed: testsChanged(git, DIFF, from, files, ranges, baseTips(tree, base, ranges), items, answers),
+    tests_changed: testsChanged(git, DIFF, from, files, ranges, baseTips(tree, base, ranges), items, answers, helps),
   }));
 }
 
@@ -372,7 +373,10 @@ function verified(tree, itemId, options) {
   // The proof: what ran, and the item's diff since the same baseline the ownership was read from.
   const from = lib.git(tree, ['rev-parse', '--verify', '--quiet', `${since}^{commit}`], { tolerate: true });
   const answers = answersOver(options, items.map((entry) => readItemProof(tree, entry.intent, entry.id)));
-  const read = from ? readDiff(tree, from, itemFiles(tree, from, editable, claimed), base, items.map((entry) => entry.id), answers)
+  // The helpers and the tests that drive the real app are the tests' own, whatever else takes something of them.
+  const drivers = realAppPaths(config, options.config || path.join(lib.SPECS_DIR, 'config.yaml'));
+  const helps = (file) => lib.matchesAny(file, drivers);
+  const read = from ? readDiff(tree, from, itemFiles(tree, from, editable, claimed), base, items.map((entry) => entry.id), answers, helps)
     : { diff: null, tests_changed: null };
   const { switched_off: switchedOff, guarded } = read.tests_changed || { switched_off: [], guarded: [] };
   if (switchedOff.length > 0) failed = true;
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-behind.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-behind.cjs
index 22b4435..2ee18fd 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-behind.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-behind.cjs
@@ -11,7 +11,7 @@
  * Node builtins only: the scripts run inside projects with no node_modules.
  */
 
-const { opensOf, tokensOf } = require('./run-test-followed.cjs');
+const { nameOfHead, opensOf, tokensOf } = require('./run-test-followed.cjs');
 const { partsIn } = require('./run-test-often.cjs');
 const { held } = require('./run-test-states.cjs');
 const { bareOf } = require('./run-test-steps.cjs');
@@ -212,7 +212,8 @@ function outerOf(tokens, but = null) {
   for (let at = 0; at < tokens.length; at += 1) {
     found.push(tokens[at]);
     const isArrow = tokens[at] === '=>';
-    if (!isArrow && !(tokens[at] === '{' && opensOf(tokens.slice(0, at + 1).join(' ')) !== null)) continue;
+    // Asked by the tokens and not by `opensOf`, which would keep all that stands before each brace of a statement as a text of its own.
+    if (!isArrow && !(tokens[at] === '{' && nameOfHead(tokens.slice(0, at + 1)) !== null)) continue;
     const before = tokens.slice(0, at);
     if (but?.test(tokens[lastOpen(before, pairsOf(before)) - 1] ?? '')) continue;
     // `(route) => route.abort()` goes on to the next comma, or to the end of what it is handed to.
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-calls.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-calls.cjs
index 119ed5e..718f6d4 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-calls.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-calls.cjs
@@ -384,11 +384,31 @@ function bare({ raw, text }, cuts) {
   return { said: said.join(''), at };
 }
 
+/** What a component holds beside its markup, `front`, what stands between its fences, or a script or a sheet, `tag`, with what stands `inner` it, and what each says to a reader alone. */
+const BLOCK = /^---[^\S\n]*\n(?<front>[\s\S]*?)(?=\n---)|<(?<tag>script|style)\b[^>]*>(?<inner>[\s\S]*?)(?=<\/\k<tag>>)/g;
+const [REMARK, SHEET_REMARK] = [/<!--[\s\S]*?-->|^[^\S\n]*\/\/[^\n]*/gm, /\/\*[\s\S]*?\*\//g];
+/**
+ * The `text` of a file that does not read as code to its end, as a component, whose markup is none. Line by line a comment would stay in it: each word a name
+ * that the file says, and each path, "`./cart.test.ts` holds this", a file that it takes. So each script is read by itself, and no comment stays.
+ */
+function besideMarkup({ raw, text }) {
+  const bareOf = (some, remark) => some.replace(remark, (held) => held.replace(/[^\n]/g, ' '));
+  let [said, at] = ['', 0];
+  for (const { index, 0: { length }, groups: { front, tag, inner } } of raw.matchAll(BLOCK)) {
+    const body = front ?? inner;
+    const [from, to] = [index + length - body.length, index + length];
+    const own = text.slice(from, to);
+    said += `${bareOf(text.slice(at, from), REMARK)}${tag === 'style' ? bareOf(own, SHEET_REMARK) : codeOf(body)?.text ?? own}`;
+    at = to;
+  }
+  return said + bareOf(text.slice(at), REMARK);
+}
+
 /** The text `content` of any file as code: what `view` gives of it, `whole`, whether it reads so to its end, its brackets, and `lineOf`. */
 function readCode(content) {
   const seen = view(content);
   const code = codeOf(seen.raw);
-  const read = { ...seen, whole: code !== null, text: code === null ? seen.text : code.text, lineOf: (offset) => before(seen.starts, offset + 1) };
+  const read = { ...seen, whole: code !== null, text: code === null ? besideMarkup(seen) : code.text, lineOf: (offset) => before(seen.starts, offset + 1) };
   return Object.assign(read, bracketsOf(read.text));
 }
 
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-changes.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-changes.cjs
index 35e67b9..fbc2703 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-changes.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-changes.cjs
@@ -370,9 +370,9 @@ function codeOver(git, from, ranges, scripts, status) {
 /**
  * The tests the item changed over its `files` from `from`, read through `git`, its scratch index, by `diff`, the
  * arguments of its diff (run-item-proof.cjs), with the fold `ranges` since, the `tips` of the base the tree holds, the ids of
- * the `items` themselves and the `answers` for what they put back (run-test-answer.cjs).
+ * the `items` themselves, the `answers` for what they put back (run-test-answer.cjs), and `helps`, which tells a file that the config says is there for the tests.
  */
-function testsChanged(git, diff, from, files, ranges, tips = [], items = [], answers = null) {
+function testsChanged(git, diff, from, files, ranges, tips = [], items = [], answers = null, helps = () => false) {
   const changed = { modified: [], deleted: [], switched_off: [], guarded: [] };
   const read = files.filter((file) => isTestFile(file) || /\.rs$/i.test(file));
   if (read.length === 0) return changed;
@@ -421,7 +421,7 @@ function testsChanged(git, diff, from, files, ranges, tips = [], items = [], ans
     /** Whether the skips on `line` are told by the rows of a table, and only new ones have one. */
     const kept = (line) => (marked.get(line)?.tables ?? [null]).every((rows) => rows && rowsKept(at('', file), rows, bases()) && nothingWent() && !wentLive());
     const left = off.filter((entry) => !same.includes(entry) && !guarded.includes(entry) && !words.has(entry.line) && !kept(entry.line)).map(({ line }) => line);
-    const { back, gone } = left.length > 0 ? broughtBack({ at, from, file, was: sources.get(file) || file, ran: ran(), tips, git, files, items, answers }, left) : { back: new Map(), gone: new Map() };
+    const { back, gone } = left.length > 0 ? broughtBack({ at, from, file, was: sources.get(file) || file, ran: ran(), tips, git, files, items, answers, helps }, left) : { back: new Map(), gone: new Map() };
     for (const [line, said] of back) words.set(line, said);
     const red = new Set(left.filter((line) => !back.has(line)));
     held.push({ file, now: at('', file), off: off.filter((entry) => !same.includes(entry)), words, added: new Set(off.map(({ line }) => line)), red, gone });
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-done.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-done.cjs
index 0924124..3929dcb 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-done.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-done.cjs
@@ -118,10 +118,11 @@ function fieldOf(apart, name) {
 }
 
 function doneOver(states, followed, wholeOf) {
-  const { load, isProduct, sayingAt, fileAt, filesBy, ownAt, takesAt, wholesAt, asOne } = states;
+  const { load, helps = () => false, isProduct, sayingAt, fileAt, filesBy, ownAt, takesAt, wholesAt, asOne } = states;
   const { leadsTo, runnersOf, runsAt, valuesOf } = followed;
   const [tests, callers, shows, sharedBy, stops, others, reads, alone, chainsBy, waitsBy, data, plains, tables, runs, owned] = Array.from({ length: 15 }, () => new Map());
-  const stopsAt = (file) => held(stops, file, () => isProduct(file));
+  /** Where a test's own steps end: at the product, and not at what the config says is there for the tests, though a script takes it as well. */
+  const stopsAt = (file) => held(stops, file, () => !helps(file) && isProduct(file));
   /** The steps of what a file gives a name, which are read once for all that do them. */
   const stepsAt = (state, file, name) => held(heldIn(reads, state, file, () => new Map()), name, () => followed.stepsAt(state, file, name));
 
@@ -386,13 +387,15 @@ function doneOver(states, followed, wholeOf) {
       if (other === file || (stopsAt(other) && !all)) return;
       doAll(other, '', held(heldIn(alone, state, other, () => new Map()), '', () => runsAt(state, other)), { ...way, far: way.far || stopsAt(other) });
     };
-    const open = (other, own, way) => {
-      if (stopsAt(other) && !all) return;
+    /** Does what `own` of the file `other` stands for. Files may hand a name on in a circle, `export { land } from './desk'` in both, so on one way each of them is `met` once. */
+    const open = (other, own, way, met = new Set()) => {
+      if ((stopsAt(other) && !all) || met.has(`${other}\n${own}`)) return;
+      met.add(`${other}\n${own}`);
       const far = way.far || stopsAt(other);
       // `export { dutch } from './desk'`
       if (!ownAt(state, other).has(own) && takesAt(state, other).has(own)) {
         const said = wholesAt(state, other).has(own) ? [...calls.keys()].flatMap((field) => [own, '.', field, ';']) : [own];
-        for (const [next, name] of leadsTo(state, other, saying(said), NONE, () => false)) if (next !== other || name !== own) open(next, name, way);
+        for (const [next, name] of leadsTo(state, other, saying(said), NONE, () => false)) open(next, name, way, met);
       }
       // The file it stands in runs with it.
       doAll(other, own, stepsAt(state, other, own), { ...way, far });
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-followed.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-followed.cjs
index fad3c37..8e0565f 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-followed.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-followed.cjs
@@ -203,12 +203,16 @@ const madeIn = ({ said: tokens }) => {
   })];
 };
 
+/** What a step makes and what it stands in, kept by the step: each walk asks both of every step again. */
+const [madeBy, insides] = [new WeakMap(), new WeakMap()];
+
 /** Follows names over the `states` of the files of an item, of which `near` hold code beside its test files. What is followed adds to `files` and `steps` of `load`. */
 function followedOver({ load, ownAt, takesAt, wholesAt, filesBy }, near) {
-  const [doors, edges, makers, taken, handed, read] = [new Map(), new Map(), new Map(), new Map(), new Map(), new Set()];
+  const [doors, edges, makers, taken, handed, sources, mays, ways, read] = [new Map(), new Map(), new Map(), new Map(), new Map(), new Map(), new Map(), new Map(), new Set()];
   const gives = (state, file, name) => ownAt(state, file).has(name) || (name !== '' && takesAt(state, file).has(name));
   /** What a file does by itself to hand on `name`, `exports.land = () => {}`: that has no name in it. */
-  const handedAt = (state, file, name) => heldIn(handed, state, file, () => groupBy(ownAt(state, file).get('') || NONE, (step) => /^(?:module \. )?exports \. ([\w$]+) = /.exec(`${(step.gives || NONE).join(' ')} = ${step.key}`.replace(/^ = /, ''))?.[1] ?? /^(?:module \. )?exports \. ([\w$]+) = /.exec(step.waits[0])?.[1])).get(name) || NONE;
+  const handsAt = (state, file) => heldIn(handed, state, file, () => groupBy(ownAt(state, file).get('') || NONE, (step) => /^(?:module \. )?exports \. ([\w$]+) = /.exec(`${(step.gives || NONE).join(' ')} = ${step.key}`.replace(/^ = /, ''))?.[1] ?? /^(?:module \. )?exports \. ([\w$]+) = /.exec(step.waits[0])?.[1]));
+  const handedAt = (state, file, name) => handsAt(state, file).get(name) || NONE;
   /** The steps of what `file` gives `name`: what is followed is counted each time, since that is what an answer costs. */
   const stepsAt = (state, file, name) => {
     const steps = name.startsWith(HANDED) ? handedAt(state, file, name.slice(HANDED.length)) : ownAt(state, file).get(name) || NONE;
@@ -233,6 +237,13 @@ function followedOver({ load, ownAt, takesAt, wholesAt, filesBy }, near) {
     if (handedAt(state, file, name).length > 0) return [[file, `${HANDED}${name}`]];
     return name === 'default' ? defaultOf(state, file) : doorsOf(state, file).flatMap((other) => sourcesOf(state, other, name, seen));
   };
+  /** Each name that a file gives, or one of those it hands on, with what gives it: all that a walk said is looked for among these, and not in every file again. */
+  const givenAt = (state, file) => heldIn(sources, state, file, () => {
+    const files = new Set([file]);
+    for (const each of files) doorsOf(state, each).forEach((other) => files.add(other));
+    const names = new Set(['default', ...[...files].flatMap((each) => [...ownAt(state, each).keys(), ...takesAt(state, each).keys(), ...handsAt(state, each).keys()])]);
+    return new Map([...names].map((name) => [name, sourcesOf(state, file, name)]).filter(([, some]) => some.length > 0));
+  });
   /** All that a file gives, and those it hands on. */
   const allOf = (state, file, seen = new Set()) => {
     if (seen.has(file)) return NONE;
@@ -247,7 +258,7 @@ function followedOver({ load, ownAt, takesAt, wholesAt, filesBy }, near) {
     const found = ownAt(state, file).has(name) ? [[file, name]] : [];
     for (const { other, own } of takenOf(state, file, name)) {
       const whole = wholesAt(state, file).has(name);
-      const there = whole ? [...fields].flatMap((field) => sourcesOf(state, other, field)) : sourcesOf(state, other, own);
+      const there = whole ? ((all) => [...fields].flatMap((field) => all.get(field) ?? NONE))(givenAt(state, other)) : sourcesOf(state, other, own);
       found.push(...there);
       if (whole && alone) found.push(...(sourcesOf(state, other, own).length > 0 ? sourcesOf(state, other, own) : allOf(state, other)));
       // What does not show who gives it may be any of what the file does by itself.
@@ -255,12 +266,12 @@ function followedOver({ load, ownAt, takesAt, wholesAt, filesBy }, near) {
     }
     return found;
   };
-  /** All that a step of `file` leads to, `beside` those of its test or function, each a file and a name there. A call that `made` tells of leads nowhere. */
-  const leadsTo = (state, file, step, beside = NONE, made = null) => {
+  /** What a step of `file` leads to, `beside` those of its test or function: a list for each name that it says, each entry a file and a name there. A call that `made` tells of leads nowhere. */
+  const leadsBy = (state, file, step, beside = NONE, made = null) => {
     const find = () => {
       const { names, specs } = leadsOf(step);
       const own = [...names].filter(([name]) => !made || !step.calls.some((call) => call.name === name) || step.calls.some((call) => call.name === name && (call.text === null || !made(call.text))));
-      return [...own.flatMap(([name, how]) => targetsOf(state, file, name, how)), ...specs.flatMap(({ spec, names: some, local }) => {
+      return [...own.map(([name, how]) => targetsOf(state, file, name, how)), ...specs.map(({ spec, names: some, local }) => {
         // `const how = await import('./desk')` is each field that the steps beside it say of `how`.
         const said = local === undefined ? NONE : beside.filter((each) => each !== step).map((each) => leadsOf(each).names.get(local)).filter(Boolean);
         const only = some ?? (said.length > 0 && said.every(({ alone }) => !alone) ? said.flatMap(({ fields }) => [...fields]) : null);
@@ -269,6 +280,8 @@ function followedOver({ load, ownAt, takesAt, wholesAt, filesBy }, near) {
     };
     return made ? find() : held(heldIn(edges, state, file, () => new Map()), step, find);
   };
+  /** The same in one list. */
+  const leadsTo = (...asked) => leadsBy(...asked).flat();
 
   /** What a file makes of the runner's own names, or takes of a file of the tree: `test` of `base.extend({ cart: async ({ page }, use) => {` hands `cart` to a test that says it. */
   const runnersOf = (state, file) => ['test', 'it', 'specify', 'expect'].filter((name) => gives(state, file, name)).flatMap((name) => targetsOf(state, file, name, { fields: NONE, alone: true }));
@@ -284,21 +297,23 @@ function followedOver({ load, ownAt, takesAt, wholesAt, filesBy }, near) {
     return by;
   });
   const takenBy = (state, file) => heldIn(taken, state, file, () => [...takesAt(state, file).values()].flat().flatMap(({ spec }) => filesBy(spec, file)));
-  /** What may give a step of `file` what it calls on a thing that shows no file, or by a name that no file gives: each file the item changed, or that this one takes something of. */
-  const mayLeadTo = (state, file, step) => {
+  /** What may give a step of `file` what it calls on a thing that shows no file, or by a name that no file gives, each `node` with the name `by` which that is asked: in each file the item changed, or that this one takes something of. */
+  const mayLeadBy = (state, file, step) => held(heldIn(mays, state, file, () => new Map()), step, () => {
     const { names, fields } = leadsOf(step);
     const free = [...names.keys()].filter((name) => !gives(state, file, name));
     return [...new Set([file, ...near, ...takenBy(state, file)])].flatMap((other) => [[fields, false], [free, true]]
-      .flatMap(([some, all]) => ((by) => [...some].flatMap((name) => (by.get(name) || NONE).map((maker) => [other, maker])))(makersOf(state, other, all))));
-  };
+      .flatMap(([some, all]) => ((by) => [...some].flatMap((name) => (by.get(name) || NONE).map((maker) => ({ by: `${name} ${all}`, node: [other, maker] }))))(makersOf(state, other, all))));
+  });
+  /** The same in one list. */
+  const mayLeadTo = (...asked) => mayLeadBy(...asked).map(({ node }) => node);
 
   /**
    * What the steps `some` of `file` run in a state, and what that does in turn: each step once, `step`, with its `file`, the `name` it is done by and those
    * `beside` it, and `far`, whether nothing shows that it is run. A call that `made` tells of by its text is not followed from those steps, which stand
    * `beside` others where they are not all that their test does: what those say of a name tells what an import in the test takes by it.
    */
-  const walk = (state, file, some, made = null, beside = some) => {
-    const [found, open, said, nodes, met] = [[], [], new Set(), new Set(), new Set()];
+  const walk = (state, file, some, made = null, beside = some, near = false, from = null) => {
+    const [found, open, said, nodes, met] = [[], [], new Set(from?.said), new Set(), new Set()];
     let waiting = [];
     const reach = (far) => ([by, name]) => {
       const key = `${by}\n${name}`;
@@ -309,7 +324,7 @@ function followedOver({ load, ownAt, takesAt, wholesAt, filesBy }, near) {
     const tell = (by, step, far, beside, does = null) => {
       const { names, fields } = leadsOf(step);
       // What a class or an object only makes, `land(page) {`, is not called there.
-      const made = new Set(madeIn(step));
+      const made = held(madeBy, step, () => new Set(madeIn(step)));
       for (const name of [...names.keys(), ...fields]) if (!made.has(name)) said.add(name);
       leadsTo(state, by, step, beside, does).forEach(reach(far));
     };
@@ -320,7 +335,7 @@ function followedOver({ load, ownAt, takesAt, wholesAt, filesBy }, near) {
     const place = (one) => {
       if (met.has(one.step)) return;
       met.add(one.step);
-      const inside = insideOf(one.step, one.name);
+      const inside = held(held(insides, one.step, () => new Map()), one.name, () => insideOf(one.step, one.name));
       if (inside.every((each) => said.has(each))) enter(one); else waiting.push({ one, inside });
     };
     const follow = () => {
@@ -341,10 +356,12 @@ function followedOver({ load, ownAt, takesAt, wholesAt, filesBy }, near) {
       }
     };
     some.forEach((step) => tell(file, step, false, beside, made));
-    runnersOf(state, file).forEach(reach(false));
+    (from ? from.nodes : runnersOf(state, file)).forEach(reach(false));
     follow();
+    // One that asks for what surely runs has it all now: what comes behind this is far.
+    if (near) return found;
     // Then what may be run by a name that leads nowhere, and a method that nothing calls by its name.
-    const seeds = [...some.map((step) => ({ step, file })), ...found];
+    const seeds = from ? NONE : [...some.map((step) => ({ step, file })), ...found];
     waiting.splice(0).forEach(({ one }) => enter({ ...one, far: true }));
     seeds.forEach(({ step, file: by }) => mayLeadTo(state, by, step).forEach(reach(true)));
     follow();
@@ -352,6 +369,26 @@ function followedOver({ load, ownAt, takesAt, wholesAt, filesBy }, near) {
     return found;
   };
 
+  /**
+   * What one step of `file` runs, in parts: a list for each name it says or may call, of what all that this leads to runs. Most steps say the same few names, so each of those is walked once
+   * for a file, and a component that gives all it has is one walk and not one for each thing in it. What is only called further in, by a name that shows no file, is in none of them.
+   */
+  const partsOf = (state, file, step, made, follow) => {
+    const { names, fields } = leadsOf(step);
+    const makes = held(madeBy, step, () => new Set(madeIn(step)));
+    const said = [...new Set([...names.keys(), ...fields])].filter((name) => !makes.has(name));
+    const keyOf = ([by, name]) => `${by}\n${name}`;
+    const mayCall = [...groupBy(mayLeadBy(state, file, step), ({ by }) => by).values()].map((some) => some.map(({ node }) => node));
+    const all = new Map([...leadsBy(state, file, step, [step], made), runnersOf(state, file), ...mayCall].filter((nodes) => nodes.length > 0)
+      .map((nodes) => [[...new Set(nodes.map(keyOf))].sort().join('\n'), nodes]));
+    // What another file gives there as a whole is followed with what the step says of it.
+    const asks = ([by, name]) => (!ownAt(state, by).has(name) && wholesAt(state, by).has(name) ? takenOf(state, by, name).flatMap(({ other }) => said.filter((each) => givenAt(state, other).has(each))) : NONE);
+    return [...all].map(([key, nodes]) => {
+      const asked = [...new Set(nodes.flatMap(asks))].sort();
+      return held(heldIn(ways, state, file, () => new Map()), [key, ...asked].join('\n\n'), () => follow(state, file, NONE, null, NONE, false, { nodes, said: asked }));
+    });
+  };
+
   /**
    * Follows a name in a state to its values, as a step of `file` says it behind the `heads` of its loops and `beside` the other steps of its
    * test or function: puts the values it may have, those of a whole list, in `found`, and gives whether each of them shows.
@@ -378,7 +415,7 @@ function followedOver({ load, ownAt, takesAt, wholesAt, filesBy }, near) {
     const away = takenOf(state, file, name);
     return away.length === 1 && ownAt(state, away[0].other).has(away[0].own) ? valueAt(state, away[0].other, away[0].own) : null;
   };
-  return { leadsTo, runnersOf, runsAt, stepsAt, walk, valueAt, valuesOf };
+  return { leadsTo, partsOf, runnersOf, runsAt, stepsAt, walk, valueAt, valuesOf };
 }
 
-module.exports = { LITERAL, eitherWay, followedOver, insideOf, labels, leadsOf, madeIn, namesOf, opensOf, tokensOf };
+module.exports = { LITERAL, eitherWay, followedOver, insideOf, labels, leadsOf, madeIn, nameOfHead, namesOf, opensOf, tokensOf };
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-lost.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-lost.cjs
index 5a6b2df..fe8b4a9 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-lost.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-lost.cjs
@@ -152,6 +152,7 @@ function lostOver(states, { leadsTo, walk }, { doneBy, doneIn, standsAt }, { hei
     };
     return bodies.some(isRun) ? NOT : using.length > 0 || bodies.some(({ body }) => allIn(body.flat()).includes(param)) ? MAY : SURE;
   };
+  const [endings, skippings] = [new WeakMap(), new WeakMap()];
   /** How surely what an entry stands behind may keep it from being done. */
   const hinders = ({ text, file, rows }) => {
     const kind = kindOf(text);
@@ -161,10 +162,10 @@ function lostOver(states, { leadsTo, walk }, { doneBy, doneIn, standsAt }, { hei
     return held(kinds, `${file}\n${text}`, () => {
       const tokens = tokensOf(text);
       if (/[({]$/.test(text)) return MAY;
-      const called = walk('', file, [{ ...saidIn(tokens), said: tokens, gives: NONE, waits: NONE, key: text }]).filter(({ far }) => !far);
-      if (called.some(({ step }) => endsTest(step.said))) return SURE;
+      const called = walk('', file, [{ ...saidIn(tokens), said: tokens, gives: NONE, waits: NONE, key: text }], null, undefined, true).filter(({ far }) => !far);
+      if (called.some(({ step }) => held(endings, step, () => endsTest(step.said)))) return SURE;
       const isGiven = (by) => (name) => ownAt('', by).has(name) || takesAt('', by).has(name);
-      return Math.max(skipsBy(tokens, isGiven(file)), ...called.map((one) => Math.min(MAY, skipsBy(one.step.said, isGiven(one.file)))));
+      return Math.max(skipsBy(tokens, isGiven(file)), ...called.map((one) => held(skippings, one.step, () => Math.min(MAY, skipsBy(one.step.said, isGiven(one.file))))));
     });
   };
   /** Whether a function by `name` of `file` is given another way further down in it than it was in a state: that is not what it says. */
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-may.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-may.cjs
index 6c125eb..d406b9a 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-may.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-may.cjs
@@ -14,6 +14,7 @@ const { held, wordsOf } = require('./run-test-states.cjs');
 const { NAME, WORD, looksIn, pairsOf } = require('./run-test-tokens.cjs');
 
 const NONE = [];
+const [handed, texted] = [new WeakMap(), new WeakMap()];
 /** The names that a step says and that have no one value in its test. */
 const openIn = (step) => {
   const [tokens, said] = [meanOf(step), new Set(step.said)];
@@ -21,13 +22,13 @@ const openIn = (step) => {
   return [...new Set(tokens.filter((token, at) => NAME.test(token) && !WORD.test(token) && !looks.has(at) && !labels(tokens, at) && said.has(token)))];
 };
 /** The names that a step hands to a call, and not what it calls or calls that on: `desk.row(one).first()` hands on `one`. */
-const handsIn = (step) => {
+const handsIn = (step) => held(handed, step, () => {
   const tokens = meanOf(step);
   const [pairs, inner] = [pairsOf(tokens), new Set()];
   const looks = looksIn(tokens, pairs);
   for (const [at, to] of pairs) if (to > at && !(tokens[at] === '(' && looks.has(at - 1))) for (let each = at + 1; each < to; each += 1) inner.add(each);
   return new Set(tokens.filter((token, at) => inner.has(at) || !(tokens[at + 1] === '.' || (tokens[at + 1] === '(' && tokens[at - 1] === '.'))));
-};
+});
 /** The tokens of a step with each text that is written in parts, `'Sa' + 've'`, as one. */
 const joined = (tokens) => {
   const found = [];
@@ -38,7 +39,7 @@ const joined = (tokens) => {
   return found;
 };
 /** The texts and numbers of a step, also by what its names mean. */
-const textsIn = (step) => [...new Set([step.said || NONE, meanOf(step)].flatMap((tokens) => [...tokens, ...joined(tokens)].filter((token) => /^(?:['`\d]|\/.)/.test(token))))];
+const textsIn = (step) => held(texted, step, () => [...new Set([step.said || NONE, meanOf(step)].flatMap((tokens) => [...tokens, ...joined(tokens)].filter((token) => /^(?:['`\d]|\/.)/.test(token))))]);
 /** A word that stands in most texts, and a value that most checks have. */
 const [FILLER, COMMON] = [/^(?:the|and|for|der|die|das|und|les|des|los|las|una)$/, /^(?:[01]|'')$/];
 /** What a text says beside the holes in it, `all` its words and numbers, and those that tell it from another, `own`: none is short, or stands in most, where it has another. */
@@ -72,12 +73,14 @@ function isLike(lost, there, common) {
 
 /** Tells it by what the running tests drive: `sayers` gives the steps they surely do by a name, `shared` tells whether more than one calls it as often as it did, and `apart` which signs none of them says with such a name. */
 function mayOver({ shared, apart, sayers }) {
-  const drives = new Map();
+  const [drives, frees, hidden] = [new Map(), new WeakMap(), new WeakMap()];
   /** The texts that the running tests surely hand to the call `name`, and the words in those. */
   const drivenBy = (name) => held(drives, name, () => {
     const texts = new Set(sayers(name).flatMap(textsIn));
     return { texts, words: new Set([...texts].flatMap((text) => spokenIn(text).own)) };
   });
+  /** Whether what stands under the skip hands on a name that shows no value and that no running test gives such a call. */
+  const isFree = (each) => held(frees, each, () => apart(each.step, each.open.filter((open) => handsIn(each.step).has(open)), shared).length > 0);
   /**
    * Gives whether a step under the skip that says `name`, a call which many tests drive, may be the lost `step`: by a text like one of that which no
    * running test hands to the call, or like each where those hand it all of them, or by a name that none of those gives it, as `reverse` in what works a text out.
@@ -86,14 +89,14 @@ function mayOver({ shared, apart, sayers }) {
     const [mine, { texts, words }] = [textsIn(step), drivenBy(name)];
     const own = mine.filter((text) => !texts.has(text) && !COMMON.test(text));
     const like = (some) => (text) => some.some((other) => isLike(text, other, words));
-    return (each) => apart(each.step, each.open.filter((open) => handsIn(each.step).has(open)), shared).length > 0
+    return (each) => isFree(each)
       || (own.length > 0 ? own.some(like(textsIn(each.step).filter((text) => !texts.has(text)))) : mine.every(like(textsIn(each.step))));
   };
   /** The names whose values do not show that a step under the skip says and no running test does beside a name of it: no field is one. */
-  const hiddenBy = (each) => {
+  const hiddenBy = (each) => held(hidden, each, () => {
     const known = (name) => held(drives, `with ${name}`, () => new Set(sayers(name).flatMap((one) => namesOf(meanOf(one)))));
     return each.hides.filter((name) => !wordsOf(each.step).some((word) => known(word).has(name)));
-  };
+  });
   return { mayBe, hiddenBy };
 }
 
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-often.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-often.cjs
index 42707a1..7d3ea9b 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-often.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-often.cjs
@@ -12,8 +12,10 @@
  * Node builtins only: the scripts run inside projects with no node_modules.
  */
 
+const { createHash } = require('node:crypto');
+
 const { UNSURE, bareOf } = require('./run-test-steps.cjs');
-const { held } = require('./run-test-states.cjs');
+const { groupBy, held } = require('./run-test-states.cjs');
 const { NAME, WORD, codeOf, namesIn, pairsOf, wordsIn } = require('./run-test-tokens.cjs');
 
 /** What may run a call more than once, or no time at all. */
@@ -117,7 +119,7 @@ const readingOf = (text) => held(readings, text, () => {
   return { names: namesIn(gives.length > 0 ? code : headOf(code.split(' ')).join(' ')), gives, makes, takes: TAKES.test(text), taken: changed && takes };
 });
 
-const [sets, joins, asks, givers, askers, tables, conditions, listers, spots, sayers, namers] = Array.from({ length: 11 }, () => new WeakMap());
+const [sets, joins, asks, givers, askers, tables, conditions, listers, spots, sayers, namers, kinds, leads, turns, hushed] = Array.from({ length: 15 }, () => new WeakMap());
 /** The texts of a list, to look one up in: a long test asks it of each of its steps. */
 const setOf = (texts) => held(sets, texts, () => new Set(texts));
 /** Whether each of the list `some` is in the list `all`. */
@@ -218,7 +220,21 @@ function bodyOf({ key }) {
 const lessens = (step, some) => /(?:^| )(?:splice|pop|shift|clear|delete|reset)(?: |$)/.test(step.key) || [...bodyOf(step).matchAll(/([\w$]+)(?: \])? = /g)].some(([, name]) => name === 'length' || some.has(name));
 
 /** Whether a step says nothing of a call that fails, `clicks(shop).catch(later)`. */
-const hushes = ({ said }) => said.some((token, at) => /^(?:catch|allSettled|any|race)$/.test(token) && said[at - 1] === '.');
+const hushes = (step) => held(hushed, step, () => step.said.some((token, at) => /^(?:catch|allSettled|any|race)$/.test(token) && step.said[at - 1] === '.'));
+/** For each of the tokens `said` whether one before it makes it `unsure`, and whether one runs it more than once, or no time at all, `loops`: what stands in quotes does neither. */
+const turnsIn = (said) => held(turns, said, () => {
+  const found = { unsure: [], loops: [] };
+  let [unsure, loops] = [false, false];
+  for (const token of said) {
+    found.unsure.push(unsure);
+    found.loops.push(loops);
+    unsure ||= UNSURE.has(token) || token === 'break';
+    loops ||= token[0] !== '\'' && LOOP.test(token);
+  }
+  return found;
+});
+/** The `tokens` as one text, or as a digest of it where that is long: a file of data is one step, and it is kept for each name in it. */
+const leadBy = (tokens) => held(leads, tokens, () => ((text) => (text.length > 200 ? createHash('sha256').update(text).digest('base64') : text))(tokens.join(' ')));
 
 /** Those of the steps that say a word, also in quotes, by each. */
 const sayersAmong = (steps) => held(sayers, steps, () => {
@@ -232,9 +248,11 @@ function placesOf(steps, name, call) {
     const calls = step.calls.filter((each) => each.name === name).map(({ at }) => at);
     const found = call ? calls : step.said.flatMap((token, at) => ((token === name || token === `'${name}'`) && !calls.includes(at) ? [at] : []));
     return found.map((at) => {
-      const before = at === undefined ? null : bareOf(step.said.slice(0, at));
+      if (at === undefined) return { step, loops: false, lead: null, unsure: true };
+      const before = bareOf(step.said.slice(0, at));
+      const { unsure, loops } = turnsIn(step.said);
       // A list by its name is another where that is given another.
-      return { step, loops: before !== null && LOOP.test(before.join(' ')), lead: before && (step.mean ? step.mean(before) : before).join(' '), unsure: before === null || step.said[at + 1] === '?.' || before.some((token) => UNSURE.has(token) || token === 'break') };
+      return { step, loops: loops[at], lead: leadBy(step.mean ? step.mean(before) : before), unsure: unsure[at] || step.said[at + 1] === '?.' };
     });
   }));
 }
@@ -242,6 +260,11 @@ function placesOf(steps, name, call) {
 /** Whether what a step waits for stands around it, and may run it more than once, or no time at all. */
 const loops = (text) => LOOP.test(text) && (!GIVES.test(text) || text.endsWith('{'));
 
+/** All of a place that tells whether it may stand for another one, or another for it, as one text. */
+const kindOf = (place) => held(kinds, place, () => JSON.stringify([place.lead, textOf(place.step.waits), place.unsure, place.loops, hushes(place.step), askedIn(place.step)]));
+/** What a place says before the name with all that it waits for, as one text. */
+const standOf = ({ lead, step }) => JSON.stringify([lead, textOf(step.waits)]);
+
 /** Whether the steps `now` say `name` as often as `then` did, `call` as in `placesOf`, and `still` as in `noMore`. */
 function asOften(then, now, name, call, still = () => null) {
   /** Whether what is said at `place` runs at least as surely, and as often, as it did at `was`. */
@@ -251,18 +274,26 @@ function asOften(then, now, name, call, still = () => null) {
     if ((hushes(place.step) && !hushes(was.step)) || !noMore(to, from, still, askedIn(place.step)) || !from.every((text) => !loops(text) || setOf(to).has(text))) return false;
     return place.lead !== null && ((!place.unsure && was.lead !== null && !was.loops) || (place.lead === was.lead && place.unsure === was.unsure));
   };
-  const left = placesOf(now, name, call);
-  let open = placesOf(then, name, call);
-  // First what stands where it stood, then what is most like it.
-  const same = (place, was) => place.lead === was.lead;
-  for (const near of [(place, was) => same(place, was) && textOf(place.step.waits) === textOf(was.step.waits), same, () => true]) {
-    open = open.filter((was) => {
-      const at = left.findIndex((place) => near(place, was) && standsFor(place, was));
-      if (at >= 0) left.splice(at, 1);
-      return at < 0;
-    });
-  }
-  return open.length === 0;
+  // A helper that says a name for each row of a table says it a hundred thousand times, in a few kinds of places: those are held against each other, and not each place against all.
+  const [byKind, told] = [new Map(), new Map()];
+  placesOf(now, name, call).forEach((place, at) => held(byKind, kindOf(place), () => ({ place, at: [], next: 0 })).at.push(at));
+  const all = [...byKind.values()];
+  const [byStand, byLead] = [groupBy(all, ({ place }) => standOf(place)), groupBy(all, ({ place }) => place.lead)];
+  /** Takes the first place that is left of those of `some` kinds that stand for `was`. */
+  const take = (was, some = []) => {
+    let first = null;
+    for (const one of some) {
+      if (one.next === one.at.length || (first !== null && first.at[first.next] < one.at[one.next])) continue;
+      if (held(held(told, one, () => new Map()), kindOf(was), () => standsFor(one.place, was))) first = one;
+    }
+    if (first !== null) first.next += 1;
+    return first !== null;
+  };
+  // First what stands where it stood, then what is most like it, and then any: there the first that finds none tells it.
+  return placesOf(then, name, call)
+    .filter((was) => !take(was, byStand.get(standOf(was))))
+    .filter((was) => !take(was, byLead.get(was.lead)))
+    .every((was) => take(was, all));
 }
 
 /** The names a step says for sure, whether it does all of it or not: those before a condition or a function in it. */
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-signs.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-signs.cjs
index 18e9d22..95f738e 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-signs.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-signs.cjs
@@ -19,7 +19,7 @@ const VALUE = /^(?:['`\d]|\/.|(?:true|false|null|undefined)$)/;
 /** A sign that is no value and no name: `await`, and how a value is looked at, `. toBe`. */
 const MANNER = /^(?:await$|\. )/;
 
-const [signs, meant, places, labels, tolds, owns, fars, handed, given, solids] = [new WeakMap(), new WeakMap(), new WeakMap(), new Map(), ...Array.from({ length: 6 }, () => new WeakMap())];
+const [signs, meant, places, labels, tolds, owns, fars, handed, given, solids, counts] = [new WeakMap(), new WeakMap(), new WeakMap(), new Map(), ...Array.from({ length: 7 }, () => new WeakMap())];
 /** The names that the text of a step or of what stands around it makes for itself, in a loop or as what a function is given. */
 const labelsIn = (text) => held(labels, text, () => [...text.matchAll(/(?:const|let|var) ([^=]*?) (?:=|of|in) |\(([^()]*)\) (?::[^=]*)?=>|([\w$]+) =>|function (?:[\w$]+ )?\(([^()]*)\)/g)].flatMap((found) => wordsIn(found.slice(1).join(' '))));
 /** The tokens of a step, each name with one value as that. */
@@ -109,8 +109,12 @@ const ownOf = (said) => held(owns, said, () => {
   const left = besides(said.step, said.made);
   return left === null ? signsOf(said.step) : signsIn(said.step, left);
 });
-/** The `words` and the `signs` of a list of steps: many a lost step is held against each. */
-const farOf = (steps) => held(fars, steps, () => ({ words: new Set(steps.flatMap((one) => [...saysOf(one)])), signs: new Set(steps.flatMap((one) => [...signsOf(one)])) }));
+/** The `words` and the `signs` of a list of steps, each when it is first asked for: many a lost step is held against each, and of what no running test does the words are never asked. */
+const farOf = (steps) => held(fars, steps, () => {
+  const kept = new Map();
+  const all = (what, saidBy) => held(kept, what, () => { const some = new Set(); for (const step of steps) for (const one of saidBy(step)) some.add(one); return some; });
+  return { get words() { return all('words', saysOf); }, get signs() { return all('signs', signsOf); } };
+});
 /** Whether a list of steps says one of `some` signs. */
 const saysOne = (steps, some) => some.some((sign) => farOf(steps).signs.has(sign));
 
@@ -181,13 +185,12 @@ const handsOf = (step, went, alone, fresh) => ({ name, file, calls }) => {
  * Those of the signs `went` of the lost `step` that what is `said` under a skip (run-test-under.cjs) tells of it, itself or by what it runs, `far`,
  * or null where it tells nothing. A sign counts there that it says itself, or that is one of `left` and that what only it runs says, `near`.
  */
-function toldIn(step, went, said, { near, far }, left) {
+function toldIn(step, went, said, parts, left) {
   const own = ownOf(said);
-  const some = went.filter((sign) => own.has(sign) || (farOf(near).signs.has(sign) && left().includes(sign)));
+  const some = went.filter((sign) => own.has(sign) || (parts.some(({ near }) => farOf(near).signs.has(sign)) && left().includes(sign)));
   if (some.length === 0) return null;
-  const all = farOf(far);
-  const more = (sign) => signsOf(said.step).has(sign) || all.signs.has(sign);
-  const words = { has: (word) => saysOf(said.step).has(word) || all.words.has(word) };
+  const more = (sign) => signsOf(said.step).has(sign) || parts.some(({ far }) => farOf(far).signs.has(sign));
+  const words = { has: (word) => saysOf(said.step).has(word) || parts.some(({ far }) => farOf(far).words.has(word)) };
   return [toldBy(step), ...handedBy(step)].some((told) => tellsBy({ step, went, told }, said, { some, words, more, itself: true })) ? some : null;
 }
 /** Whether `toldIn` may tell anything of `step`, whichever of its signs went: how a value was looked at tells more where no value did. */
@@ -200,9 +203,32 @@ const everIn = (step, said, far) => [() => true, (sign) => !VALUE.test(sign)].so
  * the step, and fewer values. Null where it may not.
  */
 function hiddenIn(step, went, each, open) {
-  const [gone, [mine, theirs]] = [went.filter((sign) => VALUE.test(sign)), [step, each].map((one) => [...signsOf(one)].filter((sign) => VALUE.test(sign)).length)];
+  if (open.length === 0) return null;
+  const [gone, [mine, theirs]] = [went.filter((sign) => VALUE.test(sign)), [step, each].map((one) => held(counts, one, () => [...signsOf(one)].filter((sign) => VALUE.test(sign)).length))];
   const [{ names, by }, words] = [toldBy(step), saysOf(each)];
-  return gone.length > 0 && theirs < mine && open.length > 0 && names[by]((name) => words.has(name)) ? gone : null;
+  return gone.length > 0 && theirs < mine && names[by]((name) => words.has(name)) ? gone : null;
+}
+/**
+ * Gives of a list of what is said under a skip those of which `toldIn` or `hiddenIn` may tell anything, by a step and the signs `went` of it, in the order of
+ * the list: one that says such a sign itself or that runs what only it runs and says one, or one that says a name of the step beside a name whose value does
+ * not show, by `hiddenBy`. There is much of it, and each lost step asks a few times.
+ */
+function tellingIn(some, hiddenBy) {
+  const [own, runs, words, open, ran] = [new Map(), new Map(), new Map(), [], new Map()];
+  some.forEach((each, at) => {
+    for (const sign of ownOf(each)) held(own, sign, () => []).push(at);
+    for (const { near } of each.far()) held(runs, near, () => []).push(at);
+    if (hiddenBy(each).length === 0) return;
+    open.push(at);
+    for (const word of saysOf(each.step)) held(words, word, () => []).push(at);
+  });
+  const ranBy = (sign) => held(ran, sign, () => [...runs].filter(([near]) => farOf(near).signs.has(sign)).map(([, all]) => all));
+  return (step, went) => {
+    const { names } = toldBy(step);
+    const hides = went.some((sign) => VALUE.test(sign)) ? (names.length === 0 ? [open] : names.map((name) => words.get(name) || [])) : [];
+    const found = new Set([...went.flatMap((sign) => [own.get(sign) || [], ...ranBy(sign)]), ...hides].flat());
+    return [...found].sort((one, two) => one - two).map((at) => some[at]);
+  };
 }
 /**
  * Those of the signs `went` of `step`, one of the steps `then`, that no running test hands to a function which says them: neither what is
@@ -218,4 +244,4 @@ function unhanded(step, went, { then, now, more }, surely) {
   }));
 }
 
-module.exports = { callsIn, everIn, handsOf, hiddenIn, labelsIn, meanOf, saysAs, saysOne, signsOf, tellsOf, toldIn, unhanded, wentOf };
+module.exports = { callsIn, everIn, handsOf, hiddenIn, labelsIn, meanOf, saysAs, saysOne, signsOf, tellingIn, tellsOf, toldIn, unhanded, wentOf };
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-states.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-states.cjs
index 694d244..eab416b 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-states.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-states.cjs
@@ -101,14 +101,25 @@ function madeOf(read, parts) {
 
 /** A path without the ending of a file that code or data stands in. */
 const endless = (file) => file.replace(/\.(?:[cm]?[jt]sx?|svelte|vue|astro|json)$/, '');
+const bareName = (file) => path.posix.basename(file).replace(/\.\w+$/, '');
+/** The files of a list by the last name of each, without its ending, read once for that list: a path is looked for among those of its name, not among all. */
+const shelves = new WeakMap();
+const shelfOf = (some) => held(shelves, some, () => {
+  const by = new Map();
+  some.forEach((file, at) => { for (const name of new Set([path.posix.basename(endless(file)), bareName(file)])) held(by, name, () => []).push(at); });
+  return by;
+});
+/** Those of a list that go by one of `names`, in the order of that list. */
+const byName = (some, ...names) => [...new Set([...new Set(names)].flatMap((name) => shelfOf(some).get(name) || []))].sort((a, b) => a - b).map((at) => some[at]);
 /** The files among `some` that stand at the path which `spec` names in the file `by`, or at the end of one where it begins with a name for a folder, `$lib/cart`: that very file, or else one with another ending, or the index of that folder. */
 function filesAt(some, spec, by) {
   const near = /^\.{1,2}(?:\/|$)/.test(spec);
   if (!near && !/^[@~#$]\w*\//.test(spec)) return [];
   const is = (file, named) => (near ? file === named : `/${file}`.endsWith(`/${named}`));
   for (const named of near ? [path.posix.join(path.posix.dirname(by), spec)] : [spec.slice(1), spec.replace(/^[^/]*\//, '')]) {
-    for (const same of [(file) => is(file, named), (file) => is(endless(file), endless(named)), (file) => path.posix.basename(endless(file)) === 'index' && is(path.posix.dirname(file), named)]) {
-      const there = some.filter(same);
+    const last = path.posix.basename(endless(named));
+    for (const [name, same] of [[last, (file) => is(file, named)], [last, (file) => is(endless(file), endless(named))], ['index', (file) => path.posix.basename(endless(file)) === 'index' && is(path.posix.dirname(file), named)]]) {
+      const there = byName(some, name).filter(same);
       if (there.length > 0) return there;
     }
   }
@@ -119,10 +130,9 @@ function filesAt(some, spec, by) {
 function filesOf(some, spec, by) {
   const there = filesAt(some, spec, by);
   if (there.length > 0) return there;
-  const bare = (file) => path.posix.basename(file).replace(/\.\w+$/, '');
   const last = path.posix.basename(path.posix.join(path.posix.dirname(by), spec)).replace(/^[@~#]/, '');
-  const names = [last, bare(last)];
-  return some.filter((file) => names.includes(bare(file)) || (bare(file) === 'index' && file.split('/').some((folder) => names.includes(folder))));
+  const names = [last, last.replace(/\.\w+$/, '')];
+  return byName(some, ...names, 'index').filter((file) => names.includes(bareName(file)) || (bareName(file) === 'index' && file.split('/').some((folder) => names.includes(folder))));
 }
 
 /** The paths in what a `package.json` says that it hands on under a path of it, `''` for itself: one, each under a condition, or `./src/*.js` for any. */
@@ -141,7 +151,6 @@ const handedOn = (said, rest) => {
 const HELPS = /(?:^|[/._-])(?:tests?|specs?|e2e|setup|support|helpers?|fixtures?|mocks?|stubs?|fakes?|harness)(?=[/._A-Z-]|$)|(?:Tests?|Specs?|Helpers?|Fixtures?|Mocks?|Stubs?|Fakes?|Harness)(?=[/._A-Z-]|$)/;
 /** Where git looks for what the files of a tree take of each other: in those that `holdsTests` knows by their ending. */
 const SCRIPTS = ['js', 'cjs', 'mjs', 'jsx', 'ts', 'cts', 'mts', 'tsx', 'svelte', 'vue', 'astro'].map((end) => `:(icase)*.${end}`);
-const bareName = (file) => path.posix.basename(file).replace(/\.\w+$/, '');
 
 /** Reads the states of an item's tree through `git` and `at` of `codeOver` (run-test-changes.cjs): `files` are those the item changed, `every` the test files among them. */
 function statesOver({ at, git, files, every }) {
@@ -254,11 +263,14 @@ function statesOver({ at, git, files, every }) {
       const [place, ...said] = line.split('\0');
       if (said.length === 1) held(rows, place, () => []).push(said[0]);
     }
+    // A name cut out of what git gave would keep all of that with it, so each goes by the name it was asked by.
+    const given = new Map([...some, ...revs].map((name) => [name, name]));
+    const nameOf = (cut) => given.get(cut) ?? Buffer.from(cut).toString();
     for (const [place, said] of rows) {
       const [at, text] = [place.indexOf(':'), `${said.join('\n')}\n`];
       // What a commit holds stays so, and what the tree does not.
-      if (revs.length === 0) texts.set(`:${place}`, text);
-      else keepBlob(git, place.slice(0, at), place.slice(at + 1), text);
+      if (revs.length === 0) texts.set(`:${nameOf(place)}`, text);
+      else keepBlob(git, nameOf(place.slice(0, at)), nameOf(place.slice(at + 1)), text);
     }
   };
   // A text that many states hold is read once.
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-under.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-under.cjs
index 80c14e0..a986b21 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-under.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-under.cjs
@@ -25,7 +25,7 @@ const { doneOver } = require('./run-test-done.cjs');
 const { bare, lostOver, mayBeSaid, mayMean, placeIn } = require('./run-test-lost.cjs');
 const { mayOver, openIn } = require('./run-test-may.cjs');
 const { isDone } = require('./run-test-often.cjs');
-const { everIn, hiddenIn, meanOf, signsOf, toldIn } = require('./run-test-signs.cjs');
+const { everIn, hiddenIn, meanOf, signsOf, tellingIn, toldIn } = require('./run-test-signs.cjs');
 const { groupBy, held, heldIn, idles, opens, saidBy, stepsOf, wordsOf } = require('./run-test-states.cjs');
 const { weigh } = require('./run-test-steps.cjs');
 const { saidIn, tokensIn } = require('./run-test-tokens.cjs');
@@ -51,13 +51,16 @@ const SKIP = /(?:^| )(?:skip|fixme|todo|skipIf|runIf)(?: |$)/;
 const saysIt = (each, was) => each.full === was.full || each.words.some((text) => was.words.some((form) => placeIn(text, form) >= 0));
 /** What a text says before what it gives a call. */
 const callOf = (text) => text.split(' ( ', 1)[0];
+/** The `tokens` with one word for each text that has a hole in it: what that says does not show. */
+const holesIn = (tokens) => tokens.map((token) => (/^`.*\$\{/.test(token) ? 'text' : token));
+/** The same as `isOpen` below reads it: two texts of which these differ are never of one step to that. */
+const headOf = (text) => callOf(text.includes('`') ? holesIn(tokensOf(text)).join(' ') : text);
 /**
  * Whether the text `open` may be that of a step that says `form`, by a name of which no value shows: `click(page, what)` of `click(page, 'Lines')`, where it
  * `isGiven` each value that `open` does not say.
  */
 const isOpen = (open, form, isGiven = () => true) => {
-  // What a text with a hole in it says does not show.
-  const [some, all] = [open, form].map((text) => tokensOf(text).map((token) => (/^`.*\$\{/.test(token) ? 'text' : token)));
+  const [some, all] = [open, form].map((text) => holesIn(tokensOf(text)));
   const [few, more] = [some, all].map((tokens) => tokens.filter((token) => LITERAL.test(token)));
   return few.length < more.length && few.every((token) => more.includes(token)) && more.every((token) => few.includes(token) || isGiven(token)) && mayMean(some, all);
 };
@@ -88,11 +91,11 @@ function alikeOver(states) {
  * which hand each place to `tell`. `shared` tells whether more than one test calls a name as often as it did, and `apart` which signs none of those
  * says with such a name.
  */
-function underOver(states, { walk, valuesOf }, { callsIn, doneIn, paramsAt, lineOf }, { hinders, isDoneNow }, { shared, apart, sayers }, now, bases) {
+function underOver(states, { walk, partsOf, valuesOf }, { callsIn, doneIn, paramsAt, lineOf }, { hinders, isDoneNow }, { shared, apart, sayers }, now, bases) {
   const { load, fileAt, takesAt } = states;
   const { mayBe, hiddenBy } = mayOver({ shared, apart, sayers });
   const [home] = now;
-  const [ways, numbers, texts] = [new Map(), new Map(), new Map()];
+  const [ways, numbers, texts, lists] = [new Map(), new Map(), new Map(), new Map()];
   /** The steps of each test at a place, with what stands around it, and those that a group there does by itself. */
   const heldAt = ({ state, file, ranges }) => {
     const { read, tests, parts } = fileAt(state, file);
@@ -128,7 +131,7 @@ function underOver(states, { walk, valuesOf }, { callsIn, doneIn, paramsAt, line
    * `place`, whether it surely is done, `done`, what it runs, `far`, and `near`, what no running test does, and `same`, what tells it from a step that is not the
    * same. `made` tells of a call by its text whether a running test makes it, and `ran` holds the functions, by their file and name, that those surely run.
    */
-  const saidAt = (made, ran = new Set()) => (at) => {
+  const saidAt = (made, ran = new Set(), split = new Map()) => (at) => {
     const { state, file } = at;
     const isAlone = ({ step, file: by, name }) => !(ran.has(`${by}\n${name}`) && isDone(step));
     const entry = (step, by, does, beside, around = NONE) => {
@@ -144,8 +147,11 @@ function underOver(states, { walk, valuesOf }, { callsIn, doneIn, paramsAt, line
       const names = new Set([...step.calls.filter(({ text }) => text === null || !does(text)).map(({ name }) => name), ...wider.names]);
       let all = null;
       const far = () => {
-        const found = all ? NONE : walk(state, by, [step], does);
-        all ??= { far: found.map((one) => one.step), near: found.filter(isAlone).map((one) => one.step) };
+        all ??= partsOf(state, by, step, does, walk).map((part) => held(split, part, () => {
+          // What a part runs is one list for all that ask, and so is what no running test does of it where that is all of it.
+          const [far, alone] = [held(lists, part, () => part.map((one) => one.step)), part.filter(isAlone)];
+          return { far, near: alone.length === far.length ? far : alone.map((one) => one.step) };
+        }));
         return all;
       };
       const hides = namesOf(meanOf(step)).filter((name) => open.includes(name) || !step.said.includes(name));
@@ -167,14 +173,15 @@ function underOver(states, { walk, valuesOf }, { callsIn, doneIn, paramsAt, line
   };
   /**
    * Those that `tells` of a lost step, by the signs of it that it gives, for which a base has none that tells as much: each stands for one,
-   * and one that may not be done for none that surely is.
+   * and one that may not be done for none that surely is. `among` gives those of a list that may tell anything, in its order.
    */
-  const leftOf = (sides, tells, standsFor = (other, each) => other.done || !each.done) => {
+  const leftOf = (sides, tells, standsFor = (other, each) => other.done || !each.done, among = (some) => some) => {
     const telling = (some) => some.map((each) => ({ each, by: tells(each) })).filter(({ by }) => by !== null).sort((one, two) => two.by.length - one.by.length);
-    return sides.flatMap(({ here, theirs }) => {
+    return sides.flatMap((side) => {
+      const here = among(side.here);
       weigh(load, here.length);
       const found = telling(here);
-      const free = found.length > 0 ? telling(theirs).reverse() : NONE;
+      const free = found.length > 0 ? telling(among(side.theirs)).reverse() : NONE;
       return found.filter(({ each, by }) => {
         const at = free.findIndex((other) => standsFor(other.each, each) && by.every((sign) => other.by.includes(sign)));
         if (at >= 0) free.splice(at, 1);
@@ -182,7 +189,30 @@ function underOver(states, { walk, valuesOf }, { callsIn, doneIn, paramsAt, line
       }).map(({ each }) => each);
     });
   };
-  const [all, asked, sayings, called] = [new Map(), new Map(), new Map(), new Map()];
+  const [all, asked, sayings, called, naming, tellings, heads, orders] = Array.from({ length: 8 }, () => new Map());
+  /** Those of a list that were `found`, each once and in its order. */
+  const inOrder = (some, found) => {
+    const at = held(orders, some, () => new Map(some.map((each, place) => [each, place])));
+    return [...new Set(found)].sort((one, two) => at.get(one) - at.get(two));
+  };
+  /** Those of a list of what is done there that may say the lost step `was`, and those that make a call as it does. */
+  const sayingOf = (some, was) => held(sayings, some, () => mayBeSaid(some))(was);
+  const callingAs = (some, was) => {
+    const by = held(heads, some, () => {
+      const all = new Map();
+      for (const each of some) for (const head of new Set(each.words.map(headOf))) held(all, head, () => []).push(each);
+      return all;
+    });
+    return was.words.flatMap((form) => by.get(headOf(form)) || NONE);
+  };
+  /** Those of a list of what is said there that say a name: each lost step asks for a few names, and there is much of it. */
+  const sayingIn = (some, name) => held(naming, some, () => {
+    const by = new Map();
+    for (const each of some) for (const one of each.names) held(by, one, () => []).push(each);
+    return by;
+  }).get(name) || NONE;
+  /** Those of such a list that may tell of the signs `went` of a lost step. */
+  const tellingOf = (some, step, went) => held(tellings, some, () => tellingIn(some, hiddenBy))(step, went);
   const sidesOf = (key, read, theirs = read) => held(all, key, () => {
     const here = now.flatMap(read);
     return bases.map((places) => besides(here, places.flatMap(theirs)));
@@ -191,8 +221,8 @@ function underOver(states, { walk, valuesOf }, { callsIn, doneIn, paramsAt, line
   const says = (was, anew = false) => held(held(all, `said ${anew}`, () => new Map()), was, () => {
     const sides = sidesOf(`done ${anew}`, (place) => doneAt(place), (place) => doneAt(place, anew ? '' : place.state));
     // Nearly no step has anything to do with what stands there.
-    if (!sides.some(({ here }) => held(sayings, here, () => mayBeSaid(here))(was).length > 0)) return NONE;
-    return leftOf(sides, (each) => (saysIt(each, was) ? NONE : null), (other, each) => other.by.every((text) => each.by.includes(text)));
+    if (!sides.some(({ here }) => sayingOf(here, was).length > 0)) return NONE;
+    return leftOf(sides, (each) => (saysIt(each, was) ? NONE : null), (other, each) => other.by.every((text) => each.by.includes(text)), (some) => inOrder(some, sayingOf(some, was)));
   });
   /**
    * What stands there and may be the lost step `was` that a list or a table gave its values: it says a name in the place of such a value, or a value where the
@@ -200,20 +230,20 @@ function underOver(states, { walk, valuesOf }, { callsIn, doneIn, paramsAt, line
    * but for that step itself in a loop of that function: its list may be another there.
    */
   const mayBeOf = (was, by, { surelyRun }) => held(held(all, `open ${by}`, () => new Map()), was, () => {
-    const heads = was.behind.all();
-    const [shown, hidden] = [heads.filter(({ rows }) => rows?.length > 0), heads.filter(({ text, rows }) => rows === null && turnsOf(text))];
+    const around = was.behind.all();
+    const [shown, hidden] = [around.filter(({ rows }) => rows?.length > 0), around.filter(({ text, rows }) => rows === null && turnsOf(text))];
     if (shown.length + hidden.length === 0) return NONE;
     const names = new Set(was.step.said.flatMap((token) => (/^`/.test(token) ? token.match(/[\w$]+/g) || NONE : [token])));
     const isBy = (lists) => lists.some(({ text }) => turnsOf(text)?.some((name) => names.has(name)));
     // By the name that the list gives it, or, in a function that is handed that, by a value of the list.
     const isGiven = (token) => isBy(shown) || shown.some(({ rows }) => rows.some((row) => [...row.values()].some((tokens) => tokens.includes(token))));
     const says = (text, form) => (shown.length > 0 && isOpen(text, form, isGiven)) || (hidden.length > 0 && isOpen(form, text) && !isDoneNow(by, text));
-    const isApart = ({ step, file, name }) => name === null || !surelyRun().has(`${file}\n${name}`) || (file === was.file && step.key === was.step.key && isBy(heads));
+    const isApart = ({ step, file, name }) => name === null || !surelyRun().has(`${file}\n${name}`) || (file === was.file && step.key === was.step.key && isBy(around));
     const sides = sidesOf('done false', doneAt);
     // Only what makes the same call may be it.
     const calls = (here) => held(called, here, () => new Set(here.flatMap(({ words }) => words.map(callOf))));
     if (!sides.some(({ here }) => was.words.some((form) => calls(here).has(callOf(form))))) return NONE;
-    return leftOf(sides, (each) => (each.words.some((text) => was.words.some((form) => says(text, form))) && isApart(each) ? NONE : null));
+    return leftOf(sides, (each) => (each.words.some((text) => was.words.some((form) => says(text, form))) && isApart(each) ? NONE : null), undefined, (some) => inOrder(some, callingAs(some, was)));
   });
   /** What a running test may make as well of what is said there: each call by its text, and each function that this runs. */
   const alikeAt = () => held(all, 'alike', () => {
@@ -239,24 +269,26 @@ function underOver(states, { walk, valuesOf }, { callsIn, doneIn, paramsAt, line
     const told = [...new Set([...step.calls.map(({ name }) => name), ...[...step.names].filter((name) => !known(step)(name))])];
     return held(held(asked, sides, () => new Map()), JSON.stringify([told, step.by, step.key, step.full, step.waits, step.head]), () => {
       const names = told.map((name) => [name, shared(name) ? mayBe(step, name) : () => true]);
-      return sides.some(({ here }) => here.some((each) => names.some(([name, may]) => each.names.has(name) && may(each)) || everIn(step, each, each.far()) || hiddenIn(step, [...signsOf(step)], each.step, hiddenBy(each))));
+      const signs = [...signsOf(step)];
+      return sides.some(({ here }) => names.some(([name, may]) => sayingIn(here, name).some(may))
+        || tellingOf(here, step, signs).some((each) => everIn(step, each, each.far()) || hiddenIn(step, signs, each.step, hiddenBy(each))));
     });
   };
   const like = ({ left, ...view }, tell) => {
     // Each place is told, so nothing is found that ends the asking.
-    const ask = (tells) => { leftOf(sidesBy(view), tells).forEach(tell); return null; };
+    const ask = (tells, among) => { leftOf(sidesBy(view), tells, undefined, among).forEach(tell); return null; };
     return {
       whereIs: () => null,
       named: (step, names) => {
         for (const name of names) {
           const may = step && shared(name) ? mayBe(step, name) : () => true;
-          ask((each) => (each.names.has(name) && may(each) ? NONE : null));
+          ask((each) => (may(each) ? NONE : null), (some) => sayingIn(some, name));
         }
         return null;
       },
       inPart: (step, some, more) => {
         const went = apart(step, some, shared);
-        return went.length === 0 ? null : ask((each) => toldIn(step, went, each, each.far(), () => left(step, went, more)) ?? hiddenIn(step, went, each.step, hiddenBy(each)));
+        return went.length === 0 ? null : ask((each) => toldIn(step, went, each, each.far(), () => left(step, went, more)) ?? hiddenIn(step, went, each.step, hiddenBy(each)), (some) => tellingOf(some, step, went));
       },
     };
   };
@@ -403,7 +435,7 @@ function weighOver(read, { near, seen, allRan, wholeOf, cameBack, comesBack, bac
         if (like.length === 0 || sure() < MAY) continue;
         // What runs one of them is no place of its own.
         const inner = new Set(like.map((found) => found.base));
-        like.filter((found) => !found.far().far.some((run) => run !== found.base && inner.has(run))).forEach(tellOf(by));
+        like.filter((found) => !found.far().some(({ far }) => far.some((run) => run !== found.base && inner.has(run)))).forEach(tellOf(by));
       }
     }
     const came = [];
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-went.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-went.cjs
index 94798f4..2df1a95 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-went.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-went.cjs
@@ -66,10 +66,10 @@ const textOf = (step) => held(texts, step, () => JSON.stringify([step.key, step.
  * `files`, those the item changed, `items`, the ids the proof is of, and `answers`, those that are given (run-test-answer.cjs), or none: with one, more
  * is judged.
  */
-function wentOver({ at, from, ran, git, files, items, answers }) {
+function wentOver({ at, from, ran, git, files, items, answers, helps }) {
   const [pasts, olds, kinds, homes, classes, crowds, views, heirs, lasts, fars, said, doers, surely, froms, wholes, dones, drives, mets, told, once, takens, texts, alls, led] = Array.from({ length: 24 }, () => new Map());
   const [kept, asked] = [new WeakMap(), new Set()];
-  const states = statesOver({ at, git, files, every: ran.every });
+  const states = { ...statesOver({ at, git, files, every: ran.every }), helps };
   const { load, readAll, readOver, filesBy, isProduct, textAt, fileAt, ownAt, takesAt, madeAt, testsAt, indexAt, saidAt } = states;
   if (answers?.isGiven) load.most = ANSWERED;
   const { stillAt, heldAt, turnedIn, anewAt, sourceAt, fromAnew } = stillOver(states, files);
```
