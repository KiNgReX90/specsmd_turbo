'use strict';

/**
 * The item review on the ledger: the `review-item` transition and the rule complete-item
 * checks against it.
 *
 * Its own module beside state-transition.cjs, the way state-block.cjs is: the writer stands
 * near the ceiling, and a review is a question of its own. Claim and complete say who builds
 * the item and how far it got. This says whether a cold reviewer found the item meets its
 * brief, which tier built the version it read, and how often a review sent the item back.
 */

const path = require('path');
const {
  TransitionError, findKeyLine, unquote, loadState, locateWorkItems, getIntent, setField, removeField, nowIso, writeState,
} = require('./state-ledger.cjs');
const { itemRecordCall, itemReviewCall } = require('./run-call.cjs');
const { ruleSince } = require('./flow-lock-rules.cjs');
const { isNew, rulesOf } = require('./run-rules.cjs');

const DEFAULT_STATE_PATH = '.specs-inferno/state.yaml';

/** What a host with no recorded cutover is told, on every refusal the rule makes. */
const REINSTALL = 'This host\'s .specsmd/inferno/flow.lock records no review cutover, so every item owes ' +
  'one: reinstall the flow to record it, and items completed before that stay exempt.';

/**
 * When the item review became mandatory on this host: the moment its first install of a flow
 * carrying the rule, as the installer recorded it in the primary checkout's flow.lock. An
 * item completed before it was integrated under a flow with no review. Null when the lock
 * records none, and then the rule applies to every item.
 */
function reviewRuleSince(root) {
  return ruleSince(root, 'review');
}

const TIERS = new Set(['cheap', 'strong', 'escalate']);

/**
 * The review states an item lands on: `clean`, and `settled`, a fix review whose findings were
 * all minor and whose correction stayed inside the files it lists (run-review.cjs). Every reader
 * of the ledger's `review` field asks this, never `=== 'clean'`.
 */
const LANDING = new Set(['clean', 'settled']);
const reviewLands = (review) => LANDING.has(review);

/**
 * The misses on record for an item: the fix reviews that weighed serious, counted once per item
 * and never restarted. A ledger the released flow wrote holds no `review_misses`: it counted in
 * `review_rejections` per tier and started over on each. Its count on the recorded tier plus the
 * misses that climbed to that tier is the miss count it reached: cheap to strong took one,
 * strong to escalate two. `item` holds the ledger fields as text or numbers.
 */
function missCount(item) {
  const recorded = item.review_misses;
  if (recorded !== null && recorded !== undefined && String(recorded).trim() !== '') return Number(recorded) || 0;
  const fromCheap = String(item.complexity || '').toLowerCase() === 'low' ? 1 : 0;
  const below = { cheap: 0, strong: fromCheap, escalate: 2 + fromCheap };
  return (Number(item.review_rejections) || 0) + (below[item.review_tier] || 0);
}

/** The reading, of those that left the plan open and counted no miss of their own, from which on each counts as one. */
const COUNTED_READING = 3;
/** How many such readings stand behind a review that left the plan open: the second and every later one ask the oracle. */
const planReadings = (item) => Number(item.plan_readings) || 0;

/** One field of a ledger entry as a plain string, or null when the entry has none. */
function entryField(lines, entry, key) {
  const idx = findKeyLine(lines, entry.start, entry.end, entry.keyIndent, key);
  return idx === -1 ? null : unquote(lines[idx].slice(entry.keyIndent + key.length + 1));
}

/**
 * Whether a completed item predates the review rule on this host. An item with no
 * completed_at was written by a flow older than the timestamp, so it predates it too.
 */
function completedBeforeReviewRule(completedAt, since) {
  if (since === null) return false;
  const completed = Date.parse(completedAt || '');
  return Number.isNaN(completed) || completed < since;
}

/**
 * The backstop complete-item runs after its idempotent return: an item is completed only
 * over a clean review, unless it was already completed before the rule. `options` name the
 * tree and intent of the review call the refusal prints; its host config comes from the caller
 * record.
 */
function refuseUnreviewed(lines, item, itemId, alreadyComplete, stateFile, options = {}) {
  if (reviewLands(entryField(lines, item, 'review'))) return;
  const since = reviewRuleSince(path.dirname(path.dirname(path.resolve(stateFile))));
  if (alreadyComplete && completedBeforeReviewRule(entryField(lines, item, 'completed_at'), since)) return;
  throw new TransitionError(
    `refusing to complete ${itemId}: its item review is not clean. Run ` +
      `${itemReviewCall(options.tree || '<worktree>', itemId, options.intent)}, have the builder fix every finding until the ` +
      `review is clean, then integrate.${since === null ? ` ${REINSTALL}` : ''}`,
    'REVIEW_OWED'
  );
}

