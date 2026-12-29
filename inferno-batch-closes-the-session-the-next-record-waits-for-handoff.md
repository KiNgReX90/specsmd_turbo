# Handoff: a batch closes the session the next record waits for because another of its tests runs by itself, also where that test waits for no machine

Row 0ge, at main `9a4f7c39`. Its scripts named here read the same on this branch at `3ba08e73`, on which the diff below applies. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`.

## What is wrong

The records of one tree share one turn on the test machine: a batch leaves its `mutate.session` open for the record that waits behind it (`S/run-record-turn.cjs`). `runAll` closes it instead as soon as one entry of the batch runs in place (`S/run-mutate-batch.cjs:331`):

```js
if (!out.stopped) out = closeOnce(hs, !here.some((e) => wrapped(hs, e)));
```

On a host with `mutate.run`, `wrapped` counts every entry in place as the wrapper's, except a plain check. That is right where the entry waits for the slot the session holds: it lost its verdict there before (row 0fp, `b31ba327` and `8cfe68d1`). Two kinds of tests wait for no such slot, and the session could run both:

- one the reviewer wrote behind the wrapper by hand, in a form the host sends past the line of the long runs,
- one that `mutate.wrapped` marks, so it runs as written on the machine the record runs on.

The light tests are done in one to three minutes. The next record then joins the line of the long runs at its end.

## Evidence

The first host, records on Delta, the session on Beta, the night of 28 to 29 December 2026. All times are UTC.

| Intent | The batch | Its session closed | What ran behind it | The next record's own open |
| --- | --- | --- | --- | --- |
| `a-scan-reads-every-lock-and-member-and-opens-no-path-of-a-stranger` | `20261228T214148Z`: five cargo mutants and one `node --test` in the session it was left | 21:53:53 | one vitest test behind the wrapper by hand, twice, to 21:55:19 | place 9 of 9 at 21:55:41, open at 00:17:43: **142 minutes**, and it ended there only because somebody put it first by hand |
| `a-check-tells-every-product-what-it-found` | `20261228T231946Z`: three Playwright mutants in the session it was left | 23:24:30 | nine vitest mutants in place, through no wrapper, to 23:27:13 | from 23:27:18 to 01:24:51: **118 minutes** |

- In both a record of the same tree stood waiting when the session closed. The four records of the first intent had started within seven seconds, and the first of them had waited 54 minutes for that session.
- The two light runs of the first intent got their turn at once, while eight and nine long runs waited for the same machine.
- Of the 428 batches Delta still holds, four closed their session and then ran a test by themselves. Behind two of them a waiting record had to open a session of its own, and those are the two above.
- Nothing went red. The cost is 4.3 hours of waiting in one night.

## How to fix

An optional key, `mutate.session.joins`: a regex of the tests that run by themselves, as the reviewer wrote them, and that the session can run as well. The rest of the command is the test.

- A test it marks runs in the session that the batch has for its other entries. Then nothing of the batch runs in place, and the session goes on to the next record.
- It opens no session and counts for no `from`. A batch of light tests alone runs as it does now and waits in no line.
- A batch with an entry that neither `match` nor `joins` reaches closes its session as it does now.
- Without the key nothing changes.

**Decided, with what was weighed against it:**

- Running those entries before the session opens: in both cases above the session was left to the batch, so it held the machine already.
- A key that says "this test waits for no slot", so the session stays open beside it: a light run can still be queued behind the long run that the session is.
- A wider `match`: a review of light tests alone would then open a session and stand in the line of the long runs (row 0eu).

**What stays.** A record whose tests `joins` alone marks is left no session (`mayUse` in `S/run-record-turn.cjs`), since it needs none.

**Does any check run on less.** No. Each mutant is judged by the same command against the same bytes, in the copy the session holds. Only the place differs, and the host says by the regex which tests can run there.

**Tried.** With the diff below `run-mutate-session.test.cjs` gives 32 of 32 and `run-mutate-session-paths.test.cjs` 13 of 13, on git 2.43.0 without a global git config. With this diff and that of row 0gf together, the 92 script suites that read a fold, the session key or a config are green. The three new tests are red on the tip. Four breaks of the change were tried, and each turns at least one of them red. With the key, both batches above have nothing left in place: 6 and 1 in the first, 3 and 9 in the second.

**What a host does until then.** In a review that holds one long test every other test is written bare, and its record starts with a config whose `mutate.wrapped` lets no bare test run in place. Then all of them run in the one session.

```diff
--- a/src/flows/inferno/agents/orchestrator/config.example.yaml
+++ b/src/flows/inferno/agents/orchestrator/config.example.yaml
@@ -141,6 +141,7 @@ wiring:                           # optional: per kind (command, table or event)
 #     run: "tools/remote-test.sh run"          # runs INFERNO_TEST in the session; its output and exit code are the test's, and 137 when its machine ended a process of the run, as under mutate.run
 #     close: "tools/remote-test.sh close"      # gives the session and the slot up; it runs on every exit once open started, and in the next step that reads the tree when a kill skipped it, so it exits 0 when nothing is open
 #     from: 4                                  # optional: the least number of a batch's mutants the wrapper serves for which a session is worth opening, a whole number of 1 or more; a session says nothing about its length, so a host that lets a short command go before the long runs cannot do that for one; a batch of fewer runs each test through the wrapper by itself, as without session, and its Rust mutants still share one build; a session an item record left open serves the record behind it whatever the count; without it every batch opens one
