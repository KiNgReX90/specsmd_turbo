'use strict';

/**
 * `run.cjs carry`: the dispatch records of an intent taken to the machine its run branch goes on at.
 *
 * A record is signed with a key of its own machine and lies in that machine's cache, and the run branch holds
 * none. So an intent paused on one machine and resumed on another came without its baselines, its accepts and
 * its grants, and nothing built before could be proven there. `--out` checks every record of the intent with
 * the key here and writes them to one file outside the repository, and prints that file's sha256. `--in` takes
 * the file on the other machine by that digest, which the session brings along and the file does not hold, and
 * signs each record again with the key there. No key leaves its machine, and nothing of it goes into git.
 *
 * A snapshot travels as what its commit does not explain (run-carry-files.cjs): the hash of an edit no commit
 * holds and never its bytes, which the session moves itself, before the carry or after it. `--out` names those
 * paths, and `--in` the ones that are not here yet.
 *
 * `--in` checks before it writes. A dispatch this tree recorded on its own refuses the file, since nothing on
 * record says which of the two came first, and so does an accept or a grant the file lacks. What an owed run said here goes along
 * with what one said there (run-owed-list.cjs). A dispatch of another intent, in a checkout that builds several, is passed over when
 * it ran before all the file brings. Then it writes
 * the records in the order they began, so the newest attempt of an item is the one left current, each with its
 * listings before it. What this tree holds as the file does stays as it stands. So the same call finishes a
 * carry that was cut off, and an intent may come back to the machine it left.
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const dispatch = require('./run-dispatch.cjs');
const { hiddenFor, readGit } = require('./run-carry-files.cjs');
const { bareLines, mergeLines, readLines } = require('./run-dispatch-log.cjs');
const { grantsOf, sameGrant } = require('./run-grant.cjs');
const { keepListing, numberPast } = require('./run-listings.cjs');
const { beyondList, lackedRuns, runsOf, withRuns } = require('./run-owed-list.cjs');
const { carryInCall, carryOutCall, shellPath } = require('./run-call.cjs');
const { namePaths } = require('./run-tree-read.cjs');
const { refuseOtherRecord, refuseOtherTree } = require('./run-worktrees.cjs');

const { RunError } = lib;
const { itemsOf, refuse } = dispatch;

const USAGE = 'carry <intent-id> --out <file> | --in <file> --digest <sha256> [--tree <dir>]';
/** The form of the file, which both machines have to read alike. */
const VERSION = 2;
/** What a record holds of the machine it lies on. */
const OF_ITS_MACHINE = ['version', 'tree', 'signature'];

const sha256 = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');
const snapshotsOf = (record) => [record.beforeSnapshot, record.acceptedSnapshot].filter(Boolean);
const named = (record) => `dispatch ${record.dispatchId} for ${itemsOf(record).join(', ')}`;
const counted = (count) => `${count} dispatch${count === 1 ? '' : 'es'}`;

/** The file `--out` or `--in` names, refused inside this repository, where a commit could take it in. */
function fileOf(tree, flag, options) {
  const file = path.resolve(options.cwd || process.cwd(), options[flag]);
  const folder = path.dirname(file);
  const stat = fs.statSync(file, { throwIfNoEntry: false });
  if (!fs.existsSync(folder) || (stat && stat.isDirectory())) throw new RunError(`--${flag} ${file}: name a file, in a folder that is there`, 'BAD_ARGS', 1);
  const repository = (dir) => {
    const common = lib.git(dir, ['rev-parse', '--git-common-dir'], { tolerate: true });
    return common && fs.realpathSync(path.resolve(dir, common));
  };
  if (repository(folder) === repository(tree)) {
    throw refuse(`--${flag} ${file} lies in this repository, and the dispatch records never go into git: name a file outside it and outside its worktrees`);
  }
  return file;
}

/**
 * What no commit holds of the tree now and of the newest snapshot of `records`, by path, the tree's own first: the next
 * dispatch-log reads either as a change until it stands there too. The ledger a snapshot saw has moved on since.
 */
function uncommitted(git, records) {
  const last = records.flatMap(snapshotsOf).reduce((one, other) => (other.seq > one.seq ? other : one));
  const seen = Object.entries(last.differs).filter(([file, entry]) => entry && entry.kind && !lib.inLedger(file));
  return { ...Object.fromEntries(seen), ...git.unexplained(git.now).differs };
}

