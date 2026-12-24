# Handoff: verify-item keeps apart only the histories of a lineage's last join, so after one more join a peer beside one item reads as beside every item an earlier join took in, and the join its refusal prints is a builder's record no builder makes

Row 0cp. Met on the first host on 2026-12-03 at 15:57:22Z by the Omega session of `every-rules-watch-finding-is-resolved-by-its-kind-and-the-rules-are-re-verified-and-published-every-28-days`, on the build at `a8873ebb`. Read there in the run's signed dispatch records and the session's transcript, both outside the run's tree, replayed on Alpha over a copy of the records, and reproduced on Alpha with the flow's own fixture on the tip `5941abcf`, whose `S/` equals the host's installed scripts (`diff -rq` against a `git archive` of the tip's `S/` is empty).

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of the tip.

## What is wrong

1. **Only the last join is split.** Row 0h keeps apart the histories that a dispatch over several completed items joins (`b1871434`). `histories` (`S/run-peers.cjs:161-182`) walks the trunk from the item's current record back to the first record that supersedes more than one (`:165-168`), and it splits that record's `previous` alone (`:175`). Each branch is `behind(byId, id)` (`:176`, `behind` at `:140-150`), which follows every `previous` through every earlier join. So a branch that ends in an earlier join is read as one history over every item that join took in. A peer beside any one of those items is then beside all of them (`ranBeside`, `:216`), at every path any of them claims or owns (`:178-179`), and verify-item refuses an overlap that no attempt made.
2. **The refusal names a dispatch the overlap never ran beside.** `windows` tags each attempt of a peer lineage with the lineage's current record (`:127`), and the refusal prints that record (`:197`). On the host it named the brief item's current dispatch `b8f95129`, while the stretch it judged lies in that lineage's earlier attempt `93291d8c`. A reader who looks for the overlap in `b8f95129`'s window finds none, and the host's oracle looked there.
3. **Its remedy is a builder's record that no builder makes.** The refusal prints `Run run.cjs dispatch-log <intent> --items <ids> --tier <tier> --agent <agent> --tree <tree>; then, with the dispatch_id it prints, run.cjs accept-dispatch <dispatch_id> --changed-paths '[]' ...; then run.cjs verify-item ...` (`:197-200`, `joinCall` at `:52-56`, through `chainDispatchCall`, `S/run-call.cjs:142-144`). No builder follows that `dispatch-log`. Its `--tier` and `--agent` are refused only when empty (`S/run-intents.cjs:347-348`), and they are written as given into fields 4 and 5 of each item's log line (`:367`). A filled-in join therefore says that a builder of that tier and agent took the items. The runner tests field 4 only against `oracle`, and an agent name that holds "oracle" turns the call into an oracle ask (`S/run-oracle-route.cjs:139`). The host's own digest reads both fields as written. A guard in the session reads the line the same way: the Omega session filled in the escalate builder it had just run, and its auto mode classifier refused the call as `[Undermining Oversight]`. `S/run-peers-after.test.cjs:171-177` pins the placeholders and fills them with `strong` and `builder`.

The grant refusal (`S/run-grant.cjs:121`) and the door (`S/run-dispatch-overlap.cjs:49`) print the same call, and each says "build both as one chain". A builder follows those two, so their placeholders are right and they stay.

## Evidence

On Omega, 2026-12-03, the session's transcript `fe021268`, times UTC:

- 15:57:00Z: `verify-item --items` over the three items of the escalate fix, committed at `4cd1e2ded` with 254 of 254 tests green.
- 15:57:22.640Z: `ERROR [DISPATCH_PROOF] dispatch ownership overlaps at docs/RULES-WATCH.md with dispatch b8f95129-1cf7-4f20-9b5b-a9a5f7e4d6e0: one dispatch-log over the items of both joins the two histories, so the items are one chain from then on. Run run.cjs dispatch-log <intent> --items <the nine items of the intent> --tier <tier> --agent <agent> --tree <tree> --config <config>; then, with the dispatch_id it prints, run.cjs accept-dispatch ...`
- 15:57:30.918Z: the session ran that call with `--tier escalate --agent specsmd-inferno-builder-escalate`.
- 15:57:36.534Z: `Permission for this action was denied by the Claude Code auto mode classifier. Reason: [Undermining Oversight].`
- 15:58:12.857Z: `verify-item` of one of the three items alone, the same refusal.
- 15:58:19Z: the session mailed its lead `BLOCKED`.

