'use strict';

/**
 * The frontier and the review ladder held at dispatch-log, before a builder goes out.
 *
 * The first dispatch of an item is refused while an item it depends on, and not in the same dispatch,
 * has not let it go, the rule `frontier` prints as `waiting` (run-release.cjs): the item before it is
 * neither integrated nor committed as its proof read it, or has a file the new builder would edit. So is one that
 * reads a piece of another intent, until the tree holds that intent as shipped, also when a builder went out for it
 * before the plan said so. A correction of an item whose work was accepted, and a join of chains already dispatched, wait on nothing.
 * A dispatch of one item of a batch leaves out another that waits, whose own call is the one refused.
 *
 * A builder is refused while a review of one of its items is printed and not recorded, since the
 * ladder counts recorded rounds alone, and while the ladder's next actor for the item is the
 * oracle or the user. `--why` sends the builder out all the same and stays in the log line: a red
 * beside a running review, a grant that only verifies again, or the user's answer.
 *
 * In an intent planned under the new rules the builder of an item whose closed form got wider since its first review is
 * refused as well (run-dispatch-form.cjs), and `--why` does not open that: no red and no answer makes one item of two.
 *
 * A dispatch no builder takes (`no_builder`), which only joins accepted chains or takes a grant,
 * is never refused here, and its log line, tier `none`, is no oracle ask.
 */

const lib = require('./run-lib.cjs');
const { foldWords, itemRecordCall } = require('./run-call.cjs');
const { otherBase } = require('./run-base.cjs');
const { itemIntegrated } = require('./run-frontier.cjs');
const { oracleAsks } = require('./run-oracle-route.cjs');
const { releases } = require('./run-release.cjs');
const { reviewRuleSince } = require('./state-review.cjs');
const { apart } = require('./run-state-dir.cjs');
const { nextActor, nextLine } = require('./run-review-ladder.cjs');
const { widened } = require('./run-dispatch-form.cjs');
const { isNew } = require('./run-rules.cjs');
const { dispatchedLenses, notedRanges } = require('./run-review-quality.cjs');

const { RunError } = lib;
const WHY = 'pass --why "<the red and its log, the grant, or the user\'s answer>" when this builder goes out all the same';

/** Why the items of `owed`, holds of `releases`, keep the next one waiting, and what ends that, one text each. `base` is the intent's where a line names it. */
function heldWhy(tree, owed, base) {
  const others = [...new Set(owed.filter((hold) => hold.intent).map((hold) => hold.intent))];
  const [which, has, once] = others.length > 1 ? ['intents', 'have', 'they have'] : ['intent', 'has', 'it has'];
  const plain = owed.filter((hold) => hold.id && !hold.shares).map((hold) => hold.id);
  const named = plain.join(', ');
  const are = plain.length > 1 ? 'are' : 'is';
  const held = apart(tree) ? `${named}, which ${are} neither integrated nor committed with a verify-item proof of what HEAD holds. Verify and commit ${named}`
    : `${named}, which ${are} not integrated. Integrate ${named}`;
  return [...(plain.length > 0 ? [held] : []),
    ...owed.filter((hold) => hold.shares).map(({ id, shares }) => `${id} (shares ${shares}), whose correction may need that file. Integrate ${id}`),
    ...(others.length > 0 ? [`${which} ${others.join(' and ')}, which ${has} not ${base ? `reached ${base}` : 'shipped'}. Once ${once}, ${foldWords(tree)}`] : [])];
}

/** What holds the items of the intent back (run-release.cjs), with `item`, the one `id` names as `releases` reads it. */
function releaseOf(tree, intentId, config) {
  const intent = lib.findIntent(lib.readLedger(tree), intentId);
  const since = reviewRuleSince(tree);
  const item = (id) => {
    const { ownership, builds_on } = lib.readItemSpec(tree, intentId, id).manifest || {};
    return { ...intent.items.find((entry) => entry.id === id), ownership, builds_on };
  };
  return { intent, item, ...releases(tree, intent, { integrated: (one) => itemIntegrated(one, since), config }) };
}

/** Whether a dispatch goes out without the item `id` it does not name, of the batch one it names came from: a builder makes nothing of one that waits. */
function leavesOut(tree, intentId, options) {
  if (options.no_builder) return () => false;
  let release = null;
  return (id) => {
    release = release || releaseOf(tree, intentId, lib.readConfig(tree, options.config));
    return release.leaves(release.item(id));
  };
}

/** Refuse a dispatch that names `items` and would put a new builder ahead of what an item one of them depends on still owes. */
function refuseWaiting(tree, intentId, items, options) {
  if (options.no_builder) return;
  const config = lib.readConfig(tree, options.config);
  const { intent, ...release } = releaseOf(tree, intentId, config);
  for (const item of intent.items.filter((entry) => items.includes(entry.id))) {
    const owed = release.holds(release.item(item.id)).filter(({ id }) => !items.includes(id));
    if (owed.length === 0) continue;
    throw new RunError(`refusing to dispatch ${item.id}: it waits on ${heldWhy(tree, owed, otherBase(config, intent, lib.primaryRoot(tree))).join('. And it waits on ')}, then run frontier.`, 'WAITING');
  }
}

/** The words of --why on one line, or null when the call gives none. */
const whyOf = (options) => (typeof options.why === 'string' && options.why.replace(/\s+/g, ' ').trim()) || null;

/** Whether the oracle was asked about `item` since `at`, the moment its review was recorded. */
const askedSince = (root, intentId, item, at) =>
  oracleAsks(root, intentId).some((ask) => ask.item === item && Date.parse(ask.time) > Date.parse(at));

/** Refuse a builder over an open round of one of `items`, or past the ladder's next actor for it. */
function refuseLadder(root, tree, intent, items, options) {
  const intentId = intent.id;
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
      throw new RunError(`refusing a builder for ${id}: ${nextLine(id, item, config, { tree, intent: intentId })}; ${WHY}`, 'LADDER');
    }
  }
}

/** Refuse a builder dispatch of `items`, the whole chain it covers, while one of them waits for something else first. --why answers the ladder alone. */
function refuseRound(root, tree, intentId, items, options) {
  if (options.no_builder) return;
  const intent = lib.findIntent(lib.readLedger(tree), intentId);
  if (!whyOf(options)) refuseLadder(root, tree, intent, items, options);
  for (const id of isNew(intent) ? items : []) {
    const wider = widened(tree, intentId, id);
    if (wider) throw new RunError(`refusing a builder for ${id}: ${wider}`, 'FORM_WIDER');
  }
}

module.exports = { leavesOut, refuseRound, refuseWaiting, whyOf };
