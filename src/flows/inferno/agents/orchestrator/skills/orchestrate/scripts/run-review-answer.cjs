'use strict';

/**
 * What answers an item's review on record, and what the item changed that the review does not hold.
 *
 * A fix review is answered by the item itself, after the commit that wrote its files, the record.
 * Three things change a file the review reads and correct nothing: a commit of the item its reviewers
 * did not read, made before the record; a peer's commit, or a fold of the base; and a rewrite that
 * moved the stamp and no byte. Taken as the correction, any of them would settle a minor finding
 * nobody fixed, or count an open one as a second miss. So the step asks `answer`, and the record asks
 * `attempted` whether the round it closes tried the findings at all.
 *
 * A clean or settled review binds the files it lists, and a settled one those its findings name too
 * (`bound`). A later commit of the item on another file of its own is in none of them, so no lens read
 * it: `unreadFiles` names those files, and the delta is owed over them before the item lands.
 *
 * Whose a commit is stands in its `Item:` trailers. One that names this item is the item's. One that
 * names other items alone is theirs. One that names none is the item's when it was made on the branch.
 */

const lib = require('./run-lib.cjs');
const dispatch = require('./run-dispatch.cjs');
const { listedIn } = require('./run-review-delta.cjs');
const { attempts, changedSince } = require('./run-review-span.cjs');
const { filesHash, itemReviewCurrent } = require('./run-review-hash.cjs');

/** The files a review lists and those its findings name: a correction in any of them is one the review asked for. */
const listedBy = (review) => listedIn([review]);

/** The files a recorded review binds: those it lists, and for a settled one the code its findings name too. */
const bound = (item, review) => (item.review === 'settled' ? listedBy(review).filter((file) => !lib.inLedger(file)) : review.files);

/**
 * Whether the item's recorded review still binds its files as they stand (run-review-hash.cjs). A
 * settle of a flow before this rule hashed the files the review lists alone, and it reads as it did.
 */
function binds(tree, context, review) {
  const { intent, item, config } = context;
  const files = bound(item, review);
  return itemReviewCurrent(tree, { intent, item, config, files }) ||
    (files.length > review.files.length && itemReviewCurrent(tree, { intent, item, config, files: review.files }));
}

/** The commits of `range` that changed one of `files`, no merge among them, each with the items its `Item:` trailers name. */
function commitsOf(tree, range, files) {
  if (files.length === 0) return [];
  return lib.gitLines(tree, ['--literal-pathspecs', 'log', '--no-merges', '--format=%H %(trailers:key=Item,valueonly,separator=%x2C)', ...range, '--', ...files])
    .map((row) => /^(\S+) ?(.*)$/.exec(row))
    .map(([, commit, named]) => ({ commit, items: named.split(',').map((id) => id.trim()).filter(Boolean) }));
}

/**
 * Whether a commit of item `id` itself in `from..to` changed one of `files`. A commit with no trailer
 * counts only on the branch's own line, since a fold brings the base's commits in beside it.
 */
function ownChange(tree, id, from, to, files) {
  const made = commitsOf(tree, [`${from}..${to}`], files);
  if (made.some(({ items }) => items.includes(id))) return true;
  const unnamed = made.filter(({ items }) => items.length === 0);
  if (unnamed.length === 0) return false;
  const line = new Set(lib.gitLines(tree, ['rev-list', '--first-parent', `${from}..${to}`]));
  return unnamed.some(({ commit }) => line.has(commit));
}

/** The commit that recorded the item's review: the last one that wrote its contract file. */
const recordOf = (tree, { rel }) => lib.git(tree, ['log', '-1', '--format=%H', '--', rel]);

/**
 * Whether a builder dispatched for `item` at or after `commit` was accepted, by its current record or
 * an attempt behind it. A dispatch no builder takes is none, and a record from before the tier was kept
 * reads as a builder's.
 */
