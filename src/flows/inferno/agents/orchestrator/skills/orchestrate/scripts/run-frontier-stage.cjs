'use strict';

/**
 * Where an item a builder took stands, for `frontier`: `ready` means one thing, dispatch this, so
 * an item with a builder line or a review is never ready. It is
 *
 *   dispatched   its current dispatch is not accepted: its builder runs, or has to be sent again
 *                on a resume, by the dispatch-log the line prints, narrowed to the files it was
 *                (`--owns`). One no builder takes prints its accept instead. A builder line with no record
 *                in this tree's cache, as after a move, reads the same while no review of the item exists;
 *   built        its dispatch is accepted, and it owes its verify-item and commit, its review
 *                record or its integrate; or its review says fix, and the ladder's line names who
 *                takes it.
 *
 * An item whose ladder ended at the user is `blocked`, which run-frontier.cjs prints on its own.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { currentRecords, itemsOf } = require('./run-dispatch.cjs');
const { dirtyFiles } = require('./run-dirt.cjs');
const { grantedToOthers } = require('./run-grant.cjs');
const { owedReviews, nextLines } = require('./run-review.cjs');
const { notedRanges, qualityPath } = require('./run-review-quality.cjs');
const { reviewPath } = require('./run-review-file.cjs');
const { dispatchClaims, specOwned } = require('./run-review-span.cjs');
const { landsAfter } = require('./run-release.cjs');
const { builderLines } = require('./run-manifest-paths.cjs');
const { reviewLands } = require('./state-review.cjs');
const { acceptDispatchCall, itemDispatchCall } = require('./run-call.cjs');

const VERIFY = 'verify-item and commit';
const RECORD = 'review record';
const INTEGRATE = 'integrate';

/** Whether a reviewer of the item was sent, or wrote its file, or its review is on the ledger. */
function reviewed(tree, intentId, item) {
  return Boolean(item.review) || notedRanges(tree, intentId, item.id).length > 0 ||
    [reviewPath(intentId, item.id), qualityPath(intentId, item.id)].some((file) => fs.existsSync(path.join(tree, file)));
}

/** What an item owes whose dispatch is accepted, or whose review stands with no dispatch on record. */
function owes(tree, ledger, intentId, item, { config, configFile }) {
  const files = [...(item.ownership.editable || []), ...dispatchClaims(tree, intentId, item.id)];
  if (dirtyFiles(tree).some((file) => lib.ownedBy(file, files, tree))) return VERIFY;
  if (reviewLands(item.review)) {
    try {
      return owedReviews(tree, ledger, [item.id], { intent: intentId, config: configFile }).length === 0 ? INTEGRATE : RECORD;
    } catch (error) {
      // With no merge base nothing says what the review left unread. Its review step names the base to
      // fetch, and one item's missing base never hides where the others stand.
      if (error.code !== 'NO_MERGE_BASE') throw error;
      return RECORD;
    }
  }
  if (reviewed(tree, intentId, item)) return RECORD;
  // Required here, not at the top: run-item-proof loads run-intents, which loads run-frontier, which loads this file.
  const { proofAtHead, readItemProof } = require('./run-item-proof.cjs');
  const proof = readItemProof(tree, intentId, item.id);
  return proof && proof.passed === true && proofAtHead(tree, intentId, item.id, config).state === 'current' ? RECORD : VERIFY;
}

/** The end of a dispatched line, the way out of a dispatch whose builder is gone: the dispatch-log of its items `ids`, for the builder the item's log line `last` names and the files `owns` it was narrowed to. */
const sendAgain = (tree, intentId, ids, last, owns = []) =>
  `; when no builder runs on it, send it again: ${itemDispatchCall(tree, intentId, ids, last ? last[3] : '<tier>', last ? last[4] : '<agent>', owns)}`;

/** The end of the dispatched line of the open `record`: its accept where no builder takes it, else the dispatch-log it was made with, without the items of it that are `waiting`. */
function wayOut(tree, intentId, record, last, waiting) {
  if (record.tier === 'none') {
    return `; accept it, with the files the step that asked for it names or with none: ${acceptDispatchCall(tree, record.dispatchId, '[]')}`;
  }
  // `withheld`, empty or not, tells a narrowed record from a whole one (run-grant.cjs).
  const { editable, withheld } = record.assignment.ownership;
  const [held, free] = [true, false].map((waits) => itemsOf(record).filter((id) => waiting.has(id) === waits));
  const [theirs, ours] = [held, free].map((ids) => ids.flatMap((id) => specOwned(tree, intentId, id)));
  const others = [...theirs, ...grantedToOthers(record, free)];
  const owns = editable.filter((entry) => !lib.ownedBy(entry, others, tree) || lib.ownedBy(entry, ours, tree));
  return sendAgain(tree, intentId, free, last, withheld ? owns : []);
}

/**
 * The stage of one started item: `state`, the `lines` frontier prints, and its `detail` for --json, the `dispatch_id` or what it `owes`.
 * `records` are the tree's current dispatch records of the intent and `lines` its builder log lines.
 */
function stageOf(tree, ledger, intentId, item, { inGit, records, lines, waiting, ...host }) {
  const record = records.find((entry) => itemsOf(entry).includes(item.id));
  const [last] = lines.filter((fields) => fields[2] === item.id).slice(-1);
  if (record && record.phase !== 'accepted') {
    const way = wayOut(tree, intentId, record, last, waiting);
    return { state: 'dispatched', detail: { dispatch_id: record.dispatchId }, lines: [`dispatched ${item.id}: its dispatch ${record.dispatchId} is not accepted${way}`] };
  }
  if (item.review === 'fix') return { state: 'built', detail: { owes: 'correction' }, lines: nextLines(tree, intentId, item, host.config) };
  if (inGit && !record && !reviewed(tree, intentId, item)) {
    // A line the runner before signed records wrote ends before the dispatch id: its moment names it.
    const id = last[6] || last[0];
    const way = sendAgain(tree, intentId, (last[5] ? last[5].split(',') : [item.id]).filter((one) => !waiting.has(one)), last);
    return { state: 'dispatched', detail: { dispatch_id: id }, lines: [`dispatched ${item.id}: its dispatch ${id} is not accepted, and this tree holds no record of it${way}`] };
  }
  const owed = inGit ? owes(tree, ledger, intentId, item, host) : reviewLands(item.review) ? INTEGRATE : RECORD;
  const first = owed === INTEGRATE ? landsAfter(tree, lib.findIntent(ledger, intentId), item.id) : [];
  return { state: 'built', detail: { owes: owed }, lines: [`built ${item.id} owes its ${owed}${first.length > 0 ? `, after ${first.join(' and ')}` : ''}`] };
}

/** The stage of every item of `items`, each one a builder took, by its id. `host` holds the config, the file it was read from and the ids of the items that are `waiting`. */
function stages(tree, ledger, intentId, items, host) {
  if (items.length === 0) return new Map();
  // A tree outside git, or with no commit yet, keeps no dispatch, no commit and no proof: there the ledger alone speaks.
  const inGit = lib.git(tree, ['rev-parse', '--verify', '-q', 'HEAD'], { tolerate: true }) !== null;
  const records = inGit ? currentRecords(tree).filter((record) => record.assignment.intent === intentId) : [];
  const lines = inGit ? builderLines(tree, intentId) : [];
  return new Map(items.map((item) => [item.id, stageOf(tree, ledger, intentId, item, { ...host, inGit, records, lines })]));
}

module.exports = { stages };