+#     joins: '^~/tools/remote-test\.sh \S+ '    # optional: a regex in single quotes of the tests that run by themselves, as the reviewer wrote them, and that the session can run as well, such as one behind the wrapper by hand or one mutate.wrapped lets run in place; the rest of the command is the test; one it marks opens no session and counts for no from, and runs in the one its batch has for another mutant, so nothing of the batch waits elsewhere while the next item record waits for that session
 #   run: "tools/remote-test.sh {tree} {test}"   # optional: the wrapper every mutant test runs through, so a reviewer writes the bare test and the host decides the machine; {tree} and {test} each go in once as one single-quoted shell word, a test that already starts with the wrapper's own words runs as written, session.match reads the wrapped command, and the wrapper passes INFERNO_MUTANT on to the test; {test} is one shell word, so the wrapper runs its last argument under a shell, and a wrapper that runs its arguments as a command line takes the key as "<wrapper> {tree} bash -c {test}"; when the test machine ended a process of the run (a memory guard, the kernel), the wrapper says so in one line and exits 137, whatever the test exited with, since only it can see that and a red beside a kill reads as a caught mutant; a run it stops at its own cap exits 124 or 137, and one that ran nothing ends as verification.refused names, and none of the three has a verdict
 #   wrapped: '^(?:\w+=\S* +)*"?(?:~|/home/dev/acme-shop)/tools/remote-test\.sh"? '   # optional, beside run: a regex in single quotes of the other ways recorded tests already spell the wrapper (an environment prefix, its absolute path or its path under ~, in double quotes); a test it matches at its start, as the reviewer wrote it, runs as written beside one that starts with the wrapper's own words; without it only those words count
 #   no_tests:                     # optional: regexes, each in single quotes, of what the host's runner prints when its filter selected no test and it exits 0 all the same; a mutant's run whose log one matches reads no verdict (its test selects no test), never a survivor; cargo and vitest are read without the key, and node --test, which counts the test file itself as passed, only through it
--- a/S/run-mutate-batch.cjs
+++ b/S/run-mutate-batch.cjs
@@ -57,7 +57,7 @@ const { runHere } = require('./run-mutate-oom.cjs');
 const { reseal, sealOf, unseal } = require('./run-mutate-seal.cjs');
 const {
   askAsIs, hostVerdict,
-  closeOnce, hostSession, inSession, joinLeft, noVerdict, openOnce, runIn, sessionOf, sessionTests, syncBack, syncBuild, unsealedVerdict,
+  closeOnce, hostSession, inSession, joinLeft, joinTests, noVerdict, openOnce, runIn, sessionOf, sessionTests, syncBack, syncBuild, unsealedVerdict,
 } = require('./run-mutate-session.cjs');
 const { commandOf, hostOf } = require('./run-mutate-host.cjs');
 const { leftBehind, settle, snapshot } = require('./run-mutate-left.cjs');
