'use strict';

/**
 * verify-item's attribution: which dispatch record answers for each reviewed item, and what
 * changed since its baseline inside and outside the item's ownership. The records live in
 * run-dispatch.cjs, and which changes a sibling's patches explain in run-peers.cjs.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

const lib = require('./run-lib.cjs');
const dispatch = require('./run-dispatch.cjs');
const { readLines } = require('./run-dispatch-log.cjs');
const { foldReader, foldedAlone } = require('./run-fold.cjs');
const { resolvedByHand } = require('./run-fold-hand.cjs');
const { grantedPaths, inherited } = require('./run-grant.cjs');
const { besides, changedSinceAccept, outsideLines } = require('./run-outside.cjs');
const { claimedBeyond, ownershipOverlaps, unexplainedChanges } = require('./run-peers.cjs');
const { integratedBefore, siblingCommits, siblingLines } = require('./run-sibling.cjs');

const { RunError } = lib;
const refuse = dispatch.refuse;

/** Whether a baseline at `head` started at or after one at `ancestor`: the same commit or a later one. */
function startsFrom(tree, ancestor, head) {
  return ancestor === head || lib.git(tree, ['merge-base', '--is-ancestor', ancestor, head], { tolerate: true }) !== null;
}

/** The records of dispatches started at or after this item's first baseline whose results were never accepted. */
function openDispatches(tree, own) {
  return dispatch.currentRecords(tree)
    .filter((entry) => entry.phase !== 'accepted' && !own.ids.has(entry.dispatchId))
    .filter((entry) => startsFrom(tree, own.before.head_sha, entry.beforeSnapshot.head_sha));
}

/**
 * Whether the builder of the open `record` may explain one of the changes in `flagged`, which no
 * dispatch claims: the path changed while that builder ran, or its frozen ownership covers it.
 */
const mayExplain = (tree, record, flagged) => [...flagged].some(([file, changes]) =>
  changes.some((change) => change.ran.includes(record.dispatchId)) || lib.ownedBy(file, record.assignment.ownership.editable, tree));

/** The wait for an open dispatch, the one refusal verify-item gives while that builder runs. */
function stillOpen(record) {
  return new RunError(`dispatch ${record.dispatchId} for ${dispatch.itemsOf(record).join(', ')} is still open: run accept-dispatch ` +
    'on every result started since this item\'s baseline, a blocked one with its changed_files as they are, before verify-item', 'DISPATCH_PROOF');
}

function gitNames(tree, args) {
  return (lib.git(tree, [...args, '-z']) || '').split('\0').filter(Boolean);
}

/**
 * Paths `info/exclude` hides now that are new or changed since the baseline and that a
 * `.gitignore` or the user's global ignore file does not hide anyway. Another worktree's line
 * that hides nothing new here is no refusal.
 */
function newlyHidden(tree, before, now) {
  const exposed = Object.keys(now.hidden).filter((file) => dispatch.hash(dispatch.entryIn(before, file)) !== dispatch.hash(now.hidden[file]));
  if (exposed.length === 0) return [];
  const global = lib.git(tree, ['config', '--path', '--get', 'core.excludesFile'], { tolerate: true }) ||
    path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'git', 'ignore');
  const sources = ['--exclude-per-directory=.gitignore', ...(fs.existsSync(global) ? [`--exclude-from=${global}`] : [])];
  const anyway = new Set(gitNames(tree, ['ls-files', '--others', '--ignored', '--directory', ...sources, '--', ...exposed]));
  return exposed.filter((file) => !anyway.has(file));
}

/**
 * Whether `file` is of an item an earlier attempt of `own` covered and `record` left out, since it waits (run-release.cjs), and all of `changes`
 * were made before the next attempt: what is there is the start of that item's own next dispatch, which carries this history.
 */
function ofOneLeftOut(tree, record, own, file, changes) {
  const mine = dispatch.itemsOf(record);
  const startOf = (member) => member.beforeSnapshot.seq;
  return own.members.some((member) => {
    if (dispatch.itemsOf(member).every((id) => mine.includes(id)) || !lib.ownedBy(file, member.assignment.ownership.editable, tree)) return false;
    const next = Math.min(...own.members.map(startOf).filter((seq) => seq > startOf(member)));
    return changes.every((change) => change.to <= next);
  });
}

/**
 * The history `own` of the accepted `record` read against the tree as `snapshot` holds it: its
 * claimed paths outside its ownership, and the changes since its first baseline that no dispatch
 * claims (run-peers.cjs), as `unreported` when owned by the spec and the record, not at all
 * when of an item left out (`ofOneLeftOut`), and as `outside` otherwise; `flagged` holds those changes alone, by path. A change a fold of `options.base`
 * made is the base's. Any other commit since the baseline, a sibling's landing or a
 * builder's own, counts like an uncommitted change, at a path a fold changed too. `options.open`
 * are the records still running beside the item, each claiming what its frozen ownership covers.
 * A path the orchestrator granted the dispatch (run-grant.cjs) is the item's as if its spec listed
 * it. Accepted bytes a sibling's commits changed since (run-sibling.cjs) are that sibling's,
 * `siblings` names those commits, and the sibling's run after the accept is no overlap at that
 * path. Nor is a run integrated before the item took the path (`integratedBefore` there).
 * `between` are the changes nobody claims between two of the item's attempts, which are no work of
 * the item, and `peers` the accepted records it was read against.
 */
