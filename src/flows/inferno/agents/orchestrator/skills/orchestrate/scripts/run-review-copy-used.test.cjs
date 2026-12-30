'use strict';

// A copy a process still runs in is not taken away and not put back under it. The call that would have
// done so names the copy and the process, marks the copy done in its note, and a later review call removes it
// once nothing runs there. The end of the tree takes every copy along, whatever runs in one.

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { git, run, write } = require('./review-fixture.cjs');
const { copyPath, jointCopy, recordedCopies, reviewerCopy, sweptLines } = require('./run-review-copy.cjs');
const { deltas, detached, lensFile, noteOf } = require('./run-review-items-fixture.cjs');
const { LINUX, copiesOf, idler, left, meanwhile, shown, stays, without, worker, works } = require('./run-review-copy-fixture.cjs');
const { writeFile } = require('./test-write.cjs');

const LENSES = ['contract', 'quality'];
const single = (h, id) => LENSES.map((lens) => copyPath(h.tree, `${id}-${lens}`));

test('a print for another set leaves the joint copy a process runs in and names both, and the next print after its end removes it', { skip: !LINUX }, async (t) => {
  const h = deltas({ reviewed: ['a-one', 'a-two', 'a-three'] });
  const [contract, quality] = copiesOf(h.call('--items', 'a-one,a-two'));
  const run1 = worker(t, contract);
  const printed = h.call('--items', 'a-one,a-two,a-three');
  assert.equal(printed.code, 3, shown(printed));
  assert.deepEqual(left(printed), [stays(contract, run1.pid)], 'said once for both lenses');
  assert.ok(printed.out.indexOf('\nleft ') < printed.out.indexOf('\ndispatch '), 'and in no dispatch');
  assert.ok(works(contract));
  assert.ok(!fs.existsSync(quality), 'the one nothing runs in goes');

  // Still at work, it is named again, by the print of one item as well.
  assert.deepEqual(left(h.call('--item', 'a-five')), [stays(contract, run1.pid)]);
  assert.ok(works(contract));
  await run1.end();
  const next = h.call('--item', 'a-five');
  assert.equal(next.code, 3, shown(next));
  assert.deepEqual(left(next), []);
  assert.ok(!fs.existsSync(contract));
});

test('the record of an item leaves the copy a process runs in and names every one there, and a later record of any item removes it', { skip: !LINUX }, async (t) => {
  const h = deltas({ reviewed: ['a-one', 'a-two'] });
  assert.equal(h.call('--item', 'a-one').code, 3);
  const [contract, quality] = single(h, 'a-one');
  const both = [worker(t, contract), worker(t, path.join(contract, 'src'))];
  h.wrote('a-one');
  const recorded = h.record('a-one', 'second');
  assert.equal(recorded.code, 0, shown(recorded));
  assert.deepEqual(left(recorded), [stays(contract, ...both.map(({ pid }) => pid).sort((one, other) => one - other))]);
  assert.ok(works(contract));
  assert.ok(!fs.existsSync(quality));
  for (const one of both) await one.end();
  assert.equal(h.call('--item', 'a-two').code, 3);
  assert.deepEqual(detached(h.tree), single(h, 'a-two').sort(), 'the dispatch of another item takes it away');

  // The same for the record of another item, over a copy its own record left.
  const again = worker(t, single(h, 'a-two')[1]);
  h.wrote('a-two');
  const second = h.record('a-two', 'of-a-two');
  assert.equal(second.code, 0, shown(second));
  assert.deepEqual(left(second), [stays(single(h, 'a-two')[1], again.pid)]);
  await again.end();
  h.changed(['a-one'], 'once more');
  h.wrote('a-one', '# again\n');
  const other = h.record('a-one', 'third');
  assert.equal(other.code, 0, shown(other));
  assert.deepEqual([left(other), detached(h.tree)], [[], []]);
});

