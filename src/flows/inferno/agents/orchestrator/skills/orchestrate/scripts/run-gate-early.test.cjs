'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const jobs = require('./run-jobs.cjs');
const { homeOf } = require('./run-state-dir.cjs');
const { BRANCH, cacheOf, commit, config, fixture, git, groupGone, harnessFix, nextVerdicts, passed, red, run: gated, touch, whole, write } = require('./run-lanes-fixture.cjs');
const { writeFile } = require('./test-write.cjs');

// The gate's full suites and its lanes started only after the intent review, so a red only they can
// find was met last and cost the whole gate again: 15.4 of one count's 30.1 hours. `gate --detach
// --early` starts them once the last item landed, the lanes after the commands, in a tree beside the
// intent tree, so a review's record and a builder write in the intent tree meanwhile and void nothing.

const RUN = path.join(__dirname, 'run.cjs');
const LEDGER = '.specs-inferno/state.yaml';
const ledger = (status, base = 'main') => `project:\n  name: demo\nintents:\n  - id: demo\n    title: "Demo"\n    status: in_progress\n    base_branch: ${base}\n    depends_on_intents: []\n` +
  `    work_items:\n      - id: gift-card\n        title: "Gift card"\n        kind: behavior\n        complexity: low\n        status: ${status}\n        depends_on: []\n`;

/** The lanes fixture with a ledger whose one item has landed, and one commit, in the lanes' scope unless `file` is out of it. */
function landed(t, source = config({ smoke: '0' }), status = 'completed', { base, file } = {}) {
  const f = fixture(t, source);
  f.lanes = `${fs.realpathSync(f.tree)}.lanes`;
  f.trees.push(f.lanes);
  write(f.tree, LEDGER, ledger(status, base));
  touch(f, file);
  return f;
}

/** Run run.cjs with no intent review on record, which the shared `run` would write first. */
function run(f, ...args) {
  const result = spawnSync(process.execPath, [RUN, ...args, '--tree', f.tree], {
    cwd: f.tree, encoding: 'utf8', env: { ...process.env, CLAUDE_BUILD_WRAPPED: '1', XDG_CACHE_HOME: f.cache },
  });
  return { code: result.status, out: result.stdout, err: result.stderr };
}

const early = (f, ...extra) => run(f, 'gate', '--detach', '--early', ...extra);
const wait = (f, minutes = '1', ...extra) => run(f, 'gate', '--wait', '--minutes', minutes, ...extra);
const lines = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim().split('\n') : []);
/** What ran in `dir`: the finalize commands, then the lanes. */
const ranIn = (dir) => [...lines(path.join(dir, '.runs')), ...lines(path.join(dir, '.lane-runs'))];
const job = (f, name) => jobs.readJson(path.join(cacheOf(f), `${name}.json`));

function until(done) {
  for (let i = 0; i < 600 && !done(); i += 1) jobs.sleepSync(50);
  return done();
}

