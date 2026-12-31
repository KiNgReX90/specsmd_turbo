'use strict';

// What counts as work in a reviewer's copy. A mutate or another call on the copy counts from whatever folder it
// was made, from its start to its end. What the host's own bootstrap left there never does, nor what that starts later,
// nor the asking call and the shells above it. No line says to end what may still be work without saying when, and many copies that
// stay leave a record its own lines.

const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { git } = require('./review-fixture.cjs');
const { LINUX, copiesOf, ends, idler, kept, left, shown, stays, until, without, worker, works } = require('./run-review-copy-fixture.cjs');
const { recordedCopies, reviewerCopy, sweptLines } = require('./run-review-copy.cjs');
const { deltas, detached, noteFile, noteOf } = require('./run-review-items-fixture.cjs');
const { journalPath, ownerOf } = require('./run-mutate-journal.cjs');
const { processesIn } = require('./run-owner.cjs');
const { BOOTSTRAPPED } = require('./run-worktrees.cjs');
const { writeFile } = require('./test-write.cjs');

const RUN = path.join(__dirname, 'run.cjs');
const RECORDED = /^review a-one clean, recorded at /m;

// A build server as a bootstrap leaves one: it lives until its test ends, and once it is asked to it starts another and ends itself.
const DAEMON = `alive="$(dirname "$PWD")/alive"
while [ -e "$alive" ]; do
  if [ -z "$1" ] && [ -e "$alive-anew" ]; then bash daemon.sh anew & exit; fi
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

/** Whether a daemon that was started anew stands in the copy. */
const renewed = (dir) => processesIn(dir).some((pid) => {
  try {
    return fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').includes('anew');
  } catch (error) {
    return false;
  }
});

test('a daemon the bootstrap left, and what it starts and leaves in turn, holds no copy: each round gets one, and its record takes it away', { skip: !LINUX }, async (t) => {
  const h = host(t, [LEAVES]);
  for (const round of ['one', 'two']) {
    const copies = copiesOf(h.call('--item', 'a-one'));
    assert.deepEqual(copies, detached(h.tree), round);
    assert.ok(copies.every((dir) => processesIn(dir).length > 0), 'the daemon stands there');
    writeFile(h.beside('alive-anew'), '');
    await until(() => copies.every(renewed));
    h.changed(['a-one'], `fixed ${round}`);
    const print = h.call('--item', 'a-one');
    assert.deepEqual([copiesOf(print), left(print)], [copies, []], round);
    h.wrote('a-one', `# ${round}\n`);
    const recorded = h.record('a-one', round);
    assert.match(recorded.out, RECORDED, shown(recorded));
    assert.deepEqual([left(recorded), detached(h.tree)], [[], []], round);
    h.changed(['a-one'], `after ${round}`);
    fs.rmSync(h.beside('alive-anew'));
  }
});

test('a bootstrap that failed and runs again under a reader leaves its daemon beside the reader\'s work, and the work alone counts', { skip: !LINUX }, async (t) => {
  const h = host(t, ['test -e ../ready', LEAVES]);
  const [contract] = copiesOf(h.call('--item', 'a-one'));
  const busy = worker(t, contract);
  writeFile(h.beside('ready'), '');
  assert.equal(copiesOf(h.call('--item', 'a-one'))[0], contract);
  assert.equal(noteOf(contract).failed, '');
  assert.ok(processesIn(contract).length > 1);
  assert.deepEqual(recordedCopies(h.tree, 'alpha', 'a-one', false), [stays(contract, busy.pid)]);
  await busy.end();
  assert.deepEqual(recordedCopies(h.tree, 'alpha', 'a-one', false), []);
});

test('a daemon that wrote its title over its environment holds no copy either, for as long as its number is its own', { skip: !LINUX }, (t) => {
  // What it shows there is no variable of the bootstrap any more, as of one that never had it.
  const h = host(t, [`env -u ${BOOTSTRAPPED} ${LEAVES}`]);
  for (const round of ['one', 'two']) {
    const copies = copiesOf(h.call('--item', 'a-one'));
    assert.deepEqual(copies, detached(h.tree), round);
    // The bootstrap has nothing to run in a copy put back, so what was noted before stays.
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
  }
  const [contract] = copiesOf(h.call('--item', 'a-one'));
  const [{ pid }] = noteOf(contract).idle;
  writeFile(noteFile(contract), JSON.stringify({ ...noteOf(contract), idle: [{ pid, start: 1 }] }));
  assert.match(recordedCopies(h.tree, 'alpha', 'a-one', false).join(), new RegExp(`: kill (?:\\d+ )*${pid}\\b`));
});

