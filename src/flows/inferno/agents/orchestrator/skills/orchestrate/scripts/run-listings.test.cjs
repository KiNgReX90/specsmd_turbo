'use strict';

// Each sequenced snapshot is written once, as the paths that changed since the one before it, and a
// record names it. What comes back has to be the tree as it was taken, whatever was deleted, hidden or
// written since, and a listing that is gone, changed or another one than the record signed is refused.

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { keepListing, listed, nextSnapshot } = require('./run-listings.cjs');
const { signedCopy } = require('./run-dispatch-sign.cjs');
const { captureSnapshot } = require('./run-snapshot.cjs');
const { plain, read } = require('./run-dispatch-forms-fixture.cjs');
const { writeFile } = require('./test-write.cjs');

const FILES = { 'src/a.ts': 'a', 'src/b.ts': 'b', 'src/c.ts': 'c' };
const REFUSED = { code: 'DISPATCH_PROOF' };
const WAY_ON = /Put it back from a copy of the cache\. With no copy .*remove .*\/dispatch\/[a-f0-9]{64}, after which dispatch-log starts afresh/;

/** `fn` refused with what `says` and the way on. */
function refused(fn, says) {
  assert.throws(fn, (error) => {
    assert.equal(error.code, REFUSED.code, error.stack);
    assert.match(error.message, says);
    assert.match(error.message, WAY_ON);
    return true;
  });
}

/** A snapshot of the tree taken now and kept, whole and as a record names it. */
function take(tree) {
  const snapshot = nextSnapshot(tree);
  return { snapshot, named: keepListing(tree, snapshot) };
}

const bare = ({ files, hidden, seq, head_sha: head }) => ({ files, hidden, seq, head });

