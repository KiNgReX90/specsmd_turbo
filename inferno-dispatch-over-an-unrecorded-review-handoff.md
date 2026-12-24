# Handoff: dispatch-log takes a builder for an item whose printed review nobody recorded, and for one the ladder sent to the oracle or the user, so the ladder counts no miss and stops nothing

Row 0dq. Met on the first host from 2026-12-16 to 2026-12-22 by the Delta session of `real-app-tests-wait-on-one-readiness-contract-and-live-on-the-cheapest-layer`, on three items, on the build at `915c1677`, whose `src/` the tip `4ad48140` holds unchanged. Found by the host's flow evaluation of 2026-12-22. Read on Delta in the run's git history, its dispatch log, its lens notes and its transcript, all read only. Reproduced on Alpha the same day with the script at the end.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of the tip. Host paths are under `/home/ruben/.local/share/skoft-agents/Skoft_CRA/` on Alpha.

## What is wrong

1. **Only a record counts a miss.** The ladder reads `review`, `review_misses` and `review_weight` from the ledger (`nextActor`, `S/run-review-ladder.cjs:90-102`), and `review --item` writes them when it records the lens files. A round nobody records leaves the ledger as it was. A finding that repeats then never goes to the oracle, and a fourth miss never reaches the user.
2. **`dispatch-log` does not look.** Before it writes its record it refuses missing arguments (`S/run-intents.cjs:347-349`), an overlap with an open dispatch (`:355`) and a rule file it cannot read (`:357`). It reads neither the item's lens note nor its ledger entry, and it takes the tier and the agent the caller names. A builder goes out over an open round and no line says so.
3. **The flow already knows that a round is open.** Each `review --item` that prints a dispatch notes its range (`noteDispatched`, `S/run-review-quality.cjs:157-162`, called at `S/run-review.cjs:117`), and the record drops the ranges (`:254`). So `notedRanges` (`S/run-review-quality.cjs:169-172`) holds a range exactly while a printed round waits for its record.
4. **A recorded round is not held either.** With `review_weight: repeat` on record `frontier` prints `next oracle`, and at four misses it prints the item as blocked. `dispatch-log` takes a strong builder in both cases, since `isBlocked` is read by `frontier` alone (`S/run-frontier.cjs:172`).
5. **The text names the record and not its place.** `agents/orchestrator/agent.md:75` says that the `then` line records both files. No line says that no finding goes to a builder before that. The rule that a repeated finding goes to the oracle stands in the `next` line alone, which only a record prints.

## Evidence

**Three items, 25 rounds nobody recorded.** The intent's branch on Delta, read on 2026-12-22 between 14:50Z and 15:31Z. Times UTC.

| Item | First print | First builder over an open round | First record | Contract rounds before it |
| --- | --- | --- | --- | --- |
| `rtc-the-contract-says-what-ready-proves` | 12-16 21:28:41 | 12-16 22:33:51 | `27eab38a9`, 12-22 07:11:10, fix | 6 |
| `rtc-a-changed-test-is-shown-able-to-fail` | 12-16 09:04:07 | 12-16 10:21:06 | `562b56fda`, 12-22 07:00:54, clean | 7 |
| `rtc-a-verdict-is-checked-not-said` | 12-16 14:32:47 | 12-16 16:02:10 | `42154601d`, 12-22 07:10:49, clean | 12 |

- 33 `dispatch-log` calls sent a builder to one or more of the three while its printed round had no record, 51 item lines. Each ended with exit 0.
- At 14:50Z on 2026-12-22 the ledger held 1, 1 and 0 misses for the three.
- `repeat: true` stood in both files of the second item on 12-16 at 14:34Z, and in both files of the third at 16:01Z. The warm builder got both. The first oracle for the second item was asked on 12-17 after 14:12Z, when the session had read the ladder in one of the flow's tests. The third went on as "one obvious fix", and its oracle came three hours later (`tech-lead/flow-eval-20261222/findings/repeats.md`, "The step").
- The order to record a round "before any finding goes to the builder" stood in that session's brief, which it read on 12-15 at 14:21Z. It followed it for the items of that day and not for these three. So one more line of text does not hold this.
- The reviewers were told to write their files outside the tree, in `~/.cache/specsmd-inferno/Skoft_CRA/readiness-briefs/reviews/`. A check that reads the review file in the tree would have found none of the 25 rounds. The lens note held every print.

