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
 * In an intent under the new rules (run-rules.cjs) a change of the plan is no try either: it answers the findings on the
 * plan, and no builder touched the code. Its reading is a plan reading (`planReading`), which counts no miss.
 *
 * A clean or settled review binds the files it lists, and a settled one those its findings name too
 * (`bound`). A later commit of the item on another file of its own is in none of them, so no lens read
 * it: `unreadFiles` names those files, and the delta is owed over them before the item lands.
 *
 * What a person decided in a merge commit, a conflict resolved or a line edited in what git had merged, is
 * work no builder's commit shows and no lens read, whatever the merge took in (`handMerges`). In a file of
 * the item it owes the delta: beside the files a clean review lists, and in place of a settle.
 *
 * Whose a commit is stands in its `Item:` trailers. One that names this item is the item's. One that
 * names other items alone is theirs. One that names none is the item's when it was made on the branch.
 */

const lib = require('./run-lib.cjs');
const dispatch = require('./run-dispatch.cjs');
const { resolveBase } = require('./run-base.cjs');
const { baseRefs } = require('./run-intent-fold.cjs');
const { listedIn, planFile } = require('./run-review-delta.cjs');
const { attemptsBehind, changedSince, lostCommit } = require('./run-review-span.cjs');
const { beyondSiblings, filesHash, itemReviewCurrent } = require('./run-review-hash.cjs');
const { decidedByHand } = require('./run-fold.cjs');
const { landedCommits } = require('./run-landing.cjs');
const { isNew } = require('./run-rules.cjs');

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

/** The commit that recorded what the breaker broke: the one that brought its file in, which every record behind it may sign again. */
const brokenAt = (tree, { breakerRel }) => lib.git(tree, ['log', '-1', '--diff-filter=A', '--format=%H', '--', breakerRel]);

/**
 * Whether a builder dispatched for `item` at or after `commit` was accepted, by its current record or
 * an attempt behind it. A dispatch no builder takes is none, and a record from before the tier was kept
 * reads as a builder's.
 */
function builtSince(tree, intentId, item, commit) {
  const since = (head) => lib.git(tree, ['merge-base', '--is-ancestor', commit, head], { tolerate: true }) !== null;
  return dispatch.currentRecords(tree).filter((record) => record.assignment.intent === intentId && dispatch.itemsOf(record).includes(item))
    .flatMap((record) => attemptsBehind(tree, record))
    .some(({ phase, tier, items, head }) => phase === 'accepted' && tier !== 'none' && items.includes(item) && since(head));
}

/**
 * What tried the findings of the fix review on record since its `record`: `commit`, whether a commit of
 * the item changed a file of the item or of `listed`, and `dispatch`, whether a builder of the item was
 * accepted, which found nothing left to change when no commit is there.
 */
function tried(tree, context, listed, record = recordOf(tree, context)) {
  const { intent, item } = context;
  return {
    commit: ownChange(tree, item.id, record, 'HEAD', changedSince(tree, context, record, listed)),
    dispatch: builtSince(tree, intent.id, item.id, record),
  };
}

/**
 * Whether a correction of the fix review on record was tried since. `listed` are the files that review
 * asks to be read again. A commit of the item on any file outside the ledger is a try as well, though
 * no review reads that file: a correction that missed the item's own files missed the finding too. Under the new
 * rules a listed file of the ledger, the spec or the brief, counts for none. `record` is the commit that wrote the findings,
 * where that is not the last record (`brokenAt`).
 */
function attempted(tree, context, listed, record = recordOf(tree, context)) {
  const asked = isNew(context.item) ? listed.filter((file) => !lib.inLedger(file)) : listed;
  const changed = lib.gitLines(tree, ['diff', '--name-only', '--no-renames', `${record}..HEAD`]).filter((file) => !lib.inLedger(file));
  const { commit, dispatch: built } = tried(tree, context, [...asked, ...changed], record);
  return commit || built;
}

/**
 * Whether the plan changed since the record of a fix review that nobody tried (`attempted`): a commit of the item on its
 * spec, on the brief, or on the spec of another item that is among `listed`, the files that review asks to be read again.
 */
