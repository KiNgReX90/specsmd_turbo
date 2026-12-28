const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const { BRANCH, cacheOf, commit, config, fixture, git, passed, run, touch, whole, write } = require('./run-lanes-fixture.cjs');
const jobs = require('./run-jobs.cjs');
const lib = require('./run-lib.cjs');
const { ownerOf } = require('./run-mutate-journal.cjs');
const { supersede } = require('./run-supersede.cjs');
const slot = require('./run-slot.cjs');
const { writeFile } = require('./test-write.cjs');

const LINUX = process.platform === 'linux' && fs.existsSync('/proc/self/stat');

/** The stop stub: writes its INFERNO_* environment to the stop-env file outside the tree, prints a verdict, exits with its argument. */
const STOP = `const { writeFile } = require(${JSON.stringify(path.join(__dirname, 'test-write.cjs'))});
const code = Number(process.argv[2]);
const seen = Object.keys(process.env).filter((key) => key.startsWith('INFERNO_')).sort();
writeFile('../stop-env', seen.map((key) => key + '=' + process.env[key] + '\\n').join(''));
console.log(code === 0 ? 'the walk is gone' : 'the walk still holds the machine lock');
process.exit(code);
`;

const withStop = (code) => config({ smoke: 'wait' }, [whole], ['src/**'], { smoke: { stop: `node stop.cjs ${code}` } });
const slotted = `${withStop(0)}  merge_slot: true\n`;

/**
 * A lane that leaves a child in its process group which ignores SIGTERM: the child writes its pid
 * to the trap-pid file outside the tree once its handler is set, and both end once the tree is gone.
 */
const TRAP_CHILD = `const { writeFile } = require(${JSON.stringify(path.join(__dirname, 'test-write.cjs'))});
process.on('SIGTERM', () => {});
writeFile('../trap-pid', String(process.pid));
setInterval(() => { if (!require('node:fs').existsSync('trap.cjs')) process.exit(0); }, 100);
`;
const TRAP = `const fs = require('node:fs');
require('node:child_process').spawn(process.execPath, ['-e', ${JSON.stringify(TRAP_CHILD)}], { stdio: 'ignore' });
setInterval(() => { if (!fs.existsSync('trap.cjs')) process.exit(0); }, 100);
`;

/** Poll until `ready` holds, up to `seconds`. */
function until(ready, what, seconds = 5) {
  for (let i = 0; i < seconds * 20 && !ready(); i += 1) jobs.sleepSync(50);
  assert.ok(ready(), what);
}

/** Gone, or a zombie no signal reaches: either way it walks no more. */
function gone(pid) {
  try {
    process.kill(pid, 0);
  } catch (error) {
    return error.code === 'ESRCH';
  }
  try {
    return /^\d+ \(.*\) Z/.test(fs.readFileSync(`/proc/${pid}/stat`, 'utf8'));
  } catch (error) {
    return true;
  }
}

