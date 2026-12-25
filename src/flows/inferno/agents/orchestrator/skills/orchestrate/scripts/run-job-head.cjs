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
 */

const lib = require('./run-lib.cjs');

/** The files outside the ledger that differ between `commit` and HEAD, or null when this clone does not hold the commit. */
function movedSince(tree, commit) {
  const files = lib.git(tree, ['diff', '-z', '--name-only', '--no-renames', commit, 'HEAD', '--', '.', `:(exclude)${lib.SPECS_DIR}`], { tolerate: true });
  return files === null ? null : files.split('\0').filter(Boolean);
}

/** Whether `moved` touches no item of a verify-item job, or each it touches has a proof of HEAD all the same. */
function proven(tree, job, moved, options) {
  // Required here, not at the top: run-item-proof loads the runner's steps, and this module is loaded by one.
  const { itemOwns, proofAtHead } = require('./run-item-proof.cjs');
  try {
    const { intents } = lib.readLedger(tree);
    return job.items.every((id) => {
      const intent = intents.find((entry) => (!options.intent || entry.id === options.intent) && entry.items.some((item) => item.id === id));
      return Boolean(intent) && (!moved.some((file) => lib.ownedBy(file, itemOwns(tree, intent.id, id), tree)) ||
        proofAtHead(tree, intent.id, id, lib.readConfig(tree, options.config)).state === 'current');
    });
  } catch (error) {
    // The run's result is what the wait is for: a ledger or a spec that does not read now only leaves the line in.
    if (!error.code) throw error;
    return false;
  }
}

/** The flags a start on HEAD leaves out: they answer for a red on the code the run read. */
const OF_THAT_CODE = ['--cause', '--by'];

/**
 * The line that says the ended `job` read another commit than HEAD, as `{ line, behind }`, `behind` the two
 * commits, or null when it read HEAD's code. `start` builds the call that starts it, from its flags.
 */
function otherHead(tree, job, start, options = {}) {
  if (!job.head) return null;
  const moved = movedSince(tree, job.head);
  if (moved && (moved.length === 0 || (job.step === 'verify-item' && proven(tree, job, moved, options)))) return null;
  const head = lib.git(tree, ['rev-parse', 'HEAD']);
  return {
    behind: { read: job.head, head },
    line: `this run read ${job.head.slice(0, 7)}, and HEAD is ${head.slice(0, 7)} now, with other code, which it says nothing of. ` +
      `To check HEAD: ${start((job.own || []).filter(([flag]) => !OF_THAT_CODE.includes(flag)))}`,
  };
}

module.exports = { otherHead };
