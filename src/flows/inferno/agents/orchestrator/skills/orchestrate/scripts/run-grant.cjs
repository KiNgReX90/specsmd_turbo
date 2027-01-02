'use strict';

/**
 * Ownership grants. `run.cjs grant <dispatch_id> --path <file>` adds one path to the ownership a
 * started dispatch was signed with, the orchestrator signing it, when a builder needs a file the
 * planner left out (a frontier `candidate`, or the minimal extension a correction asks for). The
 * path is appended to `assignment.ownership.editable`, so every reader of a dispatch's frozen
 * ownership (verify-item's attribution, a sibling's overlap and peer checks) reads it there, and
 * it is listed in `assignment.ownership.granted` with its signer, so a later reader tells a
 * granted path from one the dispatch started with. The item spec is never edited: the item
 * commit holds only code, and its review binds only code.
 *
 * On a dispatch of several items `--item <id>` says which of them the path is for, and the entry keeps it. The path
 * is then that item's as if its spec held it (`dispatchClaims` in run-review-span.cjs): the others owe nothing over it,
 * no real-app prove either, and a later dispatch without that item does not own it. An entry that names no item is for
 * each. Several entries of one path add up, so a grant never takes a path from an item that has it.
 *
 * An attempt whose builder edits less than its items own is signed with that alone (`narrowed`), and
 * a grant widens it like any other.
 *
 * A grant goes on a dispatch that is still running. An accepted dispatch froze its ownership with
 * its result, and a superseded one answers for nothing, so both are refused. A correction starts
 * with a fresh dispatch-log, which carries every grant of the attempts before it. A path another
 * item's dispatch owns while it runs, or changed beside this item, is refused before the builder
 * builds on it, by the check verify-item runs later. Both read a sibling's change as beside the item
 * only when it was not integrated before the attempt that takes the path (run-sibling.cjs).
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { grantCall } = require('./run-call.cjs');
const { refuseOtherRecord } = require('./run-worktrees.cjs');
const { spelled, unreadable } = require('./run-owned.cjs');

const { RunError } = lib;

const SIGNER = 'orchestrator';
const USAGE = 'grant <dispatch-id> --path <file> [--item <id>] --tree <dir>';

/** The grant entries a dispatch record carries, oldest first. */
function grantsOf(record) {
  const ownership = record && record.assignment && record.assignment.ownership;
  return (ownership && ownership.granted) || [];
}

const grantedPaths = (record) => [...new Set(grantsOf(record).map((entry) => entry.path))];

/** Whether two grant entries say the same: one path, for the same item or both for each. */
const sameGrant = (one, other) => one.path === other.path && one.item === other.item;

/** The ownership a dispatch was signed with at dispatch-log, its grants left out. An `owned` entry added no path to it. */
function startedWith(record) {
  const granted = new Set(grantsOf(record).filter((entry) => !entry.owned).map((entry) => entry.path));
  return record.assignment.ownership.editable.filter((entry) => !granted.has(entry));
}

/** Every path a dispatch owned at its dispatch-log, the grants it inherited included and those made on it since left out. */
function ownedAtStart(record) {
  const own = (entry) => entry.dispatch === record.dispatchId;
  const before = new Set(grantsOf(record).filter((entry) => entry.owned || !own(entry)).map((entry) => entry.path));
  const since = new Set(grantsOf(record).filter((entry) => own(entry) && !before.has(entry.path)).map((entry) => entry.path));
  return record.assignment.ownership.editable.filter((entry) => !since.has(entry));
}

/**
 * `ownership` with each grant entry appended to its editable list and to its grants. Without one it is returned as is.
 * A path the list held before any grant is no grant's: an entry for each item adds nothing and is left out, and one for
 * a single item is kept, `owned`, since it says whose the path is as well.
 */
