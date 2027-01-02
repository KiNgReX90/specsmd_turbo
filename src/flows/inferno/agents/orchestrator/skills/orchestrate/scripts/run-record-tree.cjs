'use strict';

/**
 * Where an item's record runs the mutants of its review: in the tree the item's commit is proven in
 * (run-proof-tree.cjs), and not in the tree the next builder edits. Planted there, a mutant met that
 * builder's uncommitted file, so none ran and every proposal went to the intent review, and a verify-item
 * of a sibling had to wait for the batch and for the host's line before it. Here both go on side by side.
 *
 * The review's own files stay in the intent tree: the record reads them there, writes them and commits
 * them. The mutants are placed and run on the item's commit, and the checks a carried catch rests on run
 * there too. A record with nothing to run reads the intent tree and leaves the other one alone, so it goes
 * on beside an integrate, unless a file it reads is being edited there.
 *
 * The tree goes to HEAD, but for a record that took its turn behind another and got that one's session of
 * the host (run-record-turn.cjs). The session holds a copy of the commit it was opened on, so a commit of
 * a third item meanwhile would end it and cost a second wait in the host's line. While the item's files
 * and its review are at that commit what they are at HEAD, the tree stays there and the session serves.
 *
 * The runs a closed set still owes (run-owed-turn.cjs) go there the same way (`besideTree`), with no review file to read.
 */

const lib = require('./run-lib.cjs');
const { afterRecovery } = require('./run-mutate.cjs');
const { dirtyFiles } = require('./run-dirt.cjs');
const { proofTree } = require('./run-state-dir.cjs');
const { leftTo } = require('./run-record-turn.cjs');
const { itemMutants } = require('./run-review-mutants.cjs');
const { previousEntries } = require('./run-mutant-runs.cjs');
const { entriesOf, runsAny } = require('./run-review-due.cjs');

/** Whether the record of `context` has something to run, or reads a file somebody edits in the intent tree. */
function needsTree(tree, { intent, item, rel }) {
  if (runsAny(tree, intent.id, item.id)) return true;
  const named = new Set(entriesOf(tree, rel).map((entry) => entry.file));
  return named.size > 0 && dirtyFiles(tree).some((file) => named.has(file));
}

/** The commit the mutants run on: HEAD, or the one the session handed to this process copied while it holds `files`, what this record reads, and what `reads` says it does. */
function commitFor(tree, files, reads) {
  const left = leftTo(proofTree(tree));
  if (left) {
    const moved = lib.gitLines(tree, ['diff', '--name-only', '--no-renames', left.head, 'HEAD'], { tolerate: true });
    if (!moved.some((file) => files.includes(file) || reads(file))) return left.head;
  }
  return lib.git(tree, ['rev-parse', 'HEAD']);
}

/** Every command of `config` a batch runs around a mutant's own test. */
function hostCommands({ mutate = {} }) {
  const { open, send, run, close } = mutate.session || {};
  return [mutate.run, open, send, run, close, ...(mutate.sealed || []).map((entry) => entry.reseal)];
}

/**
 * `run` in the tree the commit of `tree` is proven in, stood at the one that holds `files` (`commitFor`), and what its move and then
 * `run` print. `run` takes that tree and its `config`, `configFile`, `ready`, which installs it before the first command, and `back`,
 * which undoes there what a command left. Of what runs there, `commands` and the host's own, none may name the intent tree by its path.
 * Without such a tree it runs in `tree` itself, where others write too, so there is no `back`.
 */
async function besideTree(tree, { item, config, configFile, files, reads, commands }, run) {
  // Required here, not at the top: run-proof-tree loads run-worktrees, which loads run-intents and so run-review.
  const { apart, install, leave, refusePaths, stand } = require('./run-proof-tree.cjs');
  if (!apart(tree)) return run(tree, { config, configFile, ready: () => {} });
  let before = [];
  try {
    const { dir, selected, out, back } = stand(tree, 'record', { head: commitFor(tree, files, reads), selected: configFile, config, items: [item.id] });
    before = out;
    const own = lib.readConfig(dir, selected);
    refusePaths(tree, dir, own, [...hostCommands(own), ...commands]);
    return [...out, ...await run(dir, { config: own, configFile: selected, ready: () => install(dir, own), back })];
  } catch (error) {
    if (error instanceof lib.RunError) error.message = afterRecovery(before, error.message);
    throw error;
  } finally {
    leave(tree, 'record');
  }
}

/** Run the mutants of an item's review where its commit is proven, and write what they said into its file. Returns the lines to print. */
async function recordMutants(tree, context) {
  if (proofTree(tree) === tree || !needsTree(tree, context)) return itemMutants(tree, context);
  const { rel, qualityRel, breakerRel } = context;
  // What the last record left is carried with the path taken out (run-tree-path.cjs): the reviewer of this round never wrote it.
  const recorded = new Set(previousEntries(tree, rel).map((entry) => entry.test));
  const entries = entriesOf(tree, rel);
  return besideTree(tree, {
    ...context, files: [rel, qualityRel, breakerRel, ...entries.map((entry) => entry.file)],
    commands: entries.map((entry) => entry.test).filter((command) => !recorded.has(command)),
  }, (dir, at) => itemMutants(dir, { ...context, ...at, home: tree }));
}

module.exports = { besideTree, recordMutants };
