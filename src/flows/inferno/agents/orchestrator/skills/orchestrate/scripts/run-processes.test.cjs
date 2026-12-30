'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawn, spawnSync } = require('node:child_process');
const { tempDir } = require('./test-temp.cjs');
const { writeFile } = require('./test-write.cjs');
const { reviewBefore } = require('./review-fixture.cjs');

const RUN = path.join(__dirname, 'run.cjs');
const WRITER = path.join(__dirname, 'state-transition.cjs');
const LINUX = process.platform === 'linux' && fs.existsSync('/proc/self/stat');

const identity = { pid: 400000, starttime: '100', boot_id: 'boot', command: 'node task', cwd: '/fixture/tree', run_id: 'run-a' };

test('a reused pid, a foreign cwd and a vanished identity never receive a signal', () => {
  const owned = require('./run-processes.cjs');
  const calls = [];
  for (const current of [{ ...identity, starttime: '200' }, { ...identity, cwd: '/unrelated' }, null]) {
    const stopped = owned.stopOwnedProcesses({ run_id: 'run-a', tree: '/fixture/tree', processes: [identity] }, {
      inspect: () => current, kill: (...args) => calls.push(args),
    });
    assert.deepEqual(stopped, []);
  }
  assert.deepEqual(calls, []);
});

test('only identities registered by the owning run are stopped', () => {
  const owned = require('./run-processes.cjs');
  const calls = [];
  const record = { run_id: 'run-a', tree: '/fixture/tree', processes: [identity, { ...identity, pid: 400001, run_id: 'run-b' }] };
  const seen = { inspect: (pid) => ({ ...identity, pid }), kill: (...args) => calls.push(args) };
  assert.deepEqual(owned.stopOwnedProcesses(record, { ...seen, targets: (pid) => [pid] }), [400000]);
  assert.deepEqual(owned.stopOwnedProcesses(record, { ...seen, targets: (pid) => [-pid, -400007] }), [400000]);
  assert.deepEqual(calls, [[400000, 'SIGTERM'], [-400000, 'SIGTERM'], [-400007, 'SIGTERM']], 'a job is stopped with what it started');
});

test('a group that ended or that another user owns stops no teardown, and a job that ended meanwhile counts for none', () => {
  const owned = require('./run-processes.cjs');
  const record = { run_id: 'run-a', tree: '/fixture/tree', processes: [identity] };
  const calls = [];
  const kill = (codes) => (pid) => {
    calls.push(pid);
    if (codes[pid]) throw Object.assign(new Error(codes[pid]), { code: codes[pid] });
  };
  const seen = { inspect: () => identity, targets: () => [-400000, -400007, -400008] };
  assert.deepEqual(owned.stopOwnedProcesses(record, { ...seen, kill: kill({ '-400007': 'EPERM', '-400008': 'ESRCH' }) }), [400000]);
  assert.deepEqual(owned.stopOwnedProcesses(record, { ...seen, kill: kill({ '-400000': 'ESRCH' }) }), []);
  assert.deepEqual(calls, [-400000, -400007, -400008, -400000, -400007, -400008]);
  assert.throws(() => owned.stopOwnedProcesses(record, { ...seen, kill: kill({ '-400000': 'EPERM' }) }), /EPERM/);
});

