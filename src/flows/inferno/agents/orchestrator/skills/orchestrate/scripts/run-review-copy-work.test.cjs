'use strict';

// What counts as work in a reviewer's copy. A mutate or another call on the copy counts from whatever folder it
// was made, from its start to its end. What the host's own bootstrap left there never does, nor what that starts later,
// nor the asking call and the shells above it. Many copies that stay leave a record its own lines.

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { git, write } = require('./review-fixture.cjs');
const { LINUX, copiesOf, ends, idler, left, meanwhile, shown, stays, without, worker, works } = require('./run-review-copy-fixture.cjs');
const { recordedCopies, reviewerCopy } = require('./run-review-copy.cjs');
const { deltas, detached, noteFile, noteOf } = require('./run-review-items-fixture.cjs');
const { journalPath, ownerOf } = require('./run-mutate-journal.cjs');
const { processesIn } = require('./run-owner.cjs');
const { writeFile } = require('./test-write.cjs');

const RUN = path.join(__dirname, 'run.cjs');
const RECORDED = /^review a-one clean, recorded at /m;

// A build server as a bootstrap leaves one: it lives until its test ends, and starts a helper once it is asked for one.
const DAEMON = `alive="$(dirname "$PWD")/alive"
while [ -e "$alive" ]; do
  if [ -e "$alive-helper" ] && [ -z "$helper" ]; then
    (while [ -e "$alive" ]; do sleep 0.3; done) &
    helper=$!
  fi
  sleep 0.3
done
`;
const LEAVES = 'bash daemon.sh > /dev/null 2>&1 < /dev/null &';

/** The host of `deltas`, whose bootstrap runs `commands` in each copy. `beside` is a path next to the copies. */
function host(t, commands) {
  const h = deltas({
    config: `worktree:\n  bootstrap:\n${commands.map((command) => `    - ${JSON.stringify(command)}\n`).join('')}`,
    files: { 'daemon.sh': DAEMON }, reviewed: ['a-one', 'a-two'],
  });
  const beside = (name) => path.join(path.dirname(h.tree), name);
  writeFile(beside('alive'), '');
  t.after(() => fs.rmSync(beside('alive'), { force: true }));
  return { ...h, beside };
}

