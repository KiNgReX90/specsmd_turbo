# Handoff: a tree's dispatch records outlive the tree, since no ship, teardown or sweep removes their folder, and each record holds the whole tree twice and is written once more for every item it covers

Row 0dm. Met on the first host on 2026-12-17 by its test manager on Delta, whose flow cache held 5.1 GiB of dispatch records at 07:35Z, on the build at `915c1677` (0.1.85), whose `S/run-dispatch.cjs`, `S/run-snapshot.cjs` and `S/run-ship.cjs` the tip holds byte for byte. Read on Delta and Alpha that morning, and reproduced on Alpha at about 07:43Z on this branch's tip `5f36a086` with the script below.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

## What is wrong

1. **Nothing removes a tree's records.** `dispatch-log` and `accept-dispatch` write every record into `<cache>/dispatch/<sha256 of the tree's realpath>/` (`dispatchDirectory`, `S/run-snapshot.cjs:62-64`), beside the tree's stat index `index.json` and its `sequence`. Ship and teardown both leave through `removeWorktree` (`S/run-ship.cjs:178-196`, called at `:157` and `:262`). It removes the worktree (`:185`), deletes the branch, and runs the host's `verification.ship_cleanup` or names the branch's cache folder (`:189-191`). No line there removes a dispatch folder, and no other line of `S/` does: the only `rmSync` calls on the dispatch side take the sequence lock and its guard (`S/run-snapshot.cjs:164-170`, `:210`, `:215`). The documented host hook names only the branch's cache folder ("without it ship and teardown leave the branch's cache folder and print a line naming it", `agents/orchestrator/config.example.yaml:55`). The dispatch folder is named by a hash of a path that is gone by the time the hook runs, so a host has no contract to remove it by.
2. **Once the tree is gone, nothing can read them.** Every reader finds the folder through `dispatchDirectory(tree)`, which takes `fs.realpathSync(tree)` (`S/run-snapshot.cjs:63`) and throws on a removed tree. That holds for `lineage`, `loadDispatch` and `currentRecords` (`S/run-dispatch.cjs:113`, `:244-264`) and through them for `S/run-attribute.cjs:30`, `:115`, `:145`, `:176`, `S/run-grant.cjs:83`, `:112`, `S/run-dispatch-overlap.cjs:43`, `S/run-mutate-left.cjs:57`, `S/run-review-span.cjs:67` and `S/run-sibling.cjs:62`. Only a new tree at the same path reads them again, and the archive keeps a shipped intent from being claimed again. From the moment its tree goes, the folder is weight only.
3. **Each record is the size of the tree, twice, whatever the builder changed.** A snapshot holds every tracked and untracked path with its sha256 (`captureSnapshot`, `S/run-snapshot.cjs:128-137`). `recordDispatch` stores one as `beforeSnapshot` (`S/run-dispatch.cjs:188`) and `acceptDispatch` adds another as `acceptedSnapshot` (`:240`), so an accepted record costs two listings of the tree. On the first host a dispatch changes a median of 4 of 15,451 paths, and its record is 5.6 MB.
4. **Each item of a record writes the record again.** `saveDispatch` writes the signed record to `<hash of the dispatch id>.json`, and the same bytes again to `current-<hash of intent and item>.json` for every item the record covers (`S/run-dispatch.cjs:72-83`, the list at `:76`). The current file is read for its `dispatchId` and its items (`isCurrent` `:96`, `planned` `:156`, `coveredItems` `:197`, `currentRecords` `:255`), and a pointer holds both.

## Evidence

- **Delta (Debian), 2026-12-17 07:35Z.** `~/.cache/specsmd-inferno/Skoft_CRA/dispatch/` held 5,493,243,087 B in 30 tree folders and 1,093 record files, from 2026-10-24 on. 27 folders belong to trees that no longer stand, all of intents that shipped and sit in the host's archive: 4.3 GiB. Only the three folders of the intents running that morning had a tree, 0.9 GiB together. The root filesystem stood at 131 GiB used against the host's own line of 140 GiB, after its test manager had freed idle files.
- **One folder, read at about 07:40Z** (`7144419b...`, an intent that shipped on 2026-12-08). It holds 61 records, 59 accepted. The newest accepted record is 5,598,833 B: `beforeSnapshot` 2,797,480 B, `acceptedSnapshot` 2,797,480 B and everything else 3,873 B. Each snapshot lists 15,451 paths, and 4 of them changed in that dispatch. Over the folder's 120 snapshots, two consecutive ones differ by a median of 4 paths and at most 430. Its 19 `current-` files are byte for byte copies of their records, 105,773,141 B. gzip takes a record to 1,500,669 B, 27% of it.
- **Growth on Delta in December.** Bytes of record files by the UTC day they were last written, in MB: 129, 284 and 171 on 12-01 to 12-03, 229, 128, 174, 296, 46, 82 and 63 on 12-07 to 12-13, and 286, 523 and 348 on 12-14 to 12-16. That is about 0.16 GiB a day, and 0.51 GiB on the busiest day.
- **Alpha (Ubuntu), the same morning.** The same cache held 4.5 GiB in 69 tree folders from 2026-10-09 on. An Alpha session's cache name (`Skoft_CRA-alpha-host`) held 0.8 GiB more. A second host repository held 0.67 GiB in 42 folders from 2026-09-11 on.
- **The hand prune, Delta 07:44Z.** The host removed the 22 folders of shipped intents whose recorded `tree` no longer stood, that no process held a file in, and that no open handoff here cites: 2,809,524,893 B. It kept the three running intents' folders and the five that the handoffs of rows 0ah, 0av, 0cj and 0cw cite as evidence.

The reproduction, run on Alpha with `FLOW_SCRIPTS=<tip>/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts node --test repro-dispatch-cache.test.cjs`. Both tests pass while the defect stands.

```js
'use strict';
// Reproduction of row 0dm. FLOW_SCRIPTS names the flow's orchestrate/scripts folder to run against.
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const S = process.env.FLOW_SCRIPTS;
const { git, repo, run, opened, closed } = require(path.join(S, 'run-fixture.cjs'));
const dispatch = require(path.join(S, 'run-dispatch.cjs'));

