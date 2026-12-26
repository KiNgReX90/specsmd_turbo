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
 * An accept is work on the items it brought a file of. One it brought none of waits like an item nobody took, with those
 * behind it, and a dispatch of the others leaves it out, so its own goes out once the piece is there (`leaves`).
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
const { ledgerAt } = require('./run-base.cjs');
const { integrateCall } = require('./run-call.cjs');
const { coveredItems, currentRecords, itemsOf, lastRecord } = require('./run-dispatch.cjs');
const { dirtyFiles } = require('./run-dirt.cjs');
const { grantedFor } = require('./run-grant.cjs');
const { dependencies, startedItems } = require('./run-manifest-paths.cjs');
const { reviewPath } = require('./run-review-file.cjs');
const { attemptsBehind, specOwned } = require('./run-review-span.cjs');
const { isBlocked } = require('./run-review-ladder.cjs');
const { apart } = require('./run-state-dir.cjs');
const { heldBy, shippedIn, waitsOn } = require('./state-holds.cjs');
const { isClosed } = require('./state-ledger.cjs');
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

/**
 * Whether what a builder made of an item was taken in: a dispatch of it was accepted with a file, one of several items with a file this
 * one owns, by its spec or as one it reported and this item was granted by name, or it has a review, recorded or only written.
 */
function takenIn(tree, intentId, item) {
  if (item.review || fs.existsSync(path.join(tree, reviewPath(intentId, item.id)))) return true;
  const record = dispatchOf(tree, intentId, item.id);
  if (!record) return false;
  const mine = [...specOwned(tree, intentId, item.id), ...grantedFor([record], item.id)];
  return attemptsBehind(tree, record).some((attempt) => {
    if (attempt.phase !== 'accepted' || !attempt.items.includes(item.id)) return false;
    // A grant by name is no work until the file comes back.
    const idle = (file) => !attempt.reported.includes(file) && attempt.grants.some((entry) => entry.names && entry.path === file);
    return attempt.files.some((file) => attempt.items.length === 1 || (!idle(file) && lib.ownedBy(file, mine, tree)));
  });
}

/** What `make` gives, made on the first question. */
const once = (make) => {
  let made;
  return () => made || (made = make());
};

/**
 * The open items of `intent` that read a piece of another intent, or sit behind one that does, as `tree` has them: `readers`, each
 * of them; `held`, those that wait for it now, their work not taken in; and `heldAt`, whether the item `id` waited at the commit `rev`.
 */
function readersOf(tree, intent, started) {
  const reads = (id) => {
    try {
      return (lib.readItemSpec(tree, intent.id, id).manifest || {}).builds_on;
    } catch (error) {
      return undefined; // whoever takes the item itself is refused over its spec
    }
  };
  const open = once(() => intent.items.filter(({ status }) => !isClosed(status))
    .map((item) => ({ ...item, builds_on: reads(item.id) })));
  const shipped = shippedIn(lib.readLedger(tree));
  const owing = (item) => !started.has(item.id) || !takenIn(tree, intent.id, item);
  const readers = once(() => heldBy(open(), () => false));
  return {
    readers,
    held: once(() => (readers().size === 0 ? readers() : heldBy(open().filter(owing), shipped))),
    heldAt: (rev, id) => {
      const then = ledgerAt(tree, rev);
      return !then || heldBy(open(), shippedIn(then)).has(id);
    },
  };
}

/**
 * What holds each item of `intent` back, as `{ released, begun, holds, leaves }`: whether the item `id` is landed, by
 * `integrated`, or committed, whether a builder took `item`, and the items that hold it back, each as `{ id }`, or with the path both
 * have as `{ id, shares }`, beside each piece of an intent that has not shipped, as `{ intent, path }`. An item a builder went
 * out for waits on no other item, also while a correction of one before it is not committed, and on such a piece, its own or that of an item before it,
 * until its work was taken in. One whose builder came back without it is not begun: it waits as before its first dispatch, and on an item its
 * next one would take over from an open dispatch. `leaves` tells whether a dispatch of an item it was batched with goes out without it.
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
  const { readers, held, heldAt } = readersOf(tree, intent, started);
  const openOf = (id) => (dispatchOf(tree, intent.id, id) || { phase: 'accepted' }).phase !== 'accepted';
  const begun = (item) => {
    if (!started.has(item.id) || !readers().has(item.id) || takenIn(tree, intent.id, item)) return started.has(item.id);
    const record = dispatchOf(tree, intent.id, item.id);
    // Left out of a later dispatch of its batch. One this tree has no record of at all, as after a move, may still have its builder.
    if (!record) return lastRecord(tree, intent.id, item.id) === null;
    if (record.phase !== 'accepted') return true;
    const last = attemptsBehind(tree, record).find((attempt) => attempt.phase === 'accepted' && attempt.tier !== 'none' && attempt.items.includes(item.id));
    return !last || !heldAt(last.head, item.id);
  };
  const released = (id) => {
    if (landed(id)) return true;
    if (!byId.has(id) || !apart(tree)) return false;
    if (!beside.has(id)) beside.set(id, committed(tree, intent, byId.get(id), filesOf(id), config));
    return beside.get(id);
  };
  const holds = (item) => {
    const owned = (item.ownership && item.ownership.editable) || [];
    const pieces = waitsOn(item, shipped).map(({ intent: id, path: piece }) => ({ intent: id, path: piece }));
    if (begun(item)) {
      return readers().has(item.id) && held().has(item.id) ? [...item.depends_on.filter((id) => held().has(id)).map((id) => ({ id })), ...pieces] : [];
    }
    const taken = started.has(item.id) ? coveredItems(tree, intent.id, [item.id]).items.filter((id) => id !== item.id && openOf(id)) : [];
    const before = item.depends_on.filter((id) => !released(id));
    const waits = [...[...new Set([...before, ...taken])].map((id) => ({ id })), ...pieces];
    if (!apart(tree)) return waits;
    const shared = [...dependencies(item.id, intent.items)].filter((id) => byId.has(id) && !landed(id) && !waits.some((one) => one.id === id))
      .map((id) => ({ id, shares: filesOf(id).find((file) => owned.some((entry) => lib.overlaps(entry, file, tree))) }));
    return [...waits, ...shared.filter((one) => one.shares)];
  };
  const leaves = (item) => readers().has(item.id) && (!begun(item) || holds(item).length > 0);
  return { released, begun, holds, leaves };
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
