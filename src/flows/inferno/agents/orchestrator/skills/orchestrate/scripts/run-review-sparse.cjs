'use strict';

/**
 * The tracked folders a review's copy is checked out without: `worktree.review_without`, a list of globs.
 *
 * A repository may track folders no review of its code opens, such as films or mockups, and each copy of a
 * tree (run-review-copy.cjs) writes them once more. With the key a copy leaves them out. Its `copy` line
 * names them and how to read a file of one, since git still holds it. A glob that reaches a file the
 * dispatch reads is left aside for that copy, so nothing under review is ever missing there. The ledger
 * always stands, which holds the spec and the brief. The tree a commit is proven in is made elsewhere
 * (run-side-tree.cjs) and holds every file, since its checks read every scope.
 *
 * `git sparse-checkout` would do it, but it writes `extensions.worktreeConfig` into the config every
 * worktree shares and moves settings of the primary checkout into a file of its own. So the patterns go
 * into the copy's own git dir and the git calls that check it out carry the setting themselves (`-c`),
 * which writes no config at all. What they leave is a mark per file in the copy's own index, which git
 * reads as nothing changed, and which a plain checkout there keeps.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { reviewExplain, reviewWithout } = require('./run-config-gates.cjs');

/** The setting, carried by each call that checks a copy out. The patterns are gitignore's, as the flow's globs are, and no cone. */
const CARRIED = ['-c', 'core.sparseCheckout=true', '-c', 'core.sparseCheckoutCone=false'];

/** The path `file`, the folder it may be, and every folder above it: git leaves out all that is in a folder a pattern names. */
const withAbove = (file) => [`${file}/`, ...file.split('/').map((_, at, parts) => parts.slice(0, at + 1).join('/'))];

/** The globs of the config a copy goes without whose reader reads the paths `read`. */
const leftOut = (config, read) => reviewWithout(config).map((glob) => glob.trim())
  .filter((glob) => !read.flatMap(withAbove).some((one) => lib.matchesAny(one, [glob])));

/**
 * The files outside the ledger a review of `paths` from `from` to HEAD reads: those and each changed one that lies
 * under one of them, or every changed one without paths, and the host's writing rules (run-review-explain.cjs).
 */
function readBy(tree, config, from, paths = null) {
  const changed = lib.gitLines(tree, ['diff', '--name-only', '--no-renames', from, 'HEAD'], { tolerate: true });
  const { rules } = reviewExplain(config) || {};
  return [
    ...(paths ? [...paths, ...changed.filter((file) => lib.ownedBy(file, paths))] : changed),
    ...(rules ? [rules] : []),
  ];
}

/** A glob of the flow as a gitignore pattern: a bracket is no class in it, and a slash anywhere ties it to the root. */
function patternOf(glob) {
  const { source, anchored } = lib.readGlob(glob);
  return `${anchored ? '/' : ''}${source.replace(/[\\[]/g, '\\$&')}`;
}

/** The files git holds in `tree` that a copy without `globs` does not get, by the patterns its checkout goes by. What an install puts in such a folder is in a copy too, so it is none of them. */
const filesWithout = (tree, globs) => (globs.length === 0 ? []
  : lib.git(tree, ['ls-files', '-z', '-c', '-i', ...globs.flatMap((glob) => ['-x', patternOf(glob)])]).split('\0').filter((file) => file && !file.startsWith(`${lib.SPECS_DIR}/`)));

/** What `tree` itself checks out: everything, or the patterns of a tree its host made sparse. */
function ownPatterns(tree) {
  if (lib.git(tree, ['config', '--bool', 'core.sparseCheckout'], { tolerate: true }) !== 'true') return '/*';
  const file = path.resolve(tree, lib.git(tree, ['rev-parse', '--git-path', 'info/sparse-checkout']));
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim() : '/*';
}

/**
 * The flags under which git checks out `dir`, a copy of `tree`, without what `globs` name, their patterns
 * written into its own git dir; none for a copy that holds every file and always did (`past`, what it went without before).
 */
function sparseFlags(tree, dir, globs, past = []) {
  if (globs.length === 0 && past.length === 0) return [];
  const file = path.resolve(dir, lib.git(dir, ['rev-parse', '--git-path', 'info/sparse-checkout']));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${[ownPatterns(tree), ...globs.map((glob) => `!${patternOf(glob)}`), `/${lib.SPECS_DIR}/**`].join('\n')}\n`);
  return CARRIED;
}

/** What the `copy` line says of the folders the copy goes without, or nothing. */
const withoutWords = (globs) => (globs.length > 0
  ? `; it holds no file of ${globs.join(', ')} (worktree.review_without): read one with git show HEAD:<path>` : '');

module.exports = { filesWithout, leftOut, readBy, sparseFlags, withoutWords };