/** Point this process's slot reads at the fixture cache, as the runs see it. */
function slotCache(t, f) {
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  t.after(() => {
    if (before === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = before;
  });
}

const holders = (f) => slot.queue(f.tree).tickets.map((ticket) => ticket.holder);

/**
 * A tree whose smoke lane walks (holds) after a gate on a change to src/. The gate job ends on its
 * own once its finalize commands pass; it is waited out here, because while it runs it holds the
 * tree's git index and a supersede refuses with a gate running.
 */
function walking(t, source = withStop(0)) {
  const f = fixture(t, source);
  write(f.tree, 'stop.cjs', STOP);
  touch(f);
  passed(run(f, 'gate', '--detach'));
  const lane = laneJob(f);
  assert.ok(jobs.alive(lane), 'the smoke lane walks');
  const gateJob = JSON.parse(fs.readFileSync(path.join(cacheOf(f), 'gate-job.json'), 'utf8'));
  until(() => !jobs.alive(gateJob), 'the gate job ends', 60);
  return { f, lane, gateJob };
}

const laneJob = (f) => JSON.parse(fs.readFileSync(path.join(cacheOf(f), 'lane-smoke-job.json'), 'utf8'));
const stopEnv = (f) => fs.readFileSync(path.join(path.dirname(f.tree), 'stop-env'), 'utf8');
const pending = (f) => path.join(cacheOf(f), 'supersede-pending.json');

test('supersede stops a walking lane whose scope the fix touched and starts the gate on the fix', { skip: !LINUX }, (t) => {
  const { f, lane } = walking(t);
  assert.equal(lane.head, git(f.tree, 'rev-parse', 'HEAD'), 'the lane job records the head it walks');
  const runFile = path.join(cacheOf(f), 'lane-smoke-job.run.json');
  const walk = () => jobs.readJson(runFile);
  until(() => walk() && Date.parse(walk().started) >= Date.parse(lane.started), 'the lane names the log it walks into');
  const walkLog = walk().log;
  assert.notEqual(walkLog, lane.log, 'the walk log is not the job log');
  touch(f);
  const result = run(f, 'gate', '--detach', '--supersede');
  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, new RegExp(`superseded smoke lane pid ${lane.pid}: stopped, proven by its stop check`));
  assert.match(result.out, /gate started pid \d+/);
  assert.equal(jobs.alive(lane), false, 'the old lane is dead');
  const env = stopEnv(f);
  assert.match(env, /^INFERNO_LANE=smoke$/m);
  assert.match(env, new RegExp(`^INFERNO_LANE_PID=${lane.pid}$`, 'm'));
  assert.ok(env.split('\n').includes(`INFERNO_LANE_LOG=${walkLog}`), env);
  assert.match(env, /^INFERNO_GATE_CONFIG=\.specs-inferno\/config\.yaml$/m);
  const next = laneJob(f);
  assert.notEqual(next.pid, lane.pid, 'a new lane walks the fix');
  assert.equal(next.head, git(f.tree, 'rev-parse', 'HEAD'));
  assert.equal(fs.existsSync(pending(f)), false);
});

test("a supersede stops no other tree's runner that has the pid of this tree's ended gate by now", { skip: !LINUX }, (t) => {
  const { f, lane, gateJob } = walking(t);
  // It leads its own group, as every job does that a session detached.
  const other = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)', 'run.cjs'], { detached: true, stdio: 'ignore' });
  t.after(() => other.kill('SIGKILL'));
  until(() => jobs.alive({ pid: other.pid }), 'the other runner runs');
  writeFile(path.join(cacheOf(f), 'gate-job.json'), JSON.stringify({ ...gateJob, pid: other.pid }));
  touch(f);
  const result = run(f, 'gate', '--detach', '--supersede');
  assert.equal(gone(other.pid), false, 'the other runner works on');
  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, new RegExp(`superseded smoke lane pid ${lane.pid}: stopped, proven by its stop check`));
});

test('a supersede stops a lane that the version before started, whose job file holds no start time', { skip: !LINUX }, (t) => {
  const { f, lane: { start, ...older } } = walking(t);
  writeFile(path.join(cacheOf(f), 'lane-smoke-job.json'), JSON.stringify(older));
  touch(f);
  const result = run(f, 'gate', '--detach', '--supersede');
  assert.equal(result.code, 0, result.out + result.err);
  assert.ok(gone(older.pid), 'the old lane is dead');
});

