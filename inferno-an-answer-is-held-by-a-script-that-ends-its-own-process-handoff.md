# Handoff: an answer for a test put back is held by a script that ends its own process, and lets a step by that is switched off in its own test

Row 0gp, read at this branch's `650543ec`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Written at 03:42Z on 2026-12-31 and widened by points 6 and 7, last at 06:58Z, with what the first host measured until then.

**What this row asks: a diff on `650543ec` that is written and tried, with its tests.** The first host found points 1 to 3 on its item while 0gn was built, on the diff of 0gn as it was printed then, point 4 on `650543ec` with the rest of this diff, and point 5 by running the suite of `650543ec` on node 24.

## What is wrong

1. **What a script does only where it is started by itself counts as done by an import.** `hinders` (`S/run-test-lost.cjs`) asks the walk what a line before a step surely runs, and the walk gives it all that the taken files do by themselves (`aloneIn` in `S/run-test-walk.cjs`). In the first host `app.reset()` leads to `scripts/tester/package-windows.mjs:437` and `desktop-pointer-windows.mjs:340`: a `process.exit` under `if (startedAsCli(import.meta.url)) {`. So every line that starts the app reads as the end of the test. Where that line is written another way, or stands there once more, each step behind it that hangs on the app reads as surely gone.
2. **All callers of a step are climbed again for each place that is found.** `callsIn` (`S/run-test-done.cjs:472`) goes up from the step to what the test says itself, through up to 450,000 callers, each time `isVery` asks it.
3. **What an entry under the skip says is worked out again for each test.** `saidAt` (`S/run-test-under.cjs`) reads the values, the names and the text of each entry anew for each test whose running steps are others, though only `names`, `far` and `near` hang on that.
4. **What no running test hands on of a lost step is worked out for each place and each sign.** `inPart` in `S/run-test-under.cjs:281` asks `left(step, went, more)` anew each time, with the same three things: half of what is left of the loop on `650543ec`, by a profile of 25 s.
5. **On node 24 a small heap still ends the process without a word.** `S/run-test-limit.cjs` takes 3 times 16 MB of `heap_size_limit` for what is new. Node 24.14.1 keeps 3 times 64: with `--max-old-space-size=90` its limit is 282 MB, where node 20 says 138. So the guard counts on 234 MB for what stays, and node ends at 90. That holds for each heap under some 1.3 GB.
6. **With an answer, a step that is switched off in its own test is let by, and in one case nobody hears of it.** A running test keeps its title and gets `if (page.wide) await opensTheList(page);`, an early return before it, or a loop over nothing around it, and that step stands under the skip too.
   - Where three more running tests do the step, it is only told: `isKept` (`S/run-test-lost.cjs`) takes it for a step that is said another way.
   - Where the base's own skipped test says it already, nothing is told at all: `besides` (`S/run-test-under.cjs`) takes out what that test has, also where a running test lost it in this very item. That holds for a step that is taken out as well, and for one that the running test says with another value now. Of 898 made shapes with those rows in the base's own test, `9a4f7c39` holds 408 and with an answer nothing is told of any.
   - `9a4f7c39`, which takes no answer, holds each of these. So with an answer the check proves less than it does today, and this has to be in before the merge.
7. **The readers of the review get the places in one dispatch that nobody can hand on.** `readerLines` (`S/run-test-answer.cjs`) prints each place with ten test titles. On the item that is 734 lines and 734,108 signs, where a session is shown 30,000 of what a command prints. So the places that points 6 and the rows before it lean on are read by nobody there.

## Evidence

Item `rtc-the-answering-cases-are-repaired` of the first host, on its real commits, past the limit.

- **Point 1 is a false hold.** After 1,258 s and 172.9 million: `"t . wait ( 'settings-modal' , { element : true } )" of "TC-223 ..." stands under that very skip at integration/checklist.test.mjs:637`. TC-223 does that wait still, four times, by `setBackgroundWatch` and `openSettings`, with no condition. What changed is the line before it: `app.reset({ env: { GRYPE_DB_AUTO_UPDATE: 'true', SKOFT_CRA_SCANNER_DATABASE_WARM_UP_SECONDS: '2' } })` says `...witnessedWarmUp(2)` for the last of these now.
- A run that writes every line that would hold, and reads on, had ten of them at test 306 of 912: all of that one test, and all by those two scripts. No line of another kind.
- **Small files show it**, in the test of the diff: a `desk.cjs` whose `start` calls `boot` of `lane.cjs`, and in `lane.cjs` a `process.exit(1)` under `if (require.main === module) {`. Red at `650543ec` for all seven ways to say that.
- **Point 2 was the whole cost of the slow tests.** One test took five minutes, 96% of it in `callsIn`. With it turned round, 48 tests of the last loop took 87 s, where 24 took ten minutes. That was on the diff of 0gn, whose `callsIn` is the one of `650543ec`.
- **Point 5 is red at `650543ec` on node 24.14.1**, which the machines of the first host have, three of them read: one test of `S/run-item-proof-most.test.cjs` and one of `S/run-test-limit.test.cjs`, each a process that died with `Reached heap limit`. With 115 of 128 MB in use node 24 lives on, so nine tenths of what the flag sets is a good end there too.
- **Point 6 was found on the item's own mutes:** `openChecklist(t)` of TC-391 behind a condition, which eleven other calls of that file do, is free with an answer. Its place is one of 734 that are told, so a reader does not find it. In a small repository `9a4f7c39` holds that mute in each of the ways above, and `650543ec` lets it by.
- **Point 3** was 40 to 43% of what was left of a test, by two profiles of 20 s.

## How to fix

**The diff below.** With node 24.14.1 the 118 test files of this reading, its answers and `verify-item` were green on points 1 to 5. With points 6 and 7 all run again since 06:32Z on 2026-12-31, those of the review as well, and what they say comes in the pull request. Its reach in the rest of the suite was not tried.

- `isStarted` tells an `if` that holds only where its file is started by itself: `require.main === module`, `import.meta.main`, its own path beside another by `===`, or a call that is given `import.meta.url` alone, each also behind `&&`. A `||`, a `!` or an `else` there reads as before. The walk leaves such steps out only where `sure` is set, and only `hinders` asks that. A step behind such a line is told under `may` now, where something before it changed.
- `leadsOver` (`S/run-test-leads.cjs`) reads once, down from what the test says itself, which of that leads to each step. Held against the climb at 1,816 steps of real tests of the first host, 616 of them led to by more than one: 0 differ. It is a file of its own since `S/run-test-done.cjs` stands at 499 lines.
- `viewOf` keeps what an entry says by its step, its file, its place and what stands around it. Over five real test files of the first host the whole outcome was the same to the letter with and without points 2 and 3, 130 KB of it.
- `leftNow` keeps that for the one ask. `left` only reads, so no answer changes.
- `isShut` tells a step that the test in its place still says, in the same function, behind something new that surely keeps it from being done: a condition, `&&`, a ternary, an early return, a loop over nothing. A step that a test says itself is refused then, whoever else does it, and also where the base's own test says it there: `"..." of "sells" stands in that test behind something new that keeps it from running, and under that very skip at <file>:<line>`. A step of a helper is told first and not refused: on the item a case set-up reads its definitions for one case alone now, `if (name.includes('TC-064')) {`, and that is an honest change. What `98dec91b` is for stays: a step that a test says no more, and others do still, is told.
- A step that a running test surely lost and that the base's own test says under the skip is told by its place. Of the test put back itself that is no loss.
- What a running test says itself and only may do no more, with another value now or in other words, is told at the rows that the base's own test says itself as well (`ownOf`), but for a row that shows another value: `clicks('Ask')` was no `clicks('Send')` (`isAnother`). A step of a helper that may be lost, or that the helper does with one more value since (`isOther`), is told where the test put back says it itself. Of those 898 shapes the 426 that are held without an answer are all told with one.
- A place that surely stands for a lost step has `lost` in `may`, with the tests that surely lost it alone. Those stand first, in the proof and in both prints, in words of their own. On six of the real test files of the first host nothing is refused by point 6, and 92 places are told where it were 64, three of them `lost`.
- `S/run-answer-list.cjs` hands an answer to the readers. One whose lines have at most 5,000 signs stands in the dispatch as it did. A longer one goes whole into a file in the run's cache, as a long list of paths does, named by what it holds: each test once by a number, and each place with the numbers of all its tests. The dispatch gives the counts, the path as `answer-file`, the steps that are surely lost first, and then the tests told as gone, as far as there is room. The 734,108 signs of the item are 5,000 in the dispatch and a file of 110,000.
- `roomOf` takes what `--max-old-space-size` sets as it stands, on any node. With no such flag it takes three times 64 MB off the limit, which is 3% too careful on node 20. The largest heap that was filled with it had 2 GB: it ended with the word at 1,937 MB.

Its comments and names are yours to word.

## The tests, each red first

1. `S/run-test-started.test.cjs`: for each of the seven ways, a set-up with another value and one more set-up: free, and told under `may`. And eight that stay held: a condition of another kind, `!==`, `||`, `!`, the `else` of it, `import.meta.url.startsWith(...)`, `if (process.argv[1])`, and a function that ends the test by its own condition. The first two are red at `650543ec`, the others green.
2. `S/run-test-leads.test.cjs`: each step of the test that leads to one of a helper, by whatever way, helpers that call each other in a circle, and 300 steps asked one by one: each caller is read once.
3. The heap tests of `S/run-item-proof-most.test.cjs` and `S/run-test-limit.test.cjs` on node 20 and on node 24. They ask the node they run on for its limit now. Only node 24.14.1 was tried here.
4. `S/run-test-mutes-shared.test.cjs`, 25 tests: the step behind a condition on one line, a condition around it, an early return, a loop over nothing and `&&`, each with three running tests that do it, with the base's own test that says it, and with both: refused. Told, each in the forms its title says: the same step taken out, one that only may be lost, one of a helper that is switched off there, and one that a helper does with one more value. And four honest ways, as it was, in `test.step`, through a function of its file and behind the condition it stood behind before, stay free with nothing told. 20 of the 25 are red at `650543ec`.
5. `S/run-answer-list.test.cjs`: a short answer as it was, a long one by its file with each test and each place in it, and the dispatch within its room.
6. Three expectations of other tests are other places than before, by point 6: in `S/run-test-followed.test.cjs`, `S/run-test-lost-still.test.cjs` and `S/run-test-size-ways.test.cjs`. The answers on the made trees stay what they are at `650543ec`, `may` included.

**The seven mutes of row 0gi stay the condition**, each held with an answer given.

**Does any check run on less.** No step that runs is asked less, and point 6 asks more. Point 7 changes what is printed alone. A step behind a line that no import ever does is told under `may` where it was refused.

**What a host does until then.** The item waits. There is no way round it: the line is false, and an answer cannot say so.

## The diff, on `650543ec`

