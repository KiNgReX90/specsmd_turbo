'use strict';

// A record leaves its open session to the record that waits behind it, so both take one turn in the host's line. The session
// holds the host's machine, so it goes only to a record whose batch has a run for it, and a batch leaves it, or closes it,
// before its own entries in place: beside either the machine would stand idle.

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { INTENT_TREE, READY, git, worktree, write } = require('./review-fixture.cjs');
const { CAUGHT_ONE, CONFIG, REVIEW, STRONG_TWO, itemReview, mutantRepo, proposal, record, withMutants } = require('./run-review-mutants-fixture.cjs');
const { sessionBlock } = require('./run-mutate-session-fixture.cjs');
const {
  LEFT, ORIGINAL_A, REVIEW_TWO, TWO, beside, both, calls, inCache, pidOf, sessions, shown, signal, start, through, twoReviews, until, wait,
} = require('./run-review-job-fixture.cjs');
const { writeFile } = require('./test-write.cjs');
const { homeDir } = require('./run-state-dir.cjs');
const { BUILT, CUT, handedBack, owing, passed } = require('./run-owed-runs-fixture.cjs');
const jobs = require('./run-jobs.cjs');
const { closeOnce } = require('./run-mutate-session.cjs');
const { handOn } = require('./run-record-turn.cjs');

/**
 * This process as the record in its turn on `tree`, with a record that waits behind it for each of `items`, whose mutants run in
 * `at`: returns whether the session of the regex `match` goes to one of them.
 */
async function inTurn(t, fixture, { tree = fixture.root, at = tree, items = ['a-one'], fields = {} } = {}) {
  inCache(t, fixture);
  const { alive } = jobs;
  t.mock.method(jobs, 'alive', (job) => (job && job.pid === process.pid) || alive(job));
  const file = (item) => path.join(homeDir(tree), `review-item-${item}-job.json`);
  fs.mkdirSync(homeDir(tree), { recursive: true });
  writeFile(file('z'), JSON.stringify({ pid: process.pid, item: 'z', started: 'before', tree, at }));
  for (const item of items) {
    const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)', 'run.cjs'], { stdio: 'ignore' });
    t.after(() => child.kill('SIGKILL'));
    await until(() => alive({ pid: child.pid }), 'the process never started');
    writeFile(file(item), JSON.stringify({ pid: child.pid, item, started: 'then', tree, at, ...fields }));
    // A start time counts in hundredths of a second.
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return (match, more = {}) => handOn(at, { close: 'c', match, ...more }, { dir: 'there', head: 'h' });
}

const WRAPPED = /^bash tools\/remote\.sh /;
const wrapper = (more = '') => `mutate:\n  run: "bash tools/remote.sh {tree} {test}"\n${more}`;
const EXIT = "  checks:\n    - match: '^node checks/'\n      exit: true\n";
const checked = (entry) => `${entry}    check: true\n`;
const byHand = (entry) => entry.replace('test: ', 'test: bash tools/remote.sh . ');

test('a check that runs in place is no run for the session, though the wrapper would reach its command, and one the host sends through it is', async (t) => {
  for (const [config, entry, handed] of [
    [wrapper(), proposal(1), true], [wrapper(), checked(proposal(1)), false], [wrapper(EXIT), checked(proposal(1)), true],
    ['', byHand(proposal(1)), true], ['', checked(byHand(proposal(1))), false],
  ]) {
    const fixture = mutantRepo({ config: `${CONFIG}${config}` });
    write(fixture.root, REVIEW, withMutants(entry));
    assert.equal((await inTurn(t, fixture))(WRAPPED), handed, `${config}${entry}`);
    t.mock.restoreAll();
  }
});

test('a record whose tests may only join a session is left none, since it opens none and waits in no line', async (t) => {
  const fixture = mutantRepo();
  write(fixture.root, REVIEW, withMutants(byHand(proposal(1))));
  const handed = await inTurn(t, fixture);
  assert.equal(handed(/^npm run far /, { joins: WRAPPED }), false);
  assert.equal(handed(WRAPPED, { joins: /^npm run far / }), true);
});

test('a caught check, which a record reads again by itself, is no run for the session, and one whose test changed since is', async (t) => {
  const fixture = mutantRepo({ config: `${CONFIG}${wrapper(EXIT)}` });
  const tree = fixture.root;
  write(tree, REVIEW, withMutants(`${checked(proposal(1))}    caught: yes\n    at: ${git(tree, ['rev-parse', 'HEAD'])}\n`));
  git(tree, ['add', '-A']);
  git(tree, ['commit', '-qm', 'recorded']);
  write(tree, REVIEW, itemReview('mutants: []\n'));
  const handed = await inTurn(t, fixture);
  assert.equal(handed(WRAPPED), false);
  write(tree, 'checks/one.expect', 'src/a.ts const a = 1\n');
  git(tree, ['commit', '-qm', 'its test changed', '--', 'checks/one.expect']);
  assert.equal(handed(WRAPPED), true);
});

