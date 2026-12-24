# Handoff: a mutant whose run never started, since its host session did not open or the host's wrapper refused the run, is recorded as run with no verdict, so no later record runs it, though the flow keeps every other mutant that never ran owed

Row 0bx. Met on the first host on 2026-11-26 on Omega, at the item review of `scn-a-two-document-pnpm-lock-reads-each-document` in the intent `the-scan-files-what-each-lock-names-and-keeps-its-own-scanner-database`, on the build installed there, `a8873ebb`. The defect stands at the branch's tip `1eb4a145`, whose `src/` holds the build `915c1677`. Widened on 2026-12-22 to a run the host's wrapper refused, with a count over every item record on the host's main (points 6 and 7). A refused run whose log holds a failing test before the refusal takes another path since: it reads as caught, which is row 0dw.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of `915c1677`, whose `src/` the branch's tip `1eb4a145` holds.

## What is wrong

1. **A lost session gives its entries no verdict without a run.** An open that exits non-zero sets `hs.lost` (`S/run-mutate-session.cjs:111`), as a send back that failed does (`S/run-mutate-session.cjs:159`, `:194`). Every entry the session serves after that gets `{ caught: null, ...hs.lost }` and runs nothing (`S/run-mutate-session.cjs:209-211`; `S/run-mutate-batch.cjs:140`). A failed send of the mutant itself does the same for one entry (`S/run-mutate-session.cjs:181`).
2. **The record writes it as an entry that ran.** `runEntries` gives every row without `skipped` its verdict and `ran: true` (`S/run-mutant-runs.cjs:221-227`), and `verdictOf` writes `caught: null` as `caught: none` (`:167`).
3. **No later record runs a `none` entry.** A delta item record runs only an entry with no `caught` or with `caught: no` (`due`, `S/run-review-mutants.cjs:76`). `rearm` (`S/run-review-mutants.cjs:240-246`) runs one again only when it is a bare check written again with `check: true`. The intent review takes over only an item's entries with no `caught` (`owedProposals`, `S/run-mutant-coverage.cjs:106-111`), and a `none` counts for nothing (`S/run-mutant-coverage.cjs:10-11`).
4. **The flow's own rule keeps a mutant that never ran owed.** An entry the batch skipped, because an earlier run of its test found no command, "never ran: it keeps no caught and stays owed" (`S/run-mutant-runs.cjs:221`, `:224-226`; `S/run-mutate-batch.cjs:27-29`, `:199-204`). On a busy tree "nothing runs and each entry loses any verdict it had, so it reads owed" (`S/run-mutant-runs.cjs:172-173`, `:235-238`). An entry whose session never opened did not run either, yet it takes the other path.
5. **So its criterion falls to a hand step.** The record prints `the intent review owes criterion <n> a caught mutant or a checked pin` (`S/run-review-mutants.cjs:113`). The intent reviewer must then write the same mutant again as its own `<item>:<n>` proposal, which `refuseSecond` lets through because it skips `none` entries (`S/run-review-mutants.cjs:282`). A reviewer who misses it costs one more intent record, refused for the gap.
6. **A run the host's wrapper refused takes the same path.** For a check the flow knows such an end: `verification.refused` names the wrapper's last line and `verification.refused_exit` its exit code, and a check that ends so is no verdict and runs again (`S/run-check-refused.cjs:3-19`). The mutant's verdict reads the line at one place, and only to keep a refusal from being called a missing command (`commandMissing`, `S/run-mutate-verdict.cjs:172-174`). The refused run then reads like any red run without a summary (`:47-49`), which a flow test pins (`S/run-mutate-host.test.cjs:206-209`). So a mutant whose test run the wrapper refused becomes `caught: none`, as if it ran.
7. **The record closes clean beside it, and that is by design.** `verdictParts` (`S/run-review-file.cjs:405-431`) refuses a clean verdict only over `caught: no`. A `none` holds its criterion for nobody, and `mutantGaps` (`S/run-mutant-coverage.cjs`) refuses a clean intent review until the criterion has a caught mutant or a checked pin. So nothing ships unproven, with one exception: an item with no test path owes no criterion at all (`if (!item.tested) continue`, `S/run-mutant-coverage.cjs:228`). There the record says that the intent review owes the criterion, and the intent review then closes clean without it. Guard (b) below closes that. For every other item the answer comes late: after the items that build on this one, from a reviewer who reads the item cold, while the reviewer who wrote the mutant was still warm at the item's record.

## Evidence

Omega, branch `inferno-intent/the-scan-files-what-each-lock-names-and-keeps-its-own-scanner-database-20261126T142628Z`, read 2026-11-26 between 21:40Z and 22:05Z.

- The batch's open log, `~/.cache/specsmd-inferno/Skoft_CRA/inferno-intent/<branch>/mutate-batch-20261126T213624Z-1913171-host-session-open.log`, mtime 21:37:05.70Z, whole:

  ```
  remote-run: auto picked beta (beta=QUEUE 0)
  protocol version mismatch -- is your shell clean?
  (see the rsync manpage for an explanation)
  rsync error: protocol incompatibility (code 2) at compat.c(622) [sender=3.2.7]
  remote-run: rsync failed
  ```