```diff
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-answer-list.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-answer-list.cjs
new file mode 100644
index 00000000..8dc17a3f
--- /dev/null
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-answer-list.cjs
@@ -0,0 +1,77 @@
+'use strict';
+
+/**
+ * How an answer for a test that is put back under the base's skip (run-test-answer.cjs) reaches the readers of the item's review.
+ *
+ * A short one stands in the dispatch whole. A long one would make that more than the session that hands it on can print, and then nobody reads it: on
+ * the first real item the places alone were 734,000 signs. So it goes whole into a file in the run's cache, outside the tree, as a long list of paths
+ * does (run-review-span.cjs). The dispatch says how much that holds and names first what is surely lost, and then the tests that are told as gone, as far
+ * as there is room. In the file each test is named once, by a number, and a place carries the numbers of all that may have lost its step.
+ *
+ * The file is named by what it holds: a reader who is still at it keeps the one it was given when a later proof has another.
+ */
+
+const crypto = require('node:crypto');
+const fs = require('node:fs');
+const path = require('node:path');
+
+const { mayLine, readerLines } = require('./run-test-answer.cjs');
+const { TOLD, goneLine, shown, titled } = require('./run-test-put-back.cjs');
+
+/** The most signs that the lines of one answer have in a dispatch: a review prints two, each with much beside it, and a session is shown 30,000 at once. */
+const ROOM = 5000;
+const GONE = 'Tests told as gone. Compare each with what stands now: what it did and nothing does any more is a finding';
+const LOST = 'Steps that a test named with them does no more, though another test does them still or the base\'s own skipped test says them there too. One that no running test does any more is a finding';
+const MAY = 'Steps that only may be one that the tests named with them lost. Where one is, and nothing does it any more, that is a finding';
+const many = (count, what) => `${count} ${what}${count === 1 ? '' : 's'}`;
+
+/** Numbers as `T1-T4 T9`. */
+function spansOf(numbers) {
+  const spans = [];
+  for (const each of [...new Set(numbers)].sort((one, two) => one - two)) {
+    if (spans.at(-1)?.[1] === each - 1) spans.at(-1)[1] = each;
+    else spans.push([each, each]);
+  }
+  return spans.map(([from, to]) => (from === to ? `T${from}` : `T${from}${to === from + 1 ? ' ' : '-'}T${to}`)).join(' ');
+}
+
+/** The whole of an answer as the text of its file. */
+function listOf({ file, answer: { test, because, gone, may = [] } }) {
+  const nameOf = (one) => `${one.file}: ${titled(one, Infinity)}`;
+  const names = [...new Set(may.flatMap(({ tests }) => tests.map(nameOf)))].sort();
+  const numbers = new Map(names.map((name, at) => [name, at + 1]));
+  const placed = (head, some) => {
+    const files = [...new Set(some.map(({ at }) => at.file))];
+    return some.length === 0 ? [] : ['', `${head}:`, ...files.flatMap((by) => [`${by}`, ...some.filter(({ at }) => at.file === by).map(({ at, step, tests }) => `  ${at.line}: ${shown(step)}, for ${spansOf(tests.map((one) => numbers.get(nameOf(one))))}`)])];
+  };
+  return `${[`The answer for ${shown(test, Infinity)} of ${file}: ${shown(because, Infinity)}`,
+    ...(gone.length === 0 ? [] : ['', `${GONE}:`, ...gone.map((one) => goneLine(one, Infinity))]),
+    ...(names.length === 0 ? [] : ['', 'The tests that a step below is told for, each by its number:', ...names.map((name, at) => `  T${at + 1} ${name}`)]),
+    ...placed(`${LOST}. Each by the file and the line where it stands under the skip now`, may.filter(({ lost }) => lost)),
+    ...placed(`${MAY}. Each by the file and the line where it stands under the skip now`, may.filter(({ lost }) => !lost))].join('\n')}\n`;
+}
+
+/** The lines that give a reader the answer of `entry`, of the `proof` in that file: all of it, or as much as there is room for and the file with the whole. */
+function handedLines(entry, proof) {
+  const lines = readerLines(entry, proof);
+  if (lines.join('\n').length <= ROOM) return lines;
+  const { answer: { because, gone, may = [] } } = entry;
+  const [text, dir] = [listOf(entry), path.join(path.dirname(proof), '..', '..', 'review-answers', path.basename(path.dirname(proof)))];
+  const file = path.join(dir, `${path.basename(proof, '.json')}-${crypto.createHash('sha256').update(text).digest('hex').slice(0, 12)}.txt`);
+  fs.mkdirSync(dir, { recursive: true });
+  fs.writeFileSync(file, text);
+  const lost = may.filter((one) => one.lost);
+  let room = ROOM;
+  const fitting = (some) => {
+    const at = some.findIndex((line) => (room -= line.length + 1) < 0);
+    if (at >= 0) room = 0;
+    return at < 0 ? some : some.slice(0, at);
+  };
+  const [first, then] = [fitting(lost.map((one) => `  ${mayLine(one, TOLD, 'each in the answer-file')}`)), fitting(gone.map((one) => `  ${goneLine(one)}`))];
+  const part = (head, some, all) => (some.length === 0 ? [] : [`    ${head}${some.length < all.length ? `. The first ${some.length} of ${all.length}` : ''}:`, ...some]);
+  return [`    not proven but answered: ${shown(because, Infinity)}. Read the whole answer-file below before the verdict: ${many(gone.length, 'test')} told as gone, ${many(lost.length, 'step')} surely lost by a test, ` +
+    `and ${many(may.length - lost.length, 'place')} where a step only may be a lost one, each with what makes it a finding`,
+  `    answer-file ${file}`, ...part(LOST, first, lost), ...part(GONE, then, gone)];
+}
+
+module.exports = { ROOM, handedLines };
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-answer-list.test.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-answer-list.test.cjs
new file mode 100644
index 00000000..6f452303
--- /dev/null
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-answer-list.test.cjs
@@ -0,0 +1,74 @@
+'use strict';
+
+// A long answer for a test put back reaches the readers of the item's review by a file (run-answer-list.cjs): the dispatch stays short enough to hand on,
+// names first what is surely lost, and says how much the file holds. The file holds each test and each place, and a short answer stands in the dispatch whole.
+
+const assert = require('node:assert/strict');
+const fs = require('node:fs');
+const os = require('node:os');
+const path = require('node:path');
+const test = require('node:test');
+
+const { ROOM, handedLines } = require('./run-answer-list.cjs');
+const { readerLines } = require('./run-test-answer.cjs');
+const { guardLines } = require('./run-test-changes.cjs');
+
+const [JS, HELP] = ['web/cart.test.js', 'web/helpers.js'];
+const cache = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'answer-list-')), 'item-proofs', 'alpha', 'a.json');
+const named = (at) => ({ file: at % 2 ? JS : 'web/till.test.js', title: `sells ${at}` });
+const placed = (line, tests, more) => ({ at: { file: HELP, line }, step: `waits ( ${line} )`, tests, ...more });
+const goneOf = (count) => Array.from({ length: count }, (_, at) => ({ file: JS, title: `counts ${at}`, line: at + 1, commit: 'b'.repeat(40), by: 'half', read: 'r' }));
+const entry = (gone, may, because = 'each was held against what stands now') => ({ file: JS, line: 3, text: "test.skip('the Dutch list', () => {", answer: { test: 'the Dutch list', because, read: 'r', gone, may } });
+/** The answer-file that lines name, or null. */
+const fileOf = (lines) => lines.map((line) => /^ {4}answer-file (.+)$/.exec(line)?.[1]).find(Boolean) ?? null;
+/** The tests that a file tells for the place at `line`, by its numbers. */
+function testsAt(text, line) {
+  const names = new Map([...text.matchAll(/^ {2}T(\d+) (.+)$/gm)].map(([, at, name]) => [Number(at), name]));
+  const [, spans] = new RegExp(`^ {2}${line}: .*, for (T[\\dT -]+)$`, 'm').exec(text);
+  return spans.split(' ').flatMap((span) => {
+    const [from, to = from] = span.split('-').map((each) => Number(each.slice(1)));
+    return Array.from({ length: to - from + 1 }, (_, at) => names.get(from + at));
+  });
+}
+
+test('a short answer stands in the dispatch as it did, and no file is written', () => {
+  const [proof, one] = [cache(), entry(goneOf(2), [placed(7, [named(1), named(2)])])];
+  assert.deepEqual(handedLines(one, proof), readerLines(one, proof));
+  assert.ok(!fs.existsSync(path.join(path.dirname(proof), '..', '..', 'review-answers')));
+  assert.deepEqual(handedLines({ file: JS }, proof), []);
+});
+
+test('a long answer goes whole into a file, and the dispatch keeps to its room and names what is surely lost first', () => {
+  const tests = Array.from({ length: 60 }, (_, at) => named(at));
+  const may = [placed(4, [tests[7]], { lost: true }), placed(5, tests, { lost: true }), ...Array.from({ length: 300 }, (_, at) => placed(at + 10, tests.filter((one, by) => (by + at) % 3 > 0)))];
+  const [proof, gone] = [cache(), goneOf(80)];
+  const lines = handedLines(entry(gone, may), proof);
+  const file = fileOf(lines);
+  assert.match(lines[0], /Read the whole answer-file below before the verdict: 80 tests told as gone, 2 steps surely lost by a test, and 300 places where a step only may be a lost one/);
+  assert.ok(lines.join('\n').length < ROOM + 1500, `${lines.join('\n').length} signs`);
+  const [lost, first] = [lines.findIndex((line) => line.includes(`stands under that skip at ${HELP}:4: `)), lines.findIndex((line) => line.includes('gone: '))];
+  assert.ok(lost > 0 && lost < first, lines.join('\n'));
+  assert.ok(lines.some((line) => line.includes(`stands under that skip at ${HELP}:5: `) && line.endsWith('and 55 more, each in the answer-file')));
+  assert.ok(lines.every((line) => !line.includes('may stand under that skip')));
+  const told = lines.filter((line) => line.includes('gone: ')).length;
+  assert.ok(told > 0 && told < 80 && lines.some((line) => line.endsWith(`is a finding. The first ${told} of 80:`)), lines.join('\n'));
+  const text = fs.readFileSync(file, 'utf8');
+  for (const { title } of gone) assert.ok(text.includes(`"${title}": `), title);
+  for (const { at, tests: some } of may) assert.deepEqual(testsAt(text, at.line).sort(), some.map((one) => `${one.file}: "${one.title}"`).sort(), `line ${at.line}`);
+  assert.ok(text.indexOf('  5: "waits ( 5 )"') < text.indexOf('  10: "waits ( 10 )"'));
+});
+
+test('the file is named by what it holds: the same answer has one, and another leaves it as it was', () => {
+  const [proof, may] = [cache(), Array.from({ length: 90 }, (_, at) => placed(at, [named(1), named(2)]))];
+  const [one, again, other] = [entry([], may), entry([], may), entry([], may.slice(1))].map((each) => fileOf(handedLines(each, proof)));
+  assert.equal(one, again);
+  assert.notEqual(one, other);
+  assert.ok(testsAt(fs.readFileSync(one, 'utf8'), 0).length === 2 && !/^ {2}0: /m.test(fs.readFileSync(other, 'utf8')));
+});
+
+test('the lines of an item\'s guards give a long answer by its file', () => {
+  const [file, one] = [cache(), entry([], Array.from({ length: 90 }, (_, at) => placed(at, [named(1), named(2)])))];
+  const lines = guardLines({ state: 'current', file, paths: [JS], guarded: [one] });
+  assert.ok(fs.existsSync(fileOf(lines)), lines.join('\n'));
+  assert.equal(lines.length, 3);
+});
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-item-proof-most.test.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-item-proof-most.test.cjs
index 0f7b53e2..8bcd6905 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-item-proof-most.test.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-item-proof-most.test.cjs
@@ -4,6 +4,7 @@
 // (run-answer-most.cjs) is pasted into a shell as it stands.
 
 const assert = require('node:assert/strict');
+const { execFileSync } = require('node:child_process');
 const fs = require('node:fs');
 const test = require('node:test');
 
@@ -101,10 +102,12 @@ test('a limit that is no whole number of 40 or more, or that is for no answer, i
 test('a read that comes near the end of the heap says so, and the way on is more of that', (t) => {
   const w = atLarge(t);
   const call = (...args) => { const [was, small] = [process.env.NODE_OPTIONS, '--max-old-space-size=90']; process.env.NODE_OPTIONS = small; try { return w.verify(...args); } finally { if (was === undefined) delete process.env.NODE_OPTIONS; else process.env.NODE_OPTIONS = was; } };
-  const HEAP = "its files are too large to judge in node's heap of 138 MB, which NODE_OPTIONS=--max-old-space-size=<MB> raises";
+  // Each node keeps another part beside what the flag sets.
+  const heap = Number(execFileSync(process.execPath, ['--max-old-space-size=90', '-p', "Math.round(require('node:v8').getHeapStatistics().heap_size_limit / 2 ** 20)"], { encoding: 'utf8' }));
+  const HEAP = `its files are too large to judge in node's heap of ${heap} MB, which NODE_OPTIONS=--max-old-space-size=<MB> raises`;
   const { out } = exits(call(...answering(), '--read-most', '400'), 2, `not answered: ${HEAP}`);
   assert.match(out, new RegExp(`^an answer is not weighed below: ${HEAP}; to let one call read on: NODE_OPTIONS="\\$NODE_OPTIONS --max-old-space-size=<MB>" run\\.cjs verify-item a --put-back .* --read-most 400 --detach`, 'm'));
