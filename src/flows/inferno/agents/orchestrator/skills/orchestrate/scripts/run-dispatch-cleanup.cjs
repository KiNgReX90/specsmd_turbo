'use strict';

/**
 * The dispatch folders of trees that are gone.
 *
 * Every dispatch record sits in the cache under `dispatch/<hash of its tree's real path>/`, and every
 * reader finds that folder by a tree that stands (dispatchDirectory in run-snapshot.cjs). Once the tree
 * is gone nothing reads its records again, nor the listings they name. So ship and teardown
 * remove the folder of the tree they removed, and `worktree` sweeps those of trees that left another
 * way: by hand, by a crash or by a move to another machine.
 *
 * A folder goes only when its tree is gone, every intent its records name is closed, and no record of
 * another folder names one of them. An intent is closed when the ledger holds it complete or the archive
 * holds it. One neither knows is not: the cache is named by the checkout's folder, so the records may be
 * another repository's. A tree opened again at the same path reads the folder as before, which is why
 * an open intent keeps its records though its tree is gone. A record that does not read keeps its
 * folder too. The logs `dispatch/<intent>.log` and the key the records are signed with always stay.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { hash, readJson } = require('./run-snapshot.cjs');
const { isComplete } = require('./state-transition.cjs');
const { archivePaths, archivedIds } = require('./state-archive.cjs');
const { ledgerOnBases } = require('./run-base.cjs');

/** A record's own file: a `current-` file beside it names it, or is a copy a runner before version 3 wrote. */
const RECORD = /^[a-f0-9]{64}\.json$/;
const FOLDER = /^[a-f0-9]{64}$/;

/** What stands before a record's snapshots is read from the file's first bytes: one of version 2 holds them whole, megabytes each. */
const HEAD_BYTES = 64 * 1024;
const SNAPSHOT = ',"beforeSnapshot":';

/** A record without its snapshots, or null when it does not read as one. */
function headOf(file) {
  let record;
  try {
    const bytes = Buffer.alloc(HEAD_BYTES);
    const handle = fs.openSync(file, 'r');
    let text;
    try {
      text = bytes.toString('utf8', 0, fs.readSync(handle, bytes, 0, HEAD_BYTES, 0));
    } finally {
      fs.closeSync(handle);
    }
    const end = text.indexOf(SNAPSHOT);
    record = end < 0 ? readJson(file) : JSON.parse(`${text.slice(0, end)}}`);
  } catch (error) {
    return null;
  }
  const whole = record && record.assignment && [record.tree, record.dispatchId, record.assignment.intent].every((value) => typeof value === 'string');
  return whole ? record : null;
}

/** Every record of a folder without its snapshots, null for one that does not read. */
const recordsIn = (folder) => fs.readdirSync(folder).filter((name) => RECORD.test(name)).map((name) => headOf(path.join(folder, name)));

/** The dispatches the records of a folder name and the folder does not hold: an attempt before them, or the one a grant was signed on. */
function namedOutside(folder) {
  const records = recordsIn(folder).filter(Boolean);
  const held = new Set(records.map((record) => record.dispatchId));
  return records.flatMap((record) => [...(record.previous || []), ...((record.assignment.ownership || {}).granted || []).map((entry) => entry.dispatch)])
    .filter((id) => !held.has(id));
}

/** Whether something stands at `tree`. Only a path that is not there is gone: one nobody can read counts as standing. */
function stands(tree) {
  try {
    fs.lstatSync(tree);
    return true;
  } catch (error) {
    return error.code !== 'ENOENT';
  }
}

/** The dispatch folders of the repository, the ledger's closed intents, and what each folder's records name elsewhere, read once. */
function context(root, ledger) {
  const base = path.join(lib.cacheDir(root), 'dispatch');
  const folders = fs.existsSync(base) ? fs.readdirSync(base).filter((name) => FOLDER.test(name)).map((name) => path.join(base, name)) : [];
  const archived = archivedIds(archivePaths(ledger.file).archiveFile);
  const outside = new Map();
  return {
    folders,
    closed: (id) => {
      const intent = ledger.intents.find((entry) => entry.id === id);
      return intent ? isComplete(intent.status) : archived.has(id);
    },
    // The folder that holds a dispatch never names it here, so the folder asked about needs no exception.
    naming: (id) => folders.find((other) => {
      if (!outside.has(other)) outside.set(other, namedOutside(other));
      return outside.get(other).includes(id);
    }),
  };
}

/** Why the folder holding `records` stays, or null when nothing can read it again. */
function whyKept(folder, records, { closed, naming }) {
  if (records.includes(null)) return 'one of its records does not read';
  if (records.some((record) => hash(record.tree) !== path.basename(folder))) return 'one of its records is of another tree';
  const standing = records.find((record) => stands(record.tree));
  if (standing) return `its tree ${standing.tree} stands`;
  const open = records.find((record) => !closed(record.assignment.intent));
  if (open) return `it holds records of ${open.assignment.intent}, which is not closed`;
  const named = records.find((record) => naming(record.dispatchId));
  if (named) return `a record in ${naming(named.dispatchId)} names its dispatch ${named.dispatchId}`;
  return null;
}

/**
 * Remove `folder`, the dispatch folder of `tree`, which ship or teardown just removed, and say so, or say
 * why it stays. An intent on a base the primary checkout does not stand on is closed in that base's ledger
 * alone, so each is read there; `config` is the one the step runs with. Nothing here throws: the ship already stands.
 */
function removeRecords(root, tree, folder, config = null) {
  try {
    if (!fs.existsSync(folder)) return [];
    const why = whyKept(folder, recordsIn(folder), context(root, ledgerOnBases(root, config || lib.readConfig(root))));
    if (why) return [`left ${folder}, the dispatch records of ${tree}: ${why}`];
    fs.rmSync(folder, { recursive: true, force: true });
    return [`removed ${folder}, the dispatch records of ${tree}`];
  } catch (error) {
    return [`left ${folder}, the dispatch records of ${tree}: ${error.message}`];
  }
}

/**
 * Remove every dispatch folder nothing can read again, one line each. A folder without a record names no
 * tree, so it stays, and so does one that cannot be removed: a sweep never stops the step it runs in.
 */
function sweepRecords(root, ledger) {
  const known = context(root, ledger);
  return known.folders.flatMap((folder) => {
    try {
      const records = recordsIn(folder);
      if (records.length === 0 || whyKept(folder, records, known)) return [];
      fs.rmSync(folder, { recursive: true, force: true });
      const intents = [...new Set(records.map((record) => record.assignment.intent))];
      return [`removed ${folder}, the dispatch records of ${records[0].tree}: that tree is gone and ${intents.join(', ')} ${intents.length > 1 ? 'are' : 'is'} closed`];
    } catch (error) {
      return [`left ${folder}: ${error.message}`];
    }
  });
}

module.exports = { removeRecords, sweepRecords };