const folderOf = (fixture, tree) => path.join(fixture.cache, 'specsmd-inferno', path.basename(fixture.root), 'dispatch',
  crypto.createHash('sha256').update(fs.realpathSync(tree)).digest('hex'));

test('ship and teardown remove the tree and leave its dispatch folder, unnamed', () => {
  const fixture = repo();
  const { tree, branch } = opened(fixture);
  const log = run(fixture, ['dispatch-log', 'alpha', '--item', 'a-one', '--tier', 'strong', '--agent', 'specsmd-inferno-builder', '--dispatch-id', 'd-1'], { cwd: tree });
  assert.equal(log.code, 0, log.out + log.err);
  const folder = folderOf(fixture, tree);
  assert.ok(fs.existsSync(folder), 'dispatch-log wrote the folder');
  const done = closed(fixture);
  assert.equal(done.tree, tree);
  const accept = run(fixture, ['accept-dispatch', 'd-1', '--changed-paths', '["src/a.ts"]'], { cwd: tree });
  assert.equal(accept.code, 0, accept.out + accept.err);
  const gate = run(fixture, ['gate', '--tree', tree]);
  assert.equal(gate.code, 0, gate.out + gate.err);
  git(fixture.root, ['merge', '-q', '--no-ff', '-m', `Merge branch '${branch}'`, branch]);
  git(fixture.root, ['push', '-q', 'origin', 'main']);
  const down = run(fixture, ['teardown', '--tree', tree]);
  assert.equal(down.code, 0, down.out + down.err);
  assert.equal(fs.existsSync(tree), false, 'the tree is gone');
  console.log(`teardown said: ${down.out.trim().split('\n').join(' | ')}`);
  console.log(`left: ${fs.readdirSync(folder).join(' ')}`);
  assert.equal(fs.existsSync(folder), true, 'the defect: the folder of a removed tree stands');
  assert.doesNotMatch(down.out, /dispatch/, 'the defect: teardown does not name it');
});