-  assert.equal(w.proof().tests_changed.switched_off[0].gone[0].heap, 138);
+  assert.equal(w.proof().tests_changed.switched_off[0].gone[0].heap, heap);
   exits(call(), 2, `"sells": ${HEAP}`);
 });
 
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-answer.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-answer.cjs
index 55471871..7c6c949b 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-answer.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-answer.cjs
@@ -158,8 +158,8 @@ function answersOver(options, proofs) {
     }
     read.load = weighed.load;
     if (weighed.stands) {
-      const { one, step, place } = weighed.stands;
-      return { unanswered: `${shown(step.key)} of ${titled({ ...(one.stood ?? (one.title === null && { written: JSON.parse(one.path).at(-1) })), title: one.title })} stands under that very skip at ${place.file}:${place.line}, and not in the base's own test` };
+      const { one, step, place, isShut } = weighed.stands;
+      return { unanswered: `${shown(step.key)} of ${titled({ ...(one.stood ?? (one.title === null && { written: JSON.parse(one.path).at(-1) })), title: one.title })} ${isShut ? 'stands in that test behind something new that keeps it from running, and' : 'stands'} under that very skip at ${place.file}:${place.line}${isShut ? '' : ", and not in the base's own test"}` };
     }
     const { reads, told: gone, may = [], rest = 0 } = weighed;
     const by = pair ?? old.find((was) => was.read === reads && gone.every((one) => was.gone.some((each) => each.read === one.read)));
