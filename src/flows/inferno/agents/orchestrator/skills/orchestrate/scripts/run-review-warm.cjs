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
 * delta, and a reader takes one beside another round only where the print that sent it out named both items for its
 * lens, whichever of the two is recorded first: the record that made a file is of one. That is the print the file answers,
 * by its `read` line (`besideIn`).
 *
 * Two records that run at once each hold no trace of the other in the history they ask. So a record that signs under
 * an id waits for one of another item that signs under it and still runs, and asks after that (`waitSigned`).
 *
 * The same round recorded again keeps its id: a recorded file the gate or the ship sent back to its
 * reviewer, a mutant without a verdict its reviewer answers, and the intent's `--rerun survivors`,
 * which no reviewer reads at all. That is the id the file at HEAD carries, with no dispatch printed
 * for its lens since that record, and every id of a file more readers wrote together (`refuseAlone`).
 * A file refused at its record left no id, so its reviewer mends it under its own.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { readJson, sleepSync } = require('./run-jobs.cjs');
const { alive, owner } = require('./run-mutate-journal.cjs');
const { previousReview } = require('./run-review-delta.cjs');
const { lensOf } = require('./run-review-lenses.cjs');
const { READ_KEY, readDoc } = require('./run-review-file.cjs');
const { fullRange, notedRanges } = require('./run-review-quality.cjs');
const { readEnds } = require('./run-review-read.cjs');
const { stateDir } = require('./run-state-dir.cjs');
const { atomicWrite, withFileLock } = require('./state-store.cjs');
const { intentReviewCall, itemReviewCall } = require('./run-call.cjs');

const POLL_MS = 250;

const intentDirs = (intentId) => [['intents'], ['archive', 'intents']].map((base) => [lib.SPECS_DIR, ...base, intentId].join('/'));

/** The ids a lens file is signed under, one unless more readers wrote it together (run-review-parts.cjs). */
const idsOf = (signed) => String(signed || '').split(',').filter(Boolean);

/** Every recorded round of the intent in the history of `rev`, by the id of each of its reviewers, newest first: `{ commit, file, first }` each, `first` for the one that made its file. */
function roundsOf(tree, intentId, rev = 'HEAD') {
  const rounds = new Map();
  let [commit, file, first, made] = [];
  for (const line of lib.gitLines(tree, ['--literal-pathspecs', 'log', rev, '-p', '-U0', '--no-color', '--no-ext-diff', '--no-renames',
    '--format=commit %h', '--', ...intentDirs(intentId).flatMap((dir) => [`${dir}/reviews`, `${dir}/review.yaml`])])) {
    const [, key, value] = /^(commit |--- |\+\+\+ b\/|\+reviewer: )(\S+)\s*$/.exec(line) || [];
    if (key === 'commit ') commit = value;
    else if (key === '--- ') made = value === '/dev/null';
    else if (key === '+++ b/') [file, first] = [value, made];
    else if (key) for (const id of idsOf(value)) rounds.set(id, [...(rounds.get(id) || []), { commit, file, first }]);
  }
  return rounds;
}

/** Every reviewer id a recorded round of the intent carries, each with its first record. */
const recordedRounds = (tree, intentId) =>
  new Map([...roundsOf(tree, intentId)].map(([id, rounds]) => [id, { commit: rounds.at(-1).commit, file: rounds.at(-1).file }]));

/** The item a review file of the intent is of, whichever lens wrote it, or null for the intent review's. */
function itemOf(intentId, file) {
  const dir = intentDirs(intentId).find((one) => file.startsWith(`${one}/reviews/`));
  return dir ? path.posix.basename(file, '.yaml') : null;
}

/**
 * Whether one reader read `file` beside every round it signed under `id`, `rounds`: each is of another item, none stood yet at
 * any of `ends`, and where either is a first review the print of `file` sent the two to one reader, `joint` the items it named.
 */