function plain(extra) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repro-0dm-'));
  const tree = path.join(dir, 'app'); fs.mkdirSync(tree);
  process.env.XDG_CACHE_HOME = path.join(dir, 'cache');
  const g = (...a) => execFileSync('git', a, { cwd: tree, stdio: ['ignore', 'pipe', 'pipe'] });
  g('init', '-q', '-b', 'main'); g('config', 'user.name', 'F'); g('config', 'user.email', 'f@example.test');
  fs.mkdirSync(path.join(tree, 'src')); fs.writeFileSync(path.join(tree, 'src/a.ts'), 'a');
  if (extra) { fs.mkdirSync(path.join(tree, 'pad')); for (let i = 0; i < extra; i += 1) fs.writeFileSync(path.join(tree, `pad/f${i}.txt`), String(i)); }
  g('add', '-A'); g('commit', '-qm', 'fixture');
  return { dir, tree };
}
function measure(extra) {
  const { dir, tree } = plain(extra);
  dispatch.recordDispatch(tree, { intent: 'a', items: ['one', 'two'], dispatch_id: 'd-1', editable: ['src/a.ts'] });
  fs.writeFileSync(path.join(tree, 'src/a.ts'), 'b');
  dispatch.acceptDispatch(tree, { dispatch_id: 'd-1', changed_paths: ['src/a.ts'] });
  const folder = dispatch.dispatchDirectory(tree);
  const record = fs.readFileSync(dispatch.recordFile(tree, 'd-1'));
  const body = JSON.parse(record);
  const currents = fs.readdirSync(folder).filter((f) => f.startsWith('current-')).map((f) => fs.readFileSync(path.join(folder, f)));
  const all = fs.readdirSync(folder).reduce((sum, f) => sum + fs.statSync(path.join(folder, f)).size, 0);
  fs.rmSync(dir, { recursive: true, force: true });
  return { record: record.length, paths: Object.keys(body.beforeSnapshot.files).length, changed: dispatch.snapshotDelta(body.beforeSnapshot, body.acceptedSnapshot).length, currents, same: currents.every((c) => c.equals(record)), all };
}