@@ -231,8 +231,8 @@ const unansweredLines = ({ unanswered }) => (unanswered ? [`  not answered: ${un
 
 /** As many of the tests that may have lost one step as a reader of the review is told with: more are read no more. */
 const READ = 10;
-/** The line of a step that only may be a lost one, by its place, with `most` of the tests that may have lost it, by their files, and where the `proof` with the others is. */
-function mayLine({ at, step, tests }, most, proof = '') {
+/** The line of a step that only may be a lost one, or that is surely `lost`, by its place, with `most` of the tests that may have lost it, by their files, and `where` the others are told. */
+function mayLine({ at, step, tests, lost = false }, most, where = 'told under may in the proof') {
   const names = new Map();
   for (const one of tests) {
     const key = JSON.stringify([one.file, titled(one)]);
@@ -244,8 +244,8 @@ function mayLine({ at, step, tests }, most, proof = '') {
     by.set(file, [...(by.get(file) ?? []), `${name}${times > 1 ? ` (${times} of them)` : ''}`]);
   }
   const left = tests.length - told.reduce((sum, [, times]) => sum + times, 0);
-  return `  may stand under that skip at ${at.file}:${at.line}: ${shown(step)}, for ${tests.length} ${tests.length === 1 ? 'test' : 'tests'} that may have lost it: ` +
-    `${[...by].map(([file, some]) => `${file}: ${some.join(', ')}`).join('; ')}${left > 0 ? `, and ${left} more, told under may in the proof${proof && ` ${proof}`}` : ''}`;
+  return `  ${lost ? 'stands' : 'may stand'} under that skip at ${at.file}:${at.line}: ${shown(step)}, for ${tests.length} ${tests.length === 1 ? 'test' : 'tests'} that ${lost ? `${tests.length === 1 ? 'does' : 'do'} it no more` : 'may have lost it'}: ` +
+    `${[...by].map(([file, some]) => `${file}: ${some.join(', ')}`).join('; ')}${left > 0 ? `, and ${left} more, ${where}` : ''}`;
 }
 
 /** The lines verify-item prints of a line that is answered. */
@@ -261,10 +261,12 @@ function answeredLines({ answer }) {
 function readerLines({ answer }, proof) {
   if (!answer) return [];
   const { because, code, gone, may = [] } = answer;
+  const listed = (head, some) => (some.length === 0 ? [] : [head, ...some.map((one) => `  ${mayLine(one, READ, `told under may in the proof${proof ? ` ${proof}` : ''}`)}`)]);
   const [none, compare] = [may.length > 0 ? '' : `. No test is told as gone${code ? ': its title is no plain text' : ''}`, '. Compare each test below with what stands now: what it did and nothing does any more is a finding'];
   return [`    not proven but answered: ${shown(because, Infinity)}${gone.length === 0 ? none : compare}`,
     ...gone.map((one) => `  ${goneLine(one, Infinity)}`),
-    ...(may.length === 0 ? [] : ['    Each step below only may be one that the tests named with it lost: where it is, and nothing does it any more, that is a finding', ...may.map((one) => `  ${mayLine(one, READ, proof)}`)])];
+    ...listed("    Each step below is lost by a test that is named with it, though another test does it still or the base's own skipped test says it there too: read these first, and one that no running test does any more is a finding", may.filter(({ lost }) => lost)),
+    ...listed('    Each step below only may be one that the tests named with it lost: where it is, and nothing does it any more, that is a finding', may.filter(({ lost }) => !lost))];
 }
 
-module.exports = { answerFlags, answerUsage, answeredLines, answersOver, ownFlags, readerLines, refuseAlone, refuseUnknown, unansweredLines };
+module.exports = { answerFlags, answerUsage, answeredLines, answersOver, mayLine, ownFlags, readerLines, refuseAlone, refuseUnknown, unansweredLines };
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-changes.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-changes.cjs
index d9f1726d..9db67c51 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-changes.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-changes.cjs
@@ -42,7 +42,7 @@ const { bodiesIn, conditionsOf, count } = require('./run-test-bodies.cjs');
 const { OFF, bareAt, markedLines, readTests, view } = require('./run-test-calls.cjs');
 const { unquoted } = require('./run-test-code.cjs');
 const { bracket, guardsIn, holdsTests, isGuard, isScript, isSwitchOff, isTestFile, nextCall, parseAddedLines } = require('./run-test-files.cjs');
-const { readerLines } = require('./run-test-answer.cjs');
+const { handedLines } = require('./run-answer-list.cjs');
 const { blobAt, moveSources, movedSwitchOffs } = require('./run-test-moves.cjs');
 const { ranOver, standing } = require('./run-test-gone.cjs');
 const { onlyNewRows, rowsKept } = require('./run-test-new-rows.cjs');
@@ -449,7 +449,7 @@ function guardWords({ file, line, text, was }, mark = '') {
  */
 function guardLines(proof, answered = false) {
   if (proof.state !== 'current') return [];
-  return proof.guarded.filter(({ file, answer }) => proof.paths.includes(file) && (answer || !answered)).flatMap((entry) => [`  ${guardWords(entry)}`, ...readerLines(entry, proof.file)]);
+  return proof.guarded.filter(({ file, answer }) => proof.paths.includes(file) && (answer || !answered)).flatMap((entry) => [`  ${guardWords(entry)}`, ...handedLines(entry, proof.file)]);
 }
 
 module.exports = { guardLines, guardWords, testsChanged };
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-done.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-done.cjs
index ae2a0453..1179b467 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-done.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-done.cjs
@@ -12,6 +12,7 @@
 
 const { aroundCall, bind, fieldIn, paramsOf, rowsOf } = require('./run-test-behind.cjs');
 const { LITERAL, insideOf, labels, leadsOf, madeIn, opensOf, tokensOf } = require('./run-test-followed.cjs');
+const { leadsOver } = require('./run-test-leads.cjs');
 const { partsIn } = require('./run-test-often.cjs');
 const { labelsIn } = require('./run-test-signs.cjs');
 const { groupBy, hands, held, heldIn, idles, opens } = require('./run-test-states.cjs');
@@ -120,7 +121,7 @@ function fieldOf(apart, name) {
 function doneOver(states, followed, wholeOf) {
   const { load, endsAt, sayingAt, fileAt, filesBy, ownAt, takesAt, wholesAt, asOne } = states;
   const { leadsTo, newsOver, runnersOf, runsAt, wholeTo, valuesOf } = followed;
-  const [tests, callers, shows, sharedBy, others, reads, alone, chainsBy, waitsBy, data, plains, tables, runs, owned, passed] = Array.from({ length: 15 }, () => new Map());
+  const [tests, callers, shows, sharedBy, others, reads, alone, chainsBy, waitsBy, data, plains, tables, runs, passed] = Array.from({ length: 14 }, () => new Map());
   /** The steps of what a file gives a name, which are read once for all that do them. */
   const stepsAt = (state, file, name) => held(heldIn(reads, state, file, () => new Map()), name, () => followed.stepsAt(state, file, name));
 
@@ -468,13 +469,8 @@ function doneOver(states, followed, wholeOf) {
   const runOf = ({ one, state }, cells) => doneIn(state, one.file, asOne(state, one.file, one.path, [...one.hooks, ...one.steps]), { gates: one.gates, params: paramsAt(state, one), cells });
   /** What the test `one` of a state does, as `doneIn` gives it, with the test that it was read of, `each`: many states have that one. */
   const doneBy = (each) => held(held(tests, each.one, () => new Map()), each.state, () => held(runs, wholeOf(each), () => Object.assign(runOf(each), { each })));
-  /** What a test says itself that leads to the entry `one` of all it does, `run`, by the `cells` of that. */
-  const callsIn = (run, cells, one) => {
-    const [found, seen] = [new Set(), new Set([cells.get(one.step)?.get(saidOf(one.given))])];
-    for (const cell of seen) if (cell?.isOwn) found.add(cell.step); else cell?.by.forEach((on) => seen.add(on?.cell));
-    const own = held(owned, run, () => groupBy(run.filter(({ name }) => name === null), ({ step }) => step));
-    return new Set([...found].flatMap((step) => own.get(step) || NONE).flatMap(({ full, words }) => [full, ...words]));
-  };
+  /** What a test says itself that leads to an entry of all it does, `run`, by the `cells` of that. */
+  const callsIn = leadsOver(saidOf);
   /** The same for the test `one` of a state: few are asked for it, so it is read again for those. */
   const callsOf = (each, was) => {
     const run = doneBy(each);
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-followed.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-followed.cjs
index 2785f629..5faeb1da 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-followed.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-followed.cjs
@@ -56,6 +56,23 @@ const apartIn = (tokens) => {
   return tokens.filter((token, at) => NAME.test(token) && !WORD.test(token) && /^[{,]$/.test(tokens[at - 1] || '') && isApart(holders[at]));
 };
 
+const starts = new Map();
+/** What a condition says that holds only where its file is started: its own path beside another, or handed to a call alone, `startedAsCli(import.meta.url)`. */
+const STARTED = /^import \. meta \. main$|^(?=.* ={2,3} ).*(?:import \. meta \. (?:url|filename)|require \. main|process \. argv \[ 1 \])(?! \??\.)|^(?:[\w$]+ \. )*[\w$]+ \( import \. meta(?: \. (?:url|filename))? \)$/;
+/** Whether `text` is an `if` that holds only where its file is started by itself, `if (require.main === module) {`: what takes the file does nothing of it. */
+const isStarted = (text) => held(starts, text, () => {
+  const tokens = tokensOf(text);
+  if (tokens[0] !== 'if' || tokens[1] !== '(' || tokens.includes('else')) return false;
+  const [pairs, parts] = [pairsOf(tokens), [[]]];
+  for (let at = 2; at < (pairs.get(1) ?? tokens.length); at += 1) {
+    if (/^(?:\|\||\?\??)$/.test(tokens[at])) return false;
+    const to = Math.max(at, pairs.get(at) ?? at);
+    if (tokens[at] === '&&') parts.push([]); else parts[parts.length - 1].push(...tokens.slice(at, to + 1));
+    at = to;
+  }
+  return parts.some((part) => part[0] !== '(' && !part.some((token) => token[0] === '!') && STARTED.test(part.join(' ')));
+});
+
 /** What a step gives the names of its file or test, `names`, by a statement or by itself, and the `tokens` that say what. */
 const givenBy = ({ said, gives }) => {
   const tokens = gives.length > 0 ? [...gives, '=', ...said] : said;
@@ -367,7 +384,7 @@ function followedOver(states, near) {
     const away = takenOf(state, file, name);
     return away.length === 1 && ownAt(state, away[0].other).has(away[0].own) ? valueAt(state, away[0].other, away[0].own) : null;
   };
-  const walk = walkOver(states, { defaultOf, insideOf, leadsOf, leadsTo, madeIn, mayLeadTo, namesOn, runnersOf, runsAt, sourcesOf, stepsAt, takenOf });
+  const walk = walkOver(states, { defaultOf, insideOf, isStarted, leadsOf, leadsTo, madeIn, mayLeadTo, namesOn, runnersOf, runsAt, sourcesOf, stepsAt, takenOf });
   return { leadsTo, newsOver, runnersOf, runsAt, stepsAt, walk, wholeTo, valueAt, valuesOf };
 }
 
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-followed.test.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-followed.test.cjs
index 6554f267..db846cfe 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-followed.test.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-followed.test.cjs
@@ -40,9 +40,12 @@ for (const [what, head, rows, more] of [
   assert.deepEqual([off, guarded.length], [[], 1]);
 });
 
-test('what the base has in the same words is the base\'s, and a lost step is told where the other one stands', () => {
+test('a lost step is told where another one of its kind stands, and at the row of the base\'s own test only where that shows no other value', () => {
   const { off, guarded: [line] } = answered({ main: [PLAIN, ...back('waits(till);', 'lists();')], start: START, now: [...NOW, ...back('waits(2);', 'waits(till);', 'lists();')] });
-  assert.deepEqual([off, line.answer.may], [[], [{ at: { file: JS, line: 7 }, step: 'waits ( 2 )', tests: [{ file: JS, title: 'sells' }] }]]);
+  const tests = [{ file: JS, title: 'sells' }];
+  assert.deepEqual([off, line.answer.may], [[], [{ at: { file: JS, line: 7 }, step: 'waits ( 2 )', tests }, { at: { file: JS, line: 8 }, step: 'waits ( till )', tests }]]);
+  const { guarded: [other] } = answered({ main: [PLAIN, ...back('waits(3);', 'lists();')], start: START, now: [...NOW, ...back('waits(2);', 'waits(3);', 'lists();')] });
+  assert.deepEqual(other.answer.may, [{ at: { file: JS, line: 7 }, step: 'waits ( 2 )', tests }]);
 });
 
 test('a test put back that ran in a commit of the item is asked for what it did there, and not for what it had under that skip', () => {
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-leads.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-leads.cjs
new file mode 100644
index 00000000..b395c192
--- /dev/null
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-leads.cjs
@@ -0,0 +1,36 @@
+'use strict';
+
+/**
+ * What a test says itself that leads to each step of all it does, by the `cells` that run-test-done.cjs keeps of that.
+ *
+ * A step of a shared helper may be called in a hundred thousand ways, and an answer asks this for each place where one is found. So it is not climbed
+ * from the step up, but read once, down from what the test says itself.
+ *
+ * Node builtins only: the scripts run inside projects with no node_modules.
+ */
+
+const { groupBy, held } = require('./run-test-states.cjs');
+
+const NONE = [];
+
+/** Tells it for the runs of tests, where `saidOf` gives the values that a step is given as a text. */
+function leadsOver(saidOf) {
+  const [owned, leads] = [new WeakMap(), new WeakMap()];
+  /** The steps that a test says itself, by each cell that they lead to. */
+  const leadsIn = (cells) => held(leads, cells, () => {
+    const [next, from, all] = [new Map(), new Map(), [...cells.values()].flatMap((by) => [...by.values()])];
+    for (const cell of all) if (!cell.isOwn) for (const on of cell.by) if (on?.cell) held(next, on.cell, () => new Set()).add(cell);
+    for (const own of all.filter(({ isOwn }) => isOwn)) {
+      const seen = new Set([own]);
+      for (const cell of seen) { held(from, cell, () => []).push(own.step); next.get(cell)?.forEach((each) => seen.add(each)); }
+    }
+    return from;
+  });
+  /** What a test says itself that leads to the entry `one` of all it does, `run`, by the `cells` of that. */
+  return (run, cells, one) => {
+    const own = held(owned, run, () => groupBy(run.filter(({ name }) => name === null), ({ step }) => step));
+    return new Set((leadsIn(cells).get(cells.get(one.step)?.get(saidOf(one.given))) || NONE).flatMap((step) => own.get(step) || NONE).flatMap(({ full, words }) => [full, ...words]));
+  };
+}
+
+module.exports = { leadsOver };
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-leads.test.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-leads.test.cjs
new file mode 100644
index 00000000..86565b2b
--- /dev/null
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-leads.test.cjs
@@ -0,0 +1,42 @@
+'use strict';
+
+// What a test says itself that leads to a step of a helper, asked for each place where such a step is found.
+
+const assert = require('node:assert/strict');
+const { test } = require('node:test');
+
+const { leadsOver } = require('./run-test-leads.cjs');
+
+const text = (given) => (given.size === 0 ? '' : JSON.stringify([...given]));
+
+/** The entries and cells of a test that says the steps `own` itself, where `calls` gives of each step those that call it, and `reads` counts how often that is asked. */
+function runOf(own, calls) {
+  const counted = { reads: 0 };
+  const steps = new Map([...own, ...Object.keys(calls)].map((name) => [name, { name }]));
+  const cellOf = new Map([...steps].map(([name, step]) => [name, { step, isOwn: own.includes(name) }]));
+  for (const [name, cell] of cellOf) Object.defineProperty(cell, 'by', { get: () => { counted.reads += 1; return (calls[name] || []).map((by) => (by === null ? null : { cell: cellOf.get(by) })); } });
+  const cells = new Map([...cellOf.values()].map((cell) => [cell.step, new Map([['', cell]])]));
+  const run = [...steps].map(([name, step]) => ({ step, name: own.includes(name) ? null : 'helps', given: new Map(), full: `${name} ( )`, words: [`${name} ( 1 )`] }));
+  const callsIn = leadsOver(text);
+  return { counted, of: (name) => [...callsIn(run, cells, run.find(({ step }) => step.name === name))].sort() };
+}
+
+test('a step of a helper is led to by each step of the test that calls it, by whatever way', () => {
+  const { of } = runOf(['sells', 'counts', 'rests'], { opens: ['sells'], waits: ['opens', 'counts'], shuts: ['opens', null] });
+  assert.deepEqual(of('waits'), ['counts ( )', 'counts ( 1 )', 'sells ( )', 'sells ( 1 )']);
+  assert.deepEqual(of('shuts'), ['sells ( )', 'sells ( 1 )']);
+  assert.deepEqual(of('rests'), ['rests ( )', 'rests ( 1 )']);
+});
+
+test('helpers that call each other in a circle are led to by what enters it, and one that nothing calls by nothing', () => {
+  const { of } = runOf(['sells'], { opens: ['sells', 'waits'], waits: ['opens'], apart: [], alone: ['apart'] });
+  assert.deepEqual(of('waits'), ['sells ( )', 'sells ( 1 )']);
+  assert.deepEqual(of('alone'), []);
+});
+
+test('all callers are read once, however many places ask for them', () => {
+  const names = Array.from({ length: 300 }, (_, at) => `helper${at}`);
+  const { of, counted } = runOf(['sells'], Object.fromEntries(names.map((name, at) => [name, at < 3 ? ['sells'] : [names[at - 1], names[at - 2], names[at - 3]]])));
+  for (const name of names) assert.equal(of(name).length, 2, name);
+  assert.ok(counted.reads <= names.length, `${counted.reads} times`);
+});
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-limit.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-limit.cjs
index e703158d..062ec264 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-limit.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-limit.cjs
@@ -25,10 +25,19 @@ const MOST = 25;
  */
 const ANSWERED = 40;
 
-/** How large one of the three parts is that node keeps of its limit for what is new, in MB: what stays has the rest, and node ends where that has no room for one such part. */
-const PART = 16;
-/** The same as the flags of this process set it. */
-const part = Number(/.*--max[-_]semi[-_]space[-_]size[= ](\d+)/s.exec([process.env.NODE_OPTIONS, ...process.execArgv].join(' '))?.[1]) || PART;
+/**
+ * How large one of the three parts is that node keeps of its limit for what is new, in MB: what stays has the rest. It is 16 in node 20 and 64 in node 24,
+ * which fills no more than 16 of it by itself.
+ */
+const [PART, LARGE] = [16, 64];
+/** What the flags of this process set for one of the parts of the heap, or NaN. */
+const setBy = (name) => Number(new RegExp(`.*--max[-_]${name}[-_]space[-_]size[= ](\\d+)`, 's').exec([process.env.NODE_OPTIONS, ...process.execArgv].join(' '))?.[1]);
+/** The parts of this process. */
+const [old, semi] = [setBy('old'), setBy('semi')];
+/** What its `limit` in MB has for what stays: what the flags set, or what is left beside the largest parts that a node takes by itself. */
+const roomOf = (limit) => (old > 0 ? Math.min(old, limit) : limit - 3 * (semi || LARGE));
+/** What has to stay free of that where the flags make the parts larger: node ends where there is no room for one. */
+const FREE = Math.max(0, (semi || PART) - PART);
 /** How much is weighed between two looks at the heap: a look takes a microsecond, and so much some hundred kB of the heap. */
 const EACH = 4096;
 /** What was weighed since the last look, whether half of the heap was in use then, and how much may be before what nobody holds is taken out again. */
@@ -45,12 +54,12 @@ const heapLimit = () => Math.round(v8.getHeapStatistics().heap_size_limit / MB);
 /** Whether what stays in the heap comes within a tenth of what may. */
 function isFull() {
   const used = () => v8.getHeapStatistics().used_heap_size;
-  const room = v8.getHeapStatistics().heap_size_limit - 3 * part * MB;
+  const room = roomOf(v8.getHeapStatistics().heap_size_limit / MB) * MB;
   if (!seen.half && used() > room / 2) {
     seen.half = true;
     v8.setFlagsFromString('--no-detect-ineffective-gcs-near-heap-limit');
   }
-  const end = Math.min(room * 0.9, room - (part - PART) * MB);
+  const end = Math.min(room * 0.9, room - FREE * MB);
   if (used() < Math.max(end, seen.next)) return false;
   sweep();
   const stays = used();
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-limit.test.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-limit.test.cjs
index 1adb4d30..2d3d6af7 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-limit.test.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-limit.test.cjs
@@ -49,7 +49,7 @@ const endsWith = (flags, ...rows) => {
 };
 
 test('a read that fills the heap ends as too large and says that it was the heap, and the process does not die', () => {
-  assert.match(endsIn('for (;;) { kept.push(row(kept.length)); weigh(load, 1); }'), /^\["[^"]*node's heap[^"]*",\{"heap":176\}\] true$/);
+  assert.match(endsIn('for (;;) { kept.push(row(kept.length)); weigh(load, 1); }'), /^\["[^"]*node's heap[^"]*",\{"heap":\d+\}\] true$/);
 });
 
 test('what nobody holds any more ends no read, also where little of the heap is left', () => {
@@ -60,8 +60,8 @@ test('what nobody holds any more ends no read, also where little of the heap is
 test('it is not taken out at each look where hardly more may stay, which is as slow as the heap is large', (t) => {
   const MB = 2 ** 20;
   let [used, taken] = [0, 0];
-  // Of the 148 MB, 100 are for what stays, and 85 do.
-  t.mock.method(v8, 'getHeapStatistics', () => ({ used_heap_size: used * MB, heap_size_limit: 148 * MB }));
+  // With no flag three parts of 64 MB count as kept for what is new, so of the 292 MB, 100 are for what stays, and 85 do.
+  t.mock.method(v8, 'getHeapStatistics', () => ({ used_heap_size: used * MB, heap_size_limit: 292 * MB }));
   t.mock.method(vm, 'runInNewContext', () => () => { taken += 1; used = 85; });
   const at = (mb) => { used = mb; weigh({}, 1e4); return taken; };
   assert.deepEqual([89, 91, 92, 93, 92].map(at), [0, 1, 1, 2, 2]);
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-lost-still.test.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-lost-still.test.cjs
index e9cdd26a..76d05a3b 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-lost-still.test.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-lost-still.test.cjs
@@ -65,7 +65,8 @@ for (const [what, one, expected = []] of [
   ['a list that began with nothing in it', { was: ['const rows = [];', ...OPEN], now: OPEN, rows: ['const seen = [];', ...OWN] }],
   ['an object that did', { was: ['const rows = {};', ...OPEN], now: OPEN, rows: ['const seen = {};', ...OWN] }],
   ['a count', { was: ['let count = 0;', ...OPEN], now: OPEN, rows: ['let at = 0;', ...OWN] }],
-  ['a list of names that is handed back', { was: ['const { page } = await opens(kind);'], now: ['const { page } = await lands(kind);'], rows: ["const { page } = await opens('buyer');"] }, []],
+  // Only by the name of its call, which the base's own test makes there as well: `kind` may be 'buyer'.
+  ['a list of names that is handed back', { was: ['const { page } = await opens(kind);'], now: ['const { page } = await lands(kind);'], rows: ["const { page } = await opens('buyer');"] }, ["const { page } = await opens('buyer');"]],
   ['that only sets a time', { was: ['test.setTimeout(60000);', ...OPEN], now: OPEN, rows: ['test.setTimeout(60000);', ...OWN] }],
   ['that waits for a time', { was: [...OPEN, 'await page.waitForTimeout(500);'], now: OPEN, rows: [...OWN, 'await page.waitForTimeout(500);'] }],
   ['that says how many checks there are', { was: ['expect.assertions(1);', ...OPEN], now: OPEN, rows: ['expect.assertions(1);', ...OWN] }, ['expect.assertions(1);']],
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-lost.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-lost.cjs
index c973ba29..98f4f931 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-lost.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-lost.cjs
@@ -369,7 +369,8 @@ function lostOver(states, { leadsTo, walk }, { doneBy, doneIn, standsAt }, { hei
   /**
    * What the test `one` of a state may have lost: each entry of what it did, `was`, with what tells more of it where that is asked: `stays`, whether it is
    * done there as it was, `isLost`, `gone`, how surely what stands in its place says it no more, and `sure`, the same with what the other tests of its
-   * file do. `isKept` tells that enough of those do it still. A condition of a helper that asks it of another value is what the call of that says, which
+   * file do. `isKept` tells that enough of those do it still, and `isShut` that it stands in its place in the same words, behind something new that keeps it
+   * from being done: that is no other way to say it. `isOther` tells a step that a helper does with another value now, which is no loss by itself. A condition of a helper that asks it of another value is what the call of that says, which
    * is lost itself.
    */
   const lostBy = (each) => doneBy(each).filter(tells).map((was) => {
@@ -380,17 +381,18 @@ function lostOver(states, { leadsTo, walk }, { doneBy, doneIn, standsAt }, { hei
     const goneNow = () => {
       const now = Math.min(SURE, ...some.map((one) => goneFrom(one, was, each.state)));
       const most = SLIGHT.test([...gives, ...(gives.length > 0 ? ['='] : NONE), ...said].join(' ')) ? MAY : SURE;
-      const found = Math.min(most, now === SURE ? Math.min(SURE, ...some.map((one) => mayDo(one, was, each))) : now);
-      return found !== OTHER ? found : isOwn ? MAY : NOT;
+      return Math.min(most, now === SURE ? Math.min(SURE, ...some.map((one) => mayDo(one, was, each))) : now);
     };
-    const gone = () => (least ??= goneNow());
+    const found = () => (least ??= goneNow());
+    const gone = () => (found() !== OTHER ? found() : isOwn ? MAY : NOT);
     return { was, gone, stays: () => !many && some.some((one) => doesStill(one, was, each.state)), isLost: () => gone() !== NOT || many, sure: () => {
       const { then, now: still } = timesOf(was, each);
       if (still === 0) return gone() === MAY || away() ? MAY : SURE;
       // Another test that says it as well by now does not stand in the place of this one.
       if (still >= then) return some.length > 0 && isOwn && gone() === SURE ? MAY : NOT;
       return some.length === 0 ? NOT : isOwn ? gone() || SURE : MAY;
-    }, fewer: () => { const { then, now: still } = timesOf(was, each); return some.length === 0 && isOwn && still < then && !away(); }, isKept: () => isKept(was, each) };
+    }, fewer: () => { const { then, now: still } = timesOf(was, each); return some.length === 0 && isOwn && still < then && !away(); }, isKept: () => isKept(was, each),
+    isOther: () => !isOwn && found() === OTHER, isShut: () => gone() === SURE && some.some((one) => [...(ownOf(one).by.get(was.key) || NONE), ...mayIn(one.file, was).filter((now) => ownOf(one).own.has(now))].some((now) => now.file === was.file && now.name === was.name && lacks(now, was, each.state) === SURE)) };
   });
   /**
    * Whether what stands at `found` under a skip tells nothing of the lost entry `was` of a helper: it is that same step of it, and the tests in the
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-mutes-shared.test.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-mutes-shared.test.cjs
new file mode 100644
index 00000000..10b63114
--- /dev/null
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-mutes-shared.test.cjs
@@ -0,0 +1,118 @@
+'use strict';
+
+// What an answer for a test put back is held against where a step that a running test does no more is said by something else as well: by other running
+// tests of its file, or by the base's own test under that very skip (run-test-lost.cjs, run-test-under.cjs). A step that still stands in its own test,
+// behind something new that surely keeps it from being done, is refused whoever else does it. One that its test says no more is told by its place,
+// also where the base's own test had it all the time. What a test does in another way is neither.
+
+const { test } = require('node:test');
+const assert = require('node:assert');
+
+const { JS, answeredOver } = require('./run-test-changes-fixture.cjs');
+
+const over = (head, ...rows) => [`${head} {`, ...rows.map((row) => `  ${row}`), head.includes('=>') ? '});' : '}'];
+const runs = (title, ...rows) => over(`test('${title}', async () =>`, 'const page = app.page;', ...rows);
+const TITLE = 'the Dutch list';
+const DESK = 'web/support/desk.js';
+const TAKES = ["import { expect, test } from 'acme-runner';", "import { app, click, opensTheList, read } from './support/desk.js';"];
+const desk = ["import { launch } from 'acme-browser';", 'export const app = { page: launch() };', ...over('export async function click(page, label)', 'await page.getByText(label).click();'),
+  ...over('export async function read(page, field)', 'return page.locator(field).innerText();'), ...over('export async function opensTheList(page)', "await click(page, 'List');", "await page.waitForSelector('.list');")];
+const STEP = 'await opensTheList(page);';
+const own = (name) => [`await click(page, 'Field ${name}');`, `expect(await read(page, 'field-${name}')).toBe('${name}');`];
+/** The running test whose step is asked for, with steps of its own before and behind that. */
+const sells = (rows) => runs('sells', ...own('one'), ...rows, ...own('two'));
+/** As many running tests that do the step, and one that does not. */
+const beside = (many) => [...Array.from({ length: many }, (_, at) => runs(`leaves ${at}`, ...own(`leaves ${at}`), STEP)).flat(), ...runs('prints', ...own('prints'))];
+/** A test that is gone at the end: without that nothing is held, and no answer is asked. */
+const GONE = runs('counts', "await click(page, 'Count the cards');", "await click(page, 'Count them all');");
+const back = (rows, last) => over(`test.skip('${TITLE}', async () =>`, 'const page = app.page;', "await click(page, 'Dutch');", ...rows, `expect(await read(page, 'title')).toBe('${last}');`);
+
+/**
+ * What the answer comes to where the running test did the rows `was` and does `now`, `others` running tests do the step as well, the base's own test under
+ * the skip has the rows `held` and the one the item leaves there `said`, with `before` above the tests and `top` there now: `refused` with the row it is refused for, or the `places` that are told, each a row with
+ * the tests it is told for, those of them that are surely `lost`, and those of the step alone, `told`. With `more` another test did the step, and does those rows now.
+ */
+function answered({ was = [STEP], now, others = 0, held = [], said = [STEP], before = [], top = [], more = null }) {
+  const file = (...rows) => ({ [DESK]: desk, [JS]: [...TAKES, ...rows] });
+  const asks = (...rows) => (more ? runs('asks', ...own('asks'), ...rows) : []);
+  const [then, brought] = [[...before, ...sells(was), ...beside(others), ...asks(STEP)], runs('late', ...own('late'))];
+  const tree = file(...top, ...sells(now), ...beside(others), ...asks(...(more ?? [])), ...brought, ...back(said, 'Lijst van nu'));
+  const item = { main: file(...then, ...back(held, 'Lijst')), main2: file(...then, ...back(held, 'Lijst'), ...brought), start: file(...then, ...GONE), since: [[file(...then, ...brought), 'Item: a']], now: tree };
+  const { off, guarded } = answeredOver(item, [[`${JS}: ${TITLE}`, 'each was held against what stands now']]);
+  const rowAt = (line) => tree[JS][line - 1].trim();
+  const [refused] = off.flatMap(({ unanswered }) => (unanswered ? [unanswered] : []));
+  if (refused) return { refused: rowAt(Number(/ at web\/cart\.test\.js:(\d+)/.exec(refused)?.[1])) };
+  const may = guarded.flatMap(({ answer }) => answer?.may ?? []).filter(({ at }) => at.file === JS);
+  const [places, lost] = [may, may.filter((one) => one.lost)].map((some) => some.map(({ at, tests }) => [rowAt(at.line), tests.map(({ title }) => title)]));
+  return { told: places.filter(([row]) => row === STEP).map(([, titles]) => titles), places, lost };
+}
+
+const HINDERED = [
+  ['a condition on one line', [`if (page.wide) ${STEP}`]],
+  ['a condition around it', ['if (page.wide) {', `  ${STEP}`, '}']],
+  ['an early return', ['if (!page.wide) return;', STEP]],
+  ['a loop over nothing', ['for (const one of []) {', `  ${STEP}`, '}']],
+  ['a condition and an `&&`', [STEP.replace('await ', 'page.wide && await ')]],
+];
+for (const [what, now] of HINDERED) {
+  test(`a step that still stands in its test behind ${what} is refused, though three running tests do it`, () => assert.deepEqual(answered({ now, others: 3 }), { refused: STEP }));
+  test(`a step that still stands in its test behind ${what} is refused, though the base's own test says it under that skip`, () => assert.deepEqual(answered({ now, held: [STEP] }), { refused: STEP }));
+  test(`a step that still stands in its test behind ${what} is refused, though both do`, () => assert.deepEqual(answered({ now, others: 3, held: [STEP] }), { refused: STEP }));
+}
+
+test('a step that its test says no more, and that the base\'s own test says under that skip, is told by its place', () => {
+  assert.deepEqual(answered({ now: [], held: [STEP] }).told, [['sells']]);
+  assert.deepEqual(answered({ now: [], others: 3, held: [STEP] }).told, [['sells']]);
+});
+
+test('a step that its test says no more and that three running tests do is told by its place, and refused where none does', () => {
+  assert.deepEqual(answered({ now: [], others: 3 }).told, [['sells']]);
+  assert.deepEqual(answered({ now: [] }), { refused: STEP });
+});
+
+for (const [what, now, more = {}] of [
+  ['as it did', [STEP]],
+  ['in a step of the runner', ["await test.step('the list', async () => {", `  ${STEP}`, '});']],
+  ['through a function of its file', ['await lists(page);'], { top: over('async function lists(page)', STEP) }],
+  ['behind the condition it stood behind before', ['if (page.wide) {', `  ${STEP}`, '}'], { was: ['if (page.wide) {', `  ${STEP}`, '}'] }],
+]) test(`an honest answer stays free, and nothing is told of the step: its test does it ${what}`, () => {
+  for (const [others, held] of [[0, []], [3, []], [0, [STEP]], [3, [STEP]]]) assert.deepEqual(answered({ now, others, held, ...more }).told, [], `${others} others, ${held.length} in the base's own`);
+});
+
+test('a step that its test may do no more is told where the base\'s own test says it under that skip, in the same words and in others', () => {
+  const was = ["await click(page, 'Print');", "expect(await read(page, 'kind')).toBe('list');"];
+  for (const [now, row] of [
+    [["await click(page, 'Send');", was[1]], was[0]],
+    [[was[0]], "expect(await read(page, 'kind')).toEqual('list');"],
+    [[was[0]], "assert.equal(await read(page, 'kind'), 'list');"],
+    [[was[1]], "await click(page, `${'Print'}`);"],
+  ]) {
+    const { places } = answered({ was, now, held: [row], said: [row] });
+    assert.ok(places.some(([at, titles]) => at === row && titles.includes('sells')), `${row}: ${JSON.stringify(places)}`);
+  }
+});
+
+test('a step of a helper that is switched off there is told first, since a helper may do it for some tests alone, also where the base\'s own test says it', () => {
+  const calls = ['await shows(page);'];
+  const shows = (...rows) => over('async function shows(page)', ...rows);
+  for (const held of [[], [STEP]]) {
+    const { places } = answered({ was: calls, now: calls, others: 3, held, before: shows(STEP), top: shows(`if (page.wide) ${STEP}`) });
+    assert.deepEqual(places[0], [STEP, ['sells']]);
+  }
+});
+
+test('a step that a helper does with one more value since is told where the test put back says it itself', () => {
+  const calls = ['await shows(page);'];
+  const shows = (...more) => over('async function shows(page)', `await click(page, ${["'Print'", ...more].join(', ')});`);
+  const row = "await click(page, 'Print');";
+  for (const held of [[], [row]]) {
+    const { places } = answered({ was: calls, now: calls, held, said: [row], before: shows(), top: shows('true') });
+    assert.ok(places.some(([at, titles]) => at === row && titles.includes('sells')), JSON.stringify(places));
+  }
+});
+
+test('a place tells apart the test that surely lost its step from one that only may have', () => {
+  const both = answered({ now: [], others: 3, more: ['await opensTheList(page.first);'] });
+  assert.deepEqual(both.lost.filter(([row]) => row === STEP), [[STEP, ['sells']]], JSON.stringify(both));
+  assert.deepEqual(both.places.filter(([row]) => row === STEP), [[STEP, ['sells']], [STEP, ['asks']]]);
+});
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-size-ways.test.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-size-ways.test.cjs
index fa5c63cf..fe593ba1 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-size-ways.test.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-size-ways.test.cjs
@@ -40,6 +40,7 @@ test('a tree of the size of a real suite: half of a page is gone, a helper says
   const files = new Map();
   for (const { at } of guarded[0].answer.may) files.set(at.file, (files.get(at.file) ?? 0) + 1);
   // The harness calls `page.close()`, and thirty parts of the product have a `close` that the item says in other words: none of them is told, or read.
-  assert.deepStrictEqual([...files], [[FIRST, 11], [DESK, 4], ['tests/support/pages/cart.js', 1]]);
+  // First a step of the page's helper that is surely lost and that the base's own test does as well, then the places that only may be it.
+  assert.deepStrictEqual([...files], [[FIRST, 15], ['tests/support/pages/cart.js', 2], [DESK, 4]]);
   assert.ok(load.files < 75, `${load.files} files read`);
 });
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-started.test.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-started.test.cjs
new file mode 100644
index 00000000..9e169e9b
--- /dev/null
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-started.test.cjs
@@ -0,0 +1,69 @@
+'use strict';
+
+// A set-up that takes something of a script which ends its own process where it is started by itself: that ends no test that takes the script.
+
+const assert = require('node:assert/strict');
+const path = require('node:path');
+const { test } = require('node:test');
+
+const { JS, answeredOver } = require('./run-test-changes-fixture.cjs');
+
+const beside = (name) => path.posix.join(path.posix.dirname(JS), name);
+const block = (head, ...rows) => [`${head} {`, ...rows.map((row) => `  ${row}`), '}'];
+const over = (head, ...rows) => [`${head} => {`, ...rows.map((row) => `  ${row}`), '});'];
+const EXIT = 'process.exit(1);';
+const WAIT = "await t.wait('modal', { element: true });";
+const ASKS = "if (!t.app) throw new Error('no app');";
+
+/** What a step behind the set-up of a test is told as, where `lane.cjs` holds the `rows` and that set-up is said as `is` and no more as `was`: `held`, or the lines it may stand at. */
+function toldOf(rows, was, is) {
+  const boots = rows.some((row) => /function boot/.test(row)) ? [] : ['async function boot(more) {', '  return await spawned(more);', '}'];
+  const lib = {
+    [beside('desk.cjs')]: ["const { boot } = require('./lane.cjs');", 'async function start(more) {', '  return await boot(more);', '}', 'async function opens(n) { return await press(n); }', 'module.exports = { start, opens };'],
+    [beside('lane.cjs')]: [...boots, ...rows, 'module.exports = { boot };'],
+  };
+  const head = ["const { start, opens } = require('./desk.cjs');", "test('plain', () => { plain(); });"];
+  const skipped = (...steps) => over("test.skip('the Dutch list', async ()", ...steps);
+  const { off, guarded } = answeredOver({
+    main: { [JS]: [...head, ...skipped('await read(1);')], ...lib },
+    start: { [JS]: [...head, ...over("test('sinks', ()", 'sinks(1);', 'counts(3);'), ...over("test('ships', async ()", ...was, ASKS, WAIT, 'rests(1);')], ...lib },
+    now: { [JS]: [...head, ...over("test('ships', async ()", ...is, ASKS, WAIT, 'rests(1);'), ...skipped('await read(1);', WAIT)], ...lib },
+    helps: (file) => file === beside('desk.cjs'),
+  }, [[`${JS}: the Dutch list`, 'each was held']]);
+  return off.length > 0 ? 'held' : guarded[0].answer.may.map(({ step }) => step).join();
+}
+
+const SETS_UP = {
+  'with another value': [["const t = await start({ warm: '2' });"], ['const t = await start({ ...warmed(2) });']],
+  'once more': [['let t = await opens(1);'], ['let t = await opens(1);', 't = await start();']],
+};
+const TOLD = "t . wait ( 'modal' , { element : true } )";
+
+const STARTED = {
+  'a block by the module': block('if (require.main === module)', EXIT),
+  'one line by the module': ['if (require.main === module) process.exit(main());'],
+  'its own address beside what was started': block("if (import.meta.url === pathToFileURL(resolve(process.argv[1] || '')).href)", EXIT),
+  'its own path behind another condition': block('if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))', ...block('if (a)', EXIT)),
+  'a call that is given its address': block("if (process.argv.includes('--prove') && startedAsCli(import.meta.url))", ...block("if (process.platform !== 'win32')", EXIT)),
+  'a function that only such a line calls': ['function watch() {', '  process.exit(0);', '}', 'if (startedAsCli(import.meta.url)) watch();'],
+  'the word of the language for it': ['if (import.meta.main) process.exit(1);'],
+};
+const ENDS = {
+  'a condition of another kind': block("if (process.platform !== 'win32')", EXIT),
+  'where the file is taken': block('if (require.main !== module)', EXIT),
+  'either way': block('if (require.main === module || force)', EXIT),
+  'where the call denies it': block('if (!startedAsCli(import.meta.url))', EXIT),
+  'the other branch': ['if (require.main === module) {', '  main();', '} else {', `  ${EXIT}`, '}'],
+  'a question about its address': block("if (import.meta.url.startsWith('file:'))", EXIT),
+  'whether anything was started': block('if (process.argv[1])', EXIT),
+  'the function that is called': ['async function boot(more) {', `  if (process.env.OFF) ${EXIT}`, '  return await spawned(more);', '}'],
+};
+
+for (const [how, [was, is]] of Object.entries(SETS_UP)) {
+  test(`a step behind a set-up that is done ${how} is not lost by what a script does where it is started by itself`, () => {
+    for (const [name, rows] of Object.entries(STARTED)) assert.equal(toldOf(rows, was, is), TOLD, name);
+  });
+  test(`a step behind a set-up that is done ${how} is held where that may end the test`, () => {
+    for (const [name, rows] of Object.entries(ENDS)) assert.equal(toldOf(rows, was, is), 'held', name);
+  });
+}
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-under.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-under.cjs
index 3bb38c54..76568018 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-under.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-under.cjs
@@ -95,9 +95,10 @@ function underOver(states, { walk, leads, valuesOf }, { callsIn, doneIn, paramsA
   const { load, fileAt, takesAt } = states;
   const { mayBe, hiddenBy } = mayOver({ shared, apart, sayers });
   const [home] = now;
-  const [ways, numbers, texts] = [new Map(), new Map(), new Map()];
+  const [ways, numbers, texts, stood, views] = Array.from({ length: 5 }, () => new Map());
   /** The steps of each test at a place, with what stands around it, and those that a group there does by itself. */
-  const heldAt = ({ state, file, ranges }) => {
+  const heldAt = (place) => held(stood, place, () => {
+    const { state, file, ranges } = place;
     const { read, tests, parts } = fileAt(state, file);
     const within = (at) => ranges.some(([from, to]) => from <= at && at <= to);
     return [...tests.filter(({ open }) => within(open)).map((one) => {
@@ -108,7 +109,7 @@ function underOver(states, { walk, leads, valuesOf }, { callsIn, doneIn, paramsA
     }),
     // What a group does by itself, and no test of it.
     { one: null, heads: parts.filter(({ from, names, taken }) => within(from) && names.length === 0 && !taken).flatMap((part) => saidBy(read, part)), steps: NONE }];
-  };
+  });
   /** What may keep an entry from being done, but the skip that the tests here stand under. */
   const inWay = ({ step, key, behind }) => {
     const some = held(ways, behind, () => [...new Set(behind.all().filter((each) => !SKIP.test(each.text) && hinders(each) !== NOT).map(({ text }) => bare(text)))]);
@@ -119,13 +120,27 @@ function underOver(states, { walk, leads, valuesOf }, { callsIn, doneIn, paramsA
   /** What is done at a place, each step with its values, as run-test-done.cjs gives it: by the files of its state, or of another one. */
   const doneAt = (place, state = place.state) => heldAt(place).flatMap(({ one, heads, steps }) => {
     const { file } = place;
-    const cells = new Map();
+    const [cells, called] = [new Map(), new Map()];
     const run = [...doneIn(state, file, heads, { all: true, cells }), ...(one ? doneIn(state, file, steps, { gates: one.gates, params: paramsAt(place.state, one), all: true, cells }) : NONE)];
     return run.map((entry) => ({
-      ...entry, by: inWay(entry), place: () => lineOf(entry, state), calls: () => callsIn(run, cells, entry),
+      ...entry, by: inWay(entry), place: () => lineOf(entry, state), calls: () => held(called, entry, () => callsIn(run, cells, entry)),
       same: JSON.stringify([entry.file === file ? home.file : entry.file, entry.key, entry.full, behindOf(entry)]),
     }));
   });
+  /** What of such an entry does not hang on the tests that it is held against: each view of the place has it in common. */
+  const viewOf = (step, state, by, beside, around, file) => held(held(held(held(views, `${state}\n${by}\n${file}`, () => new Map()), step, () => new Map()), beside, () => new Map()), around.join('\n'), () => {
+    // `import { waits as land }`: `land(1)` says it.
+    const heads = step.waits.filter((text) => AROUND.test(text));
+    const taken = wordsOf(step).flatMap((name) => (takesAt(state, by).get(name) || NONE).map(({ own }) => own).filter((own) => own !== name));
+    // `ALL.forEach((what) => waits(what))` is a loop in itself.
+    const loops = [...around, ...heads, step.said.slice(0, step.said.lastIndexOf('=>') + 1).join(' ')];
+    const values = step.said.some((token) => TURNS.test(token)) ? meanOf(step).filter((token) => LITERAL.test(token)) : [];
+    const open = openIn(step).filter((name) => !valuesOf(state, by, name, loops, beside, values));
+    const wider = withMore(step, [...around.flatMap(tokensOf), ...heads.flatMap(tokensOf).filter((token) => LITERAL.test(token)), ...values.flatMap(eitherWay)], [...taken, ...inText(step.said)]);
+    const hides = namesOf(meanOf(step)).filter((name) => open.includes(name) || !step.said.includes(name));
+    return { wider, open, hides, done: isDone(step), place: () => lineOf({ step, file: by }, state),
+      same: JSON.stringify([by === file ? home.file : by, step.key, step.full, isDone(step), step.waits.map(bare), around, values, open]) };
+  });
   /**
    * All that is said at a place: each step with its `text`, the `names` in it, those that show no value, `open`, and all such in what it means, `hides`, its
    * `place`, whether it surely is done, `done`, what it runs, `far`, and `near`, what no running test does, and `same`, what tells it from a step that is not the
@@ -134,15 +149,8 @@ function underOver(states, { walk, leads, valuesOf }, { callsIn, doneIn, paramsA
   const saidAt = (made, ran = new Set()) => (at) => {
     const { state, file } = at;
     const isAlone = ({ step, file: by, name }) => !(ran.has(`${by}\n${name}`) && isDone(step));
-    const entry = (step, by, does, beside, around = NONE) => {
-      // `import { waits as land }`: `land(1)` says it.
-      const heads = step.waits.filter((text) => AROUND.test(text));
-      const taken = wordsOf(step).flatMap((name) => (takesAt(state, by).get(name) || NONE).map(({ own }) => own).filter((own) => own !== name));
-      // `ALL.forEach((what) => waits(what))` is a loop in itself.
-      const loops = [...around, ...heads, step.said.slice(0, step.said.lastIndexOf('=>') + 1).join(' ')];
-      const values = step.said.some((token) => TURNS.test(token)) ? meanOf(step).filter((token) => LITERAL.test(token)) : [];
-      const open = openIn(step).filter((name) => !valuesOf(state, by, name, loops, beside, values));
-      const wider = withMore(step, [...around.flatMap(tokensOf), ...heads.flatMap(tokensOf).filter((token) => LITERAL.test(token)), ...values.flatMap(eitherWay)], [...taken, ...inText(step.said)]);
+    const entry = (step, by, does, beside, around = NONE, name = null) => {
+      const { wider, ...view } = viewOf(step, state, by, beside, around, file);
       // A call that a running test makes as well is not this one's, nor is what that runs.
       const names = new Set([...step.calls.filter(({ text }) => text === null || !does(text)).map(({ name }) => name), ...wider.names]);
       let all = null;
@@ -151,16 +159,14 @@ function underOver(states, { walk, leads, valuesOf }, { callsIn, doneIn, paramsA
         all ??= { far: allOf(found.map((one) => one.step)), near: allOf(found.filter(isAlone).map((one) => one.step)) };
         return all;
       };
-      const hides = namesOf(meanOf(step)).filter((name) => open.includes(name) || !step.said.includes(name));
-      return { step: wider, base: step, open, hides, made: does, names, far, done: isDone(step), place: () => lineOf({ step, file: by }, state),
-        same: JSON.stringify([by === file ? home.file : by, step.key, step.full, isDone(step), step.waits.map(bare), around, values, open]) };
+      return { ...view, name, step: wider, base: step, made: does, names, far };
     };
     const own = heldAt(at).flatMap(({ one, heads, steps }) => {
       const around = one ? [one.head.said.join(' '), ...one.gates.filter((text) => AROUND.test(text))] : NONE;
       return [...heads.map((step) => [step, NONE]), ...steps.map((step) => [step, steps, around])];
     });
     return [...own.map(([step, beside, around]) => entry(step, file, made, beside, around)),
-      ...walk(state, file, own.map(([step]) => step), made).filter(isAlone).map(({ step, file: by, beside }) => entry(step, by, () => false, beside))];
+      ...walk(state, file, own.map(([step]) => step), made).filter(isAlone).map(({ step, file: by, name, beside }) => entry(step, by, () => false, beside, NONE, name ?? ''))];
   };
   /** Two lists of what is said without what stands in both, each as often: what the base's own test runs in the same words is the base's. */
   const besides = (here, theirs) => {
@@ -197,10 +203,10 @@ function underOver(states, { walk, leads, valuesOf }, { callsIn, doneIn, paramsA
   const wordingOf = (some, was) => inOrder(some, held(sayings, some, () => mayBeSaid(some))(was));
   const namingOf = (some, name) => groupedBy(naming, some, ({ names }) => names).get(name) || NONE;
   const tellingOf = (some, step, went) => held(tellings, some, () => tellingIn(some, hiddenBy, (many) => recalls(load, many)))(step, went);
-  const sidesOf = (key, read, theirs = read) => held(all, key, () => {
-    const here = now.flatMap(read);
-    return bases.map((places) => besides(here, places.flatMap(theirs)));
-  });
+  const hereOf = (key, read) => held(all, `here ${key}`, () => now.flatMap(read));
+  const sidesOf = (key, read, theirs = read) => held(all, key, () => bases.map((places) => besides(hereOf(key, read), places.flatMap(theirs))));
+  /** All that the tests there say themselves, whether or not the base's own say it too. */
+  const ownOf = (key, read) => held(all, `own ${key}`, () => [{ here: hereOf(key, read).filter(({ name }) => name === null), theirs: NONE }]);
   /** What stands there and says the lost step `was`, and where `anew` is set, not what the base's own test does as well by the helpers of now. */
   const says = (was, anew = false) => held(held(all, `said ${anew}`, () => new Map()), was, () => {
     const sides = sidesOf(`done ${anew}`, (place) => doneAt(place), (place) => doneAt(place, anew ? '' : place.state));
@@ -208,12 +214,14 @@ function underOver(states, { walk, leads, valuesOf }, { callsIn, doneIn, paramsA
     if (!sides.some(({ here }) => held(sayings, here, () => mayBeSaid(here))(was).length > 0)) return NONE;
     return leftOf(sides, (some) => wordingOf(some, was), (each) => (saysIt(each, was) ? NONE : null), (other, each) => other.by.every((text) => each.by.includes(text)));
   });
+  /** What stands there and says it, also where the base's own test did. */
+  const holds = (was) => held(held(all, 'holds', () => new Map()), was, () => wordingOf(hereOf('done false', (place) => doneAt(place)), was).filter((each) => saysIt(each, was)));
   /**
    * What stands there and may be the lost step `was` that a list or a table gave its values: it says a name in the place of such a value, or a value where the
    * list shows none, unless a running test of the file `by` of that one does it. What a function does that those surely run, `surelyRun`, is told by its call,
    * but for that step itself in a loop of that function: its list may be another there.
    */
-  const mayBeOf = (was, by, { surelyRun }) => held(held(all, `open ${by}`, () => new Map()), was, () => {
+  const mayBeOf = (was, by, { surelyRun }, isWhole) => held(held(all, `open ${isWhole} ${by}`, () => new Map()), was, () => {
     const heads = was.behind.all();
     const [shown, hidden] = [heads.filter(({ rows }) => rows?.length > 0), heads.filter(({ text, rows }) => rows === null && turnsOf(text))];
     if (shown.length + hidden.length === 0) return NONE;
@@ -223,7 +231,7 @@ function underOver(states, { walk, leads, valuesOf }, { callsIn, doneIn, paramsA
     const isGiven = (token) => isBy(shown) || shown.some(({ rows }) => rows.some((row) => [...row.values()].some((tokens) => tokens.includes(token))));
     const says = (text, form) => (shown.length > 0 && isOpen(text, form, isGiven)) || (hidden.length > 0 && isOpen(form, text) && !isDoneNow(by, text));
     const isApart = ({ step, file, name }) => name === null || !surelyRun().has(`${file}\n${name}`) || (file === was.file && step.key === was.step.key && isBy(heads));
-    const sides = sidesOf('done false', doneAt);
+    const sides = [...sidesOf('done false', (place) => doneAt(place)), ...(isWhole ? ownOf('done false', (place) => doneAt(place)) : NONE)];
     // Only what makes the same call may be it.
     const making = (kept, some, of) => was.words.flatMap((form) => groupedBy(kept, some, ({ words }) => words.map(of)).get(of(form)) || NONE);
     if (!sides.some(({ here }) => making(called, here, callOf).length > 0)) return NONE;
@@ -244,11 +252,14 @@ function underOver(states, { walk, leads, valuesOf }, { callsIn, doneIn, paramsA
     const [{ texts, runs }, ran] = [alikeAt(), surelyRun()];
     const which = new Set(texts.filter((text) => sureIn(home.file, 'texts', text)));
     const does = (text) => which.has(text);
-    return sidesOf(JSON.stringify([[...which], runs.filter((run) => ran.has(run))]), saidAt(does, ran), saidAt(does));
+    const key = JSON.stringify([[...which], runs.filter((run) => ran.has(run))]);
+    const [sides, own] = [sidesOf(key, saidAt(does, ran), saidAt(does)), ownOf(key, saidAt(does, ran))];
+    return { sides, own, both: held(all, `both ${key}`, () => [...sides, ...own]) };
   });
   /** Whether `like` may tell anything of a lost `step`, whatever of it went: most of what a test does has nothing to do with what stands there. */
-  const mayTell = ({ known, ...view }, step) => {
-    const sides = sidesBy(view);
+  const mayTell = ({ known, ...view }, step, isWhole = false) => {
+    const { sides: beside, both } = sidesBy(view);
+    const sides = isWhole ? both : beside;
     // What a running test says by itself is no name that a step is told by, but what it calls.
     const told = [...new Set([...step.calls.map(({ name }) => name), ...[...step.names].filter((name) => !known(step)(name))])];
     return held(held(asked, sides, () => new Map()), JSON.stringify([told, step.by, step.key, step.full, step.waits, step.head]), () => {
@@ -258,27 +269,41 @@ function underOver(states, { walk, leads, valuesOf }, { callsIn, doneIn, paramsA
         || tellingOf(here, step, signs).some((each) => everIn(step, each, each.far()) || hiddenIn(step, signs, each.step, hiddenBy(each))));
     });
   };
-  const like = ({ left, ...view }, tell) => {
+  const like = ({ left, ...view }, tell, isWhole = false) => {
+    const { sides, own } = sidesBy(view);
     // Each place is told, so nothing is found that ends the asking.
-    const ask = (among, tells) => { leftOf(sidesBy(view), among, tells).forEach(tell); return null; };
+    const ask = (step, among, tells) => {
+      leftOf(sides, among, tells).forEach(tell);
+      if (isWhole) leftOf(own, among, tells).filter((each) => !isAnother(step, each.base)).forEach(tell);
+      return null;
+    };
     return {
       whereIs: () => null,
       named: (step, names) => {
         for (const name of names) {
           const may = step && shared(name) ? mayBe(step, name) : () => true;
-          ask((some) => namingOf(some, name), (each) => (may(each) ? NONE : null));
+          ask(step, (some) => namingOf(some, name), (each) => (may(each) ? NONE : null));
         }
         return null;
       },
       inPart: (step, some, more) => {
         const went = apart(step, some, shared);
-        return went.length === 0 ? null : ask((some) => tellingOf(some, step, went), (each) => toldIn(step, went, each, each.far(), () => left(step, went, more)) ?? hiddenIn(step, went, each.step, hiddenBy(each)));
+        // The same for each place that is asked, and most of what this costs.
+        let still = null;
+        const leftNow = () => (still ??= left(step, went, more));
+        return went.length === 0 ? null : ask(step, (some) => tellingOf(some, step, went), (each) => toldIn(step, went, each, each.far(), leftNow) ?? hiddenIn(step, went, each.step, hiddenBy(each)));
       },
     };
   };
-  return { says, mayBeOf, like, mayTell };
+  return { says, holds, mayBeOf, like, mayTell };
 }
 
+/** Whether two steps each show a value and none that is the same: `clicks('Ask')` was no `clicks('Send')`. A text with a hole in it shows none. */
+const isAnother = (step, other) => {
+  const [one, two] = [step, other].map((each) => (each ? meanOf(each).filter((token) => LITERAL.test(token) && !token.includes('${')).map((token) => token.replace(/^["'`]|["'`]$/g, '')) : NONE));
+  return one.length > 0 && two.length > 0 && !two.some((value) => one.includes(value));
+};
+
 /** Whether the test `one` of a file `then` stands under a skip that is written as one that `each` of the file `now` stands under. */
 const sameSkip = (then, one, now, each) => {
   const [was, is] = [[then, one], [now, each]].map(([read, { open }]) => read.skipsOver(open).filter(({ state }) => state === read.state[open]).map(({ state, value, when }) => JSON.stringify([state, when, value && read.raw.slice(...value).replace(/\s+/g, '')])));
@@ -300,7 +325,7 @@ function weighOver(read, { near, seen, allRan, wholeOf, cameBack, comesBack, bac
   const lost = lostOver(states, followed, done, { ...went, near });
   // How much was read for an answer: files a name was followed to, the steps there, and the weight of all texts.
   const loaded = () => ({ files: load.files ?? 0, steps: load.steps ?? 0, weight: Math.round(load.weight) });
-  const [digests, bounds, beside, spots] = [new Map(), new Map(), new Map(), new Map()];
+  const [digests, bounds, beside, spots, led] = Array.from({ length: 5 }, () => new Map());
   /** What the test `one` of a state says and stands behind, `gates`, and what it runs beside the product, as one text. */
   const readOf = ({ one, state }, gates = one.gates) => held(digests, JSON.stringify([state, one.file, one.open, gates === one.gates]), () => {
     const steps = [one.head, ...stepsOf(one)];
@@ -315,7 +340,7 @@ function weighOver(read, { near, seen, allRan, wholeOf, cameBack, comesBack, bac
     if (found.far) return false;
     if (was.name === null || found.name === null) return true;
     const calls = found.calls();
-    return [...done.callsOf(each, was)].some((text) => calls.has(text));
+    return held(held(led, done.doneBy(each), () => new Map()), was, () => [...done.callsOf(each, was)]).some((text) => calls.has(text));
   };
   const testAt = ({ state, file, open }) => fileAt(state, file).tests.find((one) => one.open === open);
   /** The steps in whose place the lost entry `was` of a test may stand in other words: with the steps `then` beside it, and `nows`, each the steps in the place of those. */
@@ -351,8 +376,8 @@ function weighOver(read, { near, seen, allRan, wholeOf, cameBack, comesBack, bac
    * What an answer for the skip that stands `now` where the `bases` have it is held against, as `underOver` takes those, with the tests and rows `live` that are gone
    * beside it: `stands`, the first lost step or row that surely stands there, with its `place` and its test, `one`, or else `came`, each test a lost step of which came
    * back where it may not run, `rest`, how many more run on by their name that were read so and lost nothing, `may`, each place there where a step only may be a lost
-   * one, with that `step` and the `tests`, and `read`, how the tests under the skip read, with `readsOf`, how those by a path in a file that are told as gone do, as they ran and
-   * as they stand now.
+   * one, with that `step` and the `tests`, first those that a test surely `lost`, though others do it or the base's own test says it there, and `read`, how the
+   * tests under the skip read, with `readsOf`, how those by a path in a file that are told as gone do, as they ran and as they stand now.
    */
   return ({ now, bases, live }) => {
     const under = underOver(states, followed, done, lost, went, now, bases);
@@ -362,13 +387,14 @@ function weighOver(read, { near, seen, allRan, wholeOf, cameBack, comesBack, bac
     const mine = tests.filter(({ open }) => ranges.some(([from, to]) => from <= open && open <= to));
     /** Whether a test is one of those put back, in a state where it stood under that same skip already: what it did there it did as little as it does now. */
     const stood = ({ one, state }) => one.file === file && one.state !== 0 && mine.some((each) => each.path === one.path && sameSkip(fileAt(state, file).read, one, text, each));
-    const told = new Map();
-    /** Tells of a place that it may be of a step that the test or the row `one` lost. */
-    const tellOf = (one) => (each) => {
+    const [told, surely] = [new Map(), new Map()];
+    const has = (some, named) => some.some((other) => ['file', 'title', 'written', 'row'].every((key) => other[key] === named[key]));
+    /** Tells of a place that it may be of a step that the test or the row `one` lost, or where `isSure` is set, that it surely is. */
+    const tellOf = (one, isSure = false) => (each) => {
       const at = each.place();
-      const { tests: some } = held(told, `${at.file}\n${at.line}`, () => ({ at, step: each.step.key, tests: [] }));
+      const { tests: some } = held(isSure ? surely : told, `${at.file}\n${at.line}`, () => ({ at, step: each.step.key, tests: [], ...(isSure && { lost: true }) }));
       const named = nameOf(one);
-      if (!some.some((other) => ['file', 'title', 'written', 'row'].every((key) => other[key] === named[key]))) some.push(named);
+      if (!has(some, named)) some.push(named);
     };
     const byRow = new Map();
     /** Names a step that a test lost, by what it does there: one that a row gave its values is told of that, and not of its table. */
@@ -389,33 +415,49 @@ function weighOver(read, { near, seen, allRan, wholeOf, cameBack, comesBack, bac
     for (const each of allRan(true).filter((one) => !still.has(wholeOf(one)) && !stood(one))) {
       const { one, state } = each;
       const back = [];
-      for (const { was, stays, isLost, gone, sure, fewer, isKept } of lost.lostBy(each)) {
+      for (const { was, stays, isLost, gone, sure, fewer, isKept, isOther, isShut } of lost.lostBy(each)) {
         if (stays()) continue;
         const all = under.says(was);
-        const open = all.length > 0 || lost.placeOf(each).some.length === 0 ? NONE : under.mayBeOf(was, one.file, seen(one, true));
-        const mayTell = () => under.mayTell(seen(one, true), boundOf(was));
+        // Of the test put back itself, what the base's own test says is no lost step.
+        const isPutBack = one.file === file && mine.some(({ path }) => path === one.path);
+        // What a running test said itself is told there too where the base's own test says it: that may have been said so in both.
+        const isWhole = was.name === null && !isPutBack;
+        const open = all.length > 0 || lost.placeOf(each).some.length === 0 ? NONE : under.mayBeOf(was, one.file, seen(one, true), isWhole);
+        const mayTell = () => under.mayTell(seen(one, true), boundOf(was), isWhole);
         // Whether it is lost is asked only of what has to do with what stands there.
-        if ((all.length + open.length === 0 && !mayTell()) || !isLost()) continue;
+        const old = all.length > 0 || isPutBack ? NONE : under.holds(was);
+        if (all.length + open.length + old.length === 0 && !mayTell()) continue;
+        if (!isLost()) {
+          // The test put back may be the one that says it by itself still.
+          if (!isPutBack && isOther()) [...all, ...old].filter(({ name }) => name === null).forEach(tellOf(one));
+          continue;
+        }
         const by = byRow.get(lineIn(one, was))?.findLast((each) => each.isLost())?.row ?? one;
         const there = all.filter((found) => !lost.isBehindSame(each, was, found));
         // What a test put back did by a helper is that helper's own change where the base's test does it so too by now, and is told where no running test does it.
-        if (there.length > 0 && was.name !== null && one.file === file && mine.some(({ path }) => path === one.path) && under.says(was, true).length === 0) {
+        if (there.length > 0 && was.name !== null && isPutBack && under.says(was, true).length === 0) {
           if (!seen(one, true).surelyRun().has(`${was.file}\n${was.name}`)) there.forEach(tellOf(by));
           continue;
         }
         const place = there.find((found) => isVery(each, was, found));
-        const stands = (at) => ({ stands: { step: { key: was.key }, place: at.place(), one: by }, load: loaded() });
+        const stands = (at, more) => ({ stands: { step: { key: was.key }, place: at.place(), one: by, ...more }, load: loaded() });
         // One test says it another way where the others of its file say it still: that is told by its place.
         if (place && sure() === SURE && !isKept()) return stands(place);
         if (place && fewer() && back.push(was.step) * 2 > stepsOf(one).length) return stands(place);
-        if (there.length + open.length > 0 && sure() !== NOT) [...there, ...open].forEach(tellOf(by));
+        // One that is switched off where it stood is no other way to say it, whoever does it still, and whether or not the base's own test says it there too.
+        // A helper may do it for some tests alone since, and then it is told first.
+        const shut = isShut() ? [...there, ...old].filter((found) => !lost.isBehindSame(each, was, found) && isVery(each, was, found)) : NONE;
+        if (shut.length > 0 && was.name === null) return stands(shut[0], { isShut: true });
+        shut.forEach(tellOf(by, true));
+        if (old.length > 0 && sure() !== NOT) old.filter((found) => ((sure() === SURE && isVery(each, was, found)) || found.name === null)).forEach((found) => tellOf(by, sure() === SURE && isVery(each, was, found))(found));
+        if (there.length + open.length > 0 && sure() !== NOT) [...there, ...open].forEach(tellOf(by, Boolean(place) && sure() === SURE));
         // What a helper does another way since is no step of the test, unless it surely does that no more.
         if (there.length < all.length || gone() < (was.name === null ? MAY : SURE) || !mayTell()) continue;
         const like = [];
         const { step, then, nows: some } = askedOf(each, was);
         // A step that only may be done still is asked for as if it stood there no more.
         const nows = gone() === SURE ? some : some.map((steps) => steps.filter(({ key }) => key !== was.step.key));
-        backIn(step, then, nows, { ...seen(one, true), ...under.like(seen(one, true), (found) => like.push(found)) }, { state, file: was.file }, nows.length === 0 && theirs(one));
+        backIn(step, then, nows, { ...seen(one, true), ...under.like(seen(one, true), (found) => like.push(found), isWhole) }, { state, file: was.file }, nows.length === 0 && theirs(one));
         // What the other tests of its file do is asked last: that is most to read.
         if (like.length === 0 || sure() < MAY) continue;
         // What runs one of them is no place of its own.
@@ -453,7 +495,9 @@ function weighOver(read, { near, seen, allRan, wholeOf, cameBack, comesBack, bac
       const left = new Set(then.flatMap(({ one }) => fileAt('', by).by.get(one.path) || likeOf(one)));
       return [then.map((each) => readOf(each)), [...left].map((one) => readOf({ one, state: '' }))].map((some) => [...new Set(some)].sort());
     };
-    const may = [...told.values()].sort((one, two) => (one.at.file === two.at.file ? one.at.line - two.at.line : one.at.file < two.at.file ? -1 : 1));
+    // A test that surely lost the step of a place is told so there, and not once more as one that may have.
+    const rests = [...told].map(([key, place]) => ({ ...place, tests: place.tests.filter((named) => !has(surely.get(key)?.tests ?? NONE, named)) })).filter(({ tests: some }) => some.length > 0);
+    const may = [...surely.values(), ...rests].sort((one, two) => Number(two.lost ?? 0) - Number(one.lost ?? 0) || (one.at.file === two.at.file ? one.at.line - two.at.line : one.at.file < two.at.file ? -1 : 1));
     return { came, may, rest: rest.size, read, readsOf, load: loaded() };
   };
 }
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-walk.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-walk.cjs
index 37e18668..5ba81c0f 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-walk.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-test-walk.cjs
@@ -15,7 +15,7 @@ const { held, heldIn } = require('./run-test-states.cjs');
 const NONE = [];
 
 /** Walks over the `states` of the files of an item, by what a name gives and leads to there, as `followedOver` reads it. */
-function walkOver({ load, ownAt, wholesAt }, { defaultOf, insideOf, leadsOf, leadsTo, madeIn, mayLeadTo, namesOn, runnersOf, runsAt, sourcesOf, stepsAt, takenOf }) {
+function walkOver({ load, ownAt, wholesAt }, { defaultOf, insideOf, isStarted, leadsOf, leadsTo, madeIn, mayLeadTo, namesOn, runnersOf, runsAt, sourcesOf, stepsAt, takenOf }) {
   const [numbers, marks, order, spots, wholes, runners, alone, steps, turns] = [new Map(), [], [], ...Array.from({ length: 5 }, () => new Map()), new WeakMap()];
   let turn = 0;
   const numberOf = (name) => held(numbers, name, () => marks.push(0) - 1);
@@ -24,15 +24,17 @@ function walkOver({ load, ownAt, wholesAt }, { defaultOf, insideOf, leadsOf, lea
   const spotsOf = (state, targets) => [...new Set(targets.map(([file, name]) => spotOf(state, file, name)))];
   /**
    * What a walk asks of a step of `file`: the names it says, `says`, where those lead, `leads`, and where they may, `may`. Files with one text have the same
-   * steps, which lead elsewhere from each, and of which a walk does one: `last` holds the walk that met it.
+   * steps, which lead elsewhere from each, and of which a walk does one: `last` holds the walk that met it. `starts` tells whether it is done only where its
+   * file is started by itself.
    */
   const partOf = (state, file, step) => held(heldIn(steps, state, file, () => new WeakMap()), step, () => {
-    let [says, leads, may] = [null, null, null];
+    let [says, leads, may, starts] = [null, null, null, null];
     return {
       step, file, last: held(turns, step, () => ({ met: 0 })),
       says: () => (says ??= (({ names, fields }, made) => [...new Set([...names.keys(), ...fields])].filter((name) => !made.has(name)).map(numberOf))(leadsOf(step), new Set(madeIn(step)))),
       leads: (beside) => (leads ??= spotsOf(state, leadsTo(state, file, step, beside))),
       may: () => (may ??= spotsOf(state, mayLeadTo(state, file, step))),
+      starts: () => (starts ??= [...step.waits, step.said.join(' ')].some(isStarted)),
     };
   });
   /** Steps that stand by a `name` of a file, each behind the functions it stands in, `inside`. */
@@ -67,7 +69,7 @@ function walkOver({ load, ownAt, wholesAt }, { defaultOf, insideOf, leadsOf, lea
    * What the steps `some` of `file` run in a state, and what that does in turn: each step once, `step`, with its `file`, the `name` it is done by and those
    * `beside` it, and `far`, whether nothing shows that it is run. A call that `made` tells of by its text is not followed from those steps, which stand
    * `beside` others where they are not all that their test does: what those say of a name tells what an import in the test takes by it. What only may be run
-   * is left out where `sure` is set.
+   * is left out where `sure` is set, and what a file does only where it is started by itself, `if (require.main === module) {`.
    */
   return (state, file, some, made = null, beside = some, sure = false) => {
     turn += 1;
@@ -103,7 +105,7 @@ function walkOver({ load, ownAt, wholesAt }, { defaultOf, insideOf, leadsOf, lea
       return [...names.keys()].filter((number) => marks[number] === mark && order[number] > many).sort((one, two) => order[one] - order[two]);
     };
     const place = (one) => {
-      if (one.part.last.met === mark) return;
+      if (one.part.last.met === mark || (sure && one.part.starts())) return;
       one.part.last.met = mark;
       if (isSaid(one)) enter(one); else waiting.push(one);
     };
```