/**
 * Record one review verdict on a work item: `clean`, `fix`, or `settled` over a minor-only fix.
 *
 * The miss count is kept per item and never starts over: it goes up by one on a `fix` that
 * weighs serious, whichever tier built the version the review read, because the ladder asks how
 * often a review sent the item back. `untried` says no correction was tried since the fix review on
 * record (run-review-answer.cjs), so an open finding counts no second time, nor as a repeat. `plan`,
 * beside it, says that the plan changed since. The round stays the one it was and keeps its
 * `reviewed_at`, so what was asked and decided in it still stands (run-review-rounds.cjs). Only a
 * finding on the plan that came back was tried by that change: it weighs repeat, and opens a round of
 * its own. So that a plan which promises something else each time it is rewritten is not read for good,
 * `plan_readings` counts those that left it open, by a finding there that is not minor or came back: the second
 * opens a round of its own too, for the oracle, and each from the third on counts as a miss. A reading that
 * leaves only a minor one there does not move the count and keeps it, as `plan_stood`: the ask that count made is
 * answered, and the next one that leaves the plan open goes on from it. A review that counts a miss behind a
 * builder's turn, one that leaves nothing on the plan and a cause begin it anew. A review behind a turn that counts
 * none, since all it left is minor, moves it like a reading: else a minor finding on the plan that keeps coming back,
 * which no builder can answer, is sent round for good. Under the new rules (run-rules.cjs) what stood open
 * as a repeat stays one over such a review, also where its reader left the mark out (openRepeats in
 * run-review-rounds.cjs). The weight comes from the review file itself (weightOf in run-review-file.cjs), so no
 * caller can forget it. `settled` is written only over a recorded `fix` that weighs minor, and its review file
 * must still say so; it keeps the count and the weight. `run.cjs review --item` is the caller: it validates the reviewer's file and
 * hashes the files the review binds first, and for `settled` it checks the correction stayed inside them.
 */
function reviewItem(options) {
  const file = options.file || DEFAULT_STATE_PATH;
  const verdict = String(options.verdict || '');
  if (verdict !== 'clean' && verdict !== 'fix' && verdict !== 'settled') {
    throw new TransitionError(`refusing review-item: --verdict must be clean, fix or settled, not ${verdict || 'empty'}.`, 'BAD_VERDICT');
  }
  const hash = String(options.files_hash || '');
  if (!/^[0-9a-f]{64}$/.test(hash)) {
    throw new TransitionError('refusing review-item: --files-hash must be the 64 hex digits the item review computed.', 'BAD_HASH');
  }
  const tier = String(options.tier || '');
  if (!TIERS.has(tier)) {
    throw new TransitionError(`refusing review-item: --tier must be cheap, strong or escalate, not ${tier || 'empty'}.`, 'BAD_TIER');
  }
  const commit = String(options.commit || '').trim();
  if (!commit) {
    throw new TransitionError('refusing review-item with no --commit: name the commit the reviewer read.', 'NO_COMMIT');
  }

  const lines = loadState(file);
  const intent = getIntent(lines, options.intent);
  const item = locateWorkItems(lines, intent).find((entry) => entry.id === options.item);
  if (!item) {
    throw new TransitionError(`work item not found: ${options.item} in intent ${options.intent}.`, 'ITEM_NOT_FOUND');
  }

  const field = (key) => entryField(lines, item, key);
  if (verdict === 'settled') refuseUnsettled(file, options, field);
  const rules = rulesOf({ flow: entryField(lines, intent, 'flow') });
  const { serious, weight: weighed, planBack, planLeft } = verdict === 'clean' ? { serious: false, weight: 'none' } : fixWeight(file, options, rules);
  const previous = missCount({
    review_misses: field('review_misses'), review_rejections: field('review_rejections'),
    review_tier: field('review_tier'), complexity: field('complexity'),
  });
  const back = Boolean(options.plan) && planBack;
  const weight = options.untried && !back && weighed === 'repeat' && field('review_weight') !== 'repeat' ? (serious ? 'serious' : 'minor') : weighed;
  const open = planLeft === 'open';
  const stood = Number(field('plan_readings') || field('plan_stood')) || 0;
  const missed = !options.untried && serious;
  const read = !options.untried || Boolean(options.plan);
  const readings = verdict === 'fix' && !missed && isNew({ rules }) ? readingsNow(stood, previous, read, planLeft) : 0;
  const counted = read && open && readings >= COUNTED_READING;
  const misses = previous + (missed || counted ? 1 : 0);
  const reviewedAt = (options.plan && !back && !(open && readings > 1) && field('reviewed_at')) || nowIso(options.now);
  // Each insert lands directly under `status:`, so write back to front to leave the order
  // review, review_hash, review_commit, review_tier, review_misses, review_weight, plan_readings or plan_stood, reviewed_at.
  for (const [key, value] of [
    ['reviewed_at', reviewedAt],
    ...(readings > 0 ? [[open ? 'plan_readings' : 'plan_stood', String(readings)]] : []),
    ['review_weight', weight],
    ['review_misses', String(misses)],
    ['review_tier', tier],
    ['review_commit', commit],
    ['review_hash', hash],
    ['review', verdict],
  ]) {
    const count = lines.length;
    setField(lines, item, key, value);
    item.end += lines.length - count;
  }
  // The per-tier count of the released flow gives way to the one count.
  removeField(lines, item, 'review_rejections');
  if (readings === 0 || !open) removeField(lines, item, 'plan_readings');
  if (readings === 0 || open) removeField(lines, item, 'plan_stood');
  writeState(file, lines);

  return { changed: true, item: options.item, verdict, tier, misses, weight, reviewed_at: reviewedAt, plan_readings: readings, counted };
}

