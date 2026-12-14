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

Both conditions go before the settle in `step`, inside the branch at `S/run-review.cjs:351`. "The record" is the last commit that wrote either review file.

1. A file of the item or of the review that changed between `review_commit` and the record owes the delta, as it does for a major finding. The delta's record then stamps a commit that holds that change, and a finding still open goes to the builder and settles as today.
2. With no commit of the run branch's own after the record on the changed files, `review --item` prints the recorded findings and the line that sends them to the builder, exit 2. Own commits are those `S/run-intent-fold.cjs:98` names, `--first-parent --no-merges`, so a fold is none. An `Item:` trailer or a dispatch is no test for it: 26 of the 56 settles have no trailer after the record, and 5 honest ones have no dispatch between the record and the settle.

Tried in a scratch copy, not committed here. `changedSince` (`S/run-review-span.cjs:89`) takes the end of its range as a last argument, `HEAD` by default, and the branch opens with:

```js
const recorded = lib.git(tree, ['log', '-1', '--format=%H', '--', context.rel, context.qualityRel]);
const early = changedSince(tree, context, item.review_commit, current.files, recorded);
if (early.length > 0) return owed(tree, context, `${early.join(', ')} changed after its reviewer read it and before its record, so no correction of its findings`, from, paths);
if (lib.gitLines(tree, ['--literal-pathspecs', 'rev-list', '--first-parent', '--no-merges', `${recorded}..HEAD`, '--', ...touched]).length === 0) {
  return verdictResult(tree, context, current, `review ${item.id} ${current.verdict}, read at ${short(tree, item.review_commit)}: no commit corrects its findings yet`);
}
```

With it the script's cases 1 to 4 owe the delta and case 5 prints the finding. The 27 test files that record a minor finding or call `changedSince` stay green, 321 tests with the two below. Walked to its end, case 1 goes: the delta, the finding still open with no miss added, the builder, the settle.

Tests, in `S/run-review-read.test.cjs`:

- The test at `:33` runs for a minor finding as it does for a major one. Red today: the call prints `settle owed` where the delta belongs.
- A fold of main that changes a listed file after the record of a minor-only fix: exit 2, the finding and its next line, no `settle owed`. Red today.
- A correction committed before its record: the delta reads it, and a clean one lands the item.

Build it with rows 0bh and 0au, which change the same calls. Row 0bh stamps the print each lens read, so a change both read owes no delta here. Row 0au's point 2 sends the findings to the builder before the delta of a peer's change. When it does that here too, condition 1 must still owe the delta after the correction, never the settle.

It accepts nothing that is refused today.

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