@@ -314,7 +314,7 @@ const wrapped = (hs, e) => (hs.carried && (!e.check || Boolean(e.exit))) ||
 async function runAll(session, sealed, entries, plans, groups) {
   const verdicts = new Map();
   const hs = hostSession({
-    session, sealed, hosted: groups.hosted, carried: Boolean(groups.host.run), tests: groups.tests, checks: groups.host.checks, verdicts, signalled,
+    session, sealed, hosted: groups.hosted, carried: Boolean(groups.host.run), tests: groups.tests, joins: groups.joins, checks: groups.host.checks, verdicts, signalled,
     config: groups.config, missing: new Map(), asIs: new Map(), asIsBuilds: 0,
     turn,
   });
@@ -417,7 +417,9 @@ async function batch(options) {
   const entries = readBatch(tree, file).map((e) => sendCheck(host, placed(host, e, place), place));
   const hosted = sessionOf(config);
   const plans = planAll(tree, entries, hosted);
-  const groups = { hosted, host, config, tests: sessionTests(hosted, entries.filter((e) => !e.check || e.exit), plans) };
+  const served = entries.filter((e) => !e.check || e.exit);
+  const tests = sessionTests(hosted, served, plans);
+  const groups = { hosted, host, config, tests, joins: joinTests(hosted, served, tests) };
   // What git calls changed before the first write: the batch file and the review being recorded.
   const before = snapshot(tree);
   const session = openSession(tree);
--- a/S/run-mutate-session-paths.test.cjs
+++ b/S/run-mutate-session-paths.test.cjs
@@ -201,6 +201,8 @@ test("the mutate block config.example.yaml documents parses once it is uncomment
   const hosted = sessionOf(config);
   for (const key of ["open", "send", "run", "close"]) assert.equal(typeof hosted[key], "string", key);
   assert.equal(hosted.from, 4);
+  const byHand = "~/tools/remote-test.sh . node --test test/a.test.mjs";
+  assert.deepEqual([hosted.joins, hosted.match].map((marks) => marks.test(byHand)), [true, false], "a test behind the wrapper by hand may join it");
   const reached = hosted.match.exec("tools/remote-test.sh . node --test test/a.test.mjs");
   assert.equal(reached && reached.index, 0);
   assert.equal(hosted.match.exec("node --test test/a.test.mjs"), null);
--- a/S/run-mutate-session.cjs
+++ b/S/run-mutate-session.cjs
@@ -26,7 +26,12 @@
  * a host without a session, and Rust entries keep their one shared build. A session the record before
  * left open serves such a batch too, since it waits for nobody any more (`joinLeft`).
  *
- * An entry whose test command `match` does not reach runs in place as before. `match` reads the
+ * The optional `joins` is a regex of tests that run by themselves, as the reviewer wrote them, and that the
+ * session can run as well: one behind the wrapper by hand, or one the host lets run in place. The rest of the
+ * command is the test. One it marks opens no session and counts for no `from`. It runs in the one the batch
+ * has for its other entries, so nothing of the batch waits elsewhere while the next record waits for that session.
+ *
+ * An entry whose test command neither reaches runs in place as before. `match` reads the
  * command as `mutate.run` wrapped it (run-mutate-host.cjs), and a session of a test the key wrapped
  * runs the test as written. The session opens, on a whole tree, at the first entry it serves and
  * closes once after the last. A shared Rust build it serves sends its switched files and every path
@@ -63,17 +68,31 @@ const UNSEALED = 'the batch stopped, since a seal could not be put back';
 
 /** Refuse a `mutate.session` this runner cannot use, naming the file. */
 function validateSession(mutate, file) {
-  const { from, ...strings } = Object(mutate.session);
-  validateSessionKey(from === undefined ? mutate.session : strings, 'mutate.session', KEYS, file);
+  const { from, joins, ...strings } = Object(mutate.session);
+  validateSessionKey(from === undefined && joins === undefined ? mutate.session : strings, 'mutate.session', KEYS, file);
   if (from !== undefined && !(typeof from === 'string' && /^[1-9]\d*$/.test(from))) {
     throw new lib.RunError(`mutate.session.from in ${file} must be a whole number of 1 or more.`, 'BAD_CONFIG');
   }
+  if (joins !== undefined) validateJoins(joins, file);
+}
+
+/** Refuse a `mutate.session.joins` that is no regex, or one an empty test matches: it would mark every test. */
+function validateJoins(joins, file) {
+  const bad = (what) => new lib.RunError(`mutate.session.joins in ${file} must be ${what}.`, 'BAD_CONFIG');
+  if (typeof joins !== 'string' || joins.trim() === '') throw bad('a non-empty regex');
+  let marks;
+  try {
+    marks = new RegExp(joins);
+  } catch (error) {
+    throw bad(`a regex (${error.message})`);
+  }
+  if (marks.test('')) throw bad('a regex that an empty test does not match, or every test reads as one the session may run');
 }
 
-/** The session a config names, with its regex compiled and `from` a number, 1 without the key, or null. */
+/** The session a config names, with its regexes compiled, `joins` null without the key, and `from` a number, 1 without it, or null. */
 function sessionOf(config) {
   const session = config.mutate && config.mutate.session;
-  return session ? { ...session, match: new RegExp(session.match), from: Number(session.from || 1) } : null;
+  return session ? { ...session, match: new RegExp(session.match), joins: session.joins ? new RegExp(session.joins) : null, from: Number(session.from || 1) } : null;
 }
 
 /**
@@ -93,9 +112,15 @@ function sessionTests(hosted, entries, plans) {
   return tests;
 }
 
+/** The entries whose test, as written, `joins` marks and `match` did not reach, each as `{ e, test }`, `test` what the session runs for it. */
+function joinTests(hosted, entries, tests) {
+  if (!hosted || !hosted.joins) return [];
+  return entries.filter((e) => !tests.has(e.k)).map((e) => ({ e, test: reach(hosted.joins, e.test) })).filter(({ test }) => test !== null);
+}
+
 /**
  * The one session of a batch, not open yet. `ctx` holds the batch's journal session, the seal, the
- * session key, the tests `sessionTests` gave, the host's checks, the verdicts to fill and
+ * session key, the tests `sessionTests` gave, those `joinTests` gave, the host's checks, the verdicts to fill and
  * `signalled`, and `turn`, which hands a session on (run-record-turn.cjs). It gathers the notes to
  * print and the count of sessions opened. `lost` is the
  * verdict every entry still to run in it reads once it cannot serve one, and `missed` the one the
@@ -152,12 +177,20 @@ function openOnce(hs) {
 
 /**
  * Before anything runs: a batch of fewer entries than `from` takes over the session the record before left open, and
- * where none serves it, no entry has one, so none of them opens it. `{stopped}` when the batch must stop, `{}` otherwise.
+ * where none serves it, no entry has one, so none of them opens it. Where the batch has one, the tests that may join it do.
+ * `{stopped}` when the batch must stop, `{}` otherwise.
  */
 function joinLeft(hs, plans) {
-  if (hs.tests.size === 0 || hs.tests.size >= hs.hosted.from) return {};
-  const taken = takeLeft(hs);
-  if (hs.started) return taken;
+  if (hs.tests.size === 0) return {};
+  const enough = hs.tests.size >= hs.hosted.from;
+  const taken = enough ? {} : takeLeft(hs);
+  if (enough || hs.started) {
+    for (const { e, test } of hs.joins) {
+      hs.tests.set(e.k, test);
+      if (!e.rust) plans.set(e.k, { form: 'session' });
+    }
+    return taken;
+  }
   for (const k of hs.tests.keys()) if (plans.get(k).form === 'session') plans.set(k, { form: 'classic' });
   hs.tests = new Map();
   return taken;
@@ -329,6 +362,6 @@ function closeLeft(tree, entry, journal) {
 
 module.exports = {
   askAsIs, hostVerdict,
-  closeLeft, closeOnce, hostSession, inSession, joinLeft, noVerdict, openOnce, runIn, sessionOf, sessionTests, syncBack, syncBuild,
+  closeLeft, closeOnce, hostSession, inSession, joinLeft, joinTests, noVerdict, openOnce, runIn, sessionOf, sessionTests, syncBack, syncBuild,
   unsealedVerdict, validateSession,
 };
--- a/S/run-mutate-session.test.cjs
+++ b/S/run-mutate-session.test.cjs
@@ -420,6 +420,62 @@ test("a session goes to nobody while an entry in place goes through the wrapper,
   }
 });
 
+// A test written behind the wrapper by hand runs by itself, and so does one the host lets run in place. Beside an entry of the
+// session it ran after the close, and the record that waited behind the batch then joined the machine's line at its end.
+const byHand = (inner) => `node ./remote.cjs direct ${inner}`;
+const JOINS = "    joins: '^node \\./remote\\.cjs direct |^(?=node check\\.cjs )'\n";
+const beta = (test) => ({ criterion: "AC2", file: "src/m.txt", line: 2, find: "2", replace: "8", test });
+
+test("a test mutate.session.joins marks runs in the session another entry opens, and by itself in a batch that opens none", (t) => {
+  for (const test of [byHand(checks("beta = 2")), checks("beta = 2")]) {
+    const f = sessionTree(t);
+    const config = outsideConfig(f, `${CONFIG}${JOINS}`);
+    const both = sessionBatch(f, [beta(test), THREE[0]], { config, json: true });
+    assert.equal(both.code, 0, both.out + both.err);
+    assert.deepEqual(both.payload.entries.map((e) => [e.criterion, e.form, e.caught]), [["AC2", "session", true], ["AC1", "session", true]]);
+    assert.deepEqual([count(f, "open"), count(f, "run"), count(f, "direct"), count(f, "close")], [1, 2, 0, 1]);
+    const alone = sessionBatch(f, [beta(test)], { config, json: true });
+    assert.deepEqual(alone.payload.entries.map((e) => [e.form, e.caught]), [["classic", true]]);
+    assert.equal(count(f, "open"), 1, "the light one opens none");
+    // Three that may join make no batch of four: they wait in no line, so they are no reason to open one.
+    const few = sessionBatch(f, [THREE[0], beta(test), { ...beta(test), criterion: "AC3" }, { ...beta(test), criterion: "AC4" }],
+      { config: outsideConfig(f, `${FROM}${JOINS}`), json: true });
+    assert.deepEqual(few.payload.entries.map((e) => e.form), ["classic", "classic", "classic", "classic"]);
+    assert.equal(count(f, "open"), 1);
+    assertWhole(f);
+  }
+});
+
+test("a session goes on to the next record from a batch whose other tests joined it, one it was left too", async (t) => {
+  const named = "  wrapped: '^node \\./remote\\.cjs direct |^node check\\.cjs beta'\n";
+  for (const [joins, ran, goes] of [[JOINS, ["open", "run", "run", "run", "run"], 1], ["", ["open", "run", "run", "close", "direct", "direct"], 0]]) {
+    const f = sessionTree(t);
+    const handed = [];
+    t.mock.method(turn, "handOn", (...args) => handed.push(args) > 0);
+    const { result } = await behind(t, f, { more: [beta(byHand(checks("beta = 2")))], own: { ...THREE[0], test: checks("alpha = 1") }, body: `${through(4, named)}${joins}` });
+    assert.deepEqual(result.payload.entries.map((e) => e.caught), [true, true], result.out.join("\n"));
+    assert.deepEqual(calls(f, null, null).map((call) => call.call).filter((call) => call !== "send"), ran);
+    assert.equal(handed.length, goes);
+    t.mock.restoreAll();
+    assertWhole(f);
+  }
+});
+
+test("mutate.session.joins is a regex no empty test matches, refused by name otherwise, and a --config file inherits it", (t) => {
+  const f = sessionTree(t);
+  const own = path.join(f.tree, ".specs-inferno", "config.yaml");
+  fs.mkdirSync(path.dirname(own), { recursive: true });
+  const selected = outsideConfig(f, "worker:\n  model: x\n", "selected.yaml");
+  const reads = (joins) => {
+    writeFile(own, `${CONFIG}    joins: ${joins}\n`);
+    return readConfig(f.tree, selected);
+  };
+  assert.equal(reads("'^bare '").mutate.session.joins, "^bare ");
+  for (const [joins, what] of [["''", "a non-empty regex"], ["'('", "a regex \\(.+\\)"], ["'^(?:bare )?'", "a regex that an empty test does not match, .+"]]) {
+    assert.throws(() => reads(joins), { code: "BAD_CONFIG", message: new RegExp(`^mutate\\.session\\.joins in \\S+ must be ${what}\\.$`) }, joins);
+  }
+});
+
 for (const [why, act, rel] of [
   ["whose copy is not the tree", "", "src/other.txt"],
   ["that refuses the ledger's paths", "send@1=fail", ".specs-inferno/note.md"],
```
