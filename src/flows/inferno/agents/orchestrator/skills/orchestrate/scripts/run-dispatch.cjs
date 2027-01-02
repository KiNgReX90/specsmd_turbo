'use strict';

/**
 * Dispatch records. `dispatch-log` records a snapshot of the tree immediately before a builder
 * starts, and `accept-dispatch` freezes the result the orchestrator accepted. verify-item
 * attributes every changed path against them (run-attribute.cjs, run-peers.cjs). The snapshots are
 * taken in run-snapshot.cjs and kept in run-listings.cjs: a record names its two, and a reader that
 * needs the paths of one asks `listed`. Without them a parallel round showed every sibling's
 * uncommitted edit as outside the item under review, and nothing tied a builder's reported files
 * to what it actually changed.
 *
 * One record may cover a serial chain (`--items a,b`): one builder builds the chain in order,
 * so files its items share are no overlap. A correction or a re-dispatch gets its own record that
 * points at the attempts before it, accepted or not, and the item is judged from the first
 * attempt's baseline, so the next attempt may report what an earlier one changed and never hides
 * an escape that attempt made.
 *
 * An item's `current-` file names the dispatch that answers for it and holds no copy of the record. A
 * record of version 2 holds its snapshots whole and its current files hold it whole: a tree that was at
 * work when the runner was updated is read as it stands, and only what is written from then on names them.
 *
 * Records are signed with a key kept in the user's cache beside them (run-dispatch-sign.cjs). That makes
 * them tamper evident against accidents (a hand edit, a record carried into another tree, a stale copy),
 * not against a builder that sets out to read the key and forge one. `run.cjs carry` moves the records of an
 * intent to another machine, which signs them again with its own key (run-carry.cjs).
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const lib = require('./run-lib.cjs');
const snapshots = require('./run-snapshot.cjs');
const grants = require('./run-grant.cjs');
const { carryInCall, carryOutCall, chainDispatchCall } = require('./run-call.cjs');
const { broken, signedCopy, signedHere } = require('./run-dispatch-sign.cjs');
const { inheritedList, withEntries, withMore } = require('./run-owed-list.cjs');
const { withRemoved } = require('./run-removed-names.cjs');
const { keepListing, listed, nextSnapshot } = require('./run-listings.cjs');

const { dispatchDirectory, hash, readJson, refuse, snapshotDelta, withSequenceLock } = snapshots;

function exactPaths(paths) {
  const exact = (file) => typeof file === 'string' && !path.posix.isAbsolute(file) &&
    path.posix.normalize(file) === file && !file.startsWith('../') && !file.includes('\\');
  if (!Array.isArray(paths) || !paths.every(exact)) throw refuse('accepted dispatch needs exact relative changed paths');
  return [...new Set(paths)].sort();
}

function claimedPaths(record) {
  return exactPaths(record.completion && record.completion.filesModified);
}

function recordFile(tree, id) {
  return path.join(dispatchDirectory(tree), `${hash(id)}.json`);
}
const currentName = (intent, item) => `current-${hash([intent, item])}.json`;
const currentFile = (tree, intent, item) => path.join(dispatchDirectory(tree), currentName(intent, item));
const itemsOf = (record) => record.assignment.items;

/** Write the record and the current file of each item it covers, each through a rename. */
function saveDispatch(tree, record) {
  const { intent } = record.assignment;
  const signed = signedCopy(tree, record);
  const file = recordFile(tree, record.dispatchId);
  const writes = [[file, signed], ...itemsOf(record).map((item) => [currentFile(tree, intent, item),
    signedCopy(tree, { version: 3, intent, item, dispatchId: record.dispatchId })])];
  // A record that stands goes last: a run killed before that leaves the one its current files name.
  if (fs.existsSync(file)) writes.push(writes.shift());
  for (const [target, body] of writes) putWhole(target, body);
  return signed;
}