// No test can have the kernel give a number out again, so from one call of the supersede on /proc names another start time for it here.
const TAKEN = [
  ['between the read that found it running and the first signal', '', lib, 'gitLines', ([, args]) => args[0] === 'diff'],
  ['while the supersede waits for it to end', "process.on('SIGTERM', () => {});", jobs, 'sleepSync', () => true],
];
for (const [when, deaf, module, call, from] of TAKEN) {
  test(`a supersede signals no process that got the pid of a lane ${when}`, { skip: !LINUX }, (t) => {
    const f = fixture(t, withStop(0));
    write(f.tree, 'stop.cjs', STOP);
    touch(f);
    slotCache(t, f);
    const up = path.join(path.dirname(f.tree), 'up');
    const other = spawn(process.execPath, ['-e', `${deaf}require(${JSON.stringify(path.join(__dirname, 'test-write.cjs'))}).writeFile(${JSON.stringify(up)}, ''); setInterval(() => {}, 1000)`, 'run.cjs'],
      { detached: true, stdio: 'ignore' });
    t.after(() => other.kill('SIGKILL'));
    until(() => fs.existsSync(up), 'the other process is up', 60);
    const { pid, start } = ownerOf(other.pid);
    fs.mkdirSync(cacheOf(f), { recursive: true });
    writeFile(path.join(cacheOf(f), 'lane-smoke-job.json'), JSON.stringify({ pid, start, lane: 'smoke', head: git(f.tree, 'rev-parse', 'HEAD'), started: new Date().toISOString() }));
    touch(f);
    let taken = false;
    const [read, called] = [fs.readFileSync, module[call]];
    t.mock.method(fs, 'readFileSync', (file, ...rest) => (taken && file === `/proc/${pid}/stat` ? read(file, ...rest).replace(` ${start} `, ' 1 ') : read(file, ...rest)));
    t.mock.method(module, call, (...args) => {
      taken = taken || from(args);
      return called(...args);
    });
    // The stop check reads its lane from this process's environment.
    t.after(() => Object.keys(process.env).filter((key) => key.startsWith('INFERNO_')).forEach((key) => delete process.env[key]));
    assert.deepEqual(supersede(f.tree, lib.readConfig(f.tree)), [`superseded smoke lane pid ${pid}: stopped, proven by its stop check`]);
    assert.ok(taken);
    assert.equal(gone(pid), false, 'the other process works on');
  });
}

test("a fix outside every running lane's scope is refused and the lane walks on", { skip: !LINUX }, (t) => {
  const { f, lane } = walking(t);
  touch(f, 'docs/readme.txt');
  const result = run(f, 'gate', '--detach', '--supersede');
  assert.equal(result.code, 2, result.out + result.err);
  assert.match(result.err, /the fix changes nothing a running lane proves; wait for it: node \S+run\.cjs gate --wait/);
  assert.ok(jobs.alive(lane), 'the lane walks on');
});

test("a fix that moves a file out of a running lane's scope supersedes the lane", { skip: !LINUX }, (t) => {
  const { f, lane } = walking(t);
  git(f.tree, 'mv', 'src/input.txt', 'docs/input.txt');
  commit(f.tree, 'the input moves to the docs');
  const result = run(f, 'gate', '--detach', '--supersede');
  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, new RegExp(`superseded smoke lane pid ${lane.pid}: stopped, proven by its stop check`));
});

test("the fixture's cleanup ends every job a test detached before it removes the tree", { skip: !LINUX }, () => {
  const cleanups = [];
  const { f, lane, gateJob } = walking({ after: (fn) => cleanups.push(fn) });
  for (const cleanup of cleanups) cleanup();
  for (const job of [gateJob, lane]) assert.ok(gone(job.pid), `the job ${job.pid} writes no more`);
  assert.equal(fs.existsSync(path.dirname(f.tree)), false, 'the fixture dir is gone');
});

/**
 * A process of the test's own whose lane job file sits in the fixture's cache, and the fixture's
 * cleanup run; returns whether the process outlived it. The test ends the process by its pid.
 */
function outlivesCleanup(t, options) {
  const cleanups = [];
  const f = fixture({ after: (fn) => cleanups.push(fn) });
  const stranger = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)', 'run.cjs'], {
    cwd: options.cwd(f), detached: options.detached, stdio: 'ignore',
  });
  t.after(() => stranger.kill('SIGKILL'));
  until(() => jobs.alive({ pid: stranger.pid }), 'the stranger runs');
  fs.mkdirSync(cacheOf(f), { recursive: true });
  writeFile(path.join(cacheOf(f), 'lane-smoke-job.json'), JSON.stringify({ pid: stranger.pid, lane: 'smoke' }));
  for (const cleanup of cleanups) cleanup();
  return jobs.alive({ pid: stranger.pid });
}

test("the fixture's cleanup leaves a process that does not lead its own group", { skip: !LINUX }, (t) => {
  assert.ok(outlivesCleanup(t, { cwd: (f) => f.tree, detached: false }), 'a process in the test runner\'s group is never signalled');
});

test("the fixture's cleanup leaves a group leader that runs outside the fixture's tree", { skip: !LINUX }, (t) => {
  assert.ok(outlivesCleanup(t, { cwd: () => __dirname, detached: true }), 'a group of another tree is never signalled');
});

