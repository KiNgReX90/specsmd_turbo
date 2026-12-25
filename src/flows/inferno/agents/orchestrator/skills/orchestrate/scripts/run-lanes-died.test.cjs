'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const jobs = require('./run-jobs.cjs');
const slot = require('./run-slot.cjs');
const { BRANCH, cacheOf, config, fixture, passed, red, run, touch } = require('./run-lanes-fixture.cjs');
const { writeFile } = require('./test-write.cjs');

// A reboot or an out-of-memory kill ends a gate, an early check or a lane with no result. That says
// nothing of the code, and as a red it sent a builder after nothing: such a wait exits 5, no verdict,
// and ends on the call that starts it again, as a verify-item or an integrate that died does.

const HOLD = 'node proof.cjs hold';
const shown = (result) => result.out + result.err;
const wait = (f, minutes = '1') => run(f, 'gate', '--wait', '--minutes', minutes);
const jobOf = (f, name) => jobs.readJson(path.join(cacheOf(f), `${name}-job.json`));

/** Kill one job the test detached, by the pid of its own job file, and wait until it is gone. */
function killed(f, name) {
  const job = jobOf(f, name);
  process.kill(-job.pid, 'SIGKILL');
  for (let i = 0; i < 200 && jobs.alive(job); i += 1) jobs.sleepSync(25);
  assert.ok(!jobs.alive(job));
  return job;
}

const until = (done) => { for (let i = 0; i < 400 && !done(); i += 1) jobs.sleepSync(25); assert.ok(done()); };

/** The last line of a wait that reached no verdict, run as printed through a shell. */
function again(f, result, flags) {
  const last = result.out.trim().split('\n').pop();
  const call = /^start it again with: run\.cjs (.*)$/.exec(last);
  assert.ok(call, shown(result));
  assert.equal(call[1], `gate --detach${flags} --tree ${f.tree}`);
  const started = spawnSync('sh', ['-c', `node ${path.join(__dirname, 'run.cjs')} ${call[1]}`], {
    cwd: path.dirname(f.tree), encoding: 'utf8', env: { ...process.env, CLAUDE_BUILD_WRAPPED: '1', XDG_CACHE_HOME: f.cache },
  });
  assert.equal(started.status, 0, started.stdout + started.stderr);
}

test('a lane process that died without a result is no verdict, and the wait ends on the start of the gate', (t) => {
  const f = fixture(t, config({ windows: 'wait' }));
  touch(f);
  passed(run(f, 'gate', '--detach'));
  until(() => !jobs.alive(jobOf(f, 'gate')));
  const job = killed(f, 'lane-windows');
  writeFile(f.release, '');
  const result = wait(f);
  assert.equal(result.code, 5, shown(result));
  assert.match(result.out, new RegExp(`^lane windows process ${job.pid} ended without a result -> ${job.log}$`, 'm'));
  again(f, result, '');
  passed(wait(f));
});

test('a gate process that died without a result is no verdict, and releases its ticket as a red does', (t) => {
  const f = fixture(t, `${config({}, [HOLD])}  merge_slot: true\n`);
  touch(f);
  passed(run(f, 'gate', '--detach'));
  const job = killed(f, 'gate');
  assert.deepEqual(slot.queue(f.tree).tickets.map((ticket) => ticket.holder), [BRANCH]);
  const result = wait(f);
  assert.equal(result.code, 5, shown(result));
  assert.match(result.out, new RegExp(`^gate process ${job.pid} ended without a result -> ${job.log}$`, 'm'));
  assert.deepEqual(slot.queue(f.tree).tickets, []);
  writeFile(f.release, '');
  again(f, result, '');
  passed(wait(f));
});

