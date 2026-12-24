# Handoff: accept-dispatch takes a changed-paths list that leaves out a path the dispatch owns and its own window changed, so the slip first shows as an outside path in a sibling's verify-item, after the accept is frozen

Row 0av. Met on the first host on 2026-11-20 by the Delta session of `maintain-leaves-a-permanent-licence-if-skoft-stops`, on the build at `a8873ebb`, and read in its dispatch records, its transcript and the code there; the tip `d2fbc8f4` holds the same `src/`. Row 0ah is a change made between two dispatches; this row is a change made inside one and left out of its accept.

Met again on 2026-12-15 by the Omega session of `real-app-tests-wait-on-one-readiness-contract-and-live-on-the-cheapest-layer`, on the build at `915c1677`, whose `S/run-attribute.cjs`, `S/run-peers.cjs`, `S/run-dispatch.cjs`, `S/run-dispatch-overlap.cjs`, `S/run-item-proof.cjs` and `S/run-attribution-fixture.cjs` the tip `d94996ea` holds unchanged. There the slip was an edit, not a deletion, and the sibling met it as a wait for a disjoint builder that cannot explain it (point 4).

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of `a8873ebb`, except in point 4, in the second evidence block and in fix point 3, which give those of the tip.

## What is wrong

1. **The accept checks one direction.** `accept-dispatch` refuses a reported path its window did not change (`S/run-dispatch.cjs:232-235`, "accepted paths have no dispatch patch"), and takes a list that leaves out a path the window did change. That is right for a path another builder in the tree may have changed beside it, and wrong for a path the dispatch's own ownership holds. No overlapping dispatch can own it (`refuseOverlap`), so a change to it inside the window is this dispatch's to answer for. Two others can have made it: a fold of the base, and a builder of a disjoint dispatch that wrote outside its own files.
2. **The slip surfaces late and elsewhere.** The change stays in the record's snapshot delta with no claim. The item's own verify-item would print `owned but not in changed_files ... run dispatch-log for it again and accept-dispatch its full list, or each sibling's review names them outside` (`S/run-item-proof.cjs:411-414`), and a sibling's verify-item lists the path outside its ownership (`S/run-attribute.cjs:115-120`). By then the accept is frozen: a second accept with another list is refused (`S/run-dispatch.cjs:224-226`), and so is a grant to that dispatch.
3. **A deletion is the easy one to miss.** A builder told to delete a file reports what it edited; a deleted path is in no diff a session reads at the accept.
4. **Beside a disjoint dispatch the sibling is told to wait for a builder that cannot explain the path.** While any dispatch started since the sibling's baseline is open, `attribute` throws `stillOpen(open[0])` for an unclaimed path that is not ledger (`S/run-attribute.cjs:225`): `dispatch <id> for <item> is still open: run accept-dispatch on every result started since this item's baseline ... before verify-item`. The line names neither the path nor its owner. It is thrown even when every open dispatch started after the stretch that changed the path and none of them owns it, so none can be "that builder's escape" the comment waits for (`:192-197`). Once they are accepted the same path is outside the sibling, and verify-item still walks its whole real-app prove before that fails it (row 0cz). The owner's own verify-item passed long before: it prints the path as `unreported` (`S/run-item-proof.cjs:411-413`), which fails nothing (`:376`).

## Evidence

The first host's Delta (Debian), intent `maintain-leaves-a-permanent-licence-if-skoft-stops`, tree `~/dev/Skoft_CRA-inferno-maintain-leaves-a-permanent-licence-if-skoft-stops`, records under `~/.cache/specsmd-inferno/Skoft_CRA/dispatch/996604407b4d.../`, transcript `36ee241a-45e4-4f66-888e-e6b05737f7dc.jsonl`. Read on Delta 2026-11-21, read only. Times UTC.

- 2026-11-20 18:04:57Z, dispatch `0f30ffce` of the tester item `mlp-the-tester-seeds-the-term-licence-and-walks-an-ended-maintain-key`, granted `integration/can-fail/TC-021.patch`; the builder wrote it. 19:04:59Z, accepted with `["integration/can-fail/TC-021.patch"]`.
- 19:05:0xZ, dispatch `8cd457fe` of the same item, brief "Editable: scripts/tester/stubs/license.mjs, and delete integration/can-fail/TC-021.patch". Its record holds the patch in `assignment.ownership.editable` and in `beforeSnapshot`, and not in `acceptedSnapshot`: its window deleted it. 19:05:54Z, accepted with `["scripts/tester/stubs/license.mjs"]` alone, exit 0.
- Later, the worker item's verify-item (`mlp-the-worker-leaves-a-licence-with-every-paid-maintain-term`): `outside ... ownership.editable: integration/can-fail/TC-021.patch`, a path no commit ever held (`git log --all`). The session cleared it with a fresh `dispatch-log` of the worker item, a grant of that path and `accept-dispatch []` (dispatch `94d0def1`, 23:39Z), which credits the deletion to the wrong item.
- The session's FLOW line, verbatim: "FLOW verify-item of a sibling item named a file outside its ownership that was never committed (integration/can-fail/TC-021.patch, created and deleted in a tester dispatch I accepted with that path) and an accepted dispatch's grant is frozen | evidence: verify-item mlp-the-worker-leaves-a-licence-with-every-paid-maintain-term 'outside ... ownership.editable: integration/can-fail/TC-021.patch' while git log --all holds no such path | workaround: a fresh dispatch-log with a grant of that path and accept-dispatch [] cleared it."

The first host's Omega, intent `real-app-tests-wait-on-one-readiness-contract-and-live-on-the-cheapest-layer`, tree `~/dev/Skoft_CRA-inferno-real-app-tests-wait-on-one-readiness-contract-and-live-on-the-cheapest-layer`, branch on the host's origin, records under `~/.cache/specsmd-inferno/Skoft_CRA/dispatch/ef5dddc24e22.../`, item proofs under `~/.cache/specsmd-inferno/Skoft_CRA/item-proofs/<intent>/`. Read on Omega 2026-12-15 from 03:05Z to 03:12Z, read only. Times UTC.

- Dispatch `5cf3866b` of `rtc-each-area-holds-its-verdicts-in-a-file-of-its-own`, seq 4 to 5, both snapshots at `453ef6503`. The item's spec owns `.specs-inferno/standards/testing.md`, a rule file and so no ledger path. The file's hash is `ffce03128d49...` in the record's `beforeSnapshot` and `7d51ef5c85e2...` in its `acceptedSnapshot`, the sha256 of the file at `453ef6503` and at `5d14f1c5c`. Accepted with 21 paths, while the commit of that work, `5d14f1c5c`, changes 22: the 22nd is this file. The lineage's three later attempts (`e3de3dc0`, `8a23b4f0`, `63e78044`) list it nowhere.
- The owner's proof, 00:03:17Z: `passed: true`, `unreported: [".specs-inferno/standards/testing.md"]`. The item was reviewed and integrated (`910199654`).
- The sibling `rtc-the-harness-helpers-wait-on-the-screen-state`, whose spec does not own the file and whose attempt `d3b6e131` (seq 3 to 8) ran across the owner's window. Its proof, 01:59:56Z: `passed: false`, `since: a5c4f93f3`, `outside: [".specs-inferno/standards/testing.md"]`, after a real-app walk of 59 journeys for 6999 s (a red of its own, exit 10, was in that walk too).
- About 03:00Z, its next verify-item, while three area items ran beside it (`b0cc7249`, `940a3fb3` and `6d8ce6b2`, started at seq 19, 20 and 25, all after the change at seq 5, none owning the file): DISPATCH_PROOF, the `stillOpen` line. The session's FLOW line, Omega outbox line 949, verbatim: "FLOW verify-item for rtc-the-harness-helpers-wait-on-the-screen-state refuses (DISPATCH_PROOF) while the disjoint answering, watch and licence dispatches run. The cause is .specs-inferno/standards/testing.md: the each-area dispatches own it, none of their accepted changed_paths lists it, and three folds of main touched it since the harness baseline, so it counts as unclaimed. Workaround: I start the harness walk the moment those three hand back. Cost: up to about 1 h on the harness walk."
- The folds it names did not touch the file: `git diff <merge>^1 <merge>` over it is empty for `e1507c306`, `5c9b2f5b2` and `9c0a07805`, and the base last changed it on 2026-11-16. The wait it chose would have ended in the outside line of the third bullet, after another walk of about 1.9 h.
- The repair waits for those dispatches anyway. The owner's spec owns the folder `scripts/tester/case-verdicts/` and each area item owns its own file in it, so a fresh `dispatch-log` of the owner is refused while one of them runs (`refuseOverlap`, `S/run-dispatch-overlap.cjs:41`).
- Reproduced on the flow's own fixture on Alpha on 2026-12-15 at about 03:20Z, against a copy of the installed `S/` (`915c1677`), in 7 s. The five cases below pass there and pin today's behaviour:

```js
'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const { fixture } = require('./run-attribution-fixture.cjs');