test('one changed path costs a record of the whole tree twice, and each item copies it again', () => {
  const small = measure(0);
  const large = measure(3000);
  console.log(`tree of ${small.paths} paths: record ${small.record} B, folder ${small.all} B; tree of ${large.paths} paths: record ${large.record} B, folder ${large.all} B; changed paths ${large.changed}; current copies ${large.currents.length}, byte-identical ${large.same}`);
  assert.equal(large.changed, 1);
  assert.ok(large.record - small.record > 3000 * 2 * 60, 'the record grows with the tree, not with the change');
  assert.equal(large.currents.length, 2);
  assert.equal(large.same, true, 'each current file is a full copy of the record');
});
```

```
teardown said: left <tmp>/cache/specsmd-inferno/app/inferno-intent/alpha-20261217T074330Z: set verification.ship_cleanup to remove it | removed <tmp>/app-inferno-alpha | deleted inferno-intent/alpha-20261217T074330Z
left: 0741a320e613baac937e2644e8e96a2832166a3eb222ade3abbfa21a8cff1035.json current-da78e63eaf75e9e261576b99b16e6a926fc80ceb24610262fb4c57b14c8221c2.json index.json sequence
tree of 1 paths: record 973 B, folder 2923 B; tree of 3001 paths: record 748753 B, folder 2246263 B; changed paths 1; current copies 2, byte-identical true
✔ ship and teardown remove the tree and leave its dispatch folder, unnamed
✔ one changed path costs a record of the whole tree twice, and each item copies it again
```

## Hours

None in hours. The cost is disk: about 0.16 GiB a day on the first host's busiest machine, all of it kept for good, so its line is met by a date the build rate sets (expectation). On 2026-12-17 its test manager and its flow manager freed Delta by hand.

## How to fix

1. **Ship and teardown remove the tree's dispatch folder.** `removeWorktree` (`S/run-ship.cjs:178-196`) takes `dispatchDirectory(tree)` before `git worktree remove` (`:185`), since the realpath is gone after it. It removes that folder once the branch is deleted, before the host's cleanup runs, and names it in one line of its output, as it names the branch folder. It keeps `dispatch/<intent>.log`, a few KB that `S/run-intents.cjs:364`, `S/run-manifest-paths.cjs:96`, `S/state-defer-work.cjs:31`, `S/run-oracle-route.cjs:143` and `S/run-attribute.cjs:153` read by the intent's name. Row 0bm's carry, once built, is how records leave with a tree that moves, since it reads them before the old tree goes.
2. **A sweep takes what no ship removed.** A tree removed by hand, by a crash or by a move leaves its folder too. At `worktree`, the runner reads the first record of each folder in `<cache>/dispatch/`. It removes a folder whose `tree` no longer stands and whose `assignment.intent` is no open intent in the ledger, and prints one line for each. A folder whose tree stands, or whose intent is still open on any machine, stays.
3. **A current file is a signed pointer.** `saveDispatch` writes the record once, and each `current-` file as `{ version, intent, item, dispatchId, signature }`, signed as a record is. `isCurrent`, `planned`, `coveredItems`, `loadDispatch` and `currentRecords` read the record it names. A pointer whose signature or names do not match is refused with `DISPATCH_PROOF`, as a record is today.
4. **A record names its snapshots and does not copy them.** Each sequenced snapshot is written once per tree as the paths that changed since the tree's previous one, with a full listing every 64 snapshots, and a record carries only `seq`, `head_sha` and `digest`. `checkSnapshot` (`S/run-snapshot.cjs:237`) rebuilds the listing and checks the digest the signature covers, so a hand edit is still refused. On the first host a record would fall from 5.6 MB to a few KB (expectation, from the median of 4 changed paths).

5. **Both forms are read while old trees stand (added 2026-12-24).** A tree in flight when the runner is updated holds full copies in its `current-` files and records with their snapshots inside. Points 3 and 4 as written would refuse them with `DISPATCH_PROOF`, and every running intent would lose its attribution. So a `current-` file that holds a whole signed record is read as today, and a record that carries `files` in its snapshot is read as today. Only what is written new takes the new form. Records of version 2 stay version 2, and the new ones get version 3, since `validateSigned` (`S/run-dispatch.cjs:85-93`) asks for the number.
6. **What point 4 must keep.** The digest covers `files` alone. The `hidden` paths of a snapshot (`S/run-snapshot.cjs:128-137`) are read by `entryIn` and stand under the record's signature today, so the listing kept apart holds them too, and the record signs a digest of both. The listing is written before the record that names it, both through a rename, so a killed run leaves no record without its listing.

**Build it as two items.** Points 1 and 2 are small and bound the cache alone. Points 3 to 6 change the format of a record. Row 0bm's carry reads and writes that format, and row 0cq keys its cache by the record's signature. So points 3 to 6 come after 0cq, and before 0bm's carry or in one plan with it.

**What must not change.** Points 1 and 2 remove nothing of a tree that stands or of an intent that is open. `dispatch/<intent>.log` and `proof-key` stay.

Points 1 and 2 bound the cache by the trees that stand. Point 4 cuts what a standing tree costs, and point 3 is its cheapest share.

The tests that pin it:

- `S/run-ship-cleanup.test.cjs`, "ship and teardown remove the tree's dispatch folder and keep its intent's log": the reproduction's first test with its last two assertions turned round, for teardown and for ship through `gated`. The folder is gone, `dispatch/alpha.log` stands, a second tree's folder stands, and the output names the removed folder.
- `S/run-worktrees.test.cjs`, "worktree sweeps the dispatch folder of a removed tree whose intent is closed": three folders, one whose tree stands, one whose tree is gone and whose intent is archived, and one whose tree is gone and whose intent is open. Only the second goes.
- `S/run-dispatch.test.cjs`, "a record costs the paths that changed, not the tree": the reproduction's second test with its bound turned round. In a tree of 3,001 paths with one changed path, the record is under 16 KB and each `current-` file under 1 KB. `verify-item` reads the record as before, and a hand-edited pointer or snapshot is refused with `DISPATCH_PROOF`.

## Which part is the flow and which the host

The flow writes the folder, names it by a hash of the tree's realpath, and removes the tree that is its only key. The host's cleanup hook gets the branch and the tree's path, and its documented contract is the branch's cache folder. A host could remove `dispatch/<sha256 of INFERNO_TREE>` there, but only by copying a key the flow may change, so the fix belongs in the flow.

## Until it is built

The first host's sessions do nothing. When a machine nears its disk line, its flow manager removes by hand every dispatch folder whose recorded tree no longer stands and whose intent sits in the archive, and keeps the folders an open handoff cites. The recipe is in its own ledger.
