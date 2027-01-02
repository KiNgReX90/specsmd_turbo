'use strict';

/**
 * The `Case-words:` claims a review has to read. Such a line answers a stale case, for one id and one
 * label, by saying that the case only shares the label's words (run-cases.cjs, rule 1). It stands in a
 * commit message, which no diff shows, so the dispatches name each one of their range
 * (run-review-dispatch.cjs, run-intent-review.cjs), and one in a commit after the one the intent review read makes
 * that review owed again (run-intent-owed.cjs). A line the base holds was read by the review of its own landing.
 */

const lib = require('./run-lib.cjs');
const { trailers } = require('./run-cases-blocks.cjs');
const { baseRefs } = require('./run-intent-fold.cjs');

/**
 * Each claim in the commits from `from` to HEAD that `base` does not hold, as `[id, label]`. A commit that
 * is gone, as after a rebase, bounds nothing, so every claim of the branch then counts.
 */
function caseWords(tree, base, from) {
  const known = (ref) => ref && lib.git(tree, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], { tolerate: true });
  const held = [from, ...baseRefs(tree, base)].filter(known);
  const messages = lib.git(tree, ['log', '--format=%B%x00', 'HEAD', ...(held.length > 0 ? ['--not', ...held] : [])]);
  return [...trailers(messages.split('\0')).words].map((pair) => pair.split('\0'));
}

/** What a dispatch tells its reviewer of each claim. */
const caseWordsLines = (tree, base, from) => caseWords(tree, base, from).map(([id, label]) =>
  `  case-words ${id} "${label}": claims this case names nothing the range removed; read that block, a false claim is a finding`);

module.exports = { caseWords, caseWordsLines };
