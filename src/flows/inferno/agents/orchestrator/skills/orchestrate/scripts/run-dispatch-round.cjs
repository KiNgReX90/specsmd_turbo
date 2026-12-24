'use strict';

/**
 * The frontier and the review ladder held at dispatch-log, before a builder goes out.
 *
 * The first dispatch of an item is refused while an item it depends on is not integrated and not
 * in the same dispatch, the rule `frontier` prints as `waiting`: there is one tree, so the next
 * builder's edits would hold back the review record and the integrate the item before it owes. A
 * correction of an item a builder took, and a join of chains already dispatched, wait on nothing.
 *
 * A builder is refused while a review of one of its items is printed and not recorded, since the
 * ladder counts recorded rounds alone, and while the ladder's next actor for the item is the
 * oracle or the user. `--why` sends the builder out all the same and stays in the log line: a red
 * beside a running review, a grant that only verifies again, or the user's answer.
 *
 * A dispatch no builder takes (`no_builder`), which only joins accepted chains or takes a grant,
 * is never refused here, and its log line, tier `none`, is no oracle ask.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { itemRecordCall } = require('./run-call.cjs');
const { itemIntegrated } = require('./run-frontier.cjs');
const { startedItems } = require('./run-manifest-paths.cjs');
const { reviewRuleSince } = require('./state-review.cjs');
const { nextActor, nextLine } = require('./run-review-ladder.cjs');
const { dispatchedLenses, notedRanges } = require('./run-review-quality.cjs');

const { RunError } = lib;
const WHY = 'pass --why "<the red and its log, the grant, or the user\'s answer>" when this builder goes out all the same';

/** Refuse a dispatch of `items` that would put a new builder ahead of the integrate of an item one of them depends on. */
function refuseWaiting(tree, intentId, items, options) {
  if (options.no_builder) return;
  const intent = lib.findIntent(lib.readLedger(tree), intentId);
  const since = reviewRuleSince(tree);
  const started = startedItems(tree, intentId, intent.items);
  const landed = (id) => intent.items.some((item) => item.id === id && itemIntegrated(item, since));
  for (const item of intent.items.filter((entry) => items.includes(entry.id) && !started.has(entry.id))) {
    const owed = item.depends_on.filter((id) => !items.includes(id) && !landed(id));
    if (owed.length === 0) continue;
    const named = owed.join(', ');
    throw new RunError(`refusing to dispatch ${item.id}: it waits on ${named}, which ${owed.length > 1 ? 'are' : 'is'} not integrated. ` +
      `Integrate ${named}, then run frontier.`, 'WAITING');
  }
}

/** The words of --why on one line, or null when the call gives none. */
const whyOf = (options) => (typeof options.why === 'string' && options.why.replace(/\s+/g, ' ').trim()) || null;

/** Whether the intent's log holds an oracle ask about `item` since `at`, the moment its review was recorded. */
function askedSince(root, intentId, item, at) {
  const log = path.join(lib.cacheDir(root), 'dispatch', `${intentId}.log`);
  const lines = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split('\n') : [];
  return lines.map((line) => line.split('\t')).some(([time, , id, tier]) => id === item && tier === 'oracle' && Date.parse(time) > Date.parse(at));
}

/** Refuse a builder dispatch of `items`, the whole chain it covers, over an open round or past the ladder's next actor. */
function refuseRound(root, tree, intentId, items, options) {
  if (options.no_builder || whyOf(options)) return;
  const intent = lib.findIntent(lib.readLedger(tree), intentId);
  // Without the host's config the next line names the Claude agent on a Codex host.
  const config = lib.readConfig(tree, options.config);
  for (const id of items) {
    const noted = notedRanges(tree, intentId, id);
    if (noted.length > 0) {
      const record = itemRecordCall(tree, id, intentId, dispatchedLenses(tree, intentId, id).includes('quality'));
      throw new RunError(`refusing a builder for ${id}: its review was printed over ${noted[noted.length - 1].printed} and no record holds that round, ` +
        `so the ladder has not counted it. Run ${record} and follow the next line it prints; ${WHY}`, 'REVIEW_UNRECORDED');
    }
    const item = intent.items.find((other) => other.id === id);
    const { actor } = item ? nextActor(item, config) : {};
    if (actor === 'user' || (actor === 'oracle' && !askedSince(root, intentId, id, item.reviewed_at))) {
      throw new RunError(`refusing a builder for ${id}: ${nextLine(id, item, config)}; ${WHY}`, 'LADDER');
    }
  }
}

module.exports = { refuseRound, refuseWaiting, whyOf };
