# Handoff: the settle of a minor-only fix review counts any change to a listed file as the warm builder's correction, one made before the review's record included, so an item settles and lands with a finding nobody has fixed

Row 0di. Met on the first host on 2026-12-14 in the intent `the-site-speaks-the-apps-words-states-each-offer-one-way-and-catches-a-wrong-address`, whose session saw it and did not follow it. It went through once before, on 2026-11-20. Reproduced at `915c1677`, whose code this branch holds.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

## What is wrong

1. **Any change counts as the correction.** For a fix review whose findings are all minor, `step` reads the files changed since the commit the record stamps (`S/run-review.cjs:344`). When the review lists each of them, it calls `settle` (`:351-355`). `settle` asks one thing: a passing verify-item proof taken after that commit (`proofProblem`, `:371-380`). Nothing asks whether a builder had the findings when the change was made.
2. **Three changes that correct nothing pass.**
   - A commit of the item between the commit its reviewers read and the record.
   - An amend of the commit they read that changes its message only. The stamp drops to the merge base, so the first build itself reads as the correction.
   - A fold of main that changes a listed file after the record.
3. **The call breaks the promise of the line that sends to it.** When the item changed before its record, the record prints "that change is read before a builder takes a finding" and names `review --item` (`S/run-review-read.cjs:90-102`). For a major finding that call prints the delta, as `S/run-review-read.test.cjs:33` pins. For a minor-only fix it prints `settle owed`. No test records a minor-only fix after a change.
4. **The finding then leaves the run.** Integrate takes `settled` as it takes `clean`. The intent review is told the item's range as one "whose builder corrected minor findings" (`agents/reviewer/agent.md:39`), and no call prints the finding again.

## Evidence

On Alpha on 2026-12-14, item `sfa-a-wrong-address-gets-a-page-and-the-recommended-price-reads-in-dark`, times UTC:

| Time | What |
| --- | --- |
| 19:45:17 | `7917af2b0`, the build. Its review is printed at 19:45:26 |
| 19:45:59 | `d6b20febb`, one comment line in a file granted to the item. The review is printed again, over `09127a20d..d6b20febb` |
| 20:22:35 | `d1eac7f04`, the record: `fix`, one minor finding (`site/test/site-theme.spec.mjs:112`), stamped `7917af2b0`. The next `review --item` offers the settle |
| 20:48:38 | `645c5e43e`, the correction, which the session had sent to the builder anyway |
| 20:48:43 | `b58036744`, settled, rightly |

The stamp is the first print's end, which is row 0bh. `d6b20febb` was the only change since it, so it stood for the correction.

On 2026-11-20 the offer was followed, in the intent `the-lane-machine-and-lint-scripts-prove-every-refusal`, item `tls-the-scanner-store-and-the-readiness-scripts-prove-their-refusals`, on the build at `a8873ebb`. The record `1c57594a8` (22:59:23) stamps `d14e76332`. `4f866c2bc`, a type fix of 22:27:57, had changed a listed file before it. `bc4354ddc` settled the item 16 seconds after the record, with the finding as it stood. The builder still got the finding: `f0c714ddd` corrected it 8 minutes later, and that commit made the review owed again.

Every settle the host has on record, 56 over its branches on Alpha and Delta, read on 2026-12-14. Beta's and Omega's own clones were not read.

- 53 have a commit of the run branch's own on a listed file after the record. 3 have none: the one above, and two whose correction was committed before its record (`ec6770f27`, `56b653a87`).
- Those 3 and today's are the only ones whose item changed between the stamp and the record.
- No finding reached main unfixed.

The script at the end passes on Alpha on 2026-12-14. It ends `settled` in five cases with the finding's line as the reviewer left it, and in the first it also runs integrate, which completes the item. Cases 3, 4 and 5 print the review once, so row 0bh's fix does not reach them.

## How to fix

One question decides all of it: what answered the fix review on record? "The record" is the last commit that wrote either review file. `answer` in the diff at the end reads three facts, and `step` acts on them before the settle and before the delta.

1. **A change the item itself made between the read and the record owes the delta**, for a minor-only fix as for a major one. The delta's record then stamps a commit that holds that change, and a finding still open goes to the builder and settles as today. A listed file whose bytes at the record are the bytes read (`review_hash`) does not count: an amend that changed only the message moved the stamp and no byte (case 4, row 0au's point 3).
2. **A commit of the item itself after the record is the correction.** The settle, or the delta of a major finding, follows as today. Own commits are on HEAD's own line (`--first-parent --no-merges`, as `S/run-intent-fold.cjs:98` reads them), so a fold is none. A commit whose `Item:` trailers name other items alone is a peer's and is none either. A commit with no trailer counts: 26 of the 56 settles below have none after the record.
3. **No such commit, but a builder accepted since the record, owes the delta.** The builder found nothing left to change, for example because a fold already carried the correction. Without this rule the finding would print for ever, since there is nothing to commit. A dispatch alone is never read as the correction: 5 honest settles have none.
4. **None of the three prints the recorded findings** and the line that sends them to the builder, exit 2. This is row 0au's point 2, for a minor and a major finding alike.

