'use strict';

// What `carry` puts in its file and how the listings are built again from it. A listing built from git
// with the carried differences has to be the one the first machine took, path by path, and the file holds
// nothing of that machine but what the records need: no key, no path of it and no bytes of an edit.

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const dispatch = require('./run-dispatch.cjs');
const { printedCalls } = require('./run-attribution-fixture.cjs');
const { carry } = require('./run-carry.cjs');
const { cacheOf, carriedOut, first, folderOf, on, second, stateOf } = require('./run-carry-fixture.cjs');
const { chunks, hiddenFor, readGit, sized } = require('./run-carry-files.cjs');
const { bareLines, mergeLines } = require('./run-dispatch-log.cjs');
const { keepListing, nextSnapshot } = require('./run-listings.cjs');
const { signedCopy } = require('./run-dispatch-sign.cjs');
const { repoMark } = require('./run-state-dir.cjs');
const { writeFile } = require('./test-write.cjs');

const present = (files) => Object.fromEntries(Object.entries(files).filter(([, entry]) => entry));
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const says = (result, text) => {
  assert.equal(result.code, 2, result.out);
  assert.match(result.out, text);
};

test('every listing is built again as it was taken, whatever kind of path changed and however it is named', (t) => {
  const f = first(t, { a: ['a.cjs'], b: ['b.cjs'] });
  for (const name of ['with space.txt', ' leading.txt', 'new\nline.txt', 'quote".txt', 'caf\u00e9.txt', 'gone.txt', 'moved.txt', 'empty.txt']) {
    f.write(name, name === 'empty.txt' ? '' : `${name}\n`);
  }
  f.write('tool.sh', 'echo tool\n');
  f.write('target.txt', 'a.cjs');
  fs.symlinkSync('other.cjs', path.join(f.root, 'link'));
  f.git('add', '-A');
  // A submodule nobody checked out, which git holds as the commit alone.
  fs.mkdirSync(path.join(f.root, 'module'));
  f.git('update-index', '--add', '--cacheinfo', `160000,${f.git('rev-parse', 'HEAD')},module`);
  f.git('commit', '-qm', 'every kind of path');

  const taken = [];
  const take = () => on(f, () => { taken.push(nextSnapshot(f.root)); });
  take();
  f.write('with space.txt', 'edited\n');
  f.write(' leading.txt', 'edited\n');
  f.write('new\nline.txt', 'edited\n');
  f.write('untracked.txt', 'untracked\n');
  fs.rmSync(path.join(f.root, 'gone.txt'));
  fs.chmodSync(path.join(f.root, 'tool.sh'), 0o755);
  fs.rmSync(path.join(f.root, 'link'));
  fs.symlinkSync('a.cjs', path.join(f.root, 'link'));
  f.git('mv', 'moved.txt', 'renamed.txt');
  take();
  f.git('add', '-A');
  f.git('commit', '-qm', 'landed');
  take();
  f.write('link.txt', 'x\n');
  fs.rmSync(path.join(f.root, 'quote".txt'));
  fs.symlinkSync('a.cjs', path.join(f.root, 'quote".txt'));
  // A link has the hash of the path it names, which is all this file held.
  fs.rmSync(path.join(f.root, 'target.txt'));
  fs.symlinkSync('a.cjs', path.join(f.root, 'target.txt'));
  take();
  f.git('add', '-A');
  f.git('commit', '-qm', 'and more');

  const moved = on(f, () => { const git = readGit(f.root); return taken.map((snapshot) => git.unexplained(snapshot)); });
  assert.deepEqual(moved.map(({ differs }) => Object.keys(differs).sort()), [
    [],
    [' leading.txt', 'gone.txt', 'link', 'moved.txt', 'new\nline.txt', 'renamed.txt', 'tool.sh', 'untracked.txt', 'with space.txt'],
    [],
    ['link.txt', 'quote".txt', 'target.txt'],
  ]);
  assert.deepEqual([moved[1].differs['gone.txt'], moved[1].differs['moved.txt']], [null, null]);
  const m = second(t, f);
  on(m, () => {
    const git = readGit(m.root);
    moved.forEach((snapshot, at) => {
      assert.deepEqual(present(git.filesOf(snapshot)), present(taken[at].files), `snapshot ${at + 1}`);
    });
  });
});

