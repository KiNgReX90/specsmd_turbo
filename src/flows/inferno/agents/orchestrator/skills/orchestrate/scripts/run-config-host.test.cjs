'use strict';

/**
 * `verification.run_config`: the host names once which config its runs read (run-config-record.cjs). The suite beside it
 * holds the record itself; here is the key, every step that reads by it, and the trees that work for a run and stand on
 * no run branch.
 */

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const lib = require('./run-lib.cjs');
const { deferItem } = require('./state-transition.cjs');
const { sideTree } = require('./run-side-tree.cjs');
const { reviewerCopy } = require('./run-review-copy.cjs');
const { writeFile } = require('./test-write.cjs');
const attributed = require('./run-attribution-fixture.cjs');
const fixtures = require('./run-fixture.cjs');
const { BRANCH, DEFAULT, RUN_CONFIG, config, edit, fixture, git, passed, ran, recordIn, run, runFrom, write } = require('./run-config-fixture.cjs');

/** The file the hosts below name for their runs, which git ignores there. */
const NAMED = '.cache/run.yaml';
const KEY = `  run_config: ${NAMED}\n`;
const REFUSED = /\[BAD_CONFIG\] verification\.run_config names \.cache\/run\.yaml for the runs of this host, and (\S+) has no such file: make it there, or pass --config <file>/;

/** The fixture on a host that names its runs' config; the run's tree has that file unless `made` is false. */
function hosted(t, made = true) {
  const f = fixture(t);
  write(f.tree, DEFAULT, `${config('repo')}${KEY}`);
  write(f.tree, '.gitignore', '.runs\n.cache/\n');
  git(f.tree, 'commit', '-qam', 'the host names it');
  if (made) write(f.tree, NAMED, config('run'));
  return f;
}

/** The intent alpha of the CLI fixture in a worktree of its own, on such a host. */
function openedHost(t, extra = {}) {
  const f = fixtures.repo({ config: fixtures.CONFIG.replace('verification:\n', `verification:\n${KEY}`), ...extra });
  t.after(() => fs.rmSync(f.dir, { recursive: true, force: true }));
  write(f.root, '.gitignore', 'node_modules/\n.cache/\n');
  git(f.root, 'commit', '-qam', 'what git ignores');
  passed(fixtures.run(f, ['claim', 'alpha']));
  const made = fixtures.run(f, ['worktree', 'alpha']);
  passed(made);
  const tree = /^worktree (.+)$/m.exec(made.out)[1];
  return { f, tree, branch: git(tree, 'rev-parse', '--abbrev-ref', 'HEAD'), made };
}

/** The config the queue of `tree` was read by, as `slot` names it; `repo` for the project's own. */
function readBy(f, tree) {
  const queue = fixtures.run(f, ['slot', '--tree', tree]);
  passed(queue);
  const [, file] = /^no verification\.merge_slot in (.+): there is no queue$/m.exec(queue.out);
  return file === DEFAULT ? 'repo' : file;
}