const until = async (holds) => {
  for (const end = Date.now() + 20000; !holds();) {
    assert.ok(Date.now() < end, 'it never came');
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
};

test('a daemon the bootstrap left, and what it starts later, holds no copy: each round gets one, and its record takes it away', { skip: !LINUX }, async (t) => {
  const h = host(t, [LEAVES]);
  for (const round of ['one', 'two']) {
    const copies = copiesOf(h.call('--item', 'a-one'));
    assert.deepEqual(copies, detached(h.tree), round);
    const before = copies.map((dir) => processesIn(dir).length);
    assert.ok(before.every((count) => count > 0), 'the daemon stands there');
    writeFile(h.beside('alive-helper'), '');
    await until(() => copies.every((dir, at) => processesIn(dir).length > before[at]));
    // The fix of a finding: the next print puts the copy back under the daemon, twice, and its bootstrap has nothing left to do.
    for (const text of ['fixed', 'fixed again']) {
      h.changed(['a-one'], `${text} ${round}`);
      const print = h.call('--item', 'a-one');
      assert.deepEqual([copiesOf(print), left(print)], [copies, []], `${round}, ${text}`);
    }
    h.wrote('a-one', `# ${round}\n`);
    const recorded = h.record('a-one', round);
    assert.match(recorded.out, RECORDED, shown(recorded));
    assert.deepEqual([left(recorded), detached(h.tree)], [[], []], round);
    h.changed(['a-one'], `after ${round}`);
    fs.rmSync(h.beside('alive-helper'));
  }
});

test('beside a daemon of the bootstrap another process counts, and so does one that has the number of a noted one since', { skip: !LINUX }, async (t) => {
  const h = host(t, [LEAVES]);
  const { dir } = reviewerCopy(h.tree, { worktree: { bootstrap: [LEAVES] } }, 'a-one-contract');
  const [{ pid }] = noteOf(dir).idle;
  const busy = worker(t, dir);
  assert.deepEqual(recordedCopies(h.tree, 'alpha', 'a-one', false), [stays(dir, busy.pid)]);
  await busy.end();
  writeFile(noteFile(dir), JSON.stringify({ ...noteOf(dir), idle: [{ pid, start: 1 }] }));
  const [line] = recordedCopies(h.tree, 'alpha', 'a-one', false);
  assert.match(line, new RegExp(`\\b${pid}\\b.* in it, it goes with a later review call`));
});

test('what came into a copy while its reader may be at work is not taken for the bootstrap\'s, nor is the shell of the asking call', { skip: !LINUX }, async (t) => {
  const h = host(t, ['test -e ../ready', 'cat src/a.ts && cp "$(git rev-parse --absolute-git-dir)/inferno-review-copy.json" ../seen-${PWD##*-}.json']);
  const [contract] = copiesOf(h.call('--item', 'a-one'));
  const busy = worker(t, contract);
  // The bootstrap failed, so the same print runs it again, under the reader that has the copy.
  writeFile(h.beside('ready'), '');
  assert.equal(copiesOf(h.call('--item', 'a-one'))[0], contract);
  assert.equal(noteOf(contract).failed, '');
  assert.deepEqual(recordedCopies(h.tree, 'alpha', 'a-one', false), [stays(contract, busy.pid)]);
  await busy.end();

  // At a new HEAD, from a shell that stands in the copy: the bootstrap runs once more, since a file it reads changed.
  writeFile(noteFile(contract), JSON.stringify({ ...noteOf(contract), idle: [{ pid: 1, start: 1 }] }));
  h.changed(['a-one'], 'moved');
  const print = from(h, contract, '--item', 'a-one');
  assert.equal(copiesOf(print)[0], contract, shown(print));
  assert.deepEqual(noteOf(contract).idle, [{ pid: 1, start: 1 }], 'the shell is not noted, and what was noted stays');
  assert.deepEqual(JSON.parse(fs.readFileSync(h.beside('seen-contract.json'), 'utf8')).idle, [{ pid: 1, start: 1 }], 'also while the bootstrap runs');
});

test('what enters a copy while it is put back, with no bootstrap to run, is not taken for one', { skip: !LINUX }, (t) => {
  const h = deltas({ reviewed: ['a-one'] });
  const make = () => reviewerCopy(h.tree, {}, 'a-one-contract').dir;
  const dir = make();
  h.changed(['a-one'], 'moved');
  let busy;
  meanwhile(t, () => {
    busy = worker(t, dir);
  });
  assert.equal(make(), dir);
  t.mock.restoreAll();
  assert.deepEqual(recordedCopies(h.tree, 'alpha', 'a-one', false), [stays(dir, busy.pid)]);
});

/** A review call made by a shell that stands in `dir`, with another command after it so that shell stays. */
function from(h, dir, ...args) {
  const call = [process.execPath, RUN, 'review', ...args, '--tree', h.tree].map((arg) => `'${arg}'`).join(' ');
  const result = spawnSync('bash', ['-c', `${call}; code=$?; true; exit $code`], { cwd: dir, encoding: 'utf8', env: { ...process.env, XDG_CACHE_HOME: h.f.cache } });
  return { code: result.status, out: result.stdout, err: result.stderr };
}

test('a call made from inside a copy does not hold it, and another process of the same session does', { skip: !LINUX }, async (t) => {
  const h = deltas({ reviewed: ['a-one'] });
  const [contract, quality] = copiesOf(h.call('--item', 'a-one'));
  const busy = worker(t, contract);
  h.changed(['a-one'], 'moved');
  const print = from(h, quality, '--item', 'a-one');
  assert.deepEqual([copiesOf(print), left(print)], [['none', quality], [without(contract, busy.pid)]], shown(print));
  h.wrote('a-one');
  const recorded = from(h, quality, '--item', 'a-one', '--reviewer', 'rev-two', '--quality-reviewer', 'revq-two');
  assert.match(recorded.out, RECORDED, shown(recorded));
  assert.deepEqual([left(recorded), detached(h.tree)], [[stays(contract, busy.pid)], [contract]]);
  // Left by that record and wanted again by the next print, it is named for the dispatch that goes without it alone.
  h.changed(['a-one'], 'once more');
  assert.deepEqual(left(h.call('--item', 'a-one')), [without(contract, busy.pid)]);
});

test('a call on the copy from another folder counts from its start to its end, whatever its journal says and however it names the copy', { skip: !LINUX }, async (t) => {
  const h = deltas({ reviewed: ['a-one'] });
  const make = () => reviewerCopy(h.tree, {}, 'a-one-contract').dir;
  const dir = make();
  const link = path.join(path.dirname(h.tree), 'linked');
  fs.symlinkSync(dir, link);
  for (const named of [dir, path.relative(h.f.root, dir), link, path.join(dir, 'src')]) {
    // The start and the end of a mutate: its call lives, and it has no journal and no test in the copy.
    const call = idler(t, h.f.root, ['run.cjs', 'mutate', '--batch', 'batch.json', '--tree', named]);
    await until(() => fs.readFileSync(`/proc/${call.pid}/cmdline`, 'utf8').includes('mutate'));
    assert.deepEqual(recordedCopies(h.tree, 'alpha', 'a-one', false), [stays(dir, call.pid)], named);
    await call.end();
  }
  const other = idler(t, h.f.root, ['run.cjs', 'mutate', '--tree', h.tree, dir]);
  await until(() => fs.readFileSync(`/proc/${other.pid}/cmdline`, 'utf8').includes('mutate'));
  assert.deepEqual(recordedCopies(h.tree, 'alpha', 'a-one', false), [], 'a call on another tree is none on this one');
  assert.deepEqual(detached(h.tree), []);
});

test('where no process can be listed a mutate that walks a copy holds it by its journal', { skip: !LINUX }, async (t) => {
  const h = deltas({ reviewed: ['a-one'] });
  const { dir } = reviewerCopy(h.tree, {}, 'a-one-contract');
  const mutate = idler(t, h.f.root);
  const { XDG_CACHE_HOME } = process.env;
  t.after(() => (XDG_CACHE_HOME === undefined ? delete process.env.XDG_CACHE_HOME : Object.assign(process.env, { XDG_CACHE_HOME })));
  process.env.XDG_CACHE_HOME = h.f.cache;
  fs.mkdirSync(path.dirname(journalPath(dir)), { recursive: true });
  writeFile(journalPath(dir), JSON.stringify({ ...ownerOf(mutate.pid), files: [] }));
  const { readdirSync } = fs;
  t.mock.method(fs, 'readdirSync', (folder, ...rest) => {
    if (folder === '/proc') throw Object.assign(new Error('no such folder'), { code: 'ENOENT' });
    return readdirSync(folder, ...rest);
  });
  assert.deepEqual(recordedCopies(h.tree, 'alpha', 'a-one', false), [stays(dir, mutate.pid)]);
  await mutate.end();
  assert.deepEqual(recordedCopies(h.tree, 'alpha', 'a-one', false), []);
  assert.deepEqual(detached(h.tree), []);
  // One cut off from the repository is asked too, and git has no answer there.
  assert.equal(reviewerCopy(h.tree, {}, 'a-one-contract').dir, dir);
  fs.rmSync(path.join(dir, '.git'));
  assert.match(recordedCopies(h.tree, 'alpha', 'a-one', false).join(), /: remove it with git worktree remove --force /);
});

test('a process that ended while the call looked is none', { skip: !LINUX }, async (t) => {
  const h = deltas({ reviewed: ['a-one'] });
  const { dir } = reviewerCopy(h.tree, {}, 'a-one-contract');
  const { pid } = worker(t, dir);
  const { readFileSync } = fs;
  // Its folder still reads, and what the system tells of the process itself is gone.
  t.mock.method(fs, 'readFileSync', (file, ...rest) => {
    if (String(file).startsWith(`/proc/${pid}/`)) throw Object.assign(new Error('no such process'), { code: 'ESRCH' });
    return readFileSync(file, ...rest);
  });
  assert.deepEqual(recordedCopies(h.tree, 'alpha', 'a-one', false), []);
  assert.deepEqual(detached(h.tree), []);
});

test('many copies that stay take one line together after the first three, so a record keeps its verdict and its next call', { skip: !LINUX }, (t) => {
  const h = deltas({ reviewed: ['a-one'] });
  const held = ['one', 'two', 'three', 'four', 'five', 'six'].map((name) => {
    const { dir } = reviewerCopy(h.tree, {}, `held-${name}-contract`);
    const { pid } = worker(t, dir);
    return { dir, pid, first: recordedCopies(h.tree, 'alpha', `held-${name}`, false) };
  });
  assert.equal(held[0].first.length, 1);
  const { dir: own } = reviewerCopy(h.tree, {}, 'a-one-contract');
  held.push({ dir: own, pid: worker(t, own).pid });
  h.changed(['a-one'], 'moved');
  const print = left(h.call('--item', 'a-one'));
  assert.equal(print.length, 4);
  assert.equal(print[0], without(own, held[6].pid), 'what the caller can act on comes first');
  h.wrote('a-one');
  const recorded = h.record('a-one', 'second');
  assert.equal(recorded.code, 0, shown(recorded));
  const lines = left(recorded);
  assert.equal(lines.length, 4, shown(recorded));
  const named = held.filter(({ dir }) => lines.some((line) => line.startsWith(`left the reviewer's copy ${dir}: `)));
  assert.deepEqual(lines.slice(0, 3).sort(), named.map(({ dir, pid }) => stays(dir, pid)).sort());
  const [said, pids] = lines[3].split(': kill ');
  assert.equal(`${said}: kill 1`, `left 4 more of the reviewers' copies, with processes in them too, and they go with a later review call. ${ends([1])}`);
  assert.deepEqual(pids.split(' ').map(Number).sort(), held.filter((one) => !named.includes(one)).map(({ pid }) => pid).sort());
  assert.match(recorded.out, RECORDED);
  assert.ok(held.every(({ dir }) => works(dir)));
});
