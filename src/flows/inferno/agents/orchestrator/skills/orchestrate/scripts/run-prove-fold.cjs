'use strict';

/**
 * What a fold of the base means for a verify-item, which never folds itself, and an open one for the
 * ledger commit of an integrate.
 *
 * A fold nobody finished leaves bytes in the tree no commit holds, its conflict marks among them, so
 * verify-item reads nothing over one (`refuseOpenFold`). git commits no single file over one either, so
 * an integrate that finds one opened beside its checks completes nothing. A fold still to come moves the tree an item
 * lands on: a real-app prove of an hour that walks before it counts for nothing when the fold then
 * conflicts or changes what the item changed (run-prove-owed.cjs). So verify-item asks first, with
 * `git merge-tree`, which changes no ref, index or file (`foldAhead`).
 */

const lib = require('./run-lib.cjs');
const { autoMerge } = require('./run-fold.cjs');
const { mergeState, wayOut } = require('./run-dirt.cjs');

/** The paths a line names before it counts the rest. */
const SHOWN = 10;
const shown = (paths) => `${paths.slice(0, SHOWN).join(', ')}${paths.length > SHOWN ? ` and ${paths.length - SHOWN} more` : ''}`;

const commitOf = (tree, ref) => lib.git(tree, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], { tolerate: true });

/**
 * Refuse a step that reads the tree while a merge stands open in it or a path is unmerged; `again` is
 * the call for once it is resolved, `so` what the open merge means to the step.
 */
function refuseOpenFold(tree, again, so = 'no commit holds what a check would read') {
  const merging = commitOf(tree, 'MERGE_HEAD');
  const unmerged = [...new Set(lib.gitLines(tree, ['-c', 'core.quotePath=false', 'diff', '--name-only', '--diff-filter=U']))];
  if (!merging && unmerged.length === 0) return;
  const state = mergeState(tree);
  throw new lib.RunError(`${merging ? `the fold of ${lib.git(tree, ['rev-parse', '--short', merging])}` : 'a merge'} is ${state === 'ending' ? 'still finishing' : 'open'} in this tree` +
    `${unmerged.length > 0 ? `, unmerged in ${shown(unmerged)}` : ''}, so ${so}: ${wayOut(tree, state) || 'resolve it so both sides\' goals survive, commit it'}, then ${again}`, 'TREE_BUSY');
}

/**
 * What folding the base would do to HEAD, for an item whose diff holds `paths`: the clause that says
 * so and the refs' first that does it, `{ ref, what, conflicts }`, or null when each ref integrate
 * folds is in HEAD already or folds in without a conflict and without a change to one of `paths`. A
 * git too old to answer reads as null: integrate's own fold still stops on a conflict, and its
 * landing still owes a prove after a fold that moved the item.
 */
function foldAhead(tree, base, paths) {
  for (const ref of [base, `origin/${base}`].filter((one) => commitOf(tree, one))) {
    const merge = autoMerge(tree, 'HEAD', ref);
    if (!merge) continue;
    if (merge.conflicted.size > 0) return { ref, conflicts: true, what: `conflicts in ${shown([...merge.conflicted])}` };
    const moved = lib.gitLines(tree, ['--literal-pathspecs', '-c', 'core.quotePath=false', 'diff', '--name-only', '--no-renames', 'HEAD', merge.merged, '--', ...paths]);
    if (moved.length > 0) return { ref, conflicts: false, what: `changes ${shown(moved)} of the item` };
  }
  return null;
}

module.exports = { foldAhead, refuseOpenFold };