test('the session goes by the wrapper of the config the waiting record was started with', async (t) => {
  const fixture = mutantRepo({ files: { '.specs-inferno/other.yaml': `${CONFIG}${wrapper()}` } });
  write(fixture.root, REVIEW, withMutants(proposal(1)));
  assert.equal((await inTurn(t, fixture))(WRAPPED), false);
  t.mock.restoreAll();
  assert.equal((await inTurn(t, fixture, { fields: { config: '.specs-inferno/other.yaml' } }))(WRAPPED), true);
});

test('where the mutants run in a tree beside, the session goes by the review in the intent tree, not by the one committed before it', async (t) => {
  const fixture = mutantRepo({ config: `${CONFIG}${READY}` });
  const tree = worktree(fixture, INTENT_TREE);
  write(tree, REVIEW, withMutants(CAUGHT_ONE, STRONG_TWO));
  const first = record(fixture, [], tree);
  assert.equal(first.code, 0, shown(first));
  const at = `${fs.realpathSync(tree)}.proof`;
  // Another item's record stood it at a commit that holds the first review.
  git(at, ['checkout', '-q', '--detach', git(tree, ['rev-parse', 'HEAD'])]);
  const handed = await inTurn(t, fixture, { tree, at });
  const fresh = (entry) => write(tree, REVIEW, itemReview(`mutants:\n${entry}`));
  fresh(through(proposal(1, { replace: 'a = 5' })));
  assert.equal(handed(/^node remote\.cjs /), true, 'the new review holds a run for it');
  fresh(proposal(1, { replace: 'a = 5' }));
  assert.equal(handed(/^node remote\.cjs /), false);
  fs.rmSync(path.join(tree, REVIEW));
  assert.equal(handed(/^node remote\.cjs /), true, 'a review nobody can read yet may hold one');
});

