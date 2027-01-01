'use strict';

/**
 * What a review round of one item reads: the item's files, the paths of a correction round, and
 * which of the paths a dispatch reads the range deleted, which no reviewer can list.
 *
 * An item's files are those its spec owns and those any dispatch of the item claimed, a path the
 * orchestrator granted it included (run-grant.cjs). A grant sits on the dispatch record and never
 * in the spec, so a reader of the spec alone would leave a granted file unread. The paths of a
 * correction round are the item's files and the files the last review listed that changed since
 * the review on record; the same set decides whether a fix review is owed again and whether a
 * minor correction stayed inside the listed files. A path of the ledger is never among them, since
 * the proof leaves it out and the review binds none (run-review-file.cjs), but for the brief or an
 * item spec of the intent a finding names: the commit that changes it is that finding's correction.
 *
 * The set is read from the dispatch records, not from the item's proof: the step decides whether a
 * review is owed before it asks for a proof, a fix that lands without a verify-item behind it
 * still has its grant on record, and a proof holds a granted path only once a builder reported it.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const dispatch = require('./run-dispatch.cjs');
const { grantedFor, grantsOf } = require('./run-grant.cjs');
const { planFile } = require('./run-review-delta.cjs');
const { fileOf } = require('./run-review-lenses.cjs');
const { namePaths } = require('./run-tree-read.cjs');

const { RunError } = lib;

const inLedger = lib.inLedger;

/** The spec ownership of `id`, or none when its spec does not read. */
function specOwned(tree, intentId, id) {
  try {
    const manifest = lib.readItemSpec(tree, intentId, id).manifest || {};
    return (manifest.ownership && manifest.ownership.editable) || [];
  } catch (error) {
    if (error instanceof RunError) return [];
    throw error;
  }
}

/** What the item `id` owns: the paths of its spec, and each one a standing dispatch of it was granted for it by name (`grant --item`). */
function ownedOrNamed(tree, intentId, id) {
  const records = dispatch.currentRecords(tree).filter((record) => record.assignment.intent === intentId && dispatch.itemsOf(record).includes(id));
  return [...specOwned(tree, intentId, id), ...grantedFor(records, id)];
}

/** A record and the attempts behind it; a lineage the cache no longer holds whole is the record alone. */
function attempts(tree, record) {
  try {
    return dispatch.lineage(tree, record);
  } catch (error) {
    if (error instanceof RunError) return [record];
    throw error;
  }
}

/**
 * The paths one attempt claims by a grant: every one signed on it. A later record carries that grant and claims
 * nothing with it, so a join gives no item what another was granted. A grant whose own attempt is not
 * among those `known` is claimed where it is carried: no attempt left claims it.
 */
const claimedGrants = (record, known) => grantsOf(record).filter((entry) => entry.dispatch === record.dispatchId || !known.has(entry.dispatch))
  .map((entry) => entry.path);

/**
 * Every grant one attempt held, as its `path`, the `items` it is for and whether it `names` one: without a name it is
 * for each item of the attempt it was signed on, one of `known` or, when that left the cache, the one that carries it.
 */
const grantsAt = (record, known) => grantsOf(record).map(({ path: file, item, dispatch: signed }) => (
  { path: file, items: item ? [item] : dispatch.itemsOf(known.get(signed) || record), names: Boolean(item) }));

/** What an attempt reported once it was accepted, else nothing. */
function reportedBy(record) {
  const completion = record.phase === 'accepted' && record.completion ? record.completion : {};
  return [...(completion.filesModified || []), ...(completion.carried || [])].filter((file) => typeof file === 'string');
}

/**
 * What a record and each attempt behind it claim, `files`, those of them it `reported`, and the `grants` it held, with the
 * items that attempt covered, its phase, its tier and `head`, the commit it started from, walked once in a process: a signature covers a record's
 * grants, its report and the ids it superseded, so a record that changed is another key. Those few
 * values are kept and never the records, whose snapshots are megabytes each.
 */
const walked = new Map();

function attemptsBehind(tree, record) {
  const id = `${record.dispatchId} ${record.signature}`;
  if (!walked.has(id)) {
    const members = attempts(tree, record);
    const known = new Map(members.map((entry) => [entry.dispatchId, entry]));
    walked.set(id, members.map((entry) => {
      const reported = reportedBy(entry);
      return {
        items: dispatch.itemsOf(entry), files: [...claimedGrants(entry, known), ...reported], reported, grants: grantsAt(entry, known),
        phase: entry.phase, tier: entry.tier, head: (entry.beforeSnapshot || {}).head_sha,
      };
    }));
  }
  return walked.get(id);
}