test('a commit that is not what stands in the tree is read as a checkout here writes it, and an edit here is no part of any', (t) => {
  const f = first(t, { a: ['a.cjs'] });
  f.write('long.txt', 'one\n');
  f.write(' lead.txt', 'one\n');
  f.write('.gitattributes', '" lead.txt" -text\n');
  f.git('add', '-A');
  f.git('commit', '-qm', 'before');
  const before = f.git('rev-parse', 'HEAD');
  f.write('long.txt', 'one\ntwo\n');
  f.write(' lead.txt', 'two\n');
  f.git('commit', '-qam', 'after');
  const m = second(t, f, ['core.autocrlf=true']);
  m.write('other.cjs', 'an edit nobody carried\r\n');
  const [then, now] = on(m, () => { const git = readGit(m.root); return [before, git.now.head_sha].map((commit) => git.filesOf({ head_sha: commit, differs: {} })); });
  const crlf = (text) => dispatch.hash(text.replace(/\n/g, '\r\n'));
  assert.deepEqual([then['long.txt'].hash, now['long.txt'].hash], [crlf('one\n'), crlf('one\ntwo\n')]);
  assert.equal(then[' lead.txt'].hash, dispatch.hash('one\n'), 'a name that starts with a blank keeps its own attributes');
  assert.deepEqual([then['other.cjs'].hash, now['other.cjs'].hash], [crlf('other\n'), crlf('other\n')]);
  // The machine that writes CRLF finds what it checked out in the commit, so only an edit of its own travels.
  const [packed] = on(m, () => [readGit(m.root).unexplained(dispatch.captureSnapshot(m.root))]);
  assert.deepEqual(Object.keys(packed.differs), ['other.cjs']);
  m.write('long.txt', 'one\r\ntwo\n');
  const mixed = on(m, () => readGit(m.root).unexplained(dispatch.captureSnapshot(m.root)));
  assert.deepEqual(Object.keys(mixed.differs), ['other.cjs'], 'nor does a path git calls clean on bytes it would not write');
  m.write('long.txt', 'one\n');
  const stored = on(m, () => readGit(m.root).unexplained({ ...dispatch.captureSnapshot(m.root), head_sha: before }));
  assert.equal(Object.hasOwn(stored.differs, 'long.txt'), false, 'and the bytes as git stores them count as well');
});

test('only a path git calls clean, whatever the host hides from its own diff, is read from the disk', (t) => {
  const f = first(t, { a: ['a.cjs'], b: ['b.cjs'] });
  const link = f.git('rev-parse', 'HEAD');
  f.git('update-index', '--add', '--cacheinfo', `160000,${link},module`);
  f.git('commit', '-qm', 'a submodule');
  const m = second(t, f);
  m.git('config', 'diff.ignoreSubmodules', 'all');
  fs.mkdirSync(path.join(m.root, 'module'), { recursive: true });
  for (const args of [['init', '-q'], ['-c', 'user.name=f', '-c', 'user.email=f@example.test', 'commit', '-q', '--allow-empty', '-m', 'moved']]) {
    execFileSync('git', args, { cwd: path.join(m.root, 'module') });
  }
  // The renamed path has a file of its own again, which a diff that follows renames does not name.
  m.git('mv', 'other.cjs', 'renamed.cjs');
  m.write('other.cjs', 'an edit\n');
  // A path a sparse checkout leaves out stands for what the commit holds.
  m.git('update-index', '--skip-worktree', 'b.cjs');
  fs.rmSync(path.join(m.root, 'b.cjs'));
  const taken = on(m, () => dispatch.captureSnapshot(m.root));
  const { files, differs } = on(m, () => {
    const git = readGit(m.root);
    return { files: git.filesOf({ head_sha: git.now.head_sha, differs: {} }), differs: git.unexplained(taken).differs };
  });
  assert.deepEqual(files.module, { kind: 'commit', hash: link, executable: false });
  assert.equal(files['other.cjs'].hash, dispatch.hash('other\n'));
  assert.equal(files['b.cjs'], null);
  assert.deepEqual(Object.keys(differs).sort(), ['module', 'other.cjs', 'renamed.cjs']);
  // Landed, each travels as what git holds of it, the move and the submodule as well.
  const moved = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: path.join(m.root, 'module'), encoding: 'utf8' }).trim();
  m.git('update-index', '--cacheinfo', `160000,${moved},module`);
  m.git('commit', '-qm', 'the move and the submodule');
  m.git('add', 'other.cjs');
  m.git('commit', '-qm', 'the edit');
  const landed = on(m, () => readGit(m.root).unexplained(taken).differs);
  const held = (file) => m.git('ls-tree', 'HEAD', file).split(/[ \t]/);
  assert.deepEqual(landed, Object.fromEntries(['module', 'other.cjs', 'renamed.cjs'].map((file) => [file, { mode: held(file)[0], id: held(file)[2] }])));
});

