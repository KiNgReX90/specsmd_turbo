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
 *
 * The calls start with a dispatch-log, which refuses each change no dispatch made since the last one of the
 * tree (run-dispatch-doors.cjs). Both read that change here (`undispatched`), so what is put back is what that
 * door holds the tree to, and what it refuses beside the item is named before the first call.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const dispatch = require('./run-dispatch.cjs');
const { commitHolding, foldRanges, foldReader, heldAt } = require('./run-fold.cjs');
const { exactPath, grantCalls } = require('./run-grant.cjs');
const { besideReader, claimsOf, ownershipOverlaps } = require('./run-peers.cjs');
const { joinCall } = require('./run-peer-refusals.cjs');
const { commitsSince } = require('./run-review-commits.cjs');
const { integratedBefore } = require('./run-sibling.cjs');
const { namePaths } = require('./run-tree-read.cjs');
const { acceptDispatchCall, chainDispatchCall, shellPath, verifyItemCall } = require('./run-call.cjs');

const ID = '<dispatch_id>';

/** The accepted records of other items whose frozen ownership covers a path, as a function of the path. */
function ownersOf(tree, own, peers) {
  const others = peers.filter((record) => !own.ids.has(record.dispatchId))
    .map((record) => ({ record, owns: lib.owner(record.assignment.ownership.editable, tree) }));
  return (file) => others.filter(({ owns }) => owns(file)).map(({ record }) => record);
}

/**
 * Whether a grant of a path on a dispatch of the item logged now would pass its check (checkBeside in run-grant.cjs), as
 * a function of the path: what no path changes is read once for all of them (`besideReader`).
 */
function grantReader(tree, own, { peers, open, now }) {
  const fresh = {
    dispatchId: ID, phase: 'started', previous: [own.record.dispatchId], assignment: { ...own.record.assignment, ownership: { editable: [] } },
    beforeSnapshot: { ...now, seq: Number.MAX_SAFE_INTEGER },
  };
  const next = { ...own, members: [fresh, ...own.members] };
  const beside = besideReader(tree, next, peers, open, now);
  return (file) => exactPath(file, tree) && !beside(file, (run) => integratedBefore(tree, next, run, file, fresh));
}

const them = (files) => (files.length > 1 ? 'them' : 'it');

/** The line of the paths in `files` a dispatch of the item claimed outside its ownership. A path no grant takes goes into the item's spec first. */
function claimedLine(tree, own, files) {
  const mine = dispatch.itemsOf(own.record);
  const barred = files.filter((file) => !exactPath(file, tree));
  const planned = barred.length > 0 ? `A grant takes no ${barred.join(', ')}: the planner adds it to the item's ownership.editable first. ` : '';
  const takers = (file) => own.members.filter((member) => claimsOf([member]).has(file));
  const calls = [chainDispatchCall(tree, own.record.assignment.intent, mine, false),
    ...files.filter((file) => exactPath(file, tree)).flatMap((file) => grantCalls(tree, ID, own.record, file, takers(file))),
    acceptDispatchCall(tree, ID, '[]'), verifyItemCall(tree, mine)];
  return `outside ${files.join(', ')}: a dispatch of ${mine.join(', ')} claims ${them(files)} outside its ownership. ${planned}` +
    `A dispatch no builder takes moves ${them(files)} into that ownership: run ${calls.join('; then ')}`;
}

/** The line of the paths in `files` that changed while `owner`'s own attempts ran and that their accepts left out, `current` the tree's current records. */
function leftOutLine(tree, own, owner, files, current) {
  const theirs = dispatch.itemsOf(owner);
  const { editable } = owner.assignment.ownership;
  const beside = current.find((record) => record.phase !== 'accepted' && ownershipOverlaps(record.assignment.ownership.editable, editable, tree));
  const wait = beside ? `Once dispatch ${beside.dispatchId} for ${dispatch.itemsOf(beside).join(', ')} is accepted, which is still open and shares ` +
    'its ownership, run ' : 'Run ';
  const calls = [chainDispatchCall(tree, owner.assignment.intent, theirs, false), acceptDispatchCall(tree, ID, JSON.stringify(files)),
    verifyItemCall(tree, dispatch.itemsOf(own.record))];
  return `outside ${files.join(', ')}: changed while dispatch ${owner.dispatchId} for ${theirs.join(', ')} ran, which owns ${them(files)}, and its ` +
    `accept left ${them(files)} out. A fresh dispatch of ${theirs.join(', ')} whose accept carries ${them(files)} clears it. ${wait}${calls.join('; then ')}`;
}