/**
 * The paths any dispatch of the item claimed, grants included, outside the ledger. A dispatch of a
 * chain claims for every item it built, so a path another item of the chain owns by its spec, and
 * this one does not, is that item's. So is a path granted by name (`grant --item`) for others and not
 * granted for this one as well, by its name or for each. An attempt is read by the grants it held, so a later one
 * takes nothing from it, and one before the join that made the chain claims for the items it covered and
 * no other. A tree with no dispatch record, as one the released flow built, claims nothing.
 */
function dispatchClaims(tree, intentId, itemId) {
  const specs = new Map();
  const owns = (id) => specs.get(id) || specs.set(id, specOwned(tree, intentId, id)).get(id);
  const records = dispatch.currentRecords(tree)
    .filter((record) => record.assignment && record.assignment.intent === intentId && dispatch.itemsOf(record).includes(itemId));
  const claimed = new Set();
  for (const { items, files, grants } of records.flatMap((record) => attemptsBehind(tree, record)).filter((attempt) => attempt.items.includes(itemId))) {
    const others = items.filter((id) => id !== itemId).flatMap(owns);
    for (const file of files) {
      if (inLedger(file)) continue;
      const held = grants.filter((entry) => entry.path === file);
      const mine = held.filter((entry) => entry.items.includes(itemId));
      const owned = mine.some((entry) => entry.names) || lib.ownedBy(file, owns(itemId));
      const anothers = lib.ownedBy(file, others) || (mine.length === 0 && held.some((entry) => entry.names));
      if (owned || !anothers) claimed.add(file);
    }
  }
  return [...claimed].sort();
}

/** The item's files as ownership entries: its spec's, then every path a dispatch of it claimed. */
const itemFiles = (context) => [...new Set([...(context.editable || []), ...(context.claimed || [])])];

/**
 * The files changed from `from` to `to` that a correction round reads: those of the item and those
 * `listed`, the files the last review lists and its findings name (listedIn in run-review-delta.cjs),
 * of the ledger only a listed brief or item spec. A move names both of its paths, so one that takes
 * an owned file away is a change of the item too.
 */
function changedSince(tree, context, from, listed, to = 'HEAD') {
  const owned = itemFiles(context);
  return lib.gitLines(tree, ['diff', '--name-only', '--no-renames', `${from}..${to}`], { tolerate: true })
    .filter((file) => (inLedger(file) ? listed.includes(file) && planFile(context.rel, file) : lib.ownedBy(file, owned) || listed.includes(file)));
}

/**
 * Why the review on record, of an item or of the intent, is owed whatever its hash says: this clone does not
 * hold `commit`, the one it read, as in a fresh clone of a branch rewritten since. Every walk from there reads
 * as nothing changed, so a later change no hash of that review holds would pass unread. Null while the clone holds it.
 */
function lostCommit(tree, commit) {
  if (!commit || lib.git(tree, ['cat-file', '-e', `${commit}^{commit}`], { tolerate: true }) !== null) return null;
  return `this clone does not hold ${commit.slice(0, 7)}, the commit its last review read, so nothing tells what changed since`;
}

/** Where the range of a review of what changed since `commit` starts: there, or at `start()`, where the whole of the work does, in a clone that does not hold it. */
const heldFrom = (tree, commit, start) => (commit && !lostCommit(tree, commit) ? commit : start());

/** The most paths a range line lists itself. */
const LISTED_PATHS = 40;

/**
 * Where the cache notes that the last dispatch asking for review file `rel` printed no paths, every
 * path it read being gone, so that file may list none (boundFiles in run-review-file.cjs).
 */
const noneNote = (tree, rel) => path.join(lib.cacheDir(tree), 'review-none', rel);

const readsNone = (tree, rel) => fs.existsSync(noneNote(tree, rel));

/**
 * The range line of one lens's dispatch, and the file that lists its paths when the line does not.
 * Up to LISTED_PATHS paths stay on the line, as always. A longer list would make the reviewer's
 * brief hundreds of paths long, so it goes one per line into the run's cache, outside the tree,
 * and the line gives the count, with a `paths-file` line under it naming that file. With no path
 * left because every one is `gone`, the line says so and the note lets the file list none; any
 * other dispatch of the lens clears that note. `name` names the list of one reader of several (run-review-parts.cjs).
 */