test("the key is one path inside the run's tree, refused as BAD_CONFIG otherwise, and no --config file inherits it", (t) => {
  const f = fixture(t);
  const set = (value) => write(f.tree, DEFAULT, `${config('repo')}  run_config: ${value}\n`);
  for (const good of [NAMED, 'run.yaml', './conf/../run.yaml', '"a folder/run.yaml"']) {
    set(good);
    assert.equal(lib.readConfig(f.tree).verification.run_config, good.replace(/"/g, ''));
    assert.equal(lib.readConfig(f.tree, RUN_CONFIG).verification.run_config, undefined, 'what a run names is read as the run wrote it');
  }
  for (const bad of ['', '""', '"  "', '[a.yaml, b.yaml]', '\n    - a.yaml', '\n    file: a.yaml', '7', '7.5', 'true', 'null', '~', '.', './', '..', '../run.yaml', 'conf/../../run.yaml', path.join(f.dir, 'run.yaml')]) {
    set(bad);
    assert.throws(() => lib.readConfig(f.tree), (error) => error.code === 'BAD_CONFIG' &&
      /verification\.run_config in \S+\/config\.yaml must be one path of a file inside the run's tree: "run_config: \S+" under verification:/.test(error.message), JSON.stringify(bad));
    const step = run(f, 'integrate');
    assert.equal(step.code, 2, step.out + step.err);
    assert.match(step.err, /\[BAD_CONFIG\] verification\.run_config in /);
  }
  assert.deepEqual(ran(f), []);
});

test('the key inside a file a run names is held to its form and sends the run nowhere', (t) => {
  const f = hosted(t);
  for (const named of ['.cache/other.yaml', NAMED, DEFAULT, '.cache/missing.yaml']) {
    write(f.tree, '.cache/other.yaml', config('other'));
    write(f.tree, NAMED, `${config('run')}  run_config: ${named}\n`);
    edit(f);
    passed(run(f, 'integrate'));
  }
  assert.deepEqual(ran(f), Array(4).fill('run-integrate'));
  write(f.tree, NAMED, `${config('run')}  run_config: ../other.yaml\n`);
  const refused = run(f, 'integrate');
  assert.equal(refused.code, 2, refused.out + refused.err);
  assert.match(refused.err, /verification\.run_config in \S+\/\.cache\/run\.yaml must be one path/);
});

test('a folder at the named path is no config, and a relative --tree reads the file of that tree from any folder', (t) => {
  const f = hosted(t, false);
  fs.mkdirSync(path.join(f.tree, NAMED), { recursive: true });
  assert.match(run(f, 'integrate').err, REFUSED);
  fs.rmdirSync(path.join(f.tree, NAMED));
  write(f.tree, NAMED, config('run'));
  passed(runFrom(f.dir, f, 'integrate', '--tree', 'app'));
  edit(f);
  passed(runFrom(path.join(f.tree, 'src'), f, 'integrate'));
  assert.deepEqual(ran(f), ['run-integrate', 'run-integrate']);
});

/** Every call that reads a config in a run's tree, with what it needs to come to it. */
const READING = [
  ['integrate'], ['integrate', '--detach'], ['gate'], ['gate', '--detach'], ['gate', '--wait'], ['gate', '--detach', '--early'], ['gate', '--detach', '--lanes-only'],
  ['green'], ['ship', 'alpha'], ['teardown'], ['review'], ['review', '--item', 'a-one'], ['verify-item', 'a-one'], ['scan'], ['frontier', 'alpha'],
  ['probes', 'a-one'], ['doubles'], ['real-app', '--range', 'HEAD~1..HEAD'], ['cases', '--range', 'HEAD~1..HEAD'], ['slot'],
  ['mutate', '--file', 'src/a.ts', '--line', '1', '--replace', 'x', '--test', 'false'],
  ['dispatch-log', 'alpha', '--item', 'a-one', '--tier', 'cheap', '--agent', 'builder'],
  ['dispatch-log', 'alpha', '--item', 'a-one', '--tier', 'oracle'],
];

test('every step that reads a config in the tree of a run reads the named one, and none falls back where the tree has none', (t) => {
  const { f, tree } = openedHost(t);
  // The calls that read none before what they are given turns out wrong.
  const others = [['plan-lint', 'alpha'], ['accept-dispatch', 'none', '--changed-paths', '[]'], ['smoke', '--accept', '--harness-fix', 'HEAD'], ['windows', '--accept', '--harness-fix', 'HEAD'],
    ['verify-item', 'a-one', '--wait'], ['integrate', '--wait'], ['review', '--wait']];
  for (const args of [...READING, ...others]) {
    const refused = fixtures.run(f, [...args, '--tree', tree]);
    assert.equal(refused.code, 2, `${args.join(' ')}: ${refused.out}${refused.err}`);
    assert.equal((REFUSED.exec(refused.err) || [])[1], tree, `${args.join(' ')}: ${refused.err}`);
  }
  // A key no reader takes says of each step whose file it read.
  write(tree, NAMED, 'verification:\n  merge_slot: maybe\n');
  for (const args of READING) {
    const read = fixtures.run(f, [...args, '--tree', tree]);
    assert.match(read.err, /verification\.merge_slot in \S+\/\.cache\/run\.yaml must be true or false/, `${args.join(' ')}: ${read.out}${read.err}`);
  }
});

test('the steps of the primary checkout, and those that set the host up, ask for no run config', (t) => {
  const { f, tree } = openedHost(t);
  passed(fixtures.run(f, ['select']));
  passed(fixtures.run(f, ['tools', '--tree', tree]));
  passed(fixtures.run(f, ['slot']));
  passed(fixtures.run(f, ['worktree', 'alpha']));
  passed(fixtures.run(f, ['unclaim', 'alpha']));
});

test('worktree names the file still to be made, and opens the run again whose record names one only its tree has', (t) => {
  const { f, tree, branch, made } = openedHost(t);
  const line = `verification.run_config names ${NAMED} for this run, and ${tree} has no such file yet: make it there before the run's next step, or name --config <file> on it`;
  assert.ok(made.out.split('\n').includes(line), made.out);
  write(tree, NAMED, fixtures.CONFIG);
  const again = fixtures.run(f, ['worktree', 'alpha']);
  passed(again);
  assert.doesNotMatch(again.out, /run_config/);
  // Every call the run is printed names the file, so its record soon does, and the primary checkout has no such path.
  passed(fixtures.run(f, ['integrate', '--tree', tree, '--config', NAMED]));
  passed(fixtures.run(f, ['worktree', 'alpha']));
  fs.rmSync(path.join(tree, NAMED));
  const gone = fixtures.run(f, ['worktree', 'alpha']);
  assert.equal(gone.code, 2, gone.out + gone.err);
  assert.match(gone.err, /\[BAD_CONFIG\] the run config \.cache\/run\.yaml recorded for \S+ is gone: pass --config <file>/);
  const named = fixtures.run(f, ['worktree', 'alpha', '--config', DEFAULT]);
  passed(named);
  assert.doesNotMatch(named.out, /run_config/);

  // The record of a claim whose tree is not there yet: only the primary checkout could have its file.
  git(f.root, 'worktree', 'remove', '--force', tree);
  git(f.root, 'branch', '-q', '-D', branch);
  writeFile(recordIn({ tree: f.root, cache: f.cache }, branch), JSON.stringify({ version: 1, branch, config: '.cache/claim.yaml' }));
  assert.match(fixtures.run(f, ['worktree', 'alpha']).err, /\[BAD_CONFIG\] the run config \.cache\/claim\.yaml recorded for \S+ is gone/);
});

test('on the branch of an item a step reads the config of its run, in the run\'s own tree and in one beside it', (t) => {
  const { f, tree } = openedHost(t);
  write(tree, NAMED, fixtures.CONFIG);
  const beside = path.join(f.dir, 'item');
  git(tree, 'worktree', 'add', '-q', beside, '-b', 'inferno-item/alpha/a-one');
  assert.equal(readBy(f, beside), path.join(tree, NAMED), 'git ignores the file, so the item\'s tree has none');
  write(beside, NAMED, fixtures.CONFIG);
  assert.equal(readBy(f, beside), NAMED);
  fs.rmSync(path.join(beside, NAMED));
  passed(fixtures.run(f, ['integrate', '--tree', tree, '--config', DEFAULT]));
  assert.equal(readBy(f, beside), 'repo', 'the record of the run goes first there too');
  passed(fixtures.run(f, ['integrate', '--tree', tree, '--config', NAMED]));
  assert.equal(readBy(f, beside), path.join(tree, NAMED));
  // A claim under a name of its own leaves the tree on a run branch the ledger does not name.
  const ledger = path.join(beside, '.specs-inferno/state.yaml');
  writeFile(ledger, fs.readFileSync(ledger, 'utf8').replace(/claimed_by: inferno-intent\/alpha-\S+/, 'claimed_by: night-shift'));
  assert.match(fs.readFileSync(ledger, 'utf8'), /night-shift/);
  assert.equal(readBy(f, beside), path.join(tree, NAMED));

  // The run's own tree on the branch an item lands through, where the ledger alone knows the run.
  git(tree, 'checkout', '-qb', 'inferno-item/alpha/a-two');
  assert.equal(readBy(f, tree), NAMED);
  fs.rmSync(path.join(tree, NAMED));
  const refused = fixtures.run(f, ['slot', '--tree', tree]);
  assert.match(refused.err, /the run config \.cache\/run\.yaml recorded for inferno-intent\/alpha-\S+ is gone/);
  fs.rmSync(recordIn({ tree, cache: f.cache }, /recorded for (\S+) is gone/.exec(refused.err)[1]));
  assert.match(fixtures.run(f, ['slot', '--tree', tree]).err, REFUSED);

  // Where no ledger says whose the item is, the key still does what it says.
  const bare = hosted(t);
  git(bare.tree, 'checkout', '-qb', 'inferno-item/demo/a');
  passed(run(bare, 'integrate'));
  assert.deepEqual(ran(bare), ['run-integrate']);
});

test("the tree beside a run's reads the run the ledger has the intent claimed by, not one left from before it", (t) => {
  const { f, tree } = openedHost(t);
  write(tree, NAMED, fixtures.CONFIG);
  for (const [name, stamp] of [['a-left', '20200101T000000Z'], ['z-left', '20200102T000000Z']]) {
    const left = path.join(f.dir, name);
    git(f.root, 'worktree', 'add', '-q', left, '-b', `inferno-intent/alpha-${stamp}`);
    write(left, NAMED, fixtures.CONFIG);
  }
  const beside = path.join(f.dir, 'item');
  git(tree, 'worktree', 'add', '-q', beside, '-b', 'inferno-item/alpha/a-one');
  assert.equal(readBy(f, beside), path.join(tree, NAMED));
  // Once every tree of the intent is gone, the one that asks is where the file is to be made.
  for (const gone of [tree, path.join(f.dir, 'a-left'), path.join(f.dir, 'z-left')]) fs.rmSync(gone, { recursive: true });
  assert.equal(REFUSED.exec(fixtures.run(f, ['slot', '--tree', beside]).err)[1], beside);
});

test('a tree beside the run\'s, a reviewer\'s copy and a tree in a rebase read the config of the run they work for', (t) => {
  const { f, tree } = openedHost(t);
  write(tree, NAMED, fixtures.CONFIG);
  const saved = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  let trees;
  let ofBase;
  try {
    trees = [sideTree(tree, 'proof', undefined, []).dir, reviewerCopy(tree, {}, 'a-one').dir];
    ofBase = reviewerCopy(f.root, {}, 'a-one').dir;
  } finally {
    if (saved === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = saved;
  }
  for (const dir of trees) {
    assert.equal(readBy(f, dir), path.join(tree, NAMED));
    passed(fixtures.run(f, ['doubles', '--tree', dir]));
  }
  fs.rmSync(path.join(tree, NAMED));
  for (const dir of trees) assert.equal(REFUSED.exec(fixtures.run(f, ['doubles', '--tree', dir]).err)[1], tree);
  write(tree, NAMED, fixtures.CONFIG);
  // A host whose own config git ignores too: the copy has neither.
  fs.rmSync(path.join(trees[1], DEFAULT));
  assert.equal(readBy(f, trees[1]), path.join(tree, NAMED));

  git(tree, 'checkout', '-q', '--detach');
  assert.equal(readBy(f, tree), NAMED);
  // The copy of a direct build on the base is no run's, nor is a detached tree nobody opened for one, nor any other branch.
  assert.equal(readBy(f, ofBase), 'repo');
  const plain = path.join(f.dir, 'plain');
  git(f.root, 'worktree', 'add', '-q', '--detach', plain);
  assert.equal(readBy(f, plain), 'repo');
  git(plain, 'checkout', '-qb', 'inferno-item-notes');
  assert.equal(readBy(f, plain), 'repo');
  assert.equal(readBy(f, f.root), 'repo');
});

test('ship and teardown read the named config, and a teardown without that file says how to go on', (t) => {
  const cleanup = (name) => fixtures.CONFIG.replace('verification:\n', `verification:\n  ship_cleanup: "echo cleaned by ${name}"\n`);
  const host = () => {
    const f = fixtures.repo({ config: cleanup('the repo').replace('verification:\n', `verification:\n${KEY}`) });
    t.after(() => fs.rmSync(f.dir, { recursive: true, force: true }));
    write(f.root, '.git/info/exclude', '.cache/\n');
    const { tree, branch } = fixtures.closed(f);
    write(tree, NAMED, cleanup('the run'));
    return { f, tree, branch };
  };
  const { f, tree } = host();
  passed(fixtures.run(f, ['gate', '--tree', tree]));
  const shipped = fixtures.run(f, ['ship', 'alpha', '--tree', tree]);
  passed(shipped);
  assert.match(shipped.out, /^ship cleanup: cleaned by the run$/m);
  const after = fixtures.run(f, ['teardown', '--tree', tree]);
  assert.match(after.err, /\[NOT_A_WORKTREE\]/, 'the tree is gone, and its file with it');

  for (const made of [true, false]) {
    const other = host();
    git(other.f.root, 'merge', '-q', '--no-ff', '-m', 'merged by hand', other.branch);
    git(other.f.root, 'push', '-q', 'origin', 'main');
    if (!made) {
      fs.rmSync(path.join(other.tree, NAMED));
      assert.match(fixtures.run(other.f, ['teardown', '--tree', other.tree]).err, REFUSED);
    }
    const torn = fixtures.run(other.f, ['teardown', '--tree', other.tree, ...(made ? [] : ['--config', DEFAULT])]);
    passed(torn);
    assert.match(torn.out, made ? /^ship cleanup: cleaned by the run$/m : /^ship cleanup: cleaned by the repo$/m);
  }
});

test('the ledger call that reads a base reads it from the config of the run', (t) => {
  const state = fixtures.STATE.replace('    base_branch: main\n', '');
  const { f, tree } = openedHost(t, { state });
  // The base of the runs holds a commit on a file only a-one owns, which the repo's own base lacks.
  write(tree, 'src/a.ts', 'export const a = 3;\n');
  git(tree, 'commit', '-qam', 'work of another intent');
  git(tree, 'branch', 'develop');
  write(tree, NAMED, fixtures.CONFIG.replace('base_branch: main', 'base_branch: develop'));
  const defer = (config) => deferItem({ file: path.join(tree, '.specs-inferno/state.yaml'), intent: 'alpha', item: 'a-one', reason: 'waits for the next update', rewire: ['a-two=none'], config });
  assert.throws(() => defer(DEFAULT), /src\/a\.ts/);
  fs.renameSync(path.join(tree, NAMED), path.join(tree, '.cache/kept.yaml'));
  assert.throws(() => defer(), (error) => error.code === 'BAD_CONFIG' && /verification\.run_config names/.test(error.message));
  fs.renameSync(path.join(tree, '.cache/kept.yaml'), path.join(tree, NAMED));
  assert.equal(defer().changed, true);
  assert.equal(fs.existsSync(f.root), true);
});

test('a session that names the repo config on purpose goes before the key, and the run keeps to it', (t) => {
  const f = hosted(t);
  passed(run(f, 'integrate', '--config', DEFAULT));
  edit(f);
  passed(run(f, 'integrate'));
  passed(run(f, 'gate'));
  assert.deepEqual(ran(f), ['repo-integrate', 'repo-integrate', 'repo-final']);
  assert.equal(JSON.parse(fs.readFileSync(recordIn(f, BRANCH), 'utf8')).config, DEFAULT);
});

test('a detached step of a bare call runs on the named config, and so does the wait it prints', (t) => {
  const f = hosted(t);
  const started = run(f, 'integrate', '--detach');
  passed(started);
  assert.match(started.out, /^wait with: .* --config \.cache\/run\.yaml$/m);
  passed(run(f, 'integrate', '--wait', '--minutes', '2'));
  edit(f);
  const gate = run(f, 'gate', '--detach');
  passed(gate);
  assert.match(gate.out, /^wait with: .* gate --wait .*--config \.cache\/run\.yaml$/m);
  passed(run(f, 'gate', '--wait', '--minutes', '2'));
  assert.deepEqual(ran(f), ['run-integrate', 'run-final']);
  assert.equal(JSON.parse(fs.readFileSync(recordIn(f, BRANCH), 'utf8')).config, NAMED, 'the job names what its call read, so the run keeps to it');
});

test("the early checks of a bare call run in the tree beside the run's on the named config, which git ignores", (t) => {
  const f = fixtures.repo({ config: fixtures.CONFIG.replace('verification:\n', `verification:\n${KEY}`) });
  t.after(() => fs.rmSync(f.dir, { recursive: true, force: true }));
  write(f.root, '.git/info/exclude', '.cache/\n');
  let checked = false;
  fixtures.closed(f, ({ tree }) => {
    write(tree, NAMED, fixtures.CONFIG.replace(/echo (always|scoped)/g, 'echo $1 by the run'));
    passed(fixtures.run(f, ['gate', '--detach', '--early', '--tree', tree]));
    const waited = fixtures.run(f, ['gate', '--wait', '--minutes', '2', '--tree', tree]);
    passed(waited);
    assert.match(waited.out, /^PASS \S+ echo always by the run$/m);
    // The gate finds their proof, since the file has one path in both trees.
    const gate = fixtures.run(f, ['gate', '--tree', tree]);
    assert.match(gate.out, /^GREEN \S+ echo always by the run \(unchanged since/m, gate.out + gate.err);
    checked = true;
  });
  assert.ok(checked);
});

/** An item with work to verify and review on a run branch, whose two configs each log the proof they ran, on a host that names one for its runs unless `key` is ''. */
function reviewable(t, key = KEY) {
  const f = attributed.fixture(t, { a: { editable: ['a.cjs', 'integration/a.journey.mjs'], check: 'node -e "0"' } });
  const ledger = path.join(path.dirname(f.root), 'proved.txt');
  const proving = (name) => `delivery:\n  base_branch: main\nreal_app:\n  paths: ["integration/**"]\n  prove: "echo ${name} >> ${ledger}"\n`;
  f.write(DEFAULT, `${proving('repo')}${key && `verification:\n${key}`}`);
  f.write(RUN_CONFIG, proving('run'));
  writeFile(path.join(f.root, '.git', 'info', 'exclude'), '.cache/\n');
  if (key) f.write(NAMED, proving('named'));
  f.write('.specsmd/inferno/flow.lock', require('./review-fixture.cjs').hostLock());
  f.land('.specs-inferno', '.specsmd');
  f.git('branch', '-m', 'inferno-intent/alpha-00000000T000000Z');
  const dispatch = f.start('--item', 'a');
  f.write('a.cjs', 'module.exports = 2;\n');
  f.write('integration/a.journey.mjs', "await open('panel');\n");
  f.accepted(dispatch, ['a.cjs', 'integration/a.journey.mjs']);
  f.land('a.cjs', 'integration/a.journey.mjs');
  const record = recordIn({ tree: f.root, cache: path.join(path.dirname(f.root), 'cache') }, 'inferno-intent/alpha-00000000T000000Z');
  const held = () => (fs.existsSync(record) ? JSON.parse(fs.readFileSync(record, 'utf8')) : null);
  return { f, record, held, proved: () => fs.readFileSync(ledger, 'utf8').trim().split('\n') };
}

test('on such a host a verify-item or a review that names a config records it while the branch has none, and never replaces one', (t) => {
  const { f, record, held, proved } = reviewable(t);
  const verify = (...flags) => f.human('verify-item', 'a', '--tree', f.root, ...flags);
  const refused = verify('--config', '.specs-inferno/missing.yaml');
  assert.equal(refused.code, 2, refused.out);
  assert.equal(held(), null, 'a call that was refused records nothing');
  assert.equal(verify('--config', RUN_CONFIG).code, 0);
  assert.deepEqual([held().config, held().step], [RUN_CONFIG, 'verify-item']);
  assert.equal(verify().code, 0);
  assert.equal(verify('--config', DEFAULT).code, 0);
  assert.equal(held().config, RUN_CONFIG);
  const review = (...flags) => f.human('review', '--item', 'a', '--tree', f.root, ...flags);
  assert.equal(review('--config', DEFAULT).code, 3);
  assert.equal(held().config, RUN_CONFIG);
  assert.deepEqual(proved(), ['run', 'run', 'repo']);

  // One of another version is none, and one that cannot be read is left for the step that reads it.
  writeFile(record, JSON.stringify({ ...held(), version: 2 }));
  assert.equal(review('--config', DEFAULT).code, 3);
  assert.deepEqual([held().config, held().step, held().version], [DEFAULT, 'review', 1]);
  writeFile(record, '{"version": 1');
  assert.equal(review('--config', DEFAULT).code, 3);
  assert.equal(fs.readFileSync(record, 'utf8'), '{"version": 1');
});

test('on a host that names no config for its runs a verify-item or a review records none', (t) => {
  const { f, held, proved } = reviewable(t, '');
  assert.equal(f.human('verify-item', 'a', '--tree', f.root, '--config', RUN_CONFIG).code, 0);
  assert.equal(f.human('review', '--item', 'a', '--tree', f.root, '--config', RUN_CONFIG).code, 3);
  assert.equal(held(), null);
  assert.equal(f.human('verify-item', 'a', '--tree', f.root).code, 0);
  assert.deepEqual(proved(), ['run', 'repo']);
});
