'use strict';

/**
 * What verify-item and a grant say of a peer's change they refuse (run-peers.cjs): the dispatch and
 * the attempt of it that made the change, and the calls that clear it, each built by run-call.cjs.
 *
 * Two grounds. A peer that ran beside the item at a path the item claims or owns is an overlap: one
 * dispatch over the items of both joins the two histories. A peer that claims a path outside its
 * own ownership answers for it itself, and its own verify-item names the path: a grant on a fresh
 * dispatch of the peer moves the path into its ownership. No builder follows either dispatch, so
 * both are logged with `--no-builder`.
 */

const lib = require('./run-lib.cjs');
const dispatch = require('./run-dispatch.cjs');
const { acceptDispatchCall, chainDispatchCall, verifyItemCall } = require('./run-call.cjs');
const { exactPath, grantCalls } = require('./run-grant.cjs');

/**
 * The one dispatch-log that builds the items `mine` of a dispatch, whose first baseline is `first`
 * on the tree's sequence, and the items of `other` as one chain, the one whose first baseline came
 * first leading; without `builder` it only joins the two. The refusals of grant, verify-item and
 * dispatch-log all print it, so they never drift.
 */
function joinCall(tree, intent, mine, first, other, builder = true) {
  const theirs = dispatch.itemsOf(other);
  const ahead = first <= dispatch.effective(tree, other).before.seq;
  return chainDispatchCall(tree, intent, ahead ? [...mine, ...theirs] : [...theirs, ...mine], builder);
}

/** Which attempt of a lineage a run was, when it is not the lineage's current record, and its stretch of the tree's sequence. */
function attemptOf({ peer, member, start, end }) {
  const attempt = member.dispatchId === peer.dispatchId ? '' : `its attempt ${member.dispatchId}, `;
  return `(${attempt}seq ${start} to ${end})`;
}

/** The refusal of a change to `file` that `run`, a peer's run, made beside the item `own` describes. */
function overlapRefusal(tree, own, run, file) {
  const { peer } = run;
  const mine = dispatch.itemsOf(own.record);
  return dispatch.refuse(`dispatch ownership overlaps at ${file} with dispatch ${peer.dispatchId} ${attemptOf(run)}: one dispatch-log ` +
    'over the items of both joins the two histories, so the items are one chain from then on. ' +
    `Run ${joinCall(tree, own.record.assignment.intent, mine, own.before.seq, peer, false)}; then, with the dispatch_id it prints, ` +
    `${acceptDispatchCall(tree, '<dispatch_id>', '[]')}; then ${verifyItemCall(tree, mine)}`);
}

/** Whether the ledger holds an item of `record` with no review recorded. An intent that left the ledger owes none. */
function reviewOwed(tree, record) {
  const intent = lib.readLedger(tree).intents.find((entry) => entry.id === record.assignment.intent);
  return Boolean(intent) && intent.items.some((item) => dispatch.itemsOf(record).includes(item.id) && !item.review);
}

/**
 * The refusal of every path in `strays` that a peer claims outside its ownership, each as
 * `{ run, file }`: per peer the paths each of its attempts took, and the calls that move them into
 * its ownership. A path a grant never takes goes into the peer's spec first.
 */
function strayRefusal(tree, own, strays) {
  const peers = new Map();
  for (const { run, file } of strays) {
    const attempts = peers.get(run.peer.dispatchId) || new Map();
    const taken = attempts.get(run.member.dispatchId) || { run, files: new Set() };
    taken.files.add(file);
    peers.set(run.peer.dispatchId, attempts.set(run.member.dispatchId, taken));
  }
  const told = [...peers.values()].map((attempts) => {
    const [{ run: { peer } }] = attempts.values();
    const ids = dispatch.itemsOf(peer);
    const files = [...new Set([...attempts.values()].flatMap((taken) => [...taken.files]))].sort();
    const claims = [...attempts.values()].map((taken) => `dispatch ${peer.dispatchId} for ${ids.join(', ')} claims ` +
      `${[...taken.files].sort().join(', ')} outside its ownership ${attemptOf(taken.run)}`);
    const owed = reviewOwed(tree, peer) ? `review that item first, its verify-item names ${files.length > 1 ? 'each file' : 'the file'}. ` : '';
    const barred = files.filter((file) => !exactPath(file, tree));
    const planned = barred.length > 0 ? `A grant takes no ${barred.join(', ')}: the planner adds it to the item's ownership.editable first. ` : '';
    const takers = (file) => [...attempts.values()].filter((taken) => taken.files.has(file)).map((taken) => taken.run.member);
    const calls = [...files.filter((file) => exactPath(file, tree)).flatMap((file) => grantCalls(tree, '<dispatch_id>', peer, file, takers(file))), acceptDispatchCall(tree, '<dispatch_id>', '[]')];
    return `${claims.join('; ')}: ${owed}${planned}A dispatch no builder takes moves ${files.length > 1 ? 'them' : 'it'} into that ownership. ` +
      `Run ${chainDispatchCall(tree, peer.assignment.intent, ids, false)}; then, with the dispatch_id it prints, ${calls.join('; then ')}`;
  });
  return dispatch.refuse(`${told.join('; then, for the next, ')}; then ${verifyItemCall(tree, dispatch.itemsOf(own.record))}`);
}

module.exports = { attemptOf, joinCall, overlapRefusal, strayRefusal };