/** Whether process `pid` still runs: one that ended and that its parent has yet to reap does not. */
function runs(pid) {
  try {
    const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
    return stat[stat.lastIndexOf(')') + 2] !== 'Z';
  } catch (error) {
    return false;
  }
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * A bash that leads a session, as a detached job does, over `script`, which writes the pids it starts to the file
 * `$1`, one word each. Returns its pid, those pids and the record that has process `of(pids)` registered.
 */
async function session(t, script, of = ([leader]) => leader) {
  const dir = fs.realpathSync(tempDir('inferno-session-'));
  const file = path.join(dir, 'pids');
  const child = spawn('bash', ['-c', script, 'job', file], { cwd: dir, stdio: 'ignore', detached: true });
  let pids = [];
  t.after(() => {
    for (const pid of [child.pid, ...pids]) if (runs(pid)) process.kill(pid, 'SIGKILL');
    fs.rmSync(dir, { recursive: true, force: true });
  });
  for (let i = 0; i < 200 && !(fs.existsSync(file) && /\n$/.test(fs.readFileSync(file, 'utf8'))); i += 1) await wait(50);
  pids = fs.readFileSync(file, 'utf8').trim().split(/\s+/).map(Number);
  const owned = require('./run-processes.cjs');
  const entry = { ...owned.processIdentity(of([child.pid, ...pids])), run_id: 'run-a' };
  assert.ok(entry.pid > 1, 'the process to register runs');
  return { dir, child, leader: child.pid, pids, record: { run_id: 'run-a', tree: dir, processes: [entry] } };
}

async function ended(pids) {
  for (let i = 0; i < 200 && pids.some(runs); i += 1) await wait(50);
  return pids.filter(runs);
}

test('a job is stopped with the command it runs, also with one in a group of its own', { skip: !LINUX }, async (t) => {
  const owned = require('./run-processes.cjs');
  // Under job control each command gets a group of its own, as `timeout` gives the one it runs.
  const { leader, pids, record } = await session(t, 'sleep 60 & one=$!; set -m; sleep 61 & echo $one $! > "$1"; wait');
  assert.equal(pids.length, 2);
  assert.deepEqual(owned.stopOwnedProcesses(record), [leader]);
  assert.deepEqual(await ended([leader, ...pids]), []);
});

test('a process that leads its group and no session is stopped alone: the rest of its pipeline is not its own', { skip: !LINUX }, async (t) => {
  const owned = require('./run-processes.cjs');
  const { leader, pids, record } = await session(t, 'set -m; sleep 60 | sleep 61 & echo "$(jobs -p)" $! > "$1"; wait', (all) => all[1]);
  const [first, second] = pids;
  assert.deepEqual(owned.stopOwnedProcesses(record), [first]);
  assert.deepEqual(await ended([first]), []);
  assert.ok(runs(second) && runs(leader), 'what it never started runs on');
});

test('a step that runs inside the job it stops signals that process alone, and never its own group', { skip: !LINUX }, async (t) => {
  const { leader, dir, record } = await session(t, 'mkfifo go; echo $$ > "$1"; bash -c \'read -r _ < go; "$0" step.cjs; true\' "$NODE"; true'
    .replace('"$NODE"', JSON.stringify(process.execPath)));
  writeFile(path.join(dir, 'record.json'), JSON.stringify(record));
  writeFile(path.join(dir, 'step.cjs'), `const calls = [];
require(${JSON.stringify(path.join(__dirname, 'run-processes.cjs'))}).stopOwnedProcesses(require('./record.json'), { kill: (...args) => calls.push(args) });
require(${JSON.stringify(path.join(__dirname, 'test-write.cjs'))}).writeFile('calls.json', JSON.stringify(calls));
`);
  writeFile(path.join(dir, 'go'), '\n');
  assert.deepEqual(await ended([leader]), []);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'calls.json'), 'utf8')), [[leader, 'SIGTERM']]);
});

test('a job that ended leaves its number to nobody known, so what still runs in its group gets no signal', { skip: !LINUX }, async (t) => {
  const owned = require('./run-processes.cjs');
  const { leader, pids, record } = await session(t, 'sleep 60 & echo $! > "$1"; wait');
  process.kill(leader, 'SIGKILL');
  assert.deepEqual(await ended([leader]), []);
  assert.deepEqual(owned.stopOwnedProcesses(record, { kill: () => assert.fail('signalled') }), []);
  assert.ok(pids.every(runs));
});

