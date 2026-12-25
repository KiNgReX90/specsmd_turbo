'use strict';

// Two machines of one intent for the tests of `carry`: the repository its items were dispatched in, and a
// clone of the run branch with a cache, and so a key, of its own.

const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const dispatch = require('./run-dispatch.cjs');
const { fixture, git, write } = require('./run-attribution-fixture.cjs');
const { measuredBefore } = require('./run-measured-fixture.cjs');
const { tempDir } = require('./test-temp.cjs');

const RUN = path.join(__dirname, 'run.cjs');

/** `act` in this process on the cache of the machine `m`. */
function on(m, act) {
  const kept = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = m.cache;
  try {
    return act();
  } finally {
    if (kept === undefined) delete process.env.XDG_CACHE_HOME; else process.env.XDG_CACHE_HOME = kept;
  }
}

const cacheOf = (m) => path.join(m.cache, 'specsmd-inferno', path.basename(m.root));
const folderOf = (m) => on(m, () => dispatch.dispatchDirectory(m.root));

/** The calls every machine of a test makes on a carry, and its dispatch log as fields. */
const carrying = (m) => ({
  ...m,
  take: (file, digest) => m.call('carry', 'alpha', '--in', file, '--digest', digest, '--tree', m.root),
  log: () => fs.readFileSync(path.join(cacheOf(m), 'dispatch/alpha.log'), 'utf8').trim().split('\n').map((line) => line.split('\t')),
});

/** The machine that dispatches: the repository of `items`, on the run branch. */
const first = (t, items) => {
  const f = fixture(t, items);
  return carrying({ ...f, dir: path.dirname(f.root) });
};

/** A second machine: a clone of the run branch of `from` in the folder `name`, made with the git `settings`, and the calls a session makes there. */
function second(t, from, settings = [], name = 'repo') {
  const dir = fs.realpathSync(tempDir('inferno-carry-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const [root, cache] = [name, 'cache'].map((folder) => path.join(dir, folder));
  // --no-local copies what the branches reach alone, as a clone from another machine does.
  execFileSync('git', ['clone', '-q', '--no-local', ...settings.flatMap((entry) => ['-c', entry]), '-b', 'intent', from.root, root], { stdio: ['ignore', 'pipe', 'pipe'] });
  git(root, 'config', 'user.name', 'Fixture');
  git(root, 'config', 'user.email', 'fixture@example.test');
  const ran = (...args) => {
    measuredBefore(args, root, cache);
    return spawnSync(process.execPath, [RUN, ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, CLAUDE_BUILD_WRAPPED: '1', XDG_CACHE_HOME: cache } });
  };
  const call = (...args) => {
    const result = ran(...args, '--json');
    let data = null;
    try { data = JSON.parse(result.stdout); } catch (error) { data = null; }
    return { code: result.status, data, out: result.stdout + result.stderr };
  };
  const passed = (...args) => {
    const result = call(...args, '--tree', root);
    assert.equal(result.code, 0, result.out);
    return result.data;
  };
  return carrying({
    dir, root, cache, call,
    /** A call on this tree with the lines a person reads. */
    told: (...args) => {
      const result = ran(...args, '--tree', root);
      return { code: result.status, out: result.stdout + result.stderr };
    },
    git: (...args) => git(root, ...args),
    write: (file, value) => write(root, file, value),
    start: (...selector) => passed('dispatch-log', 'alpha', ...selector, '--tier', 'strong', '--agent', 'builder').dispatch_id,
    accepted: (id, paths) => passed('accept-dispatch', id, '--changed-paths', JSON.stringify(paths)),
    verify: (...args) => call('verify-item', ...args, '--tree', root),
    land: (...files) => {
      git(root, 'add', ...files);
      git(root, 'commit', '-qm', 'an item landed');
    },
  });
}

/** The records of alpha carried out of `m` to the file `name` beside its tree, and the digest the call printed. */
function carriedOut(m, name = 'carry.json') {
  const file = path.join(m.dir, name);
  const result = m.call('carry', 'alpha', '--out', file, '--tree', m.root);
  assert.equal(result.code, 0, result.out);
  return { file, digest: result.data.digest, result };
}

/** All a machine keeps of its dispatches, by path with its bytes, the stat index of the tree left out, and the numbers of its listings. */
function stateOf(m) {
  const files = {};
  const read = (dir) => {
    for (const entry of fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : []) {
      const at = path.join(dir, entry.name);
      if (entry.isDirectory()) read(at);
      else if (entry.name !== 'index.json') files[path.relative(m.cache, at)] = fs.readFileSync(at, 'utf8');
    }
  };
  read(path.join(cacheOf(m), 'dispatch'));
  const key = path.join(cacheOf(m), 'proof-key');
  if (fs.existsSync(key)) files.key = fs.readFileSync(key, 'hex');
  return { files, seqs: Object.keys(files).map((file) => /listings\/(\d+)\.json$/.exec(file)).filter(Boolean).map(([, seq]) => Number(seq)) };
}

/** Land `files` in the tree of `m` as integrate does, in a commit that names `item`. */
function landItem(m, item, ...files) {
  m.git('add', ...files);
  m.git('commit', '-qm', 'an item landed', '-m', `Item: ${item}`);
}

/** Item `item` dispatched in the tree of `m`, each of `files` written with its bytes, accepted and landed. Returns the dispatch id. */
function builtItem(m, item, files) {
  const id = m.start('--item', item);
  for (const [file, body] of Object.entries(files)) m.write(file, body);
  m.accepted(id, Object.keys(files));
  landItem(m, item, ...Object.keys(files));
  return id;
}

module.exports = {
  builtItem,
  cacheOf, carriedOut, first, folderOf, landItem, on, second, stateOf,
};