/** Write `body` to `target` through a rename, so nobody reads half of it. */
function putWhole(target, body) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const pending = `${target}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(pending, `${JSON.stringify(body)}\n`, { mode: 0o600 });
  fs.renameSync(pending, target);
}

/**
 * Put `runs` of `item` on the list of the record that answers for it now (run-owed-list.cjs). That record's own file alone is
 * written: an item it covers too may have gone on with a dispatch of its own since, and its current file names that one.
 */
const recordRuns = (tree, intent, item, runs) => withSequenceLock(tree, () => {
  const record = lastRecord(tree, intent, item);
  putWhole(recordFile(tree, record.dispatchId), signedCopy(tree, withMore(record, runs)));
});

function validateSigned(tree, record) {
  if (!signedHere(tree, record) || ![2, 3].includes(record.version) || record.tree !== fs.realpathSync(tree) || !record.dispatchId) {
    throw broken(tree, `dispatch snapshot signature or tree identity is invalid: the record of dispatch ${(record || {}).dispatchId} was changed ` +
      'or is another tree\'s');
  }
  return record;
}

/** The record of dispatch `id` as its file holds it, its signature not checked yet, or null without the file. */
function readRecord(tree, id) {
  const file = recordFile(tree, id);
  if (!fs.existsSync(file)) return null;
  const record = readJson(file);
  if (!record || record.dispatchId !== id || !record.assignment) throw broken(tree, `the record of dispatch ${id} does not read: ${file}`);
  return record;
}

/**
 * What the current file `file` of an item holds, null without the file: the `id` of the dispatch that
 * answers for the item, with the `intent` and the `item` it was signed for, or with the whole `record`
 * as a runner before version 3 wrote it, its signature not checked yet.
 */
function readCurrent(tree, file) {
  if (!fs.existsSync(file)) return null;
  const held = readJson(file);
  if (held && held.assignment) return { id: held.dispatchId, record: held };
  if (!signedHere(tree, held) || path.basename(file) !== currentName(held.intent, held.item)) {
    throw broken(tree, `the current file of an item was changed or is another item's: ${file}`);
  }
  return { id: held.dispatchId, intent: held.intent, item: held.item };
}

/** The record the current file `file` answers with, or null without the file. */
function recordAt(tree, file, current = readCurrent(tree, file)) {
  if (!current || current.record) return current && current.record;
  const record = readRecord(tree, current.id);
  if (!record) throw broken(tree, `the record of dispatch ${current.id}, which answers for ${current.item}, is missing: ${recordFile(tree, current.id)}`);
  validateSigned(tree, record);
  if (record.assignment.intent !== current.intent || !itemsOf(record).includes(current.item)) {
    throw broken(tree, `the current file of ${current.item} names dispatch ${current.id}, which does not cover it: ${file}`);
  }
  return record;
}

/** The record the current file of `item` names, also one a later dispatch superseded, or null when none ever covered it here. */
const lastRecord = (tree, intent, item) => recordAt(tree, currentFile(tree, intent, item));

function validateDispatch(tree, record, expected = {}, accepted = true) {
  validateSigned(tree, record);
  if (expected.intent && record.assignment.intent !== expected.intent) throw refuse('dispatch snapshot belongs to another intent');
  if (expected.item && !itemsOf(record).includes(expected.item)) throw refuse('dispatch snapshot belongs to another item');
  const { intent } = record.assignment;
  const current = itemsOf(record).map((item) => readCurrent(tree, currentFile(tree, intent, item)));
  if (current.some((held) => held && held.id !== record.dispatchId)) throw refuse('dispatch was superseded by a newer item attempt');
  const lost = itemsOf(record).filter((item, index) => !current[index]);
  if (lost.length > 0) {
    throw refuse(`dispatch ${record.dispatchId} covers ${lost.join(', ')} and no current file says so: it was removed, or the dispatch-log was ` +
      `stopped halfway. Run ${chainDispatchCall(tree, intent, itemsOf(record))}`);
  }
  if (accepted && record.phase !== 'accepted') throw refuse('item verification needs an accepted dispatch snapshot');
  return record;
}

