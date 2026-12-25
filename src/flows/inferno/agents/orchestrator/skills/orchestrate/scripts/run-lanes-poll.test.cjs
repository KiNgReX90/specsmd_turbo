'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const { begin, cacheOf, config, fixture, harnessFix, passed, run, touch } = require('./run-lanes-fixture.cjs');
const jobs = require('./run-jobs.cjs');
const { redReader } = require('./run-lane-log.cjs');
const { tempDir } = require('./test-temp.cjs');
const { writeFile } = require('./test-write.cjs');

// A `gate --wait` reads results and runs nothing, so it may not cost a core for as long as it lasts: a lane
// that ended is judged once when it ends and once more before the wait answers, the wait slows to the queue's
// pace once it lasts, and a running lane's log is read from where the last pass stopped.

const HOLD = 'node proof.cjs hold';
const LINE_OF_RED = { smoke: { red_line: '"^PRODUCT RED "' } };
const resultFile = (f, lane) => path.join(cacheOf(f), `lane-${lane}-job.result.json`);
const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** Wait until `lane` wrote its result, so a wait that starts now finds it ended on its first pass. */
function laneEnded(f, lane = 'smoke') {
  for (let i = 0; i < 1200 && !jobs.readJson(resultFile(f, lane)); i += 1) jobs.sleepSync(50);
  assert.ok(jobs.readJson(resultFile(f, lane)), `the ${lane} lane never ended`);
}

/** How often each function of the flow's scripts ran in the one process whose V8 coverage lies in `dir`. */
function callsIn(dir) {
  const calls = {};
  for (const name of fs.readdirSync(dir)) {
    for (const script of JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')).result) {
      if (!script.url.startsWith('file:')) continue;
      for (const fn of script.functions) calls[fn.functionName] = (calls[fn.functionName] || 0) + fn.ranges[0].count;
    }
  }
  return calls;
}

test('a wait of 25 s beside a lane that ended red computes its proof key at most twice, on at most 25 passes', async (t) => {
  const f = fixture(t, config({ smoke: '11' }, [HOLD]));
  touch(f);
  passed(run(f, 'gate', '--detach'));
  laneEnded(f);
  const coverage = tempDir('inferno-coverage-');
  const wait = await begin(f, ['gate', '--wait', '--minutes', '0.42'], { NODE_V8_COVERAGE: coverage });
  assert.equal(wait.code, 4, wait.out + wait.err);
  assert.match(wait.out, /^gate still running pid \d+, \d+ min so far\nlog \S+\nINSTRUMENT RED lane smoke \(exit 11\) -> \S+\.log\n(?:.*\n)*land the harness fix on main, then: .*\ncall .* again\n$/);
  const calls = callsIn(coverage);
  assert.ok(calls.laneState >= 2, `the wait made ${calls.laneState} passes`);
  assert.ok(calls.laneState <= 25, `the wait made ${calls.laneState} passes`);
  assert.ok(calls.commandProof >= 1 && calls.commandProof <= 2, `the wait computed the lane's key ${calls.commandProof} times`);
});

test('an accept that lands while the gate still runs ends the same wait with 0', async (t) => {
  const f = fixture(t, config({ smoke: '11' }, [HOLD]));
  touch(f);
  const fix = harnessFix(f);
  passed(run(f, 'gate', '--detach'));
  laneEnded(f);
  const wait = begin(f, ['gate', '--wait', '--minutes', '2']);
  // Long enough for the wait to have judged the lane once, so the accept is what its answer has to read.
  await pause(4000);
  passed(run(f, 'smoke', '--accept', '--harness-fix', fix));
  writeFile(f.release, '');
  const done = await wait;
  passed(done);
  assert.match(done.out, /^ACCEPTED lane smoke instrument red, harness fix [0-9a-f]{7}$/m);
});