test('a true red of a lane or of a command wins over a process that died, whichever died', (t) => {
  const f = fixture(t, config({ smoke: '10', windows: 'wait' }, [HOLD]));
  touch(f);
  passed(run(f, 'gate', '--detach'));
  killed(f, 'gate');
  const byLane = wait(f);
  assert.equal(byLane.code, 2, shown(byLane));
  assert.match(byLane.out, /^RED lane smoke: product red \(exit 10\)/m);
  assert.match(byLane.out, /^gate process \d+ ended without a result -> /m);
  assert.doesNotMatch(byLane.out, /start it again with/, 'the red goes to its builder first');

  const g = fixture(t, config({ windows: 'wait' }, [red]));
  touch(g);
  passed(run(g, 'gate', '--detach'));
  until(() => !jobs.alive(jobOf(g, 'gate')));
  killed(g, 'lane-windows');
  const byCommand = wait(g);
  assert.equal(byCommand.code, 2, shown(byCommand));
  assert.match(byCommand.out, new RegExp(`^FAIL \\d+s ${red} `, 'm'));
});

test('a lane that printed its red line before it died keeps that red until a commit follows', (t) => {
  const f = fixture(t, config({ smoke: 'redwait' }, undefined, undefined, { smoke: { red_line: '"^PRODUCT RED "' } }));
  touch(f);
  passed(run(f, 'gate', '--detach'));
  until(() => /while it walks/.test(wait(f, '0.05').out));
  const job = killed(f, 'lane-smoke');
  const kept = wait(f);
  assert.equal(kept.code, 2, shown(kept));
  assert.match(kept.out, new RegExp(`^RED lane smoke: PRODUCT RED demo: red on the branch -> \\S+/lane-smoke-\\S+\\.log\nlane smoke process ${job.pid} ended without a result -> `, 'm'));
  touch(f);
  const moved = wait(f);
  assert.equal(moved.code, 5, `the red is of the commit before: ${shown(moved)}`);
});

test('a gate that died waits for the lanes that still walk, and says so meanwhile', (t) => {
  const f = fixture(t, config({ smoke: 'wait' }, [HOLD]));
  touch(f);
  passed(run(f, 'gate', '--detach'));
  killed(f, 'gate');
  const walking = wait(f, '0.05');
  assert.equal(walking.code, 4, shown(walking));
  assert.match(walking.out, /^gate process \d+ ended without a result -> /m);
  assert.match(walking.out, /^smoke lane still running pid \d+/m);
  assert.doesNotMatch(walking.out, /start it again with/, 'it would be refused over the lane that walks');
  writeFile(f.release, '');
  assert.equal(wait(f).code, 5);
});

test('lanes started alone name each lane that died, and start only those again', (t) => {
  const f = fixture(t, config({ smoke: 'wait', windows: '0' }));
  touch(f);
  passed(run(f, 'gate', '--detach', '--lanes-only'));
  until(() => !jobs.alive(jobOf(f, 'lane-windows')));
  killed(f, 'lane-smoke');
  const result = wait(f);
  assert.equal(result.code, 5, shown(result));
  writeFile(f.release, '');
  again(f, result, ' --lane smoke');
  const done = wait(f);
  passed(done);
  assert.match(done.out, /^GREEN lane smoke/m);
  assert.match(done.out, /^GREEN lane windows/m);
});

test('a gate that refused left its reason in its log and stays a red, as a lane that did', (t) => {
  const f = fixture(t, config({ windows: 'wait' }));
  touch(f);
  passed(run(f, 'gate', '--detach'));
  until(() => !jobs.alive(jobOf(f, 'gate')));
  const lane = killed(f, 'lane-windows');
  writeFile(lane.log, 'walking\nERROR [NOT_A_LANE] the config names no windows lane\n');
  const byLane = wait(f);
  assert.equal(byLane.code, 2, shown(byLane));
  assert.match(byLane.out, /^ERROR \[NOT_A_LANE\]/m);
  writeFile(lane.log, 'walking\n');
  assert.equal(wait(f).code, 5);
  const gate = jobOf(f, 'gate');
  writeFile(gate.result, '');
  writeFile(gate.log, 'ERROR [DIRTY] refusing to verify a dirty tree\n');
  const byGate = wait(f);
  assert.equal(byGate.code, 2, shown(byGate));
  assert.match(byGate.out, /^ERROR \[DIRTY\]/m);
  fs.rmSync(gate.log);
  assert.equal(wait(f).code, 5, 'a log that is gone tells of no refusal');
});