- The record, commit `a60eee915` on that branch, `.specs-inferno/intents/<intent>/reviews/scn-a-two-document-pnpm-lock-reads-each-document.yaml`: `verdict: clean`, and the mutants of criteria 1 and 2 each hold `caught: none` with `why: "the session did not open (exit 2 -> <that log>)"`. Neither test ran.
- The open failed on the host, not in the flow, and the host fixes that part. Beta's WSL kernel refused an order-7 allocation for the hv_sock channel of the wsl.exe that the sync's rsync started. Beta's dmesg shows `[520099.573198] kworker/0:0: page allocation failure: order:7`, with `vmbus_alloc_ring` and `hvs_probe` in its trace, at 21:36:35Z after calibration. The host's wrapper then ended with exit 2.
- It was 1 of 13 session opens on Beta from Omega. Three earlier opens of this branch passed: 16:47:04Z and 17:15:26Z on Omega, and 20:52:55Z on Beta. Any host whose machine drops a single open meets this row.

**Counted over the host's main on 2026-12-22**, in every item review record it tracks, with `inferno-manager/caught-none-20261222/count.py` and `late.py` under `~/.local/share/skoft-agents/Skoft_CRA/` on Alpha. 805 records, 4 of which do not parse, hold 7,794 mutants. 43 records closed clean over 116 entries at `caught: none`.

| Why the entry has no verdict | Entries |
| --- | --- |
| The host session did not open, exit 75 in 30 and exit 2 in 12 | 42 |
| The wrapper refused the run, exit 75 | 9 |
| The line it names had changed | about 24 |
| The mutant did not build | 20 |
| The test ended with exit 1 and no summary that reports a failure | 11 |
| A bare check without a verdict | about 6 |
| Exit 127 in 3 and exit 255 in 1 | 4 |

- At least 51 of the 116 never ran, and nothing on the record says so.
- All 116 were answered before their intents shipped: 112 by a mutant the intent review had caught, 4 by a gate mark. 111 of the 112 were caught at once. One survived first, for criterion 4 of `sf-a-manifest-saved-with-a-byte-order-mark-or-as-utf-16-is-read`, whose item entry had not built. So a test that could not fail stood behind a clean record until the intent review.
- The host's oracle of 2026-12-16 met the same on an open branch (`tech-lead/rtc-review/E-decision.md:456`): the readiness intent held 8 more at that count, among them criteria 3 and 4 of its documents record and criterion 3 of its watch record, whose Playwright runs ended with exit 1 and no failing summary.

Hours: none counted yet. The intent review of that intent has not run, and its reviewer owes the two proposals by hand.

## How to fix

1. **Mark each entry whose test the host never ran** with a key of its own, `unrun: true`. Not with `skipped`: the batch's `report` reads that key as the number of the entry that found no command. Four places set it:
   - the verdict of a lost session (`S/run-mutate-session.cjs:210`),
   - the failed send of the mutant itself (`S/run-mutate-session.cjs:181`),
   - `noVerdict(hs)` where a run never started (`S/run-mutate-batch.cjs:140`),
   - the refusal in `verdictOf`, the line row 0dw adds.
2. **The record clears a marked entry as it clears a skipped one** (`S/run-mutant-runs.cjs:224-226`). It keeps no `caught`, stays owed, and `ranLines` prints `MUTANT <n> <why>, so it stays owed to the intent review`. The item's next delta record and the intent record run it (`due`, `owedProposals`). An entry that ran keeps what it read.
3. **The intent record that meets the same host failure records nothing and says "run the same command again".** Without this it asks the reviewer for a proposal, and `refuseSecond` refuses that proposal, since the entry is owed. The same holds for a survivor (`caught: no`) whose rerun the host never started in an item's delta record: cleared, it would leave the record and the item would read clean. And it holds for a survivor whose rerun was killed or cut, in the item's record and in the intent review's, `--rerun survivors` among them. Its rerun reads `none`, so its `major` finding vanished and the item recorded clean, exit 0. That is guard (a): nothing is recorded, the finding stands, and the refusal says to run the command again, and after a second such end to send the finding back to the builder.
4. **The item's record names the entries that ran without a verdict to the reviewer who wrote them**, in one line of its own, and a delta record takes the answer. Today `refuseNew` refuses every new entry in a delta record, so the line alone would send the reviewer into a refusal. `answersOf` lets one through only for a criterion whose every carried entry reads `none`, holds it to what a first review's entry is held to, and puts it in the place of the `none`. The clean verdict stands as today, and the intent review still owes what nobody answers. The line does not offer a gate mark: the orchestrator writes that one. A mutant whose run was killed or cut may be written again unchanged, without its `caught` and `why`, and then runs once more. That is guard (c). The same entry again after any other `none` stays the carried one and does not run.
5. **An item with no test path owes each criterion whose mutant reads `none`.** That is guard (b). `itemProofs` hands the count those entries as `unread`, and `mutantGaps` asks for the criteria they name. The other criteria of such an item stay free, as today.

The mark is never written to a record, since `kept` (`S/run-mutant-runs.cjs:311`) copies named keys only. A failed open needs no refusal check of its own: every failed open sets `hs.lost`.

**Tried on an export of the tip** on Alpha on 2026-12-24, node 24.14.1, on top of the diffs of rows 0du, 0ds and 0dw. Two diffs: the first holds points 1, 2 and 4 and the first half of point 3, the second holds the three guards and applies on the first. The ten tests below are green with both. On the tip the same-exit control of the first file is green and its other four are red. The five of the second file are red with the first diff alone. The flow's test files ran over all of it, 700 of 704 green, and the four reds are the pins that row 0dw lists. An item with a quality lens that is recorded a second time after a clean record was not tried.