test('the runs of a closed set are left a session where they go together, in a tree beside, and none where the first may wait for it alone', async (t) => {
  const h = handedBack({ config: `${CONFIG}${READY}` });
  passed(h.review('--run-owed'));
  passed(h.accept(h.first.id, Object.keys(BUILT), ...owing({ ...CUT, replace: 'cut = 90' })));
  for (const [at, goes] of [[`${h.tree}.proof`, true], [h.tree, false]]) {
    const hand = await inTurn(t, h.fixture, { tree: h.tree, at, fields: { run_owed: true } });
    assert.deepEqual([hand(/^node checks\//), hand(WRAPPED)], [goes, false], at);
  }
});

test('the session is left to nobody when the oldest record that waits has no run for it, though a later one has', async (t) => {
  const fixture = mutantRepo();
  write(fixture.root, REVIEW, withMutants(CAUGHT_ONE));
  write(fixture.root, REVIEW_TWO, TWO);
  const handed = await inTurn(t, fixture, { items: ['a-one', 'a-two'] });
  assert.equal(handed(/^node remote\.cjs /), false);
  assert.equal(handed(/^node checks\//), true);
});

test('a session whose hand-over throws is still the batch\'s, which closes it once on its way out', () => {
  const log = path.join(path.dirname(mutantRepo().root), 'closes.log');
  const hs = {
    started: true, lost: null, notes: [], verdicts: new Map(), env: { INFERNO_TREE: path.dirname(log), INFERNO_SESSION: 'there' }, head: 'h', hosted: {},
    shut: 'echo closed', session: { tree: 'tree', hold: () => {}, log: () => log }, turn: { handOn: () => { throw new Error('no folder'); } },
  };
  assert.throws(() => closeOnce(hs, true), /no folder/);
  for (let exit = 0; exit < 2; exit += 1) assert.deepEqual(closeOnce(hs), {});
  assert.equal(fs.readFileSync(log, 'utf8').match(/^closed$/gm).length, 1);
});

// The test of an entry in place: it says when it ran in the log the wrapper's calls stand in, and its run on the mutant, the
// second one, waits while the file `hold` stands beside the tree.
const HERE = String.raw`'use strict';
const fs = require('fs');
const { spawnSync } = require('child_process');
fs.appendFileSync('../calls.log', '{"call":"here"}\n');
const mutant = spawnSync('git', ['diff', '--quiet', 'HEAD', '--', 'src']).status !== 0;
if (mutant && fs.existsSync('../hold')) fs.appendFileSync('../held', 'x');
while (mutant && fs.existsSync('../hold')) spawnSync('sleep', ['0.05']);
process.exit(spawnSync('node', process.argv.slice(2), { stdio: 'inherit' }).status);
`;
const inPlace = (entry) => entry.replace(/test: node (?:remote\.cjs direct node )?/, 'test: node here.cjs ');
/** What ran where, in order: the opens, the closes, each run in the session and each in place. */
const order = (fixture) => fs.readFileSync(beside(fixture, 'calls.log'), 'utf8').split('\n').filter(Boolean)
  .map((line) => JSON.parse(line).call).filter((call) => call !== 'send').join(' ');

/** Two records, the first with an entry in place before one its session serves; `held` keeps the one in place waiting on its mutant. */
function mixed(t, { two = TWO, held = false } = {}) {
  const fixture = twoReviews(t, { two, files: { 'here.cjs': HERE } });
  write(fixture.root, REVIEW, withMutants(inPlace(CAUGHT_ONE), through(STRONG_TWO)));
  if (held) writeFile(beside(fixture, 'hold'), '');
  t.after(() => fs.rmSync(beside(fixture, 'hold'), { force: true }));
  return fixture;
}

test('a batch whose session goes to the next record leaves it before its own entry in place, and one whose next record has no run for it closes it there', async (t) => {
  for (const [two, ran] of [[TWO, 'open run run here here run run close'], [inPlace(TWO), 'open run run close here here here here']]) {
    const fixture = mixed(t, { two });
    await both(fixture);
    for (const [item, count] of [['a-one', 2], ['a-two', 1]]) {
      const done = wait(fixture, item);
      assert.equal(done.code, 0, shown(done));
      assert.match(done.out, new RegExp(`^mutants: ${count} ran, ${count} caught, 0 survived`, 'm'));
      assert.doesNotMatch(done.out, LEFT);
    }
    assert.equal(order(fixture), ran);
    assert.equal(git(fixture.root, ['status', '--porcelain']), '');
  }
});

test('a session goes to nobody while an entry in place goes through the wrapper by its own words, which may wait for the machine it holds', async (t) => {
  for (const own of [(entry) => entry.replace('test: ', 'test: LANG=C TZ=UTC '), (entry) => `${entry}    check: true\n`]) {
    const fixture = twoReviews(t);
    write(fixture.root, REVIEW, withMutants(own(through(CAUGHT_ONE)), through(STRONG_TWO)));
    await both(fixture);
    for (const [item, count] of [['a-one', 2], ['a-two', 1]]) {
      const done = wait(fixture, item);
      assert.equal(done.code, 0, shown(done));
      assert.match(done.out, new RegExp(`^mutants: ${count} ran, ${count} caught, 0 survived`, 'm'));
    }
    assert.equal(order(fixture), 'open run run close direct direct open run run close');
  }
});

test('a record killed in its entry in place, after it left its session, leaves the next one a whole tree and that session', async (t) => {
  const fixture = mixed(t, { held: true });
  let pid = 0;
  await both(fixture, (started, one) => { pid = pidOf(one); });
  await until(() => fs.existsSync(beside(fixture, 'held')), 'the entry in place never ran');
  assert.match(git(fixture.root, ['status', '--porcelain']), /^\s*M src\/a\.ts$/m);
  signal(pid, 'SIGKILL');
  const second = wait(fixture, 'a-two');
  assert.equal(second.code, 0, shown(second));
  assert.match(second.out, /^restored src\/a\.ts from an interrupted mutate$/m);
  assert.doesNotMatch(second.out, /host session/);
  assert.match(second.out, /^mutants: 1 ran, 1 caught, 0 survived/m);
  assert.deepEqual(sessions(fixture), [1, 1]);
  const last = calls(fixture, 'run').at(-1);
  assert.deepEqual([last.held['src/a.ts'], last.held['src/b.ts']], [ORIGINAL_A, 'export const b = 9;\n']);
});

test('a session left to a record that is killed while the one before it still runs in place is closed at that one\'s end', async (t) => {
  const fixture = mixed(t, { held: true });
  let pid = 0;
  await both(fixture, (started) => { pid = pidOf(started); });
  await until(() => fs.existsSync(beside(fixture, 'held')), 'the entry in place never ran');
  assert.deepEqual(sessions(fixture), [1, 0]);
  signal(pid, 'SIGKILL');
  await until(() => !jobs.alive({ pid }), 'the second record never ended');
  fs.rmSync(beside(fixture, 'hold'));
  const first = wait(fixture, 'a-one');
  assert.equal(first.code, 0, shown(first));
  assert.match(first.out, LEFT);
  assert.deepEqual(sessions(fixture), [1, 1]);
  assert.equal(start(fixture, 'a-two').code, 0);
  assert.equal(wait(fixture, 'a-two').code, 0);
  assert.deepEqual(sessions(fixture), [2, 2]);
});