**What it cost.** 45 of the host's 79 repeated send-backs in the week to 2026-12-22 14:45Z fell on these three items, 678 of 880 USD at API prices. The evaluation played the ladder back over them. An oracle at the first repeat ends 26 repeats, 454 USD and 53 agent hours, when it closes the set as the later oracles did. The stop at the fourth miss alone ends 17 repeats, 303 USD and 36 hours. Both are expectations.

**Where rounds were recorded the ladder worked.** Three items of other intents, on 12-14, 12-15 and 12-22, had an oracle at the first repeat and were clean one round later (the same finding).

**Across the host.** All builder dispatches on Delta since 2026-12-01, counted at 15:31Z with `inferno-manager/unrecorded-20261222/rows.py`: 517 item lines.

| The item's last commit at the dispatch | Item lines |
| --- | --- |
| First build | 158 |
| Read by a recorded review | 203 |
| No record, and no review printed since the last one | 92 |
| No record, and a review printed | 64, in 46 calls |

- The 92 are ordinary corrections before a review, after an integrate red or a verify-item. A refusal on "the last commit has no recorded review", the evaluation's first form, would refuse all of them.
- Of the 64, 51 are the three items above. The other 13 lie on 10 items. In 7 the words sent with the dispatch name a reviewer's finding, so they are this defect. One was sent for a grant and one for a probe the host's test manager asked for. Four were not judged.

**Reproduced.** The script at the end passes on the tip on Alpha at 2026-12-22 15:07:52Z, 4 of 4, and that is the defect. Three rounds that say fix leave 2, 4 and 6 noted ranges, three builder dispatches with exit 0, and no review and no miss in the ledger. A fix file that stands in the tree unrecorded changes nothing. A recorded repeat and a recorded fourth miss are dispatched to a strong builder.

## How to fix

1. **Refuse a builder over an open round.** `dispatch-log` refuses while `notedRanges` holds a range for one of its items. The refusal names the item, the range and the `review --item` call that records it. An oracle ask returns before this check, so it always passes.
2. **Refuse a builder the ladder did not name.** It refuses while `nextActor` says `user`, and while it says `oracle` and the log holds no oracle ask for the item since `reviewed_at`.
3. **One way out, on record.** `--why "<the red and its log, the grant, or the user's answer>"` sends the builder out all the same, and the log line keeps the words. The host's dispatches above need it: a red beside a running review, a grant that only verifies again, a probe, and the user's answer after the fourth miss. `--cause` is the gate's (`causeUsage`, `S/run-gate-rerun.cjs:65-73`). `S/run.cjs` names the option in the usage of `dispatch-log`.
4. **The whole chain counts.** `scope` (`S/run-intents.cjs:353`) already widens a correction of one item to the chain its record covers, and the builder owns all those files. So an open round of any item of the chain refuses the dispatch.
5. **The text says when.** `agents/orchestrator/agent.md:75` and the Codex procedure's step 3 get two sentences: "Record a round before one of its findings goes to a builder. A finding marked `repeat: true` goes to the oracle, also when its fix looks obvious." The Claude orchestrator has room for them (3136 of 3385 words at `1eb4a145`). The Codex one has 4 words free (3402 of 3406), so its step 3 gives up about as many words in the same commit.