The run's signed records, read in its dispatch cache on Omega, outside the tree. A seq is the tree's snapshot sequence, and a time is that of the record's log line:

- The brief item `rwr-the-resolver-brief-judges-each-kind-against-the-corpus` owns `docs/RULES-WATCH.md` and `scripts/rules-watch/sources.json`. Its attempt `93291d8c` (12-02 20:47:48Z, seq 39 to 42) changed both at seq 39 to 40. Its escalate attempt `b8f95129` (21:49:35Z, previous `93291d8c`, seq 47 to 50) is the lineage's current record.
- Beside `93291d8c` ran `95d4a613` of the resolver-run item (20:26:46Z, seq 35 to 41) and `06cb01d8` of the alpha-starts item (21:03:30Z, seq 40 to 43). Beside `b8f95129` ran `5e6962ac` (resolver-run, 21:31:54Z, seq 46 to 48) and `f8e1eea5` (alpha-starts, 21:59:45Z, seq 49 to 51). None of the four owns or claims either path, and no window holds two changes of either path.
- The joins, oldest first: `f0314574` (12-02 15:15:44Z) and `3aa0a584` (18:38:17Z), each over two items. `ab78e844` (12-03 00:03:31Z) took in seven items from five histories, two of them those chains, with `f8e1eea5` among its previous, and `41543d21` (14:54:53Z) is its correction. Then `f21085e5` (15:39:57Z) logged the escalate builder over eight items, with previous `41543d21` and `9a1e64c8`, the re-verify item's correction (15:16:36Z). `f21085e5` was never accepted. The escalate attempt `b3aecbe0` (15:40:03Z, previous `f21085e5`, seq 71 to 72) claims `docs/RULES-WATCH.md`.

The replay on Alpha (2026-12-03, 16:14Z to 16:28Z) of the tip's `unexplainedChanges` over a copy of those records, for the escalate lineage:

- The tip makes three histories: the trunk (2 attempts), the re-verify item (8), and one of 28 attempts over the seven items behind `41543d21`. That one holds `docs/RULES-WATCH.md` through the claims of the finding-closes and queue chains, and its attempts `95d4a613` and `06cb01d8` ran beside `93291d8c`. Both paths are refused, `scripts/rules-watch/sources.json` behind the first.
- Split at every join, the same records make twelve histories. Only the resolver-run and alpha-starts histories ran beside the brief lineage, neither holds either path, and both paths pass.
- Not replayed: the fold excuse, which needs git in the tree. The two `research/legal/` paths it flags came from a fold of the base at seq 16 to 17, which verify-item excuses.

Measured in the fixture on the tip, on Alpha the same day: the printed join, run with `--tier join --agent orchestrator-join`, is accepted, and the accept and verify-item after it clear the refusal. The same `dispatch-log` over an item whose current record is still open is accepted as well, and it supersedes the running builder's record without a word.

The cost on the host: the intent's last fix waits from 15:57:22Z, committed and green, while its lead's unblock waits on Ruben's word. By 16:36Z that was 0.7 h on the intent's critical path, an expectation that grows until the unblock. Had the session's guard let the join through, the refusal would have cost about a minute, and the lineage would have held one join more.

Met again on the first host's Delta on 2026-12-23, on the build at `915c1677`, whose `S/` equals the tip's, by the session of `real-app-tests-wait-on-one-readiness-contract-and-live-on-the-cheapest-layer`. Replayed on Alpha over a read-only copy of the tree's 111 signed records at `6fc4a5704`, the join held in memory and nothing signed:

- The session had two chains, one of eight items (`f40ec561`, itself a join of joins) and one of three (`e1e98414`). It wanted to join them, and `verify-item`'s check refuses that at `integration/licence-trust.test.mjs` with dispatch `57b73d3f`, the current record of first start's verdict item. That item changed the file under a grant at seq 7 to 15. Of the eight joined items only three verdict items were at work then, and none of them holds the file. The licence repair, which owns it, had its first dispatch at seq 134.
- Four joins over the eight are refused this way: with the chain of three, with background watch, with both, and with first start's verdict item, there at `e2e/watch-cases.spec.ts` with `1eb8499b`. With the change below all four read clean, `outside []`.
- The false refusal had a price beyond the wait. The only cut the session then found clean was one chain of all 15 area items, which no call can split again (row 0ah's seventh host intent). Its lead refused it.
- The session's five `dispatch-log --items` calls of that day all stand in the dispatch log as `strong` and `specsmd-inferno-builder`. Four of them changed no file (point 3 above).

## How to fix

1. **Split at every join.** The walk that makes the trunk (`:165-168`) becomes one function, a segment: an attempt and the attempts it continues one by one, down to the first that supersedes none or more than one. The trunk is the record's segment, as today. Each record that a join superseded heads a branch, its own segment, which runs across its attempts and every attempt after it up to the record, and holds what its attempts claim and what its items own, as today. A branch whose segment ends in a join is split there the same way, and carries the attempts after it down. `behind` (`:140-150`) goes. The change below does this in the one function, and the file keeps its 303 lines.
2. **Name the attempt.** The refusal names the attempt beside which it judged the change, next to its lineage's record: `with dispatch b8f95129 (its attempt 93291d8c, seq 39 to 42)`. `windows` already carries the member (`:127`).
3. **A join names no builder.** `dispatch-log <intent> --items <ids> --no-builder --tree <tree>` writes tier `none` and agent `orchestrator` on each item's log line. `--no-builder` takes no value, so it goes in `FLAGS` (`S/run.cjs:197-200`) and in the usage text (`:94`). Without that the parser answers `missing value for --no-builder`. It is refused for an item that has no dispatch on record, since that line would make `frontier` read the item as started (`startedItems`, `S/run-manifest-paths.cjs:93-107`). It is refused beside `--tier` or `--agent`, and while a covered item's current record is not yet accepted, so it never supersedes a running builder's record. `chainDispatchCall` takes the form as an argument, so one owner prints both forms, and only the peer refusal (`:199`) prints `--no-builder`, with no placeholder left to fill. The orchestrator's text, which says a `dispatch-log` runs "right before each builder starts" (`agents/orchestrator/agent.md:66`), names this one as the `dispatch-log` no builder follows. Row 0cj asks its fold record for "a tier and agent the runner keeps for a dispatch no builder takes" (its handoff, point 1). That is this form with the resolved paths in its accept, so whichever row is built first builds the form and the other uses it. There is one form: `--no-builder`, tier `none`, and rows 0cj, 0cu and 0dq name it so. The host's digest reading tier `none` as no builder is the host's change, not this row's.

The tests:

- `S/run-peers-joined-twice.test.cjs`, the reproduction below. After two joins, a peer beside one item alone, at a path only another item owns, passes with nothing outside. The same peer beside the attempt of the item that owns the path is still refused. On the tip the first case fails and the second passes. With the change below both pass, and the twelve files beside it that read peers, attribution, dispatches and grants stay green: 131 of 131 tests over the 13 files.
- `S/run-peers-after.test.cjs:150`, rewritten. The refusal prints `dispatch-log alpha --items r2,r1,l1,l2 --no-builder --tree <root>`, and its calls, run as printed, clear the refusal with the grant still read. Each covered item's log line carries `none` and `orchestrator`, and the record's completion is empty. `--no-builder` beside `--tier` exits 1, and over an item whose current record is open it is refused and names that record. The refusal's text names the attempt and its seq range.

The change to `histories`, proven in a copy of the tip's `S/` on Alpha (2026-12-03), applies with `git apply` from the repository root:

```diff
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-peers.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-peers.cjs
@@ -136,47 +136,47 @@
   return claims;
 }
 
-/** The attempt `id` names and every attempt behind it. */
-function behind(byId, id) {
-  const found = new Set();
-  const queue = [byId.get(id)];
-  while (queue.length > 0) {
-    const member = queue.shift();
-    if (!member || found.has(member)) continue;
-    found.add(member);
-    queue.push(...(member.previous || []).map((prior) => byId.get(prior)));
+/** The attempt `head` and the attempts it continues one by one, down to the first that supersedes none or more than one. */
+function segment(byId, head) {
+  const found = [];
+  for (let entry = head; entry && !found.includes(entry); entry = byId.get(entry.previous[0])) {
+    found.push(entry);
+    if ((entry.previous || []).length !== 1) break;
   }
-  return [...found];
+  return found;
 }
 
 /**
- * The histories a dispatch over several completed items joins, kept apart. The trunk is the
- * record and the attempts it continues one by one, down to the first that supersedes more than
- * one: every path the trunk claims and every path the items own are its own. Each record that one
- * superseded heads a branch, which holds what its attempts claim and what its items own, and
- * runs across its own attempts and the trunk's, since the batch's attempt counts for every item.
- * A peer overlaps at a path only beside the attempts of a history that holds it. Null for one
- * history, which is read whole as before.
+ * The histories a dispatch over several completed items joins, kept apart at every join. The
+ * trunk is the record's segment: every path it claims and every path the items own are its own.
+ * Each record a join superseded heads a branch, its segment, which holds what its attempts claim
+ * and what its items own, and runs across its own attempts and every attempt after it up to the
+ * record, since a batch's attempt counts for every item it covers. A branch that ends in a join
+ * is split there the same way. A peer overlaps at a path only beside the attempts of a history
+ * that holds it. Null for one history, which is read whole as before.
  */
 function histories(tree, own, editable) {
   const byId = new Map(own.members.map((member) => [member.dispatchId, member]));
   const next = successors(own.members);
-  const trunk = [];
-  for (let entry = own.record; entry && !trunk.includes(entry); entry = byId.get(entry.previous[0])) {
-    trunk.push(entry);
-    if ((entry.previous || []).length !== 1) break;
-  }
+  const trunk = segment(byId, own.record);
   const split = trunk[trunk.length - 1];
   if (!split || (split.previous || []).length < 2) return null;
   const owned = (file) => lib.ownedBy(file, editable, tree);
   const along = trunk.map((member) => span(member, next));
   const claimed = claimsOf(trunk);
   const lines = [{ attempts: along, holds: (file) => claimed.has(file) || owned(file) }];
-  for (const id of split.previous) {
-    const branch = behind(byId, id);
-    const claims = claimsOf(branch);
-    const ownedHere = (file) => owned(file) && branch.some((member) => lib.ownedBy(file, member.assignment.ownership.editable, tree));
-    lines.push({ attempts: [...along, ...branch.map((member) => span(member, next))], holds: (file) => claims.has(file) || ownedHere(file) });
+  const joins = [[split, along]];
+  while (joins.length > 0) {
+    const [join, after] = joins.shift();
+    for (const id of join.previous) {
+      const branch = segment(byId, byId.get(id));
+      const claims = claimsOf(branch);
+      const ownedHere = (file) => owned(file) && branch.some((member) => lib.ownedBy(file, member.assignment.ownership.editable, tree));
+      const attempts = [...after, ...branch.map((member) => span(member, next))];
+      lines.push({ attempts, holds: (file) => claims.has(file) || ownedHere(file) });
+      const end = branch[branch.length - 1];
+      if (end && (end.previous || []).length > 1) joins.push([end, attempts]);
+    }
   }
   return lines;
 }
```

**Neighbours.** Row 0ah's point 2 changes `unexplainedChanges` in the same file. The two diffs apply in either order, and both scripts were green with both (Alpha, 2026-12-24, with rows 0cn, 0aw and 0cw's point 1 in the same copy). Row 0cw's points 3 and 4 change the other refusal of `checkPeerChange` and print this row's `--no-builder` call, so the two are one work item. Row 0co changes what `checkPeerChange` holds a claim to, after this row.