/** h runs across e, whose builder changes std.md, its own path, and whose accept leaves it out. w owns a file under e's folder. */
function slipped(t) {
  const f = fixture(t, { h: ['h.cjs'], e: ['e.cjs', 'std.md', 'areas/'], w: ['areas/w.md', 'w.cjs'] });
  const harness = f.start('--item', 'h');
  const each = f.start('--item', 'e');
  f.write('e.cjs', 'module.exports = 2;\n');
  f.write('std.md', 'rule 2\n');
  f.accepted(each, ['e.cjs']);
  f.write('h.cjs', 'module.exports = 2;\n');
  f.accepted(harness, ['h.cjs']);
  f.land('e.cjs', 'std.md', 'h.cjs');
  return f;
}

test('the owner verifies green with its own change only as unreported', (t) => {
  const f = slipped(t);
  const own = f.verify('e');
  assert.equal(own.code, 0, own.out);
  assert.deepEqual(own.data.unreported, ['std.md']);
});

test('beside an open disjoint dispatch the sibling is told to wait for it, which started after the change', (t) => {
  const f = slipped(t);
  f.start('--item', 'w');
  const result = f.verify('h');
  assert.notEqual(result.code, 0, result.out);
  assert.match(result.out, /for w is still open/);
});

test('once that dispatch is accepted the same path is outside the sibling', (t) => {
  const f = slipped(t);
  const area = f.start('--item', 'w');
  f.write('w.cjs', 'module.exports = 2;\n');
  f.accepted(area, ['w.cjs']);
  const result = f.verify('h');
  assert.equal(result.code, 2, result.out);
  assert.deepEqual(result.data.outside, ['std.md']);
});

