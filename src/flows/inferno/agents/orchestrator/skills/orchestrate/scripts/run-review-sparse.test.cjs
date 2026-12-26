'use strict';

// worktree.review_without leaves tracked folders no review opens out of a reviewer's copy, and out of
// nothing else: git reads the copy as clean, the config every worktree shares keeps its bytes, and the
// primary checkout, the intent tree and the tree a commit is proven in hold every file.

const assert = require('node:assert/strict');
const { execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { git, run, write } = require('./review-fixture.cjs');
const lib = require('./run-lib.cjs');
const { jointCopy, reviewerCopy } = require('./run-review-copy.cjs');
const { deltas, detached, dispatches, noteFile, noteOf } = require('./run-review-items-fixture.cjs');
const { leftOut, readBy } = require('./run-review-sparse.cjs');
const { sideTree } = require('./run-side-tree.cjs');
const { writeFile } = require('./test-write.cjs');

const shown = (result) => result.out + result.err;
const MEDIA = { 'media/film.txt': 'a film\n', 'media/cuts/one.txt': 'a cut\n', 'app/[slug]/still.txt': 'a still\n', 'app/s/page.txt': 'a page\n' };
const without = (globs, more = '') => `worktree:\n  review_without: [${globs.map((glob) => JSON.stringify(glob)).join(', ')}]\n${more}`;
const holds = (dir, file) => fs.existsSync(path.join(dir, file));
/** The files `dir` holds under its folder `media`; an empty folder git leaves behind is none. */
const media = (dir) => (holds(dir, 'media') ? fs.readdirSync(path.join(dir, 'media'), { recursive: true }) : []);
const config = (globs) => ({ worktree: { review_without: globs } });

/** All that git keeps of settings for a repository and each of its worktrees. */
function settings(root) {
  const dir = path.join(root, '.git');
  const files = [path.join(dir, 'config'), path.join(dir, 'config.worktree'), path.join(dir, 'info/sparse-checkout'),
    ...fs.readdirSync(path.join(dir, 'worktrees')).map((name) => path.join(dir, 'worktrees', name, 'config.worktree'))];
  return files.map((file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null)).filter((text) => text !== null);
}

test('a copy goes without the folders the host names, says so, and leaves every other tree and every shared setting as it was', () => {
  const h = deltas({ config: without(['media/**', 'app/[slug]/'], '  bootstrap: ["ls > ../seen"]\n'), files: MEDIA, reviewed: ['a-one', 'a-two'] });
  const before = settings(h.f.root);
  const printed = h.call('--items', 'a-one,a-two');
  assert.equal(printed.code, 3, shown(printed));
  const copies = detached(h.tree);
  assert.equal(copies.length, 2);
  for (const copy of copies) {
    for (const file of ['media', 'app/[slug]']) assert.ok(!holds(copy, file), file);
    for (const file of ['src/a.ts', 'app/s/page.txt', '.specs-inferno/intents/alpha/brief.md']) assert.ok(holds(copy, file), file);
    assert.equal(git(copy, ['status', '--porcelain']), '');
    assert.equal(git(copy, ['show', 'HEAD:media/film.txt']), 'a film');
  }
  assert.match(fs.readFileSync(path.join(path.dirname(h.f.root), 'seen'), 'utf8'), /^src$/m, 'the bootstrap ran in it');
  const line = dispatches(printed.out)[0].find((one) => one.startsWith('  copy '));
  assert.ok(line.includes('; it holds no file of media/**, app/[slug]/ (worktree.review_without): read one with git show HEAD:<path>; the tree in the write line takes your review files'), line);
  assert.deepEqual(settings(h.f.root), before);
  for (const tree of [h.f.root, h.tree]) {
    for (const file of Object.keys(MEDIA)) assert.ok(holds(tree, file), file);
    assert.equal(git(tree, ['status', '--porcelain']), '');
  }
  const proven = sideTree(h.tree, 'proof', undefined, []).dir;
  for (const file of Object.keys(MEDIA)) assert.ok(holds(proven, file), `${file} in the tree a commit is proven in`);
  // The intent review reads in a copy of the same kind.
  write(h.tree, '.specs-inferno/intents/alpha/scan.yaml', 'lines: []\n');
  h.commit({}, 'the scan');
  const intent = run(h.f, ['review', '--tree', h.tree]);
  assert.match(intent.out, /^ {2}copy \S+-review-intent: .*; it holds no file of media\/\*\*/m, shown(intent));
});

test('the copy stays without them when its reader clears it as told, looks at another commit, or gets it at a new one', () => {
  const h = deltas({ files: MEDIA, reviewed: [] });
  const make = () => reviewerCopy(h.tree, config(['media/**']), 'a-one-contract');
  const { dir, line } = make();
  assert.deepEqual(media(dir), []);
  write(dir, 'src/a.ts', 'broken by hand\n');
  execSync(/, run (git checkout .*)$/.exec(line)[1], { cwd: dir });
  assert.deepEqual(media(dir), []);
  assert.equal(git(dir, ['status', '--porcelain']), '');

  // One file brought back by hand and edited, a stray one beside it, and a folder that is a link to the real one.
  write(dir, 'media/film.txt', 'edited\n');
  write(dir, 'media/stray.txt', 'left\n');
  h.commit({ 'media/new.txt': 'new\n', 'media/film.txt': 'cut again\n', 'src/a.ts': 'moved\n' }, 'a new commit');
  assert.equal(make().dir, dir);
  assert.deepEqual(media(dir), []);
  assert.equal(fs.readFileSync(path.join(dir, 'src/a.ts'), 'utf8'), 'moved\n');
  assert.equal(git(dir, ['status', '--porcelain']), '');
  fs.rmSync(path.join(dir, 'media'), { recursive: true, force: true });
  fs.symlinkSync(path.join(h.tree, 'media'), path.join(dir, 'media'));
  h.commit({ 'media/new.txt': 'newer\n' }, 'one more');
  make();
  assert.deepEqual(media(dir), []);
  assert.equal(fs.readFileSync(path.join(h.tree, 'media/film.txt'), 'utf8'), 'cut again\n', 'nothing behind the link was touched');
  assert.equal(git(h.tree, ['status', '--porcelain']), '');

  // Printed again at the same commit it is the copy that went out, whatever the config says now; at a new one it is whole.
  assert.match(reviewerCopy(h.tree, {}, 'a-one-contract').line, /it holds no file of media/);
  h.commit({ 'src/a.ts': 'moved on\n' }, 'the last');
  assert.doesNotMatch(reviewerCopy(h.tree, {}, 'a-one-contract').line, /it holds no file/);
  for (const file of Object.keys(MEDIA)) assert.ok(holds(dir, file), file);
  assert.equal(git(dir, ['status', '--porcelain']), '');
  // A whole copy, as the runner before this key made each, goes without them once it is put back under the key.
  h.commit({ 'src/a.ts': 'and again\n' }, 'the very last');
  make();
  assert.deepEqual(media(dir), []);
  assert.equal(git(dir, ['status', '--porcelain']), '');
});

test('a copy cut off while it went from without to whole comes back whole', () => {
  const h = deltas({ files: MEDIA, reviewed: [] });
  const { dir } = reviewerCopy(h.tree, config(['media/**']), 'a-one-contract');
  assert.deepEqual(noteOf(dir).without, ['media/**']);
  // A git its reader left hanging holds the index, which ends the first try before a file came back, as a kill there does.
  const lock = path.join(path.dirname(noteFile(dir)), 'index.lock');
  h.commit({ 'src/a.ts': 'moved\n' }, 'a new commit');
  writeFile(lock, '');
  assert.equal(reviewerCopy(h.tree, {}, 'a-one-contract').dir, null);
  fs.rmSync(lock);
  assert.equal(reviewerCopy(h.tree, {}, 'a-one-contract').dir, dir);
  for (const file of Object.keys(MEDIA)) assert.ok(holds(dir, file), file);
  // A copy that could not be written leaves nothing behind. The host's hook sees the note beside the first file, so a kill there leaves one known as this tree's.
  const hook = path.join(h.f.root, '.git/hooks/post-checkout');
  const noted = path.join(path.dirname(h.f.root), 'noted.json');
  writeFile(hook, `#!/bin/sh\ncp "$(git rev-parse --absolute-git-dir)/inferno-review-copy.json" ${noted}\nexit 1\n`, { mode: 0o755 });
  assert.equal(reviewerCopy(h.tree, {}, 'a-two-contract').dir, null);
  assert.deepEqual(JSON.parse(fs.readFileSync(noted, 'utf8')), { tree: fs.realpathSync(h.tree) });
  assert.deepEqual(detached(h.tree), [dir]);
});

test('a folder the dispatch reads a file of stays, and so does the ledger, however wide the glob', () => {
  const kept = (globs, read) => globs.filter((glob) => !leftOut(config(globs), read).includes(glob));
  assert.deepEqual(kept(['media/**', 'app/**'], ['src/a.ts', 'media/cuts/one.txt']), ['media/**']);
  assert.deepEqual(kept(['media', 'media/*', 'media/', 'cuts', '*.txt', 'app/**'], ['media/cuts/one.txt']), ['media', 'media/*', 'media/', 'cuts', '*.txt']);
  assert.deepEqual(kept(['media/**'], ['media']), ['media/**'], 'a folder an item owns by its name');
  const h = deltas({ files: { ...MEDIA, 'notes.md': 'a note\n' }, reviewed: [] });
  const ledger = '.specs-inferno/intents/alpha/work-items/a-one.md';
  const every = reviewerCopy(h.tree, config(['**/*.md', '.specs-inferno', 'media']), 'a-one-contract').dir;
  assert.ok(holds(every, ledger));
  for (const file of ['notes.md', 'media/film.txt']) assert.ok(!holds(every, file), file);
  // A leading slash ties a bare name to the root.
  h.commit({ 'src/media/kept.txt': 'kept\n' }, 'a folder of the same name');
  const rooted = reviewerCopy(h.tree, config(['/media']), 'a-two-contract').dir;
  assert.ok(holds(rooted, 'src/media/kept.txt') && !holds(rooted, 'media/film.txt'));
  // What one of several items reads stands in the copy of them all.
  h.commit({ 'media/film.txt': 'another\n' }, 'a film');
  const joint = jointCopy(h.tree, config(['media/**']), 'alpha', ['a-one', 'a-two'], 'contract', ['media/film.txt']);
  assert.ok(holds(joint.dir, 'media/cuts/one.txt'));
});

test('what a review reads is its paths, each changed file under one of them, and the writing rules its dispatch names', () => {
  const h = deltas({ files: MEDIA, reviewed: [] });
  const from = git(h.tree, ['rev-parse', 'HEAD']);
  h.commit({ 'media/cuts/one.txt': 'another\n', 'src/a.ts': 'moved\n' }, 'a cut');
  assert.deepEqual(readBy(h.tree, {}, from, ['media/', 'src/b.ts']), ['media/', 'src/b.ts', 'media/cuts/one.txt']);
  assert.deepEqual(readBy(h.tree, {}, from), ['media/cuts/one.txt', 'src/a.ts'], 'the intent review reads every changed file');
  const rules = { review: { explain: { language: 'Dutch', rules: 'docs/WRITING.md' } } };
  assert.deepEqual(readBy(h.tree, rules, from, ['src/b.ts']), ['src/b.ts', 'docs/WRITING.md']);
});

test('the host\'s writing rules stand in every copy whose dispatch names them, also in a folder the key names', () => {
  const h = deltas({ config: without(['docs/**', 'media/**']), files: { ...MEDIA, 'docs/WRITING.md': 'plain words\n' }, reviewed: ['a-one', 'a-two'] });
  const file = '.specs-inferno/config.yaml';
  h.commit({ [file]: fs.readFileSync(path.join(h.tree, file), 'utf8').replace('review:\n', 'review:\n  explain:\n    language: Dutch\n    rules: docs/WRITING.md\n') }, 'the owner reads along');
  const printed = h.call('--items', 'a-one,a-two');
  const copies = detached(h.tree);
  assert.equal(copies.length, 2, shown(printed));
  for (const copy of copies) {
    assert.ok(holds(copy, 'docs/WRITING.md'));
    assert.deepEqual(media(copy), []);
  }
  for (const lines of dispatches(printed.out)) assert.equal(lines.filter((line) => line.startsWith('  explain ')).length, 1, 'said once for all items');
});

test('an item whose correction touched such a folder is read in a copy that holds it', () => {
  const h = deltas({ config: without(['docs/**', 'media/**']), files: MEDIA, reviewed: ['a-one', 'a-four'] });
  const copies = (out) => dispatches(out).map((lines) => /^ {2}copy (\S+): /.exec(lines.find((line) => line.startsWith('  copy ')))[1]);
  const [contract, quality] = copies(h.call('--items', 'a-one,a-four').out);
  assert.ok(holds(contract, 'docs/d.md') && !holds(contract, 'media/film.txt'));
  assert.ok(!holds(quality, 'docs/d.md'), 'the quality lens reads no document here');
  const [alone] = copies(h.call('--item', 'a-four').out);
  assert.ok(holds(alone, 'docs/d.md') && !holds(alone, 'media/film.txt'));
});

test('a tree its host made sparse gives a copy as sparse, less the folders the key names', () => {
  const h = deltas({ files: MEDIA, reviewed: [] });
  git(h.tree, ['sparse-checkout', 'set', '--no-cone', '/*', '!/app/s/']);
  const { dir } = reviewerCopy(h.tree, config(['media/**']), 'a-one-contract');
  assert.deepEqual(['app/s/page.txt', 'media/film.txt', 'src/a.ts'].map((file) => holds(dir, file)), [false, false, true]);
  const plain = reviewerCopy(h.tree, {}, 'a-two-contract').dir;
  assert.deepEqual(['app/s/page.txt', 'media/film.txt', 'src/a.ts'].map((file) => holds(plain, file)), [false, true, true], 'without the key as sparse as before');
  assert.equal(git(dir, ['status', '--porcelain']), '');
});

test('worktree.review_without is a list of globs, refused as BAD_CONFIG otherwise against the file that holds it, and a --config file inherits it', () => {
  const h = deltas({ reviewed: [] });
  const file = path.join(h.f.root, '.specs-inferno/config.yaml');
  const own = path.join(h.f.root, '.specs-inferno/config.other.yaml');
  const base = fs.readFileSync(file, 'utf8');
  writeFile(own, base);
  for (const value of ['media/**', '[]', '[""]', '{ a: b }']) {
    writeFile(file, `${base}worktree:\n  review_without: ${value}\n`);
    for (const selected of [undefined, own]) {
      assert.throws(() => lib.readConfig(h.f.root, selected), (error) => error.code === 'BAD_CONFIG' &&
        error.message === `worktree.review_without in ${file} must be a list of path globs, each one not empty: "review_without: ["media/**"]" under worktree:.`.replaceAll('["media/**"]"', '[\\"media/**\\"]"'), value);
    }
  }
  writeFile(file, `${base}worktree:\n  review_without: ["media/**"]\n`);
  assert.deepEqual(lib.readConfig(h.f.root, own).worktree.review_without, ['media/**']);
});
