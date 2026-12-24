# Handoff: a peer whose accepted list holds a ledger path, its own spec, refuses every later verify-item whose window spans it, though its own verify-item drops that path, and no call clears the refusal

Row 0cw. Met on the first host by a Delta session (Settings) on 2026-12-08 at 09:07:15Z, on the build at `e16eb920` (0.1.85), whose `S/run-peers.cjs`, `S/run-attribute.cjs`, `S/run-dispatch.cjs` and `S/run-item-proof.cjs` the tip holds unchanged, and reproduced on Alpha the same day with the script below.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

## What is wrong

1. **The ledger is no item's path everywhere but in the peer walk.** An item's own verify-item drops every ledger path (`lib.inLedger`, all of `.specs-inferno/` but its rule files) from `outside` and `unreported` (`S/run-attribute.cjs:212`, `:226-227`). `--since` drops them (`S/run-item-proof.cjs:337-341`), the proof's paths leave them out (`:82-86`), and a grant refuses one (`S/run-grant.cjs:73-75`). `unexplainedChanges` walks every path of each stretch of the timeline, ledger paths included (`S/run-peers.cjs:264-276`). For a path a peer's run claims, `checkPeerChange` refuses it when the peer's frozen ownership does not hold it (`:189-194`). A work-item spec is never in its own `ownership.editable`.
2. **Nothing keeps a ledger path out of a claim.** `acceptDispatch` takes every reported path the window changed, with no ownership check (`S/run-dispatch.cjs:216-241`). The orchestrator passes the builder's `changed_files` verbatim (`agents/orchestrator/agent.md:66`). The builder text forbids an edit of `state.yaml` and says nothing of its own spec (`agents/builder/agent.md:19`). So a builder that moves a test file at the 500-line cap and points its spec's criterion at the new file reports the spec, and the record claims it for good.
3. **The refusal names a way on that does not exist.** It reads `review that item first, its verify-item names the file`. The peer's verify-item exits 0 with `outside: []`, since it drops the ledger path, and the peer is reviewed and integrated. The record is signed and accepted, so no accept changes it. A fresh dispatch of the refused item keeps its first root (`S/run-dispatch.cjs:134-150`), so its timeline still spans the peer's window. Every later verify-item of an item whose first baseline lies before the peer's acceptance is refused, which in a chain intent is every correction an intent review or a whole-suite red sends back to an earlier item.
4. **The one way on is `--since`, which proves less.** `verify-item --since <the fix's baseline>` skips attribution, so it passes the peer. It reads the item's grants as outside (row 0bm, `S/run-item-proof.cjs:336-341`), and the proof reads `passed: false` whenever the correction used a grant. The minor-only settle then refuses it (`S/run-review.cjs:380`) until the session commits the spec with the granted paths added (row 0cv's line). The other way, a join of the two items as one chain, pulls the integrated peer's whole diff into every later review of the item (rows 0aw and 0co).

## Evidence

