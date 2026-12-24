# Handoff: verify-item runs in any tree of the repository and writes the one proof file the intent's tree reads, while it takes the item's grants from the dispatch folder of the tree it runs in, so a run in a copy walks every check and leaves a proof the intent's tree reads stale at the same commit

Row 0dn. Met on the first host on 2026-12-17 on Delta, by the session of `real-app-tests-wait-on-one-readiness-contract-and-live-on-the-cheapest-layer`, on the build installed there, `915c1677`. The tip holds the same `src/`.

## What is wrong

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

1. **The proof is the repository's, and the claims are the tree's.** `proofPath` (`S/run-item-proof.cjs:93-95`) files an item's proof at `<cache>/item-proofs/<intent>/<item>.json`, and `cacheDir` (`S/run-lib.cjs:370-373`) names the cache by the primary checkout's folder. So every tree of the repository on a machine writes and reads the same file. The paths a dispatch of the item claimed or was granted come from the tree's own dispatch folder: `dispatchClaims` (`S/run-review-span.cjs:65-79`) reads `dispatch.currentRecords(tree)`, under `dispatchDirectory` (`S/run-snapshot.cjs:62-64`), the hash of the tree's real path. verify-item adds those claims to the proof's `diff.paths` (`S/run-item-proof.cjs:431-434`), and `proofAtHead` adds them to the files it compares (`:152-158`). A tree that did not dispatch the item has none, so its proof leaves the grants out. The intent's tree has them. It finds a granted path changed since the proof's `from` that the proof does not list, and reads the proof `stale` (`:157`), at the same commit.
2. **Nothing stops the run.** In a second tree the plain call refuses with `DISPATCH_PROOF` and offers `--since` "if the record left the cache" (`S/run-attribute.cjs:182-183`). The record never left: it stands in the intent's tree on the same machine, and the line does not name that tree. Under `--since`, verify-item skips attribution (`S/run-item-proof.cjs:366`), runs every check and the real-app prove, and writes over the intent's proof (`:449-450`). The runner knows the intent's tree: `worktreeFor` (`S/run-worktrees.cjs:33-37`) finds it by its `inferno-intent/<intent>-<stamp>` branch.

## Evidence

- **The session's line**, Delta outbox line 1004, #58, 2026-12-17T16:11:19Z, verbatim: "WASTE about 1.8 hours of lane lost: verify-item run in a review copy writes a proof the intent tree reads stale, because dispatch claims are read from the dispatch directory keyed by the tree's own path; fix: verify-item runs only in the intent tree (s2-verify6 now does), and I keep that as a standing rule."
- **Why a copy.** At 14:18:15Z the session wrote: "The batch proof went stale with the S2a and S2b commits, so S2a's review waits on a new verify-item; I run it in a separate copy so the tree stays writable." The copy is a detached linked worktree beside the intent's tree, `<intent tree>-s2a-verify`.
- **The run in the copy**, read in its log on Delta. `s2-verify5` started at 15:19:56Z on `efd68316e`: `verify-item --items <five items> --since fa028c352 --tree <copy> --config <copy>/.cache/gate-config.yaml`. It printed `PASS 2900s real_app.prove ... over 36 journey files` and an `outside` line, exited 2 after 2904 s, and wrote `proof <cache>/item-proofs/<intent>/rtc-the-contract-says-what-ready-proves.json`.
- **The intent's tree reads it stale.** At 16:08:45Z, `review --item rtc-the-contract-says-what-ready-proves` in the intent's tree exited 3: "verify-item owed for rtc-the-contract-says-what-ready-proves before its review: its proof ... was taken over an older state of its paths, so no reviewer may read it". The intent's branch made no commit between `efd68316e` (15:19:26Z) and 16:12Z, so both trees stood at the same commit.
- **The same call in the intent's tree.** `s2-verify6` started at 16:11:08Z with the same arguments and `--tree <intent tree>`. It printed `PASS 2610s real_app.prove ... over 42 journey files` and the same `outside` line, and exited 2 after 2621 s. The six journey files more are the reach of the grants that the intent's dispatch folder holds and the copy's does not.
- **What it cost.** The copy's verdict was the intent's tree's verdict too: both runs print the `outside` of `--since` (row 0bm, point 3). The intent's tree could not read it, so the session walked it again: 2621 s of its lane, about 0.7 h. The session counts 1.8 h, with a first run in the copy (`s2-verify4`, 14:18:21Z on `f1c66fe69`) that it stopped at 15:19:33Z to take a newer head. That stop was not this defect.
- **Reproduced** on Alpha on 2026-12-21 at 08:15Z, against the installed `S/` at `915c1677`, on the fixture of `S/run-fixture.cjs`. The three tests below pass there and pin the defect. The intent's tree proves current with its grant in the proof. A detached second tree at the same commit gets the `--since` door from a refusal that does not name the intent's tree. `--since` there runs the check and writes the intent's one proof file without the grant, and the intent's tree reads it `stale`. Run with `FLOW_SCRIPTS=<flow tree>/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts node --test`.