test('the shell of a call made from inside a copy is not noted as one the bootstrap left', { skip: !LINUX }, (t) => {
  const h = host(t, ['cat src/a.ts && cp "$(git rev-parse --absolute-git-dir)/inferno-review-copy.json" ../seen-${PWD##*-}.json']);
  const [contract] = copiesOf(h.call('--item', 'a-one'));
  const idle = [{ pid: 1, start: 1 }];
  writeFile(noteFile(contract), JSON.stringify({ ...noteOf(contract), idle }));
  h.changed(['a-one'], 'moved');
  const print = from(h, contract, '--item', 'a-one');
  assert.equal(copiesOf(print)[0], contract, shown(print));
  assert.deepEqual(noteOf(contract).idle, []);
  assert.deepEqual(JSON.parse(fs.readFileSync(h.beside('seen-contract.json'), 'utf8')).idle, idle, 'what was noted before stands until the bootstrap ended');
});

/** A process with the command line `args` that runs a `sleep` in `dir`, with `env` beside its own. */
function runner(t, cwd, args, dir, env = {}) {
  const code = `let run; process.on('SIGTERM', () => { if (run) run.kill('SIGKILL'); process.exit(); });
    run = require('node:child_process').spawn('sleep', ['600'], { cwd: ${JSON.stringify(dir)}, env: { ...process.env, ...${JSON.stringify(env)} } }); setInterval(() => {}, 1000)`;
  const child = spawn(process.execPath, ['-e', code, ...args.slice(1)], { cwd, stdio: 'ignore', argv0: args[0] });
  t.after(() => child.kill('SIGTERM'));
  return child.pid;
}

test('a bootstrap another call is at now is work, and the line waits for that call', { skip: !LINUX }, async (t) => {
  const h = deltas({ reviewed: ['a-one'] });
  const { dir } = reviewerCopy(h.tree, {}, 'a-one-contract');
  const call = runner(t, h.f.root, ['node', 'run.cjs', 'review', '--tree', h.tree], dir, { [BOOTSTRAPPED]: '1' });
  await until(() => processesIn(dir).length === 1);
  assert.deepEqual(recordedCopies(h.tree, 'alpha', 'a-one', false), [kept(dir, processesIn(dir), `Wait for the end of the review call (${call})`)]);
});

const agents = (...pids) => `An agent runs ${pids.join(', ')} there: wait until its reviewer has answered, and end what still runs then: kill ${pids.join(' ')}`;

test('an agent is waited for, what it runs is ended once its reviewer has answered, and a server of terminals holds nothing', { skip: !LINUX }, async (t) => {
  const h = deltas({ reviewed: ['a-one'] });
  const make = () => reviewerCopy(h.tree, {}, 'a-one-contract').dir;
  const dir = make();
  // Started with a mutate as its command, a process keeps that line for as long as it lives, and is no call for it.
  const command = ['node', 'run.cjs', 'mutate', '--tree', dir];
  const start = (cwd, ...args) => {
    const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)', ...args.slice(1)], { cwd, stdio: 'ignore', argv0: args[0] });
    t.after(() => child.kill('SIGKILL'));
  };
  start(h.f.root, 'timeout', '600', ...command);
  start(dir, 'tmux', 'new-session', '-d', ...command);
  await until(() => processesIn(dir).length === 1);
  assert.deepEqual([recordedCopies(h.tree, 'alpha', 'a-one', false), detached(h.tree)], [[], []]);

  assert.equal(make(), dir);
  const daemon = idler(t, dir);
  start(dir, 'SCREEN');
  const agent = runner(t, dir, ['/opt/bin/claude', 'review it'], dir);
  await until(() => processesIn(dir).length === 4);
  const [line] = recordedCopies(h.tree, 'alpha', 'a-one', false);
  const held = line.match(/processes ([\d, ]+) run/)[1].split(', ').map(Number);
  const [run] = held.filter((pid) => pid !== daemon.pid && pid !== agent);
  assert.equal(held.length, 3);
  assert.equal(line, kept(dir, held, `${ends([daemon.pid])}. ${agents(run)}. Wait for the end of claude (${agent})`));
});