test('a snapshot comes back from its listings as it was taken, over a deletion, an untracked file, a hidden one and a commit', (t) => {
  const f = plain(t, FILES);
  const taken = [take(f.tree)];
  const step = (change) => { change(); taken.push(take(f.tree)); };
  step(() => f.write('src/a.ts', 'A'));
  step(() => fs.rmSync(path.join(f.tree, 'src/b.ts')));
  step(() => f.write('constructor', 'untracked'));
  step(() => { f.git('add', '-A'); f.git('commit', '-qm', 'moved'); });
  step(() => fs.rmSync(path.join(f.tree, 'constructor')));
  step(() => {
    fs.mkdirSync(path.join(f.tree, '.git/info'), { recursive: true });
    writeFile(path.join(f.tree, '.git/info/exclude'), 'secret.txt\n');
    f.write('secret.txt', 'hidden');
  });
  step(() => fs.rmSync(path.join(f.tree, 'secret.txt')));
  step(() => { f.write('src/d.ts', 'd'); f.git('add', 'src/d.ts'); fs.rmSync(path.join(f.tree, 'src/d.ts')); });
  step(() => { f.git('add', '-A'); f.git('commit', '-qm', 'cleared'); });

  assert.equal(taken[2].snapshot.files['src/b.ts'], null, 'a tracked file gone from the disk is listed as null');
  assert.equal(Object.hasOwn(taken[4].snapshot.files, 'src/b.ts'), false, 'and is not listed once its deletion is committed');
  assert.deepEqual(Object.keys(taken[6].snapshot.hidden), ['secret.txt']);
  assert.deepEqual(['constructor', 'src/d.ts'].map((file) => taken[8].snapshot.files[file]), [null, null]);
  assert.deepEqual(taken.map(({ named }) => named.seq), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  for (const { snapshot, named } of [...taken, ...taken.toReversed()]) {
    assert.deepEqual(Object.keys(named), ['seq', 'head_sha', 'digest']);
    assert.deepEqual(bare(listed(f.tree, named)), bare(snapshot));
  }
  const second = read(f.listing(2));
  assert.equal(second.after, 1);
  assert.deepEqual(Object.keys(second.files), ['src/a.ts'], 'a listing holds what changed alone');
});

test('every 64th listing is whole and stands on none, and each one reads', (t) => {
  const f = plain(t, FILES);
  const taken = [];
  for (let n = 1; n <= 66; n += 1) {
    f.write('src/a.ts', `a ${n}`);
    taken.push(take(f.tree));
  }
  const whole = taken.map(({ named }) => named.seq).filter((seq) => read(f.listing(seq)).after === null);
  assert.deepEqual(whole, [1, 65]);
  assert.deepEqual(Object.keys(read(f.listing(65)).files).sort(), Object.keys(FILES));
  for (const { snapshot, named } of taken) assert.deepEqual(bare(listed(f.tree, named)), bare(snapshot));
});

test('a listing that is missing or was changed is refused, and so is one anywhere under it in its chain, also after this process read it', (t) => {
  const f = plain(t, FILES);
  const taken = [];
  for (const value of ['one', 'two', 'three']) {
    f.write('src/a.ts', value);
    taken.push(take(f.tree).named);
  }
  const last = taken[2];
  const reads = () => assert.equal(Object.keys(listed(f.tree, last).files).length, 3);
  reads();
  for (const seq of [3, 2, 1]) {
    const kept = fs.readFileSync(f.listing(seq), 'utf8');
    fs.rmSync(f.listing(seq));
    refused(() => listed(f.tree, last), new RegExp(`^the listing of dispatch snapshot ${seq} is missing: `));
    // The path every later one writes over: what it says no longer reaches the last listing, and it is refused all the same.
    const changed = JSON.parse(kept);
    changed.files['src/a.ts'].hash = '0'.repeat(64);
    writeFile(f.listing(seq), JSON.stringify(changed));
    refused(() => listed(f.tree, last), new RegExp(`^the listing of dispatch snapshot ${seq} was changed or is another tree's: `));
    writeFile(f.listing(seq), kept.slice(0, 40));
    refused(() => listed(f.tree, last), /was changed/);
    writeFile(f.listing(seq), kept);
    reads();
  }
});

test('a listing put in the place of another, or of another tree, is refused', (t) => {
  const f = plain(t, FILES);
  const taken = ['one', 'two'].map((value) => { f.write('src/a.ts', value); return take(f.tree).named; });
  const first = fs.readFileSync(f.listing(1), 'utf8');
  const second = fs.readFileSync(f.listing(2), 'utf8');
  writeFile(f.listing(2), first);
  refused(() => listed(f.tree, taken[1]), /was changed or is another tree's/);
  writeFile(f.listing(2), second);
  const other = path.join(f.dir, 'other');
  f.git('worktree', 'add', '-q', '--detach', other);
  take(other);
  const [folder] = fs.readdirSync(path.dirname(f.folder())).map((name) => path.join(path.dirname(f.folder()), name)).filter((at) => at !== f.folder());
  writeFile(f.listing(1), fs.readFileSync(path.join(folder, 'listings/1.json')));
  refused(() => listed(f.tree, taken[0]), /was changed or is another tree's/);
});

test('a listing signed with other paths than the record named, hidden ones included, is refused by the digest', (t) => {
  const f = plain(t, FILES);
  const snapshot = take(f.tree).named;
  const link = read(f.listing(1));
  for (const other of [{ ...link, files: {} }, { ...link, hidden: { 'secret.txt': { kind: 'folder' } } }]) {
    writeFile(f.listing(1), JSON.stringify(signedCopy(f.tree, other)));
    refused(() => listed(f.tree, snapshot), /^the listing of dispatch snapshot 1 is not the one its record was signed with/);
  }
  writeFile(f.listing(1), JSON.stringify(link));
  f.write('src/a.ts', 'changed');
  const second = take(f.tree).named;
  assert.equal(Object.keys(listed(f.tree, second).files).length, 3);
  writeFile(f.listing(1), JSON.stringify(signedCopy(f.tree, { ...link, files: {} })));
  refused(() => listed(f.tree, second), /^the listing of dispatch snapshot 2 is not the one its record was signed with/);
  assert.throws(() => listed(f.tree, null), REFUSED);
  assert.throws(() => listed(f.tree, { head_sha: snapshot.head_sha, digest: snapshot.digest }), REFUSED);
});

test('a snapshot that holds its files is read as it stands, and refused when they are not the ones its digest covers', (t) => {
  const f = plain(t, FILES);
  const whole = captureSnapshot(f.tree);
  assert.equal(listed(f.tree, whole), whole);
  assert.throws(() => listed(f.tree, { ...whole, files: { ...whole.files, 'src/a.ts': null } }), REFUSED);
});

test('a snapshot taken over a chain that does not read starts one of its own, and a lost counter writes over no listing', (t) => {
  const f = plain(t, FILES);
  const first = take(f.tree);
  const second = take(f.tree);
  writeFile(f.listing(2), '{}');
  const third = take(f.tree);
  assert.equal(read(f.listing(3)).after, null);
  assert.deepEqual(bare(listed(f.tree, third.named)), bare(third.snapshot));
  refused(() => listed(f.tree, second.named), /snapshot 2 was changed/);
  assert.deepEqual(bare(listed(f.tree, first.named)), bare(first.snapshot));
  fs.rmSync(path.join(f.folder(), 'sequence'));
  const kept = fs.readFileSync(f.listing(1));
  assert.equal(take(f.tree).named.seq, 4);
  assert.deepEqual(fs.readFileSync(f.listing(1)), kept);
});

test('a snapshot no record names leaves no listing, and one kept late stands on the newest', (t) => {
  const f = plain(t, FILES);
  take(f.tree);
  const late = nextSnapshot(f.tree);
  f.write('src/a.ts', 'later');
  const third = take(f.tree);
  assert.deepEqual(fs.readdirSync(path.dirname(f.listing(1))).sort(), ['1.json', '3.json']);
  const named = keepListing(f.tree, late);
  assert.deepEqual([read(f.listing(3)).after, read(f.listing(2)).after], [1, 3]);
  assert.deepEqual(bare(listed(f.tree, named)), bare(late));
  assert.deepEqual(bare(listed(f.tree, third.named)), bare(third.snapshot));
});

test('processes that take a snapshot of one tree at the same time each keep a listing of the tree they saw', async (t) => {
  const f = plain(t, FILES);
  const script = `const { keepListing, nextSnapshot } = require(${JSON.stringify(path.join(__dirname, 'run-listings.cjs'))});
const { withSequenceLock } = require(${JSON.stringify(path.join(__dirname, 'run-snapshot.cjs'))});
const { writeFile } = require(${JSON.stringify(path.join(__dirname, 'test-write.cjs'))});
const [tree, own] = process.argv.slice(1); const taken = [];
for (let n = 1; n <= 4; n += 1) {
  writeFile(tree + '/' + own, own + ' ' + n);
  withSequenceLock(tree, () => {
    const snapshot = nextSnapshot(tree);
    taken.push({ ...keepListing(tree, snapshot), own: snapshot.files[own].hash });
  });
}
process.stdout.write(JSON.stringify(taken));`;
  const run = (own) => new Promise((resolve, reject) => {
    let out = '';
    const child = spawn(process.execPath, ['-e', script, f.tree, own], { stdio: ['ignore', 'pipe', 'inherit'] });
    child.stdout.on('data', (chunk) => { out += chunk; });
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve(JSON.parse(out)) : reject(new Error(`exit ${code}`))));
  });
  const owns = ['src/a.ts', 'src/b.ts', 'src/c.ts'];
  const taken = await Promise.all(owns.map(run));
  const all = taken.flat().map(({ seq }) => seq).sort((left, right) => left - right);
  assert.deepEqual(all, Array.from({ length: 12 }, (_, n) => n + 1));
  assert.ok(all.filter((seq) => read(f.listing(seq)).after === null).length <= owns.length, 'only a first one may find none to stand on');
  taken.forEach((snapshots, index) => {
    for (const { own, ...snapshot } of snapshots) assert.equal(listed(f.tree, snapshot).files[owns[index]].hash, own);
  });
});