function withGrants(ownership, entries) {
  const editable = [...ownership.editable];
  const granted = [...(ownership.granted || [])];
  for (const { owned, ...entry } of entries) {
    if (granted.some((one) => sameGrant(one, entry))) continue;
    const held = editable.includes(entry.path) && !granted.some((one) => one.path === entry.path && !one.owned);
    if (held && !entry.item) continue;
    if (!editable.includes(entry.path)) editable.push(entry.path);
    granted.push(held ? { ...entry, owned: true } : entry);
  }
  return granted.length > 0 ? { ...ownership, editable, granted } : ownership;
}

/**
 * The grants the records `previous` hold for a dispatch of `items`, those a narrowed one held back included: what a new
 * dispatch-log carries of the attempts it supersedes. A path granted for another item alone is not among them, and
 * without `items` every grant is.
 */
const inherited = (previous, items = null) => previous.flatMap((record) => [...grantsOf(record), ...(record.assignment.ownership.withheld || [])])
  .filter((entry) => !items || !entry.item || items.includes(entry.item));

/** The paths of `record` that a dispatch of `items` does not own by a grant, each granted for other items alone. */
function grantedToOthers(record, items) {
  const kept = inherited([record], items).map((entry) => entry.path);
  return inherited([record]).map((entry) => entry.path).filter((file) => !kept.includes(file));
}

/** The paths granted for the item `id` by name on `records`. */
const grantedFor = (records, id) => inherited(records).filter((entry) => entry.item === id).map((entry) => entry.path);

/**
 * The calls that grant `file` on dispatch `id`, a dispatch of the items `record` covers, one per item the path is known
 * to be for: those a grant of it held back names, else the one item every one of `takers`, the attempts that took it,
 * covers. When neither says so, one call that names no item.
 */
function grantCalls(tree, id, record, file, takers = [record]) {
  const covered = record.assignment.items;
  const named = inherited([record]).filter((entry) => entry.path === file).map((entry) => entry.item);
  const known = [...new Set(named.length > 0 ? named : takers.flatMap((entry) => entry.assignment.items))];
  const sure = known.every((item) => covered.includes(item)) && (named.length > 0 || known.length === 1);
  return (sure ? known : [null]).map((item) => grantCall(tree, id, file, item));
}

/**
 * Whether `file` is one exact path, as a grant takes it, and no pattern. One that stands in the tree as written is, and so
 * is one whose brackets spell a name, as the folder of a route does (`spelled` in run-owned.cjs). A `*` or a `?` never is,
 * also in the name of a file, since ownership reads it as more paths than that one.
 */
function exactPath(file, tree) {
  if (/[*?]/.test(file) || unreadable(file, tree)) return false;
  return (!/[{}]/.test(file) && spelled(file)) || fs.lstatSync(path.join(tree, file), { throwIfNoEntry: false }) !== undefined;
}

/**
 * `ownership` narrowed to `owns`, the files this attempt's builder edits (`dispatch-log --owns`), each
 * an entry of it word for word or an exact path it holds. The grants left out go to `withheld`, for
 * the next attempt to carry, and that list, empty or not, tells a narrowed record from a whole one.
 */
function narrowed(ownership, owns, tree) {
  const beyond = owns.filter((entry) => !ownership.editable.includes(entry) && !(exactPath(entry, tree) && lib.ownedBy(entry, ownership.editable, tree)));
  if (beyond.length > 0) {
    throw new RunError(`--owns ${beyond.join(', ')}: this dispatch would not own ${beyond.length > 1 ? 'them' : 'it'} without --owns either. ` +
      'Name files its items own, or an entry of their ownership word for word', 'DISPATCH_PROOF');
  }
  const granted = (ownership.granted || []).filter((entry) => owns.includes(entry.path));
  const withheld = (ownership.granted || []).filter((entry) => !owns.includes(entry.path));
  return { ...ownership, editable: owns, ...(ownership.granted ? { granted } : {}), withheld };
}