test('what an agent runs is work in a terminal a bootstrap started too, and an agent that is the first process of its machine makes none of a daemon', { skip: !LINUX }, async (t) => {
  const h = host(t, []);
  const { dir } = reviewerCopy(h.tree, {}, 'a-one-contract');
  runner(t, h.f.root, ['claude'], dir, { [BOOTSTRAPPED]: '1' });
  await until(() => processesIn(dir).length === 1);
  assert.deepEqual(recordedCopies(h.tree, 'alpha', 'a-one', false), [kept(dir, processesIn(dir), agents(...processesIn(dir)))]);

  // As in a container it was started for: every process whose parent ended is its child there.
  const other = reviewerCopy(h.tree, { worktree: { bootstrap: [LEAVES] } }, 'a-two-contract').dir;
  const { readFileSync } = fs;
  t.mock.method(fs, 'readFileSync', (file, ...rest) => (file === '/proc/1/cmdline' ? 'claude\0' : readFileSync(file, ...rest)));
  assert.ok(processesIn(other).length > 0);
  recordedCopies(h.tree, 'alpha', 'a-two', false);
  assert.ok(!detached(h.tree).includes(other));
});

test('one print, and one record, lists the processes once for all the copies it lets go', { skip: !LINUX }, (t) => {
  const h = deltas({ reviewed: ['a-one'] });
  const listings = t.mock.method(fs, 'readdirSync').mock;
  const count = () => listings.calls.filter(({ arguments: [folder] }) => folder === '/proc').length;
  const dirs = ['x', 'y', 'z'].map((name) => reviewerCopy(h.tree, {}, `${name}-contract`).dir);
  assert.equal(count(), 0, 'a new copy asks nothing');
  for (const [at, dir] of dirs.entries()) {
    worker(t, dir);
    recordedCopies(h.tree, 'alpha', ['x', 'y', 'z'][at], false);
    assert.equal(count(), 1, 'a record');
    listings.resetCalls();
  }
  assert.equal(sweptLines(h.tree, []).length, 3);
  assert.equal(count(), 1, 'a print');
});

const line = (h, args) => [process.execPath, RUN, 'review', ...args, '--tree', h.tree].map((arg) => `'${arg}'`).join(' ');

/** A review call made by a shell that stands in `dir`, with another command after it so that shell stays. */
function from(h, dir, ...args) {
  const result = spawnSync('bash', ['-c', `${line(h, args)}; code=$?; true; exit $code`], { cwd: dir, encoding: 'utf8', env: { ...process.env, XDG_CACHE_HOME: h.f.cache } });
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

test('a detached record is asked for by the shell that started it and by the one that waits, and neither holds the copy they stand in', { skip: !LINUX }, async (t) => {
  const h = deltas({ reviewed: ['a-one', 'a-two'] });
  const signed = (id) => ['--item', id, '--reviewer', `rev-of-${id}`, '--quality-reviewer', `revq-of-${id}`, '--detach'];
  const [contract] = copiesOf(h.call('--item', 'a-one'));
  h.wrote('a-one');
  // Another shell waits than the one that started it, as an agent has a new one for each call.
  assert.equal(h.call(...signed('a-one')).code, 0);
  const waited = from(h, contract, '--item', 'a-one', '--wait');
  assert.match(waited.out, RECORDED, shown(waited));
  assert.deepEqual([left(waited), detached(h.tree)], [[], []]);

  const [, quality] = copiesOf(h.call('--item', 'a-two'));
  h.wrote('a-two');
  const shell = spawn('bash', ['-c', `${line(h, signed('a-two'))}; read -r end`], { cwd: quality, stdio: ['pipe', 'pipe', 'inherit'], env: { ...process.env, XDG_CACHE_HOME: h.f.cache } });
  t.after(() => shell.kill('SIGKILL'));
  await once(shell.stdout, 'data');
  const second = h.call('--item', 'a-two', '--wait');
  assert.deepEqual([left(second), detached(h.tree)], [[], []], shown(second));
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
    assert.deepEqual(recordedCopies(h.tree, 'alpha', 'a-one', false), [kept(dir, [call.pid], `Wait for the end of the mutate call (${call.pid})`)], named);
    await call.end();
  }
  idler(t, h.f.root, ['run.cjs', 'mutate', '--tree', h.tree, dir]);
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
  assert.deepEqual(recordedCopies(h.tree, 'alpha', 'a-one', false), [kept(dir, [mutate.pid], `Wait for the end of the mutate call (${mutate.pid})`)]);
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
