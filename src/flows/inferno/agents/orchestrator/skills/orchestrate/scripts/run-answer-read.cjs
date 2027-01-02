'use strict';

/**
 * Whether both readers of an item's review were given the answers that the item's last proof holds for a test put back
 * (run-test-answer.cjs). An answer ends a stop that the code could not end, so the readers who compare the tests told as gone are what
 * holds a mute after it. It may come once the review was printed, or recorded, and then no reader had it.
 *
 * Every print notes the answers it gave (noteDispatched in run-review-quality.cjs), and a record notes per lens those of the print its file was
 * written from. While the last proof holds one that a lens the item owes was not given, the review is owed, a minor fix does not settle
 * and integrate refuses. An answer is one by its test, its words, and how the tests it was told with read, so one that is kept
 * from proof to proof is read once, and one that is given anew is read again. So is one that is kept and has a step more now that may
 * stand under the skip, or that one more test may have lost: by the file and the text of that step, since its line moves.
 *
 * It fails to the side of one review more: a note that holds no answers, as the version before wrote it, gave none, and a file that
 * two prints may have been written for was given what both hold.
 */

const path = require('path');

const lib = require('./run-lib.cjs');
const { EVERY_ROUND, lensOf, lensPath } = require('./run-review-lenses.cjs');
const lens = require('./run-review-quality.cjs');
const { forkPoint } = require('./run-review-commits.cjs');
const { READ_KEY, readDoc } = require('./run-review-file.cjs');
const { pastLines } = require('./run-answer-most.cjs');
const { itemOwns, readItemProof } = require('./run-item-proof-head.cjs');
const { itemStart } = require('./run-review-read.cjs');
const { listedIn, previousReview } = require('./run-review-delta.cjs');
const { itemReviewCall, shellPath } = require('./run-call.cjs');
const { guardLines } = require('./run-test-changes.cjs');
const { shown } = require('./run-test-put-back.cjs');

/** What an answer tells by its place, one for each test that may have lost the step: that by its file and its text, the test, and how often the same was told before. */
function mayOf({ may = [] }) {
  const times = new Map();
  return may.flatMap(({ at, step, tests }) => tests.map(({ file, title }) => [at.file, step, file, title])).map((one) => {
    const key = JSON.stringify(one);
    times.set(key, (times.get(key) ?? 0) + 1);
    return [...one, times.get(key)];
  });
}
/** The files where a reader compares an answer for a test of `file`: those of the tests it was told with, and those where a step of them stands now or may stand. */
const filesOf = (file, { gone, may = [] }) => [...new Set([file, ...gone.flatMap((one) => [one.file, one.at?.file]), ...may.map(({ at }) => at.file)].filter(Boolean))];

/** The answers among `guarded` for a file of `paths`, each with the `keys` it is known by: one for each test it was told with, or one where that is none, and those of `mayOf`. */
const answersIn = (guarded, paths) => guarded.filter(({ file, answer }) => answer && paths.includes(file)).map(({ file, answer }) => ({
  file, test: answer.test, files: filesOf(file, answer),
  keys: [...(answer.gone.length > 0 ? answer.gone : [{}]).map(({ read = null }) => read), ...mayOf(answer)].map((one) => JSON.stringify([file, answer.test, answer.because, answer.read, one])),
}));

/** The answers the item's last proof holds for the item's own files, whatever changed since, as a review over that proof prints them. */
function heldAnswers(tree, intentId, itemId) {
  const proof = readItemProof(tree, intentId, itemId);
  const guarded = proof?.tests_changed?.guarded || [];
  if (!guarded.some(({ answer }) => answer)) return [];
  const { items, diff: { paths } } = proof;
  return answersIn(guarded, items.length > 1 ? paths.filter(lib.owner(itemOwns(tree, intentId, itemId), tree)) : paths);
}

/** Whether a review on record gave the lens `which` of the item an answer of `answersIn`, as a function of that answer. */
function readBy(tree, intentId, itemId, which) {
  const read = (lens.readNote(tree, intentId, itemId).answers || {})[which] || [];
  return ({ keys }) => keys.every((key) => read.includes(key));
}

/**
 * The lines that give a lens what `proof`, as proofAtHead reads it, holds for it, over a range that starts at `start`: every guard,
 * or the answers alone, and once how far past the usual limit was read for those. A delta's reader reads its range and nothing else, so the last line sends it past that for these tests.
 * A delta asks nothing more of an answer its lens has `read`: that one stands there as a guard like any other.
 */
