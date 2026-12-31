# Handoff: an answer for a test put back is held by a script that ends its own process, and climbs the same callers again for each place

Row 0gp, read at this branch's `650543ec`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Written at 03:42Z on 2026-12-31, with what the first host measured until then.

**What this row asks: a diff on `650543ec` that is written and tried, with its tests.** The first host found points 1 to 3 on its item while 0gn was built, on the diff of 0gn as it was printed then, point 4 on `650543ec` with the rest of this diff, and point 5 by running the suite of `650543ec` on node 24.

## What is wrong

1. **What a script does only where it is started by itself counts as done by an import.** `hinders` (`S/run-test-lost.cjs`) asks the walk what a line before a step surely runs, and the walk gives it all that the taken files do by themselves (`aloneIn` in `S/run-test-walk.cjs`). In the first host `app.reset()` leads to `scripts/tester/package-windows.mjs:437` and `desktop-pointer-windows.mjs:340`: a `process.exit` under `if (startedAsCli(import.meta.url)) {`. So every line that starts the app reads as the end of the test. Where that line is written another way, or stands there once more, each step behind it that hangs on the app reads as surely gone.
2. **All callers of a step are climbed again for each place that is found.** `callsIn` (`S/run-test-done.cjs:472`) goes up from the step to what the test says itself, through up to 450,000 callers, each time `isVery` asks it.
3. **What an entry under the skip says is worked out again for each test.** `saidAt` (`S/run-test-under.cjs`) reads the values, the names and the text of each entry anew for each test whose running steps are others, though only `names`, `far` and `near` hang on that.
4. **What no running test hands on of a lost step is worked out for each place and each sign.** `inPart` in `S/run-test-under.cjs:281` asks `left(step, went, more)` anew each time, with the same three things: half of what is left of the loop on `650543ec`, by a profile of 25 s.
5. **On node 24 a small heap still ends the process without a word.** `S/run-test-limit.cjs` takes 3 times 16 MB of `heap_size_limit` for what is new. Node 24.14.1 keeps 3 times 64: with `--max-old-space-size=90` its limit is 282 MB, where node 20 says 138. So the guard counts on 234 MB for what stays, and node ends at 90. That holds for each heap under some 1.3 GB.

## Evidence

Item `rtc-the-answering-cases-are-repaired` of the first host, on its real commits, past the limit.

- **Point 1 is a false hold.** After 1,258 s and 172.9 million: `"t . wait ( 'settings-modal' , { element : true } )" of "TC-223 ..." stands under that very skip at integration/checklist.test.mjs:637`. TC-223 does that wait still, four times, by `setBackgroundWatch` and `openSettings`, with no condition. What changed is the line before it: `app.reset({ env: { GRYPE_DB_AUTO_UPDATE: 'true', SKOFT_CRA_SCANNER_DATABASE_WARM_UP_SECONDS: '2' } })` says `...witnessedWarmUp(2)` for the last of these now.
- A run that writes every line that would hold, and reads on, had ten of them at test 306 of 912: all of that one test, and all by those two scripts. No line of another kind.
- **Small files show it**, in the test of the diff: a `desk.cjs` whose `start` calls `boot` of `lane.cjs`, and in `lane.cjs` a `process.exit(1)` under `if (require.main === module) {`. Red at `650543ec` for all seven ways to say that.
- **Point 2 was the whole cost of the slow tests.** One test took five minutes, 96% of it in `callsIn`. With it turned round, 48 tests of the last loop took 87 s, where 24 took ten minutes. That was on the diff of 0gn, whose `callsIn` is the one of `650543ec`.
- **Point 5 is red at `650543ec` on node 24.14.1**, which the machines of the first host have, three of them read: one test of `S/run-item-proof-most.test.cjs` and one of `S/run-test-limit.test.cjs`, each a process that died with `Reached heap limit`. With 115 of 128 MB in use node 24 lives on, so nine tenths of what the flag sets is a good end there too.
- **Point 3** was 40 to 43% of what was left of a test, by two profiles of 20 s.

