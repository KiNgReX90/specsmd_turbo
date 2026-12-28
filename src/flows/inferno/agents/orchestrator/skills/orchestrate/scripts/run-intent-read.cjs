'use strict';

/**
 * The dispatch an intent review's record binds (run-intent-review.cjs), kept from the first print
 * since the last record: the item review's reading of run-review-read.cjs, one level up.
 *
 * The record binds the tree its reviewer was dispatched on: it stamps that dispatch's commit and
 * refuses a tree that moved since, so a commit that lands between the dispatch and the record is
 * never recorded as read. A dispatch printed again before the record replaced that tree with the
 * newer one, and the record of a reviewer that answered the first print then bound a commit nobody
 * read. The note now keeps the commit and tree of the first print since the last record, with every
 * range printed since: a newer print may be the one the reviewer read, or not, so the first one
 * binds, which costs at most one dispatch too many and never hides a commit. A refusal of a moved
 * tree drops the note, so the fresh dispatch it asks for binds the tree as it stands. The record
 * binds the tree outside the ledger: a commit that changes only `.specs-inferno/` outside its
 * standards (the state file, the review files, the briefs and specs) moves nothing it binds. Under
 * `review.outside` neither does a fold of the base that touches none of the intent's files
 * (`dispatchHolds`): a recorded review stays current over that fold, so a dispatched one is not void
 * over it either. The scan's collect holds its dispatch the same way (run-scan.cjs).
 *
 * A delta's dispatch carries the `read` line of run-review-read.cjs, so a reviewer whose earlier
 * verdict still holds writes its file anew, and the record holds the line to the ranges printed.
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
 * Whether the tree still reads as the dispatch `sent` noted it: unmoved, or moved only in paths the
 * base synced and the intent never touched, the rule reviewCurrent holds a recorded review to. A
 * note without that hash, as the released flow wrote one or as `review.outside` unset leaves it, holds
 * for the unmoved tree alone.
 */
const dispatchHolds = (tree, config, sent) => sent.hash === proofs.scopeHash(tree) ||
  (typeof sent.outside === 'string' && sent.outside === owed.outsideHash(tree, onItsBase(config, sent.base)));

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
 * Note the intent review dispatch that prints `range`, `held` the note on record: the first print
 * since the last record keeps its commit and tree, and every range printed since is kept beside it.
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
 * What the file at `rel` was read over: the print its `read` line names, with the tree that print was made over, and the first since
 * the last record for a file without the line, which may be the answer to either. One noted before each print kept its tree is `sent`.
 */
function printRead(tree, rel, sent) {
  const named = holdIntentRead(tree, rel, sent);
  return named && named.head && readDoc(tree, rel)[READ_KEY] !== undefined ? { ...sent, ...named } : sent;
}

/** Whether `sent`, the note of the last dispatch, follows the review on record, so the file being recorded is a new round. */
const newRound = (tree, rel, sent) => Boolean(sent) && sent.after === recordedAt(tree, rel);

/** Drop the note after a refusal of a moved tree, so the fresh dispatch binds the tree as it stands. */
const dropIntentDispatch = (tree) => fs.rmSync(dispatchPath(tree), { force: true });

/** Hold the `read` line of the intent review being recorded to the ranges `held` noted; a note the released flow wrote holds none. */
const holdIntentRead = (tree, rel, held) => holdRead(tree, rel, Array.isArray(held.ranges) ? held.ranges : []);

module.exports = {
  dispatchHolds, dispatchedTree, dropIntentDispatch, noteIntentDispatch, onItsBase, openPrint, printRead,
  newRound,
};
