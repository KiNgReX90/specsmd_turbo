'use strict';

/**
 * Where the real-app prove of an item walks.
 *
 * verify-item walks the whole item before its commit in the intent tree, where the files it judges are.
 * Its clean record owes the prove once more over the corrected commit, and by then a sibling's or the
 * next builder's half-made files are in that tree: the walk built them in, and it waited hours for them to
 * go. So the prove of an item whose every file is committed walks HEAD in the tree its commits are proven
 * in (run-proof-tree.cjs), as its working folder and its INFERNO_TREE. Its checks before the prove run in the
 * intent tree as before.
 *
 * That tree is taken before the first check, so a walk that has to wait for what works there says so at
 * the call and not after the checks, and an edit in the intent tree during the walk voids nothing of it.
 */

const lib = require('./run-lib.cjs');
const { afterRecovery } = require('./run-mutate.cjs');
const { dirtyFiles } = require('./run-dirt.cjs');
const { movedPaths, readTree } = require('./run-tree-read.cjs');
const { rewritesOf } = require('./run-config-gates.cjs');
const { apart, install, leave, refusePaths, stand } = require('./run-proof-tree.cjs');
const { foldAhead } = require('./run-prove-fold.cjs');
const { journeysOf, proving } = require('./run-real-app-prove.cjs');

/**
 * Take the proof tree for the prove of `items`, the item under review or its batch, or return null where it
 * walks in `tree` or not at all: under --no-prove, over no journey of `files`, with an own file uncommitted,
 * beside a fold that comes first, and on the primary checkout. `owns(file)` says which are the items' own.
 *
 * `head` is the commit it walks, `out` what taking the tree did, `ready()` installs it, and `written()`
 * names the items' own paths something wrote there while `ready` was done.
 */
function proveTree(tree, config, { selected, items, files, owns, base, cheap }) {
  const host = cheap ? null : proving(config);
  if (!host || !apart(tree) || journeysOf(tree, files, host.globs).length === 0) return null;
  if (dirtyFiles(tree).some(owns) || foldAhead(tree, base, files)) return null;
  const head = lib.git(tree, ['rev-parse', 'HEAD']);
  const { dir, out } = stand(tree, 'verify-item', { head, selected, config, items });
  let before = null;
  try {
    refusePaths(tree, dir, config, [host.command]);
  } catch (error) {
    if (error instanceof lib.RunError) error.message = afterRecovery(out, error.message);
    throw error;
  }
  return {
    head, dir, out,
    ready() {
      install(dir, config);
      before = readTree(dir);
    },
    written: () => (before ? movedPaths(before, readTree(dir), owns, rewritesOf(config, host.command)) : []),
  };
}

/** Let the proof tree go, on every exit of a verify-item. */
const leaveProve = (tree) => leave(tree, 'verify-item');

module.exports = { leaveProve, proveTree };