test('the early step folds the base, runs the commands and then the lanes beside the tree, and a gate on the same code starts none of them again', (t) => {
  const f = landed(t, `${config({ smoke: '0', windows: '0' })}  merge_slot: true\n`);
  git(f.tree, 'checkout', '-q', 'main');
  write(f.tree, 'docs/base.txt', 'the base moved\n');
  commit(f.tree, 'the base moved');
  git(f.tree, 'checkout', '-q', BRANCH);

  const started = early(f);
  passed(started);
  assert.match(started.out, /^folded main into /m);
  assert.ok(!fs.existsSync(path.join(f.tree, '.git/inferno-merge-slot.json')), 'no ticket is taken');
  const ended = wait(f);
  passed(ended);
  assert.match(ended.out, new RegExp(`^PASS \\d+s ${whole}$`, 'm'));
  assert.match(ended.out, /^GREEN lane smoke \d+s$/m);
  assert.match(ended.out, /^GREEN lane windows \d+s$/m);
  assert.match(ended.out, /^early checks green [0-9a-f]+: the gate after the intent review runs again only what changed since$/m);
  assert.doesNotMatch(ended.out, /^green /m, 'an early green is not the gate\'s');
  // The two lanes run side by side, so either may be the first to say so.
  const [first, ...beside] = ranIn(f.lanes);
  assert.deepEqual([first, ...beside.sort()], ['whole', 'smoke', 'windows']);
  assert.deepEqual(ranIn(f.tree), []);
  assert.equal(git(f.lanes, 'rev-parse', 'HEAD'), git(f.tree, 'rev-parse', 'HEAD'));
  assert.ok(fs.existsSync(path.join(f.lanes, 'docs/base.txt')));

  // The gate still asks for the intent review, and with it reuses every proof.
  const unreviewed = run(f, 'gate', '--detach');
  assert.equal(unreviewed.code, 3, unreviewed.out + unreviewed.err);
  const gate = gated(f, 'gate', '--detach');
  passed(gate);
  assert.match(gate.out, /^GREEN lane smoke \(unchanged since /m);
  const verdict = wait(f);
  passed(verdict);
  assert.match(verdict.out, new RegExp(`^GREEN \\d+s ${whole} \\(unchanged since `, 'm'));
  assert.match(verdict.out, /^green [0-9a-f]+$/m);
  assert.deepEqual(ranIn(f.tree), []);
});

test('the early checks fold and read the base the gate does: the intent\'s own before the config\'s, and a --base before both', (t) => {
  for (const [own, named] of [['release', []], ['main', ['--base', 'release']]]) {
    const f = landed(t, `${config({ smoke: '0' })}  base_scoped: ["${whole}"]\n`, 'completed', { base: own, file: 'docs/readme.txt' });
    git(f.tree, 'checkout', '-q', '-b', 'release', 'main');
    touch(f);
    git(f.tree, 'checkout', '-q', BRANCH);
    const started = early(f, ...named);
    passed(started);
    assert.match(started.out, /^folded release into /m);
    assert.match(started.out, new RegExp(`^wait with: node \\S+run\\.cjs gate --wait --tree ${f.tree}${['', ...named].join(' ')}$`, 'm'));
    const ended = wait(f, '1', ...named);
    passed(ended);
    assert.match(ended.out, /^SKIP smoke \(no path in scope changed\)$/m, 'what the base brought is not this branch\'s to walk a lane for');
    const gate = gated(f, 'gate', ...named);
    passed(gate);
    assert.match(gate.out, new RegExp(`^GREEN \\d+s ${whole} \\(unchanged since `, 'm'), 'a proof that names the merge base names the gate\'s');
    assert.deepEqual(ranIn(f.tree), []);
  }
});

test('with an item that has not landed the early step is refused before anything folds or runs', (t) => {
  for (const status of ['pending', 'in_progress']) {
    const f = landed(t, config(), status);
    harnessFix(f, 'docs/late.txt', false);
    const refused = early(f);
    assert.equal(refused.code, 3, refused.out + refused.err);
    assert.match(refused.err, new RegExp(`^ERROR \\[ITEMS_OPEN\\] .*1 item\\(s\\) of demo have not landed: gift-card \\(${status}\\)`, 'm'));
    assert.ok(!fs.existsSync(path.join(f.tree, 'docs/late.txt')) && !fs.existsSync(f.lanes));
  }
  passed(early(landed(t, config(), 'deferred')));
});

test('no lane starts before every command is green, and a red one starts none and names the next call', (t) => {
  const f = landed(t, config({ smoke: '0' }, ['node proof.cjs hold', whole]));
  passed(early(f));
  assert.ok(until(() => ranIn(f.lanes).includes('hold')));
  const running = wait(f, '0.02');
  assert.equal(running.code, 4, running.out + running.err);
  assert.match(running.out, new RegExp(`^call node \\S+run\\.cjs gate --wait --tree ${f.tree} again$`, 'm'), 'the wait is on the intent tree, whose job it is');
  // A gate would run beside a job that may still start lanes, so it is refused until that job ends.
  const beside = gated(f, 'gate', '--detach');
  assert.equal(beside.code, 2, beside.out + beside.err);
  assert.match(beside.err, /GATE_RUNNING/);
  assert.equal(job(f, 'lane-smoke-job'), null);
  writeFile(f.release, '');
  passed(wait(f));
  assert.deepEqual(ranIn(f.lanes), ['hold', 'whole', 'smoke']);

  const g = landed(t, config({ smoke: '0' }, [red, whole]));
  passed(early(g));
  const ended = wait(g);
  assert.equal(ended.code, 2, ended.out + ended.err);
  assert.match(ended.out, new RegExp(`^FAIL \\d+s ${red} -> ${cacheOf(g)}/gate-`, 'm'), 'its log is in the intent tree\'s folder');
  assert.match(ended.out, new RegExp(`^send each red to its item's builder, then start the early checks on the fix: run\\.cjs gate --detach --early --tree ${g.tree}$`, 'm'));
  assert.equal(job(g, 'lane-smoke-job'), null);
  assert.deepEqual(ranIn(g.lanes), ['red']);
});

test('early checks whose process died without a result are no verdict, and the wait names their own start', (t) => {
  const f = landed(t, config({ smoke: '0' }, ['node proof.cjs hold']));
  passed(early(f));
  assert.ok(until(() => ranIn(f.lanes).includes('hold')));
  const { pid } = job(f, 'gate-job');
  process.kill(-pid, 'SIGKILL');
  assert.ok(until(() => !jobs.alive({ pid })));
  const ended = wait(f);
  assert.equal(ended.code, 5, ended.out + ended.err);
  assert.match(ended.out, new RegExp(`^gate process ${pid} ended without a result -> [^]*\\nstart it again with: run\\.cjs gate --detach --early --tree ${f.tree}\\n$`));
  writeFile(f.release, '');
  passed(early(f));
  passed(wait(f));
});

test('a red of the early checks is the red a later rerun gives its cause for, early or in the gate', (t) => {
  const check = 'node lane.cjs check file';
  const f = landed(t, config({}, [check]));
  writeFile(f.code, '1');
  passed(early(f));
  const ended = wait(f);
  assert.equal(ended.code, 2, ended.out + ended.err);
  assert.match(ended.out, new RegExp(`run the same code again with its cause: run\\.cjs gate --detach --early --cause "<why>" --by <who> --tree ${f.tree}$`, 'm'));
  assert.doesNotMatch(ended.out, /--tree \S+\.lanes/, 'every call it prints is one on the intent tree');
  assert.match(gated(f, 'gate').out, /^no --cause on a rerun of the red node lane\.cjs check file /m);

  writeFile(f.code, '0');
  passed(early(f, '--cause', 'the port was taken', '--by', 'lead'));
  const green = wait(f);
  passed(green);
  assert.match(green.out, /^RERUN node lane\.cjs check file \S+: red in gate-\S+, cause by lead: "the port was taken"$/m);
  const greens = path.join(f.cache, 'specsmd-inferno/app/green-commands');
  const [record] = fs.readdirSync(greens).filter((name) => name.endsWith('.rerun')).map((name) => jobs.readJson(path.join(greens, name)));
  assert.equal(record.branch, BRANCH);
  const gate = gated(f, 'gate');
  passed(gate);
  assert.match(gate.out, /^RERUN node lane\.cjs check file /m, 'the gate that reuses the green carries its cause');
});

test('a commit after the early checks makes the gate run again what its scope reaches, and nothing else', (t) => {
  const f = landed(t, `${config({ smoke: '0' })}  finalize_scopes:\n    "${whole}": ["docs/**"]\n`);
  passed(early(f));
  passed(wait(f));
  touch(f, 'docs/readme.txt');
  passed(gated(f, 'gate', '--detach'));
  passed(wait(f));
  assert.deepEqual(ranIn(f.tree), ['whole']);
  touch(f);
  passed(gated(f, 'gate', '--detach'));
  passed(wait(f));
  assert.deepEqual(ranIn(f.tree), ['whole', 'smoke']);
});

test('the checks run on an ignored --config, a mutant in the intent tree reaches none of them, and the gate reads their proofs', (t) => {
  const f = landed(t);
  write(f.tree, '.gitignore', '.runs\n.lane-runs\n.cache/\n');
  commit(f.tree, 'ignore the cache');
  const selected = path.join(f.tree, '.cache/gate.yaml');
  write(f.tree, '.cache/gate.yaml', config({ smoke: `wait ${f.release}` }, ['node proof.cjs hold']));
  passed(early(f, '--config', selected));
  assert.ok(until(() => ranIn(f.lanes).includes('hold')));

  // The intent tree is free: a mutate breaks a file every check reads, while the command and then the lane run.
  const mutate = () => run(f, 'mutate', '--file', 'src/input.txt', '--line', '1', '--replace', 'broken', '--test', 'exit 1');
  const beside = mutate();
  passed(beside);
  writeFile(f.release, '');
  assert.ok(until(() => job(f, 'lane-smoke-job') !== null));
  passed(mutate());
  const ended = wait(f, '1', '--config', selected);
  passed(ended);
  assert.match(ended.out, /^PASS \d+s node proof\.cjs hold$/m);
  assert.match(ended.out, /^GREEN lane smoke \d+s$/m);
  assert.equal(lines(f.laneEnv).at(-1), 'smoke .cache/gate.yaml');

  const gate = gated(f, 'gate', '--detach', '--config', selected);
  passed(gate);
  assert.match(gate.out, /^GREEN lane smoke \(unchanged since /m);
  const verdict = wait(f, '1', '--config', selected);
  passed(verdict);
  assert.match(verdict.out, /^GREEN \d+s node proof\.cjs hold \(unchanged since /m);
  assert.deepEqual(ranIn(f.tree), []);
});

test('a gate started while an early lane walks the same code waits on that lane and starts none beside it, and an instrument red of it takes the accept', (t) => {
  const f = landed(t, config({ smoke: 'file' }));
  const hold = `until [ -f ${f.release} ]; do sleep 0.05; done; node lane.cjs smoke file ${f.code}`;
  write(f.tree, '.specs-inferno/config.yaml', config({ smoke: '0' }).replace('node lane.cjs smoke 0', JSON.stringify(hold)));
  touch(f);
  writeFile(f.code, '11');
  passed(early(f));
  assert.ok(until(() => jobs.alive(job(f, 'lane-smoke-job'))));
  const walking = job(f, 'lane-smoke-job');
  const gate = gated(f, 'gate', '--detach');
  passed(gate);
  assert.match(gate.out, new RegExp(`^smoke lane walks this code already pid ${walking.pid}, started `, 'm'));
  assert.equal(job(f, 'lane-smoke-job').pid, walking.pid);
  writeFile(f.release, '');
  const ended = wait(f);
  assert.equal(ended.code, 3, ended.out + ended.err);
  assert.match(ended.out, /^INSTRUMENT RED lane smoke \(exit 11\)/m);
  assert.match(ended.out, new RegExp(`^land the harness fix on main, then: node \\S+run\\.cjs smoke --accept --harness-fix <sha> --tree ${f.tree}$`, 'm'));
  assert.deepEqual([ranIn(f.tree).includes('smoke'), ranIn(f.lanes).filter((name) => name === 'smoke')], [false, ['smoke']]);

  passed(run(f, 'smoke', '--accept', '--harness-fix', harnessFix(f)));
  const held = wait(f);
  passed(held);
  assert.match(held.out, /^ACCEPTED lane smoke instrument red/m);
});

test('an early lane\'s product red its own verdicts file proves intermittent takes the accept in the intent tree', (t) => {
  const name = 'checkout.test.mjs "redeems a card"';
  const source = config({ smoke: '0' }, [whole], ['src/**'], { smoke: { verdicts: 'verdicts.json' } })
    .replace('node lane.cjs smoke 0', 'cp ../verdicts-next.json verdicts.json && node lane.cjs smoke 10');
  const f = landed(t, source);
  write(f.tree, '.gitignore', '.runs\n.lane-runs\nverdicts.json\n');
  commit(f.tree, 'ignore the verdicts');
  nextVerdicts(f, [[name, 'green', 'green']]);
  passed(early(f));
  const owed = wait(f);
  assert.equal(owed.code, 3, owed.out + owed.err);
  assert.match(owed.out, /^the lane proved every red intermittent: .* smoke --accept-intermittent /m);
  assert.ok(!fs.existsSync(path.join(f.tree, 'verdicts.json')));
  passed(run(f, 'smoke', '--accept-intermittent', '--test', name, '--reason', 'a race under load', '--by', 'lead'));
  const held = wait(f);
  passed(held);
  assert.ok(held.out.includes(`ACCEPTED lane smoke intermittent: ${name}`), held.out);
});

test('a result of the early checks names the intent tree and its branch, and every log stands in that tree\'s folder', (t) => {
  const f = landed(t);
  passed(early(f));
  passed(wait(f));
  const result = job(f, 'gate-job.result');
  assert.deepEqual([result.tree, result.branch, result.early, result.started], [fs.realpathSync(f.tree), BRANCH, true, ['smoke']]);
  const lane = job(f, 'lane-smoke-job.result');
  assert.ok(lane.log.startsWith(`${cacheOf(f)}/lane-smoke-`), lane.log);
  assert.equal(lane.tree, f.lanes);
});

test('a fix in the scope of a walking early lane: the gate refuses and names the supersede, which stops the walk in its own tree and starts afresh', (t) => {
  const f = landed(t, config({ smoke: 'wait' }, [whole], ['src/**'], { smoke: { stop: 'pwd >> ../stops' } }));
  passed(early(f));
  assert.ok(until(() => ranIn(f.lanes).includes('smoke')));
  const walking = job(f, 'lane-smoke-job');
  // A second early step never moves the tree under the walk.
  const again = early(f);
  assert.equal(again.code, 2, again.out + again.err);
  assert.match(again.err, /GATE_RUNNING/);

  touch(f);
  const stale = gated(f, 'gate', '--detach');
  assert.equal(stale.code, 2, stale.out + stale.err);
  assert.match(stale.err, new RegExp(`GATE_RUNNING\\] the smoke lane walks commit [0-9a-f]{7} \\(pid ${walking.pid}, .*and what it reads changed since: .*gate --detach --supersede`));
  assert.ok(jobs.alive(walking), 'the walk goes on for the reds it still finds');

  const superseded = early(f, '--supersede');
  passed(superseded);
  assert.match(superseded.out, new RegExp(`^superseded smoke lane pid ${walking.pid}: stopped`, 'm'));
  assert.deepEqual(lines(path.join(path.dirname(f.tree), 'stops')), [f.lanes]);
  assert.equal(git(f.lanes, 'rev-parse', 'HEAD'), git(f.tree, 'rev-parse', 'HEAD'));
  writeFile(f.release, '');
  passed(wait(f));
});

test('the early checks keep nobody out: no other intent waits behind them, and the intent tree reads as free', (t) => {
  const f = landed(t, config({ smoke: 'wait' }));
  passed(early(f));
  assert.ok(until(() => jobs.alive(job(f, 'lane-smoke-job'))));
  const env = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  t.after(() => {
    if (env === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = env;
  });
  const slot = require('./run-slot.cjs');
  const busy = require('./run-busy.cjs');
  assert.deepEqual(slot.queue(f.tree).heads, []);
  assert.deepEqual(busy.running(f.tree), []);
  assert.deepEqual(busy.running(f.lanes).map((entry) => entry.lane), ['smoke']);
  assert.equal(job(f, 'lane-smoke-job').branch, BRANCH, 'the job names the branch it proves');
  // A step's job is told apart the same way: this one, played by the lane's process, works in the tree beside.
  const { lane, ...step } = job(f, 'lane-smoke-job');
  writeFile(path.join(cacheOf(f), 'integrate-job.json'), JSON.stringify({ ...step, step: 'integrate', items: [] }));
  assert.deepEqual([busy.running(f.tree), busy.running(f.lanes).map((entry) => entry.step)], [[], ['lane', 'integrate']]);
  assert.equal(homeOf(f.lanes), fs.realpathSync(f.tree));
});

test('a command that names the intent tree by its path is refused before the tree is made, however it spells it', (t) => {
  const f = landed(t);
  const home = os.homedir();
  const under = path.join(home, 'app');
  const { sideTree } = require('./run-side-tree.cjs');
  const spelledIn = (tree, command) => () => sideTree(tree, 'lanes', undefined, [command]);
  for (const command of [`cd ${f.tree} && npm test`, `tools/remote.sh "${f.tree}" npm test`, `npm test --prefix=${f.tree}/src`]) {
    write(f.tree, '.specs-inferno/config.yaml', config({ smoke: '0' }, [JSON.stringify(command)]));
    commit(f.tree, 'a command by path');
    const refused = early(f);
    assert.equal(refused.code, 2, refused.out + refused.err);
    assert.ok(refused.err.includes(`ERROR [TREE_PATH] this step runs in ${f.lanes}, and "${command}" names ${f.tree} by its path`), refused.err);
    assert.match(refused.err, /write \. in place of that path where the command stands, then run the step again/);
    assert.ok(!fs.existsSync(f.lanes));
  }
  write(f.tree, '.specs-inferno/config.yaml', config({ smoke: '0' }).replace('node lane.cjs smoke 0', `cd ${f.tree} && node lane.cjs smoke 0`));
  commit(f.tree, 'a lane by path');
  assert.match(early(f).err, /TREE_PATH/);
  for (const command of ['cd ~/app && ls', 'cd "$HOME/app"', 'cd ${HOME}/app']) assert.throws(spelledIn(under, command), { code: 'TREE_PATH' });
  // A path beside the tree that only starts as the tree's does is another's.
  write(f.tree, '.specs-inferno/config.yaml', config({ smoke: '0' }, [`test ! -e ${f.tree}-other`]));
  commit(f.tree, 'another path');
  passed(early(f));
  passed(wait(f));
});

test('the tree beside is taken again for the next commit: what a check left untracked goes, a tracked file one changed is refused, and the bootstrap runs once', (t) => {
  const f = landed(t, `${config({}, ['touch left.txt.done && touch left.txt'])}worktree:\n  bootstrap:\n    - echo installed >> ../installs\n`);
  passed(early(f));
  // The check left a file the proof would be of, so its green is void, as in the gate.
  assert.equal(wait(f).code, 2);
  assert.ok(fs.existsSync(path.join(f.lanes, 'left.txt')));
  write(f.tree, '.specs-inferno/config.yaml', `${config({})}worktree:\n  bootstrap:\n    - echo installed >> ../installs\n`);
  commit(f.tree, 'the check leaves nothing');
  passed(early(f));
  passed(wait(f));
  assert.ok(!fs.existsSync(path.join(f.lanes, 'left.txt')));
  assert.deepEqual(lines(path.join(path.dirname(f.tree), 'installs')), ['installed']);

  write(f.lanes, 'src/input.txt', 'a check wrote here\n');
  touch(f);
  const refused = early(f);
  assert.equal(refused.code, 2, refused.out + refused.err);
  assert.match(refused.err, new RegExp(`SIDE_CHANGED\\] only the runner's own checks write in ${f.lanes}, and one changed src/input\\.txt there`));
  assert.equal(fs.readFileSync(path.join(f.lanes, 'src/input.txt'), 'utf8'), 'a check wrote here\n');
});

test('a bootstrap that fails leaves nothing checked, and the wait says where its log is', (t) => {
  const f = landed(t, `${config()}worktree:\n  bootstrap:\n    - exit 7\n`);
  passed(early(f));
  const ended = wait(f);
  assert.equal(ended.code, 2, ended.out + ended.err);
  assert.match(ended.out, /BOOTSTRAP_FAILED\] worktree\.bootstrap failed in \S+\.lanes -> \S+\.log, so nothing was checked there/);
  assert.deepEqual(ranIn(f.lanes), []);
});

test('a folder nobody made for this step is neither cleared nor taken', (t) => {
  const f = landed(t);
  fs.mkdirSync(f.lanes);
  writeFile(path.join(f.lanes, 'notes.txt'), 'mine\n');
  const refused = early(f);
  assert.equal(refused.code, 2, refused.out + refused.err);
  assert.match(refused.err, /PATH_TAKEN/);
  fs.rmSync(f.lanes, { recursive: true });
  git(f.tree, 'worktree', 'add', '-q', '--detach', f.lanes, 'main');
  assert.match(early(f).err, /PATH_TAKEN/);
  assert.equal(git(f.lanes, 'rev-parse', 'HEAD'), git(f.tree, 'rev-parse', 'main'));
});

for (const [moment, finalize, stem] of [['a finalize command', 'env node proof.cjs hold', 'gate-job'], ['a lane', `env ${whole}`, 'lane-smoke-job']]) {
  test(`teardown while ${moment} runs beside the tree stops it, closes the session it had open and removes that tree with its records`, (t) => {
    const session = "  session:\n    match: '^env '\n    open: echo open >> ../sessions\n    run: bash -c \"$INFERNO_TEST\"\n    close: echo close >> ../sessions\n";
    const f = fixture(t, `${config({ smoke: 'wait' }, [finalize])}${session}`);
    git(f.tree, 'checkout', '-q', 'main');
    write(f.tree, LEDGER, ledger('completed'));
    commit(f.tree, 'the ledger');
    const branch = 'inferno-intent/demo-00000000T000001Z';
    const tree = path.join(path.dirname(f.tree), 'intent');
    git(f.tree, 'worktree', 'add', '-q', '-b', branch, tree);
    const own = { ...f, tree, lanes: `${fs.realpathSync(tree)}.lanes` };
    f.trees.push(tree, own.lanes);
    require('./run-processes.cjs').recordOwnership(tree, { intent: 'demo', run_id: 'run-1' });
    touch(own);
    passed(early(own));
    assert.ok(until(() => ranIn(own.lanes).includes(stem === 'gate-job' ? 'hold' : 'smoke')));
    const records = path.join(f.cache, 'specsmd-inferno/app/.detached');
    assert.equal(fs.readdirSync(records).length, 1);
    const running = jobs.readJson(path.join(f.cache, 'specsmd-inferno/app', branch, `${stem}.json`));
    assert.ok(jobs.alive(running));
    // The intent is closed and landed, as teardown asks, and what the early step started still runs.
    write(tree, LEDGER, ledger('completed').replace('status: in_progress', 'status: completed'));
    commit(tree, 'close the intent');
    git(f.tree, 'merge', '-q', '--no-edit', branch);
    // Stopped, it dies of teardown's signal only once it goes on: its session is closed after that, and not passed over.
    process.kill(running.pid, 'SIGSTOP');
    spawn(process.execPath, ['-e', `setTimeout(() => process.kill(${running.pid}, 'SIGCONT'), 1500)`], { stdio: 'ignore' });
    const done = spawnSync(process.execPath, [RUN, 'teardown', '--tree', tree], { cwd: f.tree, encoding: 'utf8', env: { ...process.env, XDG_CACHE_HOME: f.cache } });
    assert.equal(done.status, 0, done.stdout + done.stderr);
    assert.ok(!jobs.alive(running));
    assert.ok(until(() => groupGone(running.pid)), 'nothing it started runs on');
    assert.ok(!fs.existsSync(own.lanes) && !fs.existsSync(tree), done.stdout);
    assert.deepEqual(fs.readdirSync(records), []);
    assert.doesNotMatch(git(f.tree, 'worktree', 'list'), /\.lanes/);
    assert.deepEqual(lines(path.join(path.dirname(f.tree), 'sessions')), ['open', 'close']);
  });
}

test('a finalize command held by the fixture outlives its tree and not the fixture, so a teardown that leaves one is seen and leaves nothing behind', (t) => {
  const f = fixture(t);
  // Left by its shell, as by a job that was stopped alone, so this blocked process has none of it to reap.
  const pid = Number(spawnSync('sh', ['-c', `"${process.execPath}" proof.cjs hold > /dev/null 2>&1 & echo $!`], { cwd: f.tree, encoding: 'utf8' }).stdout);
  const ended = () => { try { return !process.kill(pid, 0); } catch (error) { return error.code === 'ESRCH'; } };
  assert.ok(until(() => lines(path.join(f.tree, '.runs')).includes('hold')));
  fs.rmSync(f.tree, { recursive: true });
  jobs.sleepSync(300);
  assert.ok(pid > 1 && !ended());
  const dir = path.dirname(f.tree);
  fs.renameSync(dir, `${dir}-gone`);
  const over = until(ended);
  fs.renameSync(`${dir}-gone`, dir);
  assert.ok(over);
});

test('--early takes neither a wait nor a lane, and a call in the intent tree without --detach starts nothing', (t) => {
  const f = landed(t);
  for (const args of [['--wait', '--early'], ['--detach', '--early', '--lanes-only'], ['--detach', '--early', '--lane', 'smoke'], ['--early']]) {
    const refused = run(f, 'gate', ...args);
    assert.equal(refused.code, 1, refused.out + refused.err);
    assert.match(refused.err, /BAD_ARGS\] gate takes --early (only )?with --detach/);
  }
  assert.ok(!fs.existsSync(f.lanes));
});
