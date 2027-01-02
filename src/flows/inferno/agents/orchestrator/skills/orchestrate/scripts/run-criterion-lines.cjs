'use strict';

/**
 * A line of its own under an acceptance criterion, opened by a word and a colon: where its value is kept (run-kept.cjs), and what derives its set
 * (run-derived.cjs).
 *
 *   - [ ] A second import of the same file says again how many parcels were left out (`test/import.test.ts` :: says it again)
 *     Kept: imports.left_out
 *
 * It stands beside the sentence and not in it, so no criterion is renumbered and no other reader of a criterion meets it. So it has no dash, which
 * would make it a criterion, and the word in a sentence is no such line. One that gives what such a line gives, where nothing reads it, is named.
 */

const { criteriaLines, criteriaStart, criterionOn, unmarked } = require('./run-criterion-marks.cjs');

/** Every word that opens such a line. Each ends the line of another, which else goes on until a blank one. */
const LABELS = ['Kept', 'Derived'];
/** What opens a line, whatever marks it as bold or as code, and what was meant to. */
const opens = (label) => new RegExp(`^[\\s*_\`]*${label}:(?:[*_]|\`(?=[\\s*_]|$))*\\s*(.*)$`);
const near = (label) => new RegExp(`^[\\s*_\`>+-]*(?:\\d+[.)]\\s+)?${label}[*_\`]*\\s*:(.*)$`, 'i');

/** Whether the line stands in a sentence, where nothing reads it: with what it `gives` behind it, and in the same quotes where the criterion shows it. Without that it is a word, and the cross-check asks for the line. */
function isBehind(said, label, gives) {
  const word = new RegExp(`\\b${label}:(.*)$`);
  const shown = [];
  const bare = said.replace(/`[^`]*`|"[^"]*"/g, (span) => (word.test(span) ? shown.push(span) && ' ' : span));
  return [bare, ...shown].some((text) => word.test(text) && gives(word.exec(text)[1]));
}

const isStruck = ({ said }) => said.length > 0 && said[0].startsWith('~~');

/** A text as two versions of it are held together. */
const plain = (text) => text.replace(/[`*]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
/** What a criterion says, by which it is the same one in a later version of its spec. */
const saying = ({ said }) => plain(unmarked(said.join(' ')));
/** The criterion of `criteria` that line `line` of their text is of, counted from 1, by its sentence or by a line of its own under it, or nothing. */
const criterionAt = (criteria, line) => criteria.find((one) => one.criterion > 0 && !isStruck(one) && [one, ...one.kept].some(({ lines }) => lines.includes(Number(line))));

/**
 * The criteria of a work item's text, the first entry being what stands above them all: each with its number, what it says line by line, the
 * numbers of its `lines` in the file, its `kept` lines, the ones `label` opens, `{ says, problem, lines }`, and the numbers of those another word
 * opens, `apart`. `gives` says whether a text gives what such a line does. A line goes on until a blank one. One that a block of code shows is none.
 */
function criteriaWith(content, label, gives) {
  const text = content.replace(/\r\n?/g, '\n');
  const first = criteriaStart(text);
  const [own, meant, others] = [opens(label), near(label), LABELS.filter((one) => one !== label).map(opens)];
  const all = [{ criterion: 0, said: [], lines: [], kept: [], apart: [] }];
  let [fenced, over, open] = [false, false, null];
  criteriaLines(text).forEach((line, index) => {
    const [item, at] = [criterionOn(line), first + index];
    const fence = /^\s*(?:```|~~~)/.test(line);
    const shown = fenced || fence;
    if (fence) fenced = !fenced;
    if (shown) open = null;
    if (item !== null) {
      all.push({ criterion: all.length, said: [], lines: [], kept: [], apart: [] });
      [over, open] = [false, null];
    }
    const criterion = all.at(-1);
    const keep = (says, problem) => criterion.kept.push({ says, problem, lines: [at] });
    if (line.trim() === '') [over, open] = [true, null];
    else if (item === null && !shown && own.test(line)) {
      keep(own.exec(line)[1], criterion.criterion === 0 ? 'stands above every criterion' : null);
      open = criterion.kept.at(-1);
    } else if (item === null && !shown && others.some((other) => other.test(line))) {
      // The line of another word, which goes on as its own reader says.
      criterion.apart.push(at);
      open = { says: '', lines: criterion.apart };
    } else if (open) {
      open.says += ` ${line.trim()}`;
      open.lines.push(at);
    } else {
      const behind = shown ? null : meant.exec(item === null ? line : item);
      const isNear = behind !== null && gives(behind[1]);
      if (!over) criterion.said.push(item === null ? line.trim() : item);
      if (!over) criterion.lines.push(at);
      if (item !== null && !shown && (own.test(item) || isNear)) keep('', 'is read as a criterion of its own');
      else if (isNear) keep('', 'is written another way, so nothing reads it,');
      else if (!shown && isBehind(line, label, gives)) keep('', 'stands in the sentence, where nothing reads it,');
    }
  });
  return all;
}

/** The cells of each row of the Edge Cases table of a spec, in order: the case, what is expected, and its test. */
function edgeRows(spec) {
  const [, body] = /\n## Edge Cases[ \t]*\n([\s\S]*?)(?=\n## |$)/.exec(spec) || [null, ''];
  return body.split('\n').filter((line) => /^\s*\|/.test(line) && !/^[\s|:-]+$/.test(line)).slice(1)
    .map((line) => line.trim().replace(/^\|/, '').split(/(?<!\\)\|/).map((cell) => cell.trim()));
}

module.exports = { criteriaWith, criterionAt, edgeRows, isStruck, plain, saying };
