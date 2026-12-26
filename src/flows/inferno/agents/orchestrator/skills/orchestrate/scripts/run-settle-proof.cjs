'use strict';

/**
 * Whether verify-item's proof of an item proves the correction of its minor-only fix review, which its
 * settle rests on (run-review.cjs), since no second review reads that correction. The proof passed, was
 * written on a commit after the one the fix review read, is of the item as HEAD holds it with the
 * real-app run its journeys owe (proofAtHead in run-item-proof.cjs), and its diff holds every path the
 * correction changed. A proof from the item's first baseline or from the review's commit does. One from a later
 * commit, `--since HEAD` above all, passes over an empty diff and proves nothing.
 *
 * A path the correction took back to what it was before the item is in no diff from the first baseline, and the
 * proof holds it all the same. A path a fold of the base alone changed since is no correction, and
 * neither is the brief or an item spec, which no proof holds (lib.inLedger).
 */

const lib = require('./run-lib.cjs');
const { currentRecords, itemsOf } = require('./run-dispatch.cjs');
const { grantedFor } = require('./run-grant.cjs');
const { ownChange } = require('./run-review-answer.cjs');
const { specOwned } = require('./run-review-span.cjs');

const isAncestor = (tree, older, newer) => lib.git(tree, ['merge-base', '--is-ancestor', older, newer], { tolerate: true }) !== null;

/** The paths of `touched` that the item's own commits changed since its fix review and `proof` does not hold. */
function unheld(tree, item, proof, touched) {
  const { from, paths } = proof.diff || { from: null, paths: [] };
  const covers = from !== null && isAncestor(tree, from, item.review_commit);
  const back = (file) => covers && lib.gitLines(tree, ['--literal-pathspecs', 'diff', '--name-only', from, 'HEAD', '--', file]).length === 0;
  return touched.filter((file) => !lib.inLedger(file) && !paths.includes(file) &&
    ownChange(tree, item.id, item.review_commit, 'HEAD', [file]) && !back(file));
}

/**
 * Why the proof on record does not prove the correction that changed `touched`, `{ problem, items }` with
 * `items` the unit the verify-item call that writes one names, or null when it does. A path only a
 * sibling owns, by its spec or a grant that names it, which a batch's correction may change, is held by a proof of both items alone.
 */
function proofProblem(tree, { intent, item, config }, touched) {
  // Required here, not at the top: run-item-proof loads run-intents, which loads run-frontier, which loads run-review and so this file.
  const { itemOwns, proofAtHead, readItemProof } = require('./run-item-proof.cjs');
  const because = (problem, items = [item.id]) => ({ problem, items });
  const proof = readItemProof(tree, intent.id, item.id);
  if (!proof) return because('no verify-item proof of the correction is on record');
  const head = typeof proof.head === 'string' ? proof.head : '';
  if (head === '' || head === item.review_commit || !isAncestor(tree, item.review_commit, head)) return because('its verify-item proof predates the fix review');
  if (proof.passed !== true) return because('its verify-item proof failed');
  const at = proofAtHead(tree, intent.id, item.id, config);
  if (at.state === 'stale') return because('the item changed since its verify-item proof');
  const missing = unheld(tree, item, proof, touched);
  if (missing.length > 0) {
    const own = itemOwns(tree, intent.id, item.id);
    const records = currentRecords(tree).filter((record) => record.assignment.intent === intent.id);
    const ownedBy = (id) => [...specOwned(tree, intent.id, id), ...grantedFor(records.filter((record) => itemsOf(record).includes(id)), id)];
    const others = intent.items.map((entry) => entry.id).filter((id) => id !== item.id &&
      missing.some((file) => !lib.ownedBy(file, own, tree) && lib.ownedBy(file, ownedBy(id), tree)));
    return because(`its verify-item proof does not hold ${missing.join(', ')}, which the correction changed`, [item.id, ...others]);
  }
  return at.prove ? because(at.prove) : null;
}

module.exports = { proofProblem };