test('a copy at an older HEAD is not put back under a process, its dispatch says why there is none, and once it ended the same call puts it back', { skip: !LINUX }, async (t) => {
  const h = deltas({ reviewed: ['a-one'] });
  assert.equal(h.call('--item', 'a-one').code, 3);
  const [contract, quality] = single(h, 'a-one');
  write(contract, 'src/a.ts', 'broken by its reader\n');
  const at = git(contract, ['rev-parse', 'HEAD']);
  const busy = worker(t, contract);
  h.changed(['a-one'], 'moved');
  const moved = h.call('--item', 'a-one');
  assert.equal(moved.code, 3, shown(moved));
  const lines = moved.out.split('\n').filter((line) => line.startsWith('  copy '));
  assert.equal(lines[0], `  copy none: process ${busy.pid} runs in ${contract}, so it is not put back to HEAD. ` +
    'Read here, and break and run nothing in this tree: make a detached worktree beside it for that');
  assert.ok(lines[1].startsWith(`  copy ${quality}: `), lines[1]);
  // Whoever sends the dispatch reads what to do about it, and its reader does not.
  assert.deepEqual(left(moved), [without(contract, busy.pid)]);
  assert.ok(moved.out.indexOf('\na dispatch below') < moved.out.indexOf('\ndispatch '));
  assert.ok(works(contract));
  assert.equal(fs.readFileSync(path.join(contract, 'src/a.ts'), 'utf8'), 'broken by its reader\n');
  assert.equal(git(contract, ['rev-parse', 'HEAD']), at);
  await busy.end();
  assert.deepEqual(copiesOf(h.call('--item', 'a-one')), [contract, quality]);
  assert.equal(git(contract, ['rev-parse', 'HEAD']), git(h.tree, ['rev-parse', 'HEAD']));
  assert.equal(git(contract, ['status', '--porcelain']), '');
});

test('a copy left for a process and then given out again serves its reader until its own record, and pays no second bootstrap', { skip: !LINUX }, async (t) => {
  const h = deltas({ config: 'worktree:\n  bootstrap:\n    - "echo installed >> ../installs"\n', reviewed: ['a-one', 'a-two', 'a-three'] });
  const installs = () => fs.readFileSync(path.join(path.dirname(h.tree), 'installs'), 'utf8').split('\n').length - 1;
  const [contract] = copiesOf(h.call('--items', 'a-one,a-two'));
  const busy = worker(t, contract);
  assert.equal(left(h.call('--items', 'a-one,a-two,a-three')).length, 1);
  assert.equal(noteOf(contract).done, true);
  // At the same HEAD it is left as its reader has it, as always.
  assert.equal(copiesOf(h.call('--items', 'a-one,a-two'))[0], contract);
  assert.deepEqual([noteOf(contract).done, noteOf(contract).for], [undefined, ['a-one', 'a-two']]);
  assert.equal(left(h.call('--items', 'a-one,a-two,a-three')).length, 1);
  await busy.end();
  // At a new HEAD the mark goes with what was left there, and the install stays.
  h.changed(['a-one'], 'moved');
  const before = installs();
  assert.equal(copiesOf(h.call('--items', 'a-one,a-two'))[0], contract);
  assert.equal(noteOf(contract).done, undefined);
  assert.ok(!works(contract));
  assert.equal(installs(), before + 1, 'that of the quality copy, which went');
  assert.deepEqual(left(h.call('--item', 'a-three')), []);
  assert.ok(fs.existsSync(contract), 'its items owe their round');
});

test('a record says of its own copy once that it stays, also when an earlier one left it, and a dispatch at the same HEAD takes the mark off', { skip: !LINUX }, async (t) => {
  const h = deltas({ reviewed: ['a-one'] });
  const make = () => reviewerCopy(h.tree, {}, 'a-one-contract').dir;
  const dir = make();
  const busy = worker(t, dir);
  for (const time of ['first', 'second']) assert.deepEqual(recordedCopies(h.tree, 'alpha', 'a-one', false), [stays(dir, busy.pid)], time);
  await busy.end();
  assert.equal(make(), dir);
  assert.equal(noteOf(dir).done, undefined);
  assert.deepEqual(recordedCopies(h.tree, 'alpha', 'a-two', false), []);
  assert.deepEqual(detached(h.tree), [dir], 'its reader has it');
});

test('the intent review looks as well: its dispatch names or removes a copy that was left, and its record leaves its own', { skip: !LINUX }, async (t) => {
  const h = deltas({ reviewed: ['a-one'] });
  const { dir } = reviewerCopy(h.tree, {}, 'a-one-contract');
  const busy = worker(t, dir);
  assert.deepEqual(recordedCopies(h.tree, 'alpha', 'a-one', false), [stays(dir, busy.pid)]);
  write(h.tree, '.specs-inferno/intents/alpha/scan.yaml', 'lines: []\n');
  h.commit({}, 'the scan');
  const first = run(h.f, ['review', '--tree', h.tree]);
  assert.equal(first.code, 3, shown(first));
  assert.deepEqual(left(first), [stays(dir, busy.pid)]);
  await busy.end();
  assert.deepEqual(left(run(h.f, ['review', '--tree', h.tree])), []);
  const own = copyPath(h.tree, 'intent');
  assert.deepEqual(detached(h.tree), [own]);
  const reading = worker(t, own);
  write(h.tree, '.specs-inferno/intents/alpha/review.yaml', 'verdict: clean\n');
  const recorded = run(h.f, ['review', '--tree', h.tree, '--reviewer', 'rev-1']);
  assert.deepEqual(left(recorded), [stays(own, reading.pid)], shown(recorded));
  assert.ok(works(own));
});

