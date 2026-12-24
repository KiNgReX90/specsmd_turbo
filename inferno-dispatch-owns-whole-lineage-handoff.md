# Handoff: dispatch-log freezes every file an attempt's items, chain and grants own, and no call owns less, so a correction that edits one file holds all of them against every other builder until its accept

Row 0co. Met on the first host on 2026-12-02 at 23:42Z by the Omega session of `every-rules-watch-finding-is-resolved-by-its-kind-and-the-rules-are-re-verified-and-published-every-28-days`, on the build at `a8873ebb`, and reproduced on Alpha with the flow's own fixture on that build, which the tip `84d049ba` holds unchanged in `src/`. Met again on 2026-12-03 at 02:25Z by the Delta session of `every-machine-starts-on-the-cut-and-earns-its-motion` on the same build, through a grant no attempt used.

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of the tip.

## What is wrong

The door `dispatch-log` keeps since row 0ae compares frozen ownerships, and an attempt's frozen ownership is everything its lineage may touch, never what its builder edits:

1. `scope` (`S/run-dispatch-overlap.cjs:25-33`) gives the attempt the union of the spec `ownership.editable` of every item it covers.
2. `coveredItems` (`S/run-dispatch.cjs:197-209`) covers, to a fixpoint, every item that the current records of the named items cover. A chain once joined (the second way on the door's refusal prints, and the workaround of rows 0ah and 0aw) is covered by every later correction of any of its items. It never reads `depends_on`: what the session called the dependency closure is this closure of joined chains.
3. `planned` (`S/run-dispatch.cjs:156-163`) adds every grant of the records the attempt supersedes (`inherited`, `S/run-grant.cjs:57`), and each of those already carries its own predecessors' grants (`withGrants`, `:45-55`). Every grant a lineage ever took stays frozen into each later attempt.
4. `refuseOverlap` (`S/run-dispatch-overlap.cjs:41-54`) refuses the new attempt when that set meets the frozen set of any open record of another lineage (`:45`).

No call narrows it. `dispatchLog` (`S/run-intents.cjs:343-376`) reads the items, tier, agent, batch, dispatch id, config and tree, and the runner keeps any other `--name value` pair without a word (`S/run.cjs:207-225`), so `--owns a.cjs` exits 0 and the record still owns every file. The door's own reason is narrower: verify-item refuses two builders on one file once both are accepted (`S/run-dispatch-overlap.cjs:8-10`). A correction round whose findings name one file still holds every file of its items, its chain and its grants against every other builder until its accept.

## Evidence

On Omega, read only, from the session's transcript (`~/.claude/projects/-home-ruben-dev-Skoft-CRA/fe021268-04d1-43e3-aeff-4b0fddb014fc.jsonl`), the run's dispatch log and records (`~/.cache/specsmd-inferno/Skoft_CRA/dispatch/`), the item specs (`.specs-inferno/intents/<intent>/work-items/<item>.md`) and `git` in the session's tree, on 2026-12-02, UTC:

- The scan's results were committed as `3fcdb0a39` at 23:41:59. At 23:42:12.682 `dispatch-log` opened `ad06a8dc`, the second round of the cadence item `rwr-the-resolver-re-verifies-every-28-days-and-dispatches-the-publication`. Its first round, `546149bf`, ran from 22:44:19 to its accept at 23:26:50.
- At 23:42:17.904 the dispatch of the scan's fixes exited 2: `dispatch-log rwr-alpha-starts-the-resolver-every-day, rwr-a-missed-day-of-the-watch-or-the-resolver-shows, rwr-a-finding-closes-when-its-own-source-reads-clean, rwr-a-publication-reads-its-pointer-back-from-the-bucket, rwr-the-queue-routes-every-open-finding-by-kind, rwr-a-dated-page-and-a-slow-cellar-make-no-finding: dispatch ad06a8dc-6b25-4ac0-b805-f2271709873f for rwr-the-resolver-re-verifies-every-28-days-and-dispatches-the-publication is still open and owns scripts/rules-watch/resolve-install.mjs too`. The session named the first four items, and `coveredItems` took in the last two through the joined records `68d0a3d7` and `804e9243`. The open side holds `resolve-install.mjs` only through a grant its first round took at 23:18:40.734, which `ad06a8dc` inherited. A dispatch of `rwr-the-resolver-run-lands-only-research-and-registry-changes` alone was refused at `scripts/rules-watch/resolve.mjs`, which the cadence round does edit.
- The three test-only fixes the session's mail names are refused without the chain or the grants. `scripts/rules-watch/heartbeat.test.mjs`, `scripts/rules-watch/issue.test.mjs` and `scripts/definitions-feed/publish-check.test.mjs` are owned by the specs of the missed-day item (line 87), the finding-closes item (line 99) and the publication item (line 102). None of them is in `ad06a8dc`'s frozen set, which held 14 entries at its log and 22 at 23:54 after its own grants. A replay of the build's `scope`, `planned` and `firstShared` over the run's own specs and records refuses a dispatch of the three, and of each one alone, on a doc its spec shares with the cadence item's: `docs/RULES-WATCH.md` (missed-day line 90, finding-closes line 101, cadence line 92) and `docs/RELEASE-RUNBOOK.md` (publication line 104, cadence line 93). Since a grant to the cadence round at 23:43:13, publication meets it first at `.github/workflows/rules-publish.yml` (its line 100). The publication item's own spec says it is "Disjoint from the rules-watch items, so it runs beside them" (line 115).
- No builder edits either doc. `git status --short` in the tree at 23:53:15 and again at 23:56: the cadence round has changed eleven files, `scripts/rules-watch/resolve*` and `reverify-brief.test.mjs`, and added `resolve-reverify.test.mjs`. Neither doc is among them, nor any of the three test files, nor `resolve-install.mjs`.
- The cost. The scan's round waits for the cadence round's accept, so the run loses the shorter of the two rounds: about 7 to 26 min on Omega, the span of this intent's earlier fix rounds from `dispatch-log` to accept (an expectation). The mail's 45 min is the length of the cadence round's first attempt, 42.5 min with 14 min of the orchestrator's own pause in it, not the time lost.

On Alpha on 2026-12-02 at 23:51Z, the reproduction below on `a8873ebb`: 3 of 3 pass in 1.7 s and hold today's behaviour. (a) b's dispatch-log exits 2 with `dispatch <id> for a is still open and owns shared.cjs too`, while a's builder, logged with `--owns a.cjs`, has changed a.cjs alone. (b) That builder writes shared.cjs, and verify-item passes it with exit 0. (c) `--owns other.cjs`, a file a does not own, exits 0.

On Delta on 2026-12-03, UTC, read from the session's transcript (`~/.claude/projects/-home-ruben-dev-Skoft-CRA/08baf377-94c3-454f-970f-9efdc43f4af3.jsonl`, line numbers below):

- At 02:20:01.880 `dispatch-log` of `mte-webview2-counts-the-frames-it-presents` opened `c62eb1b2` (line 3893). At 02:20:06.893 the orchestrator granted it `research/2026-11-18-motion-rehearsal-stage/beta-stage.ps1` (line 3901), a file the item `mte-the-app-rehearses-the-largest-picked-motion-unseen-at-rest` owns.
- At 02:25:31.569 `c62eb1b2` was accepted without a change to that file, and the item's next attempt, `376c18fa`, inherited the grant through `planned`. The rehearsal item's `dispatch-log` then exited 2 (line 4137): `dispatch 376c18fa-7593-4869-8632-d861f878d090 for mte-webview2-counts-the-frames-it-presents is still open and owns research/2026-11-18-motion-rehearsal-stage/beta-stage.ps1 too, and verify-item refuses two builders on one file.`
- No call takes a grant back, and an accept that left the path alone keeps it. At 02:26:43.050 the orchestrator logged both items as one chain, `ff906485` (line 4198), and runs two builders under it on separate files, though a chain is one builder's (`S/run-intents.cjs:348`). Its FLOW line (Delta outbox line 538, 02:27:07) names the cost: the first builder to finish waits for the other before its integrate.

## How to fix

1. `dispatch-log --owns <path>[,<path>...]` names the files this attempt's builder edits. Each must lie inside the set the attempt would own without it: an exact path that `lib.ownedBy` finds in that set, or an entry of the set word for word. A glob that only overlaps an entry may be wider than it, so `firstShared` is not the test. Any other path refuses with exit 2 and is named. The record freezes the narrowed list as the attempt's `assignment.ownership.editable`, which the door and `grant`'s beside check read for this attempt. It still carries every inherited grant for the next attempt, in a list of its own beside `granted` (`assignment.ownership.withheld`), so no reader of `granted` changes. `inherited` (`S/run-grant.cjs:57`) hands on both, whether this attempt owns their paths or not. `recordDispatch` compares a call that repeats a dispatch id with the narrowed list (`S/run-dispatch.cjs:175`). Without `--owns` nothing changes. A grant whose path no attempt of the lineage changed is the plainest case, as on Delta: `--owns` leaves it out, and `planned` may also drop it on its own, since the lineage has no change there to attribute.
   **Verify-item reads each claim against the attempt that made it.** Two readers hold every claim of a lineage to the current record's ownership today: `owned` in `verifyDispatch` (`S/run-attribute.cjs:117`) and `checkPeerChange` (`S/run-peers.cjs:191`). A narrowed correction would then void its own item and every sibling. Tried on Alpha on 2026-12-24 with a second attempt of `a` whose record owns `a.cjs` alone: verify-item of `a` lists `shared.cjs` outside, which the first attempt changed and owned, and verify-item of a sibling refuses with `claims shared.cjs outside its ownership`. So a claimed path is owned when the ownership of the attempt that claims it, or of a later attempt of the lineage, holds it. A later one counts because a grant on it is how an outside path is cleared (row 0cw). An unclaimed path that is flagged is `unreported` when any attempt of the lineage owned it.
2. The door compares the narrowed sets on both sides. When it refuses, it prints a third way on beside the two it has: log this dispatch with `--owns` naming the files its builder edits, if they leave the shared path out.
3. The orchestrator's text: "Never dispatch two items whose `ownership.editable` overlaps" (`src/flows/inferno/agents/orchestrator/agent.md:60`) speaks of the files two attempts own, and every correction, for a review's finding, a scan's finding or a red integrate, is logged with `--owns` naming the files its findings name and the tests that prove them. A first dispatch is logged without it. The Codex procedure's correction step says the same beside its readiness rule (`src/flows/inferno/codex/skills/specsmd-inferno/references/procedure.md:57`). A builder that needs one more file says so, and `grant` widens a narrowed attempt as it widens any: its beside check already refuses a path an open dispatch owns (`S/run-grant.cjs:107-123`), so it reads the narrowed sets with no change of its own.
4. A narrowed correction of one item of a chain still covers and supersedes the chain's record and owns only what it names, so a join no longer makes every later correction own both items' files.

The test, in `S/run-dispatch-overlap.test.cjs` with its `SHARING` fixture: the reproduction's (a), (b) and (c) flipped; (d) a's next attempt, logged without `--owns`, owns shared.cjs and a.cjs again, and a grant whose path its lineage changed is frozen into it, while one no attempt used is not if `planned` drops it; (e) a narrowed correction of an item of a joined chain covers the chain and owns only its `--owns`; (f) a first attempt changes `shared.cjs` and `a.cjs`, a correction logged with `--owns a.cjs` changes `a.cjs`, and then verify-item of `a` and of a sibling that ran beside the first attempt both exit 0 with nothing outside. Every test already in the file stays green, since none of them sends `--owns`.

The Codex orchestrator holds 3402 of 3406 words, so its sentence in point 3 takes the place of words it holds now. The Claude one has room (3136 of 3385).

**Neighbours.** Rows 0cp and 0cw change `checkPeerChange` too, and row 0aw reads which attempt owned a path. Build this row after those three. Row 0av's accept check reads the narrowed list as the attempt's own files.

## Until it is built

When dispatch-log refuses a dispatch beside an open one, the orchestrator takes the refusal's first way on, also when that open builder never edits the shared file: it waits for the builder, accepts it, then logs the refused dispatch. It joins no chain while a builder of either side runs, since a chain is one builder's, and it edits no file outside a dispatch. It grants a path only to an attempt whose builder will edit it, since a grant stays with every later attempt of the item. When an unused grant blocks the path's owner, it runs the two one after the other, or as one chain with one builder. A chain two builders already run is accepted once, after both hand back, with every path either changed.

## The reproduction

Save it as `run-dispatch-owns.test.cjs` in `S/` of the build to test, and run `node --test --test-reporter=tap run-dispatch-owns.test.cjs` there, about 2 s. Each case prints what the build answered as a diagnostic. Its assertions hold the build's behaviour today. With the fix, the lines marked FLIP turn as their comments say.

```js
'use strict';

// Row 0co, the reproduction. Its assertions hold the build's behaviour today; each line marked
// FLIP is one the fix turns, and its comment says to what.

const assert = require('node:assert/strict');
const test = require('node:test');

const { fixture } = require('./run-attribution-fixture.cjs');

const SHARING = { a: ['shared.cjs', 'a.cjs'], b: ['shared.cjs', 'b.cjs'] };
const SELECTOR = ['--tier', 'strong', '--agent', 'builder'];
const log = (f, ...selector) => f.call('dispatch-log', 'alpha', ...selector, ...SELECTOR, '--tree', f.root);
const first = (result) => result.out.split('\n')[0];

test('(a) a correction of a whose builder edits only a.cjs holds shared.cjs against b while it is open', (t) => {
  const f = fixture(t, SHARING);
  const narrowed = log(f, '--item', 'a', '--owns', 'a.cjs');
  t.diagnostic(`dispatch-log a --owns a.cjs: exit ${narrowed.code}`);
  assert.equal(narrowed.code, 0, narrowed.out);
  f.write('a.cjs', 'a, corrected\n');
  const beside = log(f, '--item', 'b');
  t.diagnostic(`dispatch-log b beside it: exit ${beside.code}: ${first(beside)}`);
  assert.equal(beside.code, 2, beside.out); // FLIP: 0, b's builder starts beside a's
  assert.match(beside.out, /is still open and owns shared\.cjs too/); // FLIP: no refusal
});

test('(b) a builder logged with --owns a.cjs that writes shared.cjs passes verify-item', (t) => {
  const f = fixture(t, SHARING);
  const narrowed = log(f, '--item', 'a', '--owns', 'a.cjs');
  assert.equal(narrowed.code, 0, narrowed.out);
  f.write('shared.cjs', 'a\n');
  f.accepted(narrowed.data.dispatch_id, ['shared.cjs']);
  const result = f.verify('a');
  t.diagnostic(`verify-item a: exit ${result.code}: ${first(result)}`);
  assert.equal(result.code, 0, result.out); // FLIP: 2, shared.cjs outside this attempt's ownership
});

test('(c) --owns names a path the item does not own and is taken all the same', (t) => {
  const f = fixture(t, SHARING);
  const wider = log(f, '--item', 'a', '--owns', 'other.cjs');
  t.diagnostic(`dispatch-log a --owns other.cjs: exit ${wider.code}: ${first(wider)}`);
  assert.equal(wider.code, 0, wider.out); // FLIP: 2, other.cjs is not a's to own
});
```
