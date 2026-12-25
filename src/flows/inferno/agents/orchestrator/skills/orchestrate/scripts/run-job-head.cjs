'use strict';

/**
 * Whether the run a `--wait` ends with is of the code HEAD holds.
 *
 * `integrate --wait` ends with the last run of the tree, and that may be an older one: the start of the run
 * asked for was refused, or commits came after it. Its verdict is true of the commit it read alone, and
 * printed without that commit it was taken for HEAD's: an older green for a commit no check ran on, an
 * older red sent to a builder who had corrected it. So the wait opens with the commit the run read, the one
 * HEAD is, and the call that starts it on HEAD. A commit that moved the ledger alone changes no code, and an
 * item's landing makes one.
 *
 * A verify-item reads the files of its items, committed or not, beside the commits of other items. Its run is
 * another commit's only when those files moved since and its proof no longer holds HEAD's.
 *
 * The next item may be built and committed while an integrate runs, whose checks read their commit in a tree
 * beside this one (run-proof-tree.cjs). Such a commit is no reason to land its item again, so its result counts
 * from where HEAD stood as it ended, unless a file of an item it lands moved meanwhile. One that lands no item
 * has nothing to tell that commit by, and counts from the one it read.
 *
 * A run that landed the items it names is over: what others commit after it, in a file of those items too, asks
 * for no second landing, which would send reviewers to a landed item. Only a later commit of such an item itself,
 * its correction, is code that green says nothing of.
 */

const lib = require('./run-lib.cjs');

/** The files outside the ledger that differ between `commit` and `end`, or null when this clone does not hold one of them. */
function movedSince(tree, commit, end = 'HEAD') {
  const files = lib.git(tree, ['diff', '-z', '--name-only', '--no-renames', commit, end, '--', '.', `:(exclude)${lib.SPECS_DIR}`], { tolerate: true });
  return files === null ? null : files.split('\0').filter(Boolean);
}

/** Whether `moved` touches no item of `job`, or `holds(intent, id)` for each it touches. */
function spares(tree, job, moved, options, holds) {
  // Required here, not at the top: run-item-proof loads the runner's steps, and this module is loaded by one.
  const { itemOwns } = require('./run-item-proof.cjs');
  try {
    const { intents } = lib.readLedger(tree);
    return job.items.every((id) => {
      const intent = intents.find((entry) => (!options.intent || entry.id === options.intent) && entry.items.some((item) => item.id === id));
      return Boolean(intent) && (!moved.some((file) => lib.ownedBy(file, itemOwns(tree, intent.id, id), tree)) || holds(intent.id, id));
    });
  } catch (error) {
    // The run's result is what the wait is for: a ledger or a spec that does not read now only leaves the line in.
    if (!error.code) throw error;
    return false;
  }
}

/** Whether the last verify-item of an item proved what HEAD holds of it. */
const provenAtHead = (tree, options) => (intentId, id) =>
  require('./run-item-proof.cjs').proofAtHead(tree, intentId, id, lib.readConfig(tree, options.config)).state === 'current';

/** The commit the result of `job` counts from: the one it read, or `end`, where HEAD stood as it ended, while no commit between them touched its items. */
function countsFrom(tree, job, end, options) {
  if (job.items.length === 0) return job.head;
  const beside = movedSince(tree, job.head, end);
  return beside && spares(tree, job, beside, options, () => false) ? end : job.head;
}

/** Whether the ended `job` landed its items, as its `record` says, and none of them changed a file of its own since the commit it read. */
function landed(tree, job, moved, options, { exit }) {
  if (job.step !== 'integrate' || job.items.length === 0 || exit !== 0) return false;
  // Required here, not at the top, as above.
  const { itemOwns } = require('./run-item-proof.cjs');
  const { ownChange } = require('./run-review-answer.cjs');
  return spares(tree, job, moved, options, (intentId, id) => {
    const owns = itemOwns(tree, intentId, id);
    return !ownChange(tree, id, job.head, 'HEAD', moved.filter((file) => lib.ownedBy(file, owns, tree)));
  });
}

/** The flags a start on HEAD leaves out: they answer for a red on the code the run read. */
const OF_THAT_CODE = ['--cause', '--by'];

/**
 * The line that says the ended `job` read another commit than HEAD, as `{ line, behind }`, `behind` the two
 * commits, or null when it read HEAD's code. `start` builds the call that starts it, from its flags. `record` is
 * what it ended with: its `exit`, none for a refusal, and `end`, where HEAD stood then, which a result written
 * before the runner kept it does not say.
 */
function otherHead(tree, job, start, options, record) {
  if (!job.head) return null;
  const moved = movedSince(tree, countsFrom(tree, job, record.end || job.head, options));
  if (moved && (moved.length === 0 || landed(tree, job, moved, options, record) ||
    (job.step === 'verify-item' && spares(tree, job, moved, options, provenAtHead(tree, options))))) return null;
  const head = lib.git(tree, ['rev-parse', 'HEAD']);
  return {
    behind: { read: job.head, head },
    line: `this run read ${job.head.slice(0, 7)}, and HEAD is ${head.slice(0, 7)} now, with other code, which it says nothing of. ` +
      `To check HEAD: ${start((job.own || []).filter(([flag]) => !OF_THAT_CODE.includes(flag)))}`,
  };
}

module.exports = { otherHead };