test('a running lane with no stop is refused before any signal', { skip: !LINUX }, (t) => {
  const { f, lane } = walking(t, config({ smoke: 'wait' }));
  touch(f);
  const result = run(f, 'gate', '--detach', '--supersede');
  assert.equal(result.code, 2, result.out + result.err);
  assert.match(result.err, /cannot prove the smoke lane stopped: set verification\.smoke\.stop/);
  assert.ok(jobs.alive(lane), 'the lane walks on');
});

test('a failing stop keeps the supersede pending and a plain detach refuses', { skip: !LINUX }, (t) => {
  const { f, lane } = walking(t, withStop(1));
  touch(f);
  const failed = run(f, 'gate', '--detach', '--supersede');
  assert.equal(failed.code, 2, failed.out + failed.err);
  assert.match(failed.err, /the smoke lane's stop exited 1: the walk still holds the machine lock/);
  assert.match(failed.err, /log \S+\.log/);
  assert.ok(fs.existsSync(pending(f)), 'the supersede stays pending');
  const plain = run(f, 'gate', '--detach');
  assert.equal(plain.code, 2, plain.out + plain.err);
  assert.match(plain.err, /a superseded lane is not proven stopped: run \S*run\.cjs gate --detach --supersede --tree \S+/);
  write(f.tree, '.specs-inferno/config.yaml', fs.readFileSync(path.join(f.tree, '.specs-inferno/config.yaml'), 'utf8').replace('stop.cjs 1', 'stop.cjs 0'));
  commit(f.tree, 'the stop check passes');
  const again = run(f, 'gate', '--detach', '--supersede');
  assert.equal(again.code, 0, again.out + again.err);
  assert.match(again.out, new RegExp(`superseded smoke lane pid ${lane.pid}: stopped, proven by its stop check`));
  assert.match(again.out, /gate started pid \d+/);
  assert.equal(fs.existsSync(pending(f)), false);
});

test('a running job without head is refused', { skip: !LINUX }, async (t) => {
  const f = fixture(t, withStop(0));
  write(f.tree, 'stop.cjs', STOP);
  touch(f);
  const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 15000)', 'run.cjs'], { stdio: 'ignore' });
  t.after(() => child.kill('SIGKILL'));
  await new Promise((resolve) => setTimeout(resolve, 200));
  fs.mkdirSync(cacheOf(f), { recursive: true });
  writeFile(path.join(cacheOf(f), 'lane-smoke-job.json'), JSON.stringify({ pid: child.pid, lane: 'smoke', started: new Date().toISOString() }));
  const result = run(f, 'gate', '--detach', '--supersede');
  assert.equal(result.code, 2, result.out + result.err);
  assert.match(result.err, /the running gate predates supersede; wait for it: node \S+run\.cjs gate --wait/);
  assert.ok(jobs.alive({ pid: child.pid }), 'nothing was signalled');
});

test('--supersede without --detach is a usage error, and with no lane running there is nothing to supersede', (t) => {
  const f = fixture(t, withStop(0));
  write(f.tree, 'stop.cjs', STOP);
  touch(f);
  const usage = run(f, 'gate', '--supersede');
  assert.equal(usage.code, 1, usage.out + usage.err);
  assert.match(usage.err, /gate takes --supersede only with --detach/);
  const idle = run(f, 'gate', '--detach', '--supersede');
  assert.equal(idle.code, 2, idle.out + idle.err);
  assert.match(idle.err, /nothing to supersede: no lane of this tree is running/);
});

test('a lane child that ignores SIGTERM is killed before the gate restarts', { skip: !LINUX }, (t) => {
  const f = fixture(t, withStop(0).replace('node lane.cjs smoke wait', 'node trap.cjs'));
  write(f.tree, 'stop.cjs', STOP);
  write(f.tree, 'trap.cjs', TRAP);
  touch(f);
  const trapPid = path.join(path.dirname(f.tree), 'trap-pid');
  passed(run(f, 'gate', '--detach'));
  until(() => fs.existsSync(trapPid), 'the trapping child is up');
  const child = Number(fs.readFileSync(trapPid, 'utf8'));
  t.after(() => {
    for (const pid of [child, Number(fs.existsSync(trapPid) ? fs.readFileSync(trapPid, 'utf8') : 0)]) {
      try {
        if (pid > 1) process.kill(pid, 'SIGKILL');
      } catch (error) {
        // already gone
      }
    }
  });
  touch(f);
  const result = run(f, 'gate', '--detach', '--supersede');
  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, /superseded smoke lane pid \d+: stopped, proven by its stop check/);
  assert.ok(gone(child), `the child ${child} that ignored SIGTERM is dead`);
});