function beside(tree, intentId, { file, id, joint = [] }, rounds, ends) {
  const item = itemOf(intentId, file);
  const first = !previousReview(tree, file);
  const together = (round) => joint.includes(itemOf(intentId, round.file)) && lensOf(round.file) === lensOf(file);
  if (rounds.some((round) => [null, item].includes(itemOf(intentId, round.file)) || ((first || round.first) && !together(round)))) return false;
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
  const own = ({ file, id }) => idsOf((previousReview(tree, file) || {}).reviewer).includes(id);
  const warm = signed.filter((one) => rounds.has(one.id) && !(one.again && own(one)) && !beside(tree, intentId, one, rounds.get(one.id), one.ends));
  if (warm.length === 0) return;
  const first = (id) => rounds.get(id).at(-1);
  const said = warm.map(({ file, id }) => `${file} under ${id}, whose id record ${first(id).commit} of ${first(id).file} carries`);
  throw new lib.RunError(`refusing to record ${said.join(' and ')}: every review round is a fresh dispatch, and a reviewer of an earlier ` +
    `round of this intent judges its own verdict. Discard the unrecorded ${warm.map(({ file }) => file).join(' and ')}, then run ${call} for a fresh dispatch.`,
  'WARM_REVIEWER');
}

/** Block while a record of another item that signs under one of `ids` runs, then stand as the one that does until this process ends. */
function waitSigned(tree, item, ids) {
  const file = path.join(stateDir(tree), 'review-signing.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const taken = () => withFileLock(`${file}.lock`, () => {
    const others = (readJson(file) || []).filter((one) => one.pid !== process.pid && alive(one));
    if (others.some((one) => one.item !== item && one.ids.some((id) => ids.includes(id)))) return false;
    atomicWrite(file, `${JSON.stringify([...others, { ...owner(), item, ids }])}\n`);
    return true;
  }, { label: 'list of the ids that sign now' });
  while (!taken()) sleepSync(POLL_MS);
}

/**
 * Refuse to record `file` anew under `ids` where more readers wrote it together and `ids` holds some of them alone: it holds what each
 * of them found, and none signs for another.
 */
function refuseAlone(tree, file, ids) {
  const { reviewer } = previousReview(tree, file) || {};
  if (idsOf(reviewer).length < 2 || ids === reviewer || !idsOf(ids).some((id) => idsOf(reviewer).includes(id))) return;
  throw new lib.RunError(`refusing to record the review without the agent id of each reviewer that wrote it, and ${ids} is no such list: ` +
    `${idsOf(reviewer).length} readers wrote ${file} together, it holds what each of them found, and none signs for another. Run the same call again and name ${lensOf(file) === 'quality' ? '--quality-reviewer' : '--reviewer'} ${reviewer}`, 'NO_REVIEWER', 2);
}

/**
 * The items that the print `file` answers sent to its reader beside this one: of `printed`, the prints of its lens since the last record, the
 * one its `read` line names, and the first for a file without the line, as the record takes it (`holdRead` in run-review-read.cjs). An older
 * print that named more items says nothing of a reader sent out since.
 */
function besideIn(tree, file, printed) {
  const named = readDoc(tree, file)[READ_KEY];
  const answered = named === undefined ? printed.slice(0, 1) : printed.filter(({ range }) => range === fullRange(tree, String(named)));
  return answered.flatMap(({ beside: others }) => others || []);
}

/** The item record's, `files` its lens files each with the id it is recorded under, or the ids of the readers that wrote it together. */
function refuseWarmItem(tree, context, files) {
  const { intent, item } = context;
  const signed = files.flatMap(([file, ids]) => idsOf(ids).map((id) => [file, id]));
  waitSigned(tree, item.id, signed.map(([, id]) => id));
  const printed = notedRanges(tree, intent.id, item.id);
  const of = (file) => printed.filter(({ lens }) => lens === lensOf(file));
  for (const [file, ids] of files) if (of(file).length === 0) refuseAlone(tree, file, ids);
  refuseWarm(tree, intent.id, signed.map(([file, id]) =>
    ({ file, id, again: of(file).length === 0, joint: besideIn(tree, file, of(file)), ends: readEnds(tree, context, file) })),
  itemReviewCall(tree, item.id));
}

/** The intent record's, `again` true for a round recorded before (newRound in run-intent-read.cjs). */
const refuseWarmIntent = (tree, { intent, rel }, id, again) => refuseWarm(tree, intent, [{ file: rel, id, again, ends: [] }], intentReviewCall(tree));

module.exports = { itemOf, recordedRounds, refuseWarmIntent, refuseWarmItem };