```diff
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutant-runs.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutant-runs.cjs
@@ -218,12 +218,13 @@ async function runEntries(tree, toRun, { configFile, rel, signs = [rel], elsewhe
     throw new RunError(`the runner's mutants stopped: ${payload.stopped}. Every file is back and nothing is recorded: run the same command again`,
       'MUTATE_STOPPED', 2);
   }
-  // An entry the batch skipped, as an earlier run of its test found no command, never ran: it keeps no caught and stays owed.
+  // An entry whose test never ran keeps no caught and stays owed: the batch skipped it, as an earlier run of its
+  // test found no command, or the host lost its session or refused its run (`unrun`).
   runnable.forEach((entry, index) => {
     const row = payload.entries[index];
-    if (!row.skipped) return Object.assign(entry, verdictOf(row), { ran: true });
+    if (!row.skipped && !row.unrun) return Object.assign(entry, verdictOf(row), { ran: true });
     clear(entry);
-    return Object.assign(entry, { skipped: row.why });
+    return Object.assign(entry, { skipped: row.why, unrun: row.unrun });
   });
   return { ran: runnable.length, builds: payload.builds, warned: notices(payload) };
 }
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate-batch.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate-batch.cjs
@@ -137,7 +137,7 @@ function execute(hs, e, prefix, label) {
   const why = unproven(hs.base, e);
   if (why) return { caught: null, why };
   const run = runOf(hs, e, prefix, label);
-  if (!run) return { caught: null, ...noVerdict(hs) };
+  if (!run) return { caught: null, ...noVerdict(hs), unrun: true };
   const verdict = verdictOf(run, readLog(run.log), e.abs, { rel: e.rel, test: e.test, checks: hs.checks, check: e.check, config: hs.config });
   return { ...verdict, code: run.code, log: run.log, signal: run.signal };
 }
