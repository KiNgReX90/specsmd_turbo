'use strict';

/**
 * The tree a commit is proven in: `<tree>.proof`, detached beside an intent's own worktree (run-side-tree.cjs).
 *
 * The steps that prove an item ran in the tree the next builder edits. An uncommitted file there refused
 * them, a write there while a check ran voided its green, and so no item could start before the one it
 * waits on had landed. Here they run on the commit alone, which is what lands: nothing but their own
 * checks writes in this tree. Its greens carry the key the intent tree's commit has, so a landing reads them.
 *
 * The first step that needs the tree makes it and says so, a run that was in flight before there were such
 * trees included, and each one after it finds it at the same path, installed and warm. It stands at one
 * commit at a time, so a step marks it before it moves it and waits for the one that works there
 * (`refuseStanding`, run-busy.cjs). A mutant a killed record left there is put back first. Ship and teardown remove it.
 *
 * The primary checkout has none, nor has a host without a `worktree.bootstrap` list (`proofTree`,
 * run-state-dir.cjs): there each step works in place, as it did.
 */

const fs = require('fs');

const lib = require('./run-lib.cjs');
const busy = require('./run-busy.cjs');
const { apart, proofTree } = require('./run-state-dir.cjs');
const { recoverInterrupted } = require('./run-mutate.cjs');
const { bootstrapSide, copyConfig, make, move } = require('./run-side-tree.cjs');
const { refuseSpelled } = require('./run-tree-path.cjs');

/** What the step that made the tree says of it, once. */
const madeLine = (dir, config) => `made ${dir}: from now on what proves a commit of this tree runs there, beside any edit here; ` +
  (((config.worktree && config.worktree.bootstrap) || []).length > 0 ? 'worktree.bootstrap installs it before the first check'
    : 'worktree.bootstrap is empty, so nothing is installed there');

/**
 * Stand the proof tree of `tree` at `head` for `step`, marked as in use until `leave`. `selected` is the
 * config the call named. Returns its `dir`, `selected` as that tree has it, `out`, what it did first, and `back`, which
 * stands it there again over what a command of that step left: nobody else writes in it.
 */
function stand(tree, step, { head, selected, config, items = [] }) {
  const dir = proofTree(tree);
  const made = make(tree, dir, head);
  if (!made) busy.refuseStanding(dir);
  busy.begin(dir, step, { items });
  // Once more behind the mark: of two steps that looked at the same moment each sees the other here.
  busy.refuseStanding(dir);
  const out = made ? [madeLine(dir, config)] : recoverInterrupted(dir);
  const go = () => {
    move(dir, head);
    return copyConfig(tree, dir, selected);
  };
  const back = () => {
    lib.git(dir, ['checkout', '-qf', 'HEAD']);
    go();
  };
  return { dir, selected: go(), out, back };
}

/** Make the proof tree of `tree` when it is not there yet, for a job that is about to be filed as working in it. Returns the line that says so. */
function ensure(tree, config) {
  const dir = proofTree(tree);
  return make(tree, dir, lib.git(tree, ['rev-parse', 'HEAD'])) ? [madeLine(dir, config)] : [];
}

/** Refuse each of `commands` that names the intent tree's own path, before any of them runs. */
function refusePaths(tree, dir, config, commands) {
  const { open, run, close } = (config.verification && config.verification.session) || {};
  refuseSpelled(tree, dir, [...commands, open, run, close, ...((config.worktree && config.worktree.bootstrap) || [])]);
}

/** Take this process's mark of `step` out of the proof tree, on every exit of the step. */
function leave(tree, step) {
  const dir = proofTree(tree);
  if (dir !== tree && fs.existsSync(dir)) busy.end(dir, step);
}

module.exports = { apart, ensure, install: bootstrapSide, leave, refusePaths, stand };