- **The session's FLOW line**, Delta outbox #28 of intent `settings-and-its-pop-ups-wear-signal-arc`, 2026-12-08, verbatim: "FLOW 0.1.85: verify-item of a fix on an integrated item (sts-the-dialog-title-and-the-alert-notice-are-shared-roles) refuses on a peer from days ago: 'dispatch be7d95bc for sts-agents-and-about-... claims its own spec .md outside its ownership: review that item first' (run-peers.cjs:193; that item is reviewed and integrated). With --since <fix baseline> the proof runs (real_app.prove green) but sinceOutside ignores the grants signed on the fresh dispatch, so it exits 2 on 'outside ownership.editable'. review --item accepts that proof; I go on with the delta reviews."
- **The refusal**, the session's transcript on Delta, 2026-12-08 at 09:07:15Z: `ERROR [DISPATCH_PROOF] dispatch be7d95bc-be23-4afa-bb3d-dd19b226c5e8 for sts-agents-and-about-draw-their-states-and-about-restarts-from-its-freshness-line claims .specs-inferno/intents/settings-and-its-pop-ups-wear-signal-arc/work-items/sts-agents-and-about-draw-their-states-and-about-restarts-from-its-freshness-line.md outside its ownership: review that item first, its verify-item names the file`.
- **The records**, read on Delta at about 09:28Z in `~/.cache/specsmd-inferno/Skoft_CRA/dispatch/7144419b.../`. The refused item's lineage starts at seq 17 (`81f3d6a7`, 2026-12-02) and its fix dispatch `95ae0a14` ran seq 112 to 113. The peer's first attempt `f329cb96` ran seq 100 to 101 from baseline `4784bdbac`, accepted with 16 paths, one of them the item's own spec. Its correction `be7d95bc` (seq 102 to 103) is the lineage's current record, which the refusal names, and its 18 `ownership.editable` paths hold no spec. A second record of the same intent claims its own spec the same way: `fb3b5db9`, item `sts-the-docs-say-settings-and-every-pop-up-wear-signal-arc`, seq 110 to 111.
- **The spec change**, commit `aff2b5620` (2026-12-08 03:56:56Z, `Item: sts-agents-and-about-...`): the builder split `about.test.ts` into `about-states.test.ts` at the host's 500-line cap and changed the spec's criterion and three test-plan rows to name the new file, 5 lines in and 5 out.
- **The way on and what it cost.** The session granted the fix's six paths on a fresh dispatch `bae91a02` from 09:17:31Z to 09:18:55Z, ran `verify-item --since 998d8de52` from 09:18:59Z, and the proof finished at 09:25:38Z with `passed: false` and the six granted paths as `outside`, after a 396 s real-app prove. About 10 min of the session finding its way, from the refusal at 09:07:15Z to the first grant.
- **How often the host's builders report a ledger path.** 11 of the 537 accepted dispatch records in Delta's cache on 2026-12-08 claim a `.specs-inferno/` path outside the rule files: four work-item specs, a `review.yaml`, three `api.md` and three `config.yaml` with `config.codex.yaml`. A path the claimer owns, such as a host config an item lists, refuses nothing. Each other one refuses every later verify-item whose window spans it.
- **Met again the same day.** The intent review's fix reached eight of the intent's items, and each took `--since` by hand, since the plain call meets the same two records. A sibling's commit after a fix then read as that fix's outside path (row 0bm), and seven of the eight proofs went in as `--since HEAD`, proofs of an empty diff, at about 11:27Z.
- **Reproduced** on Alpha on 2026-12-08 at 09:33Z, against a copy of the installed build's `S/`, which the tip holds unchanged. The first test fails with the refusal while the peer's own verify-item exits 0 with `outside: []`, and that is the defect. The second test is the host's workaround, and it passes. Run it from a copy of `S/` with `node --test repro.test.cjs`:

```js
'use strict';
// Row 0cw on the build it names: copy S/ of the build, put this file beside it, node --test repro.test.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { fixture } = require('./run-attribution-fixture.cjs');

const SPEC_B = '.specs-inferno/intents/alpha/work-items/b.md';
const amendSpec = (f) => f.write(SPEC_B, `${fs.readFileSync(path.join(f.root, SPEC_B), 'utf8')}\n- a test moved to b-split.test.cjs\n`);

function sibling(t, report) {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs'] });
  const one = f.start('--item', 'a');
  f.write('a.cjs', 'module.exports = 2;\n');
  f.accepted(one, ['a.cjs']);
  const two = f.start('--item', 'b');
  f.write('b.cjs', 'module.exports = 2;\n');
  amendSpec(f);
  f.accepted(two, report);
  const own = f.verify('b');
  assert.equal(own.code, 0, own.out);
  assert.deepEqual(own.data.outside, []);
  const fix = f.start('--item', 'a');
  f.write('a.cjs', 'module.exports = 3;\n');
  f.accepted(fix, ['a.cjs']);
  return f.verify('a');
}

test('a sibling that reported its own spec refuses no later correction of an earlier item', (t) => {
  const result = sibling(t, ['b.cjs', SPEC_B]);
  // On e16eb920: exit 2, "dispatch <b> for b claims .specs-inferno/intents/alpha/work-items/b.md outside its ownership"
  assert.equal(result.code, 0, result.out);
});

test('the same sibling with its spec left out of the accepted list refuses nothing', (t) => {
  assert.equal(sibling(t, ['b.cjs']).code, 0);
});
```

