'use strict';

/**
 * The copy a reviewer reads, breaks and runs in.
 *
 * The checks of the commit under review may be running on the intent tree, so a reviewer that breaks
 * a line there by hand voids them, and a rule in its text that asked it to make a copy first left the
 * making to it, and a copy that failed broke the live tree instead. So the step that prints a
 * reviewer's dispatch makes the copy: a detached worktree at HEAD, the end of every range a dispatch
 * prints, beside the intent tree and so on its filesystem, with the host's `worktree.bootstrap` run
 * in it. The dispatch names it under `copy`, and the intent tree in its `write` line alone.
 *
 * The path is fixed per item and lens, or for the intent review, so a dispatch printed again takes
 * the copy it made, puts it back to HEAD and pays the bootstrap once. The record removes the copies
 * of what it recorded, and so do ship and teardown for every one the tree still has. A copy that
 * could not be made, or whose bootstrap failed, stops no review: its line says so.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { bootstrap, worktreeEntries } = require('./run-worktrees.cjs');

const real = (dir) => {
  try {
    return fs.realpathSync(dir);
  } catch (error) {
    return path.resolve(dir);
  }
};

/** Where every copy of `tree` starts its name. */
const stem = (tree) => `${real(tree)}-review-`;

/** The copy of `tree` for `name`, an item and its lens or the intent. */
const copyPath = (tree, name) => `${stem(tree)}${name}`;

const isCopy = (tree, dir) => worktreeEntries(tree).some((entry) => !entry.branch && real(entry.path) === real(dir));

/** A detached worktree at `dir` on HEAD of `tree`, as committed: a new one, or the one there put back. */
function place(tree, dir) {
  const head = lib.git(tree, ['rev-parse', 'HEAD']);
  if (fs.existsSync(dir) && isCopy(tree, dir)) {
    // What its last reviewer broke or left goes; what git ignores, as an install, stays.
    lib.git(dir, ['reset', '-q', '--hard']);
    lib.git(dir, ['clean', '-fdq']);
    lib.git(dir, ['checkout', '-q', '--detach', head]);
    return;
  }
  if (fs.existsSync(dir)) throw new lib.RunError(`${dir} exists and is no copy of this tree`, 'PATH_TAKEN');
  lib.git(tree, ['worktree', 'prune']);
  lib.git(tree, ['worktree', 'add', '-q', '--detach', dir, head]);
}

/**
 * The copy for `name`, made or put back, and its bootstrap: `{ dir, line }`, `line` the dispatch's.
 * `dir` is null when there is none, and the line then says how to make one.
 */
function reviewerCopy(tree, config, name) {
  const dir = copyPath(tree, name);
  try {
    place(tree, dir);
  } catch (error) {
    if (!(error instanceof lib.RunError)) throw error;
    return { dir: null, line: `  copy none: ${error.message}. Read here, and break and run nothing in this tree: make a detached worktree beside it for that` };
  }
  const commands = (config.worktree && config.worktree.bootstrap) || [];
  const done = bootstrap(dir, `review-${name}`, commands, { root: lib.primaryRoot(tree) });
  const failed = done.ok ? '' : `, though its worktree.bootstrap ${done.log ? `failed -> ${done.log}` : `left ${done.dirty.slice(0, 5).join(', ')} changed`}`;
  return { dir, line: `  copy ${dir}: read, break and run in this folder alone${failed}; the tree in the write line takes your review file and nothing else` };
}

/** Remove the copies of `tree` for `names`, or every one without them. Returns a line for each that would not go. */
function removeCopies(tree, names = null) {
  const wanted = (dir) => (names ? names.some((name) => real(dir) === copyPath(tree, name)) : real(dir).startsWith(stem(tree)));
  return worktreeEntries(tree).filter((entry) => !entry.branch && wanted(entry.path)).flatMap((entry) => (
    lib.git(tree, ['worktree', 'remove', '--force', entry.path], { tolerate: true }) === null
      ? [`left the reviewer's copy ${entry.path}: remove it with git worktree remove --force ${entry.path}`] : []));
}

module.exports = { copyPath, removeCopies, reviewerCopy };
