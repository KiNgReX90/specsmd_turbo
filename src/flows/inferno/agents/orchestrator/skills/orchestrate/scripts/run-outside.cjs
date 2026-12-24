'use strict';

/**
 * What verify-item says of a path outside the item, or of accepted bytes that changed since, with
 * the calls that clear it (run-attribute.cjs), each built by run-call.cjs.
 *
 * A change nobody claims is outside every item that does not own the path. One made while the item
 * ran, at a path another item owns, is the item's own escape, or the put-back of a hand edit its
 * first baseline holds. No record can claim the second: one dispatch over the item and the owner
 * clears it, or, once the owner landed its own change, a grant on a dispatch no builder takes.
 */

const lib = require('./run-lib.cjs');
const dispatch = require('./run-dispatch.cjs');
const { commitHolding } = require('./run-fold.cjs');
const { exactPath } = require('./run-grant.cjs');
const { besideAt } = require('./run-peers.cjs');
const { joinCall } = require('./run-peer-refusals.cjs');
const { integratedBefore } = require('./run-sibling.cjs');
const { acceptDispatchCall, chainDispatchCall, grantCall, shellPath, verifyItemCall } = require('./run-call.cjs');

const ID = '<dispatch_id>';

/** The accepted record of another item whose frozen ownership covers `file`, or undefined. */
const ownerOf = (tree, own, peers, file) => peers.find((record) => !own.ids.has(record.dispatchId) &&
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

/**
 * One line per owner of the paths in `outside` that changed while the item ran with no dispatch
 * claiming the change, by `flagged` (run-peers.cjs), and that the tree holds on other bytes than the
 * item's first baseline does. `view` is what the item was read against: the accepted `peers`, the
 * `open` records and the tree `now`.
 */
function escapeLines(tree, own, outside, flagged, view) {
  const owners = new Map();
  for (const file of outside) {
    const [first] = flagged.get(file) || [];
    if (!first || !first.during || dispatch.same(own.before, view.now, file)) continue;
    const owner = ownerOf(tree, own, view.peers, file);
    if (owner) owners.set(owner, [...(owners.get(owner) || []), file]);
  }
  const { intent } = own.record.assignment;
  const mine = dispatch.itemsOf(own.record);
  return [...owners].map(([owner, files]) => {
    const [ids, theirs, it] = [mine.join(', '), dispatch.itemsOf(owner).join(', '), files.length > 1 ? 'them' : 'it'];
    const taken = [acceptDispatchCall(tree, ID, JSON.stringify(files)), verifyItemCall(tree, mine)];
    const chain = [joinCall(tree, intent, mine, own.before.seq, owner, false), ...taken].join('; then ');
    const granted = files.every((file) => grantFree(tree, own, file, view))
      ? `; or, since ${theirs} landed ${it}, with a grant that joins nothing: run ` +
        [chainDispatchCall(tree, intent, mine, false), ...files.map((file) => grantCall(tree, ID, file)), ...taken].join('; then ')
      : '';
    return `outside ${files.join(', ')}: changed while ${ids} ran and no dispatch claims the change, and ${theirs} owns ${it}. ` +
      `If the builder of ${ids} made it, take it back. An edit made before the first dispatch-log of ${ids} and put back since stays in ` +
      `that baseline, and one dispatch over both items whose accept carries ${it} clears it: run ${chain}${granted}`;
  });
}

/** How to put `file` back to the bytes the snapshot `accepted` holds: from a commit on HEAD's own line that holds them, or by their hash. */
function putBack(tree, accepted, file) {
  const entry = dispatch.entryIn(accepted, file);
  if (!entry) return `delete ${file}`;
  if (entry.kind !== 'file') return `put the ${entry.kind === 'symlink' ? 'link' : 'submodule'} ${file} back as it was`;
  const commit = commitHolding(tree, accepted.head_sha, file, entry.hash);
  return commit ? `git checkout ${commit} -- ${shellPath(file)}` : `put ${file} back to the bytes of sha256 ${entry.hash}`;
}

/**
 * The refusal of accepted bytes that changed at `files` since the accept of `own`'s record, with no
 * dispatch, fold or sibling to explain them. A dispatch-log run now would take a correction already
 * made into its baseline, where no record can claim it, so the way back puts the bytes back first.
 */
function changedSinceAccept(tree, own, files) {
  const mine = dispatch.itemsOf(own.record);
  return dispatch.refuse(`accepted dispatch bytes changed at ${files.join(', ')}: run dispatch-log before a correction resumes the builder, ` +
    'then accept-dispatch its result\n' +
    `A correction already made is set aside first: ${files.map((file) => putBack(tree, own.record.acceptedSnapshot, file)).join(' and ')}, ` +
    `then run ${chainDispatchCall(tree, own.record.assignment.intent, mine, false)}; then make the correction again and, with the dispatch_id ` +
    `it prints, ${acceptDispatchCall(tree, ID, JSON.stringify(files))}; then ${verifyItemCall(tree, mine)}`);
}

module.exports = { changedSinceAccept, escapeLines };
