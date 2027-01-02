'use strict';

/**
 * Whether a record that is about to start as its own process may have a mutant to run. `review
 * --detach` asks it, so a tree that a check reads refuses the call itself and not a job somebody
 * has to wait for first. Of the entries it reads it places only the caught ones, since one whose find
 * strayed from the line it ran on, or whose test changed since, runs again: the batch decides what runs, and is held to the same
 * rule (run-mutant-runs.cjs). A ledger or a file that cannot be read has no mutant
 * here; the job reads the same and says what is wrong with it. A job of `--run-owed` runs the open lines of its item and no mutant.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { reviewPath } = require('./run-review-file.cjs');
const { owedProposals, placed } = require('./run-mutant-coverage.cjs');
const { previousEntries } = require('./run-mutant-runs.cjs');
const { intentPlaces } = require('./run-mutant-strayed.cjs');
const { openRuns } = require('./run-owed-runs.cjs');
const { proofTree } = require('./run-state-dir.cjs');

/** An entry still to run: a proposal that never ran, or one whose test stayed green. */
const due = (entry) => Boolean(entry) && entry.find !== undefined && (entry.caught === undefined || entry.caught === 'no');

/** Whether a caught entry stands, by `where`, on a line its run never read, or its test changed since. */
const strayed = (where) => (entry) => entry.caught === 'yes' && Boolean(where(entry).strayed);

/** The mutants the review file at `rel` holds in the tree, as its reviewer wrote them. */
function writtenMutants(tree, rel) {
  const doc = lib.parseYaml(fs.readFileSync(path.join(tree, rel), 'utf8'));
  return doc && Array.isArray(doc.mutants) ? doc.mutants : [];
}

/** The entries of a review file and the pins beside them, as its reviewer wrote them and as the last record left them. */
function entriesOf(tree, rel) {
  const doc = lib.parseYaml(fs.readFileSync(path.join(tree, rel), 'utf8'));
  const listed = (key) => (doc && Array.isArray(doc[key]) ? doc[key] : []);
  return [...listed('mutants'), ...listed('pins'), ...previousEntries(tree, rel)].filter((entry) => entry && typeof entry.file === 'string');
}

/** Where the entries of an item's review stand (run-mutant-coverage.cjs `placed`). */
const itemPlaces = (tree, intentId, itemId) => placed(tree, intentId, itemId, lib.readItemSpec(tree, intentId, itemId));

/**
 * Whether an item's record runs anything in the tree its commit is proven in (run-record-tree.cjs): an entry its
 * reviewer wrote, one still to run, one that strayed, or a check a carried catch rests on (run-mutant-checks.cjs).
 */
function runsAny(tree, intentId, itemId) {
  const rel = reviewPath(intentId, itemId);
  const last = previousEntries(tree, rel);
  return writtenMutants(tree, rel).length > 0 || last.some((entry) => due(entry) || (entry.check === 'true' && entry.caught === 'yes')) ||
    last.some(strayed(itemPlaces(tree, intentId, itemId)));
}

/**
 * Whether the record of the item breaks a line for an entry that `takes` holds for: one its reviewer wrote, or one of the last
 * record that runs again. A caught check that stands is read again by itself (run-mutant-checks.cjs), so it is none. One that runs
 * what the item `owes` breaks the line of each of those instead.
 */
function runsOne(tree, intent, itemId, takes, owes = false) {
  const intentId = intent.id;
  if (owes) return openRuns(tree, intent, { id: itemId }).some(({ entry }) => takes(entry));
  const rel = reviewPath(intentId, itemId);
  if (writtenMutants(tree, rel).some(takes)) return true;
  const last = previousEntries(tree, rel).filter(takes);
  return last.some(due) || last.some(strayed(itemPlaces(tree, intentId, itemId)));
}

const isPending = (tree, rel) => fs.existsSync(path.join(tree, rel)) && lib.gitLines(tree, ['status', '--porcelain', '--', rel]).length > 0;

function mutantsDue(tree, options) {
  try {
    if (options.item) {
      const intent = lib.readLedger(tree).intents.find((entry) => (!options.intent || entry.id === options.intent) && entry.items.some((item) => item.id === options.item));
      if (options.run_owed) return Boolean(intent) && openRuns(tree, intent, { id: options.item }).length > 0;
      const rel = intent && reviewPath(intent.id, options.item);
      if (!rel || !isPending(tree, rel)) return false;
      if (proofTree(tree) !== tree) return runsAny(tree, intent.id, options.item);
      const last = previousEntries(tree, rel);
      return [...writtenMutants(tree, rel), ...last].some(due) || last.some(strayed(itemPlaces(tree, intent.id, options.item)));
    }
    // Required here, not at the top: run-intent-owed loads run-intents, which loads run-frontier and run-review.
    const owed = require('./run-intent-owed.cjs');
    const intent = owed.intentFor(tree, options);
    const rel = owed.intentReviewPath(tree, intent);
    if (!options.rerun && !isPending(tree, rel)) return false;
    const items = owed.intentItems(tree, intent);
    const last = previousEntries(tree, rel);
    return [...writtenMutants(tree, rel), ...last, ...owedProposals(tree, intent, items).map(({ entry }) => entry)].some(due) ||
      last.some(strayed(intentPlaces(tree, intent, items).where));
  } catch (error) {
    // A refusal and a failed read carry a code; a defect of this file carries none.
    if (error.code) return false;
    throw error;
  }
}

module.exports = { entriesOf, mutantsDue, runsAny, runsOne };