**Build it as one change with rows 0bh, 0bs, 0cx (its item half) and 0au.** All five change `step`, `record`, `changedSince`, `readLine` and `afterRecord`, and a fix of one alone is partly undone by the next. The diff at the end holds the five together, against `1eb4a145`. The fixes of 0bh and 0di fit each other:

- Both lenses name the later print: the stamp is that print's end (0bh), nothing lies between it and the record, and no delta is owed here.
- One lens names the first print or none: the stamp stays at the first print, the change lies after it, and point 1 owes the delta.

**Tried on 2026-12-24** on an export of the tip. Of the six cases of the test at the end, five are red on the tip and the first is green there. All six are green with the diff. With it cases 1 to 3 of the script below owe the delta, and cases 4 and 5 print the finding. The flow's own suites were not run on this diff.

An existing test it turns on purpose: `S/run-sibling-review.test.cjs:105` and `:110` land only a sibling's commit after a fix review and expect the delta. They now get the recorded findings first, exit 2, and the delta or the refused settle after the item's own correction. Others that record two fix rounds with no commit between them may turn on the miss count.

Tests, in `S/run-review-read.test.cjs`:

- The test at `:33` runs for a minor finding as it does for a major one. Red today: the call prints `settle owed` where the delta belongs.
- A fold of main that changes a listed file after the record of a minor-only fix: exit 2, the finding and its next line, no `settle owed`. Red today.
- A correction committed before its record: the delta reads it, and a clean one lands the item.

The six cases of the test at the end go into a file of their own, `S/run-review-answer.test.cjs`.

Row 0cj logs a dispatch that no builder takes. It must not count under point 3: when 0cj is built, the dispatch record keeps its tier and `builtSince` leaves the tier `none` out. Today the tier stands in the dispatch log alone. Row 0ct comes after this group.

This row accepts nothing that is refused today. Row 0bs, in the same diff, does.

## Which part is the flow and which the host

The whole fix is the flow's. The host's session printed the review before the item's last commit, which the flow allows.

## Until it is built

- After a `fix` record with only minor findings, the findings go to the builder first, whatever the record or `review --item` prints. `settle owed` is answered only once a commit made after the record corrects every finding. The item then settles as it should, also when the offer was printed before.
- An item's review is printed after its last commit, one on a granted file included.
- A false settle shows in the ledger: the item's `review_commit` is the commit of its own `fix` record. Commit the correction and run `review --item`, which owes the delta. Integrate refuses the item until that is recorded.

The first and the last were run on the tip on 2026-12-14.

## The script

Copy it to `S/` as `repro-settle-without-correction.test.cjs` and run `node --test repro-settle-without-correction.test.cjs` there. Today it passes. With the fix every case fails at its `review: settled` assert, and the tests above replace it.

```js
'use strict';

// Reproduction for the handoff: a minor-only fix review settles on a change no builder made for it.
// No case below corrects the finding, and every one ends `settled`.

const assert = require('node:assert/strict');
const test = require('node:test');

const { git, run, write } = require('./review-fixture.cjs');
const { QUALITY, REVIEW, contractFix, host, ledger, shown } = require('./run-review-quality-fixture.cjs');

const GUARD = 'src/gift-card-guard.ts';
const code = (a, z = 1) => `export const a = ${a};\n//\n//\n//\n//\nexport const z = ${z};\n`;
const start = () => host({ files: { 'src/a.ts': code(1) }, change: { 'src/a.ts': code(2) } });
const verify = (h) => assert.equal(h.at(['verify-item', 'a-one']).code, 0);

/** One dispatch of a-one as the orchestrator runs it: logged, its grants, written, accepted, proved, committed. */
function turn(h, files, { granted = [], proof = true } = {}) {
  const logged = h.at(['dispatch-log', 'alpha', '--item', 'a-one', '--tier', 'cheap', '--agent', 'specsmd-inferno-builder-cheap', '--json']);
  const id = JSON.parse(logged.out).dispatch_id;
  for (const file of granted) assert.equal(h.at(['grant', id, '--path', file]).code, 0);
  for (const [file, body] of Object.entries(files)) write(h.tree, file, body);
  assert.equal(h.at(['accept-dispatch', id, '--changed-paths', JSON.stringify(Object.keys(files))]).code, 0);
  if (proof) verify(h);
  git(h.tree, ['add', '--', ...Object.keys(files)]);
  git(h.tree, ['commit', '-qm', 'a turn on a-one\n\nItem: a-one']);
}