/**
 * The readings that left the plan open, behind a review that counts no miss of its own: `stood` stand on record, `misses`
 * counted so far, `read` says whether anything changed for this one to read, and `left` what it left there (fixWeight). A minor
 * finding left alone does not count: its mend settles, or is read beside something else, and no delta brings in a new one. Yet
 * it ends no row, or a plan that is open at every other reading is read for good. Where the last of them ended the ladder a
 * cause stands in between, and its rewrite is read like the first.
 */
function readingsNow(stood, misses, read, left) {
  if (!read || left === 'minor') return stood;
  const { LAST_MISS } = require('./run-review-cause.cjs');
  return left ? (stood >= COUNTED_READING && misses >= LAST_MISS ? 0 : stood) + 1 : 0;
}

/** A settle lands only on a recorded fix review whose findings were all minor. */
function refuseUnsettled(file, options, field) {
  const [review, weight] = [field('review'), field('review_weight')];
  if (review === 'fix' && weight === 'minor') return;
  const root = path.dirname(path.dirname(path.resolve(file)));
  throw new TransitionError(`refusing to settle ${options.item}: its last review is ${review || 'none'}` +
    `${review === 'fix' ? ` weighing ${weight || 'nothing'}` : ''}, and only a fix review whose every finding is minor settles. ` +
    `Run ${itemReviewCall(root, options.item, options.intent)}, which settles the item when it may.`, 'NOT_SETTLED');
}

/**
 * The weight of a fix verdict, or of the fix review a settle lands on, read from the item's
 * review beside the ledger, the one reading of its contract file and its quality file: whether
 * it counts, and whether it weighs minor, serious or repeat, by the `rules` its intent runs under, with `planBack`, whether a
 * finding on the brief or an item spec came back, and `planLeft`, what stands there: `minor` where every one is minor and
 * none came back, `open` where one is not, and nothing without one.
 * `options.attacks` is the record's word for whether the breaker's file counts (run-review-breaker.cjs), which else its
 * commit tells. Required here, not at the top: run-review-file loads run-lib, which loads the writer that loads this file.
 */
function fixWeight(file, options, rules) {
  const { reviewPath, weightOf } = require('./run-review-file.cjs');
  const { readItemReview } = require('./run-review-quality.cjs');
  const { planFile } = require('./run-review-delta.cjs');
  const root = path.dirname(path.dirname(path.resolve(file)));
  const rel = reviewPath(options.intent, options.item);
  const fix = `Record the review through ${itemRecordCall(root, options.item, options.intent)}, which validates the file first.`;
  let review;
  try {
    review = readItemReview(root, options.intent, options.item, { recorded: true, rules, attacks: options.attacks });
  } catch (error) {
    if (error.code !== 'BAD_REVIEW' && error.code !== 'ENOENT') throw error;
    throw new TransitionError(`refusing review-item: a fix verdict is weighed by the findings in ${rel}, which cannot be read. ${fix}`,
      'NO_REVIEW_FILE');
  }
  if (review.verdict !== 'fix') {
    throw new TransitionError(`refusing review-item: --verdict ${options.verdict}, and ${rel} says ${review.verdict}. ${fix}`, 'VERDICT_MISMATCH');
  }
  if (options.untried && isNew({ rules })) {
    const { isOpen, openRepeats } = require('./run-review-rounds.cjs');
    const open = openRepeats(root, options.intent, options.item);
    review = { ...review, findings: review.findings.map((finding) => (isOpen(open, finding) ? { ...finding, repeat: 'true' } : finding)) };
  }
  const weighed = weightOf(review, rules);
  if (options.verdict === 'settled' && weighed.weight !== 'minor') {
    throw new TransitionError(`refusing to settle ${options.item}: ${rel} weighs ${weighed.weight}, and only a minor-only fix review settles. ${fix}`,
      'NOT_SETTLED');
  }
  const onPlan = review.findings.filter((finding) => planFile(rel, path.posix.normalize(finding.file)));
  const light = weightOf({ survivors: [], findings: onPlan }, rules).weight === 'minor';
  return { ...weighed, planBack: onPlan.some((finding) => finding.repeat === 'true'), planLeft: onPlan.length > 0 && (light ? 'minor' : 'open') };
}

module.exports = { REINSTALL, completedBeforeReviewRule, missCount, planReadings, refuseUnreviewed, reviewItem, reviewLands, reviewRuleSince };