function readHistory(tree, record, own, specEditable, snapshot, options) {
  const editable = [...specEditable, ...inherited([record]).map((entry) => entry.path)];
  const siblings = [];
  const moved = [];
  const accepted = dispatch.listed(tree, record.acceptedSnapshot);
  for (const file of own.claimed) {
    if (!dispatch.same(snapshot, accepted, file) && !foldedAlone(tree, options.base, accepted, snapshot, file)) {
      const theirs = siblingCommits(tree, record, file, options.base);
      if (theirs) siblings.push(...theirs);
      else moved.push(file);
    }
  }
  if (moved.length > 0) {
    // The bytes a person left in a fold are no builder's correction: the refusal names the fold.
    const beside = (files) => besides(tree, own, files, editable, snapshot, options.base);
    const byHand = resolvedByHand(tree, own, options.base, moved, snapshot, beside);
    const other = moved.filter((file) => !byHand.files.includes(file));
    if (other.length === 0) throw refuse(byHand.text);
    throw changedSinceAccept(tree, own, other, snapshot, options.base, beside(other), byHand.text);
  }
  const after = (run, file) => run.start > record.acceptedSnapshot.seq &&
    siblings.some((entry) => entry.file === file && entry.items.some((id) => dispatch.itemsOf(run.peer).includes(id)));
  const excused = (run, file) => after(run, file) || integratedBefore(tree, own, run, file);
  const folded = foldReader(tree, options.base);
  const peers = options.peers || dispatch.currentRecords(tree).filter((entry) => entry.phase === 'accepted');
  const { flagged, between } = unexplainedChanges(tree, own, editable, peers, snapshot, folded, options.open || [], excused);
  const beyond = claimedBeyond(tree, own);
  const outside = own.claimed.filter((file) => beyond.includes(file) || !lib.ownedBy(file, editable, tree));
  const held = (file) => own.members.some((member) => lib.ownedBy(file, member.assignment.ownership.editable, tree));
  const unreported = [];
  for (const [file, changes] of flagged) {
    const owned = lib.ownedBy(file, editable, tree);
    if (!owned && ofOneLeftOut(tree, record, own, file, changes)) flagged.delete(file);
    else (owned && held(file) ? unreported : outside).push(file);
  }
  return { outside: [...new Set(outside)].sort(), unreported: unreported.sort(), flagged, between: [...between].sort(), siblings, peers };
}

/** An item's accepted record read by `readHistory` against the tree now, with what clears each path outside it as `lines` (run-outside.cjs). */
function verifyDispatch(tree, record, specEditable, options = {}) {
  dispatch.validateDispatch(tree, record);
  const own = dispatch.effective(tree, record);
  for (const entry of own.members.filter((member) => member.phase === 'accepted')) {
    const patch = dispatch.snapshotDelta(dispatch.listed(tree, entry.beforeSnapshot), dispatch.listed(tree, entry.acceptedSnapshot));
    const missing = dispatch.claimedPaths(entry).filter((file) => !patch.includes(file));
    if (missing.length > 0) throw refuse(`accepted paths have no dispatch patch: ${missing.join(', ')}`);
  }
  const snapshot = { ...dispatch.captureSnapshot(tree), seq: Infinity };
  const hidden = newlyHidden(tree, dispatch.listed(tree, own.before), snapshot);
  if (hidden.length > 0) {
    throw refuse(`${dispatch.excludeFile(tree)} hides ${hidden.slice(0, 5).join(', ')}, new or changed since the dispatch baseline: ` +
      'make it visible to git, then verify again');
  }
  const read = readHistory(tree, record, own, specEditable, snapshot, options);
  return {
    since: own.before.head_sha,
    seq: own.before.seq,
    head_sha: record.acceptedSnapshot.head_sha,
    dispatch_id: record.dispatchId,
    changed: own.claimed,
    ...read,
    lines: outsideLines(tree, own, read.outside, read.flagged, { peers: read.peers, open: options.open || [], now: snapshot }),
  };
}

/** The dispatch records verify-item may consult as peers: every accepted one, or `--peers`. */
function peerRecords(tree, peers) {
  if (peers === undefined) return undefined;
  let ids = peers;
  if (typeof ids === 'string') {
    try {
      ids = JSON.parse(ids);
    } catch (error) {
      ids = null;
    }
  }
  if (!Array.isArray(ids)) throw new RunError('--peers requires a JSON array of dispatch ids', 'BAD_ARGS', 1);
  return ids.map((id) => dispatch.loadDispatch(tree, { dispatch_id: id }));
}

