'use strict';

/**
 * Fixtures for the records of two items that run as jobs of their own in one tree: a host with a session of its fake
 * wrapper (run-mutate-session-fixture.cjs), a pending first review of each item, and the calls that start and wait.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { git, run, write } = require('./review-fixture.cjs');
const { CAUGHT_ONE, CONFIG, REVIEW, STRONG_TWO, itemSpec, mutantRepo, proposal, withMutants } = require('./run-review-mutants-fixture.cjs');
const { REMOTE, sessionBlock } = require('./run-mutate-session-fixture.cjs');
const { writeFile } = require('./test-write.cjs');
const jobs = require('./run-jobs.cjs');

const REVIEW_TWO = '.specs-inferno/intents/alpha/reviews/a-two.yaml';
const QUALITY_TWO = '.specs-inferno/intents/alpha/reviews/quality/a-two.yaml';
const HOST = `${CONFIG}mutate:\n${sessionBlock()}`;
const through = (entry) => entry.replace('test: node checks', 'test: node remote.cjs direct node checks');
const TWO = 'item: a-two\nverdict: clean\nfiles: [src/b.ts, checks/b.expect]\nmutants:\n' +
  through(proposal(1, { file: 'src/b.ts', find: 'b = 2', replace: 'b = 9', expect: 'checks/b.expect', says: 'b reads two' }));
const ORIGINAL_A = 'export const a = 1;\nexport const a2 = 2;\n';
const LEFT = /^closed the host session a record left open for the next one$/m;
const shown = (result) => result.out + result.err;
const beside = (fixture, name) => path.join(path.dirname(fixture.root), name);
const folder = (fixture) => path.join(fixture.cache, 'specsmd-inferno', 'app', 'main');
const release = (fixture) => writeFile(beside(fixture, 'release'), '');

/** Resolve once `done()` holds, within half a minute. */
async function until(done, what) {
  for (let i = 0; i < 1200; i += 1) {
    if (done()) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.fail(what);
}

/** Signal the process group a record job leads. */
function signal(pid, name) {
  try {
    process.kill(-pid, name);
  } catch (error) {
    assert.equal(error.code, 'ESRCH');
  }
}

/** End every record job of the fixture that still runs, each by the pid its own job file names. */
function endJobs(fixture) {
  release(fixture);
  const names = fs.existsSync(folder(fixture)) ? fs.readdirSync(folder(fixture)).filter((name) => /^review-.+-job\.json$/.test(name)) : [];
  for (const job of names.map((name) => jobs.readJson(path.join(folder(fixture), name)))) if (jobs.alive(job)) signal(job.pid, 'SIGKILL');
}

/** The host with a session and a pending first review of each of its two items; `act` makes the fake wrapper's calls misbehave. */
function twoReviews(t, { act = 'open@1=hold', config = HOST, files = {}, two = TWO } = {}) {
  process.env.FAKE_ACT = act;
  process.env.FAKE_WATCH = 'src/a.ts,src/b.ts,.specs-inferno/state.yaml';
  const fixture = mutantRepo({ config, files: { 'remote.cjs': REMOTE, 'checks/b.expect': 'src/b.ts b = 2\n', ...files } });
  t.after(() => endJobs(fixture));
  write(fixture.root, '.specs-inferno/intents/alpha/work-items/a-two.md', itemSpec('a-two', ['b reads two'], ['src/b.ts', 'checks/b.expect']));
  git(fixture.root, ['commit', '-qam', "a-two's criterion"]);
  write(fixture.root, REVIEW, withMutants(through(CAUGHT_ONE), through(STRONG_TWO)));
  write(fixture.root, REVIEW_TWO, two);
  // The one file of its folder, which git status names without the file.
  write(fixture.root, QUALITY_TWO, 'item: a-two\nverdict: clean\nfiles: [src/b.ts]\n');
  return fixture;
}

/** The wrapper's calls of `mode`, the runs of a test on the tree as it is left out. */
const calls = (fixture, mode) => (fs.existsSync(beside(fixture, 'calls.log')) ? fs.readFileSync(beside(fixture, 'calls.log'), 'utf8') : '')
  .split('\n').filter(Boolean).map((line) => JSON.parse(line)).filter((call) => call.call === mode && !call.asIs);
const sessions = (fixture) => [calls(fixture, 'open').length, calls(fixture, 'close').length];
const start = (fixture, item, args = []) => run(fixture, ['review', '--item', item, '--tree', fixture.root, '--reviewer', `rev-${item}`,
  ...(item === 'a-two' ? ['--quality-reviewer', 'rev-q'] : []), '--detach', ...args]);
const wait = (fixture, item, minutes = '2', args = []) => run(fixture, ['review', '--item', item, '--tree', fixture.root, '--wait', '--minutes', minutes, ...args]);

/** The pid a started record names. */
function pidOf(started) {
  assert.equal(started.code, 0, shown(started));
  return Number(/^record of item \S+ started pid (\d+)$/m.exec(started.out)[1]);
}

/** Start both records, the second with `args` while the first stands in the machine's line, run `then`, and let the line move. */
async function both(fixture, then = () => {}, args = []) {
  const one = start(fixture, 'a-one');
  assert.equal(one.code, 0, shown(one));
  await until(() => calls(fixture, 'open').length === 1, 'the first record never asked for its session');
  const two = start(fixture, 'a-two', args);
  try {
    await then(two, one);
  } finally {
    release(fixture);
  }
  return two;
}

/** This process's cache is the fixture's until the test ends. */
function inCache(t, fixture) {
  const cache = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = fixture.cache;
  t.after(() => {
    if (cache === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = cache;
  });
  fs.mkdirSync(folder(fixture), { recursive: true });
}

module.exports = {
  HOST, LEFT, ORIGINAL_A, QUALITY_TWO, REVIEW_TWO, TWO, beside, both, calls, folder, inCache, pidOf, sessions, shown, signal, start, through, twoReviews, until, wait,
};