function builtSince(tree, intentId, item, commit) {
  const holds = (record) => dispatch.itemsOf(record).includes(item);
  const since = ({ beforeSnapshot }) => lib.git(tree, ['merge-base', '--is-ancestor', commit, beforeSnapshot.head_sha], { tolerate: true }) !== null;
  return dispatch.currentRecords(tree).filter((record) => record.assignment.intent === intentId && holds(record))
    .flatMap((record) => attempts(tree, record))
    .some((record) => record.phase === 'accepted' && record.tier !== 'none' && holds(record) && since(record));
}

/**
 * What tried the findings of the fix review on record since its record: `commit`, whether a commit of
 * the item changed a file of the item or of `listed`, and `dispatch`, whether a builder of the item was
 * accepted, which found nothing left to change when no commit is there.
 */
function tried(tree, context, listed) {
  const { intent, item } = context;
  const record = recordOf(tree, context);
  return {
    commit: ownChange(tree, item.id, record, 'HEAD', changedSince(tree, context, record, listed)),
    dispatch: builtSince(tree, intent.id, item.id, record),
  };
}

/**
 * Whether a correction of the fix review on record was tried since. `listed` are the files that review
 * asks to be read again. A commit of the item on any file outside the ledger is a try as well, though
 * no review reads that file: a correction that missed the item's own files missed the finding too.
 */
function attempted(tree, context, listed) {
  const changed = lib.gitLines(tree, ['diff', '--name-only', '--no-renames', `${recordOf(tree, context)}..HEAD`]).filter((file) => !lib.inLedger(file));
  const { commit, dispatch: built } = tried(tree, context, [...listed, ...changed]);
  return commit || built;
}

/**
 * What answered the fix review on record: `tried`'s two, and `early`, the files the item itself
 * changed after its reviewers read it and before the record, named, or null. The recorded hash is of
 * the bytes read, so while the record holds it no listed file counts, whatever a rewrite did to the
 * stamp.
 */
function answer(tree, context, review) {
  const { item } = context;
  const listed = listedBy(review);
  const record = recordOf(tree, context);
  const same = filesHash(tree, review.files, record) === item.review_hash;
  const before = changedSince(tree, context, item.review_commit, listed, record).filter((file) => !(same && review.files.includes(file)));
  return { ...tried(tree, context, listed), early: ownChange(tree, item.id, item.review_commit, record, before) ? before.join(', ') : null };
}

/**
 * The item's own files outside `listed`, the files its clean or settled review binds, that a commit
 * of the item changed since the commit that review is recorded at. What a fold of the base brought is
 * the base's. A commit with no trailer counts, one that came in through a merge of the item's own
 * branch too: more read here is one delta more, never a change passed by. The item's claims are read
 * only once a file outside the list changed at all, since a joined history takes seconds to read.
 */
function unreadFiles(tree, context, listed) {
  const { intent, item, config } = context;
  const from = item.review_commit;
  const outside = (file) => !lib.inLedger(file) && !listed.includes(file);
  if (!from || !lib.gitLines(tree, ['diff', '--name-only', '--no-renames', `${from}..HEAD`], { tolerate: true }).some(outside)) return [];
  const late = changedSince(tree, context, from, []).filter(outside);
  if (late.length === 0) return [];
  // Required here, not at the top: run-intents loads run-frontier, which loads run-review and so this file.
  const { resolveBase } = require('./run-intents.cjs');
  const base = resolveBase(config, intent, tree);
  const held = base === lib.currentBranch(tree) ? [] : [base, `origin/${base}`]
    .filter((ref) => lib.git(tree, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], { tolerate: true }));
  const own = commitsOf(tree, [`${from}..HEAD`, ...held.map((ref) => `^${ref}`)], late)
    .filter(({ items }) => items.length === 0 || items.includes(item.id));
  const changed = new Set(own.flatMap(({ commit }) => lib.gitLines(tree, ['diff-tree', '--no-commit-id', '--name-only', '-r', '--no-renames', commit])));
  return late.filter((file) => changed.has(file));
}

/** Why the delta is owed over `files` (unreadFiles), `since` naming the review that does not list them. */
const unreadWhy = (files, since) => `${files.join(', ')} changed since ${since}, which does not list ${files.length > 1 ? 'them' : 'it'}`;

module.exports = { answer, attempted, binds, bound, listedBy, ownChange, unreadFiles, unreadWhy };