test('a running gate with no lane keeps GATE_RUNNING', { skip: !LINUX }, (t) => {
  const f = fixture(t, config({ smoke: 'wait' }, ['node lane.cjs fin wait'], ['docs/**'], { smoke: { stop: 'node stop.cjs 0' } }));
  write(f.tree, 'stop.cjs', STOP);
  touch(f);
  passed(run(f, 'gate', '--detach'));
  const gateJob = JSON.parse(fs.readFileSync(path.join(cacheOf(f), 'gate-job.json'), 'utf8'));
  const result = run(f, 'gate', '--detach', '--supersede');
  assert.equal(result.code, 2, result.out + result.err);
  assert.match(result.err, /a gate is already running for this tree/);
  assert.ok(jobs.alive(gateJob), 'the gate walks on');
});

test("supersede releases the tree's ticket and the new gate queues behind the holder that waited", { skip: !LINUX }, (t) => {
  const { f, lane } = walking(t, slotted);
  slotCache(t, f);
  assert.equal(run(f, 'slot', '--take', '--holder', 'other').code, 4);
  touch(f);
  const result = run(f, 'gate', '--detach', '--supersede');
  assert.equal(result.code, 4, result.out + result.err);
  assert.match(result.out, new RegExp(`superseded smoke lane pid ${lane.pid}: stopped, proven by its stop check`));
  assert.match(result.out, /queued behind other/);
  assert.deepEqual(holders(f), ['other', BRANCH]);
});

test("a lanes-only supersede keeps the driver's ticket", { skip: !LINUX }, (t) => {
  const f = fixture(t, slotted);
  slotCache(t, f);
  write(f.tree, 'stop.cjs', STOP);
  touch(f);
  passed(run(f, 'slot', '--take', '--holder', BRANCH));
  passed(run(f, 'gate', '--detach', '--lanes-only'));
  const lane = laneJob(f);
  assert.ok(jobs.alive(lane), 'the smoke lane walks');
  touch(f);
  const result = run(f, 'gate', '--detach', '--lanes-only', '--supersede');
  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, new RegExp(`superseded smoke lane pid ${lane.pid}: stopped, proven by its stop check`));
  assert.notEqual(laneJob(f).pid, lane.pid, 'a new lane walks the fix');
  assert.deepEqual(holders(f), [BRANCH]);
});

test('a rerun never signals a recorded group no job file of the tree names', { skip: !LINUX }, async (t) => {
  const f = fixture(t, withStop(0));
  write(f.tree, 'stop.cjs', STOP);
  touch(f);
  const stranger = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 15000)'], { detached: true, stdio: 'ignore' });
  t.after(() => stranger.kill('SIGKILL'));
  await new Promise((resolve) => setTimeout(resolve, 200));
  fs.mkdirSync(cacheOf(f), { recursive: true });
  writeFile(pending(f), JSON.stringify({
    lanes: [{ lane: 'smoke', pid: stranger.pid, log: path.join(cacheOf(f), 'lane-smoke-job.log') }], groups: [stranger.pid], started: new Date().toISOString(),
  }));
  const result = run(f, 'gate', '--detach', '--supersede');
  assert.equal(result.code, 2, result.out + result.err);
  assert.match(result.err, new RegExp(`process group ${stranger.pid} still has members \\(pid ([\\d, ]*\\b)?${stranger.pid}\\b[\\d, ]*\\) ` +
    'and no live job of this tree leads it; no signal sent\\. Stop them, then run: \\S*run\\.cjs gate --detach --supersede --tree \\S+'));
  assert.ok(fs.existsSync(pending(f)), 'the supersede stays pending');
  assert.equal(gone(stranger.pid), false, 'the stranger survives');
});
