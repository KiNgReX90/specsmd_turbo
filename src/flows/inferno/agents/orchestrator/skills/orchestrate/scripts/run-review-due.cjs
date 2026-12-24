'use strict';

/**
 * Whether a record that is about to start as its own process may have a mutant to run. `review
 * --detach` asks it, so a tree that a check reads refuses the call itself and not a job somebody
 * has to wait for first. It reads the entries and places none: the batch decides what runs, and is
 * held to the same rule (run-mutant-runs.cjs). A ledger or a file that cannot be read has no mutant
 * here; the job reads the same and says what is wrong with it.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { reviewPath } = require('./run-review-file.cjs');
const { owedProposals } = require('./run-mutant-coverage.cjs');
const { previousEntries } = require('./run-mutant-runs.cjs');

/** An entry still to run: a proposal that never ran, or one whose test stayed green. */
const due = (entry) => Boolean(entry) && entry.find !== undefined && (entry.caught === undefined || entry.caught === 'no');

/** The mutants the review file at `rel` holds in the tree, as its reviewer wrote them. */
function writtenMutants(tree, rel) {
  const doc = lib.parseYaml(fs.readFileSync(path.join(tree, rel), 'utf8'));
  return doc && Array.isArray(doc.mutants) ? doc.mutants : [];
}

const isPending = (tree, rel) => fs.existsSync(path.join(tree, rel)) && lib.gitLines(tree, ['status', '--porcelain', '--', rel]).length > 0;

function mutantsDue(tree, options) {
  try {
    if (options.item) {
      const intent = lib.readLedger(tree).intents.find((entry) => (!options.intent || entry.id === options.intent) && entry.items.some((item) => item.id === options.item));
      const rel = intent && reviewPath(intent.id, options.item);
      return Boolean(rel) && isPending(tree, rel) && [...writtenMutants(tree, rel), ...previousEntries(tree, rel)].some(due);
    }
    // Required here, not at the top: run-intent-owed loads run-intents, which loads run-frontier and run-review.
    const owed = require('./run-intent-owed.cjs');
    const intent = owed.intentFor(tree, options);
    const rel = owed.intentReviewPath(tree, intent);
    if (!options.rerun && !isPending(tree, rel)) return false;
    return [...writtenMutants(tree, rel), ...previousEntries(tree, rel), ...owedProposals(tree, intent, owed.intentItems(tree, intent)).map(({ entry }) => entry)].some(due);
  } catch (error) {
    // A refusal and a failed read carry a code; a defect of this file carries none.
    if (error.code) return false;
    throw error;
  }
}

module.exports = { mutantsDue };
