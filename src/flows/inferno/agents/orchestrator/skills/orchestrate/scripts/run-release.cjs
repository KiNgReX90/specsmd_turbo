'use strict';

/**
 * When the items an item depends on let its builder go: the rule `frontier` prints as `waiting` and
 * dispatch-log refuses with.
 *
 * An integrated item always does. In an intent's own worktree a committed one does too: its
 * integrate, its review's mutants and its prove read the commit in a tree beside this one
 * (run-proof-tree.cjs), so the next builder's edits hold none of them back, and the next builder no longer
 * stands still through them. Committed means that its verify-item proof passed and is of what HEAD holds,
 * that no file of it is dirty, and that its ladder has not ended at the user. The primary checkout has no
 * tree beside it, nor has a host without a `worktree.bootstrap` list, so there an item waits for the integrate.
 *
 * A correction may still come for a committed item, and it may need any file that item has: the ones its
 * spec lists and each path a dispatch of it claimed or was granted. So an item that owns one of those
 * waits for the integrate all the same, of an item it depends on through another as well.
 *
 * An item that names a piece of another intent under `builds_on` waits until the tree's own ledger holds that
 * intent as shipped (state-holds.cjs), whatever stands at the piece's path: the fold of the base that brings the
 * completion brings the piece. The items behind it wait on it as on any other. A plan may name the piece only after a
 * builder went out for the item and came back without it, so that dispatch alone lifts no such wait: accepted work does, and a review.
 *
 * Items land in the order they depend on each other, so an integrate of the next one waits for theirs, and every
 * line that names such an integrate as the next step says after which one it is (`landsAfter`, `landLine`).
 *
 * Such a correction may also change a file the next item's builder was told to read. `deltas` names each,
 * from the moment its commit is there until the next builder dispatch of that item takes it along.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { integrateCall } = require('./run-call.cjs');
const { currentRecords, itemsOf } = require('./run-dispatch.cjs');
const { dirtyFiles } = require('./run-dirt.cjs');
const { dependencies, startedItems } = require('./run-manifest-paths.cjs');
const { reviewPath } = require('./run-review-file.cjs');
const { attemptsBehind } = require('./run-review-span.cjs');
const { isBlocked } = require('./run-review-ladder.cjs');
const { apart } = require('./run-state-dir.cjs');
const { shippedIn, waitsOn } = require('./state-holds.cjs');
const { reviewRuleSince } = require('./state-review.cjs');
const { isComplete, isDeferred } = require('./state-transition.cjs');

// Required on use: run-item-proof loads run-intents, which loads run-frontier, which loads this file.
const itemProofs = () => require('./run-item-proof.cjs');

/** Whether item `id` is committed as its passed verify-item read it, with none of `files` edited since. */
function committed(tree, intent, item, files, config) {
  if (isComplete(item.status) || isDeferred(item.status) || isBlocked(item)) return false;
  if (dirtyFiles(tree).some((file) => lib.ownedBy(file, files, tree))) return false;
  const { proofAtHead, readItemProof } = itemProofs();
  const proof = readItemProof(tree, intent.id, item.id);
  return Boolean(proof) && proof.passed === true && proofAtHead(tree, intent.id, item.id, config).state === 'current';
}

/** The record of the last dispatch of item `id` of the intent, or undefined. */
const dispatchOf = (tree, intentId, id) => currentRecords(tree).find((record) => record.assignment.intent === intentId && itemsOf(record).includes(id));

/** Whether what a builder made of an item was taken in: a dispatch of it was accepted, or it has a review, recorded or only written. */
function takenIn(tree, intentId, item) {
  if (item.review || fs.existsSync(path.join(tree, reviewPath(intentId, item.id)))) return true;
  const record = dispatchOf(tree, intentId, item.id);
  return Boolean(record) && attemptsBehind(tree, record).some((attempt) => attempt.phase === 'accepted' && attempt.items.includes(item.id));
}

/**
 * What holds each item of `intent` back, as `{ released, holds }`: whether the item `id` is landed, by
 * `integrated`, or committed, and the items that hold `item` back, each as `{ id }`, or with the path both
 * have as `{ id, shares }`, beside each piece of an intent that has not shipped, as `{ intent, path }`. An item a builder went
 * out for waits on no other item, also while a correction of one before it is not committed, and on such a piece until its work was taken in.
 * `item` carries its `ownership`, its `builds_on` and its review.
 */
