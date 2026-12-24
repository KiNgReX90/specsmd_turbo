# Handoff: an item review's record stamps the end of the first range printed since the last record, even when every lens's `read` line names a later print and the record has already held that line to the later print, so a record after a correction owes a delta over a correction both lenses read

Row 0bh. Met on the first host on 2026-11-23 by the Delta session of the release-line intent `dossierforge-keeps-a-verified-copy-of-the-record-on-its-own` (its outbox line #24), on the build at `a8873ebb`. The tip `86b10a92` holds the same `src/`. Reproduced on the tip with the script at the end. Point 3 was met again on 2026-12-14, and there the early stamp offered to settle a finding nobody had fixed, which is row 0di. Met again on 2026-12-22 on six items of one intent on Delta, where one stamp reopened 4,818 added lines its reviewer had read and a check of the host that reads the stamp went red (points 4 and 6). Met once more that morning on Omega, at the second round of an item its review had sent back.

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of the tip.

## What is wrong

1. **The stamp takes the first print.** Each `review --item` that prints a dispatch notes its range per lens (`S/run-review.cjs:117`, `noteDispatched` at `S/run-review-quality.cjs:157-162`). The record stamps the end of the first range noted since the last record (`stampOf`, `S/run-review-read.cjs:78-81`, `ranges[0]`). The files hash is taken there too. The header gives the reason (`:10-13`): "nobody can tell which print the reviewer read, so the older end costs at most one delta too many".
2. **But the record can tell.** Each lens file may name the range it read under `read`, and the record holds that line to a range its own lens printed since the last record before it stamps (`heldRanges` and `holdRead`, `:54-71`, called at `S/run-review.cjs:236`). `stampOf` never reads the match. So when a correction lands between two prints and both lenses name the later print, the record still stamps the earlier end. `afterRecord` (`:90-102`) then finds the corrected files changed since the stamp and owes a delta over the correction both lenses read.
3. **A first review printed again does not ask for the line.** `readLine` (`:44-47`, from `reviewerLines`, `S/run-review.cjs:55-58`) asks for `read` only when the dispatch names a `previous` file. A first review printed twice therefore gets no line, so the record cannot tell which print its lenses read, even after point 2 is fixed.
4. **What the extra delta costs.** The flow's answer to the owed delta is a fresh dispatch of each lens (`S/run-review.cjs:50-51`). That means two cold reviews, the contract lens with its mutants, of a correction both lenses have already judged. A delta's reviewer may also raise a new blocker or major on any line its range changed (`src/flows/inferno/commands/inferno-reviewer.md:37`, `inferno-reviewer-quality.md:55` beside it), so every line of the item since the first print is open again. A clean fold of the base leaves a rightly stamped review standing (`S/run-review-hash.cjs:9-11`). After an early stamp the branch's own commits stand in that walk, so the review stays owed whatever the fold did.
5. **For a minor-only fix the early stamp costs a proof, not a delta.** The header's "at most one delta too many" holds for a clean or a serious review. For a fix whose findings are all minor, `step` reads every change since the stamp as the warm builder's correction, so `review --item` offers to settle the item before any builder had the finding. Row 0di holds that half. This row's fix ends it only where both lenses read the later print.
6. **The stamp is read outside the review step.** `commit:` in the lens files and `review_commit` in the ledger say which commit the review read. A host check that holds a record to its item's last commit refuses one whose lenses did read that commit.

## Evidence

The first host's Delta (Debian), tree `~/dev/Skoft_CRA-inferno-dossierforge-keeps-a-verified-copy-of-the-record-on-its-own`, branch `inferno-intent/dossierforge-keeps-a-verified-copy-of-the-record-on-its-own-20261120T205133Z`, `flow.lock` at `a8873ebb` (0.1.85), item `akb-settings-data-shows-the-automatic-backup-switch`. Read on Delta 2026-11-23 about 12:40Z, read only. Times UTC (Delta's clock runs EST).

