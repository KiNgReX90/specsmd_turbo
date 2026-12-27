'use strict';

/**
 * What verify-item says of a path outside the item, or of accepted bytes that changed since, with
 * the calls that clear it (run-attribute.cjs), each built by run-call.cjs.
 *
 * A path a dispatch of the item claimed outside its ownership takes a grant on a dispatch no builder
 * takes. A change nobody claims is outside every item that does not own the path. One the owner's own
 * attempts ran across is a path their accepts left out, and a fresh dispatch of the owner carries it.
 * Any other made while the item ran, at a path another item owns, is the item's own escape, or the
 * put-back of a hand edit its first baseline holds. No record can claim the second: one dispatch over
 * the item and the owner clears it, or, once the owner landed its own change, a grant.
 */

const lib = require('./run-lib.cjs');
const dispatch = require('./run-dispatch.cjs');
const { commitHolding } = require('./run-fold.cjs');
const { exactPath, grantCalls } = require('./run-grant.cjs');
const { besideAt, claimsOf, ownershipOverlaps } = require('./run-peers.cjs');
const { joinCall } = require('./run-peer-refusals.cjs');
const { integratedBefore } = require('./run-sibling.cjs');
const { acceptDispatchCall, chainDispatchCall, shellPath, verifyItemCall } = require('./run-call.cjs');

const ID = '<dispatch_id>';

/** The accepted records of other items whose frozen ownership covers `file`. */
const ownersOf = (tree, own, peers, file) => peers.filter((record) => !own.ids.has(record.dispatchId) &&
  lib.ownedBy(file, record.assignment.ownership.editable, tree));

/** Whether a grant of `file` on a dispatch of the item logged now would pass its check (checkBeside in run-grant.cjs). */
function grantFree(tree, own, file, { peers, open, now }) {
  if (!exactPath(file)) return false;
  const fresh = {
    dispatchId: ID, phase: 'started', previous: [own.record.dispatchId], assignment: { ...own.record.assignment, ownership: { editable: [] } },
    beforeSnapshot: { ...now, seq: Number.MAX_SAFE_INTEGER },
  };
  const next = { ...own, members: [fresh, ...own.members] };
  return !besideAt(tree, next, file, peers, open, now, (run) => integratedBefore(tree, next, run, file, fresh));
}

const them = (files) => (files.length > 1 ? 'them' : 'it');

/** The line of the paths in `files` a dispatch of the item claimed outside its ownership. A path no grant takes goes into the item's spec first. */
function claimedLine(tree, own, files) {
  const mine = dispatch.itemsOf(own.record);
  const barred = files.filter((file) => !exactPath(file));
  const planned = barred.length > 0 ? `A grant takes no ${barred.join(', ')}: the planner adds it to the item's ownership.editable first. ` : '';
  const takers = (file) => own.members.filter((member) => claimsOf([member]).has(file));
  const calls = [chainDispatchCall(tree, own.record.assignment.intent, mine, false),
    ...files.filter(exactPath).flatMap((file) => grantCalls(tree, ID, own.record, file, takers(file))),
    acceptDispatchCall(tree, ID, '[]'), verifyItemCall(tree, mine)];
  return `outside ${files.join(', ')}: a dispatch of ${mine.join(', ')} claims ${them(files)} outside its ownership. ${planned}` +
    `A dispatch no builder takes moves ${them(files)} into that ownership: run ${calls.join('; then ')}`;
}

/** The line of the paths in `files` that changed while `owner`'s own attempts ran and that their accepts left out. */
function leftOutLine(tree, own, owner, files) {
  const theirs = dispatch.itemsOf(owner);
  const { editable } = owner.assignment.ownership;
  const beside = dispatch.currentRecords(tree)
    .find((record) => record.phase !== 'accepted' && ownershipOverlaps(record.assignment.ownership.editable, editable, tree));
  const wait = beside ? `Once dispatch ${beside.dispatchId} for ${dispatch.itemsOf(beside).join(', ')} is accepted, which is still open and shares ` +
    'its ownership, run ' : 'Run ';
  const calls = [chainDispatchCall(tree, owner.assignment.intent, theirs, false), acceptDispatchCall(tree, ID, JSON.stringify(files)),
    verifyItemCall(tree, dispatch.itemsOf(own.record))];
  return `outside ${files.join(', ')}: changed while dispatch ${owner.dispatchId} for ${theirs.join(', ')} ran, which owns ${them(files)}, and its ` +
    `accept left ${them(files)} out. A fresh dispatch of ${theirs.join(', ')} whose accept carries ${them(files)} clears it. ${wait}${calls.join('; then ')}`;
}