test('a commit in the lane\'s scope after its accept does not end the wait with 0', async (t) => {
  // The windows lane reads the docs alone, so the commit moves the accepted lane and nothing the gate or that lane proved.
  const f = fixture(t, config({ smoke: '11', windows: 'wait' }).replace(/(windows:\n.*\n    scope: )\S+/, '$1["docs/**"]'));
  touch(f);
  touch(f, 'docs/readme.txt');
  const fix = harnessFix(f);
  passed(run(f, 'gate', '--detach'));
  laneEnded(f);
  passed(run(f, 'smoke', '--accept', '--harness-fix', fix));
  const gate = jobs.readJson(path.join(cacheOf(f), 'gate-job.json'));
  for (let i = 0; i < 1200 && jobs.alive(gate); i += 1) jobs.sleepSync(50);
  const wait = begin(f, ['gate', '--wait', '--minutes', '2']);
  await pause(4000);
  touch(f);
  writeFile(f.release, '');
  const done = await wait;
  assert.equal(done.code, 3, done.out + done.err);
  assert.match(done.out, /^GREEN lane windows \d+s$/m);
  assert.match(done.out, /^INSTRUMENT RED lane smoke \(exit 11\)/m);
});

test('a red line that reaches a walking lane\'s log in two halves ends the wait with 2 while the lane walks on', async (t) => {
  const f = fixture(t, config({ smoke: 'wait' }, undefined, undefined, LINE_OF_RED));
  touch(f);
  passed(run(f, 'gate', '--detach'));
  const runFile = path.join(cacheOf(f), 'lane-smoke-job.run.json');
  for (let i = 0; i < 400 && !fs.existsSync(f.laneEnv); i += 1) jobs.sleepSync(50);
  const { log } = jobs.readJson(runFile);
  const wait = begin(f, ['gate', '--wait', '--minutes', '2']);
  await pause(2000);
  fs.appendFileSync(log, 'walking\nPRODUCT ');
  await pause(1500);
  fs.appendFileSync(log, 'RED demo: found late\n');
  const written = Date.now();
  const done = await wait;
  assert.equal(done.code, 2, done.out + done.err);
  assert.match(done.out, /^RED lane smoke while it walks: PRODUCT RED demo: found late -> \S+\.log$/m);
  assert.ok(Date.now() - written < 30000, 'the red line ends the wait, not its deadline');
  assert.ok(jobs.alive(jobs.readJson(path.join(cacheOf(f), 'lane-smoke-job.json'))), 'the lane walks on');
});

test('a red reader reads only what a log gained since its last read', () => {
  const file = path.join(tempDir('inferno-lane-log-'), 'lane.log');
  const read = redReader();
  const pattern = '^RED ';
  assert.equal(read(file, pattern), null, 'a log that is not there yet holds no red');
  writeFile(file, 'one here\ntwo\nRE');
  assert.equal(read(file, pattern), null);
  // The bytes already read are not read again, so a red put under the offset is one nobody wrote as a line.
  writeFile(file, 'RED here\ntwo\nRE');
  assert.equal(read(file, pattern), null);
  fs.appendFileSync(file, 'D the gift card total \u20ac');
  assert.equal(read(file, pattern), 'RED the gift card total \u20ac', 'a line still being written counts as it stands');
  fs.appendFileSync(file, '10\nRED a later line\n');
  assert.equal(read(file, pattern), 'RED the gift card total \u20ac10', 'the first red line, whole once it is, is the one it keeps');
});

test('a red reader keeps a character split over two reads, and starts again on a new or a shorter log', () => {
  const dir = tempDir('inferno-lane-log-');
  const file = path.join(dir, 'lane.log');
  const read = redReader();
  const euro = Buffer.from('\u20ac');
  writeFile(file, Buffer.concat([Buffer.from('10 '), euro.subarray(0, 1)]));
  assert.equal(read(file, '^10 \u20ac$'), null);
  fs.appendFileSync(file, Buffer.concat([euro.subarray(1), Buffer.from('\r\n')]));
  assert.equal(read(file, '^10 \u20ac$'), '10 \u20ac');
  const other = path.join(dir, 'other.log');
  writeFile(other, 'walking the shop\n');
  assert.equal(read(other, '^RED '), null, 'another log starts with no red');
  writeFile(other, 'RED demo\n');
  assert.equal(read(other, '^RED '), 'RED demo', 'a log cut shorter is read from its start');
});