/** Both lens files written over `files` with one minor finding, on src/a.ts line 1, and recorded. */
function record(h, files = ['src/a.ts']) {
  const list = `files: [${files.join(', ')}]`;
  write(h.tree, REVIEW, contractFix('minor').replace('files: [src/a.ts]', list));
  write(h.tree, QUALITY, `item: a-one\nverdict: clean\n${list}\n`);
  return h.review();
}

/** Run `review --item`, and where it asks for a proof the two calls it prints. Returns what each said. */
function asPrinted(h) {
  const line = git(h.tree, ['show', 'HEAD:src/a.ts']).split('\n')[0];
  const said = [h.review()];
  const asked = /^run run\.cjs (verify-item .+?), then /m.exec(said[0].out);
  if (asked) {
    assert.equal(run(h.fixture, asked[1].split(' ')).code, 0);
    said.push(h.review());
  }
  for (const one of said) console.log('   ', one.code, one.out.split('\n')[0]);
  assert.match(ledger(h.tree), /review: settled\n/, shown(said[said.length - 1]));
  assert.equal(git(h.tree, ['show', 'HEAD:src/a.ts']).split('\n')[0], line, 'the line the finding names is as the reviewer read it');
}

test('1. as met: printed twice around a granted commit, the proof taken before that commit', () => {
  const h = start();
  turn(h, { 'src/a.ts': code(3) });
  h.review();
  turn(h, { [GUARD]: 'export const guard = 1;\n' }, { granted: [GUARD] });
  h.review();
  assert.match(record(h, ['src/a.ts', GUARD]).out, /that change is read before a builder takes a finding$/m);
  asPrinted(h);
  assert.equal(h.at(['integrate', '--item', 'a-one']).code, 0, 'and the item lands');
});

test('2. the same with the proof taken at that commit, as `review --item` asks for it', () => {
  const h = start();
  turn(h, { 'src/a.ts': code(3) });
  h.review();
  turn(h, { [GUARD]: 'export const guard = 1;\n' }, { granted: [GUARD], proof: false });
  assert.match(h.review().out, /^verify-item owed for a-one before its review: /m);
  verify(h);
  h.review();
  record(h, ['src/a.ts', GUARD]);
  asPrinted(h);
});

test('3. one print and a right stamp: a commit on a listed file while the reviewers read', () => {
  const h = start();
  turn(h, { 'src/a.ts': code(3) });
  h.review();
  turn(h, { 'src/a.ts': code(3, 7) }, { proof: false });
  verify(h);
  record(h);
  asPrinted(h);
});

test('4. an amend after the print that adds only a Cases: line', () => {
  const h = start();
  turn(h, { 'src/a.ts': code(3) });
  h.review();
  git(h.tree, ['commit', '-q', '--amend', '-m', 'a turn on a-one\n\nCases: TC-001\nItem: a-one']);
  record(h);
  asPrinted(h);
});

test('5. nothing changed before the record: a fold of main on a listed file after it', () => {
  const h = start();
  turn(h, { 'src/a.ts': code(3) });
  h.review();
  assert.equal(record(h).code, 2);
  write(h.fixture.root, 'src/a.ts', code(1, 9));
  git(h.fixture.root, ['commit', '-qam', 'a change on main']);
  git(h.tree, ['merge', '-q', '--no-edit', 'main']);
  asPrinted(h);
});
```

## The diff of rows 0di, 0bh, 0bs, 0cx (item half) and 0au

Against `1eb4a145`, applied from the repo's root with `git apply`. It holds no text of an agent or a command file and no CHANGELOG line. Those stand in each row.

```diff
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-dispatch.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-dispatch.cjs
@@ -264,5 +264,12 @@ function currentRecords(tree) {
 }
 
