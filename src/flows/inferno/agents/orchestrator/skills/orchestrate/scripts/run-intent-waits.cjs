'use strict';

/**
 * How `select` and `claim` show an intent with items that wait on another intent (state-holds.cjs), and
 * whether a claimed one has only such items left, so no session has to recover it.
 */

const lib = require('./run-lib.cjs');
const { itemIntegrated } = require('./run-frontier.cjs');
const { dirtyFiles } = require('./run-dirt.cjs');
const { takenIn } = require('./run-release.cjs');
const { namePaths } = require('./run-tree-read.cjs');
const { endlessWords, heldItems, shippedIn } = require('./state-holds.cjs');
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

/** The end of a line on such a wait: `base`, where the other intent has to be, which may have shipped elsewhere, or nothing for the config's own. */
const toReach = (base) => (base ? `, to reach ${base}` : '');

/** The words behind a claimable intent: the items that read what another intent makes, and how many wait behind those. */
function holdsText(waits, base) {
  if (waits.length === 0) return '';
  const behind = waits.filter(({ builds }) => builds.length === 0).length;
  return `  holds ${perIntent(waits, (intent, items) => `${items} for ${intent}`)}${toReach(base)}` +
    (behind > 0 ? `; ${behind} more item${behind > 1 ? 's wait' : ' waits'} behind` : '');
}

/** The line of a claimed intent that waits. */
const waitingLine = ({ id, holds, base }) => `waiting ${id}  on ${perIntent(holds, (intent, items) => `${intent} for ${items}`)}${toReach(base)}`;

/**
 * What a claimed intent waits with when no item of its tree owes a step: every open item waits on another intent by the tree's
 * own ledger with no builder's work taken in, and every completed one is integrated. Null when one does. `holds` are the items that still wait by
 * `side`, the intent's base (baseSides), and `reason` is null while that is all, else why a session has to take it: a wait
 * that never ends by either ledger, items the base would let go now, or uncommitted work.
 */
function allWaiting(tree, side, intentId) {
  try {
    const own = lib.readLedger(tree);
    const intent = lib.findIntent(own, intentId);
    const since = reviewRuleSince(tree);
    if (intent.items.some((item) => isComplete(item.status) && !itemIntegrated(item, since))) return null;
    const [here, there] = [own, side.ledger].map((ledger) => heldItems(tree, ledger, intent));
    if (here.waits.length === 0 || here.free.length > 0) return null;
    if (here.waits.some(({ item }) => takenIn(tree, intentId, intent.items.find(({ id }) => id === item)))) return null;
    const never = [...new Map([...here.never, ...there.never].map((one) => [one.id, one])).values()];
    const endless = endlessWords({ never, gone: there.gone }, intentId, side.base);
    if (endless) return { holds: there.waits, reason: endless };
    if (there.free.length > 0) {
      const came = `${here.on.filter(shippedIn(side.ledger)).join(' and ')} ${side.other ? `reached ${side.other}` : 'shipped'}`;
      return { holds: there.waits, reason: `${came}: a fold of the base lets ${there.free.join(', ')} go` };
    }
    const dirty = dirtyFiles(tree);
    return { holds: there.waits, reason: dirty.length > 0 ? `uncommitted work in its tree: ${namePaths(dirty)}` : null };
  } catch (error) {
    return null; // a tree nobody can read is a recovery
  }
}

module.exports = { allWaiting, holdsText, toReach, waitingLine };
