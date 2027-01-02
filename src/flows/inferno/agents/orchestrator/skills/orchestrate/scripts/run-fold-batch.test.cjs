'use strict';

// foldReader reads git once for a whole fold: the ranges of a step once, and the blobs its paths are held
// against in a few processes. A process per path made a proof over a long intent wait minutes.

const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

/** Every git call a script made in this process, kept before a script takes its own reference to spawnSync. */
const calls = [];
const { spawnSync } = childProcess;
childProcess.spawnSync = (command, args, options, ...rest) => {
  calls.push({ args, input: (options && options.input) || '' });
  return spawnSync(command, args, options, ...rest);
};

const { fixture, git } = require('./run-attribution-fixture.cjs');
const { digestsOf, foldReader } = require('./run-fold.cjs');
const { baseTree, fold } = require('./run-fold-fixture.cjs');
const { captureSnapshot, identity } = require('./run-snapshot.cjs');
const { writeFile } = require('./test-write.cjs');

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** The tree as a dispatch lists it, its stat index in the fixture's own cache. */
function snapshot(f) {
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  try {
    return captureSnapshot(f.root);
  } finally {
    if (before === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = before;
  }
}

/** The base commits what `change` leaves in its worktree, and the intent folds it. */
function foldOf(f, change) {
  const base = baseTree(f);
  change(base);
  git(base, 'add', '-A');
  git(base, 'commit', '-qm', 'the base moved');
  fold(f);
}

/** A submodule `sub` at `commit` in the index of `root`, not checked out. */
function addSubmodule(root, commit) {
  git(root, 'update-index', '--add', '--cacheinfo', `160000,${commit},sub`);
  fs.mkdirSync(path.join(root, 'sub'));
}

/** The git calls of one reader asked about each of `asked` between each two neighbours of `snapshots`, a fold's every time. */
function readBetween(f, snapshots, asked) {
  calls.length = 0;
  const folded = foldReader(f.root, 'main');
  snapshots.slice(1).forEach((after, at) => {
    for (const file of asked) assert.equal(folded(snapshots[at], after, file), true, file);
  });
  return calls.slice();
}

/** Each blob read as `<id> <path>`, the path empty for a read of the bytes git stores. */
const blobsRead = (made) => made.filter(({ args }) => args[0] === 'cat-file').flatMap(({ args, input }) => {
  if (args.some((arg) => arg.startsWith('--batch'))) return input.split('\n').filter(Boolean);
  const named = args.find((arg) => arg.startsWith('--path='));
  return [`${args[args.length - 1]} ${named ? named.slice('--path='.length) : ''}`];
});

const twice = (list) => list.filter((entry, at) => list.indexOf(entry) !== at);

const files = Array.from({ length: 40 }, (_, n) => `lib/f${String(n).padStart(2, '0')}.txt`);
const writeAll = (body) => (root) => files.forEach((file, n) => {
  fs.mkdirSync(path.join(root, 'lib'), { recursive: true });
  writeFile(path.join(root, file), `${body} ${n}\n`);
});

test('a fold of forty files is read from git as often as a fold of one, and no blob twice', (t) => {
  const f = fixture(t, { a: ['a.cjs'] });
  foldOf(f, writeAll('first'));
  const before = snapshot(f);
  foldOf(f, writeAll('second'));
  const after = snapshot(f);
  const count = (made, name) => made.filter(({ args }) => args[0] === name).length;
  const [one, forty] = [files.slice(0, 1), files].map((asked) => readBetween(f, [before, after], asked));
  assert.ok(count(one, 'merge-base') > 0, 'the reader\'s git calls are seen');
  assert.equal(count(forty, 'merge-base'), count(one, 'merge-base'));
  assert.ok(blobsRead(forty).length >= 80, 'both sides of forty files are read');
  assert.deepEqual(twice(blobsRead(forty)), []);
  assert.ok(count(forty, 'cat-file') <= 4, `forty files took ${count(forty, 'cat-file')} reads of git's blobs`);
  assert.ok(blobsRead(one).length <= 32, `one file read ${blobsRead(one).length} blobs of a fold of forty`);
});

test('what one fold left and the next one changed is read once for the two', (t) => {
  const f = fixture(t, { a: ['a.cjs'] });
  const snapshots = ['first', 'second', 'third'].map((body) => {
    foldOf(f, writeAll(body));
    return snapshot(f);
  });
  assert.deepEqual(twice(blobsRead(readBetween(f, snapshots, files))), []);
});

test('a file a fold added is read once and through no filter, for it stood nowhere before, and a submodule beside it not at all', (t) => {
  const f = fixture(t, { a: ['a.cjs'] });
  const before = snapshot(f);
  foldOf(f, (base) => {
    writeFile(path.join(base, 'added.cjs'), 'added on the base\n');
    addSubmodule(base, before.head_sha);
  });
  const after = snapshot(f);
  calls.length = 0;
  const folded = foldReader(f.root, 'main');
  assert.deepEqual(['added.cjs', 'sub'].map((file) => folded(before, after, file)), [true, true]);
  assert.deepEqual(blobsRead(calls), [`${f.git('rev-parse', 'HEAD:added.cjs')} `]);
});

const NAMES = ['plain.txt', 'with space.txt', ' leads.txt', 'ends ', 'tab\there.txt', 'two\nlines.txt', 'ends in return\r', 'gr\u00fcn.txt',
  'gift \u{1f381}.txt', '[id].txt', '"quoted".txt', '%(rest).txt', '-dash.txt'];

/** Every kind of entry a fold can change, each written anew by `turn`: odd names under a filter and under line endings, and those git holds as no plain text. */
function writeKinds(turn) {
  return (base) => {
    for (const folder of ['loud', 'crlf', 'raw']) {
      fs.mkdirSync(path.join(base, folder), { recursive: true });
      for (const name of NAMES) writeFile(path.join(base, folder, name), `said ${turn} in ${folder}\nby ${JSON.stringify(name)}\n`);
    }
    writeFile(path.join(base, ' leads.txt'), `said ${turn} at the root\n`);
    for (const name of ['pair', 'pair\nin two lines']) writeFile(path.join(base, 'loud', name), `the same ${turn}\n`);
    writeFile(path.join(base, 'raw/binary'), Buffer.from([0, turn, 10, 0, 13, 10]));
    writeFile(path.join(base, 'raw/empty'), turn === 1 ? 'full\n' : '');
    writeFile(path.join(base, 'raw/tool'), `#!/bin/sh\necho ${turn}\n`);
    fs.chmodSync(path.join(base, 'raw/tool'), 0o755);
    writeFile(path.join(base, 'raw/turns'), 'the same bytes\n');
    fs.chmodSync(path.join(base, 'raw/turns'), turn === 1 ? 0o644 : 0o755);
    // Not `rmSync`: node 24.12 leaves a link that leads nowhere where it is, and refuses one that leads to a folder.
    for (const link of ['raw/link', 'raw/turns into a link']) if (fs.lstatSync(path.join(base, link), { throwIfNoEntry: false })) fs.unlinkSync(path.join(base, link));
    fs.symlinkSync(`empty${turn}`, path.join(base, 'raw/link'));
    if (turn === 1) writeFile(path.join(base, 'raw/turns into a link'), 'empty');
    else fs.symlinkSync('empty', path.join(base, 'raw/turns into a link'));
    writeFile(path.join(base, `raw/only${turn}`), 'here in one turn\n');
    fs.rmSync(path.join(base, `raw/only${turn - 1}`), { force: true });
  };
}

test('every kind of entry a fold changed is the fold\'s, whatever its name, and none is once its bytes differ', (t) => {
  const f = fixture(t, { a: ['a.cjs'] });
  f.git('config', 'filter.upper.smudge', 'tr a-z A-Z');
  f.git('config', 'filter.upper.clean', 'tr A-Z a-z');
  foldOf(f, (base) => writeFile(path.join(base, '.gitattributes'), '/*.txt filter=upper\nloud/** filter=upper\ncrlf/** text eol=crlf\nraw/** -text\n'));
  const head = f.git('rev-parse', 'HEAD');
  foldOf(f, (base) => {
    writeKinds(1)(base);
    addSubmodule(base, head);
  });
  const before = snapshot(f);
  foldOf(f, writeKinds(2));
  const after = snapshot(f);
  const changed = Object.keys({ ...before.files, ...after.files }).filter((file) => identity(before, file) !== identity(after, file));
  assert.equal(changed.length, 3 * NAMES.length + 11, changed.join(', '));
  assert.equal(after.files['loud/plain.txt'].hash, sha256('SAID 2 IN LOUD\nBY "PLAIN.TXT"\n'), 'a checkout writes what the filter makes');
  assert.equal(after.files['crlf/plain.txt'].hash, sha256('said 2 in crlf\r\nby "plain.txt"\r\n'));
  const folded = foldReader(f.root, 'main');
  assert.deepEqual(changed.filter((file) => !folded(before, after, file)), []);
  const edited = { ...after, files: Object.fromEntries(Object.entries(after.files).map(([file, entry]) => [file, entry && { ...entry, hash: sha256(`${file} by hand`) }])) };
  const others = foldReader(f.root, 'main');
  assert.deepEqual(changed.filter((file) => after.files[file] && others(before, edited, file)), []);
});

test('one batch answers for what it read alone: an object git lacks, one past the limit and one a filter fails on stay open', (t) => {
  const f = fixture(t, { a: ['a.cjs'] });
  const bodies = { 'one.txt': 'one\n', 'big.txt': 'x'.repeat(1024 * 1024), 'two.txt': 'two\n', 'none.txt': '', 'three.txt': 'three' };
  for (const [file, body] of Object.entries(bodies)) f.write(file, body);
  f.write('.gitattributes', 'big.txt filter=broken\n');
  f.git('add', '-A');
  f.git('commit', '-qm', 'blobs');
  f.git('config', 'filter.broken.smudge', 'false');
  f.git('config', 'filter.broken.required', 'true');
  const id = (file) => f.git('rev-parse', `HEAD:${file}`);
  const names = Object.keys(bodies);
  const small = names.filter((file) => file !== 'big.txt');
  const digests = (list, key) => Object.fromEntries(list.map((file) => [key(file), sha256(bodies[file])]));
  const raw = (file) => `${id(file)} `;
  const written = (file) => `${id(file)} ${file}`;
  const lacks = `${'1'.repeat(40)} `;
  const read = (...args) => Object.fromEntries(digestsOf(f.root, ...args));
  assert.deepEqual(read(names.map(raw)), digests(names, raw));
  assert.deepEqual(read([lacks, raw('one.txt'), lacks, raw('two.txt'), lacks]), digests(['one.txt', 'two.txt'], raw));
  assert.deepEqual(read(names.map(raw), false, 100000), digests(small, raw));
  assert.deepEqual(read(names.map(written), true), digests(small, written));
  assert.deepEqual(read([]), {});
});

test('a blob a batch cannot answer for is read by itself, once', (t) => {
  const f = fixture(t, { a: ['a.cjs'] });
  f.git('config', 'filter.upper.smudge', 'tr a-z A-Z');
  f.git('config', 'filter.upper.clean', 'tr A-Z a-z');
  const name = 'two\nlines.txt';
  foldOf(f, (base) => {
    writeFile(path.join(base, '.gitattributes'), '*.txt filter=upper\n');
    writeFile(path.join(base, name), 'said first\n');
  });
  const before = snapshot(f);
  foldOf(f, (base) => writeFile(path.join(base, name), 'said second\n'));
  const after = snapshot(f);
  calls.length = 0;
  const folded = foldReader(f.root, 'main');
  assert.equal(folded(before, after, name), true);
  assert.equal(folded(before, after, name), true);
  const alone = calls.filter(({ args }) => args.includes(`--path=${name}`)).map(({ args }) => args[args.length - 1]);
  assert.equal(alone.length, 2);
  assert.equal(new Set(alone).size, 2);
});