/** The line of the paths in `files` that `owner` owns and that changed while the item ran and no attempt of the owner did, `free` a `grantReader`. */
function escapeLine(tree, own, owner, files, free) {
  const { intent } = own.record.assignment;
  const mine = dispatch.itemsOf(own.record);
  const [ids, theirs, it] = [mine.join(', '), dispatch.itemsOf(owner).join(', '), them(files)];
  const taken = [acceptDispatchCall(tree, ID, JSON.stringify(files)), verifyItemCall(tree, mine)];
  const chain = [joinCall(tree, intent, mine, own.before.seq, owner, false), ...taken].join('; then ');
  const granted = files.every(free)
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
  const [ownersAt, free, found] = [ownersOf(tree, own, view.peers), grantReader(tree, own, view), dispatch.listed(tree, own.before)];
  const add = (owners, owner, file) => owners.set(owner, [...(owners.get(owner) || []), file]);
  for (const file of outside.filter((entry) => flagged.has(entry))) {
    const changes = flagged.get(file);
    const owners = ownersAt(file);
    const across = owners.find((owner) => changes.every((change) => change.ran.includes(owner.dispatchId)));
    if (across) add(left, across, file);
    else if (owners.length > 0 && changes[0].during && !dispatch.same(found, view.now, file)) add(escaped, owners[0], file);
  }
  const current = left.size > 0 ? dispatch.currentRecords(tree) : [];
  return [
    ...(claimed.length > 0 ? [claimedLine(tree, own, claimed)] : []),
    ...[...left].map(([owner, files]) => leftOutLine(tree, own, owner, files, current)),
    ...[...escaped].map(([owner, files]) => escapeLine(tree, own, owner, files, free)),
  ];
}

/** The chmod that gives `file` the executable bit of its snapshot's `entry`, or null where `mode`, what it has otherwise, says the same. */
const bitCall = (file, entry, mode) => (Boolean(mode & 0o111) === entry.executable ? null : `chmod ${entry.executable ? '+' : '-'}x ${shellPath(file)}`);

/**
 * How to put each of `files` back to what the snapshot `held` has there: from a commit on HEAD's own line that holds the
 * bytes, or by their hash, and its executable bit where that leaves another. A path that folds of `base` alone changed on
 * that line since goes back to what HEAD holds, so what the base brought in stands: `folded` (`foldReader`) tells, of the tree `now`.
 */
function putBack(tree, held, files, now = null, folded = null) {
  return files.map((file) => {
    if (folded && folded(held, now, file, true)) {
      return lib.git(tree, ['ls-tree', 'HEAD', '--', file]) ? `git checkout ${lib.git(tree, ['rev-parse', 'HEAD'])} -- ${shellPath(file)}` : `delete ${shellPath(file)}`;
    }
    const entry = dispatch.entryIn(dispatch.listed(tree, held), file);
    if (!entry) return `delete ${shellPath(file)}`;
    if (entry.kind !== 'file') return `put the ${entry.kind === 'symlink' ? 'link' : 'submodule'} ${file} back as it was`;
    const commit = commitHolding(tree, held.head_sha, file, entry.hash);
    if (commit) {
      const [mode] = lib.git(tree, ['ls-tree', commit, '--', file]).split(' ');
      return [`git checkout ${commit} -- ${shellPath(file)}`, bitCall(file, entry, Number.parseInt(mode, 8))].filter(Boolean).join(' && ');
    }
    const stat = fs.lstatSync(path.join(tree, file), { throwIfNoEntry: false });
    return [`put ${file} back to the bytes of sha256 ${entry.hash}`, bitCall(file, entry, stat ? stat.mode : 0)].filter(Boolean).join(' and run ');
  }).join(' and ');
}

