'use strict';

/**
 * The listings of a tree's dispatch snapshots, kept apart from the records that name them.
 *
 * A snapshot lists every path of the tree and a dispatch changes a few of them, so a record that held
 * its two snapshots cost the whole tree twice. Each snapshot a record names is written once instead, as
 * `listings/<seq>.json` in the tree's dispatch folder: the paths that changed since the newest listing
 * there, and every FULL_EVERY-th the whole tree, so no listing is read through a longer chain. A record
 * names a snapshot by `seq`, `head_sha` and `digest`, and `listed` gives its whole listing back.
 *
 * A listing is signed as a record is, it is never written again, and it stands before the record that
 * names it does. It holds changes on one that stood already, so two written at the same time need no lock,
 * and an accept that is refused leaves none. The digest the record signs covers the files and the paths
 * `info/exclude` hides. A listing that is missing, that was changed or that no longer adds up to that
 * digest is refused, never read as an empty tree. A snapshot that holds its files itself, as every one in a
 * record before version 3 does, is read as it stands. One a carry brought in holds each path git has as a checkout
 * of this machine has it, whatever machine took the snapshot (run-carry-files.cjs).
 */

const fs = require('fs');
const path = require('path');

const { RunError } = require('./run-error.cjs');
const { atomicWrite } = require('./state-store.cjs');
const { captureSnapshot, checkSnapshot, digestOf, dispatchDirectory, readJson } = require('./run-snapshot.cjs');
const { broken, signedCopy, signedHere } = require('./run-dispatch-sign.cjs');

/** How many snapshots share one whole listing. */
const FULL_EVERY = 64;
const LISTING = /^(\d+)\.json$/;

const folderOf = (tree) => path.join(dispatchDirectory(tree), 'listings');

/** The number of the newest listing in `folder`, 0 with none. */
function newest(folder) {
  const names = fs.existsSync(folder) ? fs.readdirSync(folder) : [];
  return names.map((name) => LISTING.exec(name)).filter(Boolean).reduce((last, [, seq]) => Math.max(last, Number(seq)), 0);
}

/** The listing `seq` as it was written, its changes on the listing `after`, or the whole tree when `after` is null. */
function readLink(tree, file, seq) {
  const link = readJson(file);
  if (!signedHere(tree, link) || link.seq !== seq || link.tree !== fs.realpathSync(tree)) {
    throw broken(tree, `the listing of dispatch snapshot ${seq} was changed or is another tree's: ${file}`);
  }
  return link;
}

/**
 * What this process read, by file: a loop over the records of a tree asks for one listing many times,
 * and each stands on up to FULL_EVERY others. An entry holds while its file and every one under it do.
 */
const known = new Map();

/** The listing `seq` with the one it stands `on`, its place in the chain and, once somebody asked for it, its whole listing. */
function entryAt(tree, folder, seq) {
  const file = path.join(folder, `${seq}.json`);
  const stat = fs.statSync(file, { throwIfNoEntry: false });
  if (!stat) throw broken(tree, `the listing of dispatch snapshot ${seq} is missing: ${file}`);
  const stamp = [stat.size, stat.mtimeMs, stat.ctimeMs, stat.ino].join(':');
  const kept = known.get(file);
  const link = kept && kept.stamp === stamp ? kept.link : readLink(tree, file, seq);
  const on = link.after === null ? null : entryAt(tree, folder, link.after);
  if (kept && kept.link === link && kept.on === on) return kept;
  const entry = { stamp, link, on, place: on ? on.place + 1 : 1, whole: on ? null : { files: link.files, hidden: link.hidden } };
  known.set(file, entry);
  return entry;
}

/** The whole listing of an entry: one copy of the nearest whole one under it, with every change since. */
function wholeOf(entry) {
  if (entry.whole) return entry.whole;
  const links = [];
  let from = entry;
  for (; !from.whole; from = from.on) links.unshift(from.link);
  const whole = { files: { ...from.whole.files }, hidden: { ...from.whole.hidden } };
  for (const link of links) {
    for (const part of ['files', 'hidden']) {
      Object.assign(whole[part], link[part]);
      for (const file of link.gone[part]) delete whole[part][file];
    }
  }
  entry.whole = whole;
  return whole;
}

/**
 * Write the listing of `snapshot`, on the newest one there when that one reads and leaves room in its chain,
 * and return what a record keeps of the snapshot. Called right before that record is written.
 */
function keepListing(tree, snapshot) {
  const folder = folderOf(tree);
  const before = newest(folder);
  let on = null;
  try {
    on = before > 0 ? entryAt(tree, folder, before) : null;
  } catch (error) {
    // Whoever reads a record that names it refuses it. This snapshot needs none of it: it starts a chain of its own.
    if (!(error instanceof RunError)) throw error;
  }
  const target = path.join(folder, `${snapshot.seq}.json`);
  // Only a carry writes a number again (run-carry.cjs), one no record here names. The newest listing may stand on it, so it is written whole.
  const chained = on !== null && on.place < FULL_EVERY && !fs.existsSync(target);
  const was = chained ? wholeOf(on) : { files: {}, hidden: {} };
  // A tracked file that is gone from the disk is listed as null, so a path no longer listed at all is told apart from it.
  const changed = (part) => Object.fromEntries(Object.entries(snapshot[part])
    .filter(([file, entry]) => JSON.stringify(was[part][file]) !== JSON.stringify(entry)));
  const gone = (part) => Object.keys(was[part]).filter((file) => !Object.hasOwn(snapshot[part], file));
  atomicWrite(target, JSON.stringify(signedCopy(tree, {
    version: 1, tree: fs.realpathSync(tree), seq: snapshot.seq, after: chained ? before : null,
    files: changed('files'), hidden: changed('hidden'), gone: { files: gone('files'), hidden: gone('hidden') },
  })));
  return { seq: snapshot.seq, head_sha: snapshot.head_sha, digest: snapshot.digest };
}

const counterOf = (tree) => path.join(dispatchDirectory(tree), 'sequence');

/** The last number the tree gave out. It is past every listing too, so after a lost counter none is written over. */
function lastNumber(tree) {
  const counter = counterOf(tree);
  const last = Number.parseInt(fs.existsSync(counter) ? fs.readFileSync(counter, 'utf8') : '0', 10) || 0;
  return Math.max(last, newest(folderOf(tree)));
}

/** Have the next snapshot of the tree numbered past `seq`, the newest one a carry brings in. The caller holds the sequence lock. */
function numberPast(tree, seq) {
  if (lastNumber(tree) < seq) atomicWrite(counterOf(tree), `${seq}\n`);
}

/**
 * A snapshot for a record to name, whole, under the tree's next sequence number. The caller holds the sequence lock until that
 * record is saved: a carry (run-carry.cjs) that ran in between would take the number for one no record names, and write over it.
 */
function nextSnapshot(tree) {
  const seq = lastNumber(tree) + 1;
  atomicWrite(counterOf(tree), `${seq}\n`);
  return { ...captureSnapshot(tree), seq };
}

/** The whole listing of a snapshot as a record holds it, checked against the digest that record signed. */
function listed(tree, snapshot) {
  if (!snapshot || snapshot.files) return checkSnapshot(snapshot);
  const read = { version: 2, ...snapshot, ...wholeOf(entryAt(tree, folderOf(tree), snapshot.seq)) };
  if (digestOf(read) !== snapshot.digest) {
    throw broken(tree, `the listing of dispatch snapshot ${snapshot.seq} is not the one its record was signed with`);
  }
  return read;
}

module.exports = { keepListing, listed, nextSnapshot, numberPast };