function releases(tree, intent, { integrated, config }) {
  const byId = new Map(intent.items.map((item) => [item.id, item]));
  const landed = (id) => byId.has(id) && integrated(byId.get(id));
  const known = new Map();
  /** The files of the item `id`, once per call. */
  const filesOf = (id) => known.get(id) || known.set(id, itemProofs().itemOwns(tree, intent.id, id)).get(id);
  const beside = new Map();
  const shipped = shippedIn(lib.readLedger(tree));
  const started = startedItems(tree, intent.id, intent.items);
  const released = (id) => {
    if (landed(id)) return true;
    if (!byId.has(id) || !apart(tree)) return false;
    if (!beside.has(id)) beside.set(id, committed(tree, intent, byId.get(id), filesOf(id), config));
    return beside.get(id);
  };
  const holds = (item) => {
    const owned = (item.ownership && item.ownership.editable) || [];
    const pieces = waitsOn(item, shipped).map(({ intent: id, path: piece }) => ({ intent: id, path: piece }));
    if (started.has(item.id)) return pieces.length > 0 && !takenIn(tree, intent.id, item) ? pieces : [];
    const waits = [...item.depends_on.filter((id) => !released(id)).map((id) => ({ id })), ...pieces];
    if (!apart(tree)) return waits;
    const shared = [...dependencies(item.id, intent.items)].filter((id) => byId.has(id) && !landed(id) && !waits.some((one) => one.id === id))
      .map((id) => ({ id, shares: filesOf(id).find((file) => owned.some((entry) => lib.overlaps(entry, file, tree))) }));
    return [...waits, ...shared.filter((one) => one.shares)];
  };
  return { released, holds };
}

/**
 * The items that must land before the item `id` of `intent` does: each it depends on that is neither integrated nor in
 * the same landing, `ids`. A completed item that lands again to be proved waits on nothing.
 */
function landsAfter(tree, intent, id, ids = [id]) {
  const { itemIntegrated } = require('./run-frontier.cjs');
  const since = reviewRuleSince(tree);
  const item = intent.items.find((entry) => entry.id === id);
  if (isComplete(item.status)) return [];
  return item.depends_on.filter((one) => !ids.includes(one) && !intent.items.some((entry) => entry.id === one && itemIntegrated(entry, since)));
}

/** The line that names the integrate of the reviewed item `id` as what comes next, and what must land first. */
function landLine(tree, intent, id) {
  const first = landsAfter(tree, intent, id);
  const when = first.length > 0 ? `, once ${first.join(' and ')} ${first.length > 1 ? 'are' : 'is'} integrated,` : '';
  return `then${when} ${integrateCall(tree, id)}`;
}

/**
 * Refuse a landing of `ids` while an item one of them depends on is neither integrated nor in the same
 * landing. `intentOf(id)` finds an item's intent.
 */
function refuseEarly(tree, ids, intentOf) {
  for (const id of ids) {
    const intent = intentOf(id);
    const owed = landsAfter(tree, intent, id, ids);
    if (owed.length === 0) continue;
    throw new lib.RunError(`refusing to integrate ${id}: it depends on ${owed.join(', ')}, which ${owed.length > 1 ? 'are' : 'is'} not integrated, ` +
      `and items land in that order. Run ${integrateCall(tree, owed[0], intent.id)}, then integrate ${id}`, 'WAITING');
  }
}

/** Every path an item's `context` names. */
const contextPaths = ({ context = {} }) => Object.values(context).flatMap((entries) => (Array.isArray(entries) ? entries : []))
  .map((entry) => entry && entry.path).filter(Boolean);

/**
 * The files `item`, which a builder took, reads by its `context` and that changed in the commits since its
 * last builder went out, each of them one of an item it depends on.
 */
function deltas(tree, intent, item) {
  const named = contextPaths(item);
  const above = [...dependencies(item.id, intent.items)];
  const record = named.length > 0 && above.length > 0 && dispatchOf(tree, intent.id, item.id);
  if (!record) return [];
  // A dispatch no builder takes hands nobody a line, so what came before it is still to be told.
  const last = attemptsBehind(tree, record).find((attempt) => attempt.items.includes(item.id) && attempt.tier !== 'none');
  if (!last || !last.head) return [];
  const files = above.flatMap((id) => itemProofs().itemOwns(tree, intent.id, id));
  return lib.gitLines(tree, ['diff', '--name-only', '--no-renames', last.head, 'HEAD'], { tolerate: true })
    .filter((file) => !lib.inLedger(file) && lib.ownedBy(file, named, tree) && lib.ownedBy(file, files, tree));
}

module.exports = { landLine, landsAfter, deltas, dispatchOf, refuseEarly, releases, takenIn };
