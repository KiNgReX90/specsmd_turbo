const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const RUN = path.join(__dirname, 'run.cjs');
const { tempDir } = require('./test-temp.cjs');
const { writeFile } = require('./test-write.cjs');
const host = require('./review-fixture.cjs');
const { INTENT_REVIEW } = require('./run-review-mutants-fixture.cjs');
const attributed = require('./run-attribution-fixture.cjs');
const fixtures = require('./run-fixture.cjs');
const lanes = require('./run-lanes-fixture.cjs');
const marks = require('./run-criterion-marks-fixture.cjs');

// An intent run branch, the only kind of branch that keeps a run config.
const BRANCH = 'inferno-intent/demo-00000000T000000Z';
const DEFAULT = '.specs-inferno/config.yaml';
const RUN_CONFIG = '.specs-inferno/config.run.yaml';

/** A host config whose finalize and integrate commands name the config they came from. */
function config(name) {
  return `delivery:\n  base_branch: main\nverification:\n  finalize:\n    - node proof.cjs ${name}-final\n` +
    `  integrate:\n    - node proof.cjs ${name}-integrate\n`;
}

function write(tree, file, body) {
  fs.mkdirSync(path.dirname(path.join(tree, file)), { recursive: true });
  writeFile(path.join(tree, file), body);
}

