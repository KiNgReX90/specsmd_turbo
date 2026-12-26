'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { tempDir } = require('./test-temp.cjs');
const lib = require('./run-lib.cjs');
const scheduler = require('./team-scheduler.cjs');

function fixture(t) {
  const root = tempDir('inferno-owned-');
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

test('scheduler and verifier resolve the same directory and symlink aliases', (t) => {
  const tree = fixture(t);
  fs.mkdirSync(path.join(tree, 'src'), { recursive: true });
  fs.symlinkSync('src', path.join(tree, 'alias'));
  assert.equal(lib.ownedBy('src/file.ts', ['./alias/../src/**'], tree), true);
  assert.equal(lib.ownedBy('alias/file.ts', ['src'], tree), true);
  assert.equal(lib.overlaps('alias', 'src/file.ts', tree), true);
  assert.equal(lib.ownedBy('src/file.rs', ['src/*.ts'], tree), false);
  fs.symlinkSync(os.tmpdir(), path.join(tree, 'outside'));
  const refusal = { name: 'RunError', code: 'OWNERSHIP', message: /escapes/ };
  assert.throws(() => lib.ownedBy('src/file.ts', ['outside/**'], tree), refusal);
  assert.throws(() => lib.ownedBy('src/file.ts', ['../elsewhere'], tree), refusal);
  assert.throws(() => lib.overlaps('src/[ab', 'src/a', tree), { code: 'OWNERSHIP' });
});

test('a changed path that leaves the tree is owned by nobody rather than a crash', (t) => {
  const tree = fixture(t);
  fs.symlinkSync(os.tmpdir(), path.join(tree, 'node_modules'));
  assert.equal(lib.ownedBy('node_modules/x.js', ['src/'], tree), false);
  assert.equal(lib.ownedBy('../x.js', ['src/'], tree), false);
});

/** Runs `fn` with every path `fs.realpathSync` resolves meanwhile counted by its name. */
function resolved(fn) {
  const { realpathSync } = fs;
  const counts = {};
  fs.realpathSync = (file, ...rest) => {
    counts[file] = (counts[file] || 0) + 1;
    return realpathSync(file, ...rest);
  };
  try {
    fn();
  } finally {
    fs.realpathSync = realpathSync;
  }
  return counts;
}

test('one owner asked about forty files resolves its entry and its tree once, and each file once', (t) => {
  const tree = fs.realpathSync(fixture(t));
  fs.mkdirSync(path.join(tree, 'src/app'), { recursive: true });
  fs.mkdirSync(path.join(tree, 'lib'));
  const files = Array.from({ length: 40 }, (_, n) => `lib/f${n}.ts`);
  for (const file of files) fs.symlinkSync('../src/app', path.join(tree, file));
  const counts = resolved(() => {
    const owns = lib.owner(['src/app/', 'src/app/'], tree);
    for (const file of files) assert.equal(owns(file), true, file);
  });
  assert.deepEqual(counts, Object.fromEntries([tree, 'src/app', ...files].map((name) => [path.join(tree, name === tree ? '' : name), 1])));
});

test('an owner reads the disk at its first question, and a new one sees what was written since', (t) => {
  const tree = fixture(t);
  fs.mkdirSync(path.join(tree, 'src'));
  const early = lib.owner(['alias/app'], tree);
  assert.deepEqual(resolved(() => lib.owner(['alias/app'], tree)), {});
  assert.equal(early('src/app/page.ts'), false);
  fs.symlinkSync('src', path.join(tree, 'alias'));
  assert.equal(early('src/app/page.ts'), false);
  assert.equal(lib.owner(['alias/app'], tree)('src/app/page.ts'), true);
  assert.equal(lib.ownedBy('src/app/page.ts', ['alias/app'], tree), true);
});

test('a plain folder owns itself and what is below it, never a neighbour whose name it starts, and a bracket in a file is read as before', (t) => {
  const tree = fixture(t);
  const owns = lib.owner(['src/app', './docs/', 'one.ts', 'gifts/**'], tree);
  const asked = ['src/app', 'src/app/page.ts', 'src/application.ts', 'src', 'docs/a/b.md', 'docs.md', 'one.ts', 'one.tsx', 'gifts', 'gifts/a.ts', 'giftshop/a.ts',
    'src/app/[id].ts', '.'];
  assert.deepEqual(asked.filter(owns), ['src/app', 'src/app/page.ts', 'docs/a/b.md', 'one.ts', 'gifts', 'gifts/a.ts', 'src/app/[id].ts']);
  for (const [entry, file] of [['src/app', 'src/app/a.ts'], ['src/\u{1f381}', 'src/\u{1f381}/a.ts'], ['src', 'src/\u{1f381}.ts'], ['src/app', 'src/ap/a.ts'], ['src/a', 'src/[ab]/a.ts']]) {
    assert.equal(lib.owner([entry], tree)(file), lib.overlaps(entry, file, tree), `${file} under ${entry} as the scheduler reads it`);
  }
  assert.equal(lib.owner(undefined, tree)('src/app'), false);
  assert.equal(lib.owner(['.'], tree)('src/app'), true);
});

test('character-class owners cannot dispatch overlapping writers', () => {
  assert.equal(lib.overlaps('src/[ab]/**', 'src/a/file.ts'), true);
  assert.equal(lib.ownedBy('src/b/file.ts', ['src/[a-c]/**']), true);
  assert.equal(lib.ownedBy('src/z/file.ts', ['src/[!a-c]/**']), true);
  assert.equal(lib.ownedBy('src/z/file.ts', ['src/[a-c]/**']), false);
  assert.equal(lib.overlaps('src/[ab]/**', 'src/[xy]/**'), false);
});

test('a bracket whose range runs backwards is the name it spells, as the folder of a route, and a sound class stays a class', (t) => {
  const tree = fixture(t);
  const files = ['[user-id]', '[id]', '[...user-id]', '[[user-id]]', 'user-id', 'u', 'i', '-', 'users'].map((name) => `src/${name}/page.ts`);
  const owned = (entry) => files.filter(lib.owner([entry], tree)).map((file) => file.split('/')[1]);
  for (const name of ['[user-id]', '[...user-id]', '[[user-id]]']) assert.deepEqual(owned(`src/${name}/page.ts`), [name], name);
  assert.deepEqual(owned('src/[id]/page.ts'), ['[id]', 'i']);
  assert.deepEqual(owned('src/[a-z]/page.ts'), ['[id]', 'u', 'i']);
  for (const wide of ['src/*/page.ts', 'src/**', 'src']) assert.equal(owned(wide).length, files.length, wide);
  assert.deepEqual(owned('src/[user-id]*/page.ts'), ['[user-id]']);
  assert.equal(lib.overlaps('src/[user-id]/page.ts', 'src/[user-id]/page.ts', tree), true);
  assert.equal(lib.overlaps('src/[user-id]/page.ts', 'src/[product-id]/page.ts', tree), false);
  assert.throws(() => lib.ownedBy('src/a.ts', ['src/[user-id'], tree), { code: 'OWNERSHIP' });
});

test('the scheduler holds a directory owner and its descendant apart, in either order', (t) => {
  const tree = fixture(t);
  fs.mkdirSync(path.join(tree, 'src/app'), { recursive: true });
  fs.symlinkSync('src', path.join(tree, 'alias'));
  const item = (id, editable) => ({ id, ownership: { editable } });
  const ids = (items, options) => scheduler.selectDispatchableItems(items, { tree, ...options }).map((entry) => entry.id);
  assert.deepEqual(ids([item('dir', ['src/app']), item('file', ['src/app/page.ts'])]), ['dir']);
  assert.deepEqual(ids([item('file', ['./src/app/page.ts']), item('dir', ['src/app/'])]), ['file']);
  assert.deepEqual(ids([item('alias', ['alias/app/page.ts'])], { inFlightItems: [item('dir', ['src/app'])] }), []);
  assert.deepEqual(ids([item('a', ['src/app/a.ts']), item('b', ['src/app/b.ts'])]), ['a', 'b']);
});