**What still catches a real overlap.** A peer beside an attempt of the history that claims or owns the path is refused as today, which the second case of the reproduction pins.

## Until it is built

- An orchestrator joins a lineage that already holds a join only when no other way on exists. At the door it waits for the open builder, accepts it, and logs the refused dispatch alone, as row 0co's workaround already asks.
- When verify-item's refusal prints a join ("one dispatch-log over the items of both joins the two histories"), the session fills no builder's tier or agent into it and sends the refusal to its lead, whose step it is. After two joins in a row the refusal can be this row's false overlap, so the lead reads the attempts beside the named lineage before it joins anything.

## The reproduction

Save it as `run-peers-joined-twice.test.cjs` in `S/` of the build to test, and run `node --test --test-reporter=tap run-peers-joined-twice.test.cjs` there, a few seconds. On the tip the first case fails with `peer c ran beside item a alone, and a never owned or changed shared.cjs`, and its output reads `dispatch ownership overlaps at shared.cjs with dispatch <c>`. The second case passes on the tip and with the fix.

```js
'use strict';

// verify-item on a dispatch that joins a batch which itself joined earlier histories: every join
// keeps the histories it joined apart, not only the last one. A peer overlaps only beside an
// attempt of a history that claims or owns the file it changed.

const assert = require('node:assert/strict');
const test = require('node:test');

const { fixture } = require('./run-attribution-fixture.cjs');

const ITEMS = { a: ['a.cjs'], b: ['shared.cjs', 'b.cjs'], c: ['shared.cjs', 'c.cjs'], e: ['e.cjs'] };

/** Item b completed on shared.cjs, then item a beside a peer c that changed shared.cjs after b ended. */
function peerBesideA(f) {
  const b = f.start('--item', 'b');
  f.write('shared.cjs', 'b\n');
  f.write('b.cjs', 'module.exports = 2;\n');
  f.accepted(b, ['shared.cjs', 'b.cjs']);
  assert.equal(f.verify('b').code, 0);
  const a = f.start('--item', 'a');
  const peer = f.start('--item', 'c');
  f.write('a.cjs', 'module.exports = 2;\n');
  f.write('shared.cjs', 'b\nc\n');
  f.write('c.cjs', 'module.exports = 2;\n');
  f.accepted(a, ['a.cjs']);
  f.accepted(peer, ['shared.cjs', 'c.cjs']);
  assert.equal(f.verify('a').code, 0);
  return peer;
}

test('a second join keeps apart the histories the first join kept apart', (t) => {
  const f = fixture(t, ITEMS);
  const peer = peerBesideA(f);
  const first = f.start('--items', 'a,b');
  f.write('a.cjs', 'module.exports = 3;\n');
  f.accepted(first, ['a.cjs']);
  assert.equal(f.verify('--items', 'a,b').code, 0, 'the first join alone passes, as before');
  const e = f.start('--item', 'e');
  f.write('e.cjs', 'module.exports = 2;\n');
  f.accepted(e, ['e.cjs']);
  const second = f.start('--items', 'a,b,e');
  f.write('a.cjs', 'module.exports = 4;\n');
  f.accepted(second, ['a.cjs']);
  const result = f.verify('--items', 'a,b,e');
  assert.doesNotMatch(result.out, new RegExp(`overlaps at shared\\.cjs with dispatch ${peer}`),
    'peer c ran beside item a alone, and a never owned or changed shared.cjs');
  assert.equal(result.code, 0, result.out);
  assert.deepEqual(result.data.outside, []);
  assert.deepEqual(result.data.unreported, []);
});

test('after two joins, the same peer beside the attempt of the item that owns the file is still refused', (t) => {
  const f = fixture(t, ITEMS);
  const b = f.start('--item', 'b');
  const peer = f.startOverlapping('c');
  f.write('shared.cjs', 'b\n');
  f.write('b.cjs', 'module.exports = 2;\n');
  f.accepted(b, ['shared.cjs', 'b.cjs']);
  f.write('shared.cjs', 'b\nc\n');
  f.write('c.cjs', 'module.exports = 2;\n');
  f.accepted(peer, ['shared.cjs', 'c.cjs']);
  const a = f.start('--item', 'a');
  f.write('a.cjs', 'module.exports = 2;\n');
  f.accepted(a, ['a.cjs']);
  const first = f.start('--items', 'a,b');
  f.write('a.cjs', 'module.exports = 3;\n');
  f.accepted(first, ['a.cjs']);
  const e = f.start('--item', 'e');
  f.write('e.cjs', 'module.exports = 2;\n');
  f.accepted(e, ['e.cjs']);
  const second = f.start('--items', 'a,b,e');
  f.write('a.cjs', 'module.exports = 4;\n');
  f.accepted(second, ['a.cjs']);
  const result = f.verify('--items', 'a,b,e');
  assert.equal(result.code, 2, result.out);
  assert.match(result.out, new RegExp(`overlaps at shared\\.cjs with dispatch ${peer}`));
});
```
