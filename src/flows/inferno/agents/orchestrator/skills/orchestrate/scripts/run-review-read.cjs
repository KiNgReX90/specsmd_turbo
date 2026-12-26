'use strict';

/**
 * What an item review reads first, what it read, and the commit its record stamps.
 *
 * A first review reads the item from where its work starts (itemStart): the first baseline of its
 * signed dispatch, the commit verify-item's proof reads from too. Every earlier item of the intent had
 * its own review, and the intent review reads the whole range, so what an earlier item changed in a
 * file this one owns too is not in the range its reviewers judge as this item's.
 *
 * The record stamps the commit its reviewer read, never HEAD at record time: a correction committed
 * between the dispatch and the record lies after the stamp, so the next review call owes the delta
 * that reads it, and the record says so in place of the verdict's next line. The commit read is the
 * end of the range the dispatch printed. The review step notes every range it prints, per lens, in
 * the lens note (noteDispatched in run-review-quality.cjs). A dispatch printed again has a newer end,
 * so it asks for the range its reviewer read under `read`, a first review's too, and the record stamps
 * the end of the print each lens names. For a lens that names none it is the first one printed since
 * the last record, and of two lenses' prints the older end counts: that costs at most one delta too
 * many and never hides a correction. For a lens with no range noted, as when the session wrote its
 * brief itself, another machine printed it or someone removed the cache, the file is all there is to
 * go by, so the end its `read` line names counts beside the others (`namedEnds`). With no range noted
 * and no such line the record stamps HEAD as it always did.
 *
 * The files hash is taken at that same commit, so whether the review holds is decided on the bytes
 * its reviewer read (itemReviewCurrent in run-review-hash.cjs, the step, the settle and the landing).
 * A commit HEAD's history no longer holds, as when history was rewritten between the dispatch and the
 * record, is stamped as the newest commit both histories hold, so the next delta reads every change
 * since, and the hash stays that of the bytes read, so the review holds only while HEAD holds them.
 *
 * The mutants still run at record time on the tree as it stands, and no result of theirs names a
 * commit: a caught one counts while its line stands on the tree as it is (run-mutant-coverage.cjs).
 *
 * A delta's dispatch asks each lens to name the range it read under `read`, so a reviewer whose
 * earlier verdict still holds writes its file anew, and git, which reads an untouched file as
 * unwritten, sees it. The record holds that line to the ranges its lens's dispatches printed since
 * the last record: an older range copied over or a typo is refused, naming both.
 */

const lib = require('./run-lib.cjs');
const dispatch = require('./run-dispatch.cjs');
const { READ_KEY, bad, readDoc } = require('./run-review-file.cjs');
const { fullRange, notedRanges } = require('./run-review-quality.cjs');
const { changedSince } = require('./run-review-span.cjs');
const { filesHash, itemReviewCurrent } = require('./run-review-hash.cjs');
const { listedBy, ownChange, unreadFiles } = require('./run-review-answer.cjs');
const { itemReviewCall } = require('./run-call.cjs');

const { RunError } = lib;

const short = (tree, rev) => lib.git(tree, ['rev-parse', '--short', rev]);

/** The first baseline of a signed dispatch, or null when its lineage cannot be read, as when an earlier attempt left the cache. */
function firstBaseline(tree, record) {
  try {
    return dispatch.effective(tree, record).before.head_sha;
  } catch (error) {
    if (error instanceof RunError) return null;
    throw error;
  }
}

/**
 * Where the item's work starts: the first baseline of its signed dispatch, open or accepted, the commit
 * verify-item reads the item from (run-attribute.cjs), so a review printed before the item's proof and
 * one printed after it read one range. When history was rewritten since, the newest commit both that
 * baseline and HEAD hold. An item no signed dispatch in this tree names, or one whose lineage cannot be
 * read, starts at `fork()`, where the intent does.
 */
function itemStart(tree, { intent, item }, fork) {
  const record = dispatch.currentRecords(tree)
    .find((entry) => entry.assignment.intent === intent.id && dispatch.itemsOf(entry).includes(item.id));
  const first = record ? firstBaseline(tree, record) : null;
  return (first && lib.git(tree, ['merge-base', first, 'HEAD'], { tolerate: true })) || fork();
}

/**
 * The line under a delta's dispatch, of an item lens or of the intent review, that asks its reviewer
 * to name the range it read, the range `body` prints. The first print of a first review, with no
 * `previous`, gets none; one printed `again` for its lens since the last record does.
 */
function readLine(previous, body, again = false) {
  const range = (previous || again) && body.map((line) => /^ {2}range (\S+)/.exec(line)).find(Boolean);
  return range ? [`  ${READ_KEY} ${range[1]}: write ${READ_KEY}: ${range[1]} into the file, also when the earlier verdict still holds`] : [];
}

/**
 * The range of `printed`, the ranges its dispatch printed since the last record as noted (`{ range,
 * printed }`), that the review file `file` was written from: the one its `read` line names, and the
 * first for a file without the line. A line that names none of them is refused. Undefined with no
 * range noted.
 */
function holdRead(tree, file, printed) {
  const named = readDoc(tree, file)[READ_KEY];
  if (named === undefined || printed.length === 0) return printed[0];
  const match = typeof named === 'string' && printed.find((one) => one.range === fullRange(tree, named));
  if (match) return match;
  const shown = [...new Set(printed.map((one) => one.printed))].join(' or ');
  throw bad(file, `${READ_KEY} names ${JSON.stringify(named)}, and its dispatch printed ${shown}: write the range it printed`);
}

/**
 * Refuse the quality file `file` when it leaves out, under `standards`, a rule file its dispatch
 * printed: a session or its script that shortens a dispatch on the way to the reviewer would else
 * record that review like a whole one. `print` is the one the file was written from (`holdRead`); one
 * noted without rule files asks for none.
 */