### Met with a code path, 2026-12-09

On Alpha, intent `the-inventory-wears-signal-arc`, build `e16eb920` (its `S/` equals the tip's, `diff -rq` empty at 16:32Z). Here the line meets a peer whose own verify-item did name the path, so point 3's pairing holds, and the line still leads nowhere.

- **The session's FLOW line**, Delta outbox line 675 relayed by the lead, 16:27Z, verbatim: "DISPATCH_PROOF fix text 'review that item first, its verify-item names the file' never clears: item 2 verify-item stays refused on item 3 dispatch 9b6012bc claiming integration/can-fail/TC-075.patch after item 3 was reviewed clean and integrated (run-peers.cjs:189 checkPeerChange reads only the peer's frozen editable)".
- **The peer.** Item 3, `inv-the-head-names-the-release-and-what-can-be-checked`, ran its correction as dispatch `9b6012bc` and committed `c861a649b` (13:45Z, "the TC-075 mutant applies to main's overview screen"). The accept listed `integration/can-fail/TC-075.patch`, which the item's ownership lacks. Its own verify-item, from 13:48Z to 15:58Z, printed `outside inv-the-head-names-the-release-and-what-can-be-checked ownership.editable: integration/can-fail/TC-075.patch` and exited 2 after a real-app prove of 7832 s that passed. Its review then recorded clean at 16:13Z (`1ada438d7`), and `integrate --item` completed it at `e502d597a` (ledger commit `7983ce535`, 16:25Z). Neither step reads the proof's `passed` (row 0by, point 4).
- **The refused item.** Item 2, `inv-the-inventory-and-its-form-opt-into-signal-arc`, was completed on 2026-12-07 and took a fold correction `e62481f15` on baseline `df49d6a15` at 12:37Z. Its verify-item refused at 13:48Z, 16:14Z and 16:26Z with `dispatch 9b6012bc-9ae8-4c0c-9e3e-06e3e1ed0bbb for inv-the-head-names-the-release-and-what-can-be-checked claims integration/can-fail/TC-075.patch outside its ownership: review that item first, its verify-item names the file`. The review the line asks for had run clean, and the peer had landed.
- **The call that clears it, which the line never prints.** A dispatch-log of the peer that no builder takes, `grant <its dispatch_id> --path <file>`, and `accept-dispatch <its dispatch_id> --changed-paths '[]'`. The grant appends the path to the peer's current record's `assignment.ownership.editable` (`S/run-grant.cjs:44-53`, `:136-139`). `windows` hands `checkPeerChange` that current record as `peer` (`S/run-peers.cjs:93-127`), and `:191` reads its editable. Reproduced on Alpha at 16:33Z against a copy of the installed `S/`, both tests pass:

```js
'use strict';
// Row 0cw, met with a code path: copy S/ of the build, put this file beside it, node --test repro-code-path.test.cjs
const assert = require('node:assert/strict');
const test = require('node:test');
const { fixture } = require('./run-attribution-fixture.cjs');

/** b writes x.patch outside its ownership and is landed anyway; then a's correction is verified. */
function landedWithOutsidePath(t) {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs'] });
  const one = f.start('--item', 'a');
  f.write('a.cjs', 'module.exports = 2;\n');
  f.accepted(one, ['a.cjs']);
  const two = f.start('--item', 'b');
  f.write('b.cjs', 'module.exports = 2;\n');
  f.write('x.patch', 'patch\n');
  f.accepted(two, ['b.cjs', 'x.patch']);
  const own = f.verify('b');
  assert.equal(own.code, 2, own.out);
  assert.deepEqual(own.data.outside, ['x.patch']);
  f.land('a.cjs', 'b.cjs', 'x.patch');
  const fix = f.start('--item', 'a');
  f.write('a.cjs', 'module.exports = 3;\n');
  f.accepted(fix, ['a.cjs']);
  return f;
}

test('a sibling landed with an outside code path refuses a later correction, and the line names a review', (t) => {
  const f = landedWithOutsidePath(t);
  const result = f.verify('a');
  assert.equal(result.code, 2, result.out);
  assert.match(result.out, /claims x\.patch outside its ownership: review that item first/);
});

test('a fresh dispatch of the sibling with the path granted and accepted empty clears it', (t) => {
  const f = landedWithOutsidePath(t);
  const again = f.start('--item', 'b');
  const granted = f.call('grant', again, '--path', 'x.patch', '--tree', f.root);
  assert.equal(granted.code, 0, granted.out);
  f.accepted(again, []);
  const result = f.verify('a');
  assert.equal(result.code, 0, result.out);
  assert.deepEqual(result.data.outside, []);
});
```

