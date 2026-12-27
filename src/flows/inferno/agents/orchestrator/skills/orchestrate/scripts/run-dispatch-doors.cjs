'use strict';

/**
 * The two doors a change passes to belong to a dispatch, each read before anything is written.
 *
 * dispatch-log takes the tree as its baseline. A change no dispatch made since the tree's last
 * snapshot would sit in that baseline, where no record can claim it and every older item reads it as
 * nobody's (run-peers.cjs), so dispatch-log refuses it and names the way back. A fold of the base is
 * no such change, an edit its merge makes to a path the base left alone is. While any dispatch is
 * open the change may be that builder's, and its accept and verify-item judge it. A change that came in
 * with a commit that names an item may be a dispatch of another machine, whose records are not here yet: the
 * carry (run-carry.cjs) is named first then, since putting such a change back undoes work that landed.
 *
 * accept-dispatch freezes what a dispatch claims, while a grant may still go on it. A reported path
 * outside its ownership, and a path it owns that changed in its window and is left out of the list,
 * a deletion included, are refused here rather than by a later verify-item. run-dispatch.cjs runs no
 * door of its own, so a record from before them still reads as it did.
 *
 * Before both, dispatch-log refuses an item whose current file is gone while the record it named still
 * stands (`refuseLost`): logged as a first dispatch, it would hide what the attempts before it changed.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const dispatch = require('./run-dispatch.cjs');
const { broken } = require('./run-dispatch-sign.cjs');
const { loggedDispatches } = require('./run-attribute.cjs');
const { foldReader, heldAt } = require('./run-fold.cjs');
const { exactPath, grantCalls } = require('./run-grant.cjs');
const { putBack, undispatched } = require('./run-outside.cjs');
const { ranDuring } = require('./run-peers.cjs');
const { commitsSince } = require('./run-review-commits.cjs');
const { specOwned } = require('./run-review-span.cjs');
const { namePaths } = require('./run-tree-read.cjs');
const { acceptDispatchCall, chainDispatchCall } = require('./run-call.cjs');

/**
 * Refuse a dispatch-log of an item that no current record among `previous` covers and whose logged dispatch still
 * has its record here. The log line is written last, so a dispatch-log stopped halfway leaves none and is no such case.
 */
function refuseLost(tree, intent, items, { previous }) {
  const covered = new Set([...previous.values()].flatMap(dispatch.itemsOf));
  for (const item of items.filter((id) => !covered.has(id))) {
    const id = loggedDispatches(tree, intent, item).reverse().find((logged) => logged && fs.existsSync(dispatch.recordFile(tree, logged)));
    if (id) throw broken(tree, `the current file of ${item} is missing, though its dispatch ${id} is on record`);
  }
}

/**
 * What the refusal says before its put-back when commits since `from` that changed one of `files` name an item of the
 * ledger in their `Item:` trailer: those commits and the carry of the items' intents. Else nothing. An id that two
 * intents hold is read as one of `intent`.
 */
function carriedFirst(tree, intent, files, from) {
  const { intents } = lib.readLedger(tree);
  const holds = (entry, id) => entry.items.some((item) => item.id === id);
  const intentOf = (id) => (intents.filter((entry) => holds(entry, id)).sort((one, other) => Number(other.id === intent) - Number(one.id === intent))[0] || {}).id;
  const landed = commitsSince(tree, from).reverse()
    .map((commit) => ({ sha: commit.sha, items: commit.items.filter(intentOf), files: commit.files.filter((file) => files.includes(file)) }))
    .filter((commit) => commit.items.length > 0 && commit.files.length > 0);
  if (landed.length === 0) return '';
  const theirs = [...new Set(landed.flatMap(({ items }) => items.map(intentOf)))];
  return `${namePaths([...new Set(landed.flatMap((commit) => commit.files))].sort())} came in with ` +
    `${namePaths(landed.map(({ sha, items }) => `commit ${sha} of ${items.join(' and ')}`))}. ${theirs.map((id) => dispatch.carryOver(tree, id)).join('; ')}; ` +
    'that goes before this dispatch-log, which refuses the carry once it is recorded. ';
}

/**
 * What the refusal says of the paths in `files` no item owns, by a dispatch on record or by a spec of the intent: a line
 * somebody wrote beside the items, which a grant would make the work of one. On the base it comes in by a fold, once a
 * dispatch began over the put-back, since a commit of the line on the branch itself stays the branch's own. Written
 * here it is outside each item verified after it.
 */
function unownedLine(tree, intent, files, owned, last, base) {
  const specs = lib.findIntent(lib.readLedger(tree), intent).items.flatMap(({ id }) => specOwned(tree, intent, id));
  const held = lib.owner([...owned, ...specs], tree);
  const nobodys = files.filter((file) => !held(file));
  if (nobodys.length === 0) return '';
  const committed = nobodys.some((file) => !heldAt(tree, 'HEAD', file, dispatch.identity(last, file)));
  const folds = lib.currentBranch(tree) === base ? '' : `${committed ? 'commit the put-back, ' : ''}log this dispatch, then commit that change on ${base} and fold ${base} in, or `;
  return `. No item owns ${nobodys.join(', ')}, so no dispatch has to make that change: ${folds}write it here after the last verify-item of ${intent}`;
}

/**
 * Refuse a dispatch-log of `items` of `intent`, signed with `ownership`, over a change no dispatch made since the
 * tree's last snapshot. `base` is the branch whose fold is the base's.
 */