function holdStandards(tree, file, print) {
  const named = readDoc(tree, file).standards || [];
  const missing = ((print && print.standards) || []).filter((rule) => !named.includes(rule));
  if (missing.length === 0) return;
  throw bad(file, `standards leaves out ${missing.join(', ')}, which its dispatch printed over ${print.printed}: read each of them whole, ` +
    'judge the change by it, and name every rule file you read under standards');
}

/**
 * The ranges the files the record signs were written from (`files`, the contract file at
 * `context.rel`), each file's `read` line held to those of its lens and the quality file to the
 * rule files its dispatch named, in the order the dispatches printed them. With no range noted for
 * one of the lenses the first range noted since the last record and the ends the files name count
 * together, as the one range that ends at the newest commit all of them hold: the older of two on one
 * line. A lens that names nothing moves no end, and without any end there is no range.
 */
function heldRanges(tree, context, files) {
  const { intent, item, rel } = context;
  const ranges = notedRanges(tree, intent.id, item.id);
  const read = files.map((file) => {
    const print = holdRead(tree, file, printsOf(context, file, ranges));
    if (file !== rel) holdStandards(tree, file, print);
    return print;
  });
  if (read.every(Boolean)) return ranges.filter((one) => read.includes(one));
  const end = heldByAll(tree, [...ranges.slice(0, 1).map(endOf), ...namedEnds(tree, files)]);
  return end ? [{ range: `${end}..${end}` }] : ranges;
}

const endOf = ({ range }) => range.split('..')[1];

/** The prints of `ranges` that asked for the review file `file`: those of its lens. */
const printsOf = ({ rel }, file, ranges) => ranges.filter((one) => one.lens === (file === rel ? 'contract' : 'quality'));

/**
 * Every commit the review file `file` may have been read at: the end of each range its lens's dispatches printed since
 * the last record, and the one its `read` line names. All of them, since a reader sent out once more may write the older
 * of two prints over its file. None when nobody noted a print and the file names no commit this clone holds. A line the
 * record refuses is refused later (`holdRead`), so this refuses nothing.
 */
const readEnds = (tree, context, file) =>
  [...new Set([...printsOf(context, file, notedRanges(tree, context.intent.id, context.item.id)).map(endOf), ...namedEnds(tree, [file])])];

/** The newest commit every one of `revs` holds, or null when there are none, they share none, or git reads one of them as no commit. */
const heldByAll = (tree, revs) => lib.git(tree, ['merge-base', '--octopus', ...revs], { tolerate: true });

/**
 * The ends the `read` lines of `files` name, each a commit that shares a history with HEAD. One an amend
 * or a rebase took out of HEAD's history counts, and `stampOf` stamps it as it does a printed one. What
 * stands before the dots moves no stamp, so a start this clone lacks takes nothing from the end; a line
 * that is no range of commit ids names none.
 */
function namedEnds(tree, files) {
  return files.map((file) => /^[0-9a-f]+\.\.([0-9a-f]+)$/.exec(readDoc(tree, file)[READ_KEY]))
    .filter((match) => match && heldByAll(tree, [match[1], 'HEAD']))
    .map((match) => match[1]);
}

/**
 * The commit `read`, the end of the first of `ranges`, else HEAD, with the `commit` the record stamps
 * and the hash of `files` at the commit read. The stamp is the newest commit both that commit and
 * HEAD hold, which is the commit read itself unless history was rewritten since.
 */
function stampOf(tree, ranges, files) {
  const read = ranges.length > 0 ? endOf(ranges[0]) : lib.git(tree, ['rev-parse', 'HEAD']);
  return { read, commit: lib.git(tree, ['merge-base', read, 'HEAD']), hash: filesHash(tree, files, read) };
}

/**
 * Whether the item itself changed after `stamp.read`, the commit its reviewer read, in a file a fix
 * review reads again. The bytes are compared with those of the commit read and not of the stamp: a
 * rewrite that changed no byte, as an amend that adds a trailer, drops the stamp to before the item's
 * own commits and leaves nothing unread. What a peer changed is read by the delta after the correction
 * (run-review-answer.cjs).
 */
const movedSince = (tree, context, { read }, review) =>
  ownChange(tree, context.item.id, read, 'HEAD', changedSince(tree, context, read, listedBy(review)));

/**
 * The record's result, `result`, once the item changed after its reviewer read it (`stamp`): a fix
 * review whose item's paths or listed files the item changed since, or a clean one that no longer
 * holds or lists not every file of the item changed since. The next review call owes the review of
 * that change, so its line takes the place of the verdict's `closing` ones, which would send the
 * findings to a builder or land the item as if nothing had landed. `context.item` is the item as the
 * record left it.
 */
function afterRecord(tree, context, stamp, review, { closing, ...result }) {
  const { intent, item, config } = context;
  const { commit } = stamp;
  const fix = review.verdict === 'fix';
  const holds = fix ? !movedSince(tree, context, stamp, review)
    : itemReviewCurrent(tree, { intent, item, files: review.files, config }) && unreadFiles(tree, context, review.files).length === 0;
  if (holds) return result;
  return {
    exit: 3,
    payload: { ...result.payload, ok: false, owed: 'review' },
    out: [...result.out.slice(0, -closing), `then ${itemReviewCall(tree, item.id)}: the item changed after its reviewer read it at ` +
      `${short(tree, commit)}, and that change is read before ${fix ? 'a builder takes a finding' : 'the item lands'}`],
  };
}

module.exports = { afterRecord, heldRanges, holdRead, itemStart, readEnds, readLine, stampOf };
