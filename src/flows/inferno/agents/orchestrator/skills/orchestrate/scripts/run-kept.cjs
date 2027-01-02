'use strict';

/**
 * Where a value is kept that a criterion promises at a later moment.
 *
 * A later moment is anything after the act that made the value: a retry, a restart, a second run of the same input, another screen, an export.
 * Where the plan does not say what keeps the value, its builder makes it again from what happens to be stored, by a guess, and each review
 * closes one case of that guess. So such a criterion has a line of its own under it, with the column or the sum over stored rows:
 *
 *   - [ ] A second import of the same file says again how many parcels were left out (`test/import.test.ts` :: says it again)
 *     Kept: imports.left_out
 *
 * The line stands beside the sentence and not in it, so no criterion is renumbered and no other reader of a criterion meets it. That a
 * criterion owes one only a reader sees: the cross-check is asked for it (run-scan-plan.cjs), and a reviewer sends it back as ground `plan`
 * (run-review-ground.cjs). What a script can hold is the line itself (`keptFindings`): that it stands where it is read, that it names a column
 * as `<table>.<column>`, and that an item of the intent writes that column or the code has it. Both are read by their names, so a column that
 * is named and never filled is the cross-check's to see. The criterion that has the line reads the column, so it is no item that writes it.
 *
 * A finding whose fix gives the line names the criterion by any of its lines, in a spec that lacks what it asks (`asksWell`), or nothing in the
 * plan could ever answer it. What answers it is another line that names a column, or that criterion gone (`answers`).
 */

const lib = require('./run-lib.cjs');
const { criteriaLines, criteriaStart, criterionOn, unmarked } = require('./run-criterion-marks.cjs');
const { isNew } = require('./run-rules.cjs');
const { isTestFile } = require('./run-test-files.cjs');
const { OUTSIDE } = require('./run-writes.cjs');

/** What opens the line, whatever marks it as bold or as code, and what was meant to. */
const OPENS = /^[\s*_`]*Kept:[*_`]*\s*(.*)$/;
const NEAR = /^[\s*_`>+-]*(?:\d+[.)]\s+)?kept[*_`]*\s*:(.*)$/i;
const NAME = '[\\p{L}_][\\p{L}\\p{N}_]*';
/** `<table>.<column>`, with a schema in front or a key of the value behind, or neither. A line of a file and a call are none. */
const COLUMN = new RegExp(`(?<![\\p{L}\\p{N}_.])((?:${NAME}\\.)+)(${NAME})(?![\\p{L}\\p{N}_(]|\\.[\\p{L}\\p{N}_]|:\\d)`, 'gu');
/** What ends the name of a file, which is no column, and a schema every table stands in. */
const FILE = /^(?:sql|[cm]?[jt]sx?|py|rb|java|kt|cs|go|rs|php|vue|svelte|json|ya?ml|xml|html?|s?css|csv|txt|md|pdf|sh)$/i;
const SCHEMA = /^(?:public|dbo)$/i;

