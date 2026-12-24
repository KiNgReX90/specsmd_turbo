'use strict';

// A step that reads a tree and a call that plants mistakes in it keep each other out. A running
// record always kept verify-item, integrate and the gate out of its tree; here is the other side: a
// record with a mutant to run and a mutate are refused with TREE_BUSY while one of those, or a lane,
// reads the tree, and plant nothing. Both sides read one table (run-busy.cjs). A dispatch is told and
// never refused.

const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { INTENT_TREE, STATE, codexStub, git, intentReviewed, run, worktree, write } = require('./review-fixture.cjs');
const { CAUGHT_ONE, CONFIG, INTENT_REVIEW, REVIEW, STRONG_TWO, itemReview, mutantRepo, proposal, record, runs, withMutants } = require('./run-review-mutants-fixture.cjs');
const { fixture: dispatched } = require('./run-attribution-fixture.cjs');
const { writeFile } = require('./test-write.cjs');
const busy = require('./run-busy.cjs');
const jobs = require('./run-jobs.cjs');
const { mutantsDue } = require('./run-review-due.cjs');

const RUN = path.join(__dirname, 'run.cjs');
/** A command that says it runs and ends once the test lets it, or once its fixture is gone. */
const HOLD = 'touch ../held; until [ -f ../go ] || [ ! -d ../app ]; do sleep 0.05; done';
const shown = (result) => result.out + result.err;

async function until(done) {
  for (let i = 0; i < 400 && !done(); i += 1) await new Promise((resolve) => setTimeout(resolve, 25));
  return done();
}

/** What `held` waits for and what lets it go on: HOLD's two files, or those of a fetch that takes its time (`slowFetch`). */
const COMMAND = ['held', 'go'];
const FETCH = ['fetching', 'fetched'];