test('a record that waits on a lens names a copy that was left too', { skip: !LINUX }, (t) => {
  const h = deltas({ reviewed: ['a-one', 'a-two'] });
  const { dir } = reviewerCopy(h.tree, {}, 'a-two-contract');
  const busy = worker(t, dir);
  recordedCopies(h.tree, 'alpha', 'a-two', false);
  assert.equal(h.call('--item', 'a-one').code, 3);
  write(h.tree, lensFile('a-one'), 'item: a-one\nverdict: clean\nfiles: [src/a.ts]\n');
  const early = h.record('a-one', 'second');
  assert.equal(early.code, 3, shown(early));
  assert.deepEqual(left(early), [stays(dir, busy.pid)]);
});

test('the end of the tree removes a copy in use, one that was left included', { skip: !LINUX }, (t) => {
  const h = deltas({ reviewed: ['a-one'] });
  const [one, two] = LENSES.map((lens) => reviewerCopy(h.tree, {}, `a-one-${lens}`).dir);
  for (const dir of [one, two]) worker(t, dir);
  assert.equal(recordedCopies(h.tree, 'alpha', 'a-one', true).length, 1);
  assert.deepEqual([noteOf(one).done, noteOf(two).done], [undefined, true]);
  git(h.f.root, ['merge', '-q', git(h.tree, ['branch', '--show-current'])]);
  const state = path.join(h.f.root, '.specs-inferno/state.yaml');
  writeFile(state, fs.readFileSync(state, 'utf8').replace('status: in_progress', 'status: completed'));
  const down = run(h.f, ['teardown', '--tree', h.tree]);
  assert.equal(down.code, 0, shown(down));
  assert.deepEqual([left(down), git(h.f.root, ['worktree', 'list']).split('\n').length], [[], 1]);
});

test('where no process can be read a copy goes and is put back as before', (t) => {
  const h = deltas({ reviewed: ['a-one'] });
  const { dir } = reviewerCopy(h.tree, {}, 'a-one-contract');
  worker(t, dir);
  const { readdirSync } = fs;
  t.mock.method(fs, 'readdirSync', (folder, ...rest) => {
    if (folder === '/proc') throw Object.assign(new Error('no such folder'), { code: 'ENOENT' });
    return readdirSync(folder, ...rest);
  });
  h.changed(['a-one'], 'moved');
  assert.equal(reviewerCopy(h.tree, {}, 'a-one-contract').dir, dir);
  assert.ok(!works(dir));
  assert.deepEqual(recordedCopies(h.tree, 'alpha', 'a-one', false), []);
  assert.deepEqual(detached(h.tree), []);
});

test('a process left in a folder that is gone holds no copy, neither what git keeps of the old one nor a new one at its path', { skip: !LINUX }, (t) => {
  const h = deltas({ reviewed: ['a-one'] });
  const make = () => reviewerCopy(h.tree, {}, 'a-one-contract').dir;
  const dir = make();
  worker(t, path.join(dir, 'src'));
  assert.equal(recordedCopies(h.tree, 'alpha', 'a-one', false).length, 1);
  fs.rmSync(dir, { recursive: true });
  assert.deepEqual(recordedCopies(h.tree, 'alpha', 'a-two', false), []);
  assert.deepEqual(detached(h.tree), []);
  assert.equal(make(), dir);
  h.changed(['a-one'], 'moved');
  assert.equal(make(), dir, 'put back');
  assert.deepEqual(recordedCopies(h.tree, 'alpha', 'a-one', false), []);
  assert.deepEqual(detached(h.tree), []);
});

test('of two calls at once, the one that comes late says nothing of a copy the other removed and leaves one it gave out again', { skip: !LINUX }, async (t) => {
  const h = deltas({ reviewed: ['a-one', 'a-two', 'a-three'] });
  const stray = () => fs.readdirSync(path.join(h.f.root, '.git/worktrees')).filter((name) => name.includes('-review-'));
  for (const atWork of [true, false]) {
    const { dir } = reviewerCopy(h.tree, {}, 'a-one-contract');
    const busy = atWork ? worker(t, dir) : null;
    meanwhile(t, () => git(h.tree, ['worktree', 'remove', '--force', dir]));
    assert.deepEqual(recordedCopies(h.tree, 'alpha', 'a-one', false), [], `at work: ${atWork}`);
    assert.deepEqual(stray(), [], 'and writes no note where git holds none');
    t.mock.restoreAll();
    if (busy) await busy.end();
  }
  const joint = () => jointCopy(h.tree, {}, 'alpha', ['a-one', 'a-two'], 'contract', []);
  const { dir } = joint();
  for (const atWork of [true, false]) {
    const busy = atWork ? worker(t, dir) : null;
    meanwhile(t, joint);
    jointCopy(h.tree, {}, 'alpha', ['a-one', 'a-two', 'a-three'], 'contract', []);
    sweptLines(h.tree, []);
    assert.ok(fs.existsSync(dir), `at work: ${atWork}`);
    assert.deepEqual([noteOf(dir).done, noteOf(dir).for], [undefined, ['a-one', 'a-two']]);
    t.mock.restoreAll();
    if (busy) await busy.end();
  }
});

