# Handoff: verify-item lets a fold explain a path for the item's whole window, so a sibling's uncommitted edit there makes the fold's change an older item's outside path, and a committed edit no dispatch made there passes

Row 0cn. Met on the first host on 2026-12-02 at 20:01Z by the Omega session of `every-rules-watch-finding-is-resolved-by-its-kind-and-the-rules-are-re-verified-and-published-every-28-days`, on the build at `a8873ebb`, and reproduced on Alpha with the flow's own fixture on that build and on the tip `4c7e1fc4`, which holds `S/run-attribute.cjs`, `S/run-peers.cjs` and `S/run-fold.cjs` byte for byte.

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of the tip.

## What is wrong

`foldedSince` (`S/run-attribute.cjs:45-59`, its one caller `:114`) collects, once for the whole window since the item's baseline, every path the base changed in a fold range (`:54-55`), and leaves out every path that is dirty now (`:52`, `git diff --name-only HEAD` plus untracked files). `unexplainedChanges` (`S/run-peers.cjs:255-282`) then skips such a path in every stretch of the snapshot timeline when the item does not claim it (`:268`), and flags any other stretch at a path that no run claims (`:259-263`, `:271-277`). The dirty test stands in for the function's own promise, "and nothing changed since" (`S/run-attribute.cjs:46`). It is wrong both ways:

1. **A sibling's uncommitted edit voids the fold.** A sibling that owns the path edits it after the fold and is accepted, not yet committed. The path is dirty, so it is not folded. The fold's stretch then has no run that claims the path, the sibling's run closes that stretch unclaimed, and the older item reads the base's change as its own outside path. The fold explains that stretch and the sibling's run the next one. Once the sibling commits, the path is clean and folded again, and the same verify-item passes.
2. **A committed edit no dispatch made passes.** A clean folded path is skipped in every later stretch too, so a commit after the fold that no dispatch made at that path is never flagged. `verifyDispatch`'s own rule says any other commit since the baseline "counts like an uncommitted change" (`S/run-attribute.cjs:79-80`). The same edit uncommitted is flagged (case d below), so the guard holds only until someone commits.

## Evidence

On Omega, from the run's dispatch records, `git` in the session's tree and the orchestrator's transcript, all on 2026-12-02, UTC:

- 18:20:33Z: item `rwr-the-queue-routes-every-open-finding-by-kind` is dispatched (`42003bee`, baseline `3efe55773`, seq 17), in one record with `rwr-a-missed-day-of-the-watch-or-the-resolver-shows`. Neither owns `docs/MACHINES.md`.
- 18:21:58Z: fold `54b778b22` (main at `23891fa41`), which does not touch the file.
- 19:08:39Z: fold `ae8161568`, second parent `6a9385ea9` on main, brings `c243342d2` ("Delta has weston", 3 lines added to `docs/MACHINES.md`). In the records the file goes from `b73ce6cf` at seq 22 to `cc324fb6` at seq 23, and no run spans that stretch.
- 19:37:22Z: the queue item's correction (`57522288`) starts at `09fdb7cb8`, seq 24.
- 19:39:35Z: the sibling `rwr-alpha-starts-the-resolver-every-day` (`1ecd0158`, seq 26), which owns `docs/MACHINES.md`, starts. At 19:46:07Z it adds 15 lines to the file.
- 19:59:43Z: both are accepted, the queue item at seq 27, the sibling at seq 28 with the file claimed and uncommitted.
- 20:01:26Z: `verify-item --items` over the queue item, the sibling and a third item exits 2 with `outside ... ownership.editable: docs/MACHINES.md`. Item by item at 20:02:34Z only the queue item is refused, since the other two start after the fold.
- 20:03:48Z: `f928fc283` commits the sibling, its 15 lines of `docs/MACHINES.md` included.
- 20:03:57Z: verify-item of the queue item exits 0, "ownership clean since 3efe55773".

The cost on the host: 2.5 min (20:01:26Z to 20:03:57Z) and 15 tool calls of the orchestrator, most of them reading `run-item-proof`, `run-attribute` and `run-peers` to find the way. Nothing was lost.

Reproduced on Alpha at 20:14Z on 2026-12-02 with the test at the end of this file, built on `S/run-attribution-fixture.cjs` from the case "a sibling verified after an earlier item landed and the base was folded in" (`S/run-attribution-peers.test.cjs:70`). The build at `a8873ebb` and the tip gave the same exits for verify-item of item A, which was accepted and landed before main changed `m.txt` and the run folded main:

| Case | After the fold | Exit | `outside` |
| --- | --- | --- | --- |
| (a) | sibling B, which owns `m.txt`, edits it and is accepted, uncommitted | 2 | `m.txt` |
| (a2) | as (a), with a correction of A running beside B, as on Omega | 2 | `m.txt` |
| (b) | as (a), after B's edit lands | 0 | none |
| (c) | B accepted with no edit | 0 | none |
| (d) | an uncommitted edit to `m.txt` that no dispatch made | 2 | `m.txt` |
| (e) | a committed edit to `m.txt` that no dispatch made | 0 | none |

## How to fix

