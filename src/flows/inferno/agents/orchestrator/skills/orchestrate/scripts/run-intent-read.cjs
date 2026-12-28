'use strict';

/**
 * The dispatch an intent review's record binds (run-intent-review.cjs), kept from the first print
 * since the last record: the item review's reading of run-review-read.cjs, one level up.
 *
 * The record binds the tree its reviewer was dispatched on: it stamps that dispatch's commit and
 * refuses a tree that moved since, so a commit that lands between the dispatch and the record is
 * never recorded as read. A dispatch printed again before the record replaced that tree with the
 * newer one, and the record of a reviewer that answered the first print then bound a commit nobody
 * read. The note now keeps the commit and tree of every print since the last record, and the file
 * says under `read` which one its reviewer read (`printRead`). Every print beside an open one asks for
 * that line, so a file without it answers the first one, which binds then: that costs at most one
 * mended file too many and never hides a commit. A refusal of a moved tree leaves the prints as they
 * are, since each other one's reader may still answer; only a print alone is dropped by it, so the
 * fresh dispatch is a first one again (`dropMoved`). The record binds the tree outside
 * the ledger: a commit that changes only `.specs-inferno/` outside its
 * standards (the state file, the review files, the briefs and specs) moves nothing it binds. Under
 * `review.outside` neither does a fold of the base that touches none of the intent's files
 * (`dispatchHolds`): a recorded review stays current over that fold, so a dispatched one is not void
 * over it either. The scan's collect holds its dispatch the same way (run-scan.cjs).
 *
 * A delta's dispatch, and any printed beside an open one, carries the `read` line of
 * run-review-read.cjs, so a reviewer whose earlier verdict still holds writes its file anew, and the
 * record holds the line to the ranges printed.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const owed = require('./run-intent-owed.cjs');
const proofs = require('./run-proofs.cjs');
const slot = require('./run-slot.cjs');
const { previousReview } = require('./run-review-delta.cjs');
const { fullRange } = require('./run-review-quality.cjs');
const { READ_KEY, readDoc } = require('./run-review-file.cjs');
const { holdRead } = require('./run-review-read.cjs');
const { foldedOn } = require('./run-base.cjs');

const dispatchPath = slot.reviewDispatchPath;

/** `config` held to the `--base` a dispatch was given, or as it is for one that named none. */
const onItsBase = (config, base) => (base ? foldedOn(config, base) : config);

/**
 * What a dispatch keeps of the tree it reads: its commit, its whole hash, the hash `review.outside` holds a
 * review to, null without the key, and the `--base` its call named, which the record call may leave out.
 */
const dispatchedTree = (tree, config, base = null) => ({
  head: lib.git(tree, ['rev-parse', 'HEAD']), hash: proofs.scopeHash(tree), outside: owed.outsideHash(tree, onItsBase(config, base)), base,
});

/**
 * What says whether the tree still reads as a dispatch `sent` noted it: unmoved, or moved only in paths the
 * base synced and the intent never touched, the rule reviewCurrent holds a recorded review to. A
 * note without that hash, as the released flow wrote one or as `review.outside` unset leaves it, holds
 * for the unmoved tree alone. The tree is hashed once, and once more for each base, however many dispatches are asked about.
 */
function holdsOn(tree, config) {
  const hash = proofs.scopeHash(tree);
  const outside = new Map();
  const outsideOn = (base) => {
    if (!outside.has(base)) outside.set(base, owed.outsideHash(tree, onItsBase(config, base)));
    return outside.get(base);
  };
  return (sent) => sent.hash === hash || (typeof sent.outside === 'string' && sent.outside === outsideOn(sent.base));
}

const dispatchHolds = (tree, config, sent) => holdsOn(tree, config)(sent);

/** The commit the intent review on record read, or null: a note taken after it is a print since that record. */
function recordedAt(tree, rel) {
  const doc = previousReview(tree, rel);
  return doc ? doc.commit.trim() : null;
}

/** What a record answers for of two prints that read from `a` and `b` on a base they were given: the newer, and `head` where neither holds the other. */
function basesRead(tree, a, b, head) {
  if (!a || !b) return a || b;
  const holds = (older, newer) => lib.git(tree, ['merge-base', '--is-ancestor', older, newer], { tolerate: true }) !== null;
  return holds(a, b) ? b : holds(b, a) ? a : head;
}