/** The attempts behind a record, itself first and the first attempt last. */
function lineage(tree, record) {
  const seen = new Map();
  const queue = [record];
  while (queue.length > 0) {
    const entry = queue.shift();
    if (seen.has(entry.dispatchId)) continue;
    seen.set(entry.dispatchId, validateSigned(tree, entry));
    for (const id of entry.previous || []) {
      const prior = readRecord(tree, id);
      if (!prior) throw broken(tree, `earlier dispatch ${id} of ${itemsOf(record).join(', ')} is missing from the cache`);
      queue.push(prior);
    }
  }
  return [...seen.values()];
}

/**
 * The first attempt of a lineage. A dispatch over several completed items joins their histories,
 * each with a first attempt of its own: the earliest of them is the baseline, so the reading of
 * the joined history never depends on the order of the ids it was joined from.
 */
function firstAttempt(members) {
  const roots = members.filter((entry) => !(entry.previous || []).length);
  const sequenced = roots.length > 1 && roots.every((entry) => Number.isInteger((entry.beforeSnapshot || {}).seq));
  if (sequenced) return roots.reduce((first, entry) => (entry.beforeSnapshot.seq < first.beforeSnapshot.seq ? entry : first));
  return roots[roots.length - 1] || members[members.length - 1];
}

/** A record as verification reads it: the first attempt's baseline and every accepted or carried file. */
function effective(tree, record) {
  const members = lineage(tree, record);
  const root = firstAttempt(members);
  const claimed = new Set();
  for (const entry of members.filter((member) => member.phase === 'accepted')) {
    for (const file of [...claimedPaths(entry), ...exactPaths(entry.completion.carried || [])]) claimed.add(file);
  }
  return { record, members, ids: new Set(members.map((entry) => entry.dispatchId)), before: root.beforeSnapshot, claimed: [...claimed].sort() };
}

/**
 * What a new dispatch of `items` of `intent` is signed with: the current records it supersedes, by id, and its
 * frozen ownership, the spec's `editable` with every grant of those records but one for another item alone, or the part
 * of it `owns` names.
 */
function planned(tree, intent, items, editable, owns = null) {
  const previous = new Map();
  for (const item of items) {
    const current = recordAt(tree, currentFile(tree, intent, item));
    if (current) previous.set(validateSigned(tree, current).dispatchId, current);
  }
  const whole = grants.withGrants({ editable }, grants.inherited([...previous.values()], items));
  return { intent, previous, ownership: owns ? grants.narrowed(whole, owns, tree) : whole };
}

/** The orchestrator captures this immediately before it launches the builder of an item or a chain. */
const recordDispatch = (tree, options) => withSequenceLock(tree, () => started(tree, options));

/** The record of a dispatch that starts. The caller holds the tree's sequence lock. */
function started(tree, options) {
  const id = options.dispatch_id;
  const items = options.items || (options.item ? [options.item] : []);
  if (!id || !options.intent || items.length === 0 || !Array.isArray(options.editable)) {
    throw refuse('dispatch baseline needs intent, item, dispatch_id and editable paths');
  }
  const prior = readRecord(tree, id);
  if (prior) {
    validateDispatch(tree, prior, { intent: options.intent }, false);
    const signed = options.owns ? [grants.ownedAtStart(prior), options.owns] : [grants.startedWith(prior), options.editable];
    if (hash([itemsOf(prior), signed[0]]) !== hash([items, signed[1]])) {
      throw refuse('dispatch ownership is immutable');
    }
    if (((options.keeps || {}).sweep || prior.sweep) !== prior.sweep) throw refuse(`dispatch ${id} went out with another sweep: log a fresh one`);
    return prior;
  }
  const { previous, ownership } = planned(tree, options.intent, items, options.editable, options.owns);
  return saveDispatch(tree, {
    version: 3,
    tree: fs.realpathSync(tree),
    dispatchId: id,
    phase: 'started',
    assignment: { intent: options.intent, items, ownership },
    ...(options.tier ? { tier: options.tier } : {}),
    ...options.keeps,
    // The lines that wait on a run go along with each item, from the record that answered for it until now.
    ...inheritedList(items, (item) => recordAt(tree, currentFile(tree, options.intent, item))),
    previous: [...previous.keys()].sort(),
    beforeSnapshot: keepListing(tree, nextSnapshot(tree)),
  });
}