- **What `--since` gave instead.** The session's way on, `verify-item --since df49d6a15`, ran from 16:27:44Z for 1004 s and exited 2 with nine paths outside: `docs/DESIGN.md`, `docs/WORKING-AGREEMENT.md`, `e2e/licence-band.spec.ts`, `integration/can-fail/TC-075.patch`, `src/app.css`, `src/lib/brand/forced-colors.test.ts`, `src/lib/license/LicenseStrip.svelte`, `src/lib/license/strip-render.test.ts` and `src/lib/shell/shell-measure.css`. They are the paths of the base's two folds (`1ae3a2000`, `e502d597a`) and of item 3's commit, since `--since` excuses neither a fold nor a sibling (row 0bm). `git diff --name-only df49d6a15 HEAD`, filtered by the ledger and item 2's editable, listed the same nine before the run ended.

### Met through a batch's own spec, 2026-12-10

On Delta, intent `every-machine-starts-on-the-cut-and-earns-its-motion`, build `e16eb920`, whose `S/` the tip holds unchanged. The intent review's fixes for seven completed items went to one builder as dispatch `9d46529b-dcbe-4b64-b82f-905a039b0aa9` (logged 21:41:25Z, seq 130 to 131, commit `96eb57437`). Its accept took the tier item's spec beside seven code paths: `completion.filesModified` holds `.specs-inferno/intents/every-machine-starts-on-the-cut-and-earns-its-motion/work-items/mte-the-tier-is-read-at-the-start-and-switches-only-at-rest.md`. Here a peer of seven items stands behind the line's "review that item first".

- **The batch's own verify-item** (22:58:34Z) dropped the spec as ledger (`S/run-attribute.cjs:226-227`) and never named it.
- **Two items outside the batch refused**, each with no proof written: item 15, `mte-every-picked-motion-holds-its-bars-and-the-docs-say-so`, first baseline seq 122, at 22:58:34Z; and `mte-a-guard-steps-back-to-the-cut-at-the-first-late-transition`, first baseline seq 41, at 23:01:42Z, after the fresh dispatch its first refusal printed. Verbatim: `ERROR [DISPATCH_PROOF] dispatch 9d46529b-dcbe-4b64-b82f-905a039b0aa9 for mte-on-windows-the-guard-counts-with-what-the-readout-supports, mte-the-shell-judges-motion-frames-and-keeps-each-verdict, mte-the-shell-counts-real-transitions-without-making-them-wait, mte-the-tier-is-read-at-the-start-and-switches-only-at-rest, mte-gtk-counts-the-frames-that-reach-the-window, mte-the-app-rehearses-the-largest-picked-motion-unseen-at-rest, mte-webview2-counts-the-frames-it-presents claims .specs-inferno/intents/every-machine-starts-on-the-cut-and-earns-its-motion/work-items/mte-the-tier-is-read-at-the-start-and-switches-only-at-rest.md outside its ownership: review that item first, its verify-item names the file`. The batch ran between two attempts of each, so nothing else in the walk refused. The session's FLOW line followed at 23:07:40Z, and its proposed fix is point 1 below.
- **What `--since` costs here.** A grant refuses the path (`S/run-grant.cjs:73-75`), so `--since` is the only way on. For item 15, which holds no grant, `--since 68d9e71dd3890f825926c07fb91ba347b039403a`, the first baseline its record names, reads the same diff, checks and real-app prove as the plain call. `git diff --name-only 68d9e71dd 0c04f516f`, filtered by the ledger and item 15's editable list, leaves the batch's seven code paths, so the item's proof reads `passed: false` until point 1 is built. The guard item holds seven grants, so a `--since` run would also read each granted path changed since its baseline as outside (row 0bm).