test('the groups a job is stopped with are those of its session and no other, never 0 or 1', (t) => {
  const owned = require('./run-processes.cjs');
  const groups = { [process.pid]: [90, 90], 500: [500, 500], 501: [501, 500], 502: [501, 500], 503: [0, 500], 504: [1, 500], 505: [505, 505], 506: [90, 90] };
  t.mock.method(fs, 'readdirSync', () => ['self', 'stat', ...Object.keys(groups)]);
  t.mock.method(fs, 'readFileSync', (file) => {
    const [, pid] = /^\/proc\/(\d+)\/stat$/.exec(file);
    return `${pid} (a (b) c) S 1 ${groups[pid].join(' ')} 0 -1`;
  });
  const calls = [];
  const stop = (pid) => owned.stopOwnedProcesses({ run_id: 'run-a', tree: '/fixture/tree', processes: [{ ...identity, pid }] },
    { inspect: () => ({ ...identity, pid }), kill: (...args) => calls.push(args) });
  const stopped = [500, 501, 506].map(stop);
  delete groups[process.pid];
  stopped.push(stop(500));
  t.mock.restoreAll();
  assert.deepEqual(stopped, [[500], [501], [506], [500]]);
  assert.deepEqual(calls.map(([target]) => target), [-500, -501, 501, 506, 500], 'the last one with nothing known of this step itself');
});

test('where no /proc tells the groups apart, as on Windows, the process alone is signalled', { skip: !LINUX }, async (t) => {
  const owned = require('./run-processes.cjs');
  const { leader, record } = await session(t, 'sleep 60 & echo $! > "$1"; wait');
  const calls = [];
  t.mock.method(fs, 'readFileSync', () => { throw Object.assign(new Error('no such file'), { code: 'ENOENT' }); });
  const stopped = owned.stopOwnedProcesses(record, { inspect: () => record.processes[0], kill: (...args) => calls.push(args) });
  t.mock.restoreAll();
  assert.deepEqual([stopped, calls], [[leader], [[leader, 'SIGTERM']]]);
});

test('a tree with no ownership record signals nothing', () => {
  const owned = require('./run-processes.cjs');
  assert.deepEqual(owned.stopOwnedProcesses(null, { kill: () => assert.fail('signalled') }), []);
});

// --- through the CLI -------------------------------------------------------
const STATE = `intents:
  - id: alpha
    title: "Alpha"
    status: pending
    base_branch: main
    depends_on_intents: []
    work_items: []
`;
const CONFIG = `verification:
  finalize:
    - echo always
delivery:
  mode: auto-close
  base_branch: main
`;

function git(cwd, args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}
function write(root, rel, body) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  writeFile(path.join(root, rel), body);
}