+/** Whether a builder dispatched for `item` at or after `commit` was accepted. */
+function builtSince(tree, intent, item, commit) {
+  return currentRecords(tree).some((record) => record.phase === 'accepted' && record.assignment.intent === intent &&
+    itemsOf(record).includes(item) && lib.git(tree, ['merge-base', '--is-ancestor', commit, record.beforeSnapshot.head_sha], { tolerate: true }) !== null);
+}
+
 module.exports = {
+  builtSince,
   ...snapshots,
   acceptDispatch,
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-delta.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-delta.cjs
@@ -47,4 +47,10 @@ function previousReview(tree, rel) {
 }
 
+/** Whether `file` is the brief or an item spec of the intent: the ledger files a finding may ask to change. */
+const planFile = (intentId, file) => {
+  const dir = path.posix.join(lib.SPECS_DIR, 'intents', intentId);
+  return file === `${dir}/brief.md` || (path.posix.dirname(file) === `${dir}/work-items` && file.endsWith('.md'));
+};
+
 /** The files the range changed, or null when the commit the previous review read is not in this history. */
 function rangeFiles(tree, commit) {
@@ -73,5 +79,7 @@ function deltaProblem(tree, rel, findings, same) {
     if (range === undefined) range = rangeFiles(tree, previous.commit.trim());
     if (range === null) continue;
-    if (!range.includes(path.posix.normalize(finding.file))) {
+    const named = path.posix.normalize(finding.file);
+    // What the spec says of the lines the fix changed is the delta's to judge, whether the range changed the spec or not.
+    if (!range.includes(named) && !planFile(rel.split(path.sep)[2], named)) {
       const span = `${previous.commit.trim().slice(0, 7)}..${lib.git(tree, ['rev-parse', '--short', 'HEAD'])}`;
       const listed = range.filter((file) => !lib.inLedger(file));
@@ -83,3 +91,3 @@ function deltaProblem(tree, rel, findings, same) {
 }
 
-module.exports = { SAME_INTENT, SAME_ITEM, deltaProblem, previousReview };
+module.exports = { SAME_INTENT, SAME_ITEM, deltaProblem, planFile, previousReview };
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-quality.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-quality.cjs
@@ -197,5 +197,6 @@ function lensesWaiting(tree, context, { fork, dispatch }) {
   if (recorded.length > 0) {
     const from = recorded[0].commit.trim();
-    const listed = recorded.flatMap((doc) => (Array.isArray(doc.files) ? doc.files : []));
+    const listed = recorded.flatMap((doc) => [...(Array.isArray(doc.files) ? doc.files : []),
+      ...(Array.isArray(doc.findings) ? doc.findings.map((finding) => finding.file) : [])]);
     span = { from, paths: [...new Set([...listed, ...changedSince(tree, context, from, listed)])] };
   }
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-read.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-read.cjs
@@ -42,6 +42,6 @@ const short = (tree, rev) => lib.git(tree, ['rev-parse', '--short', rev]);
  * to name the range it read, the range `body` prints. A first review, with no `previous`, gets none.
  */
-function readLine(previous, body) {
-  const range = previous && body.map((line) => /^ {2}range (\S+)/.exec(line)).find(Boolean);
+function readLine(previous, body, again = false) {
+  const range = (previous || again) && body.map((line) => /^ {2}range (\S+)/.exec(line)).find(Boolean);
   return range ? [`  ${READ_KEY} ${range[1]}: write ${READ_KEY}: ${range[1]} into the file, also when the earlier verdict still holds`] : [];
 }
@@ -54,6 +54,7 @@ function readLine(previous, body) {
 function holdRead(tree, file, printed) {
   const named = readDoc(tree, file)[READ_KEY];
-  if (named === undefined || printed.length === 0) return;
-  if (typeof named === 'string' && printed.some((one) => one.range === fullRange(tree, named))) return;
+  if (named === undefined || printed.length === 0) return printed[0];
+  const match = typeof named === 'string' ? printed.find((one) => one.range === fullRange(tree, named)) : null;
+  if (match) return match;
   const shown = [...new Set(printed.map((one) => one.printed))].join(' or ');
   throw bad(file, `${READ_KEY} names ${JSON.stringify(named)}, and its dispatch printed ${shown}: write the range it printed`);
@@ -67,6 +68,6 @@ function heldRanges(tree, context, files) {
   const { intent, item, rel } = context;
   const ranges = notedRanges(tree, intent.id, item.id);
-  for (const file of files) holdRead(tree, file, ranges.filter((one) => one.lens === (file === rel ? 'contract' : 'quality')));
-  return ranges;
+  const read = files.map((file) => holdRead(tree, file, ranges.filter((one) => one.lens === (file === rel ? 'contract' : 'quality'))));
+  return read.every(Boolean) ? ranges.filter((one) => read.includes(one)) : ranges;
 }
 
@@ -78,5 +79,5 @@ function heldRanges(tree, context, files) {
 function stampOf(tree, ranges, files) {
   const read = ranges.length > 0 ? ranges[0].range.split('..')[1] : lib.git(tree, ['rev-parse', 'HEAD']);
-  return { commit: lib.git(tree, ['merge-base', read, 'HEAD']), hash: filesHash(tree, files, read) };
+  return { read, commit: lib.git(tree, ['merge-base', read, 'HEAD']), hash: filesHash(tree, files, read) };
 }
 
@@ -88,8 +89,10 @@ function stampOf(tree, ranges, files) {
  * `context.item` is the item as the record left it.
  */
-function afterRecord(tree, context, commit, review, result) {
+function afterRecord(tree, context, commit, review, result, read = commit) {
   const { intent, item, config } = context;
   const fix = review.verdict === 'fix';
-  const holds = fix ? changedSince(tree, context, commit, review.files).length === 0
+  const listed = [...review.files, ...review.findings.map((finding) => finding.file)];
+  const from = lib.git(tree, ['cat-file', '-e', `${read}^{commit}`], { tolerate: true }) === null ? commit : read;
+  const holds = fix ? changedSince(tree, context, from, listed).length === 0
     : itemReviewCurrent(tree, { intent, item, files: review.files, config });
   if (holds) return result;
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-span.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-span.cjs
@@ -24,4 +24,5 @@ const lib = require('./run-lib.cjs');
 const dispatch = require('./run-dispatch.cjs');
 const { grantedPaths } = require('./run-grant.cjs');
+const { planFile } = require('./run-review-delta.cjs');
 
 const { RunError } = lib;
@@ -87,8 +88,8 @@ const itemFiles = (context) => [...new Set([...(context.editable || []), ...(con
  * its paths, so one that takes an owned file away is a change of the item too.
  */
-function changedSince(tree, context, from, listed) {
+function changedSince(tree, context, from, listed, to = 'HEAD') {
   const owned = itemFiles(context);
-  return lib.gitLines(tree, ['diff', '--name-only', '--no-renames', `${from}..HEAD`], { tolerate: true })
-    .filter((file) => !inLedger(file) && (lib.ownedBy(file, owned) || listed.includes(file)));
+  return lib.gitLines(tree, ['diff', '--name-only', '--no-renames', `${from}..${to}`], { tolerate: true })
+    .filter((file) => (inLedger(file) ? planFile(context.intent.id, file) && listed.includes(file) : lib.ownedBy(file, owned) || listed.includes(file)));
 }
 
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review.cjs
@@ -53,7 +53,7 @@ const { RunError } = lib;
  * first review has none. `actor` is `quality` for the quality lens.
  */
-function reviewerLines(config, subject, previous, body, actor = 'reviewer') {
+function reviewerLines(config, subject, previous, body, actor = 'reviewer', again = false) {
   const { agent, model } = hostActor(actor, config);
-  return [`dispatch ${agent}${model ? ` model ${model}` : ''} ${subject}`, ...(previous ? [`  previous ${previous}`] : []), ...body, ...readLine(previous, body)];
+  return [`dispatch ${agent}${model ? ` model ${model}` : ''} ${subject}`, ...(previous ? [`  previous ${previous}`] : []), ...body, ...readLine(previous, body, again)];
 }
 
@@ -161,8 +161,9 @@ function lensDispatch(tree, context, which, span, proof) {
   const ranged = rangeLines(tree, context, which, range, paths, gone);
   const lines = [...ranged.lines, ...goneLine(gone)];
+  const again = lens.notedRanges(tree, intent.id, item.id).some((one) => one.lens === which);
   const payload = { agent, model, range, previous, paths, paths_file: ranged.file, gone, spec, brief, write: rel };
   if (quality) {
     const body = lens.qualityBody(tree, context, { ranged: lines, read: paths, spec, brief });
-    return { payload: { ...payload, standards: body.standards, lint: body.lint }, lines: reviewerLines(config, `item ${item.id}`, previous, body.lines, 'quality') };
+    return { payload: { ...payload, standards: body.standards, lint: body.lint }, lines: reviewerLines(config, `item ${item.id}`, previous, body.lines, 'quality', again) };
   }
   return {
@@ -177,5 +178,5 @@ function lensDispatch(tree, context, which, span, proof) {
       `  brief ${brief}`,
       `  write ${rel}`,
-    ]),
+    ], 'reviewer', again),
   };
 }
@@ -238,8 +239,12 @@ async function record(tree, context, ledger) {
   const review = lens.mergeReviews(parseItemReview(tree, rel, item.id, { recorded: false }),
     quality || lens.readQuality(tree, qualityRel, item.id, { recorded: true }));
-  const { commit, hash } = stampOf(tree, ranges, review.files);
+  const { commit, hash, read } = stampOf(tree, ranges, review.files);
+  // No attempt since the fix review on record: its findings are open still, so this one is no miss.
+  const since = (from, to) => changedSince(tree, context, from, listedBy(review), to);
+  const last = item.review === 'fix' && item.review_commit ? answer(tree, context, review, since) : null;
+  const untried = Boolean(last) && !last.commit && !last.dispatch;
   const result = writer.reviewItem({
     file: ledger.file, intent: intent.id, item: item.id, verdict: review.verdict,
-    files_hash: hash, tier: builtBy(item), commit,
+    files_hash: hash, tier: untried ? item.review_tier || builtBy(item) : builtBy(item), commit, untried,
   });
   for (const [file, id] of signed) {
@@ -257,5 +262,5 @@ async function record(tree, context, ledger) {
     `(${result.tier}, ${result.misses} miss${result.misses === 1 ? '' : 'es'})`;
   const verdict = verdictResult(tree, { ...context, item: updated }, review, head);
-  return afterRecord(tree, { ...context, item: updated }, commit, review, { ...verdict, out: [...ran, ...verdict.out] });
+  return afterRecord(tree, { ...context, item: updated }, commit, review, { ...verdict, out: [...ran, ...verdict.out] }, read);
 }
 
@@ -333,6 +338,7 @@ function step(tree, context, { ledger, exists, pending, current }) {
   // A fix review is owed again by any commit on the item's own paths, a granted one too, not only
   // on the files it listed: the usual answer to "this criterion has no test" is a new file.
-  const since = (from) => changedSince(tree, context, from, current.files);
-  const holds = Boolean(item.review) && itemReviewCurrent(tree, { intent, item, files: current.files, config });
+  const listed = listedBy(current);
+  const since = (from, to) => changedSince(tree, context, from, listed, to);
+  const holds = Boolean(item.review) && itemReviewCurrent(tree, { intent, item, files: bound(item, current), config });
   if (item.review === 'settled') {
     if (holds) return settledResult(tree, context, `review ${item.id} settled for the current files (settled at ${short(tree, item.review_commit)})`);
@@ -340,7 +346,11 @@ function step(tree, context, { ledger, exists, pending, current }) {
     const recorded = previousReview(tree, context.rel);
     const from = recorded ? recorded.commit.trim() : item.review_commit;
-    return owed(tree, context, 'a file the settled review lists changed since it settled', from, [...new Set([...current.files, ...since(from)])]);
+    return owed(tree, context, 'a file the settled review lists changed since it settled', from, [...new Set([...bound(item, current), ...since(from)])]);
   }
   const touched = item.review === 'fix' && item.review_commit ? since(item.review_commit) : [];
+  const answered = touched.length > 0 ? answer(tree, context, current, since) : null;
+  if (answered && !answered.early && !answered.commit && !answered.dispatch) {
+    return verdictResult(tree, context, current, `review ${item.id} ${current.verdict}, read at ${short(tree, item.review_commit)}: no correction of its findings since`);
+  }
   if (holds && touched.length === 0) {
     const head = `review ${item.id} ${current.verdict} for the current files (read at ${short(tree, item.review_commit)})`;
@@ -350,5 +360,7 @@ function step(tree, context, { ledger, exists, pending, current }) {
   const from = item.review_commit || forkPoint(tree, config, intent);
   if (item.review === 'fix' && item.review_weight === 'minor' && touched.length > 0) {
-    const unlisted = touched.filter((file) => !current.files.includes(file));
+    if (answered.early) return owed(tree, context, `${answered.early} changed after its reviewer read it and before its record, so no correction of its findings`, from, paths);
+    if (!answered.commit) return owed(tree, context, 'the correction round changed nothing, and the item changed since the last review', from, paths);
+    const unlisted = touched.filter((file) => !listed.includes(file));
     const other = otherItemCommit(tree, item.id, item.review_commit, touched);
     if (other) return owed(tree, context, other, from, paths);
@@ -359,4 +371,32 @@ function step(tree, context, { ledger, exists, pending, current }) {
 }
 
+/** The files a review lists and those its findings name: a correction in any of them is one the review asked for. */
+const listedBy = (review) => [...new Set([...review.files, ...review.findings.map((finding) => finding.file)])];
+
+/** The files a recorded review binds: those it lists, and for a settled one the code its findings name too. */
+const bound = (item, review) => (item.review === 'settled' ? listedBy(review).filter((file) => !lib.inLedger(file)) : review.files);
+
+/**
+ * What answered the fix review on record, R the commit that wrote it: `early`, the files the item
+ * itself changed after its reviewer read it and before R; `commit`, whether a commit of the item
+ * since R changed a file it reads; `dispatch`, whether a builder of the item was accepted since R.
+ */
+function answer(tree, context, current, since) {
+  const { item, intent } = context;
+  const { ownCommits } = require('./run-sibling.cjs');
+  const { builtSince } = require('./run-dispatch.cjs');
+  const record = lib.git(tree, ['log', '-1', '--format=%H', '--', context.rel, context.qualityRel]);
+  // The hash is of the bytes read, so a listed file that still holds it changed in no byte, whatever a rewrite did to the stamp.
+  const same = filesHash(tree, current.files, record) === item.review_hash;
+  const before = since(item.review_commit, record).filter((file) => !(same && current.files.includes(file)));
+  const early = before.length > 0 && ownCommits(tree, item.id, item.review_commit, record, before).length > 0;
+  const after = since(record);
+  return {
+    early: early ? before.join(', ') : null,
+    commit: after.length > 0 && ownCommits(tree, item.id, record, 'HEAD', after).length > 0,
+    dispatch: builtSince(tree, intent.id, item.id, record),
+  };
+}
+
 function settledResult(tree, context, head) {
   const { item } = context;
@@ -403,5 +443,5 @@ function settle(tree, context, ledger, current, touched) {
   const commit = lib.git(tree, ['rev-parse', 'HEAD']);
   writer.reviewItem({
-    file: ledger.file, intent: intent.id, item: item.id, verdict: 'settled', files_hash: filesHash(tree, current.files), tier: builtBy(item), commit,
+    file: ledger.file, intent: intent.id, item: item.id, verdict: 'settled', files_hash: filesHash(tree, bound({ review: 'settled' }, current)), tier: builtBy(item), commit,
   });
   const state = path.join(lib.SPECS_DIR, 'state.yaml');
@@ -437,5 +477,5 @@ function owedReviews(tree, ledger, ids, options) {
       continue;
     }
-    if (!itemReviewCurrent(tree, { intent, item, files: reviewed.files, configFile: options.config })) {
+    if (!itemReviewCurrent(tree, { intent, item, files: bound(item, reviewed), configFile: options.config })) {
       lines.push(`${id}: a file it lists changed since its review, run ${command}`);
     }
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-sibling.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-sibling.cjs
@@ -132,3 +132,15 @@ function otherItemCommit(tree, id, from, files) {
 }
 
-module.exports = { otherItemCommit, siblingCommits, siblingLines };
+/**
+ * The commits of item `id` itself on HEAD's own line in `from..to` that changed one of `files`: no
+ * merge, and none whose `Item:` trailers name other items alone. A commit with no trailer counts.
+ */
+function ownCommits(tree, id, from, to, files) {
+  return lib.gitLines(tree, ['--literal-pathspecs', 'rev-list', '--first-parent', '--no-merges', `${from}..${to}`, '--', ...files])
+    .filter((commit) => {
+      const named = trailerItems(tree, commit);
+      return named.length === 0 || named.includes(id);
+    });
+}
+
+module.exports = { ownCommits, otherItemCommit, siblingCommits, siblingLines };
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/state-review.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/state-review.cjs
@@ -132,10 +132,12 @@ function reviewItem(options) {
   const field = (key) => entryField(lines, item, key);
   if (verdict === 'settled') refuseUnsettled(file, options, field);
-  const { serious, weight } = verdict === 'clean' ? { serious: false, weight: 'none' } : fixWeight(file, options);
+  const { serious, weight: weighed } = verdict === 'clean' ? { serious: false, weight: 'none' } : fixWeight(file, options);
   const previous = missCount({
     review_misses: field('review_misses'), review_rejections: field('review_rejections'),
     review_tier: field('review_tier'), complexity: field('complexity'),
   });
-  const misses = previous + (serious ? 1 : 0);
+  // `untried`: no correction ran since the fix review on record, so an open finding counts no second time, nor as a repeat.
+  const weight = options.untried && weighed === 'repeat' && field('review_weight') !== 'repeat' ? (serious ? 'serious' : 'minor') : weighed;
+  const misses = previous + (serious && !options.untried ? 1 : 0);
   const reviewedAt = nowIso(options.now);
   // Each insert lands directly under `status:`, so write back to front to leave the order
```

## The test of the five rows

`S/run-review-answer.test.cjs`:

```js
'use strict';

// What answers a fix review on record: only a commit of the item itself made after that record. A
// change made before it, a peer's commit, a rewrite that moved no byte and a fold answer nothing.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { git, write } = require('./review-fixture.cjs');
const { QCLEAN, QUALITY, REVIEW, contractFix, host, ledger, shown } = require('./run-review-quality-fixture.cjs');

const SPEC = '.specs-inferno/intents/alpha/work-items/a-one.md';
const code = (a, z = 1) => `export const a = ${a};\n//\n//\n//\n//\nexport const z = ${z};\n`;
const field = (h, key) => new RegExp(`${key}: (\\S+)`).exec(ledger(h.tree))[1];
const verify = (h) => assert.equal(h.at(['verify-item', 'a-one']).code, 0);
const peer = (h) => { write(h.tree, 'src/a.ts', code(3, 5)); git(h.tree, ['commit', '-qam', 'a peer\n\nItem: a-two']); };

/** One builder's turn on a-one, logged and accepted, and committed when it wrote a file. */
function turn(h, files) {
  const id = JSON.parse(h.at(['dispatch-log', 'alpha', '--item', 'a-one', '--tier', 'cheap', '--agent', 'b', '--json']).out).dispatch_id;
  for (const [file, body] of Object.entries(files)) write(h.tree, file, body);
  const accepted = h.at(['accept-dispatch', id, '--changed-paths', JSON.stringify(Object.keys(files))]);
  assert.equal(accepted.code, 0, shown(accepted));
  if (Object.keys(files).length === 0) return;
  git(h.tree, ['add', '-A']);
  git(h.tree, ['commit', '-qm', 'a turn\n\nItem: a-one']);
}

function recorded(h, body) {
  write(h.tree, REVIEW, body);
  write(h.tree, QUALITY, QCLEAN);
  return h.review();
}

/** a-one built and its first review printed. */
function printed() {
  const h = host({ files: { 'src/a.ts': code(1), 'src/a2.test.ts': '// t\n' }, change: { 'src/a.ts': code(2) } });
  turn(h, { 'src/a.ts': code(3) });
  assert.equal(h.review().code, 3);
  return h;
}

test('a correction made after the record settles a minor-only fix', () => {
  const h = printed();
  assert.equal(recorded(h, contractFix('minor')).code, 2);
  turn(h, { 'src/a.ts': code(4) });
  verify(h);
  assert.equal(h.review().code, 0);
  assert.equal(field(h, 'review'), 'settled');
});

test('after a peer\'s commit an open finding goes to its builder first, and the delta after it counts one miss', () => {
  const h = printed();
  recorded(h, contractFix('major'));
  peer(h);
  const open = h.review();
  assert.equal(open.code, 2, shown(open));
  assert.match(open.out, /^FINDING .*\n(?:.*\n)*next /m);
  turn(h, { 'src/a.ts': code(4, 5) });
  verify(h);
  assert.equal(h.review().code, 3, 'the delta reads the correction and the peer\'s change');
  recorded(h, contractFix('major'));
  assert.equal(field(h, 'review_misses'), '2');
});

test('the item\'s own change before the record owes the delta, and the finding it leaves open is no second miss', () => {
  const h = printed();
  write(h.tree, 'src/a.ts', code(3, 7));
  git(h.tree, ['commit', '-qam', 'the item, while its reviewers read']);
  assert.equal(recorded(h, contractFix('major')).code, 3);
  assert.equal(h.review().code, 3);
  assert.equal(recorded(h, `${contractFix('major')}    repeat: true\n`).code, 2);
  assert.deepEqual([field(h, 'review_misses'), field(h, 'review_weight')], ['1', 'serious']);
});

test('a fold that answered the finding opens the delta once a builder found nothing to change', () => {
  const h = printed();
  recorded(h, contractFix('minor'));
  write(h.fixture.root, 'src/a.ts', code(1, 9));
  git(h.fixture.root, ['commit', '-qam', 'main']);
  git(h.tree, ['merge', '-q', '--no-edit', 'main']);
  assert.equal(h.review().code, 2);
  turn(h, {});
  verify(h);
  assert.equal(h.review().code, 3);
});

test('the spec a finding names is read: a minor one settles on the spec commit, a major one owes the delta', () => {
  for (const severity of ['minor', 'major']) {
    const h = printed();
    assert.equal(recorded(h, contractFix(severity, SPEC, 3)).code, 2);
    const file = path.join(h.tree, SPEC);
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/^(# .*)$/m, '$1\n\nThe spec line.'));
    git(h.tree, ['commit', '-qam', 'the spec']);
    if (severity === 'minor') verify(h);
    const next = h.review();
    assert.equal(next.code, severity === 'minor' ? 0 : 3, shown(next));
    if (severity === 'major') assert.match(next.out, /paths .*work-items\/a-one\.md/);
  }
});

test('the file a minor finding names outside `files` settles, and a later change of it re-owes the item', () => {
  const h = printed();
  recorded(h, contractFix('minor', 'src/a2.test.ts'));
  turn(h, { 'src/a2.test.ts': '// u\n' });
  verify(h);
  assert.equal(h.review().code, 0);
  turn(h, { 'src/a2.test.ts': '// changed after the settle\n' });
  assert.equal(h.review().code, 3);
  assert.match(shown(h.at(['integrate', '--item', 'a-one'])), /a file it lists changed since its review/);
});
```