test('an edit landed when a commit on HEAD\'s own line holds it, a merge by what it brought in, and not when one of a merged branch did on the way', (t) => {
  const f = first(t, { a: ['a.cjs', 'gone.cjs'], b: ['b.cjs'] });
  for (const file of ['a.cjs', 'b.cjs', 'gone.cjs']) f.write(file, 'module.exports = 2;\n');
  const taken = on(f, () => dispatch.captureSnapshot(f.root));
  f.git('checkout', '-qb', 'side');
  f.git('commit', '-qam', 'on the way');
  f.write('a.cjs', 'module.exports = 3;\n');
  f.git('commit', '-qam', 'the side is done');
  f.git('checkout', '-q', 'intent');
  f.git('merge', '-q', '--no-ff', '--no-edit', 'side');
  f.git('rm', '-q', 'gone.cjs');
  f.git('commit', '-qm', 'and one is gone again');
  const { differs } = on(f, () => readGit(f.root).unexplained(taken));
  assert.deepEqual(differs, {
    'a.cjs': taken.files['a.cjs'],
    'b.cjs': { mode: '100644', id: f.git('rev-parse', 'HEAD:b.cjs') },
    'gone.cjs': { mode: '100644', id: f.git('rev-parse', 'HEAD~1:gone.cjs') },
  });
});

test('the blobs of one git call stay under a size, and one that is over it goes alone', () => {
  const mb = (size) => ({ size: size * 1024 * 1024 });
  assert.deepEqual(chunks([mb(40), mb(20), mb(10), mb(200), mb(1), mb(60)]).map((run) => run.length), [2, 1, 1, 2]);
  assert.deepEqual(chunks([]), []);
});

test('what landed is asked for its size, and a submodule or a blob git lacks has none', (t) => {
  const f = first(t, { a: ['a.cjs'] });
  const id = f.git('rev-parse', 'HEAD:other.cjs');
  const asked = [{ mode: '160000', id: f.git('rev-parse', 'HEAD') }, { mode: '100644', id: '1'.repeat(40) }, { mode: '100644', id }];
  assert.deepEqual(sized(f.root, asked).map((blob) => [blob.id, blob.size]), asked.map((blob) => [blob.id, blob.id === id ? 'other\n'.length : 0]));
});

test('a path hidden here is added to a listing unless the records saw it appear', () => {
  const at = (seq, hidden = [], differs = []) => ({ seq, hidden: Object.fromEntries(hidden.map((file) => [file, { kind: 'folder' }])),
    differs: Object.fromEntries(differs.map((file) => [file, null])) });
  const mine = at(0, ['own/', 'before/', 'came/', 'seen.txt']).hidden;
  const snapshots = [at(1, ['before/']), at(2, ['before/']), at(3), at(4, ['came/']), at(5, [], ['seen.txt'])];
  const added = hiddenFor(mine, snapshots);
  assert.deepEqual(snapshots.map((snapshot) => Object.keys(added(snapshot))), [['own/'], ['own/'], ['own/', 'before/'], ['own/', 'before/'], ['own/', 'before/', 'came/']]);
  // What the other tree held in sight and no commit does is no file of this machine alone, nor is a folder it lies in.
  const open = hiddenFor(at(0, ['own/', 'dump.log', 'logs/', 'log']).hidden, snapshots, ['dump.log', 'logs/of/a.log']);
  assert.deepEqual(Object.keys(open(snapshots[0])), ['own/', 'log']);
});