test('the owner takes no fresh dispatch while the area dispatch under its folder is open', (t) => {
  const f = slipped(t);
  f.start('--item', 'w');
  const again = f.call('dispatch-log', 'alpha', '--item', 'e', '--tier', 'strong', '--agent', 'orchestrator', '--tree', f.root);
  assert.notEqual(again.code, 0, again.out);
  assert.match(again.out, /still open and owns areas\/w\.md/);
});

test('after it, a fresh dispatch of the owner accepted with the path carries it back and the sibling verifies', (t) => {
  const f = slipped(t);
  const area = f.start('--item', 'w');
  f.write('w.cjs', 'module.exports = 2;\n');
  f.accepted(area, ['w.cjs']);
  const again = f.start('--item', 'e');
  const carried = f.accept(again, ['std.md']);
  assert.equal(carried.code, 0, carried.out);
  const result = f.verify('h');
  assert.equal(result.code, 0, result.out);
  assert.deepEqual(result.data.outside, []);
  const owner = f.verify('e');
  assert.equal(owner.code, 0, owner.out);
  assert.deepEqual(owner.data.unreported, []);
});
```

## Hours

2026-11-20 on Delta: none counted. 2026-12-15 on Omega: none lost yet. At stake was one sibling walk of 6999 s, about 1.9 h of Omega's real-app lane, which the session's chosen wait would have spent for an exit 2 in the last hours before that machine goes off at 07:00Z. The session's own figure for the wait is up to about 1 h.

## How to fix

1. **The accept refuses an owned change left out.** In `acceptDispatch` (`S/run-dispatch.cjs:222-235`), the paths of the window's snapshot delta that the dispatch's ownership holds (its spec's editable and its grants) and the list leaves out are a refusal, exit 2, before anything is written: `<path> changed in this dispatch's window and is its own, a deletion included: add it to --changed-paths`. Delta paths outside its ownership stay the peers' question, as today. Three more things decide it:
   - **A fold inside the window is no builder's change.** integrate folds the base while another dispatch is open, so an owned path the base changed stands in the delta. Leave out what `foldReader` (row 0cn) calls the fold's, from `beforeSnapshot` to the new snapshot, and every ledger path (`lib.inLedger`).
   - **Another builder may have written it.** `S/run-attribution-peers.test.cjs:93` pins that case: the builder of `b` writes `a2.cjs`, which `a` owns. When another dispatch ran in the same window the refusal names it, and gives the second way on: put the path back when this builder did not write it. Listed, the path is read by the review of the item that owns it.
   - **The check is a door.** `acceptDispatch` in `S/run-intents.cjs:379` passes it into the accept, where it runs on the accept's own snapshot after `missing` (`S/run-dispatch.cjs:234-235`). The accept in `S/run-dispatch.cjs` does not run it on its own. A fixture can then write a record from before the check, as `startOverlapping` does for `dispatch-log`. Row 0cz's point 2 uses the same door.