## How to fix

**The diff below.** With node 24.14.1, 114 of the 118 test files of this reading, its answers and `verify-item` are green on it, the two of point 5 since its mend, which was run with eight of these files. Point 4 came last and was run with `run-test-under` and `run-test-answer`. The last four, the large ones, still ran when this was written. On two made trees its answers are those of `650543ec` byte for byte. Its reach in the rest of the suite was not tried.

- `isStarted` tells an `if` that holds only where its file is started by itself: `require.main === module`, `import.meta.main`, its own path beside another by `===`, or a call that is given `import.meta.url` alone, each also behind `&&`. A `||`, a `!` or an `else` there reads as before. The walk leaves such steps out only where `sure` is set, and only `hinders` asks that. A step behind such a line is told under `may` now, where something before it changed.
- `leadsOver` (`S/run-test-leads.cjs`) reads once, down from what the test says itself, which of that leads to each step. Held against the climb at 1,816 steps of real tests of the first host, 616 of them led to by more than one: 0 differ. It is a file of its own since `S/run-test-done.cjs` stands at 499 lines.
- `viewOf` keeps what an entry says by its step, its file, its place and what stands around it. Over five real test files of the first host the whole outcome was the same to the letter with and without points 2 and 3, 130 KB of it.
- `leftNow` keeps that for the one ask. `left` only reads, so no answer changes.
- `roomOf` takes what `--max-old-space-size` sets as it stands, on any node. With no such flag it takes three times 64 MB off the limit, which is 3% too careful on node 20. The largest heap that was filled with it had 2 GB: it ended with the word at 1,937 MB.

Its comments and names are yours to word.

## The tests, each red first

1. `S/run-test-started.test.cjs`: for each of the seven ways, a set-up with another value and one more set-up: free, and told under `may`. And eight that stay held: a condition of another kind, `!==`, `||`, `!`, the `else` of it, `import.meta.url.startsWith(...)`, `if (process.argv[1])`, and a function that ends the test by its own condition. The first two are red at `650543ec`, the others green.
2. `S/run-test-leads.test.cjs`: each step of the test that leads to one of a helper, by whatever way, helpers that call each other in a circle, and 300 steps asked one by one: each caller is read once.
3. The heap tests of `S/run-item-proof-most.test.cjs` and `S/run-test-limit.test.cjs` on node 20 and on node 24. They ask the node they run on for its limit now. Only node 24.14.1 was tried here.
4. The answers on the made trees stay what they are at `650543ec`, `may` included.

**The seven mutes of row 0gi stay the condition**, each held with an answer given.

**Does any check run on less.** No step that runs is asked less. A step behind a line that no import ever does is told under `may` where it was refused.

**What a host does until then.** The item waits. There is no way round it: the line is false, and an answer cannot say so.

## The diff, on `650543ec`

