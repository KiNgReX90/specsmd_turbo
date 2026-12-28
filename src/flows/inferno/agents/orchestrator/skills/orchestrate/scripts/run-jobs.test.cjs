const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const { config, fixture, passed, run, touch } = require('./run-lanes-fixture.cjs');
const jobs = require('./run-jobs.cjs');
const processes = require('./run-processes.cjs');
const { writeFile } = require('./test-write.cjs');

// Pids go round, so a job file names its process by its start time too, and every step that asks whether a job runs reads it here.

const LINUX = process.platform === 'linux' && fs.existsSync('/proc/self/stat');

/** The state and the start time of a process, as /proc gives them. */
function statOf(pid) {
  const fields = fs.readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ').pop().split(' ');
  return { state: fields[0], start: fields[19] };
}

/** This process's job files are the fixture's until the test ends. */
function inCache(t, f) {
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  t.after(() => {
    if (before === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = before;
  });
}

test('a job file that holds no start time reads by its pid until its result reads as JSON', { skip: !LINUX }, (t) => {
  const f = fixture(t);
  const other = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)', 'run.cjs'], { stdio: 'ignore' });
  t.after(() => other.kill('SIGKILL'));
  const result = path.join(path.dirname(f.tree), 'job.result.json');
  const runs = () => [{}, { start: null }].map((start) => jobs.alive({ pid: other.pid, ...start, result }));
  assert.deepEqual(runs(), [true, true], 'no result');
  for (const [text, running] of [['', true], ['{"ok":tr', true], ['{"ok":true}\n', false]]) {
    writeFile(result, text);
    assert.deepEqual(runs(), [running, running], JSON.stringify(text));
  }
  // Its own start time decides, whatever its result says.
  const { start } = statOf(other.pid);
  assert.equal(jobs.alive({ pid: other.pid, start, result }), true);
  assert.equal(jobs.alive({ pid: other.pid, start: `${start}0`, result: `${result}.none` }), false);
});

test('a job reads as running from its start on, and the result of the one before it is gone before its own file stands', { skip: !LINUX }, (t) => {
  const f = fixture(t, config({ smoke: 'wait' }));
  inCache(t, f);
  const paths = jobs.jobPaths(f.tree, 'smoke');
  const before = { pid: 1, start: '1', lane: 'smoke', result: paths.result };
  fs.mkdirSync(path.dirname(paths.job), { recursive: true });
  writeFile(paths.job, JSON.stringify(before));
  writeFile(paths.result, '{"lane":"smoke","result":"green"}\n');
  const seen = [];
  const load = processes.loadOwnership;
  t.mock.method(processes, 'loadOwnership', (home) => {
    seen.push([fs.readFileSync(paths.result, 'utf8'), jobs.readJson(paths.job)]);
    return load(home);
  });
  const job = jobs.detach(f.tree, ['gate', '--lane', 'smoke', '--tree', f.tree, '--json'], paths, { lane: 'smoke' });
  assert.equal(jobs.alive(job), true);
  assert.deepEqual(seen, [['', before]]);
  assert.deepEqual(jobs.readJson(paths.job), job);
  assert.equal(job.start, statOf(job.pid).start);
  const { start, ...older } = job;
  assert.equal(jobs.alive(older), true, 'as the version before wrote it');
});

test('a job that ended before its file was written holds its start time, reads as ended, and keeps no start out', { skip: !LINUX }, (t) => {
  const f = fixture(t);
  touch(f, 'docs/readme.txt');
  inCache(t, f);
  const paths = jobs.jobPaths(f.tree);
  // This process blocks from the start on, so the job it started stays a zombie until the test ends.
  t.mock.method(processes, 'processIdentity', (pid) => {
    for (let i = 0; i < 1200 && statOf(pid).state !== 'Z'; i += 1) jobs.sleepSync(50);
    return null;
  });
  const job = jobs.detach(f.tree, ['gate', '--lane', 'none', '--tree', f.tree], paths, { config: '.specs-inferno/config.yaml', lanes: [] });
  assert.deepEqual(statOf(job.pid), { state: 'Z', start: job.start });
  assert.equal(jobs.alive(job), false);
  const waited = run(f, 'gate', '--wait', '--minutes', '0');
  assert.equal(waited.code, 2, waited.out + waited.err);
  assert.match(waited.out, new RegExp(`^gate process ${job.pid} ended without a result -> `, 'm'));
  assert.match(waited.out, /^ERROR \[NO_LANE\] /m);
  passed(run(f, 'gate', '--detach'));
});