/** What changed in the tree `now` since `last`, the newest snapshot of its dispatches, but for the ledger and what a fold made, as `folded` tells: what dispatch-log refuses. Of the paths `only` takes, asked first, since `folded` reads each commit that changed its path. */
function undispatched(last, now, folded, only = () => true) {
  return dispatch.snapshotDelta(last, now).filter((file) => !lib.inLedger(file) && only(file) && !folded(last, now, file));
}

/** The snapshot a late edit of the item `own` describes goes back to: the one dispatch-log holds the tree to, or the item's accept once it holds the tree to none. */
const lastBefore = (tree, own) => dispatch.lastSnapshot(tree, dispatch.currentRecords(tree)) || dispatch.listed(tree, own.record.acceptedSnapshot);

/**
 * The paths among `files` that came in since the snapshot `last` with a commit that names an item of the ledger in its
 * `Item:` trailer, and `text`, those commits and the carry of the items' intents. A dispatch another machine ran may hold
 * that work. A commit that holds a path as `last` does brought nothing in: it landed what a dispatch here made. One a fold
 * of `base` brought in is the base's, whoever dispatched it. An id that two intents hold is read as one of `intent`.
 */
function cameIn(tree, intent, files, last, base) {
  if (files.length === 0) return { files, text: '' };
  const { intents } = lib.readLedger(tree);
  const holds = (entry, id) => entry.items.some((item) => item.id === id);
  const intentOf = (id) => (intents.filter((entry) => holds(entry, id)).sort((one, other) => Number(other.id === intent) - Number(one.id === intent))[0] || {}).id;
  const tips = foldRanges(tree, last.head_sha, base).map(({ tip }) => tip);
  const folded = new Set(tips.length > 0 ? lib.gitLines(tree, ['rev-list', ...tips, '--not', last.head_sha]) : []);
  const landed = commitsSince(tree, last.head_sha).reverse().filter(({ commit }) => !folded.has(commit))
    .map(({ commit, sha, items, files: changed }) => ({ commit, sha, items: items.filter(intentOf), changed: changed.filter((file) => files.includes(file)) }))
    .filter(({ items }) => items.length > 0)
    .map((entry) => ({ ...entry, changed: entry.changed.filter((file) => !heldAt(tree, entry.commit, file, dispatch.identity(last, file))) }))
    .filter(({ changed }) => changed.length > 0);
  const brought = [...new Set(landed.flatMap(({ changed }) => changed))].sort();
  const theirs = [...new Set(landed.flatMap(({ items }) => items.map(intentOf)))];
  return {
    files: brought,
    text: brought.length === 0 ? '' : `${namePaths(brought)} came in with ${namePaths(landed.map(({ sha, items }) => `commit ${sha} of ${items.join(' and ')}`))}. ` +
      theirs.map((id) => dispatch.carryOver(tree, id)).join('; '),
  };
}

/**
 * What the calls of a refusal over `files`, changed accepted paths of `own`'s record, meet in the tree `now`, while no
 * dispatch is open. `along` are the paths no other item owns or claims in `editable`, what a dispatch of the item logged now
 * owns, that changed since its accept: one dispatch carries them with `files`, where a second would cost a second walk.
 * One the last dispatch left on the bytes the item first found stays out, since accept-dispatch finds no change there to take.
 * `lines` name the rest dispatch-log refuses. What came in with an item goes by the carry first, and dispatch-log says
 * what to do when there is none: put back here, it would no longer be refused, and that dispatch-log shuts the carry out.
 * Any other path is another item's late edit or nobody's, set aside until the calls are through.
 */
