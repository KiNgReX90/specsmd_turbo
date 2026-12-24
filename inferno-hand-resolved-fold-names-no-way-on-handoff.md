# Handoff: a fold conflict that integrate asks to resolve by hand, in a path an item claims, then stops that item's verify-item with a refusal written for a builder's correction, and no refusal names the way on

Row 0cj. Met on the first host on 2026-12-02 by the Delta session of `the-checklist-wears-chapter-arcs` (its FLOW line of 01:35Z), on the build at `a8873ebb`, and before on 2026-11-21 by the Omega session `vuln-policy` (row 0bb's evidence, dispatch `2c816a2f`). Both sessions found the same way on by reading the runner's code. The tip `1b9a5497` holds the same code: `S/run-gate.cjs`, `S/run-attribute.cjs`, `S/run-fold.cjs`, `S/run-review-hash.cjs`, `S/run-review.cjs`, `S/run-dispatch.cjs` and `S/run-integrate.cjs` equal the host's installed copies byte for byte. Reproduced on the tip on Alpha at 2026-12-02 01:54Z with the script at the end. Row 0ck is what the review the conflict re-owes is shown.

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of the tip.

## What is wrong

1. **FOLD_CONFLICT names the resolution and stops there.** `foldBase` (`S/run-gate.cjs:97-101`), which integrate calls before its checks (`S/run-integrate.cjs:232`), says: "Resolve them in the worktree so both sides' goals survive, commit, then run the step again." The orchestrator's text says the same and no more (`agents/orchestrator/agent.md:76`, "A fold conflict is named and yours to resolve so both sides' goals survive"). Neither says what a resolved path that an item claims owes before that item can land.
2. **The step run again meets the refusals the conflict caused, and the last one speaks of another case.** Each refusal is right by design: the review binding re-owes a review whose file a fold conflicted in (`S/run-review-hash.cjs:14-15`, `:168-172`), and `foldedAlone` reads a merge resolved by hand as nobody's change (`S/run-fold.cjs:147-152`). But verify-item says "accepted dispatch bytes changed at <file>: run dispatch-log before a correction resumes the builder, then accept-dispatch its result" (`S/run-attribute.cjs:105-107`). No builder ran and none is to be resumed: the bytes are the orchestrator's resolution, made as the fold's refusal asked.
3. **The way on exists, and only a session that reads the runner finds it.** A `dispatch-log` of the claiming item that no builder takes, then `accept-dispatch` with the resolved paths, which it carries as paths the item claimed before (`S/run-dispatch.cjs:230-233`), clears verify-item. The only place the flow writes it down is a test's name, `S/run-fold.test.cjs:112`: "a fold whose merge someone resolved by hand still asks for the dispatch again".

## Evidence

Read on Delta between 01:39Z and 01:49Z on 2026-12-02, read only: the session's transcript, its dispatch cache and its tree. `owedReviews` was measured in-process in a scratch clone, removed after. The chain is `cca-each-chapter-opens-with-its-arc` and `cca-the-checklist-index-counts-each-section-in-ticks`. Both are `review: clean` with no weight, and their review commits `b12936c86` and `0496841e6` are ancestors of the fold.

- The FLOW line, verbatim: "after integrate's FOLD_CONFLICT is resolved by hand as it asks, verify-item refuses DISPATCH_PROOF (accepted dispatch bytes changed at e2e/product-facts.spec.ts), because foldedAlone cannot hold a hand-merged path; I covered the resolution with an empty chain dispatch (f792358c) and run verify-item again, but integrate's own refusal text should name that step."
- 01:33:00Z, integrate of the chain: `ERROR [FOLD_CONFLICT] conflict folding main into inferno-intent/the-checklist-wears-chapter-arcs-20261124T113918Z: e2e/product-facts.spec.ts, integration/lib/checklist-case-setup.mjs. Resolve them in the worktree so both sides' goals survive, commit, then run the step again.`
- 01:33:45Z, the fold `81fa5633a`. Its parents are `7a06ed600` (the run branch) and `181fde986` (origin/main), and its merge base is `f17ed612b`. `git merge-tree --write-tree --name-only` of its parents lists both paths as conflicted. Eight item specs of the intent list `e2e/product-facts.spec.ts` as editable. The chain's last accept before the fold, `41df7f31` at seq 84, claims it.
- 01:33:54Z, integrate again: `ERROR [ITEM_REVIEW_OWED] item review owed, nothing integrated: cca-each-chapter-opens-with-its-arc: a file it lists changed since its review, run run.cjs review --item cca-each-chapter-opens-with-its-arc ...`. In-process, `owedReviews` reads both items as current at `7a06ed600` and as owed at `81fa5633a`.
- 01:34:13Z, `review --item` for both: `verify-item owed for <item> before its review: its proof ... was taken over an older state of its paths, so no reviewer may read it`.
- 01:34:33Z, verify-item: `ERROR [DISPATCH_PROOF] accepted dispatch bytes changed at e2e/product-facts.spec.ts: run dispatch-log before a correction resumes the builder, then accept-dispatch its result`.
- 01:34:37Z to 01:34:48Z, the session read `S/run-attribute.cjs` and `S/run-fold.cjs`.
- 01:34:57Z, `dispatch-log the-checklist-wears-chapter-arcs --items <the chain> --tier strong --agent specsmd-inferno-builder` opened `f792358c`, and no Agent call followed it.
- 01:35:07Z, `accept-dispatch f792358c-849e-4727-94a3-c078234b5173 --changed-paths '[]'`. Its snapshots, seq 85 and 86, both stand at `81fa5633a` and differ in no path, and its `completion` is empty.
- 01:35:14Z, verify-item again. At 01:48:57Z it was still running its checks, past the attribution, which took 5 s in the refused run.
- The empty accept moved the bytes verify-item compares against from seq 84 to seq 86. Of the chain's 39 claimed paths, 2 differ between the two. One is `e2e/product-facts.spec.ts`, the hand resolution. The other is `integration/TEST-CASES.md`, a clean fold that `foldedAlone` already read as the base's.
- The time lost was small here, since the session read the runner's code. It was 36 s from the refusal to the accept, and 2 min 14 s from the fold conflict to the verify-item run again. The Omega session of 2026-11-21 took the same way and was not timed.

## How to fix

1. **integrate's fold refusal names the way on for each path an item claims.** Where integrate calls `foldBase` (`S/run-integrate.cjs:232`), a FOLD_CONFLICT gets one line after today's text for each item of the intent whose accepted dispatches claim or carry a conflicted path (`effective` and `claimedPaths`, `S/run-dispatch.cjs`). The line names, in order, the calls that follow the commit: `dispatch-log <intent> --item <item> --no-builder --tree <tree>`, which starts no builder, `accept-dispatch <that id> --changed-paths '<its conflicted paths>'`, which carries the resolution and names it in the record, then `verify-item <item>`, then the item's delta review, which integrate owes first since the fold conflicted in a file the review lists. The calls are printed whole, as the runner prints its other next calls. `--no-builder` is the one form of a dispatch no builder takes, so the log never claims a builder ran. Row 0cp builds it (`inferno-second-join-merges-histories-handoff.md`, point 3): it writes tier `none` and agent `orchestrator`, and it is refused beside `--tier` or `--agent`. When this row is built first, it builds that form. The line needs every conflicted path. The message of `foldBase` shows ten (`S/run-gate.cjs:97-101`), so its error carries the whole list beside the text. A conflicted path no item claims keeps today's text alone. The gate shares `foldBase` and keeps today's text: no verify-item runs after an item's integrate, and the intent review's delta reads the resolution.
2. **verify-item names the fold that a hand resolution came by.** In `verifyDispatch` (`S/run-attribute.cjs:101-108`), before the refusal: when a merge commit on HEAD's line since the accepted snapshot's head conflicted in the file, the refusal says "<file> was resolved by hand in the fold <sha>" and names the same calls. A merge conflicted in the file when `git merge-tree --write-tree --name-only` of its parents lists it, as `autoMerge` reads a fold (`S/run-review-hash.cjs:156-161`). Such a refusal never says "a correction resumes the builder".
3. **No proof changes.** verify-item still refuses a hand resolution until a dispatch of its item accepts it, and the review binding still re-owes the item's review, as row 0bb's point 2 keeps it.

No agent text changes: the refusals carry the way on.

Tests, beside `S/run-attribution.test.cjs`, with the fixture of `S/run-attribution-fixture.cjs`:

- The script's case turns. integrate's FOLD_CONFLICT for a conflict in `spec.cjs`, which `a` claims, names `a` and the calls. verify-item after the hand resolution names the fold's commit and the same calls. The calls run as printed (`asPrinted`) make verify-item exit 0.
- A conflicted path no item claims prints today's text alone, and so does the gate's fold.
- A claimed path changed by a commit that is not a fold still refuses with today's text.

**Neighbours.** The dispatch this row logs has no builder, and other rows must not read it as one.

- Row 0cu asks a builder dispatch for its probes and its slice check, and row 0dq refuses one over an open review round. Both leave a dispatch with `--no-builder` (tier `none`) out.
- Rows 0au and 0di count an accepted dispatch as an attempt at a finding. The tier stands in the dispatch log alone today, so this row or theirs writes it into the dispatch record, and `builtSince` leaves the tier `none` out.
- Row 0ck shows the reviewers the resolution, and row 0bb takes the union folds out of this route. The three share one reader of a conflicted fold.

## Which part is the flow and which the host

All of it is the flow's. The host's sessions resolved the conflict as the refusal asked. Nothing here is for the builder of the row on the host's side.

## Until it is built

On the host, after integrate's FOLD_CONFLICT on a path an item claims, the session works in this order. It resolves the conflict so both sides' goals survive and commits the fold. It runs `dispatch-log <intent> --item <owner>` (or `--items` for the chain) and starts no builder. It runs `accept-dispatch <id> --changed-paths '[<the resolved paths>]'`, which carries them. Then it runs `verify-item <owner>`, then `review --item <owner>` with the fold's resolution handed to the reviewers as row 0ck says, then integrate again. A resolution that also edits a path that merged clean goes by row 0ah's route instead.

This route weakened no proof at the host's fold. verify-item ran the items' checks on the resolved bytes. integrate still refused until the review was done again, and the delta range starts at each review commit, before the fold (`S/run-review.cjs:350`, `:154`). Both reviews are clean with no weight, so the minor-only settle (`S/run-review.cjs:351-357`) cannot skip a reviewer. The accept took over only the two paths the fold changed. Its log names a builder that never ran.

## The script

Copy it to `S/` as `repro-hand-resolved-fold.test.cjs` and run `node --test repro-hand-resolved-fold.test.cjs` there. Today it passes. Once the fix holds, it fails at the assert on the fold's text, and the tests above replace it.

```js
'use strict';

// Reproduction for the handoff: a fold conflict in a path an item claims, resolved by hand as
// FOLD_CONFLICT asks, makes verify-item refuse with a text written for a builder's correction.
// Neither refusal names the way on, and the way the host found clears verify-item: a
// dispatch-log of the item that no builder takes, and an accept-dispatch that carries the path.

const assert = require('node:assert/strict');
const test = require('node:test');
const { fixture } = require('./run-attribution-fixture.cjs');
const { foldBase } = require('./run-gate.cjs');

test('a fold conflict resolved by hand in a path the item claims: no refusal names the way on, and the empty dispatch clears verify-item', (t) => {
  const f = fixture(t, { a: ['spec.cjs'] });
  const one = f.start('--item', 'a');
  f.write('spec.cjs', 'module.exports = 1;\nthe item\n');
  f.accepted(one, ['spec.cjs']);
  f.git('add', 'spec.cjs');
  f.git('commit', '-qm', 'a lands\n\nItem: a');
  f.moveBase('spec.cjs', 'module.exports = 1;\nthe base\n');

  let fold = null;
  try { foldBase(f.root, 'main'); } catch (error) { fold = error; }
  console.log('fold:', fold && fold.code, '|', fold && fold.message);
  assert.equal(fold && fold.code, 'FOLD_CONFLICT');
  assert.doesNotMatch(fold.message, /dispatch-log|accept-dispatch|verify-item|review/);

  // The resolution the refusal asks for: both sides' goals kept, committed.
  f.write('spec.cjs', 'module.exports = 1;\nthe item\nthe base\n');
  f.git('add', 'spec.cjs');
  f.git('commit', '-qm', 'fold main, resolved by hand');

  const refused = f.verify('a');
  console.log('verify-item a after the resolution:', refused.code, '|', refused.out.trim().slice(0, 260));
  assert.notEqual(refused.code, 0);
  assert.match(refused.out, /accepted dispatch bytes changed at spec\.cjs: run dispatch-log before a correction resumes the builder/);

  // The host's way: a dispatch-log no builder takes, its accept carrying the resolved path.
  const carry = f.start('--item', 'a');
  const accept = f.accept(carry, ['spec.cjs']);
  console.log('accept-dispatch, no builder started:', accept.code);
  assert.equal(accept.code, 0, accept.out);
  const cleared = f.verify('a');
  console.log('verify-item a after the empty dispatch:', cleared.code, '|', cleared.out.trim().slice(0, 200));
  assert.equal(cleared.code, 0, cleared.out);
});
```
