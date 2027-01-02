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
 * is named and never filled is the cross-check's to see.
 */

const lib = require('./run-lib.cjs');
const { criteriaLines, criterionOn } = require('./run-criterion-marks.cjs');
const { isNew } = require('./run-rules.cjs');
const { isTestFile } = require('./run-test-files.cjs');
const { OUTSIDE } = require('./run-writes.cjs');

/** What opens the line, whatever marks it as bold or as code. */
const OPENS = /^[\s*_`]*Kept:[*_`]*\s*(.*)$/;
const NAME = '[\\p{L}_][\\p{L}\\p{N}_]*';
/** `<table>.<column>`, with a schema in front or not. A path, a line of a file and a call are none. */
const COLUMN = new RegExp(`(?<![\\p{L}\\p{N}_./-])(?:${NAME}\\.)*([\\p{L}_][\\p{L}\\p{N}_]+)\\.(${NAME})(?![\\p{L}\\p{N}_/(-]|\\.[\\p{L}\\p{N}_]|:\\d)`, 'gu');
const ASKED = 'the line Kept: <table>.<column>, or the sum over stored rows that gives the value,';

/** The columns a text names, each `{ table, column }`. */
const columnsIn = (text) => [...text.replace(/["'`[\]]/g, '').matchAll(COLUMN)].map(([, table, column]) => ({ table, column }));

/** Whether the line stands in the sentence of a criterion, where nothing reads it. A text the criterion shows stands in a code span, and there it is the line only with a column behind it. */
const isBehind = (item) => /\bKept:/.test(item.replace(/`[^`]*`/g, '``')) || columnsIn((/\bKept:[\s*_`]*(\S+)/.exec(item) || ['', ''])[1]).length > 0;

/** The `Kept:` lines of a work item's text, each with the number and the `text` of its `criterion`, what it `says`, and the `problem` of one that stands where nothing reads it. A struck criterion keeps nothing. */
function keptIn(content) {
  let [criterion, text] = [0, ''];
  return criteriaLines(content.replace(/\r\n?/g, '\n')).flatMap((line) => {
    const item = criterionOn(line);
    const own = OPENS.exec(item === null ? line : item);
    if (item === null) {
      if (!own || text.startsWith('~~')) return [];
      return [{ criterion, text, says: own[1], problem: criterion === 0 ? 'stands above every criterion' : null }];
    }
    [criterion, text] = [criterion + 1, item];
    const behind = !own && !item.startsWith('~~') && isBehind(item);
    return own || behind ? [{ criterion, text, says: own ? own[1] : '', problem: own ? 'is read as a criterion of its own' : 'stands in the sentence, where nothing reads it,' }] : [];
  });
}

/** The text of the criterion on line `line` of a work item's text, counted from 1, where it has no `Kept:` line; else null. */
function unkeptAt(content, line) {
  const text = criterionOn(content.replace(/\r\n?/g, '\n').split('\n')[Number(line) - 1] || '');
  const listed = text !== null && criteriaLines(content.replace(/\r\n?/g, '\n')).some((one) => criterionOn(one) === text);
  return listed && !keeps(content, text) ? text : null;
}

/** Whether the criterion that reads `text` has its line. */
const keeps = (content, text) => keptIn(content).some((one) => one.problem === null && one.text === text);

/** Whether a finding is about a missing line: its fix gives the line. */
const asksKept = ({ fix }) => /\bKept:/.test(String(fix || ''));

// --- plan lint ---------------------------------------------------------------------------------------------------

const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A name as another language spells it: `left_out` is `leftOut` too. */
const spelled = (name) => name.replace(/([\p{Ll}\p{N}])(?=\p{Lu})/gu, '$1_').split('_').filter(Boolean).map(escaped).join('_?') || escaped(name);
/** The table as one row of it is named too: `parcels` is `Parcel` in the code. */
const rowOf = (table) => spelled(table).replace(/(?:ies|es|s)$/i, '');

/** Whether `text` names the column, and its table or a row of it. */
const names = (text, { table, column }) => new RegExp(`(?<![\\p{L}\\p{N}_])${spelled(column)}(?![\\p{L}\\p{N}_])`, 'iu').test(text) && new RegExp(rowOf(table), 'iu').test(text);

/** Whether a file of the code, and no test, names both. */
const inCode = (tree, { table, column }) => lib.gitLines(tree, ['grep', '-l', '-I', '-i', '--all-match', '-E', '-e', `(^|[^[:alnum:]_])${spelled(column)}([^[:alnum:]_]|$)`,
  '-e', rowOf(table), '--', '.', ...OUTSIDE], { tolerate: true }).some((file) => !isTestFile(file));

/** A work item's text without its `Kept:` lines, which name a column and write none. */
const unkept = (content) => content.split('\n').filter((line) => !OPENS.test(line)).join('\n');

/** The findings of plan lint on the lines of `items`, each `{ id, content }`, in a plan whose items read `all`. None for an intent of the old rules. */
function keptFindings(tree, intent, items, all) {
  if (!isNew(intent)) return [];
  const texts = all.map(unkept);
  return items.flatMap(({ id, content }) => keptIn(content).flatMap(({ criterion, says, problem }) => {
    const at = `${id}: the Kept: line of criterion ${criterion}`;
    if (problem) return [`${id}: a Kept: line ${problem}${criterion > 0 ? ` at criterion ${criterion}` : ''}: write it on a line of its own under its criterion, without a dash`];
    const columns = columnsIn(says);
    if (columns.length === 0) return [`${at} names no stored column: write ${ASKED} or drop it and say in the criterion that the value is absent then, and what shows instead`];
    return columns.filter((one) => !texts.some((text) => names(text, one)) && !inCode(tree, one)).map(({ table, column }) =>
      `${at} names ${table}.${column}, which no item of this intent writes and the code does not have: say it in a criterion of the item that writes it, or name the column that keeps the value. ` +
      'Where none does and none should, the criterion says that the value is absent then, and what shows instead');
  }));
}

module.exports = { asksKept, columnsIn, keeps, keptFindings, keptIn, unkeptAt };