function planReading(tree, context, listed) {
  const { intent, item, rel } = context;
  const dir = `${lib.SPECS_DIR}/intents/${intent.id}`;
  const plan = [`${dir}/work-items/${item.id}.md`, `${dir}/brief.md`, ...listed.filter((file) => planFile(rel, file))];
  return ownChange(tree, item.id, recordOf(tree, context), 'HEAD', plan);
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
 * The run's own part of the history from `from` to HEAD: `range`, the revisions without what the base holds, and
 * `landed`, the commits a landing brought. On the base branch itself nothing is left out.
 */
function runPart(tree, { intent, config }, from) {
  const base = resolveBase(config, intent, tree);
  const held = base === lib.currentBranch(tree) ? [] : baseRefs(tree, base);
  return { range: [`${from}..HEAD`, ...held.map((ref) => `^${ref}`)], landed: landedCommits(tree, from) };
}

/**
 * The merges of `part` (`runPart`) in which a person decided one of `files`, oldest first, each as `{ fold, files }`.
 * A sibling's case in a case registry is that sibling's, as in a listed one (run-review-hash.cjs).
 */
function handMerges(tree, context, { range, landed }, files) {
  return lib.gitLines(tree, ['rev-list', '--reverse', '--min-parents=2', '--max-parents=2', '--parents', ...range])
    .map((row) => row.split(' '))
    .filter(([fold]) => !landed.has(fold))
    .map(([fold, ...parents]) => {
      const decided = new Set(decidedByHand(tree, fold, ...parents));
      return { fold, files: beyondSiblings(tree, context, fold, parents, files.filter((file) => decided.has(file))) };
    })
    .filter((merge) => merge.files.length > 0);
}

/** Why a minor fix does not settle over `files`: a merge since the review in which a person decided one of them, or null. */
function decidedWhy(tree, context, files) {
  const from = context.item.review_commit;
  const merges = handMerges(tree, context, runPart(tree, context, from), files);
  if (merges.length === 0) return null;
  const short = (commit) => lib.git(tree, ['rev-parse', '--short', commit]);
  const named = merges.map(({ fold, files: them }) => `${them.join(', ')} ${them.length > 1 ? 'were' : 'was'} left by hand in the fold ${short(fold)}`);
  return `${named.join(', ')}, and a settle takes only the warm builder's correction`;
}

/**
 * The item's own files outside `listed`, the files its clean or settled review binds, that a commit
 * of the item changed since the commit that review is recorded at. What a fold of the base brought is
 * the base's, and what a landing brought is the landing's (run-landing.cjs), but for what a person
 * decided in that merge (`handMerges`). A commit with no trailer counts, one that came in through a merge
 * of the item's own branch too: more read here is one delta more, never a change passed by. The item's
 * claims are read only once a file outside the list changed at all, since a joined history takes seconds
 * to read.
 */
function unreadFiles(tree, context, listed) {
  const { item } = context;
  const from = item.review_commit;
  const outside = (file) => !lib.inLedger(file) && !listed.includes(file);
  if (!from || !lib.gitLines(tree, ['diff', '--name-only', '--no-renames', `${from}..HEAD`], { tolerate: true }).some(outside)) return [];
  const late = changedSince(tree, context, from, []).filter(outside);
  if (late.length === 0) return [];
  const part = runPart(tree, context, from);
  const own = commitsOf(tree, part.range, late)
    .filter(({ commit, items }) => !part.landed.has(commit) && (items.length === 0 || items.includes(item.id)));
  const changed = new Set(own.flatMap(({ commit }) => lib.gitLines(tree, ['diff-tree', '--no-commit-id', '--name-only', '-r', '--no-renames', commit])));
  const rest = late.filter((file) => !changed.has(file));
  if (rest.length > 0) for (const merge of handMerges(tree, context, part, rest)) for (const file of merge.files) changed.add(file);
  return late.filter((file) => changed.has(file));
}

/** Why the delta is owed over `files` (unreadFiles), `since` naming the review that does not list them. */
const unreadWhy = (files, since) => `${files.join(', ')} changed since ${since}, which does not list ${files.length > 1 ? 'them' : 'it'}`;

/** Why an item with the clean or settled `review` may not land, or null when that review holds everything the item is. */
function owedWhy(tree, context, review) {
  const lost = lostCommit(tree, context.item.review_commit);
  if (lost) return lost;
  if (!binds(tree, context, review)) return 'a file it lists changed since its review';
  const late = unreadFiles(tree, context, bound(context.item, review));
  return late.length > 0 ? unreadWhy(late, 'its review') : null;
}

module.exports = { answer, attempted, binds, bound, brokenAt, decidedWhy, listedBy, ownChange, owedWhy, planReading, unreadFiles, unreadWhy };
