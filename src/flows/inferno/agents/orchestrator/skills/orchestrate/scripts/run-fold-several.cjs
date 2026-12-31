'use strict';

/**
 * How `foldReader` (run-fold.cjs) reads a commit that took in one of several tips of the base that do not hold each other.
 *
 * The merge of a fold or a landing by the run itself stands on the run's own line, where `handFolds` shows a reviewer what
 * a person decided in it. It is read as with one tip, however many tips the base makes of what the run holds later on.
 * A branch beside the run that took the tips in brings them by one merge, and no reader shows the merges of that branch.
 * There the fold's is what git's own merge of the tips writes or leaves in conflict, and an edit is not.
 */

const { spawnSync } = require('child_process');

const lib = require('./run-lib.cjs');
const { asCommit, heldOfBase } = require('./run-landing.cjs');

/** run-fold.cjs, which reads this module too, so it is there only once somebody asks. */
const fold = () => require('./run-fold.cjs');

/**
 * The ranges a step `{ parents, ranges }` of the run's own line is read by, as with one tip, or null where a branch beside
 * the run brought one of several. The step merged a tip itself when that is one of its parents, and with it every tip that
 * one holds: they are one change, read from what stood before the step. A base rewritten since that holds a merge of its
 * own cannot be told from such a branch.
 */
function ownRanges(tree, { parents: [first, ...merged], ranges }) {
  if (!ranges.some(({ several }) => several)) return ranges;
  const others = (entry) => ranges.map(({ tip }) => tip).filter((tip) => tip !== entry);
  const own = ranges.filter(({ tip, merge }) => merged.includes(tip) && (!merge ||
    lib.gitLines(tree, ['rev-list', '--merges', '-n', '1', tip, '--not', ...others(tip)]).length === 0)).map(({ tip }) => tip);
  const under = (tip) => own.some((entry) => lib.git(tree, ['merge-base', '--is-ancestor', tip, entry], { tolerate: true }) !== null);
  const left = ranges.filter(({ tip }) => own.includes(tip) || !under(tip));
  if (left.some(({ several, tip }) => several && !own.includes(tip))) return null;
  return left.length === ranges.length ? ranges : left.flatMap((range) => heldOfBase(tree, range.tip, [first]).map((held) => ({ ...range, held })));
}

/** The entry `[mode, id]` git's merge writes for `file` where `ours` and the change `{ was, is }` both changed it, or null when it leaves that to a person. */
function bothChanged(tree, file, [mode, id], { was, is }) {
  if (![mode, was[0], is[0]].every((entry) => entry.startsWith('100'))) return null;
  const { bytesOf, mergeBytes } = fold();
  const input = mergeBytes(tree, file, bytesOf(tree, id), was[1], is[1]);
  if (input === null) return null;
  return [mode === was[0] ? is[0] : mode, spawnSync('git', ['hash-object', '-w', '--stdin'], { cwd: tree, encoding: 'utf8', input }).stdout.trim()];
}

/** The entry git's merge writes for `file` where the step stands at `ours` and one tip brought `change`, or null where it leaves that to a person. */
function brings(tree, file, ours, change) {
  if (String(ours) === String(change.is)) return ours;
  return String(ours) === String(change.was) ? change.is : bothChanged(tree, file, ours, change);
}

/**
 * `gitsOwn` path by path, for a git that cannot merge two commits on its own. It follows no file either side moved. A tip
 * `heldOfBase` reads from several starts brought what it changed from every one of them: the step's first parent holds them
 * all, so an older start alone names what an earlier fold brought. Where one of them leaves no conflict there is none.
 */
function byPath(tree, { changes, ranges }) {
  const brought = new Map();
  for (const { held, tip } of ranges) brought.set(tip, [...(brought.get(tip) || []), fold().changesOf(tree, held, tip)]);
  return (file) => {
    const { was, is } = changes.get(file);
    let ours = was;
    for (const starts of brought.values()) {
      const changed = starts.map((range) => range.get(file));
      if (!changed.every(Boolean)) continue;
      ours = changed.map((change) => brings(tree, file, ours, change)).find(Boolean) || null;
      if (ours === null) return true;
    }
    return String(ours) === String(is);
  };
}

/**
 * Whether git's own merge of the tips of `ranges` into the first parent of a step, one after the other, left a path the step
 * changed as the step holds it, or in conflict, as a function of the path. Any other path somebody edited.
 */
function gitsOwn(tree, step) {
  const { autoMerge, changesOf } = fold();
  const conflicted = new Set();
  let [ours] = step.parents;
  for (const tip of new Set(step.ranges.map((range) => range.tip))) {
    const merge = autoMerge(tree, ours, tip);
    if (!merge) return byPath(tree, step);
    for (const file of merge.conflicted) conflicted.add(file);
    ours = asCommit(tree, merge.merged, [ours, tip]);
  }
  const edited = changesOf(tree, ours, step.commit);
  return (file) => conflicted.has(file) || !edited.has(file);
}

module.exports = { gitsOwn, ownRanges };