/** The line of the paths in `files` that `owner` owns and that changed while the item ran and no attempt of the owner did. */
function escapeLine(tree, own, owner, files, view) {
  const { intent } = own.record.assignment;
  const mine = dispatch.itemsOf(own.record);
  const [ids, theirs, it] = [mine.join(', '), dispatch.itemsOf(owner).join(', '), them(files)];
  const taken = [acceptDispatchCall(tree, ID, JSON.stringify(files)), verifyItemCall(tree, mine)];
  const chain = [joinCall(tree, intent, mine, own.before.seq, owner, false), ...taken].join('; then ');
  const granted = files.every((file) => grantFree(tree, own, file, view))
    ? `; or, since ${theirs} landed ${it}, with a grant that joins nothing: run ` +
      [chainDispatchCall(tree, intent, mine, false), ...files.flatMap((file) => grantCalls(tree, ID, own.record, file)), ...taken].join('; then ')
    : '';
  return `outside ${files.join(', ')}: changed while ${ids} ran and no dispatch claims the change, and ${theirs} owns ${it}. ` +
    `If the builder of ${ids} made it, take it back. An edit made before the first dispatch-log of ${ids} and put back since stays in ` +
    `that baseline, and one dispatch over both items whose accept carries ${it} clears it: run ${chain}${granted}`;
}

/**
 * The lines that clear the paths in `outside`: one over those a dispatch of the item claimed, and per
 * owner one over those nobody claims by `flagged` (run-peers.cjs). A path the tree holds on the bytes
 * of the item's first baseline gets no escape line. `view` is what the item was read against: the
 * accepted `peers`, the `open` records and the tree `now`.
 */
function outsideLines(tree, own, outside, flagged, view) {
  const claimed = outside.filter((file) => own.claimed.includes(file));
  const [left, escaped] = [new Map(), new Map()];
  const add = (owners, owner, file) => owners.set(owner, [...(owners.get(owner) || []), file]);
  for (const file of outside.filter((entry) => flagged.has(entry))) {
    const changes = flagged.get(file);
    const owners = ownersOf(tree, own, view.peers, file);
    const across = owners.find((owner) => changes.every((change) => change.ran.includes(owner.dispatchId)));
    if (across) add(left, across, file);
    else if (owners.length > 0 && changes[0].during && !dispatch.same(dispatch.listed(tree, own.before), view.now, file)) add(escaped, owners[0], file);
  }
  return [
    ...(claimed.length > 0 ? [claimedLine(tree, own, claimed)] : []),
    ...[...left].map(([owner, files]) => leftOutLine(tree, own, owner, files)),
    ...[...escaped].map(([owner, files]) => escapeLine(tree, own, owner, files, view)),
  ];
}

/** How to put each of `files` back to the bytes the snapshot `held` has: from a commit on HEAD's own line that holds them, or by their hash. */
function putBack(tree, held, files) {
  return files.map((file) => {
    const entry = dispatch.entryIn(dispatch.listed(tree, held), file);
    if (!entry) return `delete ${file}`;
    if (entry.kind !== 'file') return `put the ${entry.kind === 'symlink' ? 'link' : 'submodule'} ${file} back as it was`;
    const commit = commitHolding(tree, held.head_sha, file, entry.hash);
    return commit ? `git checkout ${commit} -- ${shellPath(file)}` : `put ${file} back to the bytes of sha256 ${entry.hash}`;
  }).join(' and ');
}

/**
 * The refusal of accepted bytes that changed at `files` since the accept of `own`'s record, with no
 * dispatch, fold or sibling to explain them. A dispatch-log run now would take a correction already
 * made into its baseline, where no record can claim it, so the way back puts the bytes back first, to what
 * the last dispatch of the tree left, which is what dispatch-log holds the tree to. A change that dispatch
 * left there itself is not put back, or dispatch-log refuses that: a dispatch no builder takes carries it.
 * `now` is the tree as verify-item reads it, and `more` says what else changed since, on a line of its own.
 */
function changedSinceAccept(tree, own, files, now, more = '') {
  const mine = dispatch.itemsOf(own.record);
  const last = dispatch.lastSnapshot(tree, dispatch.currentRecords(tree)) || own.record.acceptedSnapshot;
  const late = files.filter((file) => !dispatch.same(dispatch.listed(tree, last), now, file));
  const log = chainDispatchCall(tree, own.record.assignment.intent, mine, false);
  const ends = `${acceptDispatchCall(tree, ID, JSON.stringify(files))}; then ${verifyItemCall(tree, mine)}${more && `\n${more}`}`;
  const way = late.length > 0
    ? `A correction already made is set aside first: ${putBack(tree, last, late)}, then run ${log}; then make the correction again and, with the dispatch_id it prints, ${ends}`
    : `The last dispatch of this tree (seq ${last.seq}) left ${them(files)} so, and nothing is put back. When the change is right, a dispatch no builder takes carries ${them(files)}: run ${log}; then ${ends}`;
  return dispatch.refuse(`accepted dispatch bytes changed at ${files.join(', ')}: run dispatch-log before a correction resumes the builder, ` +
    `then accept-dispatch its result\n${way}`);
}

module.exports = { changedSinceAccept, outsideLines, putBack };