test('the file holds no key, no path of its machine and no bytes, for its owner alone, and lies outside the repository', (t) => {
  const f = first(t, { a: ['a.cjs'] });
  const id = f.start('--item', 'a');
  f.write('a.cjs', 'module.exports = "bytes of an edit";\n');
  f.accepted(id, ['a.cjs']);
  writeFile(path.join(f.dir, 'carry.json'), 'an older carry\n');
  fs.chmodSync(path.join(f.dir, 'carry.json'), 0o644);
  const { file, digest, result } = carriedOut(f);
  const body = fs.readFileSync(file, 'utf8');
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  assert.equal(digest, dispatch.hash(body));
  assert.deepEqual(result.data.dispatches, [id]);
  const told = on(f, () => carry('alpha', { tree: f.root, cwd: f.dir, out: 'carry.json' }));
  assert.deepEqual(told.out.slice(0, 2), [`carried 1 dispatch of alpha out to ${file}`, `digest ${digest}`]);
  assert.deepEqual(printedCalls(told.out[2]), [`carry alpha --in <file> --digest ${digest} --tree <tree>`]);
  const key = fs.readFileSync(path.join(cacheOf(f), 'proof-key'));
  for (const secret of [key.toString('hex'), key.toString('base64'), f.root, f.cache, on(f, () => repoMark(f.root)), 'bytes of an edit', 'signature']) {
    assert.equal(body.includes(secret), false, secret);
  }
  const { records: [record], ...held } = JSON.parse(body);
  assert.deepEqual([held.version, held.intent, held.head_sha, held.log.length, Object.keys(held.uncommitted)], [2, 'alpha', f.git('rev-parse', 'HEAD'), 1, ['a.cjs']]);
  assert.deepEqual(Object.keys(record.acceptedSnapshot.differs), ['a.cjs']);
  assert.deepEqual(record.beforeSnapshot, { head_sha: held.head_sha, seq: 1, hidden: {}, differs: {} });

  const beside = path.join(f.dir, 'beside');
  f.git('worktree', 'add', '-q', '--detach', beside);
  fs.symlinkSync(f.root, path.join(f.dir, 'linked'));
  for (const place of [f.root, beside, path.join(f.root, '.git'), path.join(f.dir, 'linked')]) {
    for (const args of [['--out'], ['--digest', digest, '--in']]) {
      says(f.call('carry', 'alpha', ...args, path.join(place, 'carry.json'), '--tree', f.root), /lies in this repository/);
    }
    assert.equal(fs.existsSync(path.join(place, 'carry.json')), false);
  }
  assert.equal(f.git('status', '--porcelain'), 'M a.cjs');
  for (const place of [f.dir, path.join(f.dir, 'nowhere/carry.json')]) assert.equal(f.call('carry', 'alpha', '--out', place, '--tree', f.root).code, 1);
  says(f.call('carry', 'beta', '--out', path.join(f.dir, 'beta.json'), '--tree', f.root), /no dispatch of beta is recorded for /);
  assert.deepEqual(fs.readdirSync(f.dir).filter((name) => /carry|beta/.test(name)), ['carry.json']);
});

test('a record that was changed, or one no number places, is refused by its id and nothing is carried out', (t) => {
  const f = first(t, { a: ['a.cjs'] });
  const id = f.start('--item', 'a');
  const out = path.join(f.dir, 'carry.json');
  const file = on(f, () => dispatch.recordFile(f.root, id));
  const kept = fs.readFileSync(file);
  const refused = (record, text) => {
    writeFile(file, JSON.stringify(record));
    says(f.call('carry', 'alpha', '--out', out, '--tree', f.root), text);
    assert.equal(fs.existsSync(out), false);
  };
  const record = read(file);
  refused({ ...record, assignment: { ...record.assignment, intent: 'beta' } }, new RegExp(`the record of dispatch ${id} was changed`));
  refused({}, /a dispatch record does not read: /);
  const unnumbered = on(f, () => {
    const { seq, ...whole } = dispatch.captureSnapshot(f.root);
    return signedCopy(f.root, { ...record, beforeSnapshot: whole });
  });
  refused(unnumbered, new RegExp(`dispatch ${id} for a was recorded before snapshots took a number`));
  writeFile(file, kept);
  const other = path.join(folderOf(f), `${'a'.repeat(64)}.json`);
  writeFile(other, kept);
  says(f.call('carry', 'alpha', '--out', out, '--tree', f.root), /a dispatch record does not read: .*a{64}/);
  fs.rmSync(other);
  assert.equal(f.call('carry', 'alpha', '--out', out, '--tree', f.root).code, 0);
});