/**
 * Note the intent review dispatch that prints `range`, `held` the note on record: the first print since the last record, or
 * since the refusal that dropped one alone, stands at the top, and every print stands under `ranges` with the tree it was made over.
 * Written on every print, so the merge slot reads the dispatch as open (run-slot.cjs). `given` is what the
 * print was given: the `--base`, the commit of it the range starts at, and whether the range is the whole intent.
 */
function noteIntentDispatch(tree, context, range, held, given = {}) {
  const open = openPrint(tree, context.rel, held);
  const after = recordedAt(tree, context.rel);
  const own = dispatchedTree(tree, context.config, given.base);
  const at = open || own;
  const read = { whole: Boolean(given.whole || at.whole), base_commit: basesRead(tree, at.base_commit, given.base_commit, at.head) };
  const ranges = [...(open ? open.ranges : []), { range: fullRange(tree, range), printed: range, ...own, whole: Boolean(given.whole), base_commit: given.base_commit || null }];
  fs.mkdirSync(path.dirname(dispatchPath(tree)), { recursive: true });
  fs.writeFileSync(dispatchPath(tree), `${JSON.stringify({ intent: context.intent, head: at.head, hash: at.hash, outside: at.outside, base: at.base, ...read, after, ranges })}\n`);
}

/** `held`, the note of the last dispatch, where no record followed it yet: a print now is its reader's second one, or that of another reader beside it. */
const openPrint = (tree, rel, held) => (held && held.after === recordedAt(tree, rel) ? held : null);

/**
 * What the file at `rel` was read over: the print its `read` line names, with the tree that print was made over, and `sent`, the
 * note, whose top is the first print, for a file without the line, and for a print noted before each kept its tree. Prints that
 * share the range share its commit too, and the line tells none of them apart, so the one that `holds` (`holdsOn`) stands for them
 * and the record answers for what the one given a base left out (`basesRead`), as the first print does for all of them.
 */
function printRead(tree, rel, sent, holds) {
  const named = holdIntentRead(tree, rel, sent);
  const same = readDoc(tree, rel)[READ_KEY] === undefined ? [] : (sent.ranges || []).filter((one) => one.head && one.range === named.range);
  if (same.length === 0) return sent;
  const at = same.find(holds) || same[0];
  const base_commit = same.map((one) => one.base_commit).reduce((a, b) => basesRead(tree, a, b, at.head));
  return { ...sent, ...at, base_commit };
}

/** Whether `sent`, the note of the last dispatch, follows the review on record, so the file being recorded is a new round. */
const newRound = (tree, rel, sent) => Boolean(sent) && sent.after === recordedAt(tree, rel);

/**
 * After a refusal of a moved tree, drop the note `sent` of one print, so the fresh dispatch is the first print again and binds the
 * tree as it stands. Of more prints the note stays as it is, also where none is of that tree: the refused file was one reader's,
 * and a fresh dispatch that asked for no line would take the late file of another, which names none, for its own. Returns the
 * prints that hold for the tree; while there is one its reader reads on, so the merge slot counts its dispatch from now. After a
 * record of the round none does: the print it was written from was answered, and what another reader writes late is refused.
 */
function dropMoved(tree, rel, sent, holds) {
  const ranges = (sent && sent.ranges) || [];
  if (ranges.length < 2) {
    fs.rmSync(dispatchPath(tree), { force: true });
    return [];
  }
  const holding = newRound(tree, rel, sent) ? ranges.filter(holds) : [];
  const now = new Date();
  if (holding.length > 0) fs.utimesSync(dispatchPath(tree), now, now);
  return holding;
}

/** Hold the `read` line of the intent review being recorded to the ranges `held` noted; a note the released flow wrote holds none. */
const holdIntentRead = (tree, rel, held) => holdRead(tree, rel, Array.isArray(held.ranges) ? held.ranges : []);

module.exports = {
  dispatchHolds, dispatchedTree, dropMoved, holdsOn, noteIntentDispatch, onItsBase, openPrint, printRead,
  newRound,
};