```diff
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
index 3bb38c54..abaffee8 100644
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
@@ -135,14 +150,7 @@ function underOver(states, { walk, leads, valuesOf }, { callsIn, doneIn, paramsA
     const { state, file } = at;
     const isAlone = ({ step, file: by, name }) => !(ran.has(`${by}\n${name}`) && isDone(step));
     const entry = (step, by, does, beside, around = NONE) => {
-      // `import { waits as land }`: `land(1)` says it.
-      const heads = step.waits.filter((text) => AROUND.test(text));
-      const taken = wordsOf(step).flatMap((name) => (takesAt(state, by).get(name) || NONE).map(({ own }) => own).filter((own) => own !== name));
-      // `ALL.forEach((what) => waits(what))` is a loop in itself.
-      const loops = [...around, ...heads, step.said.slice(0, step.said.lastIndexOf('=>') + 1).join(' ')];
-      const values = step.said.some((token) => TURNS.test(token)) ? meanOf(step).filter((token) => LITERAL.test(token)) : [];
-      const open = openIn(step).filter((name) => !valuesOf(state, by, name, loops, beside, values));
-      const wider = withMore(step, [...around.flatMap(tokensOf), ...heads.flatMap(tokensOf).filter((token) => LITERAL.test(token)), ...values.flatMap(eitherWay)], [...taken, ...inText(step.said)]);
+      const { wider, ...view } = viewOf(step, state, by, beside, around, file);
       // A call that a running test makes as well is not this one's, nor is what that runs.
       const names = new Set([...step.calls.filter(({ text }) => text === null || !does(text)).map(({ name }) => name), ...wider.names]);
       let all = null;
@@ -151,9 +159,7 @@ function underOver(states, { walk, leads, valuesOf }, { callsIn, doneIn, paramsA
         all ??= { far: allOf(found.map((one) => one.step)), near: allOf(found.filter(isAlone).map((one) => one.step)) };
         return all;
       };
-      const hides = namesOf(meanOf(step)).filter((name) => open.includes(name) || !step.said.includes(name));
-      return { step: wider, base: step, open, hides, made: does, names, far, done: isDone(step), place: () => lineOf({ step, file: by }, state),
-        same: JSON.stringify([by === file ? home.file : by, step.key, step.full, isDone(step), step.waits.map(bare), around, values, open]) };
+      return { ...view, step: wider, base: step, made: does, names, far };
     };
     const own = heldAt(at).flatMap(({ one, heads, steps }) => {
       const around = one ? [one.head.said.join(' '), ...one.gates.filter((text) => AROUND.test(text))] : NONE;
@@ -272,7 +278,10 @@ function underOver(states, { walk, leads, valuesOf }, { callsIn, doneIn, paramsA
       },
       inPart: (step, some, more) => {
         const went = apart(step, some, shared);
-        return went.length === 0 ? null : ask((some) => tellingOf(some, step, went), (each) => toldIn(step, went, each, each.far(), () => left(step, went, more)) ?? hiddenIn(step, went, each.step, hiddenBy(each)));
+        // The same for each place that is asked, and most of what this costs.
+        let still = null;
+        const leftNow = () => (still ??= left(step, went, more));
+        return went.length === 0 ? null : ask((some) => tellingOf(some, step, went), (each) => toldIn(step, went, each, each.far(), leftNow) ?? hiddenIn(step, went, each.step, hiddenBy(each)));
       },
     };
   };
@@ -300,7 +309,7 @@ function weighOver(read, { near, seen, allRan, wholeOf, cameBack, comesBack, bac
   const lost = lostOver(states, followed, done, { ...went, near });
   // How much was read for an answer: files a name was followed to, the steps there, and the weight of all texts.
   const loaded = () => ({ files: load.files ?? 0, steps: load.steps ?? 0, weight: Math.round(load.weight) });
-  const [digests, bounds, beside, spots] = [new Map(), new Map(), new Map(), new Map()];
+  const [digests, bounds, beside, spots, led] = Array.from({ length: 5 }, () => new Map());
   /** What the test `one` of a state says and stands behind, `gates`, and what it runs beside the product, as one text. */
   const readOf = ({ one, state }, gates = one.gates) => held(digests, JSON.stringify([state, one.file, one.open, gates === one.gates]), () => {
     const steps = [one.head, ...stepsOf(one)];
@@ -315,7 +324,7 @@ function weighOver(read, { near, seen, allRan, wholeOf, cameBack, comesBack, bac
     if (found.far) return false;
     if (was.name === null || found.name === null) return true;
     const calls = found.calls();
-    return [...done.callsOf(each, was)].some((text) => calls.has(text));
+    return held(held(led, done.doneBy(each), () => new Map()), was, () => [...done.callsOf(each, was)]).some((text) => calls.has(text));
   };
   const testAt = ({ state, file, open }) => fileAt(state, file).tests.find((one) => one.open === open);
   /** The steps in whose place the lost entry `was` of a test may stand in other words: with the steps `then` beside it, and `nows`, each the steps in the place of those. */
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