function refuseUndispatched(tree, items, { intent, ownership }, base) {
  const records = dispatch.currentRecords(tree);
  if (records.some((record) => record.phase !== 'accepted')) return;
  const last = dispatch.lastSnapshot(tree, records);
  if (!last) return;
  const files = undispatched(tree, last, dispatch.captureSnapshot(tree), base);
  if (files.length === 0) return;
  const owners = new Map();
  for (const file of files.filter((entry) => !lib.ownedBy(entry, ownership.editable, tree))) {
    const owner = records.find((record) => lib.ownedBy(file, record.assignment.ownership.editable, tree));
    if (owner) owners.set(owner, [...(owners.get(owner) || []), file]);
  }
  const others = [...owners].map(([owner, theirs]) => {
    const ids = dispatch.itemsOf(owner);
    return `. ${ids.join(', ')} owns ${theirs.join(', ')}, so make that change in a dispatch of it: run ` +
      chainDispatchCall(tree, owner.assignment.intent, ids, false);
  });
  const them = files.length > 1 ? 'them' : 'it';
  const carry = carriedFirst(tree, intent, files, last.head_sha);
  throw dispatch.refuse(`dispatch-log ${items.join(', ')}: ${files.join(', ')} changed since the last dispatch of this tree (seq ${last.seq}) ` +
    'and no dispatch made the change. In this baseline no record could ever claim it, and a late correction of an older item would answer ' +
    `for it. ${carry}${carry ? 'When none did, set' : 'Set'} the change aside and put ${them} back: ${putBack(tree, last, files)}. Then log the dispatch, make the change again while ` +
    `it is open, and list its every path, both ends of a move, in its accept${others.join('')}` +
    unownedLine(tree, intent, files, [...ownership.editable, ...records.flatMap((record) => record.assignment.ownership.editable)], last, base));
}

/** Whether a grant can take `file` at all: one exact path that is no directory. */
function grantTakes(tree, file) {
  const stat = fs.lstatSync(path.join(tree, file), { throwIfNoEntry: false });
  return exactPath(file) && !(stat && stat.isDirectory());
}

/**
 * What the accept says of the paths in `files` its list names outside the dispatch's ownership. A
 * path no grant takes goes into the item's spec, which only a fresh dispatch-log reads.
 */
function beyondLine(tree, record, files) {
  const [taken, barred] = [files.filter((file) => grantTakes(tree, file)), files.filter((file) => !grantTakes(tree, file))];
  const granted = taken.length > 0 ? `. A grant that is refused names the item in its way: run the chain it prints, or take the edit back and ` +
    `leave the path out. Run ${taken.flatMap((file) => grantCalls(tree, record.dispatchId, record, file)).join('; then ')}` : '';
  const planned = barred.length > 0 ? `${taken.length > 0 ? '; and a' : '. A'} grant takes no ${barred.join(', ')}: the planner adds it to the item's ` +
    `ownership.editable, and the same builder's result goes on a new dispatch, so run ${chainDispatchCall(tree, record.assignment.intent, dispatch.itemsOf(record))}` : '';
  return `${files.join(', ')} ${files.length > 1 ? 'lie' : 'lies'} outside this dispatch's ownership${granted}${planned}`;
}

/** What the accept says of the paths in `files` the dispatch owns, its window changed and its list leaves out. */
function leftOutLine(tree, view, snapshot, files) {
  const [are, them] = files.length > 1 ? ['are', 'them'] : ['is', 'it'];
  const beside = ranDuring(tree, view, view.record.beforeSnapshot.seq, snapshot.seq)
    .map((record) => `dispatch ${record.dispatchId} for ${dispatch.itemsOf(record).join(', ')}`);
  const other = beside.length > 0 ? `. ${beside.join(' and ')} ran in the same window: put ${them} back instead when this builder did not write ${them}` : '';
  return `${files.join(', ')} changed in this dispatch's window and ${are} its own, a deletion included: add ${them} to --changed-paths${other}`;
}

/** The door of accept-dispatch, run by the accept on its own snapshot; `base` is the branch whose fold is the base's. */
function acceptDoor(tree, base) {
  return ({ record, view, snapshot, changed, reported }) => {
    const owned = (file) => lib.ownedBy(file, record.assignment.ownership.editable, tree);
    const beyond = reported.filter((file) => !lib.inLedger(file) && !owned(file));
    const folded = foldReader(tree, base);
    const before = dispatch.listed(tree, record.beforeSnapshot);
    const leftOut = changed.filter((file) => owned(file) && !reported.includes(file) && !lib.inLedger(file) &&
      !folded(before, snapshot, file));
    if (beyond.length === 0 && leftOut.length === 0) return;
    const told = [
      ...(leftOut.length > 0 ? [leftOutLine(tree, view, snapshot, leftOut)] : []),
      ...(beyond.length > 0 ? [beyondLine(tree, record, beyond)] : []),
    ];
    const id = beyond.every((file) => grantTakes(tree, file)) ? record.dispatchId : '<dispatch_id>';
    throw dispatch.refuse(`dispatch ${record.dispatchId} is not accepted yet: ${told.join('. ')}; then ` +
      acceptDispatchCall(tree, id, JSON.stringify([...reported, ...leftOut].sort())));
  };
}

module.exports = { acceptDoor, refuseLost, refuseUndispatched };