function fixture(t) {
  const dir = fs.realpathSync(tempDir('inferno-processes-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const root = path.join(dir, 'app');
  const remote = path.join(dir, 'remote.git');
  git(dir, ['init', '--bare', '-q', remote]);
  git(dir, ['init', '-q', '-b', 'main', root]);
  git(root, ['config', 'user.email', 'test@example.com']);
  git(root, ['config', 'user.name', 'Test']);
  write(root, 'src/a.ts', 'export const a = 1;\n');
  write(root, '.specs-inferno/state.yaml', STATE);
  write(root, '.specs-inferno/config.yaml', CONFIG);
  git(root, ['add', '-A']);
  git(root, ['commit', '-qm', 'init']);
  git(root, ['remote', 'add', 'origin', remote]);
  git(root, ['push', '-qu', 'origin', 'main']);
  // CLAUDE_BUILD_WRAPPED is claude-build's nested-call marker: a fake command runs as is and never queues on the machine-wide build lock.
  const env = { ...process.env, CLAUDE_BUILD_WRAPPED: '1', XDG_CACHE_HOME: path.join(dir, 'cache'), INFERNO_FLOW_BUDGET: path.join(dir, 'no-budget') };
  const run = (args, node = []) => {
    reviewBefore(args, root);
    const result = spawnSync(process.execPath, [...node, RUN, ...args], { cwd: root, encoding: 'utf8', env });
    return { code: result.status, out: result.stdout || '', err: result.stderr || '' };
  };
  return { dir, root, run };
}

/** Claim alpha, open its worktree, close the intent in it and pass the gate. */
function closed(t) {
  const fx = fixture(t);
  assert.equal(fx.run(['claim', 'alpha']).code, 0);
  const made = JSON.parse(fx.run(['worktree', 'alpha', '--json']).out);
  const state = path.join(made.path, '.specs-inferno/state.yaml');
  execFileSync(process.execPath, [WRITER, 'close-intent', '--intent', 'alpha', '--file', state], { cwd: made.path, env: { ...process.env, SPECSMD_INFERNO_JOURNAL: 'off' } });
  write(made.path, 'src/a.ts', 'export const a = 7;\n');
  git(made.path, ['commit', '-qam', 'the work and the close']);
  const gated = fx.run(['gate', '--tree', made.path]);
  assert.equal(gated.code, 0, gated.out + gated.err);
  return { ...fx, tree: made.path, branch: made.branch };
}

function sleeper(t, cwd) {
  const child = spawn('sleep', ['60'], { cwd, stdio: 'ignore' });
  const exited = new Promise((resolve) => child.on('exit', (code, signal) => resolve(signal || code)));
  t.after(() => { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); });
  return { child, exited };
}
const settle = (promise, ms) => Promise.race([promise, new Promise((resolve) => setTimeout(() => resolve('running'), ms))]);

test('ship stops the process the run registered and leaves an unregistered one in the tree alone', { skip: !LINUX }, async (t) => {
  const fx = closed(t);
  const registered = sleeper(t, fx.tree);
  const stranger = sleeper(t, path.join(fx.tree, 'src'));
  await new Promise((resolve) => setTimeout(resolve, 100));
  const added = fx.run(['register-process', String(registered.child.pid), '--tree', fx.tree, '--run-id', fx.branch]);
  assert.equal(added.code, 0, added.out + added.err);

  const shipped = fx.run(['ship', 'alpha', '--tree', fx.tree]);
  assert.equal(shipped.code, 0, shipped.out + shipped.err);
  assert.match(shipped.out, /stopped 1 process/);
  assert.equal(await settle(registered.exited, 5000), 'SIGTERM');
  assert.equal(await settle(stranger.exited, 300), 'running');
});

test('register-process refuses another run and a process outside the tree', { skip: !LINUX }, async (t) => {
  const fx = fixture(t);
  assert.equal(fx.run(['claim', 'alpha']).code, 0);
  const made = JSON.parse(fx.run(['worktree', 'alpha', '--json']).out);
  const inside = sleeper(t, made.path);
  const outside = sleeper(t, fx.dir);
  await new Promise((resolve) => setTimeout(resolve, 100));
  const wrongRun = fx.run(['register-process', String(inside.child.pid), '--tree', made.path, '--run-id', 'inferno-intent/alpha-other']);
  assert.equal(wrongRun.code, 2);
  assert.match(wrongRun.err, /PROCESS_OWNER/);
  const foreign = fx.run(['register-process', String(outside.child.pid), '--tree', made.path, '--run-id', made.branch]);
  assert.equal(foreign.code, 2);
  assert.match(foreign.err, /PROCESS_OWNER/);
});

test('ship refuses the primary checkout before any merge, push or signal', (t) => {
  const fx = fixture(t);
  write(fx.root, '.specs-inferno/state.yaml', STATE.replace('status: pending', 'status: completed'));
  git(fx.root, ['commit', '-qam', 'completed in the primary ledger']);
  const head = git(fx.root, ['rev-parse', 'HEAD']);
  const result = fx.run(['ship', 'alpha', '--tree', fx.root]);
  assert.equal(result.code, 2, result.out + result.err);
  assert.match(result.err, /primary checkout/);
  assert.equal(git(fx.root, ['rev-parse', 'HEAD']), head);
});

test('ship refuses the worktree of another intent', (t) => {
  const fx = fixture(t);
  const foreign = path.join(fx.dir, 'foreign');
  git(fx.root, ['worktree', 'add', '-q', '-b', 'inferno-intent/beta-00000000T000000Z', foreign]);
  const result = fx.run(['ship', 'alpha', '--tree', foreign]);
  assert.equal(result.code, 2, result.out + result.err);
  assert.match(result.err, /not the worktree of alpha/);
});

test('gate --detach registers the gate process under the run that owns the tree', { skip: !LINUX }, (t) => {
  const fx = fixture(t);
  assert.equal(fx.run(['claim', 'alpha']).code, 0);
  const made = JSON.parse(fx.run(['worktree', 'alpha', '--json']).out);
  const started = fx.run(['gate', '--detach', '--tree', made.path, '--json']);
  assert.equal(started.code, 0, started.out + started.err);
  const job = JSON.parse(started.out);
  const file = path.resolve(made.path, git(made.path, ['rev-parse', '--git-path', 'inferno-processes.json']));
  const record = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.ok(record.processes.some((entry) => entry.pid === job.pid && entry.run_id === record.run_id), JSON.stringify(record));
  assert.equal(fx.run(['gate', '--wait', '--tree', made.path, '--minutes', '0.5']).code, 0);
});

test('ship refuses a worktree of another repository', (t) => {
  const fx = fixture(t);
  const other = path.join(fx.dir, 'other');
  git(fx.dir, ['init', '-q', '-b', 'main', other]);
  git(other, ['config', 'user.email', 'test@example.com']);
  git(other, ['config', 'user.name', 'Test']);
  write(other, '.specs-inferno/state.yaml', STATE.replace('status: pending', 'status: completed'));
  write(other, '.specs-inferno/config.yaml', CONFIG);
  git(other, ['add', '-A']);
  git(other, ['commit', '-qm', 'init']);
  const foreign = path.join(fx.dir, 'other-alpha');
  git(other, ['worktree', 'add', '-q', '-b', 'inferno-intent/alpha-00000000T000000Z', foreign]);
  const heads = [git(fx.root, ['rev-parse', 'HEAD']), git(other, ['rev-parse', 'HEAD']), git(foreign, ['rev-parse', 'HEAD'])];
  const result = fx.run(['ship', 'alpha', '--tree', foreign]);
  assert.equal(result.code, 2, result.out + result.err);
  assert.match(result.err, /another repository/);
  assert.deepEqual([git(fx.root, ['rev-parse', 'HEAD']), git(other, ['rev-parse', 'HEAD']), git(foreign, ['rev-parse', 'HEAD'])], heads);
});

test('a system without /proc registers nothing and does not fail', (t) => {
  const fx = fixture(t);
  assert.equal(fx.run(['claim', 'alpha']).code, 0);
  const made = JSON.parse(fx.run(['worktree', 'alpha', '--json']).out);
  const owned = require('./run-processes.cjs');
  const before = owned.loadOwnership(made.path);
  const result = owned.registerProcess(made.path, 400000, made.branch, { proc: false, inspect: () => assert.fail('inspected') });
  assert.equal(result, null);
  assert.deepEqual(owned.loadOwnership(made.path), before);
});

test('register-process on a system without /proc exits 0, says teardown stops nothing and writes no record', (t) => {
  const fx = fixture(t);
  assert.equal(fx.run(['claim', 'alpha']).code, 0);
  const made = JSON.parse(fx.run(['worktree', 'alpha', '--json']).out);
  const noProc = path.join(fx.dir, 'no-proc.cjs');
  writeFile(noProc, `const fs = require('node:fs');
const existsSync = fs.existsSync;
fs.existsSync = (file) => file !== '/proc/self/stat' && existsSync(file);
`);
  const owned = require('./run-processes.cjs');
  const before = owned.loadOwnership(made.path);
  const result = fx.run(['register-process', '400000', '--tree', made.path, '--run-id', made.branch], ['--require', noProc]);
  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, /this system cannot record process identities, so teardown stops nothing/);
  assert.deepEqual(owned.loadOwnership(made.path), before);
});