2. **The late repair names the right call.** When a sibling's verify-item lists as outside a path an accepted, frozen record of another item owns and left unreported, its line names that item and the repair that credits it there: a fresh `dispatch-log` of that item and `accept-dispatch` with the path, which the accept takes as carried (`S/run-dispatch.cjs:233`).
3. **A wait is only for a builder that can explain the path.** `attribute` (`S/run-attribute.cjs:225`) waits for an open disjoint dispatch only for an unclaimed path that changed in a stretch the open dispatch's window reaches, or that its frozen ownership covers. Any other unclaimed path is judged now, as with no open dispatch: outside or unreported, with point 2's line when an accepted record of another item owns it. When the owner's fresh `dispatch-log` must itself wait for an open dispatch (`refuseOverlap`), that line says so and names it.

Tests, beside the dispatch suite. The checks on a record from before the build need an accept past the door: add `acceptedPast(dispatch, paths)` to `S/run-attribution-fixture.cjs`, beside `startOverlapping`. The fixture above uses it for the accept of `each`, or all five of its cases stop at that accept.


- A dispatch granted a file whose window deletes it, accepted without the file, is refused naming it; accepted with it, recorded.
- A dispatch whose window holds a change to an owned path that is no deletion, left out of the list, is refused naming it (the Omega case, `std.md` in the fixture above).
- A dispatch whose window holds a change to a path it does not own, left out of the list, is accepted as today.
- A sibling's verify-item over a frozen record that left an owned deletion or edit unreported names the owning item and the carried accept.
- A dispatch whose window holds a fold that changed an owned path, left out of the list, is accepted, and verify-item passes.
- Read and not run: these existing cases accept a list that leaves out an owned change, and take the accept past the door. `S/run-attribution.test.cjs:65`, `S/run-attribution-peers.test.cjs:93`, `:211` and `:349`, and `S/run-item-proof-granted.test.cjs:110`.
- The second and third fixture cases above, turned: beside an open disjoint dispatch that started after the change and owns no such path, the sibling's verify-item prints the owner's repair line and no `still open` line. A path the open dispatch owns, changed in its window, still waits for it.

Point 1 was tried on Alpha on 2026-12-24 in a copy of the tip's `S/`, with the fold case and the deletion: both as asked. Points 2 and 3 were not tried.

**Neighbours.** Row 0cn comes first. Rows 0cz (point 2) and 0cw (point 2) change the same accept, and all three go in one work item. Row 0ah's point 1 is the door on the other side, at `dispatch-log`. Row 0co narrows what an attempt owns, and this check then reads the narrowed list.

## Which part is the flow and which the host

All of it is the flow's. Nothing here is for the builder of the row on the host's side.

## Until it is built

On the host, for a change made inside the owning item's own dispatch window only (a change no dispatch made is row 0ah's, and this repair does not reach it): before `accept-dispatch`, list what the builder changed in its own paths with `git status --short -- <its editable paths and grants>` and put every one in `--changed-paths`, deletions included. A sibling's verify-item that names such a path outside is repaired by a fresh `dispatch-log` of the item that owns it and `accept-dispatch` with that path, not by a grant to the sibling.

The tell before a sibling's verify-item: the owners' item proofs (`<cache>/item-proofs/<intent>/<item>.json`) with a path in `unreported`. Carry each such path first. A `still open` refusal on a sibling whose open peers own none of the unclaimed path and started after it changed is this row, not a wait. When the owner's ownership covers a path an open dispatch owns, its fresh `dispatch-log` is refused until that dispatch is accepted; carry right after that accept and before the sibling's verify-item, whose real-app walk otherwise runs whole before the outside line fails it.
