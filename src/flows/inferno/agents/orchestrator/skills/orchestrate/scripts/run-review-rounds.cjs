'use strict';

/**
 * The reviews an item had, read from the history of its branch: every record of its review, and which of them read a
 * change of the plan alone.
 *
 * In an intent under the new rules (run-rules.cjs) a review over a commit that changed the spec and no code is a plan
 * reading (planReading in run-review-answer.cjs). The first counts no miss, and the round stays the one it was: its record
 * keeps the `reviewed_at` of the record before it, so an ask of the oracle and a decision made since that round still stand.
 * One whose finding on the plan came back, and the second that leaves the plan open, go to the oracle and open a round of
 * their own, and the third counts as a miss (reviewItem in state-review.cjs). Those are told by the count the ledger keeps.
 * So is a review behind a builder's turn that counted no miss of its own and left the plan open: what it says of the plan is the same.
 *
 * A finding that came back stays open as a repeat over such a reading (`openRepeats`), by its fields and not by the mark its
 * reader gives it anew.
 */

const path = require('path');

const lib = require('./run-lib.cjs');
const { EVERY_ROUND, lensPath } = require('./run-review-lenses.cjs');
const { missCount, planReadings } = require('./state-review.cjs');

const reviewOf = (intentId, itemId) => `${lib.SPECS_DIR}/intents/${intentId}/reviews/${itemId}.yaml`;

/** The item as the ledger of `commit` holds it, or null. */
function itemAt(tree, commit, intentId, itemId) {
  const text = lib.git(tree, ['show', `${commit}:${lib.SPECS_DIR}/state.yaml`], { tolerate: true });
  const intent = text === null ? null : lib.readLedger(tree, text).intents.find(({ id }) => id === intentId);
  return (intent && intent.items.find(({ id }) => id === itemId)) || null;
}

/** Whether the record that left the item as `now` is of the same round as the one before it, which left it as `before`. */
const sameRound = (now, before) => Boolean(now && before && now.reviewed_at) && now.reviewed_at === before.reviewed_at && missCount(now) === missCount(before);

/** Whether the record that left the item as `now` stands for its plan alone: it kept its round, or the count of the readings that left the plan open moved on. */
const readPlan = (now, before) => sameRound(now, before) || (Boolean(now) && planReadings(now) > 0 && planReadings(now) !== planReadings(before || {}));

/** The records of the review `rel` newest first, each read from git only once it is asked for. `kept` is whether one kept the round before it. */
function* walk(tree, rel) {
  const [, , intentId, , file] = rel.split('/');
  const itemId = file.replace(/\.yaml$/, '');
  const commits = lib.gitLines(tree, ['log', '--format=%H', '--', rel], { tolerate: true });
  let item = commits.length > 0 ? itemAt(tree, commits[0], intentId, itemId) : null;
  for (const [index, commit] of commits.entries()) {
    const before = index + 1 < commits.length ? itemAt(tree, commits[index + 1], intentId, itemId) : null;
    const misses = item && missCount(item);
    yield { commit, misses, weight: item && item.review_weight, counted: !before || misses > missCount(before), plan: readPlan(item, before), kept: sameRound(item, before) };
    item = before;
  }
}

/**
 * Every record of the item's review, newest first: the `commit` that made it, the `misses` and the `weight` it left, null
 * where its ledger does not hold the item, `counted`, whether it counted a miss, and `plan`, whether it was a plan reading.
 */
const roundsOf = (tree, intentId, itemId) => [...walk(tree, reviewOf(intentId, itemId))].map(({ kept, ...one }) => one);

/** The commit that opened the round the review `rel` is in: its newest record that kept no round before it, or null without one. */
function roundStart(tree, rel) {
  for (const { commit, kept } of walk(tree, rel)) if (!kept) return commit;
  return null;
}

/** The findings the record `commit` marked `repeat: true`, of the lenses that read every round. */
function markedAt(tree, commit, intentId, itemId) {
  return EVERY_ROUND.flatMap((lens) => {
    const text = lib.git(tree, ['show', `${commit}:${lensPath(intentId, itemId, lens)}`], { tolerate: true });
    const { findings } = text === null ? {} : lib.parseYaml(text);
    return (Array.isArray(findings) ? findings : []).filter((finding) => finding.repeat === 'true');
  });
}

/**
 * The findings that stand open as a repeat: what the newest records that weigh repeat marked, back to the one that counted the
 * last miss, and that a correction was tried on. A reading may mark one nobody tried. A finding on the code that is not minor
 * counts a miss once it was tried, so the record that marks it did, and one on the plan is tried by the change that was read.
 * One that counted its miss for the plan alone says nothing of what was tried in the code.
 */
function openRepeats(tree, intentId, itemId) {
  const open = [];
  for (const { commit, weight, counted, plan } of walk(tree, reviewOf(intentId, itemId))) {
    if (weight !== 'repeat') break;
    const tried = counted && !plan;
    open.push(...markedAt(tree, commit, intentId, itemId).filter(({ file, severity }) => tried || severity === 'minor' || lib.inLedger(path.posix.normalize(String(file)))));
    if (tried) break;
  }
  return open;
}

/** Whether `finding` is one of `open` by the fields of either lens. Its line and its severity may have moved. */
function isOpen(open, finding) {
  // Required here, not at the top: both load the ledger reader, which loads this file.
  const { SAME_ITEM, sameFinding } = require('./run-review-delta.cjs');
  const { SAME_QUALITY } = require('./run-review-quality.cjs');
  return open.some((one) => sameFinding([...SAME_ITEM, ...SAME_QUALITY])(one, finding));
}

module.exports = { isOpen, itemAt, openRepeats, roundStart, roundsOf };