**Tried on an export of the tip**, on Alpha on 2026-12-22 between 15:20Z and 15:36Z. The new test was red in 4 of its first 5 cases before the change and is green in all 6 with it. 45 test files that dispatch, about 502 tests, gave 6 reds, all in fixtures. `S/run-dispatch.test.cjs` and `S/run-standards.test.cjs` write a ledger without their intent, which `findIntent` refuses, and now name it. `S/run-review-gone-paths.test.cjs` builds twice over one print and now passes `--why`. The three lines:

- `S/run-dispatch.test.cjs:29`: `'intents: []\n'` becomes `'intents:\n  - id: demo\n    status: in_progress\n'`.
- `S/run-standards.test.cjs:165`: the same change, with `id: shop`.
- `S/run-review-gone-paths.test.cjs:46`: `f.start('--item', 'a')` becomes `f.start('--item', 'a', '--why', 'the case builds again before the record')`.

Tried again on 2026-12-24 on an export of `1eb4a145`, with the module as it stands below: the new test is green in all 6, and the script at the end fails in all 4 as it should. The usage text and the two sentences of point 5 were not written in the trial.

The new module, `S/run-dispatch-round.cjs`:

```js
'use strict';

/**
 * The review ladder held at dispatch-log. A builder dispatch is refused while a review of one of
 * its items is printed and not recorded, since the ladder counts recorded rounds alone, and while
 * the ladder's next actor for the item is the oracle or the user. `--why` sends the builder out
 * all the same and stays in the log line: a red beside a running review, a grant that only
 * verifies again, or the user's answer.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { itemRecordCall } = require('./run-call.cjs');

const { RunError } = lib;
const WHY = 'pass --why "<the red and its log, the grant, or the user\'s answer>" when this builder goes out all the same';

/** Whether the intent's log holds an oracle ask about `item` since `at`, the moment its review was recorded. */
function askedSince(root, intentId, item, at) {
  const log = path.join(lib.cacheDir(root), 'dispatch', `${intentId}.log`);
  const lines = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split('\n') : [];
  return lines.map((line) => line.split('\t')).some(([time, , id, tier]) => id === item && tier === 'oracle' && Date.parse(time) > Date.parse(at));
}

function refuseRound(root, tree, intentId, items, { why, config: selected } = {}) {
  if (typeof why === 'string' && why.trim() !== '') return;
  // Required here, not at the top: run-review loads run-frontier, which run-intents loads.
  const { nextActor, nextLine } = require('./run-review.cjs');
  const { dispatchedLenses, notedRanges } = require('./run-review-quality.cjs');
  const intent = lib.findIntent(lib.readLedger(tree), intentId);
  // Without the host's config the next line names the Claude agent on a Codex host.
  const config = lib.readConfig(tree, selected);
  for (const id of items) {
    const noted = notedRanges(tree, intentId, id);
    if (noted.length > 0) {
      const record = itemRecordCall(tree, id, null, dispatchedLenses(tree, intentId, id).includes('quality'));
      throw new RunError(`refusing a builder for ${id}: its review was printed over ${noted[noted.length - 1].printed} and no record holds that round, ` +
        `so the ladder has not counted it. Run ${record} and follow the next line it prints; ${WHY}`, 'REVIEW_UNRECORDED');
    }
    const item = intent && intent.items.find((other) => other.id === id);
    const { actor } = item ? nextActor(item, config) : {};
    if (actor === 'user' || (actor === 'oracle' && !askedSince(root, intentId, id, item.reviewed_at))) {
      throw new RunError(`refusing a builder for ${id}: ${nextLine(id, item, config)}; ${WHY}`, 'LADDER');
    }
  }
}

module.exports = { refuseRound };
```

Its call and the log line:

```diff
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-intents.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-intents.cjs
@@ -28,6 +28,7 @@
 const { dispatchOracle, isOracleDispatch } = require('./run-oracle-route.cjs');
 const { shippedOwed } = require('./run-after-ship.cjs');
 const { refuseOverlap, scope } = require('./run-dispatch-overlap.cjs');
+const { refuseRound } = require('./run-dispatch-round.cjs');
 
 /** An in_progress intent counts as abandoned after this long with no process, edit or commit in its worktree. */
 const DEFAULT_IDLE_MINUTES = 60;
@@ -352,6 +353,7 @@
   // A correction of one item of a chain is logged for the whole chain its current record covers.
   const { items, takenIn, editable } = scope(tree, intentId, requested);
   // Read before anything is written: a refused dispatch leaves no record, no log line and no baseline.
+  refuseRound(root, tree, intentId, items, { why: options.why, config: options.config });
   refuseOverlap(tree, intentId, items, editable);
   // The project's rule files that apply to these paths, read before the record so a bad block refuses the dispatch.
   const standards = standardsFor(tree, editable, { config: options.config }).map((file) => `standards ${file}`);
@@ -364,7 +366,8 @@
   const log = path.join(lib.cacheDir(root), 'dispatch', `${intentId}.log`);
   const batch = options.batch || (items.length > 1 ? items.join(',') : '');
   // The seventh field, the dispatch id, tells this runner's line from the six of the runner before signed records.
-  const lines = items.map((id) => [new Date().toISOString(), intentId, id, options.tier, options.agent, batch, record.dispatchId].join('\t'));
+  const lines = items.map((id) => [new Date().toISOString(), intentId, id, options.tier, options.agent, batch, record.dispatchId,
+    ...(options.why ? [`why=${String(options.why).replace(/\s+/g, ' ').trim()}`] : [])].join('\t'));
   fs.mkdirSync(path.dirname(log), { recursive: true });
   fs.appendFileSync(log, `${lines.join('\n')}\n`, 'utf8');
   const taken = takenIn.map((entry) => `took in ${entry.item}: its current dispatch ${entry.dispatch_id} covers it, so this dispatch owns its files too`);
```

The test, `S/run-dispatch-round.test.cjs`:

```js
'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');

const { git, write } = require('./review-fixture.cjs');
const { fixture } = require('./run-attribution-fixture.cjs');
const { QCLEAN, QUALITY, REVIEW, contractFix, host, ledger, shown } = require('./run-review-quality-fixture.cjs');

const logged = (h, tier = 'strong', extra = []) => h.at(['dispatch-log', 'alpha', '--item', 'a-one', '--tier', tier, '--agent', 'specsmd-inferno-builder', ...extra]);
const round = (h, contract) => {
  assert.equal(h.review().code, 3);
  write(h.tree, REVIEW, contract);
  write(h.tree, QUALITY, QCLEAN);
};

test('a builder dispatch over a printed review that no record holds is refused, and the record lifts it', () => {
  const h = host();
  assert.equal(logged(h).code, 0, 'no review printed yet');
  round(h, contractFix('major'));
  const refused = logged(h);
  assert.equal(refused.code, 2, shown(refused));
  assert.match(shown(refused), /REVIEW_UNRECORDED/);
  assert.match(shown(refused), /review --item a-one --reviewer <agent-id>/);
  assert.equal(h.review().code, 2, 'the fix is recorded');
  assert.equal(logged(h).code, 0, 'the record lifts it');
});

test('a red beside the printed review goes out under --why, which the log line keeps', () => {
  const h = host();
  round(h, contractFix('major'));
  const sent = logged(h, 'strong', ['--why', 'integrate red, .cache/integrate.log', '--json']);
  assert.equal(sent.code, 0, shown(sent));
  assert.match(JSON.parse(sent.out).line, /\twhy=integrate red, \.cache\/integrate\.log$/);
});

test('an oracle ask passes over a printed review', () => {
  const h = host();
  round(h, contractFix('major'));
  const asked = h.at(['dispatch-log', 'alpha', '--item', 'a-one', '--tier', 'oracle', '--impact', 'low: one item', '--complexity', 'low: one reading']);
  assert.equal(asked.code, 0, shown(asked));
});

for (const [misses, weight, word] of [[1, 'repeat', 'oracle'], [4, 'serious', 'user']]) {
  test(`a recorded round whose next is the ${word} refuses a builder`, () => {
    const h = host();
    const file = '.specs-inferno/state.yaml';
    write(h.tree, file, ledger(h.tree).replace('        status: pending\n', '        status: pending\n        review: fix\n' +
      `        review_hash: ${'0'.repeat(64)}\n        review_commit: ${git(h.tree, ['rev-parse', 'HEAD'])}\n        review_tier: strong\n        review_misses: ${misses}\n` +
      `        review_weight: ${weight}\n        reviewed_at: 2026-10-01T00:00:00Z\n`));
    git(h.tree, ['commit', '-qam', 'the ledger as the record leaves it']);
    const refused = logged(h);
    assert.equal(refused.code, 2, shown(refused));
    assert.match(shown(refused), new RegExp(`next ${word}`));
    if (word !== 'oracle') return;
    const asked = h.at(['dispatch-log', 'alpha', '--item', 'a-one', '--tier', 'oracle', '--impact', 'low: one item', '--complexity', 'high earlier: a finding repeats']);
    assert.equal(asked.code, 0, shown(asked));
    assert.equal(logged(h).code, 0, 'the oracle was asked since the record');
  });
}

test('a correction of one item of a chain is refused while the review of another is printed and not recorded', (t) => {
  const f = fixture(t, { a: { editable: ['a.cjs'], check: 'node -e "0"' }, b: { editable: ['b.cjs'], check: 'node -e "0"' } });
  const chain = f.start('--items', 'a,b');
  for (const file of ['a.cjs', 'b.cjs']) f.write(file, 'module.exports = 2;\n');
  f.accepted(chain, ['a.cjs', 'b.cjs']);
  assert.equal(f.verify('--items', 'a,b').code, 0);
  f.land('a.cjs', 'b.cjs');
  const printed = f.human('review', '--item', 'b', '--tree', f.root);
  assert.equal(printed.code, 3, printed.out);
  const send = (...extra) => f.human('dispatch-log', 'alpha', '--item', 'a', '--tier', 'strong', '--agent', 'builder', '--tree', f.root, ...extra);
  const refused = send();
  assert.equal(refused.code, 2, refused.out);
  assert.match(refused.out, /refusing a builder for b: its review was printed/);
  assert.equal(send('--why', 'integrate red on a, b still in review').code, 0);
});
```

## What it meets

- **Row 0cu** adds two refusals at the same place. This one comes first, since a probe for a builder that may not go out is wasted.
- **Row 0by** and the host's hand-sent rounds: a review sent by hand prints no dispatch, so no range is noted and point 1 refuses nothing. Point 2 still holds once that round is recorded.
- **Row 0au** sends a finding to its builder after a fix record and before any new print. The record has dropped the ranges by then, so nothing is refused.
- **Row 0bh** gets rarer, since one record then stands between two builders. Its fix stays owed for a print that is repeated before the record.
- **Row 0cs** changes how a second ask is logged. Any `oracle` line for the item after `reviewed_at` counts as asked here.

## Which part is the flow and which the host

The refusals and the two sentences are the flow's. The host's session kept its review files outside the tree and left its rounds unrecorded, and that part was the host's. Its brief templates say it in a line of their own since 2026-12-22.

## Until it is built

Every round is recorded with `review --item` before one of its findings goes to a builder. Both review files stand at the path the dispatch prints, never outside the tree. The first finding marked `repeat: true` goes to the oracle before any fix, also when the fix looks obvious. A red of integrate or of a lane may go to the builder beside a running review.

## The script

Copy it to `S/` as `repro-unrecorded-round.test.cjs` and run `node --test repro-unrecorded-round.test.cjs` there. Today it passes. Once the fix holds, its three groups fail at the exit code of `dispatch-log`, and the test above replaces it.