/**
 * The dispatch ids the log holds for this item, `null` for a line the runner before signed
 * records wrote: its six fields end before the seventh, the dispatch id, this runner adds.
 */
function loggedDispatches(tree, intent, item) {
  return readLines(tree, intent).filter((fields) => fields[1] === intent && fields[2] === item).map((fields) => fields[6] || null);
}

function editableOf(tree, intent, ids) {
  const owned = new Set();
  for (const id of ids) {
    const spec = lib.readItemSpec(tree, intent, id);
    for (const entry of (spec.manifest.ownership && spec.manifest.ownership.editable) || []) owned.add(entry);
  }
  return [...owned];
}

/**
 * The record that answers for an item. An item only the runner before signed records dispatched
 * is checked the old way (`null`), so an intent in flight when the runner was updated still
 * lands. A dispatch this runner logged is never checked the old way when its record is missing.
 */
function recordFor(tree, entry, options) {
  try {
    return dispatch.loadDispatch(tree, { intent: entry.intent, item: entry.id, dispatch_id: options.dispatch_id });
  } catch (error) {
    if (!(error instanceof RunError) || !/^no dispatch recorded/.test(error.message) || options.dispatch_id) throw error;
    const logged = loggedDispatches(tree, entry.intent, entry.id);
    const signed = logged.find(Boolean);
    if (signed) {
      throw new RunError(`dispatch ${signed} for ${entry.id} was logged, but ${fs.realpathSync(tree)} has no record of it: pass the ` +
        `--tree its dispatch-log used. ${dispatch.carryOver(tree, entry.intent)}, or name a baseline with --since if the record left the cache ` +
        `(${lib.cacheDir(tree)})`, 'DISPATCH_PROOF');
    }
    if (logged.length > 0) return null;
    throw error;
  }
}

/**
 * Each reviewed item against the record of the builder that built it, a chain's items against
 * their one shared record, with `options.base` the branch whose fold is excused. Returns `legacy`
 * instead when an item predates signed records. The ledger is the single writer's and never a
 * builder's, so it is never outside. An open dispatch whose frozen ownership overlaps the item's
 * frozen or spec ownership is waited for. A disjoint one runs beside it, and is waited for only
 * when it may explain a change no dispatch claims. Any other such change is judged now.
 */
function attribute(tree, items, options) {
  if (options.dispatch_id && items.length > 1) {
    throw new RunError('--dispatch-id names one item; a batch is checked against each item\'s latest dispatch', 'BAD_ARGS', 1);
  }
  const records = new Map();
  const legacy = [];
  for (const entry of items) {
    const record = recordFor(tree, entry, options);
    if (record) records.set(record.dispatchId, record);
    else legacy.push(entry.id);
  }
  if (legacy.length > 0) return { legacy };

  const peers = peerRecords(tree, options.peers);
  const ledger = lib.inLedger;
  const outside = new Set();
  const unreported = new Set();
  const attributed = [];
  const lines = [];
  for (const record of records.values()) {
    const ids = dispatch.itemsOf(record);
    const editable = editableOf(tree, record.assignment.intent, ids);
    const frozen = [...record.assignment.ownership.editable, ...editable];
    const open = openDispatches(tree, dispatch.effective(tree, record));
    const overlapping = open.find((entry) => ownershipOverlaps(entry.assignment.ownership.editable, frozen, tree));
    if (overlapping) throw stillOpen(overlapping);
    const result = verifyDispatch(tree, record, editable, { peers, base: options.base, open });
    const waiting = open.find((entry) => mayExplain(tree, entry, result.flagged));
    if (waiting) throw stillOpen(waiting);
    for (const file of result.outside) if (!ledger(file)) outside.add(file);
    for (const file of result.unreported) if (!ledger(file)) unreported.add(file);
    attributed.push({ items: ids, dispatch_id: result.dispatch_id, since: result.since, seq: result.seq, changed: result.changed, granted: grantedPaths(record),
      siblings: result.siblings, between: result.between });
    lines.push(...siblingLines(tree, record, result.siblings));
    if (result.between.length > 0) lines.push(`changed between dispatches of ${ids.join(', ')}, no dispatch claims: ${result.between.join(', ')}`);
    lines.push(...result.lines);
  }
  // The call writes one proof, so it starts where the first of its items did, whatever the order they are named in.
  const first = attributed.reduce((left, right) => (right.seq < left.seq ? right : left));
  return { since: first.since, outside: [...outside].sort(), unreported: [...unreported].sort(), attributed, lines };
}

module.exports = {
  attribute, editableOf, mayExplain, openDispatches, readHistory, verifyDispatch,
  loggedDispatches,
};