function rangeLines(tree, context, which, range, read, gone, name = which) {
  const note = noneNote(tree, fileOf(context, which));
  fs.rmSync(note, { force: true });
  if (read.length === 0 && gone.length > 0) {
    fs.mkdirSync(path.dirname(note), { recursive: true });
    fs.writeFileSync(note, '');
    return { file: null, lines: [`  range ${range} paths none: every path is gone${which === 'breaker' ? '' : ', so write files: []'}`] };
  }
  if (read.length <= LISTED_PATHS) return { file: null, lines: [`  range ${range} paths ${read.join(' ') || '(the whole range)'}`] };
  const file = path.join(lib.cacheDir(tree), 'review-paths', context.intent.id, context.item.id, `${name}.txt`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${read.join('\n')}\n`);
  return { file, lines: [`  range ${range} paths ${read.length}, one per line in the paths-file below`, `  paths-file ${file}`] };
}

/** The paths of `files`, a folder among them, that the commit `rev` holds. */
function heldAt(tree, rev, files) {
  if (files.length === 0) return [];
  const held = lib.git(tree, ['--literal-pathspecs', 'ls-tree', '-z', '--name-only', rev, '--', ...files]).split('\0');
  return files.filter((file) => held.some((entry) => `${entry}/`.startsWith(file.endsWith('/') ? file : `${file}/`)));
}

/**
 * The paths a dispatch reads, split: those the range deleted are `gone`, the rest are `paths`. A
 * path is gone when HEAD does not hold it and the range's start `from` did, or a commit of the range
 * deleted it, as one the item wrote and dropped again: the reviewer reads HEAD in a copy of its own,
 * whatever another item's builder has moved away here since. So a path deleted and put back stands,
 * and an owned path the item never wrote, which the owned entries of a first review without a proof
 * can name, is no deletion and stays read.
 */
function splitGone(tree, from, read) {
  const now = heldAt(tree, 'HEAD', read);
  const missing = read.filter((file) => !now.includes(file));
  const before = heldAt(tree, from, missing);
  const dropped = (file) => lib.git(tree, ['--literal-pathspecs', 'log', '-1', '--format=%h', '--no-renames', '--diff-filter=D', `${from}..HEAD`, '--', file]) !== '';
  const gone = missing.filter((file) => before.includes(file) || dropped(file));
  return { paths: read.filter((file) => !gone.includes(file)), gone };
}

/**
 * The line that tells a reviewer which paths are gone, so it reads their removal in the range,
 * never looks for them, and leaves them out of the files it lists, which hold only files the tree
 * holds.
 */
function goneLine(gone) {
  if (gone.length === 0) return [];
  const it = gone.length > 1 ? 'them' : 'it';
  return [`  gone ${gone.join(' ')}: the range deleted ${it}, so read the removal in the range and leave ${it} out of files`];
}

const counted = (files) => `${files.length} path${files.length === 1 ? '' : 's'}`;

/**
 * The line under the proof a contract dispatch names, `proof` as proofAtHead reads it, that says in short what
 * that proof excused beside the item's spec (run-since-outside.cjs): each granted path, which stands in the
 * diff and is the reviewer's to read, and how many a sibling's commits or a fold of the base brought, which
 * are not the item's. None when it excused nothing.
 */
function excusedLine({ explained, paths }) {
  const { granted, siblings, folded } = explained || { granted: [], siblings: [], folded: [] };
  const read = granted.filter((file) => paths.includes(file));
  const theirs = [...new Set(siblings.flatMap((entry) => entry.paths))];
  const said = [
    ...(read.length > 0 ? [`granted ${namePaths(read)}`] : []),
    ...(theirs.length > 0 ? [`${counted(theirs)} committed by ${[...new Set(siblings.flatMap((entry) => entry.items))].join(' and ')}`] : []),
    ...(folded.length > 0 ? [`${counted(folded)} of a fold of the base`] : []),
  ];
  return said.length > 0 ? [`  beside its spec, explained: ${said.join('; ')}`] : [];
}

module.exports = {
  changedSince, dispatchClaims, goneLine, heldAt, itemFiles, rangeLines, readsNone, splitGone,
  attemptsBehind,
  counted,
  excusedLine,
  heldFrom,
  lostCommit,
  specOwned,
  ownedOrNamed,
};
