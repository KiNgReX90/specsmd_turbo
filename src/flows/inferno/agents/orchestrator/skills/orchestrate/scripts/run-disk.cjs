'use strict';

/**
 * What the disk a reviewer's copy lands on has free, and how much room a copy takes.
 *
 * A copy is as large as the last one of its tree, with what the host's bootstrap installed in it. That is counted file by file,
 * about a second for 100,000 files, once per HEAD of a tree and right after the bootstrap that wrote them, which takes far
 * longer. What free space did meanwhile would tell it sooner, and another session on the machine writes beside it. The
 * repository keeps the sizes in a note of its own, since the copies go with their records. An intent tree is counted in the
 * same way when it is made, before anything is built in it, so its first copy has a size to go by too.
 *
 * A tree of before this note goes by the last copy or tree the repository counted, else by a copy that stands, else by the files
 * git holds in it. Its whole folder would count what its builds left there, which no copy gets, and could refuse every
 * review of a host for good. Without what the host installs the first print may take some of the reserve, and the next one knows.
 *
 * Counted is the room a second one would take: a file with its links elsewhere, as a package store gives, takes none, and
 * neither does a folder on another filesystem. A tree holds the folders its copies go without (`worktree.review_without`), so a
 * count of one leaves those out. A copy whose reader reads in such a folder has it after all, and takes that much of the reserve.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { atomicWrite } = require('./state-store.cjs');
const { filesWithout } = require('./run-review-sparse.cjs');
const { real } = require('./run-state-dir.cjs');

/** The note in the git dir every worktree of the repository shares: `{ tree, head, size }` per tree, the last made first. */
const SIZES = 'inferno-review-sizes.json';

/** The bytes free for this user on the disk `dir` stands on, or null where the filesystem does not say. */
function freeOn(dir) {
  try {
    const { bavail, blocks, bsize } = fs.statfsSync(dir);
    return blocks > 0 ? bavail * bsize : null;
  } catch (error) {
    return null;
  }
}

/** What `act` gives, or null for a file that went while this looks. */
function seen(act) {
  try {
    return act();
  } catch (error) {
    return null;
  }
}

/** The bytes `stat` takes on disk. A file is never more than it holds: XFS keeps blocks ready behind one just written, and takes them back. */
const taken = (stat) => (stat.isFile() ? Math.min(stat.blocks * 512, Math.ceil(stat.size / 4096) * 4096) : stat.blocks * 512);

/** The bytes on disk of all that stands in the worktree `root`, without what git keeps there and the files of it a copy goes without, `globs`. */
function sizeOf(root, globs = []) {
  const { dev } = fs.lstatSync(root);
  const without = new Set(filesWithout(root, globs).map((file) => path.join(root, file)));
  const links = new Map();
  let bytes = 0;
  for (const todo = [root]; todo.length > 0;) {
    const dir = todo.pop();
    for (const name of seen(() => fs.readdirSync(dir)) || []) {
      const file = path.join(dir, name);
      const stat = (dir === root && name === '.git') || without.has(file) ? null : seen(() => fs.lstatSync(file));
      if (!stat || stat.dev !== dev) continue;
      if (stat.isDirectory()) todo.push(file);
      if (stat.isDirectory() || stat.nlink < 2) bytes += taken(stat);
      else links.set(stat.ino, { stat, here: ((links.get(stat.ino) || {}).here || 0) + 1 });
    }
  }
  for (const { stat, here } of links.values()) bytes += here >= stat.nlink ? taken(stat) : 0;
  return bytes;
}

/** The bytes of the files git holds in `tree` for a copy without `globs`, as they stand there. */
function heldSize(tree, globs) {
  const without = new Set(filesWithout(tree, globs));
  return lib.git(tree, ['ls-files', '-z']).split('\0').filter((file) => file && !without.has(file))
    .reduce((sum, file) => sum + (seen(() => taken(fs.lstatSync(path.join(tree, file)))) || 0), 0);
}

const sizesFile = (tree) => path.join(path.resolve(tree, lib.git(tree, ['rev-parse', '--git-common-dir'])), SIZES);
const sizesIn = (file) => {
  const sizes = seen(() => JSON.parse(fs.readFileSync(file, 'utf8')));
  return Array.isArray(sizes) ? sizes : [];
};

/** Count `dir`, a copy of `tree` or the tree itself, made whole a moment ago, unless one was at the same commit: they are alike. A tree is counted without `globs`. */
function noteSize(tree, dir, globs = []) {
  const [file, own, head] = [sizesFile(tree), real(tree), lib.git(dir, ['rev-parse', 'HEAD'])];
  const sizes = sizesIn(file);
  if (sizes.some((one) => one.tree === own && one.head === head)) return;
  atomicWrite(file, `${JSON.stringify([{ tree: own, head, size: sizeOf(dir, globs) }, ...sizes.filter((one) => one.tree !== own && fs.existsSync(one.tree))])}\n`);
}

/** The bytes one more copy of `tree` takes, which goes without `globs`. `stands` is a whole copy of the repository that stands, or null. */
function copySize(tree, stands = null, globs = []) {
  const sizes = sizesIn(sizesFile(tree));
  const last = sizes.find((one) => one.tree === real(tree)) || sizes[0];
  if (last) return last.size;
  return stands ? sizeOf(stands) : heldSize(tree, globs);
}

module.exports = { copySize, freeOn, noteSize, sizeOf };