### Met on a peer's correction, 2026-12-15

On Omega, intent `real-app-tests-wait-on-one-readiness-contract-and-live-on-the-cheapest-layer`, build `915c1677`, whose `S/` the session's run branch holds byte for byte (tree `450fff00`). The refusal named the peer's newest attempt, so the session took it for a check that reads a lineage's claims against the newest editable alone, and chose to wait for the peer's next review record. Neither reading holds.

- **The peer.** The document item, `rtc-the-document-cases-have-their-verdicts`. Its attempt `c40ee3a6` (logged 03:25:35Z, seq 35 to 40) was granted `src/lib/product/LookupFact.svelte` and `src/lib/wizard/AnswerField.svelte` among eight paths. Its builder also changed their tests, `src/lib/product/lookup-fact-size.test.ts` and `src/lib/wizard/answer-field-size.test.ts`, both at seq 35 to 36 and never after (sha256 `18a2a040` to `bf8566d3`, `7104db8a` to `877d2e2a`). Its accept took all 16 reported paths, these two outside its ownership, in silence (row 0cz, point 3). Its correction `006402b1` (logged 04:41:19Z, seq 45, accepted at seq 47) carries all ten grants of the lineage and four of its own (`planned`, `S/run-dispatch.cjs:156-163`), and neither path, since none was ever granted.
- **The refused items.** Licence, `rtc-the-licence-cases-have-their-verdicts`, at 04:23:45Z with the line naming `c40ee3a6`, and at 04:43:02Z, and watch, `rtc-the-watch-screen-cases-have-their-verdicts`, at 04:43:18Z, each in 4 to 6 s, verbatim: `ERROR [DISPATCH_PROOF] dispatch 006402b1-b8d3-4011-a72d-958a14bfd14d for rtc-the-document-cases-have-their-verdicts claims src/lib/product/lookup-fact-size.test.ts outside its ownership: review that item first, its verify-item names the file`. Both items were reviewed clean. The name moved from `c40ee3a6` to `006402b1` when the correction was logged, since `windows` hands `checkPeerChange` the lineage's current record (`S/run-peers.cjs:127`), the naming row 0cp's point 2 describes for the overlap line.
- **Why waiting clears nothing.** No review or record step writes a dispatch record: the only writers are `S/run-dispatch.cjs`, `S/run-grant.cjs` and `S/run-intents.cjs`. So the refusal outlives the peer's record, and the peer's own verify-item names both paths outside (`S/run-attribute.cjs:118`) after its whole prove (row 0cz, point 1). The licence item's last prove on Omega walked 5872 s.
- **Nothing else stands in the way.** Of the intent's 24 signed records in six lineages, read at 04:51Z, only these two paths are claimed outside their lineage's current ownership. No other lineage owns or claims either. The open answering dispatch `1cff62f2` (seq 46) overlaps neither the peer's set with both paths added nor the licence or watch sets.
- **The way on, beside an open disjoint builder.** After the peer's correction is accepted, a grant on it is refused (`already accepted`), so the route is this handoff's point 4: a `dispatch-log` of the peer that no builder takes, one `grant` per path, `accept-dispatch` with `[]`. The door admits it beside an open dispatch whose frozen set is disjoint, and the peer's own verify-item then passes too. Three cases, run on a copy of the installed `S/` on Alpha at 04:54Z, pass in 10 s:

```js
'use strict';
// Row 0cw point 4 (with 0cz), met on Omega real-app-tests #26, 2026-12-15:
// copy S/ of the build, put this file beside it, node --test repro-ungranted-test.test.cjs
const assert = require('node:assert/strict');
const test = require('node:test');
const { fixture } = require('./run-attribution-fixture.cjs');

/**
 * d (document) is granted comp.cjs on its first attempt; its builder also writes comp-size.test.cjs,
 * never granted, and the accept takes it in silence. l (licence) has a correction running across
 * that attempt. d's correction is then accepted, and p (answering) runs open beside, disjoint.
 */
function slipped(t) {
  const f = fixture(t, { l: ['l.cjs'], d: ['d.cjs'], p: ['p.cjs'] });
  const first = f.start('--item', 'l');
  f.write('l.cjs', 'module.exports = 2;\n');
  f.accepted(first, ['l.cjs']);
  const doc = f.start('--item', 'd');
  const fix = f.start('--item', 'l');
  const comp = f.call('grant', doc, '--path', 'comp.cjs', '--tree', f.root);
  assert.equal(comp.code, 0, comp.out);
  f.write('d.cjs', 'module.exports = 2;\n');
  f.write('comp.cjs', 'module.exports = 2;\n');
  f.write('comp-size.test.cjs', 'size\n');
  f.accepted(doc, ['comp-size.test.cjs', 'comp.cjs', 'd.cjs']);
  f.write('l.cjs', 'module.exports = 3;\n');
  f.accepted(fix, ['l.cjs']);
  const correction = f.start('--item', 'd');
  f.write('d.cjs', 'module.exports = 3;\n');
  f.accepted(correction, ['d.cjs']);
  f.start('--item', 'p');
  f.write('p.cjs', 'module.exports = 2;\n');
  return { f, correction };
}

test('the sibling is refused at the newest document dispatch, and the owner itself reads the path outside', (t) => {
  const { f, correction } = slipped(t);
  const sibling = f.verify('l');
  assert.notEqual(sibling.code, 0, sibling.out);
  assert.match(sibling.out, new RegExp(`dispatch ${correction} for d claims comp-size\\.test\\.cjs outside its ownership: review that item first`));
  const owner = f.verify('d');
  assert.equal(owner.code, 2, owner.out);
  assert.equal(owner.data.dispatches[0].dispatch_id, correction);
  assert.deepEqual(owner.data.outside, ['comp-size.test.cjs']);
});

test('the accepted correction takes no grant', (t) => {
  const { f, correction } = slipped(t);
  const late = f.call('grant', correction, '--path', 'comp-size.test.cjs', '--tree', f.root);
  assert.notEqual(late.code, 0, late.out);
  assert.match(late.out, /already accepted/);
});

test('a no-builder dispatch of the owner, the path granted and accepted empty, clears the sibling and the owner beside the open one', (t) => {
  const { f } = slipped(t);
  const logged = f.call('dispatch-log', 'alpha', '--item', 'd', '--tier', 'strong', '--agent', 'orchestrator', '--tree', f.root);
  assert.equal(logged.code, 0, logged.out);
  const id = logged.data.dispatch_id;
  const granted = f.call('grant', id, '--path', 'comp-size.test.cjs', '--tree', f.root);
  assert.equal(granted.code, 0, granted.out);
  assert.deepEqual(granted.data.granted.map((entry) => entry.path), ['comp.cjs', 'comp-size.test.cjs']);
  f.accepted(id, []);
  const sibling = f.verify('l');
  assert.equal(sibling.code, 0, sibling.out);
  assert.deepEqual(sibling.data.outside, []);
  const owner = f.verify('d');
  assert.equal(owner.code, 0, owner.out);
  assert.deepEqual(owner.data.outside, []);
  assert.deepEqual(owner.data.unreported, []);
});
```

## How to fix