function besides(tree, own, files, editable, now, base) {
  const records = dispatch.currentRecords(tree);
  const last = dispatch.lastSnapshot(tree, records);
  if (!last || records.some((record) => record.phase !== 'accepted')) return { along: [], lines: [] };
  const folded = foldReader(tree, base);
  const since = undispatched(last, now, folded);
  const carried = cameIn(tree, own.record.assignment.intent, since, last, base);
  const accepted = dispatch.listed(tree, own.record.acceptedSnapshot);
  const others = records.filter((record) => !own.ids.has(record.dispatchId))
    .flatMap((record) => [...record.assignment.ownership.editable, ...dispatch.effective(tree, record).claimed]);
  const found = dispatch.listed(tree, own.before);
  const along = undispatched(accepted, now, folded, (file) => !own.claimed.includes(file) && !carried.files.includes(file) &&
    lib.ownedBy(file, editable, tree) && !lib.ownedBy(file, others, tree) && (since.includes(file) || !dispatch.same(found, now, file)));
  const refused = since.filter((file) => !files.includes(file) && !along.includes(file));
  const [theirs, aside] = [refused.filter((file) => carried.files.includes(file)), refused.filter((file) => !carried.files.includes(file))];
  const none = [...(carried.files.some((file) => files.includes(file)) ? ['the calls here hold'] : []),
    ...(theirs.length > 0 ? [`dispatch-log refuses ${theirs.join(', ')} and says how to set ${them(theirs)} aside`] : [])].join(', and ');
  return {
    along,
    lines: [
      ...(carried.text ? [`${carried.text}; that goes before any dispatch-log here, which refuses the carry once it is recorded, and verify-item again after it. ` +
        `When none did, ${none}`] : []),
      ...(aside.length > 0 ? [`dispatch-log refuses ${aside.join(', ')} as well, changed since the last dispatch of this tree (seq ${last.seq}): ` +
        `keep a copy and set ${them(aside)} aside until these calls are through: ${putBack(tree, last, aside, now, folded)}`] : []),
    ],
  };
}

/** What the refusal says of the paths `along` of `besides`. */
const alongWords = (own, along) => `${along.join(', ')}, which ${dispatch.itemsOf(own.record).join(', ')} owns and no accept of it lists, changed too. ` +
  `If this item wrote ${them(along)}, ${along.length > 1 ? 'they go' : 'it goes'} along`;

/**
 * The refusal of accepted bytes that changed at `files` since the accept of `own`'s record, with no
 * dispatch, fold or sibling to explain them. A dispatch-log run now would take a correction already
 * made into its baseline, where no record can claim it, so the way back puts the bytes back first, to what
 * the last dispatch of the tree left, which is what dispatch-log holds the tree to. A change that dispatch
 * left there itself is not put back, nor is one a fold alone made since, or dispatch-log refuses that: a dispatch no
 * builder takes carries it. A put-back over a commit may take out what a fold brought in as well, so a copy is kept.
 * `now` is the tree as verify-item reads it, `base` the branch whose fold is the base's, `along` and `lines` what
 * `besides` told of `files`, and `more` says what else changed since, on a line of its own.
 */
function changedSinceAccept(tree, own, changed, now, base, { along, lines }, more = '') {
  const mine = dispatch.itemsOf(own.record);
  const last = lastBefore(tree, own);
  const folded = foldReader(tree, base);
  const files = [...changed, ...along];
  const late = files.filter((file) => !dispatch.same(last, now, file) && !folded(last, now, file));
  const left = files.filter((file) => !late.includes(file));
  const brought = left.filter((file) => !dispatch.same(last, now, file));
  const log = chainDispatchCall(tree, own.record.assignment.intent, mine, false);
  const ends = `${acceptDispatchCall(tree, ID, JSON.stringify(files))}; then ${verifyItemCall(tree, mine)}${more && `\n${more}`}`;
  const leftSo = (some) => `The last dispatch of this tree (seq ${last.seq}) left ${some} so` +
    `${brought.length > 0 ? ` but for what a fold brought into ${brought.join(', ')} since` : ''}, and`;
  const way = late.length > 0
    ? `${left.length > 0 ? `${leftSo(left.join(', '))} that stays. ` : ''}Keep a copy of ${late.join(', ')}. A correction already made is set aside first: ` +
      `${putBack(tree, last, late, now, folded)}, then run ${log}; then put the copy back and, with the dispatch_id it prints, ${ends}`
    : `${leftSo(them(left))} nothing is put back. When the change is right, a dispatch no builder takes carries ${them(files)}: run ${log}; ` +
      `then, with the dispatch_id it prints, ${ends}`;
  return dispatch.refuse([`accepted dispatch bytes changed at ${changed.join(', ')}: run dispatch-log before a correction resumes the builder, ` +
    'then accept-dispatch its result', ...lines, `${along.length > 0 ? `${alongWords(own, along)}. ` : ''}${way}`].join('\n'));
}

module.exports = {
  alongWords,
  besides,
  cameIn,
  changedSinceAccept, outsideLines, putBack,
  lastBefore,
  undispatched,
};