@@ -277,7 +277,7 @@ function rowOf(e, plan, verdict) {
   const own = e.rust && plan.form === 'classic' ? plan.why : undefined;
   const base = { criterion: e.criterion, file: e.rel, line: e.n, test: e.test, form: plan.form, own };
   if (!verdict) return { ...base, caught: null, why: 'not run' };
-  return { ...base, caught: verdict.caught, why: verdict.why, code: verdict.code, log: verdict.log, skipped: verdict.skipped };
+  return { ...base, caught: verdict.caught, why: verdict.why, code: verdict.code, log: verdict.log, skipped: verdict.skipped, unrun: verdict.unrun };
 }
 
 function lineOf(row) {
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate-session.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate-session.cjs
@@ -178,7 +178,7 @@ function mutant(hs, e, prefix) {
   const paths = [e.rel, ...session.seal.paths.map((record) => record.file)];
   const sent = send(hs, paths, `send-${e.k}`);
   if (sent && sent.signal) return stopOn(`send of ${sent.rel}`, sent.signal);
-  let verdict = sent ? { caught: null, why: `the send of ${sent.rel} into the session failed (exit ${sent.code} -> ${sent.log})`, code: sent.code, log: sent.log } : null;
+  let verdict = sent ? { caught: null, why: `the send of ${sent.rel} into the session failed (exit ${sent.code} -> ${sent.log})`, code: sent.code, log: sent.log, unrun: true } : null;
   if (!verdict) {
     const run = runIn(hs, e, prefix, `session-${e.k}`);
     const read = verdictOf(run, readLog(run.log), e.abs, { rel: e.rel, test: e.test, checks: hs.checks || [], config: hs.config });
@@ -207,7 +207,7 @@ async function inSession(hs, e, prefix = '') {
   const opened = openOnce(hs);
   if (opened.stopped) return opened;
   if (hs.lost) {
-    hs.verdicts.set(e.k, { caught: null, ...hs.lost });
+    hs.verdicts.set(e.k, { caught: null, ...hs.lost, unrun: true });
     return {};
   }
   return { ...mutant(hs, e, prefix), ran: true };
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate-verdict.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutate-verdict.cjs
@@ -225,7 +225,8 @@ function killedInside(text) {
 }
 
 /**
- * The verdict of one run: `caught` true or false, or null with `why`. `abs` is the mutated file;
+ * The verdict of one run: `caught` true or false, or null with `why`, and with `unrun` when the host
+ * never ran the test, so the entry stays owed (run-mutant-runs.cjs). `abs` is the mutated file;
  * without it only a build failure and a kill are read. `rel` is its path in the tree. `files` are
  * the mutated files a failed build is held to (`abs` alone by default), `test` the command as the
  * reviewer wrote it, and `checks` the host's checks, each `{match, finding}` as regexes, `check`
@@ -237,7 +238,7 @@ function verdictOf(run, text, abs, { rel = null, files = abs ? [abs] : [], test
   if (run.code === 0) return { caught: false };
   if (KILLED.has(run.code)) return { caught: null, why: `killed (exit ${run.code}${run.code === 124 ? ', past its time limit' : ''})` };
   const refused = refusal(config, run.code, run.log, 0);
-  if (refused) return { caught: null, why: `refused by the host's wrapper (exit ${run.code}): ${refused}` };
+  if (refused) return { caught: null, why: `refused by the host's wrapper (exit ${run.code}): ${refused}`, unrun: true };
   const clean = String(text || '').replace(ANSI, '');
   const signal = /\(signal: \d+, (SIG[A-Z]+)/.exec(clean);
   if (signal && KILL_SIGNALS.has(signal[1])) return { caught: null, why: `killed (${signal[1]})` };
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-mutants.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-mutants.cjs
@@ -102,6 +102,26 @@ function carriedPins(tree, rel, doc, owner, out) {
   });
 }
 
+/** The refusal of a record whose mutants the host never ran, where an owed entry would not do. */
+const neverRan = (unrun) => `the host ran no test for ${unrun.map((entry) => entry.criterion).join(', ')}: ${unrun[0].skipped}. ` +
+  'Nothing is recorded: run the same command again';
+
+/**
+ * The new entries a delta review may hold: each answers a carried one that read no verdict, for a criterion
+ * whose every carried entry read none, and takes its place. They are held to what a first review's are.
+ */
+function answersOf(tree, rel, doc, previous, named) {
+  const open = (criterion) => {
+    const own = previous.filter((one) => one.criterion === criterion);
+    return own.length > 0 && own.every((one) => one.caught === 'none');
+  };
+  const written = mutantsOf(rel, doc).filter((entry) => open(entry.criterion) && !previous.some((one) => sameMutant(one, entry)));
+  const answers = proposalsOf(rel, { mutants: written }, named);
+  refuseComments(tree, rel, answers);
+  checkTargets(tree, rel, answers);
+  return answers;
+}
+
 /** The item review's mutants, run and written into its pending file, and its pins checked. Returns the lines to print. */
 async function itemMutants(tree, context) {
   const { intent, item, rel, configFile, signs } = context;
@@ -113,9 +133,12 @@ async function itemMutants(tree, context) {
   const owes = (entry) => `the intent review owes criterion ${entry.criterion} a caught mutant or a checked pin`;
   let entries;
   let pins;
+  const named = itemCriterion(item.id, acceptanceCriteria(fs.readFileSync(spec.file, 'utf8')));
   if (item.review) {
-    const previous = previousEntries(tree, rel);
-    refuseNew(rel, doc, previous);
+    const last = previousEntries(tree, rel);
+    const answers = answersOf(tree, rel, doc, last, named);
+    refuseNew(rel, doc, [...last, ...answers]);
+    const previous = last.filter((entry) => !answers.some((one) => one.criterion === entry.criterion));
     entries = previous.filter((entry) => entry.find !== undefined || entry.caught === 'yes');
     for (const entry of previous.filter((one) => !entries.includes(one))) {
       out.push(`MUTANT ${entry.criterion} names no line to break, so the intent review owes its criterion a caught mutant or a checked pin`);
@@ -126,9 +149,9 @@ async function itemMutants(tree, context) {
       if (why) out.push(`MUTANT ${entry.criterion} (${entry.file}:${entry.line}, find ${JSON.stringify(entry.find)}) no longer stands: ${why}; ${owes(entry)}`);
     }
     rearm(rel, doc, entries);
+    entries.push(...answers);
     pins = carriedPins(tree, rel, doc, owner, out);
   } else {
-    const named = itemCriterion(item.id, acceptanceCriteria(fs.readFileSync(spec.file, 'utf8')));
     entries = proposalsOf(rel, doc, named);
     refuseComments(tree, rel, entries);
     checkTargets(tree, rel, entries);
@@ -139,7 +162,11 @@ async function itemMutants(tree, context) {
   if (entries.length === 0 && pins.length === 0 && own.length === written) return out;
 
   const elsewhere = () => changedSince(tree, rel, spec.manifest.ownership.editable);
+  const survived = entries.filter((entry) => entry.caught === 'no');
   const result = await runEntries(tree, entries.filter(due), { configFile, rel, signs, elsewhere });
+  // A survivor whose rerun the host never started is still one: owed, it would leave the record and read clean.
+  const lost = survived.find((entry) => entry.unrun);
+  if (lost) throw new RunError(neverRan([lost]), 'MUTATE_STOPPED', 2);
   const survivors = entries.filter((entry) => entry.caught === 'no');
   rewrite(path.join(tree, rel), doc, [...ITEM_KEYS, READ_KEY], {
     verdict: own.length > 0 || survivors.length > 0 ? 'fix' : 'clean',
@@ -147,7 +174,11 @@ async function itemMutants(tree, context) {
     mutants: entries.map(keptSaid),
     pins: pins.length > 0 ? pins.map(keptPin) : undefined,
   });
-  return [...out, ...ranLines(result, entries, owes)];
+  const none = [...new Set(entries.filter((entry) => entry.tried && entry.caught === 'none').map((entry) => entry.criterion))]
+    .filter((criterion) => entries.every((entry) => entry.criterion !== criterion || entry.caught === 'none'));
+  const ask = none.length === 0 ? [] : [`the reviewer that wrote this file may answer criterion ${none.join(', ')} now: ` +
+    `another line or another test under mutants in ${rel}, then the same record call`];
+  return [...out, ...ranLines(result, entries, owes), ...ask];
 }
 
 /** The ids of the collected scan's lines, as the intent review answers them. */
@@ -317,6 +348,8 @@ async function intentMutants(tree, context) {
     ? mutantGaps(proofs, entries, pins, held(tree, intent, context.config, proofs, criteria, verdicts)) : [];
   if (after.length > 0) {
     fs.writeFileSync(abs, text);
+    const unrun = entries.filter((entry) => entry.unrun);
+    if (unrun.length > 0) throw new RunError(neverRan(unrun), 'MUTATE_STOPPED', 2);
     throw bad(rel, gapRefusal(after));
   }
   const owes = (entry) => (proposals.some((one) => one.criterion === entry.criterion)
```

The guards, on top of it:

```diff
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutant-coverage.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-mutant-coverage.cjs
@@ -160,6 +160,7 @@
       ...markGaps(tree, criteria, late, configOf),
       integrate: integrateAgainCall(tree, []),
       tested: tests.length > 0,
+      unread: recordedMutants(tree, intentId, id).filter((entry) => entry.caught === 'none'),
       tests,
       mutants: movedMutants(tree, intentId, id, criteria, moves).filter((entry) => entry.caught === 'yes' && !where(entry).why),
       pins: recorded(tree, intentId, id, 'pins').filter((pin) => pinProblem(tree, pin, { item: id, tests }) === null),
@@ -225,9 +226,10 @@
       if (unproven(index)) return UNPROVEN(gateMark(item.criteria[index]), item.integrate);
       return kind(index) === null ? '' : marked(index);
     };
-    if (!item.tested) continue;
+    // An item with no test path owes only the criteria its review proposed a mutant for that read no verdict.
+    const asked = (index) => item.tested || (item.unread || []).some((entry) => names(entry, item, index, true));
     const owed = item.criteria
-      .map((text, index) => (gated(index) || proven(index) || named(index) ? null : `${index + 1} "${text}"${why(index)}`))
+      .map((text, index) => (!asked(index) || gated(index) || proven(index) || named(index) ? null : `${index + 1} "${text}"${why(index)}`))
       .filter(Boolean);
     if (owed.length > 0) lines.push(`${item.id} owes a caught mutant or a checked pin for criteria ${owed.join(', ')}`);
   }
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-mutants.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-mutants.cjs
@@ -102,6 +102,17 @@
   });
 }
 
+/** Whether `why` is one of the two reasons run-mutate-verdict.cjs gives a run that a kill or its time limit ended. */
+const endedByMachine = (why) => /^killed\b|\bas a killed test file does\b/.test(why || '');
+
+/** A survivor leaves a record by a catch or with its line, never by a rerun the machine ended or the host never started. */
+function refuseLost(survived) {
+  const lost = survived.find((entry) => entry.unrun || (entry.caught === 'none' && endedByMachine(entry.why)));
+  if (!lost) return;
+  throw new RunError(`the rerun of the survivor for ${lost.criterion} read nothing: ${lost.why || lost.skipped}. Its finding stands and nothing is recorded: ` +
+    'run the same command again; ended so twice, its finding goes back to the builder, whose test has to end and turn red on that change', 'MUTATE_STOPPED', 2);
+}
+
 /** The refusal of a record whose mutants the host never ran, where an owed entry would not do. */
 const neverRan = (unrun) => `the host ran no test for ${unrun.map((entry) => entry.criterion).join(', ')}: ${unrun[0].skipped}. ` +
   'Nothing is recorded: run the same command again';
@@ -115,7 +126,9 @@
     const own = previous.filter((one) => one.criterion === criterion);
     return own.length > 0 && own.every((one) => one.caught === 'none');
   };
-  const written = mutantsOf(rel, doc).filter((entry) => open(entry.criterion) && !previous.some((one) => sameMutant(one, entry)));
+  // The same mutant again is an answer only where the machine ended its run: written without a verdict, it runs once more.
+  const again = (one, entry) => entry.caught === undefined && endedByMachine(one.why);
+  const written = mutantsOf(rel, doc).filter((entry) => open(entry.criterion) && !previous.some((one) => sameMutant(one, entry) && !again(one, entry)));
   const answers = proposalsOf(rel, { mutants: written }, named);
   refuseComments(tree, rel, answers);
   checkTargets(tree, rel, answers);
@@ -165,8 +178,7 @@
   const survived = entries.filter((entry) => entry.caught === 'no');
   const result = await runEntries(tree, entries.filter(due), { configFile, rel, signs, elsewhere });
   // A survivor whose rerun the host never started is still one: owed, it would leave the record and read clean.
-  const lost = survived.find((entry) => entry.unrun);
-  if (lost) throw new RunError(neverRan([lost]), 'MUTATE_STOPPED', 2);
+  refuseLost(survived);
   const survivors = entries.filter((entry) => entry.caught === 'no');
   rewrite(path.join(tree, rel), doc, [...ITEM_KEYS, READ_KEY], {
     verdict: own.length > 0 || survivors.length > 0 ? 'fix' : 'clean',
@@ -177,7 +189,7 @@
   const none = [...new Set(entries.filter((entry) => entry.tried && entry.caught === 'none').map((entry) => entry.criterion))]
     .filter((criterion) => entries.every((entry) => entry.criterion !== criterion || entry.caught === 'none'));
   const ask = none.length === 0 ? [] : [`the reviewer that wrote this file may answer criterion ${none.join(', ')} now: ` +
-    `another line or another test under mutants in ${rel}, then the same record call`];
+    `another line or another test under mutants in ${rel}, or the same entry without caught and why where a kill ended its run, then the same record call`];
   return [...out, ...ranLines(result, entries, owes), ...ask];
 }
 
@@ -333,8 +345,10 @@
   checkTargets(tree, rel, proposals);
   if (entries.length === 0 && pins.length === 0 && own.length === (Array.isArray(doc.findings) ? doc.findings.length : 0)) return [];
 
+  const survived = entries.filter((entry) => entry.caught === 'no');
   const result = await runEntries(tree, entries.filter(due), { configFile: context.configFile, rel });
   if (result.busy) throw new RunError(`no mutant could run: ${result.busy}. Nothing is recorded: run the same command again`, 'DIRTY');
+  refuseLost(survived);
   const survivors = entries.filter((entry) => entry.caught === 'no');
   const ownedBy = (entry) => ({ owner: entry.criterion.split(':')[0] });
   const verdict = own.length > 0 || survivors.length > 0 ? 'fix' : 'clean';
```

The first test, `S/run-mutate-unrun.test.cjs`. Its last case reads the words of the guards:

```js
'use strict';
// A mutant whose test the host never ran, since its session did not open or its wrapper refused the
// run, keeps no caught and stays owed. One that ran without a verdict reads none, and the reviewer
// that wrote it may answer it in the next record of the item.
const test = require('node:test');
const assert = require('node:assert/strict');

const { INTENT_TREE, git, run, worktree, write } = require('./review-fixture.cjs');
const { CONFIG, CAUGHT_ONE, INTENT_REVIEW, REVIEW, STRONG_TWO, SURVIVES_TWO, itemReview, mutantRepo, proposal, read, record, runs, withMutants } = require('./run-review-mutants-fixture.cjs');
const { parseItemReview } = require('./run-review-file.cjs');

// HOST makes the host fail: `lost` lets no session open, `refused` refuses every run, and `plain` ends
// each run with the same exit and no refusal line.
const RUN = "bash -c '[ \"$HOST\" = refused ] && { echo \"wrapper: REFUSED no machine is free\"; exit 75; }; [ \"$HOST\" = plain ] && exit 75; eval \"$INFERNO_TEST\"'";
const HOST = `mutate:\n  session:\n    match: '^via '\n    open: 'test "$HOST" != lost'\n    send: 'true'\n    run: ${JSON.stringify(RUN)}\n    close: 'true'\n`;
const config = CONFIG.replace('verification:\n', `${HOST}verification:\n  refused: '^wrapper: REFUSED '\n  refused_exit: 75\n`);
const via = (entry) => entry.replace('test: node', 'test: via node');

function on(host, call) {
  process.env.HOST = host;
  try {
    return call();
  } finally {
    delete process.env.HOST;
  }
}

const shown = (result) => result.out + result.err;
const caughtIn = (tree) => parseItemReview(tree, REVIEW, 'a-one', { recorded: true }).mutants.map((m) => m.caught);

/** The intent worktree, its scan collected, before any review. */
function intentTree() {
  const fixture = mutantRepo({ config });
  const tree = worktree(fixture, INTENT_TREE);
  write(tree, '.specs-inferno/intents/alpha/scan.yaml', 'lines: []\n');
  git(tree, ['add', '-A']);
  git(tree, ['commit', '-qm', 'scan']);
  return { fixture, tree };
}

for (const host of ['lost', 'refused']) {
  test(`mutants whose host ${host === 'lost' ? 'opened no session' : 'refused the run'} stay owed, and the intent record runs them`, () => {
    const { fixture, tree } = intentTree();
    write(tree, REVIEW, withMutants(via(CAUGHT_ONE), via(STRONG_TWO)));
    const item = on(host, () => record(fixture, [], tree));
    assert.equal(item.code, 0, shown(item));
    assert.match(item.out, /^mutants: 0 ran, 0 caught, 0 survived, 0 without a verdict$/m);
    assert.match(item.out, /^MUTANT 1 .*, so it stays owed/m);
    assert.deepEqual(caughtIn(tree), [undefined, undefined]);
    assert.deepEqual(runs(fixture), []);

    assert.equal(run(fixture, ['review', '--tree', tree]).code, 3);
    write(tree, INTENT_REVIEW, 'verdict: clean\n');
    const intent = () => run(fixture, ['review', '--tree', tree, '--reviewer', 'rev-2']);
    const again = on(host, intent);
    assert.equal(again.code, 2, shown(again));
    assert.match(again.err, /the host ran no test for a-one:1, a-one:2: .*Nothing is recorded: run the same command again/);
    assert.doesNotMatch(again.err, /propose/i);
    const closing = intent();
    assert.equal(closing.code, 0, shown(closing));
    assert.match(closing.out, /mutants: 2 ran, 2 caught/);
  });
}

test('the same exit without the refusal line is a run without a verdict, and reads none', () => {
  const { fixture, tree } = intentTree();
  write(tree, REVIEW, withMutants(via(CAUGHT_ONE), via(STRONG_TWO)));
  const item = on('plain', () => record(fixture, [], tree));
  assert.equal(item.code, 0, shown(item));
  assert.deepEqual(caughtIn(tree), ['none', 'none']);
});

test('the reviewer answers an entry that ran without a verdict, and only that one, in the next record', () => {
  const { fixture, tree } = intentTree();
  const broken = CAUGHT_ONE.replace(/test: .*\n/, 'test: node checks/none.cjs\n');
  write(tree, REVIEW, withMutants(broken, STRONG_TWO));
  const first = record(fixture, [], tree);
  assert.equal(first.code, 0, shown(first));
  assert.match(first.out, /^the reviewer that wrote this file may answer criterion 1 now: /m);
  assert.deepEqual(caughtIn(tree), ['none', 'yes']);
  runs(fixture);

  const second = read(tree, REVIEW);
  write(tree, REVIEW, second.replace(/mutants:\n/, `mutants:\n${proposal(2, { line: 2, find: 'a2', replace: 'a3' })}`));
  const refused = record(fixture, [], tree);
  assert.match(refused.err, /mutants entry 1 is new/, 'criterion 2 is caught');

  write(tree, REVIEW, second.replace(/mutants:\n/, `mutants:\n${CAUGHT_ONE}`));
  const answered = record(fixture, [], tree);
  assert.equal(answered.code, 0, shown(answered));
  assert.match(answered.out, /mutants: 1 ran, 1 caught/);
  assert.deepEqual(caughtIn(tree), ['yes', 'yes']);
  assert.deepEqual([...new Set(runs(fixture))], ['checks/one.expect'], 'criterion 2 ran nothing');
});

test('a survivor whose rerun the host never started stays a survivor: nothing is recorded', () => {
  const { fixture, tree } = intentTree();
  write(tree, REVIEW, withMutants(via(CAUGHT_ONE), via(SURVIVES_TWO)));
  assert.equal(record(fixture, [], tree).code, 2);
  write(tree, 'checks/two.expect', 'src/a.ts a2 = 2\n');
  git(tree, ['commit', '-qam', 'the fix']);
  assert.equal(run(fixture, ['review', '--item', 'a-one', '--tree', tree]).code, 3);
  write(tree, REVIEW, itemReview(''));
  write(tree, REVIEW.replace('a-one', 'quality/a-one'), 'item: a-one\nverdict: clean\nfiles: [src/a.ts]\n');
  const lens = ['--quality-reviewer', 'rev-q'];
  const head = git(tree, ['rev-parse', 'HEAD']);
  const lost = on('refused', () => record(fixture, lens, tree));
  assert.equal(lost.code, 2, shown(lost));
  assert.match(lost.err, /the rerun of the survivor for 2 read nothing: refused by the host's wrapper .*run the same command again/);
  assert.equal(git(tree, ['rev-parse', 'HEAD']), head);
  const again = record(fixture, lens, tree);
  assert.equal(again.code, 0, shown(again));
  assert.deepEqual(caughtIn(tree), ['yes', 'yes']);
});
```

The second test, `S/run-mutate-killed-rerun.test.cjs`:

```js
'use strict';
// A killed or cut run reads none and proves nothing. It may not take a survivor's finding away
// either, nor leave the criterion of an item without a test path unowed, and its reviewer may write
// the same mutant again.
const test = require('node:test');
const assert = require('node:assert/strict');

const { INTENT_TREE, git, run, worktree, write } = require('./review-fixture.cjs');
const { CONFIG, CAUGHT_ONE, INTENT_REVIEW, REVIEW, STRONG_TWO, SURVIVES_TWO, itemReview, mutantRepo, proposal, read, record, withMutants } = require('./run-review-mutants-fixture.cjs');
const { parseItemReview } = require('./run-review-file.cjs');

// HOST ends each run as a kill (137) or a time limit (124) does, below a red summary.
const RUN = "bash -c '[ -n \"$HOST\" ] && { echo \"# fail 1\"; exit \"$HOST\"; }; eval \"$INFERNO_TEST\"'";
const HOST = `mutate:\n  session:\n    match: '^via '\n    open: 'true'\n    send: 'true'\n    run: ${JSON.stringify(RUN)}\n    close: 'true'\n`;
const config = CONFIG.replace('verification:\n', `${HOST}verification:\n`);
const via = (entry) => entry.replace('test: node', 'test: via node');
const shown = (result) => result.out + result.err;
const caughtIn = (tree) => parseItemReview(tree, REVIEW, 'a-one', { recorded: true }).mutants.map((m) => m.caught);

function ending(code, call) {
  process.env.HOST = code;
  try {
    return call();
  } finally {
    delete process.env.HOST;
  }
}

/** The intent worktree, its scan collected, before any review. */
function intentTree() {
  const fixture = mutantRepo({ config });
  const tree = worktree(fixture, INTENT_TREE);
  write(tree, '.specs-inferno/intents/alpha/scan.yaml', 'lines: []\n');
  git(tree, ['add', '-A']);
  git(tree, ['commit', '-qm', 'scan']);
  return { fixture, tree };
}

for (const code of ['137', '124']) {
  test(`a survivor whose rerun ended ${code} keeps its finding: the item's record writes nothing`, () => {
    const { fixture, tree } = intentTree();
    write(tree, REVIEW, withMutants(via(CAUGHT_ONE), via(SURVIVES_TWO)));
    assert.equal(record(fixture, [], tree).code, 2);
    write(tree, 'checks/two.expect', 'src/a.ts export \n');
    git(tree, ['commit', '-qam', 'a correction that leaves the test as weak']);
    assert.equal(run(fixture, ['review', '--item', 'a-one', '--tree', tree]).code, 3);
    write(tree, REVIEW, itemReview(''));
    write(tree, REVIEW.replace('a-one', 'quality/a-one'), 'item: a-one\nverdict: clean\nfiles: [src/a.ts]\n');
    const lens = ['--quality-reviewer', 'rev-q'];
    const head = git(tree, ['rev-parse', 'HEAD']);
    const ended = ending(code, () => record(fixture, lens, tree));
    assert.equal(ended.code, 2, shown(ended));
    assert.match(ended.err, new RegExp(`the rerun of the survivor for 2 read nothing: killed \\(exit ${code}.*run the same command again`));
    assert.equal(git(tree, ['rev-parse', 'HEAD']), head);
    const again = record(fixture, lens, tree);
    assert.equal(again.code, 2, shown(again));
    assert.match(again.out, /1 survived/, 'on a quiet machine it is the survivor it was');
  });
}

test('a survivor of the intent review whose rerun was killed keeps its finding too', () => {
  const { fixture, tree } = intentTree();
  write(tree, REVIEW, withMutants(via(CAUGHT_ONE)));
  assert.equal(record(fixture, [], tree).code, 0);
  assert.equal(run(fixture, ['review', '--tree', tree]).code, 3);
  write(tree, INTENT_REVIEW, `verdict: clean\nmutants:\n${via(proposal('a-one:2', { line: 2, find: 'a2 = 2', replace: 'a2 = 8', expect: 'checks/two.expect', says: null }))}`);
  assert.equal(run(fixture, ['review', '--tree', tree, '--reviewer', 'rev-2']).code, 2);
  const recorded = read(tree, INTENT_REVIEW);
  const ended = ending('137', () => run(fixture, ['review', '--tree', tree, '--rerun', 'survivors']));
  assert.equal(ended.code, 2, shown(ended));
  assert.match(ended.err, /the rerun of the survivor for a-one:2 read nothing: killed/);
  assert.equal(read(tree, INTENT_REVIEW), recorded);
  assert.equal(git(tree, ['status', '--porcelain']), '');
});

test('an item without a test path owes each criterion whose mutant read none', () => {
  const { fixture, tree } = intentTree();
  const spec = '.specs-inferno/intents/alpha/work-items/a-one.md';
  const text = read(tree, spec).replace(/  tests:\n    - path: checks\/has\.cjs\n      reason: proof\n/, '  tests: []\n');
  assert.match(text, /  tests: \[\]\n/);
  write(tree, spec, text);
  git(tree, ['commit', '-qam', 'no test path']);
  write(tree, REVIEW, withMutants(via(CAUGHT_ONE), via(STRONG_TWO)));
  const item = ending('137', () => record(fixture, [], tree));
  assert.equal(item.code, 0, shown(item));
  assert.equal(run(fixture, ['review', '--tree', tree]).code, 3);
  write(tree, INTENT_REVIEW, 'verdict: clean\n');
  const intent = run(fixture, ['review', '--tree', tree, '--reviewer', 'rev-2']);
  assert.equal(intent.code, 2, shown(intent));
  assert.match(intent.err, /a-one owes a caught mutant or a checked pin for criteria 1 "a reads one", 2 "a2 reads two"/);
});

test('a mutant the machine killed runs again when its reviewer writes it again', () => {
  const { fixture, tree } = intentTree();
  write(tree, REVIEW, withMutants(via(CAUGHT_ONE), via(STRONG_TWO)));
  const first = ending('137', () => record(fixture, [], tree));
  assert.equal(first.code, 0, shown(first));
  assert.deepEqual(caughtIn(tree), ['none', 'none']);
  write(tree, REVIEW, read(tree, REVIEW).replace(/ +caught: none\n +why: .*\n/, ''));
  const second = record(fixture, [], tree);
  assert.equal(second.code, 0, shown(second));
  assert.deepEqual(caughtIn(tree).sort(), ['none', 'yes']);
});
```

Existing tests: `S/run-mutate-session.test.cjs:110-118` pins the printed `no verdict:` lines, which stay, and its rows gain the mark. `S/run-mutate-host.test.cjs:206-209` has no `verification.refused` key in its config, so it stays as it is. The four pins that move for a refused run are listed in row 0dw.

## Joint order with rows 0du, 0ds, 0dw and 0bx

These four are one work item. All four change `verdictOf` in `S/run-mutate-verdict.cjs` or what reads its answer.

- **Order of the diffs: 0du, 0ds, 0dw, 0bx, then the guards of 0bx.** Each diff is written on top of the one before it and applies there with `git apply`.
- **Order inside `verdictOf` once all four are in**, first answer wins: the signal, exit 0, the kill codes with 124, the refusal (with `unrun: true`), cargo's signal line, a killed process of the runner (not for a plain check), a failed build, a file that does not parse (in the tree or in the wrapper's copy), a plain check, the check's finding line, the missing command, the failing summary. An answer that takes a verdict away stands above every answer that gives a catch.
- **They do not undo each other.** On an export of the tip on 2026-12-24, node 24.14.1, the five test files of the four rows ran on all the diffs together: 21 cases, all green, and green again with the diffs of rows 0dr and 0dg on top.
- **After these four: row 0dr, with row 0dg.** Row 0dr runs the test on the tree as it is and reads that run with this same `verdictOf`.

## A killed or cut run ends as `none`, a survivor never does

Decided by the oracle on 2026-12-24. A run that ends 124, 130, 137 or 143 reads `caught: none` and gets no `unrun` mark. Kept owed, a mutant that makes its own test run without end would stay owed for ever, and `refuseSecond` would refuse another for that criterion.

- As proof a `none` never counts. Only `caught: yes` does.
- As "nothing to catch" it did count in two places, both measured with the four diffs in: a survivor whose rerun was killed or cut, and an item without a test path. Guards (a) and (b) close them.
- None of the host's 116 `none` entries was a kill, and none was in an item without a test path.

A survivor whose test is red on the tree as it is keeps its finding too: that is point 8 of row 0dr, which widens `refuseLost`.

## Until it is built

When an item record prints `MUTANT <n> no verdict: the session did not open` or a failed send back, the intent reviewer writes that entry again, word for word, as its own `<item>:<n>` proposal. No session records the item again for it, because a delta record never runs a `none` entry. The first host also has a check of its own that prints every such entry of an open intent as owed and refuses one the closed intent left unanswered (its `scripts/tester/review-records.mjs`, on its readiness branch).
