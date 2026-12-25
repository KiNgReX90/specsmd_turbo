'use strict';

/**
 * A repository for the tests of what a dispatch leaves in the cache, and the form a runner before
 * version 3 left there: each record with its two snapshots whole, and whole again in the current file
 * of every item it covers.
 */

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const dispatch = require('./run-dispatch.cjs');
const { signedCopy } = require('./run-dispatch-sign.cjs');
const { tempDir } = require('./test-temp.cjs');
const { writeFile } = require('./test-write.cjs');

const RECORD = /^[a-f0-9]{64}\.json$/;
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

/** A repository of `files`, each by path with its bytes, on this process's own cache for the length of the test `t`. */
function plain(t, files) {
  const dir = fs.realpathSync(tempDir('inferno-dispatch-forms-'));
  const tree = path.join(dir, 'app');
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = path.join(dir, 'cache');
  t.after(() => {
    if (before === undefined) delete process.env.XDG_CACHE_HOME; else process.env.XDG_CACHE_HOME = before;
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const git = (...args) => execFileSync('git', args, { cwd: tree, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const write = (file, value) => {
    fs.mkdirSync(path.dirname(path.join(tree, file)), { recursive: true });
    writeFile(path.join(tree, file), value);
  };
  for (const [file, value] of Object.entries(files)) write(file, value);
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Fixture');
  git('config', 'user.email', 'fixture@example.test');
  git('add', '-A');
  git('commit', '-qm', 'fixture');
  git('checkout', '-qb', 'intent');
  const start = (id, items, editable) => dispatch.recordDispatch(tree, { intent: 'alpha', items, dispatch_id: id, editable });
  const accept = (id, paths) => dispatch.acceptDispatch(tree, { dispatch_id: id, changed_paths: paths });
  const folder = () => dispatch.dispatchDirectory(tree);
  return {
    dir, tree, git, write, start, accept, folder,
    listing: (seq) => path.join(folder(), 'listings', `${seq}.json`),
    current: (item) => path.join(folder(), `current-${dispatch.hash(['alpha', item])}.json`),
  };
}

/** A snapshot whole, as a record of version 2 holds it. */
function wholeSnapshot(tree, snapshot) {
  const { head_sha: head, files, hidden, seq } = dispatch.listed(tree, snapshot);
  return { version: 1, head_sha: head, files, digest: dispatch.hash(files), hidden, seq };
}

/** Rewrite every record of the tree, its current files with it, as a runner before version 3 wrote them, without a listing apart. */
function turnOld(tree) {
  const folder = dispatch.dispatchDirectory(tree);
  for (const name of fs.readdirSync(folder).filter((file) => RECORD.test(file))) {
    const record = read(path.join(folder, name));
    const old = signedCopy(tree, {
      ...record, version: 2, beforeSnapshot: wholeSnapshot(tree, record.beforeSnapshot),
      ...(record.acceptedSnapshot ? { acceptedSnapshot: wholeSnapshot(tree, record.acceptedSnapshot) } : {}),
    });
    writeFile(path.join(folder, name), `${JSON.stringify(old)}\n`);
    for (const item of dispatch.itemsOf(record)) {
      const current = path.join(folder, `current-${dispatch.hash([record.assignment.intent, item])}.json`);
      if (read(current).dispatchId === record.dispatchId) writeFile(current, `${JSON.stringify(old)}\n`);
    }
  }
  fs.rmSync(path.join(folder, 'listings'), { recursive: true, force: true });
}

module.exports = { RECORD, plain, read, turnOld };
