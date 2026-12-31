'use strict';

/**
 * How an answer for a test that is put back under the base's skip (run-test-answer.cjs) reaches the readers of the item's review.
 *
 * A short one stands in the dispatch whole. A long one would make that more than the session that hands it on can print, and then nobody reads it: on
 * the first real item the places alone were 734,000 signs. So it goes whole into a file in the run's cache, outside the tree, as a long list of paths
 * does (run-review-span.cjs). The dispatch says how much that holds and names first what is surely lost, then what stands there in the words of a step that may be, and then the tests that are told as gone, as far
 * as there is room. In the file each test is named once, by a number, and a place carries the numbers of all that may have lost its step.
 *
 * Where it cannot be written the dispatch holds all of it.
 *
 * The file is named by what it holds: a reader who is still at it keeps the one it was given when a later proof has another.
 */

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const { mayLine, readerLines } = require('./run-test-answer.cjs');
const { TOLD, goneLine, shown, titled } = require('./run-test-put-back.cjs');

/** The most signs that the lines of one answer have in a dispatch: a review prints two, each with much beside it, and a session is shown 30,000 at once. */
const ROOM = 5000;
const GONE = 'Tests told as gone. Compare each with what stands now: what it did and nothing does any more is a finding';
const LOST = 'Steps that a test named with them does no more, though another test does them still or the base\'s own skipped test says them there too. One that no running test does any more is a finding';
const VERY = 'Steps in the words of one that a test named with them may have lost. One that no running test does any more is a finding';
const MAY = 'Steps that only may be one that the tests named with them lost. Where one is, and nothing does it any more, that is a finding';
const many = (count, what) => `${count} ${what}${count === 1 ? '' : 's'}`;

/** Numbers as `T1-T4 T9`. */
function spansOf(numbers) {
  const spans = [];
  for (const each of [...new Set(numbers)].sort((one, two) => one - two)) {
    if (spans.at(-1)?.[1] === each - 1) spans.at(-1)[1] = each;
    else spans.push([each, each]);
  }
  return spans.map(([from, to]) => (from === to ? `T${from}` : `T${from}${to === from + 1 ? ' ' : '-'}T${to}`)).join(' ');
}

/** The whole of an answer as the text of its file. */
function listOf({ file, answer: { test, because, gone, may = [] } }) {
  const nameOf = (one) => `${one.file}: ${titled(one, Infinity)}`;
  const names = [...new Set(may.flatMap(({ tests }) => tests.map(nameOf)))].sort();
  const numbers = new Map(names.map((name, at) => [name, at + 1]));
  const placed = (head, some) => {
    const files = [...new Set(some.map(({ at }) => at.file))];
    return some.length === 0 ? [] : ['', `${head}:`, ...files.flatMap((by) => [`${by}`, ...some.filter(({ at }) => at.file === by).map(({ at, step, tests }) => `  ${at.line}: ${shown(step)}, for ${spansOf(tests.map((one) => numbers.get(nameOf(one))))}`)])];
  };
  return `${[`The answer for ${shown(test, Infinity)} of ${file}: ${shown(because, Infinity)}`,
    ...(gone.length === 0 ? [] : ['', `${GONE}:`, ...gone.map((one) => goneLine(one, Infinity))]),
    ...(names.length === 0 ? [] : ['', 'The tests that a step below is told for, each by its number:', ...names.map((name, at) => `  T${at + 1} ${name}`)]),
    ...placed(`${LOST}. Each by the file and the line where it stands under the skip now`, may.filter(({ lost }) => lost)),
    ...placed(`${VERY}. Each by the file and the line where it stands under the skip now`, may.filter(({ very }) => very)),
    ...placed(`${MAY}. Each by the file and the line where it stands under the skip now`, may.filter(({ lost, very }) => !lost && !very))].join('\n')}\n`;
}

/** The lines that give a reader the answer of `entry`, of the `proof` in that file: all of it, or as much as there is room for and the file with the whole. */
function handedLines(entry, proof) {
  const lines = readerLines(entry, proof);
  if (lines.join('\n').length <= ROOM) return lines;
  const { answer: { because, gone, may = [] } } = entry;
  const [text, dir] = [listOf(entry), path.join(path.dirname(proof), '..', '..', 'review-answers', path.basename(path.dirname(proof)))];
  const file = path.join(dir, `${path.basename(proof, '.json')}-${crypto.createHash('sha256').update(text).digest('hex').slice(0, 12)}.txt`);
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, text);
  } catch {
    // Too much for one session is better than nothing at all.
    return lines;
  }
  const [lost, very] = [may.filter((one) => one.lost), may.filter((one) => one.very)];
  let room = ROOM;
  const fitting = (some) => {
    const at = some.findIndex((line) => (room -= line.length + 1) < 0);
    if (at >= 0) room = 0;
    return at < 0 ? some : some.slice(0, at);
  };
  const [first, next, then] = [...[lost, very].map((some) => fitting(some.map((one) => `  ${mayLine(one, TOLD, 'each in the answer-file')}`))), fitting(gone.map((one) => `  ${goneLine(one)}`))];
  const part = (head, some, all) => (some.length === 0 ? [] : [`    ${head}${some.length < all.length ? `. The first ${some.length} of ${all.length}` : ''}:`, ...some]);
  return [`    not proven but answered: ${shown(because, ROOM / 5)}. Read the whole answer-file below before the verdict: ${many(gone.length, 'test')} told as gone, ${many(lost.length, 'step')} surely lost by a test, ` +
    `${very.length > 0 ? `${many(very.length, 'step')} in the words of one that a test may have lost, ` : ''}and ${many(may.length - lost.length - very.length, 'place')} where a step only may be a lost one, each with what makes it a finding`,
  `    answer-file ${file}`, ...part(LOST, first, lost), ...part(VERY, next, very), ...part(GONE, then, gone)];
}

module.exports = { ROOM, handedLines };