/** Every record of `intent` in this tree, as its key signed it, with each snapshot as what its commit does not explain, and what is uncommitted. */
function packed(tree, intent) {
  const git = readGit(tree);
  const records = [];
  for (const record of dispatch.everyRecord(tree)) {
    if (record.assignment.intent !== intent) continue;
    if (snapshotsOf(record).some((snapshot) => !Number.isInteger(snapshot.seq))) {
      throw refuse(`${named(record)} was recorded before snapshots took a number, so nothing says when it ran: no verify-item reads it here and none ` +
        'would there');
    }
    const kept = { ...record };
    for (const field of OF_ITS_MACHINE) delete kept[field];
    for (const part of ['beforeSnapshot', 'acceptedSnapshot']) {
      if (record[part]) kept[part] = git.unexplained(dispatch.listed(tree, record[part]));
    }
    records.push(kept);
  }
  if (records.length === 0) throw refuse(`no dispatch of ${intent} is recorded for ${fs.realpathSync(tree)}: pass the --tree its dispatch-log used`);
  return { head: git.now.head_sha, records, open: uncommitted(git, records) };
}

function carryOut(tree, intent, options) {
  refuseOtherTree(tree, intent, `carry ${intent}`, 'this tree holds none of them');
  const file = fileOf(tree, 'out', options);
  const { head, records, open } = packed(tree, intent);
  const body = `${JSON.stringify({ version: VERSION, intent, head_sha: head, uncommitted: open, log: bareLines(tree, intent), records })}\n`;
  // Through a rename, so a file that stood there keeps neither its bytes nor who may read it.
  const pending = `${file}.${crypto.randomUUID()}.tmp`;
  try {
    fs.writeFileSync(pending, body, { mode: 0o600, flag: 'wx' });
    fs.renameSync(pending, file);
  } finally {
    fs.rmSync(pending, { force: true });
  }
  const digest = sha256(body);
  const names = Object.keys(open).sort();
  const out = [`carried ${counted(records.length)} of ${intent} out to ${file}`, `digest ${digest}`,
    `take it in on the other machine, the run branch pushed here and pulled there: ${carryInCall(intent, '<tree>', digest)}`];
  if (names.length > 0) out.push(`uncommitted here, now or at the last dispatch, so neither the branch nor the file brings the bytes: ${namePaths(names)}. Make ${names.length > 1 ? 'them' : 'it'} the same there by hand`);
  return { exit: 0, payload: { intent, file, digest, head_sha: head, dispatches: records.map((record) => record.dispatchId), uncommitted: names }, out };
}

/** What the file holds, once its bytes are the ones `--digest` names and it is of this intent and of a form read here. */
function readCarried(intent, file, digest) {
  const again = `Carry it out again on the machine that dispatched with ${carryOutCall(intent)}`;
  if (!digest) throw refuse(`${file} is taken in by the sha256 the call that wrote it printed: pass it as --digest`);
  let bytes;
  try {
    bytes = fs.readFileSync(file);
  } catch (error) {
    throw refuse(`${file} cannot be read: ${error.message}`);
  }
  // Its own hash is not printed: whoever reads this would pass that one next.
  if (sha256(bytes) !== digest) {
    throw refuse(`${file} is not the file --digest names: it was changed or cut short on the way, or the digest is of another one. ${again}, and ` +
      'take the digest from what that call prints');
  }
  let carried = null;
  try {
    carried = JSON.parse(bytes.toString('utf8'));
  } catch (error) {
    carried = null;
  }
  if (!carried || carried.version !== VERSION) throw refuse(`${file} is in a form this runner does not read: have the same version of the flow on both machines. ${again}`);
  if (carried.intent !== intent) throw refuse(`${file} holds the dispatches of ${carried.intent}, not of ${intent}`);
  return carried;
}

/** Refuse a repository that lacks a commit the records were taken on: their listings are built from it, and verify-item reads the diff since it. */
function refuseMissing(tree, { head_sha: head, records }) {
  const has = (commit) => lib.git(tree, ['rev-parse', '--verify', '--quiet', `${commit}^{commit}`], { tolerate: true }) !== null;
  if (!has(head) || lib.git(tree, ['merge-base', '--is-ancestor', head, 'HEAD'], { tolerate: true }) === null) {
    throw refuse(`the tree that dispatched stood on ${head}, which HEAD of ${tree} does not hold: push the run branch there and pull it here first`);
  }
  const lost = [...new Set(records.flatMap(snapshotsOf).map((snapshot) => snapshot.head_sha))].filter((commit) => !has(commit));
  if (lost.length > 0) {
    throw refuse(`a dispatch was taken on ${lost.join(', ')}, which this repository does not have and the run branch does not hold: fetch ` +
      `${lost.length > 1 ? 'those commits' : 'that commit'} from the machine that dispatched first`);
  }
}

