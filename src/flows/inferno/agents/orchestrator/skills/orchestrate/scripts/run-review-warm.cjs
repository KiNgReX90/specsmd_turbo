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
 * The same round recorded again keeps its id: a recorded file the gate or the ship sent back to its
 * reviewer, a mutant without a verdict its reviewer answers, and the intent's `--rerun survivors`,
 * which no reviewer reads at all. That is the id the file at HEAD carries, with no dispatch printed
 * for its lens since that record. A file refused at its record left no id, so its reviewer mends it
 * under its own.
 */

const lib = require('./run-lib.cjs');
const { previousReview } = require('./run-review-delta.cjs');
const { notedRanges } = require('./run-review-quality.cjs');
const { intentReviewCall, itemReviewCall } = require('./run-call.cjs');

/** Every reviewer id a recorded round of the intent carries, each with its first record: `{ commit, file }`. */
function recordedRounds(tree, intentId) {
  const dirs = [['intents'], ['archive', 'intents']].map((base) => [lib.SPECS_DIR, ...base, intentId].join('/'));
  const rounds = new Map();
  let [commit, file] = [];
  // Newest first, so the last one read of an id is its first record.
  for (const line of lib.gitLines(tree, ['--literal-pathspecs', 'log', 'HEAD', '-p', '-U0', '--no-color', '--no-ext-diff', '--no-renames',
    '--format=commit %h', '--', ...dirs.flatMap((dir) => [`${dir}/reviews`, `${dir}/review.yaml`])])) {
    const [, key, value] = /^(commit |\+\+\+ b\/|\+reviewer: )(\S+)\s*$/.exec(line) || [];
    if (key === 'commit ') commit = value;
    else if (key === '+++ b/') file = value;
    else if (key) rounds.set(value, { commit, file });
  }
  return rounds;
}

/**
 * Refuse the record of `signed`, each `{ file, id, again }`, when an id is one an earlier round carries.
 * `again` says no dispatch of that file's lens went out since the last record, so the id the file holds
 * at HEAD is that round's own. `call` prints the fresh dispatch.
 */
function refuseWarm(tree, intentId, signed, call) {
  const rounds = recordedRounds(tree, intentId);
  const own = ({ file, id }) => (previousReview(tree, file) || {}).reviewer === id;
  const warm = signed.filter((one) => rounds.has(one.id) && !(one.again && own(one)));
  if (warm.length === 0) return;
  const said = warm.map(({ file, id }) => `${file} under ${id}, whose id record ${rounds.get(id).commit} of ${rounds.get(id).file} carries`);
  throw new lib.RunError(`refusing to record ${said.join(' and ')}: every review round is a fresh dispatch, and a reviewer of an earlier ` +
    `round of this intent judges its own verdict. Discard the unrecorded ${warm.map(({ file }) => file).join(' and ')}, then run ${call} for a fresh dispatch.`,
  'WARM_REVIEWER');
}

/** The item record's, `signed` its lens files each with the id it is recorded under. */
function refuseWarmItem(tree, { intent, item, qualityRel }, signed) {
  const printed = notedRanges(tree, intent.id, item.id).map(({ lens }) => lens);
  refuseWarm(tree, intent.id, signed.map(([file, id]) => ({ file, id, again: !printed.includes(file === qualityRel ? 'quality' : 'contract') })),
    itemReviewCall(tree, item.id));
}

/** The intent record's, `again` true for a round recorded before (newRound in run-intent-read.cjs). */
const refuseWarmIntent = (tree, { intent, rel }, id, again) => refuseWarm(tree, intent, [{ file: rel, id, again }], intentReviewCall(tree));

module.exports = { recordedRounds, refuseWarmIntent, refuseWarmItem };