```js
'use strict';
// Reproduction of row 0dn. FLOW_SCRIPTS names the flow's orchestrate/scripts folder to run against.
// verify-item in a second tree of the repo reads the item's grants from that tree's dispatch folder and writes
// the one proof file the intent's tree reads, so the intent's tree reads it stale at the same commit.
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const S = process.env.FLOW_SCRIPTS;
const { git, repo, run, opened, write } = require(path.join(S, 'run-fixture.cjs'));
const { proofAtHead, proofPath } = require(path.join(S, 'run-item-proof.cjs'));

function dispatchedAndGranted() {
  const fixture = repo();
  const { tree } = opened(fixture);
  process.env.XDG_CACHE_HOME = fixture.cache;
  const baseline = git(tree, ['rev-parse', 'HEAD']).trim();
  const log = run(fixture, ['dispatch-log', 'alpha', '--item', 'a-one', '--tier', 'strong', '--agent', 'specsmd-inferno-builder',
    '--dispatch-id', 'd-1', '--tree', tree], { cwd: tree });
  assert.equal(log.code, 0, log.out + log.err);
  write(tree, 'src/a.ts', 'export const a = 2;\n');
  write(tree, 'src/a-split.ts', 'export const split = 1;\n');
  const grant = run(fixture, ['grant', 'd-1', '--path', 'src/a-split.ts', '--tree', tree], { cwd: tree });
  assert.equal(grant.code, 0, grant.out + grant.err);
  const accept = run(fixture, ['accept-dispatch', 'd-1', '--changed-paths', '["src/a.ts","src/a-split.ts"]', '--tree', tree], { cwd: tree });
  assert.equal(accept.code, 0, accept.out + accept.err);
  git(tree, ['add', '-A']);
  git(tree, ['commit', '-qm', 'the work of a-one']);
  const copy = path.join(fixture.dir, 'copy');
  git(tree, ['worktree', 'add', '-q', '--detach', copy, 'HEAD']);
  return { fixture, tree, copy, baseline };
}

test('in the intent tree the item proves current, its grant inside the proof', () => {
  const { fixture, tree } = dispatchedAndGranted();
  const own = run(fixture, ['verify-item', 'a-one', '--tree', tree], { cwd: tree });
  assert.equal(own.code, 0, own.out + own.err);
  const read = proofAtHead(tree, 'alpha', 'a-one');
  assert.equal(read.state, 'current');
  assert.deepEqual(read.paths, ['src/a-split.ts', 'src/a.ts']);
});

test('in a detached copy at the same commit, the refusal offers --since though the record stands in the intent tree', () => {
  const { fixture, tree, copy } = dispatchedAndGranted();
  const plain = run(fixture, ['verify-item', 'a-one', '--tree', copy], { cwd: copy });
  assert.equal(plain.code, 2, plain.out + plain.err);
  assert.match(plain.out + plain.err, /has no record of it: pass the --tree its dispatch-log used, or name a baseline with --since/);
  assert.doesNotMatch(plain.out + plain.err, new RegExp(tree.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
});

test('verify-item --since in the copy runs its check and leaves a proof the intent tree reads stale at the same commit', () => {
  const { fixture, tree, copy, baseline } = dispatchedAndGranted();
  const own = run(fixture, ['verify-item', 'a-one', '--since', baseline, '--tree', tree], { cwd: tree });
  assert.equal(own.code, 2, own.out + own.err);
  const before = proofAtHead(tree, 'alpha', 'a-one');
  assert.equal(before.state, 'current');
  assert.equal(git(copy, ['rev-parse', 'HEAD']).trim(), git(tree, ['rev-parse', 'HEAD']).trim());
  const there = run(fixture, ['verify-item', 'a-one', '--since', baseline, '--tree', copy], { cwd: copy });
  assert.equal(there.code, 2, there.out + there.err);
  assert.match(there.out, /^PASS \d+s test -f src\/a\.ts$/m, 'the check ran in the copy');
  assert.ok(there.out.split('\n').includes(`proof ${proofPath(tree, 'alpha', 'a-one')}`), 'the copy wrote the intent tree\'s one proof file');
  const proof = JSON.parse(fs.readFileSync(proofPath(tree, 'alpha', 'a-one'), 'utf8'));
  assert.deepEqual(proof.diff.paths, ['src/a.ts']);
  assert.equal(proofAtHead(tree, 'alpha', 'a-one').state, 'stale');
});
```