/** What an accept froze, as far as it reads the same on two machines: its listing holds the bytes of the one it was taken on. */
const acceptOf = (record) => (record.phase === 'accepted'
  ? dispatch.hash([record.completion, record.acceptedSnapshot.seq, record.acceptedSnapshot.head_sha]) : null);
const startOf = ({ assignment, previous, beforeSnapshot }) => dispatch.hash([assignment.intent, assignment.items, previous || [], beforeSnapshot.seq, beforeSnapshot.head_sha]);
const grantsBeyond = (record, other) => grantsOf(record).filter((entry) => !grantsOf(other).some((one) => sameGrant(one, entry)));

/**
 * The way on for an intent whose records this checkout cannot put in order: a tree of its own, at the `head` the file was
 * written on. What another intent landed here since is not in it, where a dispatch-log would read it as a change nobody made.
 */
function ownTreeWay(tree, intent, { file, digest, head }) {
  const root = lib.primaryRoot(tree);
  const place = path.join(path.dirname(root), `${path.basename(root)}-inferno-${intent}`);
  return `git worktree add -b inferno-intent/${intent}-${lib.stamp()} ${shellPath(place)} ${head}, then ` +
    carryInCall(intent, place, digest, file);
}

/** Refuse one of `others`, records of other intents in this tree, that did not run before every snapshot the file brings. */
function refuseBeside(tree, intent, others, brought, from) {
  const first = Math.min(...brought.map((snapshot) => snapshot.seq));
  const record = others.find((one) => snapshotsOf(one).some((snapshot) => snapshot.seq >= first));
  if (!record) return;
  throw refuse(`${named(record)} is of ${record.assignment.intent} and was recorded in ${fs.realpathSync(tree)} after ${intent} left it, or before ` +
    `${intent} came, so nothing says which of the two ran first. Give ${intent} a tree of its own and take the file in there: ${ownTreeWay(tree, intent, from)}`);
}

/**
 * Every record of `intent` in this tree by its id, each refused unless the file holds it with the accept and the grants it
 * has here. `from` is the `file` and the `digest` the call named, and the `head` the file was written on.
 */
function heldHere(tree, intent, records, from) {
  const carried = new Map(records.map((record) => [record.dispatchId, record]));
  const held = new Map();
  const others = [];
  // Reads every current file too, so one that does not read refuses the carry here and not halfway.
  dispatch.currentRecords(tree);
  for (const record of dispatch.everyRecord(tree)) {
    if (record.assignment.intent !== intent) {
      others.push(record);
      continue;
    }
    const other = carried.get(record.dispatchId);
    const lacks = (what) => refuse(`${named(record)} ${what}, so taking the file in would lose what ${fs.realpathSync(tree)} holds. Carry it ` +
      'out of a tree that holds both, or keep this one: dispatch the item here, grant each earlier path on that dispatch again, and prove it with ' +
      '--since at the commit before its first dispatch');
    if (!other || startOf(record) !== startOf(other)) throw lacks('was recorded here and the file does not hold it');
    if (acceptOf(record) && acceptOf(record) !== acceptOf(other)) throw lacks('is accepted here and not so in the file');
    const [granted] = grantsBeyond(record, other);
    const waits = beyondList(record, other);
    if (waits) throw lacks(`holds an owed run here that the file does not: ${waits}`);
    if (granted) throw lacks(`is granted ${granted.path}${granted.item ? ` for ${granted.item}` : ''} here and not in the file`);
    held.set(record.dispatchId, record);
  }
  const brought = records.flatMap((record) => {
    const here = held.get(record.dispatchId);
    return snapshotsOf(record).filter((snapshot) => !here || (snapshot === record.acceptedSnapshot && !here.acceptedSnapshot));
  });
  refuseBeside(tree, intent, others, brought, from);
  return held;
}

/** The paths of `open`, what the other tree had uncommitted, that are not here as they were there. The ledger is left out: it moves on with every step. */
const missingHere = (now, open) => Object.keys(open).filter((file) => !lib.inLedger(file) && dispatch.identity(now, file) !== dispatch.identity({ files: open }, file)).sort();