/** Start `run.cjs <args>` in `tree` and wait until its HOLD command runs; `release` lets it end and gives its exit and output, as the end of the test does. */
async function held(t, f, tree, args, [ready, go] = COMMAND) {
  const beside = (name) => path.join(path.dirname(f.root), name);
  const child = spawn(process.execPath, [RUN, ...args, '--tree', tree], {
    cwd: tree, env: { ...process.env, CLAUDE_BUILD_WRAPPED: '1', XDG_CACHE_HOME: f.cache, SPECSMD_CODEX: codexStub(f.cache) }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (text) => { out += text; });
  const ended = new Promise((resolve) => child.on('close', resolve));
  t.after(() => {
    if (child.exitCode !== null || child.signalCode !== null) return undefined;
    if (fs.existsSync(f.root)) writeFile(beside(go), '');
    return ended;
  });
  assert.ok(await until(() => fs.existsSync(beside(ready)) || child.exitCode !== null), 'the command runs');
  assert.ok(fs.existsSync(beside(ready)), out);
  return {
    child,
    release: async () => {
      writeFile(beside(go), '');
      const code = await ended;
      for (const name of [ready, go]) fs.rmSync(beside(name), { force: true });
      return { code, out };
    },
  };
}

const HELD_LISTS = CONFIG.replace('    - echo integrate ran\n', `    - ${HOLD}\n  finalize:\n    - ${HOLD}\n`);
const OWED_TWO = `verdict: clean\nmutants:\n${proposal('a-one:1', { says: null })}${proposal('a-one:2', { says: null, line: 2, find: 'a2 = 2', replace: 'a2 = 8', expect: 'checks/a2.expect' })}`;
/** A prove over a journey a-two owns and a-one does not, so a-one's clean record waits for no walk of its own. */
const PROVES = `${CONFIG}real_app:\n  paths: ["docs/b.md"]\n  prove: "${HOLD}"\n`;

/** An intent worktree with a commit on a-one's own files, its scan and a clean intent review on record. */
function intentTree(config, { state, review = (tree) => intentReviewed(tree) } = {}) {
  const f = mutantRepo({ config, state });
  const tree = worktree(f, INTENT_TREE);
  write(tree, 'checks/one.expect', 'src/a.ts a = 1\nsrc/a.ts export\n');
  write(tree, '.specs-inferno/intents/alpha/scan.yaml', 'lines: []\n');
  git(tree, ['add', '-A']);
  git(tree, ['commit', '-qm', 'a-one']);
  review(tree, f);
  return { f, tree };
}

/** The intent review a gate asks for: recorded by the runner with a caught mutant per criterion of a-one. */
function caughtReview(tree, f) {
  assert.equal(run(f, ['review', '--tree', tree]).code, 3);
  write(tree, INTENT_REVIEW, OWED_TWO);
  const recorded = run(f, ['review', '--tree', tree, '--reviewer', 'rev-1']);
  assert.equal(recorded.code, 0, shown(recorded));
  assert.equal(runs(f).length, 2);
}

/** The journey PROVES walks, changed by a-two. */
function journeyWritten(tree) {
  write(tree, 'docs/b.md', 'the journey of a-two\n');
  git(tree, ['add', '-A']);
  git(tree, ['commit', '-qm', 'a-two']);
}

/** A kind the quality lens never reads, so an item's dispatch waits for one review file. */
const ONE_LENS = STATE.replace('kind: behavior', 'kind: test');

const jobFile = (f) => path.join(f.cache, 'specsmd-inferno', 'app', 'inferno-intent', INTENT_TREE, 'review-item-a-one-job.json');
const mutate = (f, tree) => run(f, ['mutate', '--tree', tree, '--file', 'src/a.ts', '--line', '1', '--replace', 'export const a = 9;', '--test', 'node checks/has.cjs checks/one.expect ../runs.log']);

for (const [step, args, config, says, options] of [
  ['integrate', ['integrate'], HELD_LISTS, 'an integrate', { state: ONE_LENS }],
  ['gate', ['gate'], HELD_LISTS, 'a gate', { state: ONE_LENS, review: caughtReview }],
  ['verify-item', ['verify-item', '--items', 'a-one,a-two', '--since', 'main'], PROVES, 'a verify-item of a-one, a-two', { state: ONE_LENS, review: journeyWritten }],
]) {
  test(`while ${step} runs, a record with a mutant to run and a mutate are refused with TREE_BUSY and plant nothing, and the rest goes on`, async (t) => {
    const { f, tree } = intentTree(config, options);
    const running = await held(t, f, tree, args);
    const dispatch = run(f, ['review', '--item', 'a-one', '--tree', tree]);
    assert.equal(dispatch.code, 3, shown(dispatch));
    assert.match(dispatch.out, /^(review|verify-item) owed for a-one/m, 'a dispatch plants nothing, so it prints as ever');

    write(tree, REVIEW, withMutants(CAUGHT_ONE, STRONG_TWO));
    const refusal = new RegExp(`^ERROR \\[TREE_BUSY\\] ${says} \\(pid ${running.child.pid}, started \\S+\\) reads this tree now, .* so nothing was planted: wait until that process has ended, then run this again$`, 'm');
    for (const refused of [record(f, [], tree), record(f, ['--detach'], tree), mutate(f, tree)]) {
      assert.equal(refused.code, 2, shown(refused));
      assert.match(refused.err, refusal);
    }
    // A record whose start saw no mark looks once more before it plants.
    assert.equal(JSON.parse(record(f, ['--job'], tree).out).refused.code, 'TREE_BUSY');
    assert.ok(!fs.existsSync(jobFile(f)), 'the detached record never started');
    assert.deepEqual(runs(f), [], 'no mutant ran');
    assert.equal(git(tree, ['status', '--porcelain', '-uall']), `?? ${REVIEW}`, 'the reviewer\'s file waits as it was written');

    // A record with no mutant to run plants nothing, so it is recorded beside the run.
    write(tree, REVIEW, itemReview(''));
    const free = record(f, ['--detach'], tree);
    assert.equal(free.code, 0, shown(free));
    assert.equal(run(f, ['review', '--item', 'a-one', '--tree', tree, '--wait', '--minutes', '1']).code, 0);

    const ended = await running.release();
    assert.equal(ended.code, 0, ended.out);
    assert.deepEqual(fs.readdirSync(path.dirname(jobFile(f))).filter((name) => /-run-\d+\.json$/.test(name)), [], 'the step took its own mark away');
    // A gate starts beside no other gate, so it has no fold to keep out (run-gate-fold.test.cjs).
    assert.deepEqual(busy.KEEPS_OUT[step], step === 'gate' ? ['record', 'mutate'] : ['record', 'mutate', 'fold']);
    const after = mutate(f, tree);
    assert.equal(after.code, 0, shown(after));
    assert.match(after.out, /^caught yes$/m);
  });

  test(`a running record keeps ${step} out, by the same table`, async () => {
    // Nothing of the step's own holds, so a step that is let in ends.
    const { f, tree } = intentTree(config.split(HOLD).join('true'));
    write(tree, REVIEW, withMutants(proposal(1).replace(/test: .*/, `test: ${HOLD}; node checks/has.cjs checks/one.expect ../runs.log`)));
    const started = record(f, ['--detach'], tree);
    assert.equal(started.code, 0, shown(started));
    assert.ok(await until(() => fs.existsSync(path.join(path.dirname(f.root), 'held'))), 'the mutant\'s test runs');
    const refused = run(f, [...args, '--tree', tree]);
    writeFile(path.join(path.dirname(f.root), 'go'), '');
    assert.equal(refused.code, 2, shown(refused));
    assert.match(refused.err, /^ERROR \[RECORD_RUNNING\] a record of item a-one is running in this tree/m);
    assert.ok(busy.keepsOut('record', step));
    assert.notEqual(run(f, ['review', '--item', 'a-one', '--tree', tree, '--wait', '--minutes', '1']).code, 4);
  });
}

/** A remote whose base is one commit ahead and whose fetch waits for a file, so a step stands in its fold. */
function slowFetch(f) {
  const base = path.dirname(f.root);
  const origin = path.join(base, 'origin.git');
  git(base, ['init', '-q', '--bare', origin]);
  git(f.root, ['remote', 'add', 'origin', origin]);
  write(f.root, 'docs/b.md', 'landed by another\n');
  git(f.root, ['commit', '-qam', 'another landing']);
  git(f.root, ['push', '-q', 'origin', 'main']);
  git(f.root, ['reset', '-q', '--hard', 'HEAD~1']);
  const pack = path.join(base, 'upload-pack.sh');
  writeFile(pack, `#!/bin/sh\ntouch '${base}/fetching'\nuntil [ -f '${base}/fetched' ] || [ ! -d '${f.root}' ]; do sleep 0.05; done\nexec git-upload-pack "$@"\n`, { encoding: 'utf8', mode: 0o755 });
  git(f.root, ['config', 'remote.origin.uploadpack', pack]);
}

for (const [step, args, options] of [
  ['an integrate', ['integrate'], { state: ONE_LENS }],
  ['a gate', ['gate'], { state: ONE_LENS, review: caughtReview }],
  ['a detached gate', ['gate', '--detach'], { state: ONE_LENS, review: caughtReview }],
]) {
  test(`a record that starts while ${step} fetches its base is seen after the fold: the step refuses with the same words, leaves no mark and keeps the fold`, async (t) => {
    const { f, tree } = intentTree(HELD_LISTS.split(HOLD).join('echo ran >> ../ran'), options);
    slowFetch(f);
    const folding = await held(t, f, tree, args, FETCH);
    const before = git(tree, ['rev-parse', 'HEAD']);
    // Its test holds only on the mutant, which so stands in the tree while the step goes on.
    write(tree, REVIEW, withMutants(proposal(1).replace(/test: .*/, `test: node checks/has.cjs checks/one.expect ../runs.log || { ${HOLD}; exit 1; }`)));
    const started = record(f, ['--detach'], tree);
    assert.equal(started.code, 0, shown(started));
    assert.ok(await until(() => fs.existsSync(path.join(path.dirname(f.root), 'held'))), 'the mutant\'s test runs');
    assert.match(fs.readFileSync(path.join(tree, 'src/a.ts'), 'utf8'), /a = 7/);
    const refused = await folding.release();
    const files = fs.readdirSync(path.dirname(jobFile(f)));
    const job = JSON.parse(fs.readFileSync(jobFile(f), 'utf8'));
    writeFile(path.join(path.dirname(f.root), 'go'), '');
    assert.equal(refused.code, 2, refused.out);
    assert.match(refused.out, new RegExp(`^ERROR \\[RECORD_RUNNING\\] a record of item a-one is running in this tree \\(pid ${job.pid}, started ${job.started}\\); wait for it: node \\S+run\\.cjs review --item a-one --wait --tree ${tree}$`, 'm'));
    assert.deepEqual(files.filter((name) => /-run-\d+\.json|^gate-job/.test(name)), [], 'no mark and no gate job stay');
    assert.ok(!fs.existsSync(path.join(path.dirname(f.root), 'ran')), 'no check ran');
    assert.equal(fs.readFileSync(path.join(tree, 'docs/b.md'), 'utf8'), 'landed by another\n');
    assert.equal(git(tree, ['rev-parse', 'HEAD^1']), before, 'the fold stands');
    const waited = run(f, ['review', '--item', 'a-one', '--tree', tree, '--wait', '--minutes', '1']);
    assert.match(waited.out, /mutants: 1 ran, 1 caught/, shown(waited));
  });
}

test('while a detached gate runs a slow command, a record is refused once for its job and its mark, names the gate\'s wait, and goes through after it', async () => {
  const { f, tree } = intentTree(HELD_LISTS, { review: caughtReview });
  const started = run(f, ['gate', '--detach', '--tree', tree, '--json']);
  assert.equal(started.code, 0, shown(started));
  assert.ok(await until(() => fs.existsSync(path.join(path.dirname(f.root), 'held'))), 'the gate runs its command');
  write(tree, REVIEW, withMutants(CAUGHT_ONE, STRONG_TWO));
  for (const refused of [record(f, [], tree), record(f, ['--detach'], tree)]) {
    assert.equal(refused.code, 2, shown(refused));
    assert.match(refused.err, new RegExp(`^ERROR \\[TREE_BUSY\\] a gate \\(pid ${JSON.parse(started.out).pid}, started \\S+\\) reads this tree now, .*: wait for it with node \\S+run\\.cjs gate --wait --tree ${tree}, then run this again$`, 'm'));
  }
  assert.deepEqual(runs(f), []);
  writeFile(path.join(path.dirname(f.root), 'go'), '');
  assert.equal(run(f, ['gate', '--wait', '--tree', tree, '--minutes', '1']).code, 0);
  const recorded = record(f, [], tree);
  assert.equal(recorded.code, 0, shown(recorded));
});

test('a detached record knows its mutants before it starts: its own, a survivor it carries, and for the intent what an item review left owed', (t) => {
  const { f, tree } = intentTree(CONFIG);
  inCache(t, f);
  const due = (options) => mutantsDue(tree, options);
  const commit = (rel, body) => {
    write(tree, rel, body);
    git(tree, ['add', '-A']);
    git(tree, ['commit', '-qm', rel]);
  };
  const ran = (caught) => withMutants(`${CAUGHT_ONE}${caught ? `    caught: ${caught}\n` : ''}`);
  assert.equal(due({ item: 'a-one' }), false, 'no file, no mutant');
  write(tree, REVIEW, withMutants(CAUGHT_ONE));
  assert.equal(due({ item: 'a-one' }), true);
  write(tree, REVIEW, 'mutants: [\n');
  assert.equal(due({ item: 'a-one' }), false, 'the job says what is wrong with the file');
  for (const [caught, expected] of [['yes', false], ['none', false], ['no', true], ['', true]]) {
    commit(REVIEW, ran(caught));
    assert.equal(due({ item: 'a-one' }), false, 'a recorded file waits for no record');
    write(tree, REVIEW, itemReview(''));
    assert.equal(due({ item: 'a-one' }), expected, `a carried entry that reads caught ${caught || 'nothing'}`);
    git(tree, ['checkout', '--', REVIEW]);
  }
  assert.equal(due({}), false, 'the intent review on record');
  write(tree, INTENT_REVIEW, 'verdict: clean\n');
  assert.equal(due({}), true, 'the item review left its proposal owed');
  git(tree, ['checkout', '--', INTENT_REVIEW]);
  assert.equal(due({ rerun: 'survivors' }), true, 'a rerun reads the file on record');
});

test('a verify-item is marked from its first check on', async (t) => {
  const f = dispatched(t, { a: { editable: ['a.cjs'], check: HOLD.replace('../app', '../repo') } });
  f.write('a.cjs', 'module.exports = 2;\n');
  f.land('a.cjs');
  const running = await held(t, f, f.root, ['verify-item', 'a', '--since', 'main']);
  const refused = f.human('mutate', '--tree', f.root, '--file', 'a.cjs', '--line', '1', '--replace', 'x', '--test', 'true');
  assert.match(refused.out, /^ERROR \[TREE_BUSY\] a verify-item of a \(pid /m);
  assert.equal((await running.release()).code, 0);
});

test('while a lane walks, an intent record with a mutant to run is refused, names the lane and its wait, and goes through once the lane ended', async () => {
  const f = mutantRepo({ config: CONFIG.replace('verification:\n', `verification:\n  finalize:\n    - echo final\n  smoke:\n    command: "${HOLD}"\n    scope: ["src/**"]\n`) });
  const tree = worktree(f, INTENT_TREE);
  const call = (...args) => run(f, [...args, '--tree', tree]);
  write(tree, 'src/b.ts', 'export const b = 3;\n');
  write(tree, '.specs-inferno/intents/alpha/scan.yaml', 'lines: []\n');
  git(tree, ['add', '-A']);
  git(tree, ['commit', '-qm', 'the work']);
  assert.equal(call('gate', '--detach', '--lanes-only').code, 0);
  assert.ok(await until(() => fs.existsSync(path.join(path.dirname(f.root), 'held'))), 'the lane walks');
  assert.equal(call('review').code, 3);
  write(tree, INTENT_REVIEW, OWED_TWO);
  for (const refused of [call('review', '--reviewer', 'rev-1'), call('review', '--reviewer', 'rev-1', '--detach'), mutate(f, tree)]) {
    assert.equal(refused.code, 2, shown(refused));
    assert.match(refused.err, new RegExp(`^ERROR \\[TREE_BUSY\\] the smoke lane \\(pid \\d+, started \\S+\\) reads this tree now, .*: wait for it with node \\S+run\\.cjs gate --wait --tree ${tree}, then run this again$`, 'm'));
  }
  assert.deepEqual(runs(f), []);
  writeFile(path.join(path.dirname(f.root), 'go'), '');
  const walked = call('gate', '--wait', '--minutes', '1');
  assert.equal(walked.code, 0, shown(walked));
  assert.match(walked.out, /GREEN lane smoke/);
  const recorded = call('review', '--reviewer', 'rev-1');
  assert.equal(recorded.code, 0, shown(recorded));
  assert.equal(runs(f).length, 2);
});

test('the mark of an integrate that was killed counts for nothing, and the next look removes it', async (t) => {
  const { f, tree } = intentTree(HELD_LISTS);
  const running = await held(t, f, tree, ['integrate']);
  const dir = path.dirname(jobFile(f));
  const marks = () => fs.readdirSync(dir).filter((name) => /-run-\d+\.json$/.test(name));
  assert.deepEqual(marks(), [`integrate-run-${running.child.pid}.json`]);
  running.child.kill('SIGKILL');
  await running.release();
  assert.equal(marks().length, 1, 'the kill left it');
  const planted = mutate(f, tree);
  assert.equal(planted.code, 0, shown(planted));
  assert.deepEqual(marks(), []);
});

/** This process's cache is the fixture's until the test ends, for a test that calls run-busy.cjs itself. */
function inCache(t, f) {
  const cache = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  t.after(() => {
    if (cache === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = cache;
  });
  return path.join(f.cache, 'specsmd-inferno', 'app', 'main');
}

/** The start time a mark carries of the process `pid`. */
function startOf(pid) {
  const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
  return stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19];
}

test('a look beside a mark that is being written neither reads it nor removes it, and what a killed run left half written goes', (t) => {
  const f = mutantRepo();
  const dir = inCache(t, f);
  const seen = [];
  const { renameSync } = fs;
  t.mock.method(fs, 'renameSync', (from, to) => {
    assert.deepEqual(busy.running(f.root), []);
    seen.push([path.basename(to), JSON.parse(fs.readFileSync(from, 'utf8')).step, fs.existsSync(to)]);
    renameSync(from, to);
  });
  busy.begin(f.root, 'integrate');
  assert.deepEqual(seen, [[`integrate-run-${process.pid}.json`, 'integrate', false]]);
  busy.end(f.root, 'integrate');
  assert.deepEqual(fs.readdirSync(dir), []);

  // A pid that is there: this process's parent, and one that may be another user's.
  const live = [process.ppid, 1];
  const dead = spawnSync(process.execPath, ['-e', '']).pid;
  const left = (pid) => [`gate-run-${pid}.json`, `integrate-run-${pid}.json.${pid}.0-a.tmp`];
  for (const pid of [dead, ...live]) {
    writeFile(path.join(dir, left(pid)[0]), '{"step":"ga');
    // A whole mark of a live process is none yet under its temporary name.
    writeFile(path.join(dir, left(pid)[1]), JSON.stringify({ step: 'integrate', pid, start: startOf(process.ppid), items: [] }));
  }
  assert.deepEqual(busy.running(f.root), []);
  assert.deepEqual(fs.readdirSync(dir).sort(), live.flatMap(left).sort());
});

test('a step looks for a record once more with its mark in place, so of the two that start together one sees the other', (t) => {
  const f = mutantRepo();
  const dir = inCache(t, f);
  fs.mkdirSync(dir, { recursive: true });
  writeFile(path.join(dir, 'review-item-a-one-job.json'), JSON.stringify({ pid: process.ppid, item: 'a-one', started: 'just now' }));
  const marked = [];
  t.mock.method(jobs, 'alive', () => marked.push(fs.existsSync(path.join(dir, `gate-run-${process.pid}.json`))) > 0);
  assert.throws(() => busy.begin(f.root, 'gate'), { code: 'RECORD_RUNNING', message: /^a record of item a-one is running in this tree \(pid \d+, started just now\); wait for it: / });
  assert.deepEqual(marked, [true]);
});

test('two integrates in one tree each hold their own mark, so the end of one leaves the other\'s', (t) => {
  const f = mutantRepo();
  const dir = inCache(t, f);
  busy.begin(f.root, 'integrate', { items: ['a-one'] });
  const own = path.join(dir, `integrate-run-${process.pid}.json`);
  assert.deepEqual(busy.running(f.root), [], 'a step never meets itself');
  // The mark of another live process: this one's parent.
  const other = path.join(dir, `integrate-run-${process.ppid}.json`);
  const { start, ...mark } = JSON.parse(fs.readFileSync(own, 'utf8'));
  writeFile(other, JSON.stringify({ ...mark, pid: process.ppid, start: startOf(process.ppid) }));
  busy.end(f.root, 'integrate');
  assert.ok(!fs.existsSync(own));
  assert.deepEqual(busy.running(f.root).map((entry) => [entry.step, entry.pid, entry.items]), [['integrate', process.ppid, ['a-one']]]);
});

test('a dispatch whose files a running integrate reads is logged and told which run and which path; one it does not read says nothing', async (t) => {
  const f = dispatched(t, { a: ['scripts/a/x.mjs', 'docs/'], b: ['docs/b.md'], c: ['.specs-inferno/notes.md', 'Makefile'], d: ['scripts/'], e: ['lib/'], g: ['bin/'] });
  for (const [item, was, is] of [['d', 'scripts/', 'scripts'], ['e', 'lib/', '"l*/x.js"']]) {
    const file = `.specs-inferno/intents/alpha/work-items/${item}.md`;
    f.write(file, fs.readFileSync(path.join(f.root, file), 'utf8').replace(`- ${was}\n`, `- ${is}\n`));
  }
  const hold = 'touch ../held; until [ -f ../go ] || [ ! -d ../repo ]; do sleep 0.05; done';
  f.write('.specs-inferno/config.yaml', `delivery:\n  base_branch: main\nverification:\n  integrate:\n    - ${JSON.stringify(hold)}\n  finalize_scopes:\n    ${JSON.stringify(hold)}: ["scripts/a/**", "/lib/**", "Make*"]\n`);
  f.write('scripts/a/y.mjs', 'the landing\n');
  f.git('add', '-A');
  f.git('commit', '-qm', 'the landing');
  const before = f.human('dispatch-log', 'alpha', '--item', 'b', '--tier', 'strong', '--agent', 'builder', '--tree', f.root);
  assert.equal(before.code, 0, before.out);
  const running = await held(t, f, f.root, ['integrate']);
  const log = (item) => f.human('dispatch-log', 'alpha', '--item', item, '--tier', 'strong', '--agent', 'builder', '--tree', f.root);
  const quiet = log('b');
  assert.equal(quiet.code, 0, quiet.out);
  assert.doesNotMatch(quiet.out, /reads/);
  const met = log('c');
  assert.equal(met.code, 0, met.out);
  assert.match(met.out, /^dispatch \S+$/m);
  assert.match(met.out, new RegExp(`^an integrate \\(pid ${running.child.pid}, started \\S+\\) reads Makefile, which this dispatch owns: an edit there before it ends can void that run or turn it red$`, 'm'));
  // A folder, one named without its slash, one that is not there yet, and a glob, held to a scope that starts at the root.
  for (const [item, entry] of [['d', 'scripts'], ['e', 'l*/x.js'], ['g', 'bin/']]) {
    const { out } = log(item);
    assert.ok(out.includes(` reads ${entry}, which this dispatch owns`), out);
  }
  const ended = await running.release();
  assert.equal(ended.code, 0, ended.out);
  assert.doesNotMatch(ended.out, /dispatch/, 'the integrate lands beside the open dispatches and says nothing of them');
  assert.doesNotMatch(log('c').out, /reads/, 'no run, no line');
});