## How to fix

1. **verify-item refuses in a tree that is not its intent's, before it reads or runs anything.** In `verifyItem` (`S/run-item-proof.cjs:348`), after `treeOf(options)`, look up the tree of each reviewed item's intent. `worktreeFor` (`S/run-worktrees.cjs:33-37`) is not exact enough to refuse on: it takes any branch that starts with `inferno-intent/<intent>-`, so with a tree of an intent `alpha-two` alone it returns that tree for `alpha` (run on Alpha, 2026-12-24). The helper takes the entry of `worktreeEntries` whose `intentOf(branch)` equals the intent, which reads the stamp too. When that names a tree whose real path is not this tree's, refuse with exit 2 and a new code `INTENT_TREE`: "verify-item <items>: <intent>'s tree is <path> (<branch>), which holds its dispatch records and the proof its review reads; a proof taken in <this tree> leaves the grants out and reads stale there. Run it with --tree <path>". `--since` does not lift it. Where no tree holds the intent's branch, as on a host that builds in its primary checkout or on a machine where a moved run branch has no tree yet, nothing changes. The `DISPATCH_PROOF` line at `S/run-attribute.cjs:182` and its `--since` door are then reached only where they hold (row 0bm).
2. **The same check before a record is written.** `dispatch-log`, `grant` and `accept-dispatch` write into the dispatch folder of the tree they run in, and a record written in a second tree is one the intent's tree never reads. Not met on the host. One helper beside `worktreeFor`, in `S/run-worktrees.cjs`, serves all four calls. That file loads `run-lib.cjs` and `state-store.cjs` alone, so none of the callers gets a require cycle. `worktreeFor` keeps its other callers as they are.
3. **The tests.** A new `S/run-item-proof-tree.test.cjs` on `S/run-fixture.cjs`, from the reproduction above. The first case stands. The second and third turn round: in the detached second tree, `verify-item a-one` and `verify-item a-one --since <baseline>` exit 2 with `INTENT_TREE`, the line names the intent's tree, no check ran (no `PASS` line), and the proof file holds the bytes it held. A fourth case pins what stays: in `S/run-attribution-fixture.cjs`, whose tree is on the branch `intent` and on no `inferno-intent/` branch, verify-item runs as today. For point 2, `dispatch-log` in the second tree exits 2 with `INTENT_TREE` and writes no record and no log line.

**Neighbours.**

- Row 0bw adds a proof tree beside the intent's tree and runs `real_app.prove` there. verify-item itself is still called in the live tree, so this refusal stands. When a step of 0bw calls verify-item with the proof tree as `--tree`, the refusal has to take that tree as the intent's own.
- Row 0bm's carry writes records into the tree of the new machine. That tree is on the run branch, so nothing here refuses it.
- Row 0dk keeps commits out of a tree while it is proven. It is why the session made the copy.

## Until it is built

Run verify-item only in the intent's own tree, with `--tree <intent tree>`, never in a review or build copy. Land nothing in that tree while it walks (row 0dk). Builders keep working in their own copies, and their work comes in after the run.
