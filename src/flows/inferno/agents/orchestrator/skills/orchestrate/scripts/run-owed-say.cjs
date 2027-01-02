'use strict';

/**
 * What is said of the lines of a closed set that wait on a run (run-owed-runs.cjs): to the readers of their item, to its builder
 * and to the intent review, and the refusal of a clean review while one of them has no run that stands.
 *
 * Every reader gets each line with its break and its command, since none of them reports one that waits. What a print gave its reader
 * is noted with it as an answer is (run-answer-read.cjs): the break, and whether the line still waited. So a finding on a line is held to
 * what its reader was told (run-owed-find.cjs), and a break that no contract reader saw goes to the intent review.
 */

const lib = require('./run-lib.cjs');
const { acceptDispatchCall } = require('./run-call.cjs');
const { formOf } = require('./run-closed-form.cjs');
const { openRuns, owedLines, placed, reviewOn, waysOn } = require('./run-owed-runs.cjs');
const { readNote } = require('./run-review-quality.cjs');
const { isNew } = require('./run-rules.cjs');
const { hasList, specAt } = require('./run-sweep-item.cjs');
const { isDeferred } = require('./state-transition.cjs');

const listed = (words) => (words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : words[0]);

/** A line with its break and its command, and whether that is a plain check, whose exit alone is its verdict. */
const whole = ({ entry: { says, file, line, find, replace, test, check } }) => `${says} | ${file}:${line} ${find} to ${replace} | ${test}${check ? ' | check' : ''}`;
/** What no script sees of a command: any change of the file turns the cheapest one red. */
const ANY_CHANGE = 'one that any change turns red, as a diff, a hash or a syntax check, proves nothing';

/** The key a print notes of a line for its break and the command that has to see it, and the one that says it still waited. */
const breakKey = ({ entry: { says, file, find, replace, test, check = false } }) => JSON.stringify(['owed run', says, file, find, replace, test, check]);
const waitKey = ({ entry: { says } }) => JSON.stringify(['owed run', says, 'owed']);

/** What is closed about an item, as the lines below name it: its form, its list, and the set of the cause that is on record for it. */
const setsOf = (tree, intent, item) => (isNew(intent) ? [
  ...(formOf(tree, intent.id, item.id).present ? ['form'] : []),
  ...(hasList(specAt(tree, intent.id, item.id, 'HEAD')) ? ['list'] : []),
  ...(item.cause ? ['set of the cause'] : []),
] : []);

/** The lines the reader of the lens `which` gets, and the `keys` its print notes of them. The contract reader, of a cut lens the `first` one, judges what no script sees. */
function toReader(tree, { intent, item }, which, first) {
  const all = owedLines(tree, intent, item);
  const open = all.filter(({ state }) => state !== 'ran');
  const judges = which === 'contract' && first;
  const sets = judges ? setsOf(tree, intent, item) : [];
  return {
    keys: [...all.map(breakKey), ...open.map(waitKey)],
    lines: [
      ...all.map((line) => (line.state === 'ran' ? `  owed run ${line.n} ran: ${line.entry.says}, log ${line.run.log} | ${whole(line).slice(line.entry.says.length + 3)}` : `  owed run ${line.n}: ${whole(line)}`)),
      ...(open.length > 0 ? ['  an owed run is no finding: a finding on one carries owed_run: <n>, and the item is not clean before it ran'] : []),
      ...(sets.length > 0 ? [`  by a run: each line of the closed ${listed(sets)} has a run or stands among the owed runs; one that was only read is a finding, ground: check`] : []),
      ...(judges && all.length > 0 ? [`  judge of each owed run whether its break breaks the line it says, and whether its command is red because that line broke: ${ANY_CHANGE}. Where either is not so, that is a finding, ground: check, and carries no owed_run`] : []),
    ],
  };
}

/** The refusal of a clean review of the item while a line has no run that stands, or null. `lenses` are those whose files wait for their record, null where the review stands. */
function runsRefusal(tree, context, lenses = null) {
  const { intent, item } = context;
  const open = openRuns(tree, intent, item);
  if (open.length === 0) return null;
  return {
    exit: 3, whole: true,
    payload: { ok: false, item: item.id, owed: 'runs', runs: open.map(({ n, entry: { says }, state, run }) => ({ n, says, state, log: (run && run.log) || null })) },
    out: [
      `owed runs for ${item.id}: ${open.length > 1 ? `${open.length} lines have` : '1 line has'} no run that stands, so it is not clean`,
      ...open.map(({ n, entry: { says }, words }) => `  owed run ${n}: ${says}, ${words}`),
      ...waysOn(tree, context, open),
      `then ${reviewOn(tree, intent, item, lenses)}`,
    ],
  };
}

/** What the builder of `items` gets with its dispatch `id`: the lines that no run closes yet, and that one it cannot run is handed back as such. */
function toBuilder(tree, intent, items, id) {
  const mine = intent.items.filter((item) => items.includes(item.id));
  const open = mine.flatMap((item) => openRuns(tree, intent, item));
  const closed = mine.map((item) => ({ item: item.id, sets: setsOf(tree, intent, item) })).filter(({ sets }) => sets.length > 0);
  if (open.length === 0 && closed.length === 0) return [];
  return [
    'paste this into the dispatch:',
    ...open.map((line) => `owed run ${line.n} of ${line.item}: ${whole(line)}: ${line.words}${line.state === 'red' ? ', yours to correct only where that shows a fault of the code or of the test' : ''}`),
    ...(closed.length === 0 ? [] : [
      `each line of the closed ${listed(closed.map(({ item, sets }) => `${listed(sets)} of ${item}`))} is closed by a run, red on a planted break and green on the code, never by reading. ` +
        'One that cannot run now is named in the notes of its hand-back as an owed run: the line, the file and the line number to break, the text there, the break and the command',
      `its accept takes those: ${acceptDispatchCall(tree, id, undefined, null, placed(closed.map(({ item }) => ({ item }))))}`,
    ]),
  ];
}

/** The lines the intent review gets of the breaks that ran and that no contract reader of their item was shown. An archived intent, which the ledger no longer holds, gets none. */
function toIntentReview(tree, intentId) {
  const intent = lib.readLedger(tree).intents.find(({ id }) => id === intentId);
  return !intent ? [] : intent.items.filter((item) => !isDeferred(item.status)).flatMap((item) => {
    const { contract: read = [] } = readNote(tree, intentId, item.id).answers || {};
    return owedLines(tree, intent, item).filter((line) => line.run && !read.includes(breakKey(line)))
      .map((line) => `  owed run ${line.n} of ${item.id} ran: ${whole(line)}: judge whether that break breaks the line, and whether the command is red because that line broke: ${ANY_CHANGE}`);
  });
}

module.exports = { runsRefusal, toBuilder, toIntentReview, toReader, waitKey };