/**
 * The items a dispatch-log for `items` covers: every item their current records cover, to a
 * fixpoint, so a correction of one item of a chain is logged for the whole chain. `takenIn` holds
 * each item the caller did not name, with the dispatch id of the current record that covers it. One that `leaves`
 * names is not taken along and stands in `left`: its current file goes on naming the record it came from.
 */
function coveredItems(tree, intent, items, leaves = () => false) {
  const covered = [...items];
  const takenIn = [];
  const left = [];
  for (let index = 0; index < covered.length; index += 1) {
    const current = recordAt(tree, currentFile(tree, intent, covered[index]));
    for (const item of current ? itemsOf(current) : []) {
      if (covered.includes(item) || left.includes(item)) continue;
      if (leaves(item)) {
        left.push(item);
        continue;
      }
      covered.push(item);
      takenIn.push({ item, dispatch_id: current.dispatchId });
    }
  }
  return { items: covered, takenIn, left };
}

/**
 * Freeze the accepted result, checked against the baseline: every reported path changed since
 * this dispatch, or since the item's first attempt, accepted or not, which this one carries. A
 * second accept with the same list is a no-op and with another list a refusal, never a silent keep.
 * A path of the ledger stays in `reported` alone. `options.door` reads the accept before it is
 * written and may refuse it (run-dispatch-doors.cjs). `options.owed` holds the lines that wait on a run (run-owed-runs.cjs),
 * and `options.removed` the tests that went (run-removed-names.cjs).
 */
function acceptDispatch(tree, options) {
  // Asked before the lock, which makes the folder it lies in: a tree that never dispatched gets none.
  if (!readRecord(tree, options.dispatch_id)) {
    throw refuse(`no dispatch ${options.dispatch_id} recorded for ${fs.realpathSync(tree)}: pass the --tree its dispatch-log used`);
  }
  return withSequenceLock(tree, () => frozen(tree, options));
}

/** A completion with what its hand-back leaves standing (run-correction.cjs), beside what an earlier accept of it named. */
const withStays = (completion, stays) => (stays ? { ...completion, stays: { ...completion.stays, ...stays, files: { ...(completion.stays || {}).files, ...stays.files } } } : completion);
/** The same with what it says of the tests it took out. */
const withNames = (completion, { stays, removed }) => withRemoved(withStays(completion, stays), removed);

/** The record of an accepted dispatch. The caller holds the tree's sequence lock. */
function frozen(tree, options) {
  const record = readRecord(tree, options.dispatch_id);
  validateDispatch(tree, record, {}, false);
  const reported = exactPaths(options.changed_paths);
  if (record.phase === 'accepted') {
    if (hash(record.completion.reported) === hash(reported)) return options.stays || options.owed || options.removed ? saveDispatch(tree, withEntries({ ...record, completion: withNames(record.completion, options) }, options.owed)) : record;
    throw refuse(`dispatch ${record.dispatchId} is already accepted with ${record.completion.reported.join(', ') || 'no paths'}: ` +
      'a correction takes a fresh dispatch-log');
  }
  const snapshot = nextSnapshot(tree);
  const changed = snapshotDelta(listed(tree, record.beforeSnapshot), snapshot);
  const view = effective(tree, record);
  const earlier = new Set([...view.claimed, ...snapshotDelta(listed(tree, view.before), snapshot)]);
  // The ledger is no item's work, so a builder that reports its own spec claims nothing with it.
  const code = reported.filter((file) => !lib.inLedger(file));
  const claim = code.filter((file) => changed.includes(file));
  const carried = code.filter((file) => !changed.includes(file) && earlier.has(file));
  const missing = reported.filter((file) => !changed.includes(file) && !earlier.has(file));
  if (missing.length > 0) throw refuse(`accepted paths have no dispatch patch: ${missing.join(', ')}`);
  if (options.door) options.door({ record, view, snapshot, changed, reported });
  return saveDispatch(tree, withEntries({
    ...record,
    version: 3,
    phase: 'accepted',
    completion: withNames({ filesModified: claim, carried, reported }, options),
    acceptedSnapshot: keepListing(tree, snapshot),
  }, options.owed));
}