/** Write the records `carried` holds and this tree lacks. The caller holds the tree's sequence lock, as every step that writes a record does. */
function takeIn(tree, intent, carried, from) {
  const records = [...carried.records].sort((one, other) => one.beforeSnapshot.seq - other.beforeSnapshot.seq);
  const held = heldHere(tree, intent, records, from);
  const snapshots = records.flatMap(snapshotsOf);
  const git = readGit(tree);
  // Every listing is built before the first write: a blob git lacks leaves the tree as it was.
  for (const snapshot of snapshots) git.filesOf(snapshot);
  const hidden = hiddenFor(git.now.hidden, snapshots, Object.keys(carried.uncommitted));
  const added = new Set();
  const keep = (snapshot) => {
    const { head_sha: head, seq, hidden: theirs } = snapshot;
    const own = hidden(snapshot);
    Object.keys(own).forEach((file) => added.add(file));
    const whole = { version: 2, head_sha: head, files: git.filesOf(snapshot), hidden: { ...theirs, ...own } };
    return keepListing(tree, { ...whole, digest: dispatch.digestOf(whole), seq });
  };
  numberPast(tree, Math.max(...snapshots.map((snapshot) => snapshot.seq)));
  const newest = new Map(records.flatMap((record) => itemsOf(record).map((item) => [item, record.dispatchId])));
  const written = [];
  const ran = [...held.values()].flatMap(runsOf);
  for (const record of records) {
    const { dispatchId: id } = record;
    const here = held.get(id);
    const whole = here && acceptOf(here) === acceptOf(record) && grantsBeyond(record, here).length === 0 && !beyondList(record, here) &&
      lackedRuns(here, runsOf(record)).length === 0;
    if (whole && dispatch.answers(tree, intent, itemsOf(record).filter((item) => newest.get(item) === id), id)) continue;
    // `tree` stands before the snapshots: who clears the folder once the tree is gone reads a record no further than that.
    dispatch.saveDispatch(tree, whole ? here : {
      version: 3, tree: fs.realpathSync(tree), ...withRuns(record, ran),
      beforeSnapshot: here ? here.beforeSnapshot : keep(record.beforeSnapshot),
      ...(record.acceptedSnapshot ? { acceptedSnapshot: keep(record.acceptedSnapshot) } : {}),
    });
    written.push(record);
  }
  mergeLines(tree, intent, carried.log);
  return { written, hidden: [...added].sort(), missing: missingHere(git.now, carried.uncommitted) };
}

function carryIn(tree, intent, options) {
  refuseOtherRecord(tree, intent, `carry ${intent}`);
  const file = fileOf(tree, 'in', options);
  const carried = readCarried(intent, file, options.digest);
  refuseMissing(tree, carried);
  const from = { file, digest: options.digest, head: carried.head_sha };
  const { written, hidden, missing } = dispatch.withSequenceLock(tree, () => takeIn(tree, intent, carried, from));
  const items = [...new Set(written.flatMap(itemsOf))];
  const out = [written.length > 0 ? `took in ${counted(written.length)} of ${intent}: ${items.join(', ')}` : `${tree} holds every dispatch of the file already`];
  if (hidden.length > 0) {
    out.push(`${hidden.length} path${hidden.length > 1 ? 's' : ''} info/exclude hides here and not there, read as there before every dispatch: ` +
      hidden.slice(0, 5).join(', '));
  }
  if (missing.length > 0) {
    out.push(`uncommitted in the tree the file came from, and not here as there: ${namePaths(missing)}. Make ${missing.length > 1 ? 'them' : 'it'} the same here by ` +
      'hand, or dispatch-log and verify-item here read a change nobody made');
  }
  return { exit: 0, payload: { intent, tree, dispatches: written.map((record) => record.dispatchId), items, hidden, missing }, out };
}

/** The step itself, in the one direction the call names. */
function carry(intent, options) {
  if (!intent || Boolean(options.out) === Boolean(options.in)) throw new RunError(`usage: node run.cjs ${USAGE}`, 'BAD_ARGS', 1);
  const tree = options.tree || lib.repoRoot(options.cwd);
  // A tree that is no repository is refused as one, before anything is said of the file or of the records in it.
  lib.repoRoot(tree);
  return (options.out ? carryOut : carryIn)(tree, intent, options);
}

/**
 * What `worktree` says when it opens `tree` on a run branch that stood already and this machine logged no dispatch
 * of the intent: a halted item meets no refusal later, and its first dispatch-log here refuses the carry.
 */
function carryFirst(tree, intent) {
  if (readLines(tree, intent).length > 0) return [];
  return [`no dispatch of ${intent} is logged on this machine, and its records go in before the first dispatch-log here. ${dispatch.carryOver(tree, intent)}`];
}

module.exports = { carry, carryFirst };
