# Handoff: a fix review whose findings name a spec or the brief alone is never owed again after the commit that fixes them, so review --item and review --tree reprint the fix, the item's goes up the escalation ladder with nothing left to build, and the intent's clean verdict is stamped on a commit that still holds the wrong lines

Row 0cx. Met on the first host by a Delta session (Settings) on 2026-12-08 at about 12:30Z, on the build at `e16eb920` (0.1.85), whose `S/run-review.cjs`, `S/run-review-span.cjs`, `S/run-review-read.cjs` and `S/run-review-hash.cjs` the tip holds unchanged. Read in that code against the session's print. That meeting itself has not been replayed in a fixture. Widened on 2026-12-16 with the intent review (points 5 to 7), met on Delta on 2026-12-15 on the build at `915c1677`, whose `src/` the tip `1756592b` holds unchanged, and reproduced with the first script at the end of this file. Widened on 2026-12-23 with the item's delta round (point 8), met on Delta that day on the same build, where the session's own way out cost its intent about 4 h, and reproduced with the second script. The fix as it stood here did not reach that case, and fix point 5 is new.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

## What is wrong

1. **The flow routes a spec finding through a commit of the spec alone.** The orchestrator text puts a gate mark a reviewer asks for "in one commit that changes that spec alone, then record the review again" (`agents/orchestrator/agent.md:75`). A contract reviewer that finds a criterion wrong in the spec writes the same route into its `fix`.
2. **That commit never makes the review owed.** For a fix review, `step` counts as `touched` what `changedSince` returns from the review's commit (`S/run-review.cjs:335`, `:344`), and `changedSince` drops every ledger path, a work-item spec included (`S/run-review-span.cjs:89-92`). The review's files hash still holds, since a ledger path is in no hash (`itemReviewCurrent`, `S/run-review-hash.cjs:230-237`). So `holds && touched.length === 0` reprints the verdict (`S/run-review.cjs:345-347`). Its next line is the ladder's, which with the miss this round added reads `escalate` (`S/run-review-ladder.cjs:95-98`). The escalate builder is handed a finding already fixed, in a file it may not edit (the ledger is never a builder's, `S/run-grant.cjs:73-75`), and has nothing to commit. A later miss reaches `oracle`, then `user`.
3. **The record reads it the same way.** `afterRecord` asks the same `changedSince` whether a fix review's item changed after its reviewer read it (`S/run-review-read.cjs:93`), so a spec fix committed between the dispatch and the record is not read either.
4. **A minor finding on the spec cannot settle.** The settle branch needs a `touched` path (`S/run-review.cjs:351`), so a minor-only review whose fix is a spec commit falls to the same reprint.
5. **The intent review has the same hole.** `reviewCurrent` compares the review's `tree` and `tree_outside` with the tree's hashes now (`S/run-intent-owed.cjs:146-157`), and no ledger file but a standard is in either. So after a commit of specs or the brief alone a `fix` review is still current. `review --tree` then reprints it, "intent review fix for the current tree", with the correction loop and no dispatch (`S/run-intent-review.cjs:227-235`), and the gate refuses with "the review says fix and its findings are not fixed" (`S/run-intent-owed.cjs:196-197`).
6. **The record then stamps the wrong commit.** With no new dispatch the note of the first one stands. A review file whose `read:` names the delta is refused `BAD_REVIEW` (`holdIntentRead`, `S/run-intent-review.cjs:217`). A file that repeats the first range is recorded, since the ledger is not in the hash the record compares (`:207`), at the first dispatch's commit (`:218`). So the clean verdict names a commit that still holds the lines its findings were about.
7. **The loop it prints does not fit the finding.** `verdict` sends every finding to the item's builder and then asks for `review --item` (`S/run-intent-review.cjs:130-131`). No builder may edit the ledger (`S/run-grant.cjs:73-75`), and no item's code changed.
8. **In a delta round the reviewer cannot name the spec.** A new finding may sit only on a file the range changed (`deltaProblem`, `S/run-review-delta.cjs:76-80`, and the reviewer's text, `agents/reviewer/agent.md:35`). A correction round changes code. So a reviewer that finds the code right and the spec wrong is refused `BAD_REVIEW` when it names the spec, and puts the finding on a changed line of code with "change the spec only" under `fix`. No field of that review names the spec, so a rule that goes by the files its findings name (fix point 1) still reprints it after the spec is corrected.

## Evidence

- **The session's FLOW line**, Delta outbox #31 of intent `settings-and-its-pop-ups-wear-signal-arc`, 2026-12-08, verbatim: "FLOW: an item review recorded fix (serious) whose fix is a commit of its spec alone is never owed again: changedSince drops .specs-inferno paths (run-lib inLedger), so review --item sts-settings-opts-into-signal-arc-and-stands-in-the-familys-window prints 'fix for the current files (read at 3764ce06c)' and 'next escalate' after 7638d1e63 made the fix it asked for, and a builder has nothing to commit. Workaround I take: a fresh contract and quality delta pair over 3764ce06c..HEAD in the shape lensesWaiting prints, recorded with review --item --reviewer --quality-reviewer --detach."
- **The review**, recorded in `529743a81` (2026-12-08 12:28:10Z), contract file `.specs-inferno/intents/settings-and-its-pop-ups-wear-signal-arc/reviews/sts-settings-opts-into-signal-arc-and-stands-in-the-familys-window.yaml`: `verdict: fix`, one finding with `severity: major` whose `file` is the item's own spec, line 41. Its `fix` reads "In one commit that changes this spec alone, amend line 41 to the limb the gate decides ... `- [ ] \`node scripts/file-cap.mjs\` exits 0. (gate: npm run check)`". The ledger moved the item from `review: clean`, `review_misses: 1` at `9b1184bdd` to `review: fix`, `review_commit: 3764ce06c`, `review_misses: 2`.
- **The fix**, `7638d1e63` (12:28:57Z), one file, the spec, 1 line in and 1 out: line 41 now reads `` - [ ] `node scripts/file-cap.mjs` exits 0. (gate: npm run check) ``, as the finding asked.
- **Every commit after the review** is a spec or a review file under `.specs-inferno/` (`3764ce06c..03ae80f76` on Delta at 12:36Z), so no path `changedSince` keeps changed. The print the session quotes is the one `S/run-review.cjs:345-347` gives in that state.
- **How common the route is.** Row 0an's evidence counts eleven commits of a spec alone in one intent of the same host from 2026-11-17, each adding gate marks by the route of `agents/orchestrator/agent.md:75`. Every such commit that answers a `fix` review meets this.
- **The intent review, Delta, the session of `an-identifier-the-maker-adds-stays-with-the-product-and-own-code-leaves-the-identifier-count`, 2026-12-15 (points 5 to 7).** Its record `17f79d52c` (21:40:14Z) says `fix` with two minor findings, 7 of 7 mutants caught. `4e60eb322` and `ae9313741` (21:41:03Z) fix them in two item specs and the brief, and no other file changes. The session then followed the printed loop, and `review --item` on two integrated items took from 21:42:52Z to 21:59:14Z (`9c34c60de`, `efabc7cb7`, both clean). Its first file of round 2 named the range after the fixes and was refused `BAD_REVIEW` at 23:47:47Z. The reviewer wrote it anew with `read: 6d4683fd6..98429d5e6`, and `a5f16ad42` (23:50:19Z) reads clean "recorded at 98429d5e6", a commit without either fix.
- **That session's FLOW line**, its outbox #16, 23:51:18Z, verbatim: "FLOW: an intent review that says fix only for spec or brief lines stays fix forever. After the ledger-only fixes, run.cjs review --tree printed 'intent review fix for the current tree (read at 98429d5)' and its correction loop again, because reviewCurrent (run-intent-owed.cjs:151) matches tree_outside, which skips .specs-inferno/, so no delta dispatch is ever printed. A round 2 file with the new range was then refused BAD_REVIEW, since holdIntentRead holds read to the first dispatch's range. The way out was the reviewer writing the file anew with read 6d4683fd6..98429d5e6, which nothing printed. Cost about 15 min. Fix for the flow: when a fix review's findings all sit in ledger files and those files moved since its record, print the rewrite dispatch with the range it holds instead of the fix loop." Fix point 4 below goes further, since the range it holds would keep the wrong stamp of point 6.
- **Reproduced on Alpha on 2026-12-16 at 00:10Z** on this branch's `S/` and on the host's installed scripts: after the spec commit `review --tree` exits 2 with the reprint, the delta's range is refused `BAD_REVIEW`, the first range is recorded clean, and the recorded commit does not hold the fix.
- **The item's delta round, Delta, intent `every-requirement-closes-only-on-every-limb-the-cra-names`, 2026-12-23 (point 8).** Times are UTC. Item `lmb-the-importer-and-distributor-prompts-carry-every-limb` had its correction in `37f5374a0`. Its delta review `bc4a26f22` (12:51:31) says `fix`, `review_misses: 2`, with one major finding. Its `file` is `definitions/requirements/distributor.json`, line 1541, a line the range changed. Its `fix` opens "Change the spec only, no string, no test and no reseal." `e3feab5c7` (12:52:44) changes those three lines of the spec and no other file. The next `review --item` exits 2 with the finding it had.
- **That session's FLOW line**, Delta outbox line 1131, at about 12:55, verbatim: "FLOW a fix review whose only finding is about the item's spec cannot be reopened by the commit that corrects the spec: review --item prints the old fix verdict again, since changedSince leaves every .specs-inferno/ path out (run-review-span.cjs, run-review.cjs step) | evidence: item lmb-the-importer-and-distributor-prompts-carry-every-limb, fix recorded at 37f5374a0, spec corrected in e3feab5c7, the next review --item exits 2 with the same finding | workaround: a real test for the corrected criterion goes in beside it, which opens the delta round".
- **What that workaround cost.** The test came in `7ad2299aa` (14:13:32), after it a verify-item, and the pair went out at 15:03:03. It said `fix` again (`5f5e9211a`, 15:13:29, `review_misses: 3`): the spec now said what the tree holds, and the new test proved less than its name. An oracle moved the case into a test file all nine items of the chain list (`72cfd1ef4`, 15:26:40), so all nine owed one more delta round and a verify-item. Before the test the session expected the chain's integrate "this hour". At about 15:30 it expected it within two. That is about 4 h on the intent's critical path, an expectation until the integrate starts. A pair over the three spec lines takes about 10 min, the time the pair of 15:03 took. That it would have read clean is an inference from that pair's own words on the spec.
- **Reproduced on Alpha on 2026-12-23 at about 16:12Z** with the second script on the tip `0eb99022` and on the host's installed scripts. The finding on the spec is refused, the one on the changed code line is recorded, and the commit of the spec alone gets the reprint with `next strong`. With fix point 1 alone it prints the same. With fix point 5 beside it `review --item` exits 3 with the review owed.
- **How common the intent's half is.** Of the 67 `fix` records over the host's 63 reviewed intents since 2026-11-10, this one alone named nothing but ledger files.

## How to fix

1. **A finding's file is read when it is the item spec or the brief.** `changedSince` (`S/run-review-span.cjs:89-92`) keeps a ledger path only when `listed` names it and it is the brief or a work-item spec of the review's own intent (`planFile`). Not every ledger path: a finding that names `state.yaml` or a review file would owe the review for ever, since the record's own commit changes both. `listed` is the review's `files` plus every finding's `file`, in all three callers: `step` (`S/run-review.cjs:335`), `afterRecord` (`S/run-review-read.cjs:93`) and `lensesWaiting` (`S/run-review-quality.cjs:195-200`). A commit of the spec a finding names then makes the review owed, and the delta's range prints the spec, which both lenses read. A minor-only finding on the spec settles on that commit, with the proof of an empty diff, which is then a true proof of a change that holds no code. That settle needs row 0bs: without it the settle check calls the spec a file the review does not list.
2. **The proof and the hash stay as they are.** A ledger path stays out of the item proof, the files hash and the intent review's two hashes. Only the question whether a fix review's findings were answered reads it.
3. **The intent review asks the same question.** A current `fix` review is owed once a file one of its findings names differs between the commit the review read and HEAD, wherever that file sits. `intentReviewState` gives that reason in place of "its findings are not fixed" (`S/run-intent-owed.cjs:196-197`), and `reviewIntent` no longer takes such a review for current (`S/run-intent-review.cjs:227`). It then prints the dispatch of a delta from that commit, as after a change of code. The print renews the note, since the recorded review's commit is not the one the note follows (`S/run-intent-read.cjs:45-52`), so the record holds the reviewer to the range that shows the fix and stamps HEAD.
4. **`verdict` names the one who fixes.** A finding whose file is the ledger's prints as the orchestrator's: commit the fix of that file, then `review --tree` again, with no builder and no `review --item`. Findings in code keep the loop of today, and a review with both kinds prints both.
5. **A delta round may find the spec wrong.** `deltaProblem` takes a new `blocker` or `major` finding on a work-item spec or the brief of the review's own intent (`planFile`), whatever the range changed. What the spec says of the lines the fix changed is the delta's to judge. The refusal of a new finding on any other file outside the range stays. The contract and intent reviewer's text says where such a finding goes, in `agents/reviewer/agent.md:35`, its copy in `commands/inferno-reviewer.md:37`, and the sentence on a new finding in `src/flows/inferno/codex/skills/specsmd-inferno-reviewer/SKILL.md`: one whose fix is a line of the spec or the brief alone names that line under `file` and `line`, and the code that shows it goes under `evidence`. Point 1 then reaches it, and the ladder's next line names the orchestrator, as point 4 does for the intent.
6. **The item's tests**, in `S/run-review-ladder.test.cjs` or beside it: an item with a recorded `fix` review whose one major finding names the item's spec, then a commit of that spec alone. `review --item` exits 3 with `owed: 'review'` and a delta range from the review's commit that lists the spec, and prints no `next escalate`. The same with a minor finding settles once a verify-item proof after the commit is on record. A fix review whose findings name only code, followed by a commit of the spec alone, still reprints its verdict, as today. The second script as a case: in a delta round a major finding on the spec is recorded, though the range changed code alone, and the spec commit makes the review owed. A new finding on a code file the range did not change stays refused (`S/run-review-delta.test.cjs`).
7. **The intent's tests**, in `S/run-intent-review.test.cjs`: the first script as a case. After the spec commit `review --tree` exits 3 with the range from the reviewed commit to HEAD, a clean file with that range is recorded at HEAD, and the gate's refusal is gone. A `fix` review whose findings name only code, followed by a commit of a spec alone, reprints as today. A ledger finding prints no `review --item`.

**Neighbours.** The item half (points 1 and 5) is one change with rows 0di, 0bh, 0bs and 0au. The diff and the test of the five stand in `inferno-settle-takes-an-earlier-change-as-the-correction-handoff.md`. That diff replaces the trial at the end of this file, which has neither the third caller nor the limit to plan files. Points 3 and 4 (the intent half), the reviewer's text and the ladder's next line are in neither. The first script records two rounds under one reviewer id, which row 0ct refuses: give its second round a new id once 0ct is built.

## Until it is built

When `review --item` reprints a `fix` whose findings name the item's spec after a commit of that spec alone, the session does not follow its `next escalate` line. It sends a fresh contract and quality delta pair over `<review_commit>..HEAD`, in the shape `lensesWaiting` prints, and records them with `review --item <id> --reviewer <id> --quality-reviewer <id>`. With no range printed since the last record, the record stamps HEAD (`S/run-review-read.cjs:66-81`), so the pair is held to the commit that holds the fix. A finding of that pair sits on a line of the spec, since the range holds nothing else. The session writes no test to make the review owed: on 2026-12-23 that cost about 4 h against the pair's 10 min, and one miss more on the ladder. It does the same when the finding names a line of code and its `fix` asks for the spec alone.

When an intent review says `fix` on specs or the brief alone, the session commits those lines itself, sends no builder and runs no `review --item`. Its reviewer reads the changed lines and writes `review.yaml` anew, with the `read:` range the first dispatch printed, and the session records it with `review --tree <tree> --reviewer <id>`. Any other range is refused. The record names the first dispatch's commit, and the gate takes it, since the hashes leave the ledger out.

## The scripts

The first is points 5 and 6 of "What is wrong", run as `node - <scripts folder> < spec.js`, the folder given as an absolute path, with the host's installed scripts or the tip's `S/`. Exit 1 is the defect, exit 0 the fix.

```js
const S = process.argv[2], fs = require('fs'), path = require('path');
const { INTENT_TREE, git, repo, run, worktree, write } = require(S + '/review-fixture.cjs');
const REVIEW = '.specs-inferno/intents/alpha/review.yaml', SPEC = '.specs-inferno/intents/alpha/work-items/a-two.md';
const f = repo(), tree = worktree(f, INTENT_TREE), read = (file) => fs.readFileSync(path.join(tree, file), 'utf8');
const review = (...args) => run(f, ['review', '--tree', tree, ...args]);
const line = (r) => `exit ${r.code}, ${((r.out + r.err).match(/^(ERROR .*|intent review .*)$/m) || [''])[0].replace(/^(.{150}).+/, '$1')}`;
write(tree, 'src/a.ts', 'export const a = 3;\n');
write(tree, '.specs-inferno/intents/alpha/scan.yaml', 'lines: []\n');
git(tree, ['add', '-A']); git(tree, ['commit', '-qm', 'the work']);
const range = /range (\S+)/.exec(review().out)[1];
write(tree, REVIEW, `read: ${range}\nverdict: fix\nfindings:\n  - criterion: c\n    file: ${SPEC}\n    line: "1"\n    evidence: e\n    fix: f\n    severity: minor\n    owner: a-two\n`);
review('--reviewer', 'rev-1');
write(tree, SPEC, read(SPEC).replace('# Work Item: a-two\n', '# Work Item: a-two\n\nThe fix.\n'));
git(tree, ['commit', '-qam', 'the spec line']);
const next = review(), head = git(tree, ['rev-parse', '--short', 'HEAD']);
write(tree, REVIEW, `read: ${range.split('..')[1]}..${head}\nverdict: clean\n`);
const delta = review('--reviewer', 'rev-1');
if (delta.code === 2) write(tree, REVIEW, `read: ${range}\nverdict: clean\n`);
const old = delta.code === 2 ? review('--reviewer', 'rev-1') : delta;
const at = /^commit: (\w+)/m.exec(read(REVIEW))[1], holds = git(tree, ['show', `${at}:${SPEC}`]).includes('The fix.');
console.log(`after the spec commit: ${line(next)}\nthe delta's range: ${line(delta)}\nthe first range: ${line(old)}\nthe recorded commit holds the fix: ${holds}`);
process.exit(next.code === 3 && holds ? 0 : 1);
```

The second is point 8, run the same way. It takes the finding on the spec where the record allows it, and else the one on the code line.

```js
const S = require('path').resolve(process.argv[2]), fs = require('fs'), path = require('path');
const { git, run, write } = require(S + '/review-fixture.cjs'), M = require(S + '/run-review-mutants-fixture.cjs');
const SPEC = '.specs-inferno/intents/alpha/work-items/a-one.md';
const line = (r) => `exit ${r.code}, ${((r.out + r.err).match(/^(ERROR .*|review .*a-one.*)$/m) || [''])[0].replace(/^(.{230}).+/, '$1')}`;
// The item's fix reaches its delta round, whose reviewer finds the code right and the spec's second criterion wrong.
function round(file, at) {
  const { fixture, tree } = M.caughtTree(), read = (f) => fs.readFileSync(path.join(tree, f), 'utf8');
  const review = (...args) => run(fixture, ['review', '--item', 'a-one', '--tree', tree, ...args]);
  write(tree, 'src/a.ts', 'export const a = 1;\nexport const a2 = 2; // two\n');
  git(tree, ['commit', '-qam', 'a correction of the code']);
  const n = at || String(read(SPEC).split('\n').findIndex((l) => l.includes('a2 reads two')) + 1);
  write(tree, M.REVIEW, M.itemReview(`findings:\n  - criterion: 2\n    file: ${file}\n    line: "${n}"\n    evidence: the criterion says less than line 2 does\n    fix: change the spec only\n    severity: major\n`, 'fix'));
  return { tree, read, review, recorded: review('--reviewer', 'rev-2') };
}
const spec = round(SPEC), code = round('src/a.ts', '2');
console.log(`the delta's finding on the spec: ${line(spec.recorded)}\nthe same finding on the changed code line: ${line(code.recorded)}`);
const used = /BAD_REVIEW/.test(spec.recorded.err) ? code : spec;
write(used.tree, SPEC, used.read(SPEC).replace('- [ ] a2 reads two\n', '- [ ] a2 reads two, and says so\n'));
git(used.tree, ['commit', '-qam', 'the spec line']);
const next = used.review();
console.log(`after the commit of the spec alone: ${line(next)}\n   ${(next.out.match(/^next .*$/m) || [''])[0].slice(0, 160)}`);
process.exit(next.code === 3 ? 0 : 1);
```

## The trial of the item's half

Fix points 1 and 5 for the item review, on an export of the tip `0eb99022` on 2026-12-23. The second script exits 0 with it, and the 38 test files of `run-review` and `run-intent-review` stay green as on the tip, 371 of 371. Points 3 and 4 and the reviewer's text were not part of it. Applied from the repo's root with `git apply`. Use the diff of the five rows instead (Neighbours, above). This one stays as the record of what was tried on that date.

```diff
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-delta.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-delta.cjs
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-delta.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-delta.cjs
@@ -53,4 +53,7 @@ function rangeFiles(tree, commit) {
 }
 
+/** Whether `file` is an item spec or a brief: what it says of the lines the fix changed is the delta's to judge, changed or not. */
+const planFile = (file) => /^\.specs-inferno\/intents\/[^/]+\/(brief\.md|work-items\/[^/]+\.md)$/.test(path.posix.normalize(file));
+
 /**
  * What is wrong with the findings of the review file `rel` as a delta, or null when nothing is or
@@ -73,5 +76,5 @@ function deltaProblem(tree, rel, findings, same) {
     if (range === undefined) range = rangeFiles(tree, previous.commit.trim());
     if (range === null) continue;
-    if (!range.includes(path.posix.normalize(finding.file))) {
+    if (!range.includes(path.posix.normalize(finding.file)) && !planFile(finding.file)) {
       const span = `${previous.commit.trim().slice(0, 7)}..${lib.git(tree, ['rev-parse', '--short', 'HEAD'])}`;
       const listed = range.filter((file) => !lib.inLedger(file));
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-read.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-read.cjs
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-read.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-read.cjs
@@ -91,5 +91,5 @@ function afterRecord(tree, context, commit, review, result) {
   const { intent, item, config } = context;
   const fix = review.verdict === 'fix';
-  const holds = fix ? changedSince(tree, context, commit, review.files).length === 0
+  const holds = fix ? changedSince(tree, context, commit, [...review.files, ...review.findings.map((finding) => finding.file)]).length === 0
     : itemReviewCurrent(tree, { intent, item, files: review.files, config });
   if (holds) return result;
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-span.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-span.cjs
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-span.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-span.cjs
@@ -90,5 +90,5 @@ function changedSince(tree, context, from, listed) {
   const owned = itemFiles(context);
   return lib.gitLines(tree, ['diff', '--name-only', '--no-renames', `${from}..HEAD`], { tolerate: true })
-    .filter((file) => !inLedger(file) && (lib.ownedBy(file, owned) || listed.includes(file)));
+    .filter((file) => listed.includes(file) || (!inLedger(file) && lib.ownedBy(file, owned)));
 }
 
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review.cjs
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review.cjs
@@ -333,5 +333,5 @@ function step(tree, context, { ledger, exists, pending, current }) {
   // A fix review is owed again by any commit on the item's own paths, a granted one too, not only
   // on the files it listed: the usual answer to "this criterion has no test" is a new file.
-  const since = (from) => changedSince(tree, context, from, current.files);
+  const since = (from) => changedSince(tree, context, from, [...current.files, ...current.findings.map((finding) => finding.file)]);
   const holds = Boolean(item.review) && itemReviewCurrent(tree, { intent, item, files: current.files, config });
   if (item.review === 'settled') {
```