/**
 * The granted path relative to the tree. run.cjs resolves `--path` from the current directory,
 * so a path that lands in the tree is taken from there, and any other is the path as typed,
 * read relative to the tree: the orchestrator runs from the project root, not the worktree.
 */
function treePath(tree, options) {
  const absolute = path.resolve(options.cwd || process.cwd(), options.path);
  const inside = (file) => file !== '' && !file.startsWith('..') && !path.isAbsolute(file);
  let file = path.relative(tree, absolute);
  if (!inside(file)) file = path.relative(options.cwd || process.cwd(), absolute);
  file = file.split(path.sep).join('/');
  const refuse = (why) => new RunError(`grant ${options.path}: ${why}`, 'DISPATCH_PROOF');
  if (!inside(file) || path.posix.normalize(file) !== file) throw refuse('name one path inside the tree, relative to it');
  if (!exactPath(file, tree)) throw refuse('a grant is one exact path, never a pattern');
  if (lib.inLedger(file)) {
    throw refuse('the ledger is the single writer\'s and never a builder\'s');
  }
  const stat = fs.statSync(path.join(tree, file), { throwIfNoEntry: false });
  if (stat && stat.isDirectory()) throw refuse('a grant is one exact file, never a directory');
  return file;
}

/** The started, current dispatch a grant goes on, or a refusal that names it. */
function grantable(dispatch, tree, id) {
  const record = dispatch.readRecord(tree, id);
  refuseOtherRecord(tree, record.assignment.intent, `grant on ${id}`);
  const named = `dispatch ${id} for ${dispatch.itemsOf(record).join(', ')}`;
  try {
    dispatch.validateDispatch(tree, record, {}, false);
  } catch (error) {
    if (!(error instanceof RunError) || !/superseded/.test(error.message)) throw error;
    throw dispatch.refuse(`${named} was superseded by a newer attempt: grant on the dispatch_id of the current one`);
  }
  if (record.phase === 'accepted') {
    throw dispatch.refuse(`${named} is already accepted, its ownership frozen with its result: a correction takes a fresh ` +
      'dispatch-log, and the grant goes on that dispatch_id');
  }
  return { record, named };
}

/**
 * Refuse a path another item's dispatch stands in the way of, by the check verify-item runs once
 * the item claims it (run-peers.cjs): an open dispatch that owns it, or one that changed it while
 * it ran beside this item and was not integrated before this dispatch began. The refusal names that
 * dispatch, with the attempt that changed the path, and the two ways on.
 */
function checkBeside(dispatch, tree, record, file) {
  // Loaded here: run-attribute.cjs loads this file for the paths a dispatch was granted.
  const { openDispatches } = require('./run-attribute.cjs');
  const { besideAt } = require('./run-peers.cjs');
  const { attemptOf, joinCall } = require('./run-peer-refusals.cjs');
  const { integratedBefore } = require('./run-sibling.cjs');
  const own = dispatch.effective(tree, record);
  const peers = dispatch.currentRecords(tree).filter((entry) => entry.phase === 'accepted');
  const now = { ...dispatch.captureSnapshot(tree), seq: Infinity };
  const found = besideAt(tree, own, file, peers, openDispatches(tree, own), now,
    (run) => integratedBefore(tree, own, run, file, own.record));
  if (!found) return;
  const other = found.record;
  const theirs = dispatch.itemsOf(other);
  const mine = dispatch.itemsOf(record);
  throw dispatch.refuse(`grant ${file}: dispatch ${other.dispatchId} for ${theirs.join(', ')} ` +
    `${found.open ? 'owns it and is still open' : `changed it beside this item ${attemptOf(found.run)}`}, so verify-item would refuse ${mine.join(', ')} ` +
    `at it. Build both as one chain with ${joinCall(tree, record.assignment.intent, mine, own.before.seq, other)}, or let the change wait ` +
    `until ${theirs.join(', ')} is integrated and dispatch ${mine.join(', ')} again`);
}