```js
'use strict';

// Reproduction for the handoff: dispatch-log takes a builder dispatch of an item whose review was
// printed and never recorded, and one of an item the ladder sent to the oracle or to the user. It
// reads neither the lens note nor the ledger, so the ladder counts no miss and stops nothing.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { git, write } = require('./review-fixture.cjs');
const { QCLEAN, QUALITY, REVIEW, contractFix, host, ledger, shown } = require('./run-review-quality-fixture.cjs');

const logged = (h, tier = 'strong') => h.at(['dispatch-log', 'alpha', '--item', 'a-one', '--tier', tier, '--agent', `specsmd-inferno-builder${tier === 'strong' ? '' : `-${tier}`}`]);
const notes = (h) => fs.readdirSync(h.fixture.cache, { recursive: true }).filter((file) => /review-lenses.*a-one\.json$/.test(file))
  .map((file) => JSON.parse(fs.readFileSync(path.join(h.fixture.cache, file), 'utf8')).ranges.length);
const commit = (h, body) => {
  write(h.tree, 'src/a.ts', body);
  git(h.tree, ['commit', '-qm', 'a-one corrected', '--', 'src/a.ts']);
};

test('three rounds that say fix, none recorded: every builder dispatch is taken and the ledger holds no miss', () => {
  const h = host();
  for (const round of [1, 2, 3]) {
    assert.equal(h.review().code, 3, 'the round is printed');
    // The reviewers' files, kept outside the tree as the host's session did.
    write(path.dirname(h.tree), `kept/round-${round}.yaml`, contractFix('major').replace('severity: major', 'severity: major\n    repeat: true'));
    const sent = logged(h);
    console.log(`round ${round}: ranges noted ${notes(h)}, dispatch-log exit ${sent.code}: ${sent.out.trim().split('\n').map((line) => line.slice(0, 24)).join(' | ')}`);
    assert.equal(sent.code, 0, shown(sent));
    commit(h, `export const a = ${round + 2};\n`);
  }
  assert.doesNotMatch(ledger(h.tree), /review(_misses|_weight)?:/, 'the ledger holds no review and no miss');
});

test('a review file that says fix stands in the tree unrecorded: the builder dispatch is taken', () => {
  const h = host();
  assert.equal(h.review().code, 3);
  write(h.tree, REVIEW, contractFix('major'));
  write(h.tree, QUALITY, QCLEAN);
  const sent = logged(h);
  console.log('file pending: dispatch-log exit', sent.code);
  assert.equal(sent.code, 0, shown(sent));
  assert.deepEqual(sent.out.trim().split('\n').map((line) => line.split(' ')[0]), ['logged', 'dispatch'], 'and says nothing of the round');
});

for (const [name, misses, weight, actor] of [['a finding repeats, so the ladder says oracle', 1, 'repeat', 'oracle'], ['the fourth miss, so the ladder says user', 4, 'serious', 'user']]) {
  test(`${name}: frontier says so and dispatch-log takes a strong builder all the same`, () => {
    const h = host();
    const head = git(h.tree, ['rev-parse', 'HEAD']);
    const file = '.specs-inferno/state.yaml';
    write(h.tree, file, ledger(h.tree).replace('        status: pending\n', '        status: pending\n        review: fix\n' +
      `        review_hash: ${'0'.repeat(64)}\n        review_commit: ${head}\n        review_tier: strong\n        review_misses: ${misses}\n        review_weight: ${weight}\n`));
    git(h.tree, ['commit', '-qam', 'the ledger as the record leaves it']);
    const frontier = h.at(['frontier', 'alpha']);
    const said = shown(frontier).split('\n').filter((line) => /^(next|blocked) /.test(line)).map((line) => line.slice(0, 90));
    const sent = logged(h);
    console.log(`${actor}: frontier "${said.join('" "')}", dispatch-log exit ${sent.code}`);
    assert.match(said.join('\n'), actor === 'oracle' ? /^next oracle/ : /^blocked a-one|^next user/m);
    assert.equal(sent.code, 0, shown(sent));
  });
}
```