test('a listing written over one no record names stands on no other, and the newest one goes on', (t) => {
  const f = first(t, { a: ['a.cjs'] });
  on(f, () => {
    const orphans = ['one', 'two', 'three'].map((value) => {
      f.write('a.cjs', value);
      return nextSnapshot(f.root);
    });
    const [, , last] = orphans.map((snapshot) => keepListing(f.root, snapshot));
    f.write('a.cjs', 'carried');
    const carried = { ...dispatch.captureSnapshot(f.root), seq: 1 };
    const named = keepListing(f.root, carried);
    assert.equal(read(path.join(folderOf(f), 'listings/1.json')).after, null);
    assert.deepEqual(dispatch.listed(f.root, named).files, carried.files);
    const next = nextSnapshot(f.root);
    assert.equal(next.seq, 4);
    assert.deepEqual(dispatch.listed(f.root, keepListing(f.root, next)).files, next.files);
    assert.equal(last.seq, 3);
  });
});

test('the lines of another machine\'s log come in under this repository\'s mark, once each and in the order of their time', (t) => {
  const f = first(t, { a: ['a.cjs'] });
  const m = second(t, f);
  const line = (time, item, ...rest) => [`2026-08-0${time}T00:00:00.000Z`, 'alpha', item, 'strong', 'builder', '', ...rest].join('\t');
  const put = (at, lines) => {
    const log = path.join(cacheOf(at), 'dispatch/alpha.log');
    fs.mkdirSync(path.dirname(log), { recursive: true });
    writeFile(log, `${lines.join('\n')}\n`);
  };
  const marks = [f, m].map((at) => `repo=${on(at, () => repoMark(at.root))}`);
  put(f, [line(1, 'a'), line(2, 'a', 'd-2', 'why=repo=x', marks[0]), line(3, 'b', 'd-3', 'repo=another'), line(5, 'b', 'd-5', marks[0])]);
  put(m, [line(2, 'a', 'd-2', 'why=repo=x', marks[1]), line(3, 'b', 'd-9', 'repo=another'), line(4, 'a', 'd-4', marks[1])]);
  const bare = on(f, () => bareLines(f.root, 'alpha'));
  assert.deepEqual(bare, [line(1, 'a'), line(2, 'a', 'd-2', 'why=repo=x'), line(5, 'b', 'd-5')]);
  assert.equal(on(m, () => mergeLines(m.root, 'alpha', bare)), 2);
  const merged = [line(1, 'a'), line(2, 'a', 'd-2', 'why=repo=x', marks[1]), line(3, 'b', 'd-9', 'repo=another'), line(4, 'a', 'd-4', marks[1]), line(5, 'b', 'd-5', marks[1])];
  assert.deepEqual(m.log().map((fields) => fields.join('\t')), merged);
  assert.equal(on(m, () => mergeLines(m.root, 'alpha', bare)), 0);
  assert.deepEqual(m.log().map((fields) => fields.join('\t')), merged);
});

test('a git that cannot read what a listing is built from refuses the carry before anything is written', (t) => {
  const f = first(t, { a: ['a.cjs'] });
  const id = f.start('--item', 'a');
  f.write('a.cjs', 'module.exports = 2;\n');
  f.accepted(id, ['a.cjs']);
  f.land('a.cjs');
  const { file, digest } = carriedOut(f);
  const m = second(t, f);
  const blob = m.git('rev-parse', 'HEAD~1:a.cjs');
  execFileSync('git', ['unpack-objects', '-q'], { cwd: m.root, input: fs.readFileSync(unpacked(m)) });
  fs.rmSync(path.join(m.root, '.git/objects', blob.slice(0, 2), blob.slice(2)), { force: true });
  const refused = m.take(file, digest);
  assert.equal(refused.code, 2, refused.out);
  assert.match(refused.out, /\[GIT\]/);
  assert.deepEqual(stateOf(m).files, {});
});

/** The pack of a fresh clone, moved out of its store so its objects can be put there one by one. */
function unpacked(m) {
  const packs = path.join(m.root, '.git/objects/pack');
  const [name] = fs.readdirSync(packs).filter((entry) => entry.endsWith('.pack'));
  const kept = path.join(m.dir, 'kept');
  fs.renameSync(packs, kept);
  fs.mkdirSync(packs);
  return path.join(kept, name);
}