function git(tree, ...args) {
  return execFileSync('git', args, { cwd: tree, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

/** A tree on the run branch with the repo config and a run config, each command logging its name to `.runs`. */
function fixture(t) {
  const dir = tempDir('inferno-run-config-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const tree = path.join(dir, 'app');
  fs.mkdirSync(tree);
  git(tree, 'init', '-q', '-b', 'main');
  git(tree, 'config', 'user.email', 'test@example.com');
  git(tree, 'config', 'user.name', 'Test');
  write(tree, '.gitignore', '.runs\n');
  write(tree, 'src/input.txt', 'one\n');
  write(tree, DEFAULT, config('repo'));
  write(tree, RUN_CONFIG, config('run'));
  write(tree, 'proof.cjs', "require('node:fs').appendFileSync('.runs', process.argv[2] + '\\n');\n");
  git(tree, 'add', '-A');
  git(tree, 'commit', '-qm', 'fixture');
  git(tree, 'checkout', '-qb', BRANCH);
  return { dir, tree, cache: path.join(dir, 'cache') };
}

function run(f, ...args) {
  host.reviewBefore(args, f.tree);
  // CLAUDE_BUILD_WRAPPED is claude-build's nested-call marker: a fake command runs as is and never queues on the machine-wide build lock.
  const result = spawnSync(process.execPath, [RUN, ...args], {
    cwd: f.tree, encoding: 'utf8', env: { ...process.env, CLAUDE_BUILD_WRAPPED: '1', XDG_CACHE_HOME: f.cache },
  });
  return { code: result.status, out: result.stdout, err: result.stderr };
}

function ran(f) {
  const file = path.join(f.tree, '.runs');
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim().split('\n') : [];
}

function passed(result) {
  assert.equal(result.code, 0, result.out + result.err);
}

/** A committed source change, so a command proven on the old tree runs again instead of reusing its proof. */
function edit(f) {
  fs.appendFileSync(path.join(f.tree, 'src/input.txt'), 'more\n');
  git(f.tree, 'commit', '-qam', 'edit');
}

/** The record file the runner writes for the branch, read under the fixture's cache dir. */
function recordIn(f, branch) {
  const saved = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  try {
    return require('./run-config-record.cjs').recordFile(f.tree, branch);
  } finally {
    if (saved === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = saved;
  }
}

test('integrate without --config runs the config a gate recorded on the run branch', (t) => {
  const f = fixture(t);
  passed(run(f, 'gate', '--config', RUN_CONFIG));
  passed(run(f, 'integrate'));
  assert.deepEqual(ran(f), ['run-final', 'run-integrate']);
});

test('gate without --config runs the config an integrate recorded', (t) => {
  const f = fixture(t);
  passed(run(f, 'integrate', '--config', RUN_CONFIG));
  passed(run(f, 'gate'));
  assert.deepEqual(ran(f), ['run-integrate', 'run-final']);
});

test('a new --config replaces the record', (t) => {
  const f = fixture(t);
  passed(run(f, 'integrate', '--config', RUN_CONFIG));
  edit(f);
  passed(run(f, 'integrate', '--config', DEFAULT));
  edit(f);
  passed(run(f, 'integrate'));
  assert.deepEqual(ran(f), ['run-integrate', 'repo-integrate', 'repo-integrate']);
});

test('a call that fails records nothing', (t) => {
  const f = fixture(t);
  passed(run(f, 'integrate', '--config', RUN_CONFIG));
  assert.equal(run(f, 'integrate', '--config', '.specs-inferno/missing.yaml').code, 2);
  edit(f);
  passed(run(f, 'integrate'));
  assert.deepEqual(ran(f), ['run-integrate', 'run-integrate']);
});

test('a recorded config that is gone is refused, never replaced by the repo config', (t) => {
  const f = fixture(t);
  const outside = path.join(f.dir, 'outside.yaml');
  writeFile(outside, config('outside'));
  passed(run(f, 'integrate', '--config', outside));
  fs.rmSync(outside);
  const result = run(f, 'integrate');
  assert.equal(result.code, 2, result.out + result.err);
  assert.match(result.err, /BAD_CONFIG/);
  assert.ok(result.err.includes(outside), result.err);
  assert.match(result.err, /--config/);
  assert.deepEqual(ran(f), ['outside-integrate']);
});

test('a run no call named a config for reads the one the host names for its runs, and is refused where the tree has none', (t) => {
  const f = fixture(t);
  write(f.tree, DEFAULT, `${config('repo')}  run_config: .cache/run.yaml\n`);
  write(f.tree, '.gitignore', '.runs\n.cache/\n');
  git(f.tree, 'commit', '-qam', 'the host names it');
  const bare = run(f, 'integrate', '--tree', f.tree);
  assert.equal(bare.code, 2, bare.out + bare.err);
  assert.match(bare.err, /\[BAD_CONFIG\] verification\.run_config names \.cache\/run\.yaml for the runs of this host, and \S+ has no such file/);
  assert.deepEqual(ran(f), []);
  write(f.tree, '.cache/run.yaml', config('run'));
  passed(run(f, 'integrate', '--tree', f.tree));
  assert.deepEqual(ran(f), ['run-integrate']);
  // A config a call names goes before it, and so does the record that call leaves.
  write(f.tree, 'src/input.txt', 'two\n');
  git(f.tree, 'commit', '-qam', 'more');
  passed(run(f, 'integrate', '--tree', f.tree, '--config', RUN_CONFIG));
  assert.equal(run(f, 'green', '--tree', f.tree).out.includes('--config .cache/run.yaml'), false);
  // The base branch keeps the repo config, as it keeps no record.
  git(f.tree, 'checkout', '-q', 'main');
  git(f.tree, 'merge', '-q', BRANCH);
  write(f.tree, 'src/input.txt', 'three\n');
  git(f.tree, 'commit', '-qam', 'on the base');
  passed(run(f, 'integrate', '--tree', f.tree));
  assert.equal(ran(f).at(-1), 'repo-integrate');
});

test('the base branch records nothing', (t) => {
  const f = fixture(t);
  git(f.tree, 'checkout', '-q', 'main');
  passed(run(f, 'integrate', '--tree', f.tree, '--config', RUN_CONFIG));
  passed(run(f, 'integrate', '--tree', f.tree));
  assert.deepEqual(ran(f), ['run-integrate', 'repo-integrate']);
  assert.equal(fs.existsSync(recordIn(f, 'main')), false);
});

test('a bare gate --wait waits on the gate the recorded config started', (t) => {
  const f = fixture(t);
  passed(run(f, 'gate', '--detach', '--config', RUN_CONFIG));
  passed(run(f, 'gate', '--wait', '--minutes', '0.5'));
  assert.deepEqual(ran(f), ['run-final']);
});

test('green without --config checks the proofs of the recorded config', (t) => {
  const f = fixture(t);
  passed(run(f, 'gate', '--config', RUN_CONFIG));
  passed(run(f, 'green'));
});

test('a record of another version is no record', (t) => {
  const f = fixture(t);
  passed(run(f, 'integrate', '--config', RUN_CONFIG));
  const file = recordIn(f, BRANCH);
  const kept = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepEqual({ ...kept, recorded_at: null }, { version: 1, branch: BRANCH, config: RUN_CONFIG, step: 'integrate', recorded_at: null });
  writeFile(file, JSON.stringify({ ...kept, version: 2 }));
  passed(run(f, 'integrate'));
  assert.deepEqual(ran(f), ['run-integrate', 'repo-integrate']);
});

/** A bare integrate after the record was spoiled by `spoil(file)`: refused naming the record, no repo command run. */
function refusedOnSpoiledRecord(t, spoil) {
  const f = fixture(t);
  passed(run(f, 'integrate', '--config', RUN_CONFIG));
  const file = recordIn(f, BRANCH);
  spoil(file);
  edit(f);
  const result = run(f, 'integrate');
  assert.equal(result.code, 2, result.out + result.err);
  assert.match(result.err, /BAD_CONFIG/);
  assert.ok(result.err.includes(file), result.err);
  assert.match(result.err, /--config/);
  assert.deepEqual(ran(f), ['run-integrate']);
}

test('a record cut short is refused, never replaced by the repo config', (t) => {
  refusedOnSpoiledRecord(t, (file) => {
    const body = fs.readFileSync(file, 'utf8');
    writeFile(file, body.slice(0, body.lastIndexOf('}')));
  });
});

test('a record that cannot be read is refused, never replaced by the repo config', (t) => {
  refusedOnSpoiledRecord(t, (file) => {
    fs.rmSync(file);
    fs.mkdirSync(file);
  });
});

test('a version 1 record without a config path is refused, never replaced by the repo config', (t) => {
  refusedOnSpoiledRecord(t, (file) => {
    writeFile(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), config: 7 }));
  });
});

/** The CLI fixture with a run config whose bootstrap and integrate differ from the repo's, committed on main. */
function withRunConfig(t) {
  const fixture = fixtures.repo();
  t.after(() => fs.rmSync(fixture.dir, { recursive: true, force: true }));
  const body = fixtures.CONFIG
    .replace('echo ran > node_modules/marker', 'echo ran > node_modules/run-marker')
    .replace('  finalize:', '  integrate:\n    - echo run integrate\n  finalize:');
  fixtures.write(fixture.root, RUN_CONFIG, body);
  fixtures.git(fixture.root, ['add', '-A']);
  fixtures.git(fixture.root, ['commit', '-qm', 'run config']);
  return fixture;
}

/** withRunConfig with alpha claimed, the claim naming the run config or, with `named` false, none. */
function claimed(t, named = true) {
  const fixture = withRunConfig(t);
  const claim = fixtures.run(fixture, ['claim', 'alpha', ...(named ? ['--config', RUN_CONFIG] : [])]);
  assert.equal(claim.code, 0, claim.out + claim.err);
  return fixture;
}

test("a claim's --config reaches the worktree bootstrap and the integrate in it", (t) => {
  const fixture = claimed(t);
  const made = fixtures.run(fixture, ['worktree', 'alpha', '--json']);
  assert.equal(made.code, 0, made.out + made.err);
  const tree = JSON.parse(made.out).path;
  assert.ok(fs.existsSync(path.join(tree, 'node_modules/run-marker')));
  assert.equal(fs.existsSync(path.join(tree, 'node_modules/marker')), false);
  const landed = fixtures.run(fixture, ['integrate', '--tree', tree]);
  assert.equal(landed.code, 0, landed.out + landed.err);
  assert.match(landed.out, /echo run integrate/);
});

test('a call that names the recorded config prints its calls with it', (t) => {
  const fixture = claimed(t);
  const tree = JSON.parse(fixtures.run(fixture, ['worktree', 'alpha', '--json']).out).path;
  const refused = fixtures.run(fixture, ['integrate', '--item', 'a-one', '--tree', tree]);
  assert.equal(refused.code, 3, refused.out + refused.err);
  assert.ok(refused.err.includes(`review --item a-one --tree ${tree} --config ${RUN_CONFIG}`), refused.err);
});

test("a worktree's --config reaches the integrate in it", (t) => {
  const fixture = claimed(t, false);
  const made = fixtures.run(fixture, ['worktree', 'alpha', '--config', RUN_CONFIG, '--json']);
  assert.equal(made.code, 0, made.out + made.err);
  const landed = fixtures.run(fixture, ['integrate', '--tree', JSON.parse(made.out).path]);
  assert.equal(landed.code, 0, landed.out + landed.err);
  assert.match(landed.out, /echo run integrate/);
});

test('a bare ship checks the proofs of the recorded config', (t) => {
  const fixture = claimed(t);
  const { tree } = fixtures.closed(fixture);
  const gated = fixtures.run(fixture, ['gate', '--tree', tree, '--config', RUN_CONFIG]);
  assert.equal(gated.code, 0, gated.out + gated.err);
  const shipped = fixtures.run(fixture, ['ship', 'alpha', '--tree', tree]);
  assert.equal(shipped.code, 0, shipped.out + shipped.err);
  assert.match(shipped.out, /shipped/);
});

test("a bare lane accept reads the recorded config's lane", (t) => {
  const f = lanes.fixture(t, lanes.config({ smoke: '0' }));
  lanes.write(f.tree, RUN_CONFIG, lanes.config({ smoke: '11' }));
  lanes.commit(f.tree, 'run config');
  lanes.touch(f);
  const fix = lanes.harnessFix(f);
  assert.equal(lanes.gated(f, '--config', RUN_CONFIG).code, 3);
  lanes.passed(lanes.run(f, 'smoke', '--accept', '--harness-fix', fix));
  lanes.passed(lanes.run(f, 'gate', '--wait', '--minutes', '0.5', '--config', RUN_CONFIG));
  const verdict = lanes.run(f, 'green', '--config', RUN_CONFIG);
  lanes.passed(verdict);
  assert.match(verdict.out, /ACCEPTED smoke instrument red, harness fix [0-9a-f]{7}/);
});

const CHECK = 'echo integrate ran';
const recordReview = (fixture, tree, ...flags) => host.run(fixture, ['review', '--tree', tree, '--reviewer', 'rev-1', ...flags]);

/** The intent tree of a plan whose a-one criterion 2 ends in a gate mark on an integrate command, proven under the config `under`. */
function markProven(under = RUN_CONFIG) {
  const { fixture, tree } = marks.planned(`the check exits 0 on this branch (gate: ${CHECK})`);
  marks.itemReviewed(fixture, tree);
  write(tree, RUN_CONFIG, fs.readFileSync(path.join(tree, DEFAULT), 'utf8'));
  git(tree, 'add', '-A');
  git(tree, 'commit', '-qm', 'a run config');
  const landed = host.run(fixture, ['integrate', '--tree', tree, '--config', under]);
  passed(landed);
  assert.match(landed.out, new RegExp(`^PASS \\S+ ${CHECK}$`, 'm'));
  return { fixture, tree };
}

test("the intent review reads the recorded config, so a mark integrate proved under it records clean and every printed call carries it", () => {
  const { fixture, tree } = markProven();
  const dispatched = host.run(fixture, ['review', '--tree', tree]);
  assert.equal(dispatched.code, 3, dispatched.out + dispatched.err);
  const calls = host.printed(dispatched.out, 'review');
  assert.ok(calls.length >= 2, dispatched.out);
  for (const call of calls) assert.equal(call[call.indexOf('--config') + 1], RUN_CONFIG, call.join(' '));

  write(tree, INTENT_REVIEW, marks.FIRST_AND_THIRD);
  const recorded = recordReview(fixture, tree);
  passed(recorded);
  assert.match(recorded.out, /intent review clean, recorded/);
  assert.match(recorded.out, new RegExp(`^then run\\.cjs gate --detach --tree \\S+ --config ${RUN_CONFIG}$`, 'm'));
});

test("the line of a mark with no green proof names the config it looked under, and the integrate it prints proves it there", () => {
  const { fixture, tree } = markProven(DEFAULT);
  const at = ['--config', RUN_CONFIG];
  assert.equal(host.run(fixture, ['review', '--tree', tree, ...at]).code, 3);
  write(tree, INTENT_REVIEW, marks.FIRST_AND_THIRD);
  const refused = recordReview(fixture, tree, ...at);
  assert.equal(refused.code, 2, refused.out + refused.err);
  assert.ok(refused.err.includes(`a command of verification.integrate with no green proof for this tree under ${RUN_CONFIG}: ` +
    `run run.cjs integrate --detach --tree ${tree} --config ${RUN_CONFIG}, ` +
    `then node ${RUN} integrate --wait --tree ${tree} --config ${RUN_CONFIG} to prove it`), refused.err);
  for (const landed of host.asPrinted(fixture, refused.err, 'integrate')) passed(landed);
  passed(recordReview(fixture, tree, ...at));
});

test('a detached integrate records the config it names, and one that names none runs under the record', (t) => {
  const f = fixture(t);
  passed(run(f, 'integrate', '--detach', '--config', RUN_CONFIG));
  passed(run(f, 'integrate', '--wait', '--minutes', '2'));
  write(f.tree, 'src/input.txt', 'two\n');
  git(f.tree, 'commit', '-qam', 'the next change');
  passed(run(f, 'integrate', '--detach'));
  passed(run(f, 'integrate', '--wait', '--minutes', '2'));
  assert.deepEqual(ran(f), ['run-integrate', 'run-integrate']);
});

test('mutate without --config runs its test through the recorded config', (t) => {
  const f = fixture(t);
  const wrapped = (name) => `${config(name)}mutate:\n  run: "node through.cjs ${name} {tree} {test}"\n`;
  write(f.tree, 'through.cjs', "require('fs').appendFileSync('.runs', `${process.argv[2]}\\n`);\n" +
    "process.exit(require('child_process').spawnSync('sh', ['-c', process.argv[4]], { stdio: 'inherit' }).status);\n");
  write(f.tree, DEFAULT, wrapped('repo'));
  write(f.tree, RUN_CONFIG, wrapped('run'));
  git(f.tree, 'add', '-A');
  git(f.tree, 'commit', '-qm', 'the wrapper of a mutant test');
  passed(run(f, 'integrate', '--config', RUN_CONFIG));
  const caught = run(f, 'mutate', '--file', 'src/input.txt', '--line', '1', '--replace', 'two', '--test', 'grep -q one src/input.txt || { echo "# fail 1"; exit 1; }');
  passed(caught);
  assert.match(caught.out, /caught yes/);
  assert.deepEqual(ran(f), ['run-integrate', 'run', 'run'], 'its test on the tree as it is, then on the mutant');
});

test('verify-item and the review of an item without --config read one real_app.prove, the recorded one', (t) => {
  const f = attributed.fixture(t, { a: { editable: ['a.cjs', 'integration/a.journey.mjs'], check: 'node -e "0"' } });
  const ledger = path.join(path.dirname(f.root), 'proved.txt');
  const proving = (name) => `delivery:\n  base_branch: main\nreal_app:\n  paths: ["integration/**"]\n  prove: "echo ${name} >> ${ledger}"\n`;
  f.write(DEFAULT, proving('repo'));
  f.write(RUN_CONFIG, proving('run'));
  f.write('.specsmd/inferno/flow.lock', host.hostLock());
  f.land('.specs-inferno', '.specsmd');
  f.git('branch', '-m', 'inferno-intent/alpha-00000000T000000Z');
  const landed = f.human('integrate', '--tree', f.root, '--config', RUN_CONFIG);
  assert.equal(landed.code, 0, landed.out);

  const dispatch = f.start('--item', 'a');
  f.write('a.cjs', 'module.exports = 2;\n');
  f.write('integration/a.journey.mjs', "await open('panel');\n");
  f.accepted(dispatch, ['a.cjs', 'integration/a.journey.mjs']);
  f.land('a.cjs', 'integration/a.journey.mjs');
  const verified = f.human('verify-item', 'a', '--tree', f.root);
  assert.equal(verified.code, 0, verified.out);
  assert.equal(fs.readFileSync(ledger, 'utf8'), 'run\n');

  // Detached, the job of a call that named no config runs under the recorded one too, and the wait it prints names it.
  const started = f.human('verify-item', 'a', '--tree', f.root, '--detach');
  assert.equal(started.code, 0, started.out);
  assert.match(started.out, new RegExp(`^wait with: node \\S+ verify-item a --wait --tree \\S+ --config ${RUN_CONFIG}$`, 'm'));
  const waited = f.human('verify-item', 'a', '--tree', f.root, '--wait', '--minutes', '2');
  assert.equal(waited.code, 0, waited.out);
  assert.equal(fs.readFileSync(ledger, 'utf8'), 'run\nrun\n');

  const review = f.human('review', '--item', 'a', '--tree', f.root);
  assert.equal(review.code, 3, review.out);
  assert.doesNotMatch(review.out, /(verify-item|prove) owed/);
  assert.match(review.out, /^dispatch specsmd-inferno-reviewer item a$/m);
  assert.match(review.out, new RegExp(`review --item a --reviewer \\S+ .*--config ${RUN_CONFIG} records`));
});