test('a copy another call is taking away at that moment is not named as one to remove by hand, and one that will not go still is', { skip: !LINUX }, async (t) => {
  const h = deltas({ reviewed: ['a-one'] });
  const make = () => reviewerCopy(h.tree, {}, 'a-one-contract').dir;
  const dir = make();
  const gitDir = git(dir, ['rev-parse', '--absolute-git-dir']);
  let other;
  // Git takes the files first, the one that ties them to the repository among them, and what it holds of them last.
  meanwhile(t, () => {
    fs.rmSync(path.join(dir, '.git'));
    const rest = 'setTimeout(() => process.argv.slice(1, 3).forEach((one) => require("fs").rmSync(one, { recursive: true })), 400)';
    other = spawn(process.execPath, ['-e', rest, dir, gitDir, 'worktree', 'remove'], { stdio: 'ignore' });
    t.after(() => other.kill('SIGKILL'));
  });
  assert.deepEqual(recordedCopies(h.tree, 'alpha', 'a-one', false), []);
  assert.deepEqual([fs.existsSync(dir), fs.existsSync(gitDir)], [false, false], 'it waited for the other call');
  t.mock.restoreAll();
  if (other.exitCode === null) await once(other, 'exit');

  // Nobody takes these away, so there is nothing to wait for.
  const waits = t.mock.method(Atomics, 'wait').mock;
  const byHand = [`left the reviewer's copy ${dir}: remove it with git worktree remove --force ${dir}`];
  assert.equal(make(), dir);
  git(h.tree, ['worktree', 'lock', dir]);
  assert.deepEqual(recordedCopies(h.tree, 'alpha', 'a-one', false), byHand);
  fs.rmSync(dir, { recursive: true });
  assert.deepEqual(recordedCopies(h.tree, 'alpha', 'a-one', false), byHand, 'locked, and its folder gone');
  git(h.tree, ['worktree', 'unlock', dir]);
  assert.equal(make(), dir);
  fs.rmSync(path.join(dir, '.git'));
  assert.deepEqual(recordedCopies(h.tree, 'alpha', 'a-one', false), byHand, 'a removal that was killed halfway');
  assert.equal(waits.callCount(), 0);
});

test('a print waits for the removal of its copy that another call has under way, and makes it anew', { skip: !LINUX }, async (t) => {
  const h = deltas({ reviewed: ['a-one'] });
  const make = () => reviewerCopy(h.tree, {}, 'a-one-contract');
  const { dir } = make();
  const gitDir = git(dir, ['rev-parse', '--absolute-git-dir']);
  fs.rmSync(path.join(dir, '.git'));
  const other = spawn('bash', ['-c', 'sleep 1; rm -rf "$1" "$2"; true', 'bash', dir, gitDir, 'worktree', 'remove'], { stdio: 'ignore' });
  t.after(() => other.kill('SIGKILL'));
  while (!fs.readFileSync(`/proc/${other.pid}/cmdline`, 'utf8').includes('remove')) { /* it has yet to become that */ }
  const { dir: again, line } = make();
  assert.equal(again, dir, line);
  assert.ok(fs.existsSync(path.join(dir, 'src/a.ts')));
});

test('a removal of its own that fails halfway is not waited for', { skip: !LINUX || process.getuid() === 0 }, (t) => {
  const h = deltas({ reviewed: ['a-one'] });
  const { dir } = reviewerCopy(h.tree, {}, 'a-one-contract');
  // As a container run as root leaves them: files this user may not remove.
  const shut = path.join(dir, 'zz');
  write(dir, 'zz/made.txt', 'x\n');
  fs.chmodSync(shut, 0o500);
  t.after(() => fs.existsSync(shut) && fs.chmodSync(shut, 0o700));
  idler(t, h.f.root, ['show', dir]);
  const waits = t.mock.method(Atomics, 'wait').mock;
  assert.deepEqual(recordedCopies(h.tree, 'alpha', 'a-one', false), [`left the reviewer's copy ${dir}: remove it with git worktree remove --force ${dir}`]);
  assert.equal(waits.callCount(), 0);
});