`unexplainedChanges` asks per stretch whether a fold explains an unclaimed path's change, in place of one set for the whole window. The change of a path from `before` to `after` is the base's when its state at `after` is its state at `before` with the base's change of each fold range between `before.head_sha` and `after.head_sha` merged in, as `foldedAlone` merges an accepted path (`S/run-fold.cjs:154-169`), with `foldRanges` bounded at the stretch's end through its `at` (`:35`), and with a path the base added or deleted taken whole. `foldedSince` then drops its dirty test (`S/run-attribute.cjs:52`, `:55`), or goes. A later change to a folded path is judged in its own stretch like any other path: a run that claims it explains it, and a change no run claims is flagged, committed or not.

Row 0ah's planned `dispatch-log` check excuses a path inside the fold ranges since the last snapshot. It takes the same test, so one owner answers whether a change is the fold's, and a hand edit made on a folded path within one stretch is not excused there either.

The test, in `S/run-attribution-peers.test.cjs` beside the case at `:70`, with the fixture's `start`, `write`, `accepted`, `land`, `moveBase` and a merge of main: cases (a), (a2), (b) and (c) above exit 0 with nothing outside, and (d) and (e) exit 2 with `m.txt` outside. The fold cases already in that file stay green, a path the base added or deleted included.

## Until it is built

When verify-item names as outside a path that a fold of the base changed inside the item's window, while a sibling that owns the path holds an accepted, uncommitted edit to it, the orchestrator verifies that sibling and commits it first, then verifies the item again. A committed edit no dispatch made at a folded path stays unseen until the fix, so the orchestrator makes no change of its own between dispatches, as row 0ah already asks.

## The reproduction

Save it as `run-fold-dirty.test.cjs` in `S/` of the build to test, and run `node --test --test-reporter=tap run-fold-dirty.test.cjs` there, about 5 s. Each case prints its exit and its `outside` list as a diagnostic. Its assertions hold the build's exits today. With the fix, (a), (a2) and (e) turn, and the lines that assert them are the ones to flip.

```js
'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');

const { fixture } = require('./run-attribution-fixture.cjs');

const ITEMS = { a: ['a.cjs'], b: ['b.cjs', 'm.txt'] };

/** Item A dispatched, accepted and landed; then main changes m.txt and the intent branch folds main. */
function foldedAfterA(t) {
  const f = fixture(t, ITEMS);
  const one = f.start('--item', 'a');
  f.write('a.cjs', 'module.exports = 2;\n');
  f.accepted(one, ['a.cjs']);
  f.land('a.cjs');
  f.moveBase('m.txt', 'moved on the base\n');
  f.git('merge', '-q', '--no-edit', 'main');
  return f;
}

function report(t, name, result) {
  const data = result.data || {};
  t.diagnostic(`case ${name}: exit=${result.code} outside=${JSON.stringify(data.outside)} unreported=${JSON.stringify(data.unreported)}`);
  return data;
}

test('(a) sibling B owns m.txt, dispatched after the fold, edits it and is accepted, uncommitted', (t) => {
  const f = foldedAfterA(t);
  const two = f.start('--item', 'b');
  f.write('m.txt', 'written by b\n');
  f.accepted(two, ['m.txt']);
  const result = f.verify('a');
  const data = report(t, 'a', result);
  assert.equal(result.code, 2, result.out);
  assert.deepEqual(data.outside, ['m.txt']);
});

test('(a2) as on Omega: a correction of A runs beside B after the fold, B uncommitted', (t) => {
  const f = foldedAfterA(t);
  const fix = f.start('--item', 'a');
  const two = f.start('--item', 'b');
  f.write('a.cjs', 'module.exports = 3;\n');
  f.write('m.txt', 'written by b\n');
  f.accepted(fix, ['a.cjs']);
  f.accepted(two, ['m.txt']);
  const result = f.verify('a');
  const data = report(t, 'a2', result);
  assert.equal(result.code, 2, result.out);
  assert.deepEqual(data.outside, ['m.txt']);
});

test('(b) the same after B\'s edit is committed', (t) => {
  const f = foldedAfterA(t);
  const two = f.start('--item', 'b');
  f.write('m.txt', 'written by b\n');
  f.accepted(two, ['m.txt']);
  f.land('m.txt');
  const result = f.verify('a');
  const data = report(t, 'b', result);
  assert.equal(result.code, 0, result.out);
  assert.deepEqual(data.outside, []);
});

test('(c) control: the fold with B dispatched and accepted but no edit by B', (t) => {
  const f = foldedAfterA(t);
  const two = f.start('--item', 'b');
  f.accepted(two, []);
  const result = f.verify('a');
  const data = report(t, 'c', result);
  assert.equal(result.code, 0, result.out);
  assert.deepEqual(data.outside, []);
});

test('(d) control: after the fold, an uncommitted edit to m.txt that no dispatch made', (t) => {
  const f = foldedAfterA(t);
  f.write('m.txt', 'written by nobody\n');
  const result = f.verify('a');
  const data = report(t, 'd', result);
  assert.equal(result.code, 2, result.out);
  assert.deepEqual(data.outside, ['m.txt']);
});

test('(e) after the fold, a committed edit to m.txt that no dispatch made: passes, a hole', (t) => {
  const f = foldedAfterA(t);
  f.write('m.txt', 'written by nobody\n');
  f.land('m.txt');
  const result = f.verify('a');
  const data = report(t, 'e', result);
  assert.equal(result.code, 0, result.out);
  assert.deepEqual(data.outside, []);
});
```