/** The columns a text names, each with its whole `name`, its `column`, and the `tables` it may be of: the word in front, and in a longer name the first. */
const columnsIn = (text) => [...text.replace(/["'`[\]]/g, '').matchAll(COLUMN)].flatMap(([, front, column]) => {
  const words = front.split('.').filter((word) => word.length > 1);
  const tables = [...new Set([words.at(-1), words[0]])].filter((word) => word && (words.length === 1 || !SCHEMA.test(word)));
  return tables.length === 0 || FILE.test(column) ? [] : [{ name: `${front}${column}`, column, tables }];
});

/** Whether the line stands in a sentence, where nothing reads it: with a column behind it, or behind the end of a clause. What the criterion shows, in a code span or in quotes, is the line only with a column. */
const isBehind = (said) => columnsIn((/\bKept:(.*)$/.exec(said) || ['', ''])[1]).length > 0 || /[.,;:()][\s*_`]*Kept:/.test(said.replace(/`[^`]*`|"[^"]*"/g, '``'));

const isStruck = ({ said }) => said.length > 0 && said[0].startsWith('~~');
/** Whether the line says where the value is: it stands where it is read, and names a column. */
const isSound = ({ problem, says }) => problem === null && columnsIn(says).length > 0;

/**
 * The criteria of a work item's text, the first entry being what stands above them all: each with its number, what it says line by line, the
 * numbers of its `lines` in the file, and its `kept` lines, `{ says, problem, lines }`. A line goes on until a blank one. One that a block of code shows is none.
 */
function criteriaIn(content) {
  const text = content.replace(/\r\n?/g, '\n');
  const first = criteriaStart(text);
  const all = [{ criterion: 0, said: [], lines: [], kept: [] }];
  let [fenced, over, open] = [false, false, null];
  criteriaLines(text).forEach((line, index) => {
    const [item, at] = [criterionOn(line), first + index];
    const shown = fenced || /^\s*```/.test(line);
    if (/^\s*```/.test(line)) fenced = !fenced;
    if (shown) open = null;
    if (item !== null) {
      all.push({ criterion: all.length, said: [], lines: [], kept: [] });
      [over, open] = [false, null];
    }
    const criterion = all.at(-1);
    const keep = (says, problem) => criterion.kept.push({ says, problem, lines: [at] });
    if (line.trim() === '') [over, open] = [true, null];
    else if (item === null && !shown && OPENS.test(line)) {
      keep(OPENS.exec(line)[1], criterion.criterion === 0 ? 'stands above every criterion' : null);
      open = criterion.kept.at(-1);
    } else if (open) {
      open.says += ` ${line.trim()}`;
      open.lines.push(at);
    } else {
      const meant = shown ? null : NEAR.exec(item === null ? line : item);
      if (!over) criterion.said.push(item === null ? line.trim() : item);
      if (!over) criterion.lines.push(at);
      if (item !== null && !shown && (OPENS.test(item) || (meant && columnsIn(meant[1]).length > 0))) keep('', 'is read as a criterion of its own');
      else if (meant && columnsIn(meant[1]).length > 0) keep('', 'is written another way, so nothing reads it,');
      else if (!shown && isBehind(line)) keep('', 'stands in the sentence, where nothing reads it,');
    }
  });
  return all;
}

/** The `Kept:` lines of a work item's text, each with the number of its `criterion`, what it `says`, and the `problem` of one that nothing reads. A struck criterion keeps nothing. */
const keptIn = (content) => criteriaIn(content).filter((one) => !isStruck(one)).flatMap(({ criterion, kept }) => kept.map((line) => ({ criterion, ...line })));

/** Where a work item's text says its values are kept, line by line. */
const keptAt = (content) => keptIn(content).filter(isSound).map(({ says }) => says);

const plain = (text) => text.replace(/[`*_]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const saying = ({ said }) => plain(unmarked(said.join(' ')));
const keeping = ({ kept }) => kept.filter(isSound).map(({ says }) => plain(says)).sort().join('\n');

/** The criterion that line `line` of a work item's text is of, counted from 1, by its sentence or by its `Kept:` line, or nothing. */
const criterionAt = (content, line) => criteriaIn(content).find((one) => one.criterion > 0 && !isStruck(one) && [one, ...one.kept].some(({ lines }) => lines.includes(Number(line))));

/** What a fix says behind `Kept:`, or null for one that gives no such line. */
const given = ({ fix }) => (/\bKept:([\s\S]*)$/.exec(String(fix || '')) || [null, null])[1];
/** Whether a finding is about the line: its fix gives one. */
const asksKept = (finding) => given(finding) !== null;

/** Whether the plan can answer a finding about the line: it names a criterion of the spec `content`, and a column that this one does not say already. */
function asksWell(content, finding) {
  const [criterion, asked] = [criterionAt(content, finding.line), columnsIn(given(finding))];
  if (!criterion || asked.length === 0) return false;
  const has = criterion.kept.filter(isSound).map(({ says }) => says);
  const names = has.flatMap(columnsIn).map(({ name }) => plain(name));
  return !(has.some((says) => plain(given(finding)).includes(plain(says))) && asked.every(({ name }) => names.includes(plain(name))));
}

/** Whether the criterion a finding named in the spec as it read `then` is answered in the one of `now`: it has another line that names a column, or is gone. Null where `then` has none there. */
function answers(then, now, line) {
  const before = criterionAt(then, line);
  if (!before) return null;
  const after = criteriaIn(now).filter((one) => !isStruck(one) && saying(one) === saying(before));
  return after.every((one) => keeping(one) !== '' && keeping(one) !== keeping(before));
}

// --- plan lint ---------------------------------------------------------------------------------------------------

const wordsOf = (name) => name.replace(/([\p{Ll}\p{N}])(?=\p{Lu})/gu, '$1_').split('_').filter(Boolean);
/** A name as another language spells it: `left_out` is `leftOut` too. */
const spelled = (name) => wordsOf(name).join('_?') || name;
/** The table as the code names one row of it, without what its schema puts in front: `shop_parcels` is `Parcel` there. */
const rowOf = (table) => (wordsOf(table).at(-1) || table).replace(/(?:ies|es|s)$/i, '');

/** Whether `text` names a table of the column, or a row of it. */
const namesTable = (text, { tables }) => tables.some((table) => new RegExp(rowOf(table), 'iu').test(text));
/** Whether `text` names the column, and its table. */
const names = (text, one) => new RegExp(`(?<![\\p{L}\\p{N}_])${spelled(one.column)}(?![\\p{L}\\p{N}_])`, 'iu').test(text) && namesTable(text, one);

/** Whether a file of the code, and no test, names both, the table by its path or in its text. */
function inCode(tree, one) {
  const column = ['-e', `(^|[^[:alnum:]_])${spelled(one.column)}([^[:alnum:]_]|$)`];
  const files = (...more) => lib.gitLines(tree, ['grep', '-l', '-I', '-i', '--all-match', '-E', ...column, ...more, '--', '.', ...OUTSIDE], { tolerate: true }).filter((file) => !isTestFile(file));
  return files().some((file) => namesTable(file, one)) || one.tables.some((table) => files('-e', rowOf(table)).length > 0);
}

/** A work item's text without its `Kept:` lines, which name a column and write none, and without the criteria that read this one by such a line. */
function besides(content, { name }) {
  const reads = ({ kept }) => kept.some(({ says }) => columnsIn(says).some((one) => one.name === name));
  const left = new Set(criteriaIn(content).flatMap((one) => [...(reads(one) ? one.lines : []), ...one.kept.flatMap(({ lines }) => lines)]));
  return content.replace(/\r\n?/g, '\n').split('\n').filter((line, index) => !left.has(index + 1)).join('\n');
}

/** The findings of plan lint on the lines of `items`, each `{ id, content }`, in a plan whose items read `all`. None for an intent of the old rules. */
function keptFindings(tree, intent, items, all) {
  if (!isNew(intent)) return [];
  return items.flatMap(({ id, content }) => keptIn(content).flatMap(({ criterion, says, problem }) => {
    const at = `${id}: the Kept: line of criterion ${criterion}`;
    if (problem) return [`${id}: a Kept: line ${problem}${criterion > 0 ? ` at criterion ${criterion}` : ''}: write it as Kept: <table>.<column> on a line of its own under its criterion, without a dash`];
    const columns = columnsIn(says);
    if (columns.length === 0) {
      return [`${at} names no stored column: write each one as <table>.<column>, also in a sum over stored rows, or drop the line and say in the criterion that the value is absent then, and what shows instead`];
    }
    return columns.filter((one) => !all.some((text) => names(besides(text, one), one)) && !inCode(tree, one)).map(({ name }) =>
      `${at} names ${name}, which no item of this intent writes and the code does not have: say it in the criterion that writes it, or name the column that keeps the value. ` +
      'Where none does and none should, the criterion says that the value is absent then, and what shows instead');
  }));
}

module.exports = { answers, asksKept, asksWell, columnsIn, keptAt, keptFindings, keptIn };
