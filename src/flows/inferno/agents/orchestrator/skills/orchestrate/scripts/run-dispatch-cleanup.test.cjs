'use strict';

// A dispatch folder is found by its tree's real path alone, so once the tree is gone its records are
// weight. `worktree` sweeps a folder whose tree is gone and whose intent is closed, and nothing else: a
// tree that stands, an intent that is open or that nobody here knows, a record another record still
// names, and one that does not read each keep their folder.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { execFileSync } = require('node:child_process');

const dispatch = require('./run-dispatch.cjs');
const intents = require('./run-intents.cjs');
const lib = require('./run-lib.cjs');
const { removeRecords, sweepRecords } = require('./run-dispatch-cleanup.cjs');
const { RECORD, turnOld } = require('./run-dispatch-forms-fixture.cjs');
const { tempDir } = require('./test-temp.cjs');
const { writeFile } = require('./test-write.cjs');

const LEDGER = `intents:
  - id: open
    status: pending
    base_branch: main
  - id: parked
    status: blocked
  - id: done
    status: completed
`;

/** A repository whose ledger holds an open, a blocked and a completed intent and whose archive holds `shipped`. */
function host(t) {
  const dir = fs.realpathSync(tempDir('inferno-dispatch-cleanup-'));
  const root = path.join(dir, 'app');
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = path.join(dir, 'cache');
  t.after(() => {
    if (before === undefined) delete process.env.XDG_CACHE_HOME; else process.env.XDG_CACHE_HOME = before;
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const put = (rel, value) => {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFile(path.join(root, rel), value);
  };
  fs.mkdirSync(root);
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'fixture@example.invalid');
  git('config', 'user.name', 'Fixture');
  put('.specs-inferno/state.yaml', LEDGER);
  put('.specs-inferno/archive/state.yaml', 'intents:\n  - id: shipped\n    status: completed\n');
  put('.specs-inferno/config.yaml', 'delivery:\n  base_branch: main\n');
  put('card.cjs', 'module.exports = 1;\n');
  git('add', '.');
  git('commit', '-qm', 'fixture');

  /** A tree with one signed record per entry of `records`, each `{ id, intent, ...fields }`, and its folder. */
  function tree(name, ...records) {
    const at = path.join(dir, name);
    git('worktree', 'add', '-q', '--detach', at);
    for (const { id, intent, ...fields } of records) {
      const record = dispatch.recordDispatch(at, { intent, items: ['one', 'two'], dispatch_id: id, editable: ['card.cjs'] });
      if (Object.keys(fields).length > 0) dispatch.saveDispatch(at, { ...record, ...fields });
    }
    return { at, folder: dispatch.dispatchDirectory(at) };
  }
  /** The same, and the tree deleted by hand afterwards. */
  function gone(name, ...records) {
    const made = tree(name, ...records);
    fs.rmSync(made.at, { recursive: true, force: true });
    return made;
  }
  const sweep = () => sweepRecords(root, lib.readLedger(root));
  return { dir, root, tree, gone, sweep };
}

const line = ({ at, folder }, intent) => `removed ${folder}, the dispatch records of ${at}: that tree is gone and ${intent} is closed`;
const left = (...made) => made.map(({ folder }) => fs.existsSync(folder));

test('worktree sweeps the dispatch folder of a removed tree whose intent is closed, and names it', (t) => {
  const h = host(t);
  const standing = h.tree('standing', { id: 'd-1', intent: 'shipped' });
  const archived = h.gone('archived', { id: 'd-2', intent: 'shipped' });
  const completed = h.gone('completed', { id: 'd-3', intent: 'done' });
  const open = h.gone('open', { id: 'd-4', intent: 'open' });
  const parked = h.gone('parked', { id: 'd-5', intent: 'parked' });
  const unknown = h.gone('unknown', { id: 'd-6', intent: 'of-another-repository' });
  const base = path.dirname(standing.folder);
  writeFile(path.join(base, 'shipped.log'), 'a line\n');

  const result = intents.worktree('open', { cwd: h.root, path: path.join(h.dir, 'run') });

  assert.equal(result.exit, 0, result.out.join('\n'));
  assert.deepEqual(result.out.filter((one) => one.startsWith('removed ')).sort(), [line(archived, 'shipped'), line(completed, 'done')].sort());
  assert.deepEqual(left(archived, completed), [false, false]);
  assert.deepEqual(left(standing, open, parked, unknown), [true, true, true, true]);
  assert.equal(fs.readFileSync(path.join(base, 'shipped.log'), 'utf8'), 'a line\n');
  assert.equal(fs.existsSync(path.join(path.dirname(base), 'proof-key')), true);
  assert.deepEqual(h.sweep(), [], 'what stays is not named at every worktree');
});

test('one record of an open intent in a folder that two intents used keeps the whole folder', (t) => {
  const h = host(t);
  const mixed = h.gone('mixed', { id: 'd-1', intent: 'shipped' }, { id: 'd-2', intent: 'open' });
  const closed = h.gone('closed', { id: 'd-3', intent: 'shipped' }, { id: 'd-4', intent: 'done' });
  const swept = h.sweep();
  assert.equal(swept.length, 1);
  assert.match(swept[0], /: that tree is gone and (shipped, done|done, shipped) are closed$/);
  assert.deepEqual(left(mixed, closed), [true, false]);
});

test('a record another folder still names, as an earlier attempt or as the dispatch of a grant, keeps its folder', (t) => {
  const h = host(t);
  const earlier = h.gone('earlier', { id: 'd-1', intent: 'shipped' });
  const granting = h.gone('granting', { id: 'd-2', intent: 'shipped' });
  const nobody = h.gone('nobody', { id: 'd-3', intent: 'shipped' });
  const granted = [{ path: 'gift.cjs', signer: 'orchestrator', dispatch: 'd-2' }];
  const naming = h.tree('naming', { id: 'd-4', intent: 'open', previous: ['d-1'] },
    { id: 'd-5', intent: 'open', assignment: { intent: 'open', items: ['three'], ownership: { editable: ['card.cjs', 'gift.cjs'], granted } } });
  // A folder that holds the record it names itself, under an id another tree used too, names no other folder's.
  const same = h.gone('same', { id: 'd-6', intent: 'shipped' });
  h.tree('own', { id: 'd-6', intent: 'open' }, { id: 'd-7', intent: 'open', previous: ['d-6'] });

  assert.deepEqual(h.sweep().sort(), [line(nobody, 'shipped'), line(same, 'shipped')].sort());
  assert.deepEqual(left(earlier, granting, naming, nobody, same), [true, true, true, false, false]);
  assert.deepEqual(removeRecords(h.root, earlier.at, earlier.folder),
    [`left ${earlier.folder}, the dispatch records of ${earlier.at}: a record in ${naming.folder} names its dispatch d-1`]);
  fs.rmSync(naming.folder, { recursive: true });
  assert.equal(h.sweep().length, 2, 'they go once nothing names them');
});

test('a record that does not read, or that names another tree than its folder\'s, keeps the folder, and so does a folder without one', (t) => {
  const h = host(t);
  const torn = h.gone('torn', { id: 'd-1', intent: 'shipped' });
  writeFile(path.join(torn.folder, `${'a'.repeat(64)}.json`), '{"version":2,"tree":');
  const empty = h.gone('empty', { id: 'd-3', intent: 'shipped' });
  writeFile(path.join(empty.folder, `${'a'.repeat(64)}.json`), '{}');
  const carried = h.gone('carried', { id: 'd-2', intent: 'shipped' });
  const moved = path.join(path.dirname(carried.folder), 'b'.repeat(64));
  fs.renameSync(carried.folder, moved);
  const bare = path.join(path.dirname(carried.folder), 'c'.repeat(64));
  fs.mkdirSync(bare);
  writeFile(path.join(bare, 'index.json'), '{}');

  assert.deepEqual(h.sweep(), []);
  assert.deepEqual([torn.folder, empty.folder, moved, bare].map((folder) => fs.existsSync(folder)), [true, true, true, true]);
  assert.match(removeRecords(h.root, torn.at, torn.folder)[0], /: one of its records does not read$/);
  assert.match(removeRecords(h.root, carried.at, moved)[0], /: one of its records is of another tree$/);
});

test('a tree whose path cannot be read counts as standing, and a folder that cannot be removed is named and stops nothing', (t) => {
  const h = host(t);
  fs.mkdirSync(path.join(h.dir, 'disk'));
  const unread = h.gone('disk/tree', { id: 'd-1', intent: 'shipped' });
  fs.rmdirSync(path.join(h.dir, 'disk'));
  writeFile(path.join(h.dir, 'disk'), 'a file where the folder was\n');
  const gone = h.gone('gone', { id: 'd-2', intent: 'shipped' });
  const remove = fs.rmSync;
  fs.rmSync = () => { throw new Error('the folder is held'); };
  try {
    assert.deepEqual(h.sweep(), [`left ${gone.folder}: the folder is held`]);
    assert.deepEqual(removeRecords(h.root, gone.at, gone.folder), [`left ${gone.folder}, the dispatch records of ${gone.at}: the folder is held`]);
  } finally {
    fs.rmSync = remove;
  }
  assert.deepEqual(h.sweep(), [line(gone, 'shipped')]);
  assert.deepEqual(left(unread, gone), [true, false]);
});

test('ship\'s removal says nothing without a folder, takes one that holds no record, and never one of a tree that stands', (t) => {
  const h = host(t);
  const standing = h.tree('standing', { id: 'd-1', intent: 'shipped' });
  assert.deepEqual(removeRecords(h.root, standing.at, standing.folder),
    [`left ${standing.folder}, the dispatch records of ${standing.at}: its tree ${standing.at} stands`]);
  assert.deepEqual(removeRecords(h.root, standing.at, path.join(path.dirname(standing.folder), 'd'.repeat(64))), []);
  const bare = path.join(path.dirname(standing.folder), 'c'.repeat(64));
  fs.mkdirSync(bare);
  writeFile(path.join(bare, 'index.json'), '{}');
  assert.deepEqual(removeRecords(h.root, '/a/tree', bare), [`removed ${bare}, the dispatch records of /a/tree`]);
  assert.equal(fs.existsSync(bare), false);
  assert.equal(fs.existsSync(standing.folder), true);
});

test('a folder is swept in either form of its records, and its listings are never read as one', (t) => {
  const h = host(t);
  const made = ['named', 'whole', 'mixed'].map((name) => {
    const one = h.tree(name, { id: `${name}-1`, intent: 'shipped' }, { id: `${name}-2`, intent: 'done' });
    if (name !== 'named') turnOld(one.at);
    if (name === 'mixed') dispatch.acceptDispatch(one.at, { dispatch_id: 'mixed-2', changed_paths: [] });
    return one;
  });
  assert.deepEqual(made.map(({ folder }) => fs.existsSync(path.join(folder, 'listings'))), [true, false, true]);
  // An open intent named by the second record of a folder keeps it, whichever form it has.
  const open = ['open-named', 'open-whole'].map((name) => {
    const one = h.tree(name, { id: `${name}-1`, intent: 'shipped' }, { id: `${name}-2`, intent: 'open' });
    if (name === 'open-whole') turnOld(one.at);
    return one;
  });
  assert.deepEqual(h.sweep(), [], 'every tree stands');
  for (const { at } of [...made, ...open]) fs.rmSync(at, { recursive: true, force: true });
  assert.equal(h.sweep().length, 3);
  assert.deepEqual(left(...made, ...open), [false, false, false, true, true]);
});

test('a record is read without its snapshots, and one whose snapshots do not follow its head is read whole', (t) => {
  const h = host(t);
  const cut = h.tree('cut', { id: 'd-1', intent: 'shipped' });
  turnOld(cut.at);
  fs.rmSync(cut.at, { recursive: true, force: true });
  // Only the snapshots of a real record are megabytes: a sweep that parsed them would fail on this one.
  for (const name of fs.readdirSync(cut.folder).filter((one) => RECORD.test(one))) {
    const text = fs.readFileSync(path.join(cut.folder, name), 'utf8');
    writeFile(path.join(cut.folder, name), text.slice(0, text.indexOf(',"beforeSnapshot":') + 40));
  }
  const turned = h.gone('turned', { id: 'd-2', intent: 'shipped' });
  for (const name of fs.readdirSync(turned.folder).filter((one) => RECORD.test(one))) {
    const { beforeSnapshot, ...rest } = JSON.parse(fs.readFileSync(path.join(turned.folder, name), 'utf8'));
    writeFile(path.join(turned.folder, name), JSON.stringify({ beforeSnapshot, ...rest }));
  }
  assert.deepEqual(h.sweep().sort(), [line(cut, 'shipped'), line(turned, 'shipped')].sort());
});