1. **The peer walk reads the ledger as attribution does.** In `unexplainedChanges` (`S/run-peers.cjs:264-276`), skip a path `lib.inLedger` names before `runAt` and `checkPeerChange`, as `attribute` (`S/run-attribute.cjs:226-227`) and `sinceOutside` (`S/run-item-proof.cjs:337-341`) already do. A ledger path is never an item's change, so no peer answers for it and no stretch of it is flagged. The change is one line, the first of the loop over the paths of a stretch: `if (lib.inLedger(file)) continue;`. It turned the first script above green, also with rows 0cn, 0aw, 0cp and 0ah in the same copy (Alpha, 2026-12-24). This also clears the records already signed on a host, such as `f329cb96` and `fb3b5db9` above, with no new call. `besideAt` needs no change, since a grant never names a ledger path.
2. **The accept keeps the ledger out of a claim.** In `acceptDispatch` (`S/run-dispatch.cjs:216-241`), keep ledger paths in `completion.reported` and out of `filesModified` and `carried`, so no later reader takes one for the item's work. The orchestrator text (`agents/orchestrator/agent.md:66`) says the accept leaves them out, so a session does not strip them by hand.
3. **The refusal tells the truth.** Once point 1 holds, the line `review that item first, its verify-item names the file` is reached only for a path the peer's own verify-item lists as `outside`. A test pins that pairing: for every path `checkPeerChange` refuses at `:191-194`, the peer's own `verify-item` names it.
4. **The refusal names the calls that clear it (added 2026-12-09).** A review does not clear a code path the peer claimed outside its ownership, and once the peer is integrated nothing the line names does. The line at `:191-194` prints, for a path a grant can take, the three calls that move it into the peer's ownership: `dispatch-log <intent> --item <peer> --no-builder` (row 0cp's form, or `--tier` and `--agent` until 0cp is built), `grant <dispatch_id> --path <file>`, and `accept-dispatch <dispatch_id> --changed-paths '[]'`, then the refused verify-item again. "Review that item first" stays only while the peer has no recorded review. Pinned by the second test of the 2026-12-09 meeting, which asserts that the printed calls, run as printed with `printedCalls` from `S/run-attribution-fixture.cjs`, end in an exit 0. Row 0by's point 5, once built, stops a journey item like item 3 at `integrate --item` on its failed proof. An item with no journey file still lands on one, so this point is needed either way. Added 2026-12-15: the line names the attempt whose accept took the path (`run.member.dispatchId`, there `c40ee3a6`) beside the lineage's current record that the grant route supersedes, as row 0cp's point 2 does for the overlap line, and every path the walk would refuse on the same ground, not only the first. The first case of the 2026-12-15 meeting pins it, its match extended to the attempt's id; its third case pins the calls beside an open disjoint dispatch.

**Order and neighbours.**

- Row 0cp gives the `--no-builder` form point 4 prints, and changes the other refusal of `checkPeerChange`. The two are one work item, after rows 0cn and 0aw.
- Point 2 changes `acceptDispatch`, as rows 0av (point 1) and 0cz (point 2) do.
- Once row 0cz's point 2 stands, an accept refuses a reported code path outside the ownership. The second and third script here make their damage that way, so they take that accept past the door with the fixture's `acceptedPast` (row 0av). Points 3 and 4 stay needed for the records signed before it.
- The calls of point 4 are built in `S/run-call.cjs`, the only file that may hold one (`src/__tests__/unit/inferno/printed-calls.test.ts`).

**What still reads a ledger path.** The runner's single writer guards `state.yaml`, and the intent review reads the whole diff. No item's proof has read one before this row either.

Pinned by the two tests above, added to `S/run-peers-after.test.cjs` beside `a sibling that ran between two attempts still answers for a change outside its own ownership`, whose refusal of a code path stays. The accept test in `S/run-dispatch.test.cjs` reports a spec path and asserts it is in `reported` and absent from `filesModified`.

## Until it is built

The host keeps every `.specs-inferno/` path out of `accept-dispatch --changed-paths`. The spec edit stays in the item's commit, and the item's own verify-item and every later one read it as no item's change (the second test). A refusal on a record already signed takes `verify-item --since <the fix's baseline>`. When that correction used a grant and a minor-only settle needs `passed: true`, the spec is committed alone with the granted paths added before the `--since` run (row 0cv's line). A delta review, the record, `integrate --item`, the intent review, the gate and ship read no item proof's `passed`.

A code path that a peer claimed outside its ownership (2026-12-09) takes no `--since`. With no dispatch of the peer item open, the session runs a `dispatch-log` of the peer item that no builder takes, `grant <that dispatch_id> --path <file>` for each path the refusal names, and `accept-dispatch <that dispatch_id> --changed-paths '[]'`, and then the refused item's plain verify-item, which keeps attribution and the fold's excuse. Since the line names only the first such path, the session first lists every path of the peer's accepted attempts outside the peer's current ownership and grants each in the one dispatch. A builder of another item may run meanwhile when its frozen set is disjoint from the peer's; the door refuses the `dispatch-log` otherwise (2026-12-15). Waiting for the peer's review never clears it.
