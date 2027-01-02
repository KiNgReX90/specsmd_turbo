'use strict';

/**
 * What a clean review of a new intent's item owes its reader once a person resolved a fold in a file of the
 * item: those resolutions, and not the whole of what changed since.
 *
 * A review stands over a fold git merged by itself (run-review-hash.cjs). Where a hand decided a file, in a
 * conflict or beside one, no reader saw that text, and all else in the file is one of the two sides as it was
 * read or as the base has it. So while such folds are all that took the review away, the delta names each of
 * them with the call that prints what the hand made of git's own merge. Any commit beside them that the review
 * does not stand over, the item's own correction among them, owes the whole range as before.
 *
 * An item of an intent planned before this rule is read again as it was (run-rules.cjs).
 */

const lib = require('./run-lib.cjs');
const { resolveBase } = require('./run-base.cjs');
const { shellPath } = require('./run-call.cjs');
const { handFolds } = require('./run-fold.cjs');
const { filesHashAt, leftSince } = require('./run-review-hash.cjs');
const { itemFiles } = require('./run-review-span.cjs');
const { unreadAnswer } = require('./run-answer-read.cjs');
const { isNew } = require('./run-rules.cjs');

/**
 * The folds a person decided since the clean review on record, oldest first, each as `{ sha, files }` with its files of
 * the item, when nothing else took that review away, else null. `context` is the review step's, with `files`, those the
 * review lists, and `late`, those of the item beside them that changed since (`unreadFiles` in run-review-answer.cjs).
 *
 * A file whose resolution kept the item's side whole is among them: the range shows nothing of it, and what it dropped
 * is the reader's to judge. The review has to bind the bytes its commit holds, or those commits tell only a part. And an
 * answer for a test put back that no reader was given (run-answer-read.cjs) is judged by the whole range.
 */
function handOnly(tree, context) {
  const { intent, item, config, files, late = [] } = context;
  const from = item.review_commit;
  if (!isNew(item) || item.review !== 'clean' || filesHashAt(tree, from, files) !== item.review_hash || unreadAnswer(tree, context)) return null;
  const read = [...new Set([...files, ...late])];
  const left = leftSince(tree, { ...context, review: true }, from, read);
  if (!left || left.length === 0) return null;
  const folds = handFolds(tree, from, resolveBase(config, intent, tree));
  const decided = new Map(folds.map(({ fold, files: them }) => [fold, them]));
  // Of a merge of more than two sides git shows no resolution, so its reader would be sent to read nothing.
  const byHand = ({ commit, parents, files: them }) => parents.length === 2 && decided.has(commit) && them.every((file) => decided.get(commit).includes(file));
  if (!left.every(byHand)) return null;
  const owned = [...read, ...itemFiles(context)];
  return folds.map(({ fold, files: them }) => ({
    sha: lib.git(tree, ['rev-parse', '--short', fold]), files: them.filter((file) => lib.ownedBy(file, owned, tree)),
  })).filter((one) => one.files.length > 0);
}

/** The lines that give a delta's reader the resolutions `hunks` (`handOnly`) in place of its range, and what to judge in them. */
function handLines(hunks) {
  return [
    ...hunks.flatMap(({ sha, files }) => files.map((file) =>
      `  hand ${sha} ${file}: read only what git show --remerge-diff ${sha} -- ${shellPath(file)} shows; the rest stands as the clean review read it`)),
    '  in what a hand line shows, judge whether both sides\' goals survive: a side it dropped is a finding unless a spec or the brief says that side goes',
  ];
}

module.exports = { handLines, handOnly };