/**
 * Whether a grant of `file`, which the dispatch `record` owns already, still says something new: for `item`, that the
 * path is that item's too, and for each item, that it is no longer for the ones its grants name alone.
 */
function widens(tree, record, file, item) {
  const { specOwned } = require('./run-review-span.cjs');
  const entries = grantsOf(record).filter((entry) => entry.path === file);
  if (!item) return entries.length > 0 && entries.every((entry) => entry.item) && !lib.ownedBy(file, startedWith(record), tree);
  return !entries.some((entry) => entry.item === item || (!entry.item && entry.dispatch === record.dispatchId)) &&
    !lib.ownedBy(file, specOwned(tree, record.assignment.intent, item), tree);
}

/** Which items of a dispatch of several the granted `file` counts for, as their reviews and their proves read it, or nothing for one item. */
function countsFor(tree, record, file, item) {
  const { dispatchClaims, specOwned } = require('./run-review-span.cjs');
  const { intent, items } = record.assignment;
  if (items.length === 1) return '';
  const theirs = items.filter((id) => lib.ownedBy(file, specOwned(tree, intent, id), tree) || dispatchClaims(tree, intent, id).includes(file));
  if (theirs.length < items.length) return `, for ${theirs.join(', ')} alone`;
  return `, for each of its items${item ? '' : ': a path for one of them takes --item <id>'}`;
}

/** The step itself: append one path to a running dispatch's signed ownership. A path it already owns, for the items named, is no change. */
function grant(id, options) {
  if (!id || !options.path || options.items !== undefined) throw new RunError(`usage: node run.cjs ${USAGE}`, 'BAD_ARGS', 1);
  // Loaded here: run-dispatch.cjs loads this file for the grants a new dispatch-log carries.
  const dispatch = require('./run-dispatch.cjs');
  const tree = options.tree || lib.repoRoot(options.cwd);
  const file = treePath(tree, options);
  // Asked before the lock, which makes the folder it lies in: a tree that never dispatched gets none.
  if (!dispatch.readRecord(tree, id)) {
    throw dispatch.refuse(`no dispatch ${id} recorded for ${fs.realpathSync(tree)}: grant on the dispatch_id dispatch-log printed, ` +
      'with the --tree it used');
  }
  // Under the lock of every step that writes a record: an accept or a carry beside it would save the record without this grant.
  const { item } = options;
  const { saved, named, owned } = dispatch.withSequenceLock(tree, () => {
    const { record, named: dispatched } = grantable(dispatch, tree, id);
    if (item !== undefined && !dispatch.itemsOf(record).includes(item)) {
      throw dispatch.refuse(`grant ${file} --item ${item}: ${dispatched} does not cover it, so name one of its items`);
    }
    const held = lib.ownedBy(file, record.assignment.ownership.editable, tree);
    const already = held && !widens(tree, record, file, item);
    if (!held) checkBeside(dispatch, tree, record, file);
    const entry = { path: file, ...(item ? { item } : {}), signer: SIGNER, dispatch: id, granted_at: new Date().toISOString() };
    return { named: dispatched, owned: already, saved: already ? record : dispatch.saveDispatch(tree, {
      ...record,
      assignment: { ...record.assignment, ownership: withGrants(record.assignment.ownership, [entry]) },
    }) };
  });
  return {
    exit: 0,
    payload: { dispatch_id: id, path: file, granted: grantsOf(saved), started: startedWith(saved), tree },
    out: [`${owned ? `${named} already owns ${file}` : `granted ${file} to ${named}`}${countsFor(tree, saved, file, item)}`],
  };
}

module.exports = {
  exactPath, grant, grantedPaths, grantsOf, inherited, narrowed, ownedAtStart, startedWith, withGrants,
  grantCalls,
  grantedFor,
  grantedToOthers,
  sameGrant,
};