function toldLines(held, start, read, answersOnly = false) {
  const proof = held.state !== 'current' || held.from === start ? held : { ...held, guarded: held.guarded.map((entry) => {
    const { answer, ...guard } = entry;
    return answersIn([entry], held.paths).some(read) ? guard : entry;
  }) };
  const answers = toldAnswers(proof);
  const files = [...new Set(answers.flatMap((one) => one.files))];
  return [...guardLines(proof, answersOnly), ...(files.length > 0 ? pastLines(proof) : []),
    ...(files.length > 0 && proof.from !== start ? [`    compare them outside the range as well: git diff ${proof.from.slice(0, 12)}..HEAD -- ${files.map(shellPath).join(' ')} shows what stood there before the item, ` +
      'and a new finding in one of those files counts as one on a line the range changed'] : [])];
}

const toldAnswers = (proof) => (proof.state === 'current' ? answersIn(proof.guarded, proof.paths) : []);

/** The keys of the answers those lines give. */
const toldKeys = (proof) => toldAnswers(proof).flatMap(({ keys }) => keys);

/**
 * The keys each lens was given by the print that its file, one of `files`, was written from. That is each print whose range the file
 * names, but for a first one that asked for no such line, or any print where the file names none.
 */
function givenBy(tree, { intent, item }, files) {
  const noted = lens.notedRanges(tree, intent.id, item.id);
  return Object.fromEntries(files.map((file) => {
    const which = lensOf(file);
    const named = readDoc(tree, file)[READ_KEY];
    const prints = noted.filter((one) => one.lens === which && (named === undefined || one.range === lens.fullRange(tree, named)));
    const asked = named === undefined ? [] : prints.filter(({ bare }) => !bare);
    const [first, ...rest] = (asked.length > 0 ? asked : prints).map(({ answers }) => answers || []);
    return [which, (first || []).filter((key) => rest.every((keys) => keys.includes(key)))];
  }));
}

/** Why the review of the item is owed though it holds: its last proof has an answer that a lens it owes was never given. Else null. */
function unreadAnswer(tree, context) {
  const { intent, item, config } = context;
  const held = heldAnswers(tree, intent.id, item.id);
  if (held.length === 0) return null;
  const behind = EVERY_ROUND.map((which) => {
    const read = readBy(tree, intent.id, item.id, which);
    return [which, held.filter((one) => !read(one))];
  }).filter(([, some]) => some.length > 0);
  if (behind.length === 0) return null;
  const owed = lens.lensesOwed(tree, context, itemStart(tree, context, () => forkPoint(tree, config, intent)));
  const left = behind.filter(([which]) => owed.includes(which));
  if (left.length === 0) return null;
  const [name, ...more] = new Set(left.flatMap(([, some]) => some.map(({ file, test }) => `${file}: ${test}`)));
  return `its proof holds an answer for ${shown(name)}${more.length > 0 ? ` and ${more.length} more` : ''} that no recorded review of ` +
    `${left.map(([which]) => `the ${which} lens`).join(' and ')} was given`;
}

/** The `result` of a record, whose last line would land the item: the review again in its place while an answer is unread. */
function afterAnswers(tree, context, result) {
  const why = result.payload.ok ? unreadAnswer(tree, context) : null;
  if (!why) return result;
  return {
    ...result, exit: 3, payload: { ...result.payload, ok: false, owed: 'review' },
    out: [...result.out.slice(0, -1), `then ${itemReviewCall(tree, context.item.id)}: ${why}, and it is read before the item lands`],
  };
}

/**
 * The files a new finding of the delta review `rel` may name though the range changed none of them: those of the answers its item's proof
 * holds and its lens was not given before, which its print asks the reader to compare, and for a contract reader who was told of the
 * breaker's tests (run-review-breaker.cjs) those of its findings, where one the correction left out belongs. None for a review of an intent.
 */
function comparedFiles(tree, rel) {
  const [, intentId, quality, itemId] = /^\.specs-inferno\/intents\/([^/]+)\/reviews\/(quality\/)?([^/]+)\.yaml$/.exec(rel.split(path.sep).join('/')) || [];
  if (!itemId) return [];
  const read = readBy(tree, intentId, itemId, quality ? 'quality' : 'contract');
  const told = !quality && lens.notedRanges(tree, intentId, itemId).some(({ attacks }) => attacks);
  return [
    ...heldAnswers(tree, intentId, itemId).filter((one) => !read(one)).flatMap(({ files }) => files),
    ...(told ? listedIn([previousReview(tree, lensPath(intentId, itemId, 'breaker'))].filter(Boolean)) : []),
  ];
}

module.exports = { afterAnswers, comparedFiles, givenBy, readBy, toldKeys, toldLines, unreadAnswer };