- 10:47:38Z `f1638def8`, the item's start. The item's builder was dispatched at 10:49:03Z (dispatch log).
- 11:16:48Z `11dcb14b7`, the item's build. The item's lens note `review-lenses/<intent>/akb-settings-data-shows-the-automatic-backup-switch.json` was created at 11:16:49Z (its folder's mtime), when the first print of the review noted the range ending at `11dcb14b7`.
- Three corrections by the item's builder, with no review recorded before them: `ee34de837` 12:04:07Z, `07e8bfc94` 12:19:47Z and `e2aa35230` 12:28:32Z, dispatched at 11:56:57Z, 12:13:22Z and 12:24:05Z.
- 12:33:07Z `dda86dcbe`, the item's first record. Both review files are new in this commit and both carry `read: f1638def8..e2aa35230`. The `commit:` line and the ledger's `review_commit` read `11dcb14b7`, with the hash of the files at `11dcb14b7`. The record printed "clean, recorded at 11dcb14b7" and owed the review again.
- 12:34:17Z `782631274`, the second record: both files `read: 11dcb14b7..dda86dcbe`, stamp `dda86dcbe`. The lens note now reads `{"lenses":["contract","quality"],"ranges":[]}`.
- `git log 11dcb14b7..dda86dcbe` holds three commits on the item's paths. They are the three corrections, all inside `f1638def8..e2aa35230`, which both lenses read. The only other commit is `dda86dcbe`, which touches only the two review files and `.specs-inferno/state.yaml`.
- The session's FLOW line, verbatim: "#24 FLOW an item review recorded after a correction (0au: no record before it) is stamped at the end of the FIRST range printed since the last record, not the range its read line names, so it owes a delta over changes both lenses already read | evidence: run-review-read.cjs stampOf takes ranges[0]; akb-settings-data recorded 'clean, recorded at 11dcb14b7' with read f1638def8..e2aa35230, commit dda86dcbe | workaround: the same warm reviewers restate read 11dcb14b7..dda86dcbe and I record again".
- The script below passes on the tip on Alpha at 2026-11-23 12:42Z, in two cases. First, a first review printed again after a correction: the second print asks for no `read` line. Both files name the second print (`ad8f7d2..0f2019d`), and the record stamps `95fd983`, the end of the first print. Its next call owes `95fd983..0a93eed`, which holds the correction. Second, a delta printed before and after a correction: both prints ask for the line, and both files name the second print. The record stamps the end of the first print and owes the delta again.

Met again on Alpha on 2026-12-14 on the build at `915c1677`, item `sfa-a-wrong-address-gets-a-page-and-the-recommended-price-reads-in-dark` of the intent `the-site-speaks-the-apps-words-states-each-offer-one-way-and-catches-a-wrong-address`. Times UTC.

- 19:45:26, the first review's first print, over the build `7917af2b0`. 19:45:59, `d6b20febb`, one comment line in `site/test/overflow.spec.mjs`, a file granted to the item. The second print covers `09127a20d..d6b20febb`.
- Neither print asked for a `read` line, and neither lens file carries one (point 3). Both files list `site/test/overflow.spec.mjs`, which only the second print named, so both lenses read `d6b20febb`.
- 20:22:35, the record `d1eac7f04` stamps `7917af2b0`, the first print's end, with a fix of one minor finding. The next `review --item` offered the settle (point 5). The session sent the finding to the builder instead, at 20:23:00.

Met again on Delta on 2026-12-22 on the build at `915c1677`, intent `real-app-tests-wait-on-one-readiness-contract-and-live-on-the-cheapest-layer`. Read there in git and in the flow's cache between 07:04Z and 07:15Z, nothing written. Times UTC. The session's FLOW line is its outbox line #76.

| Item | Stamp, the first print's end | The `read` line | Record | Changed on its listed files since the stamp | Of that, unread |
| --- | --- | --- | --- | --- | --- |
| `rtc-a-changed-test-is-shown-able-to-fail` | `0ba1fc4b1`, 12-16 09:03 | `91a2d0ae9..229943f27` | `562b56fda` 07:00:54, clean | 27 commits, 53 files, +4818 -674 | nothing |
| `rtc-the-waits-check-reads-the-harness-and-the-selector-check-the-screens` | `94294c9c1`, 12-17 09:14 | `036fd0ec6..229943f27` | `5f86b6a92` 07:04:17, clean | 7 commits, 9 files, +142 -156 | nothing |
| `rtc-a-verdict-is-checked-not-said` | `fdefebe50`, 12-16 09:34 | `91a2d0ae9..229943f27` | `42154601d` 07:10:49, clean | 31 commits, 55 files, +4030 -707 | nothing |
| `rtc-the-contract-says-what-ready-proves` | `ca9f95c70`, 12-16 17:44 | `91a2d0ae9..229943f27` | `27eab38a9` 07:11:10, fix | 47 commits, 54 files, +2251 -559 | `841e5c8aa`, the finding's correction: 2 files, +8 -4 |

- Each record printed exit 3, "the item changed after its reviewer read it at" its stamp.
- No round between the first print and these records was recorded. Up to its record the note of `rtc-a-verdict-is-checked-not-said` held 17 prints with 15 ends, and that of `rtc-the-contract-says-what-ready-proves` 14 prints a lens with 9 ends.
- Two more items that morning: `04977993e` (02:16:17, read `93478eb7c..a7198ea63`) and `8542ae8e5` (02:17:19, read `9e4d7f474..a7198ea63`), both stamped `94294c9c1`. The same reviewers named the range the next call printed, and `e47211e5c` at 02:20:09 and `49163871d` at 02:20:24 recorded both again.
- The fold of main, `f99593d84` at 07:12:24, changes 11 listed files of the first item (+408 -158), seven of them resolved by hand, and none of the other three. With each stamp at `229943f27` two deltas are owed at that head: the fold on those 11 files, and the 12 changed lines of `841e5c8aa`. With the early stamps four are owed, each back to its first print. The first one printed was `94294c9c1..f99593d84`, for an item whose files neither the fold nor any commit after its read had touched.
- The host's check is `scripts/tester/review-records.mjs` on that run branch, in its `test:definitions` and its gate. Run on Alpha on a copy of `f99593d84` it exits 1: "reviewed at 94294c9c1, older than 64721079d, the last commit of rtc-the-waits-check-reads-the-harness-and-the-selector-check-the-screens", for both lens files. `64721079d` lies inside the range both lenses read. On a copy of `27eab38a9` with the other three marked completed it refuses their stamps too.
- A second script passes on Alpha at 07:12Z in four cases, on the installed scripts, which equal the tip's: `inferno-manager/repro0bh-20261222/repro-restate-then-fold.test.cjs` under `/home/ruben/.local/share/skoft-agents/Skoft_CRA/`. An item restated before a clean fold that changes a listed file owes nothing. Left until after the same fold, it owes a delta from the first print. Restated before a fold that conflicts in a listed file, it owes the fold alone. After a fix recorded early, a fresh pair whose files hold no `read` line moves the stamp to the end of the one print since.

Met again on Omega on 2026-12-22, before the session's pause of 08:35Z, on the build at `915c1677`, intent `a-refused-or-refunded-buyer-keeps-no-key-and-the-portal-keeps-the-screened-address`, item `rrk-a-refunded-increase-revokes-every-later-key-that-carries-its-products`. By that line this is an ordinary correction loop: round 1 had sent the item back, and the early stamp comes in round 2.

- The session's FLOW line, its line #4 in `tech-lead/omega-mail/outbox.log` (line 963), verbatim: "#4 FLOW run.cjs review records a sent-back item at an older sha than its reviewers read | evidence: round 2 of rrk-a-refunded-increase-revokes-every-later-key-that-carries-its-products, both review files say read: 9aea04744..c3a8eaf39, the runner printed 'recorded at cce99cd00', so round 3 asks for cce99cd00..542f4a02d and rereads c3a8eaf39 | workaround: the round 3 reviewers get the range the runner prints and are told which commit is new".
- By `stampOf` `cce99cd00` is then the end of the first print since round 1's record. `c3a8eaf39` came after it and is the end of the range both files name.
- Its workaround costs one commit read twice in each lens. It was not timed.
- Not checked: the three commits stand on Omega alone, and that machine was held for a walk when this was written. The reading rests on the session's line and on the cases above.

## How to fix

1. **Stamp the print each lens names.** `holdRead` returns the noted range a file names, and the first range noted for its lens when the file names none. `heldRanges` (`S/run-review-read.cjs:66-71`) returns only those ranges, in the order they were printed. `stampOf` (`:78-81`) stays as it is and takes the first of them: the commit is the `git merge-base` of that print's end and HEAD, and the hash is taken at that same end. Do not take one `git merge-base` over all the ends: with three commits it does not return the ancestor all of them share, and the hash would have no one commit. With no range noted, it stamps HEAD as before. A lens that names the first print keeps today's stamp, so a correction it did not read stays owed.
2. **Ask for the line whenever a dispatch is printed again.** `readLine` (`:44-47`) also asks for `read` when its lens already has a range noted since the last record (`notedRanges`, read before `owed` notes the new print at `S/run-review.cjs:117`). This covers a first review too. The first print of a first review still gets no line. The intent review calls `reviewerLines` too (`S/run-intent-review.cjs:97`), so the new argument defaults to off and its dispatch does not change.
3. **Fix the words.** The header (`:10-13`) and the CHANGELOG entry ("A dispatch printed twice stamps the oldest end printed since the last record") now say that the oldest end is stamped only for a lens whose file names no print.

Tests, beside `S/run-review-read.test.cjs` and `S/run-review-read-holds.test.cjs`:

- The script's two cases turn. In each, `review_commit` is the end of the second print, both files carry `commit:` at that end, and the record exits 0 on the integrate call.
- One lens names the first print and the other names the second: the record stamps the first end, and the next call owes the delta in each lens, as today.
- A first review printed again after a correction asks each lens for `read` naming the new range. Its first print still asks for none (`S/run-review-read-holds.test.cjs:44` stays).
- After a record whose lenses name the second print, a clean fold of the base that changes a listed file owes no review, and one that conflicts in it owes the fold alone, from the stamp.
- `S/run-review-read.test.cjs:144` ("a dispatch printed again with a newer end stamps the oldest end printed since the last record") stays green, since its files name no print.

**Tried on 2026-12-24** on an export of the tip. The script's two cases fail at their stamp assert, as they should. Over three prints with the two lenses naming each other's, the same and no print, the stamp is always the older of the prints named, and the first print when a lens names none.

**What still catches a change no longer read again.** A delta over lines both lenses named as read is no longer printed. `holdRead` refuses a name its lens was not given, one lens that names the first print still owes the delta, and the record still runs the mutants on the tree as it stands.

**Neighbours.** Build it as one change with rows 0di, 0bs, 0cx (item half) and 0au. The diff of the five stands in `inferno-settle-takes-an-earlier-change-as-the-correction-handoff.md`. Row 0ct comes after this row: it refuses the warm reviewers that the workaround below uses, and that workaround is needed until this row is built.

## Which part is the flow and which the host

The whole fix is the flow's. On the host's side, the session sent the first review's findings to the builder three times before any record, reading row 0au's workaround more widely than it is written. That is what put two prints before one record. It is not for the builder of this row: the flow meets the same stamp after row 0au's own workaround, or whenever a session runs `review --item` again before it records. On 2026-12-22 it was the host's order again: from 2026-12-16 on the findings of these rounds went to the builder unrecorded. The ledger counted no miss either: the first record of `rtc-a-changed-test-is-shown-able-to-fail`, in its eighth round, reads `review_misses: 0`.

## Until it is built

On the host: record each verdict the lenses return before its findings go to a builder, and run no `review --item` between a fix record and the correction of its findings. Print the item's review only after its last commit, one on a granted file included. One print then stands between two records, and the stamp is the print the lenses read. A record that still owes the delta over changes both lenses read is answered by the same warm reviewers. They write `read: <stamp>..<head>` as the next `review --item` prints it, with their verdicts unchanged, and the session records again; the record runs the mutants again on the tree as it stands. This holds only when every commit on the item's paths in that range lies inside the range both lenses named. Any other commit is read first, by a fresh reviewer of each lens, never by the one whose verdict stands (row 0ct). A fold with a hand resolution in a listed file is such a commit, and its reviewer also gets the fold's `git show --remerge-diff` (row 0ck). A clean fold is none, since the flow itself lets a review stand over it. A fresh reviewer may judge only what lies past the range the last round named, since that round's `read` line is on record. It then writes no `read` line, because it did not read the whole printed range, and the record takes the file.

Restate before the next fold of the base. A clean fold then owes nothing, and a conflicted one owes the fold alone.

## The script

Copy it to `S/` as `repro-stamp-named-print.test.cjs` and run `node --test repro-stamp-named-print.test.cjs` there. Today it passes. Once the fix holds, it fails at its stamp assert, and the tests above replace it.

```js
'use strict';

// Reproduction for the handoff: an item review dispatch printed twice before its record, with a
// correction committed between the two prints, is recorded at the end of the first print even when
// both lenses name the second print under `read`, which the record holds to that print. The record
// then owes a delta over the correction both lenses already read.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { git, write } = require('./review-fixture.cjs');
const { CLEAN, QCLEAN, QUALITY, REVIEW, block, contractFix, host, ledger, shown } = require('./run-review-quality-fixture.cjs');

const LENSES = ['specsmd-inferno-reviewer', 'specsmd-inferno-reviewer-quality'];
const head = (tree) => git(tree, ['rev-parse', 'HEAD']);
const rangeOf = (out, agent) => /^ {2}range (\S+) paths /m.exec(block(out, agent).join('\n'))[1];
const readAsked = (out, agent) => block(out, agent).some((line) => line.startsWith('  read '));
const commit = (tree, body, message) => {
  write(tree, 'src/a.ts', body);
  git(tree, ['commit', '-qm', message, '--', 'src/a.ts']);
  return head(tree);
};
const withRead = (tree, rel, range) => write(tree, rel, `${fs.readFileSync(path.join(tree, rel), 'utf8')}read: ${range}\n`);

test('a first review printed again after a correction, both lenses naming the second print, is stamped at the first print', () => {
  const h = host();
  const first = h.review();
  assert.equal(first.code, 3, shown(first));
  const firstEnd = head(h.tree);
  const corrected = commit(h.tree, 'export const a = 6;\n', 'the correction');
  const second = h.review();
  assert.equal(second.code, 3, shown(second));
  const range = rangeOf(second.out, LENSES[0]);
  console.log('first print', rangeOf(first.out, LENSES[0]), 'second print', range, 'read asked in the second:', readAsked(second.out, LENSES[0]));
  write(h.tree, REVIEW, CLEAN);
  write(h.tree, QUALITY, QCLEAN);
  withRead(h.tree, REVIEW, range);
  withRead(h.tree, QUALITY, range);

  const recorded = h.review();

  console.log('record:', recorded.code, recorded.out.trim().split('\n').slice(-2).join(' | '));
  assert.ok(corrected.startsWith(range.split('..')[1]), 'both lenses read through the correction');
  assert.equal(recorded.code, 3, shown(recorded));
  assert.match(ledger(h.tree), new RegExp(`review_commit: ${firstEnd}\\n`), 'stamped at the first print');
  assert.match(recorded.out, /the item changed after its reviewer read it at/);
  const owed = h.review();
  console.log('next delta:', rangeOf(owed.out, LENSES[0]), 'holds the correction:', git(h.tree, ['rev-list', `${firstEnd}..HEAD`]).split('\n').includes(corrected));
});

test('a delta printed before and after a correction, both lenses naming the second print as asked, is stamped at the first print', () => {
  const h = host();
  assert.equal(h.review().code, 3);
  write(h.tree, REVIEW, contractFix('major'));
  write(h.tree, QUALITY, QCLEAN);
  assert.equal(h.review().code, 2, 'the fix is recorded');
  const peer = commit(h.tree, 'export const a = 4;\n', 'a change to a listed file before any builder took the finding');
  const before = h.review();
  assert.equal(before.code, 3, shown(before));
  const corrected = commit(h.tree, 'export const a = 6;\n', 'the correction');
  const after = h.review();
  assert.equal(after.code, 3, shown(after));
  const range = rangeOf(after.out, LENSES[0]);
  console.log('first print', rangeOf(before.out, LENSES[0]), 'second print', range, 'read asked:', readAsked(after.out, LENSES[0]), readAsked(after.out, LENSES[1]));
  write(h.tree, REVIEW, `${CLEAN}read: ${range}\n`);
  withRead(h.tree, QUALITY, range);

  const recorded = h.review();

  console.log('record:', recorded.code, recorded.out.trim().split('\n').slice(-2).join(' | '));
  assert.ok(corrected.startsWith(range.split('..')[1]), 'both lenses read through the correction');
  assert.equal(recorded.code, 3, shown(recorded));
  assert.match(ledger(h.tree), new RegExp(`review_commit: ${peer}\\n`), 'stamped at the first print');
  assert.match(recorded.out, /the item changed after its reviewer read it at/);
});
```
