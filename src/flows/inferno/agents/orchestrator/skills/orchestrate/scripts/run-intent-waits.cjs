'use strict';

/**
 * How `select` and `claim` show an intent with items that wait on another intent (state-holds.cjs), and
 * whether a claimed one has only such items left, so no session has to recover it.
 */

const lib = require('./run-lib.cjs');
const { itemIntegrated } = require('./run-frontier.cjs');
const { startedItems } = require('./run-manifest-paths.cjs');
const { heldItems } = require('./state-holds.cjs');
const { reviewRuleSince } = require('./state-review.cjs');
const { isComplete } = require('./state-transition.cjs');

/** Each intent the items of `waits` read, with those items, as `text` puts the two. */
function perIntent(waits, text) {
  const readers = new Map();
  for (const { item, builds } of waits) {
    for (const { intent } of builds) readers.set(intent, new Set([...(readers.get(intent) || []), item]));
  }
  return [...readers].map(([intent, items]) => text(intent, [...items].join(', '))).join('; ');
}

/** The words behind a claimable intent: the items that read what another intent makes, and how many wait behind those. */
function holdsText(waits) {
  if (waits.length === 0) return '';
  const behind = waits.filter(({ builds }) => builds.length === 0).length;
  return `  holds ${perIntent(waits, (intent, items) => `${items} for ${intent}`)}` +
    (behind > 0 ? `; ${behind} more item${behind > 1 ? 's wait' : ' waits'} behind` : '');
}

/** The line of a claimed intent that waits. */
const waitingLine = ({ id, holds }) => `waiting ${id}  on ${perIntent(holds, (intent, items) => `${intent} for ${items}`)}`;

/**
 * The items a claimed intent waits with when its tree owes no step beside them, as `{ holds, never }`, else null: every
 * open item waits on another intent and no builder took it, and every completed one is integrated. The tree's own ledger
 * and `ledger`, the base's, both have to say so: once that intent shipped on the base, a session has to fold it in.
 * `never` holds the intents nobody will build by either of the two: a session has to change the plan for those.
 */
function allWaiting(tree, ledger, intentId) {
  try {
    const own = lib.readLedger(tree);
    const intent = lib.findIntent(own, intentId);
    const since = reviewRuleSince(tree);
    if (intent.items.some((item) => isComplete(item.status) && !itemIntegrated(item, since))) return null;
    const [here, there] = [own, ledger].map((one) => heldItems(tree, one, intent));
    if ([here, there].some(({ waits, free }) => waits.length === 0 || free.length > 0)) return null;
    const started = startedItems(tree, intentId, intent.items);
    if (here.waits.some(({ item }) => started.has(item))) return null;
    return { holds: here.waits, never: [...new Map([...here.never, ...there.never].map((one) => [one.id, one])).values()] };
  } catch (error) {
    return null; // a tree nobody can read is a recovery
  }
}

module.exports = { allWaiting, holdsText, waitingLine };
