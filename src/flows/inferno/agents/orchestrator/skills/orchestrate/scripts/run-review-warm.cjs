'use strict';

/**
 * A review round is recorded only under a reviewer the intent has not recorded yet.
 *
 * Every review is a fresh dispatch: a resumed reviewer carries its earlier rounds into the next one
 * and judges its own verdict, so its delta is no cold read. The dispatch says so, and only the record
 * can hold it: each lens file it signs ends in the id of the reviewer that wrote it, and those commits
 * keep every id the intent's rounds carried, the items' and the intent review's alike. An id among
 * them is refused, whichever lens or item it reviewed.
 *
 * But for one reader sent out over several items at once, over the small deltas of a joined correction
 * (run-review-items.cjs). Its file for the second item was read at a commit that holds no record of the first, so
 * nobody resumed it after a round of its own, and it judges another item than any it signed. So an id is no warm one
 * where every round it signed is another item's and no commit the file under record may have been read at holds one
 * of them (`readEnds` in run-review-read.cjs). Each such commit is asked for the rounds of its own history, so an
 * amended record or a squash since, which HEAD holds under another commit, hides none. An item's first review is no
 * delta, so its reader reads nothing beside it.
 *
 * The same round recorded again keeps its id: a recorded file the gate or the ship sent back to its
 * reviewer, a mutant without a verdict its reviewer answers, and the intent's `--rerun survivors`,
 * which no reviewer reads at all. That is the id the file at HEAD carries, with no dispatch printed
 * for its lens since that record. A file refused at its record left no id, so its reviewer mends it
 * under its own.
 */

const path = require('path');

const lib = require('./run-lib.cjs');
const { previousReview } = require('./run-review-delta.cjs');
const { notedRanges } = require('./run-review-quality.cjs');
const { readEnds } = require('./run-review-read.cjs');
const { intentReviewCall, itemReviewCall } = require('./run-call.cjs');

const intentDirs = (intentId) => [['intents'], ['archive', 'intents']].map((base) => [lib.SPECS_DIR, ...base, intentId].join('/'));

/** Every recorded round of the intent in the history of `rev`, by the id of its reviewer, newest first: `{ commit, file }` each. */
function roundsOf(tree, intentId, rev = 'HEAD') {
  const rounds = new Map();
  let [commit, file] = [];
  for (const line of lib.gitLines(tree, ['--literal-pathspecs', 'log', rev, '-p', '-U0', '--no-color', '--no-ext-diff', '--no-renames',
    '--format=commit %h', '--', ...intentDirs(intentId).flatMap((dir) => [`${dir}/reviews`, `${dir}/review.yaml`])])) {
    const [, key, value] = /^(commit |\+\+\+ b\/|\+reviewer: )(\S+)\s*$/.exec(line) || [];
    if (key === 'commit ') commit = value;
    else if (key === '+++ b/') file = value;
    else if (key) rounds.set(value, [...(rounds.get(value) || []), { commit, file }]);
  }
  return rounds;
}

/** Every reviewer id a recorded round of the intent carries, each with its first record. */
const recordedRounds = (tree, intentId) => new Map([...roundsOf(tree, intentId)].map(([id, rounds]) => [id, rounds.at(-1)]));

/** The item a review file of the intent is of, whichever lens wrote it, or null for the intent review's. */
function itemOf(intentId, file) {
  const dir = intentDirs(intentId).find((one) => file.startsWith(`${one}/reviews/`));
  return dir ? path.posix.basename(file, '.yaml') : null;
}

/**
 * Whether one reader read `file`, a delta over an earlier round of its item, beside every round it signed under `id`,
 * `rounds`: each is another item's, and none stood yet at any of `ends`.
 */
function beside(tree, intentId, { file, id }, rounds, ends) {
  const item = itemOf(intentId, file);
  if (!previousReview(tree, file) || rounds.some((round) => [null, item].includes(itemOf(intentId, round.file)))) return false;
  const holds = (end) => lib.git(tree, ['cat-file', '-e', `${end}^{commit}`], { tolerate: true }) === null || roundsOf(tree, intentId, end).has(id);
  return ends.length > 0 && !ends.some(holds);
}

/**
 * Refuse the record of `signed`, each `{ file, id, again }`, when an id is one an earlier round carries.
 * `again` says no dispatch of that file's lens went out since the last record, so the id the file holds
 * at HEAD is that round's own. `ends` holds the commits the file may have been read at, none where the rule has no
 * exception, and `call` prints the fresh dispatch.
 */
function refuseWarm(tree, intentId, signed, call) {
  const rounds = roundsOf(tree, intentId);
  const own = ({ file, id }) => (previousReview(tree, file) || {}).reviewer === id;
  const warm = signed.filter((one) => rounds.has(one.id) && !(one.again && own(one)) && !beside(tree, intentId, one, rounds.get(one.id), one.ends));
  if (warm.length === 0) return;
  const first = (id) => rounds.get(id).at(-1);
  const said = warm.map(({ file, id }) => `${file} under ${id}, whose id record ${first(id).commit} of ${first(id).file} carries`);
  throw new lib.RunError(`refusing to record ${said.join(' and ')}: every review round is a fresh dispatch, and a reviewer of an earlier ` +
    `round of this intent judges its own verdict. Discard the unrecorded ${warm.map(({ file }) => file).join(' and ')}, then run ${call} for a fresh dispatch.`,
  'WARM_REVIEWER');
}

/** The item record's, `signed` its lens files each with the id it is recorded under. */
function refuseWarmItem(tree, context, signed) {
  const { intent, item, qualityRel } = context;
  const printed = notedRanges(tree, intent.id, item.id).map(({ lens }) => lens);
  refuseWarm(tree, intent.id, signed.map(([file, id]) =>
    ({ file, id, again: !printed.includes(file === qualityRel ? 'quality' : 'contract'), ends: readEnds(tree, context, file) })),
  itemReviewCall(tree, item.id));
}

/** The intent record's, `again` true for a round recorded before (newRound in run-intent-read.cjs). */
const refuseWarmIntent = (tree, { intent, rel }, id, again) => refuseWarm(tree, intent, [{ file: rel, id, again, ends: [] }], intentReviewCall(tree));

module.exports = { itemOf, recordedRounds, refuseWarmIntent, refuseWarmItem };