/** The newest snapshot any record of the tree names, whole, or null when none does or HEAD is no longer built on its commit. */
function lastSnapshot(tree, records) {
  const taken = records.flatMap((record) => [record.beforeSnapshot, record.acceptedSnapshot]).filter((snapshot) => snapshot && Number.isInteger(snapshot.seq));
  if (taken.length === 0) return null;
  const last = taken.reduce((left, right) => (right.seq > left.seq ? right : left));
  return lib.git(tree, ['merge-base', '--is-ancestor', last.head_sha, 'HEAD'], { tolerate: true }) === null ? null : listed(tree, last);
}

/** How the records of `intent` come over from the machine that dispatched it, for a refusal of a tree that lacks them. */
const carryOver = (tree, intent = '<intent-id>') =>
  `When another machine dispatched it, run there: ${carryOutCall(intent)}, then here: ${carryInCall(intent, tree)}`;

function loadDispatch(tree, options) {
  const record = options.snapshot ||
    (options.dispatch_id ? readRecord(tree, options.dispatch_id) : recordAt(tree, currentFile(tree, options.intent, options.item)));
  if (!record) {
    throw refuse(`no dispatch recorded for ${options.dispatch_id || options.item}: run dispatch-log before the builder ` +
      `starts and accept-dispatch on its result. ${carryOver(tree, options.intent)}, or name a baseline with --since`);
  }
  return validateDispatch(tree, record, options);
}

/** Every record of this tree one by one, superseded and started ones too, each refused unless it stands as its key signed it. */
function* everyRecord(tree) {
  const directory = dispatchDirectory(tree);
  for (const name of fs.existsSync(directory) ? fs.readdirSync(directory).filter((file) => /^[a-f0-9]{64}\.json$/.test(file)) : []) {
    const file = path.join(directory, name);
    const record = readJson(file);
    if (!record || !record.dispatchId || recordFile(tree, record.dispatchId) !== file) throw broken(tree, `a dispatch record does not read: ${file}`);
    yield validateSigned(tree, record);
  }
}

/** Whether the current file of every one of `items` names the dispatch `id`. */
const answers = (tree, intent, items, id) => items.every((item) => (readCurrent(tree, currentFile(tree, intent, item)) || {}).id === id);

/**
 * Every current record of this tree, one per dispatch. One that lost the current file of one of its
 * items is still current: it goes on holding its files, and `validateDispatch` refuses it.
 */
function currentRecords(tree) {
  const directory = dispatchDirectory(tree);
  if (!fs.existsSync(directory)) return [];
  const ids = new Map();
  const records = new Map();
  for (const name of fs.readdirSync(directory).filter((file) => /^current-[a-f0-9]{64}\.json$/.test(file))) {
    const file = path.join(directory, name);
    const current = readCurrent(tree, file);
    ids.set(name, current.id);
    records.set(current.id, recordAt(tree, file, current));
  }
  return [...records.values()].filter((record) => itemsOf(record)
    .every((item) => [undefined, record.dispatchId].includes(ids.get(currentName(record.assignment.intent, item)))));
}

module.exports = {
  ...snapshots,
  listed,
  acceptDispatch,
  answers,
  carryOver,
  claimedPaths,
  coveredItems,
  currentRecords,
  effective,
  everyRecord,
  itemsOf,
  lastSnapshot,
  lastRecord,
  lineage,
  loadDispatch,
  planned,
  readRecord,
  recordDispatch,
  recordFile,
  recordRuns,
  saveDispatch,
  signedCopy,
  validateDispatch,
};
