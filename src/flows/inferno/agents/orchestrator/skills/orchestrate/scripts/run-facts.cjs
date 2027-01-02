'use strict';

/**
 * A criterion over facts that the code combines, and the table its test has to be. For an intent planned under the new rules (run-rules.cjs).
 *
 * Two facts the code branches on together, an order paid or not and where its parcel is, have as many cases as their values make pairs. Who picks
 * the columns of a test by hand leaves one out, and no reader sees which. So the criterion names its facts, each with every value it can have:
 *
 *   - [ ] The page says how an order stands (facts: paid = yes | no; parcel = packed | sent | lost)
 *
 * Its test builds the combinations from those sets as the code or the schema gives them, and is red on one without an expected outcome. The
 * builder is told so with the dispatch (`toBuilder`), plan lint holds the mark to its form (`factFindings`), and the contract reader gets the
 * combinations that no test names (`toReader`). That is read by the words: a combination is named where its values stand behind each other, in
 * the order of the mark, as in `yes + packed`, `['yes', 'packed']` or `{ paid: 'yes', parcel: 'packed' }`. A test may write its table some other
 * way, so the line leaves the verdict to the reader.
 *
 * A rule over the same facts that stands in several files comes back once per file, since a correction closes the sentence a finding names and
 * not the rule behind it. So where a finding came back and the findings name two such files or more, the rule gets one owner before its fix
 * (`ownerLines`), for the ladder and for the dispatch of the builder. A file combines the facts where it holds the name of each, or where a
 * finding on that criterion names it.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { findingsOf, inPlan } = require('./run-correction.cjs');
const { acceptanceCriteria, gateMark, proofMark } = require('./run-criterion-marks.cjs');
const { namedPaths } = require('./run-mutant-tests.cjs');
const { isStruck } = require('./run-review-cause.cjs');
const { isOpen, openRepeats } = require('./run-review-rounds.cjs');
const { itemFiles } = require('./run-review-span.cjs');
const { isNew } = require('./run-rules.cjs');
const { isTestFile } = require('./run-test-files.cjs');

const MARK = /\(facts:([^()]*)\)/gi;
/** A mark in a code span is a text the criterion shows. */
const QUOTED = /`\(facts:[^`]*`/gi;
const FORM = '(facts: <fact> = <value> | <value>; <fact> = <value> | <value>)';
/** The most combinations that are held against a test one by one, and the most a line names. */
const [HELD, NAMED] = [2000, 20];

const listed = (words, last = 'and') => (words.length > 1 ? `${words.slice(0, -1).join(', ')} ${last} ${words.at(-1)}` : words.join(''));
const twice = (words) => words.find((word, index) => words.findIndex((one) => one.toLowerCase() === word.toLowerCase()) !== index);

/** The facts one mark names, each `{ name, values }`, or under `problem` why it is none. */
function parsed(mark) {
  const facts = mark.split(';').map((entry) => entry.trim()).filter(Boolean).map((entry) => {
    const [, name, values] = /^([^=]*)=([\s\S]*)$/.exec(entry) || [null, entry, ''];
    return { name: name.trim(), values: values.split('|').map((value) => value.trim().replace(/^`(.*)`$/, '$1')).filter(Boolean) };
  });
  const short = facts.find(({ name, values }) => name === '' || values.length < 2);
  if (short) return { facts, problem: short.name === '' ? 'names no fact before an =' : `gives ${short.name} ${short.values.length === 1 ? 'one value' : 'no values'}, and a fact has two or more` };
  if (facts.length < 2) return { facts, problem: 'names fewer than two facts, which is no combination: leave the mark out' };
  const again = twice(facts.map(({ name }) => name));
  if (again) return { facts, problem: `names ${again} twice` };
  const same = facts.find(({ values }) => twice(values));
  return { facts, problem: same ? `gives ${same.name} the value ${twice(same.values)} twice` : null };
}

/** The criteria of a work item's text that hold a mark, each with its `criterion` number, its `text`, its `facts` and what is a `problem` of the mark. A struck one is none. */
function factsIn(content) {
  return acceptanceCriteria(content.replace(/\r\n?/g, '\n')).flatMap((text, index) => {
    const said = text.replace(QUOTED, '');
    if (!/\(facts:/i.test(said) || /^~~/.test(said)) return [];
    const marks = [...said.matchAll(MARK)];
    const read = marks.length === 1 ? parsed(marks[0][1]) : { facts: [], problem: marks.length > 1 ? 'stands twice' : 'does not end, or holds a bracket' };
    return [{ criterion: index + 1, text, ...read }];
  });
}

/** The same for an item as it stands on disk, whose marks can be read. None for an older intent. */
function marked(tree, intentId, item) {
  return isNew(item) ? factsIn(fs.readFileSync(lib.readItemSpec(tree, intentId, item.id).file, 'utf8')).filter(({ problem }) => !problem) : [];
}

/** The findings of plan lint on the marks of `item`, whose work item reads `text`. */
const factFindings = (intent, item, text) => (isNew(intent) ? factsIn(text) : []).filter(({ problem }) => problem)
  .map(({ criterion, problem }) => `${item.id}: the facts mark of criterion ${criterion} ${problem}: ${FORM}`);

// --- the combinations --------------------------------------------------------------------------------------------

const countOf = (facts) => facts.reduce((count, { values }) => count * values.length, 1);
const combined = (values) => values.join(' + ');
const combinations = (facts) => facts.reduce((rows, { values }) => rows.flatMap((row) => values.map((value) => [...row, value])), [[]]).map(combined);

const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
/** What stands between two values: marks and blanks, and the name of the next fact. */
const between = (name) => `[^\\p{L}\\p{N}]{1,40}(?:${escaped(name)}[^\\p{L}\\p{N}]{1,40})?`;

/** The combinations of `facts` that `text` names. The longest value is tried first, so `not sent` is never read as `sent`. */
function namedIn(text, facts) {
  const value = ({ values }) => `(?<![\\p{L}\\p{N}_])(${[...values].sort((a, b) => b.length - a.length).map(escaped).join('|')})(?![\\p{L}\\p{N}_])`;
  const row = new RegExp(facts.map((fact, index) => `${index > 0 ? between(fact.name) : ''}${value(fact)}`).join(''), 'giu');
  const asMarked = (found, { values }) => values.find((one) => one.toLowerCase() === found.replace(/\s+/g, ' ').toLowerCase());
  return new Set([...text.matchAll(row)].map((match) => combined(facts.map((fact, index) => asMarked(match[index + 1], fact)))));
}

/** The test files of the item at HEAD that hold the table of a criterion: the ones its `text` names, else every one the item owns. */
function testsOf(tree, context, text) {
  const all = lib.git(tree, ['ls-tree', '-r', '-z', '--name-only', '--full-tree', 'HEAD']).split('\0').filter((file) => file !== '' && !lib.inLedger(file) && isTestFile(file));
  const names = namedPaths(text.replace(/`/g, ' '));
  const named = all.filter((file) => names.has(file));
  return named.length > 0 ? named : all.filter((file) => lib.ownedBy(file, itemFiles(context), tree));
}

const bySet = (facts) => listed(facts.map(({ name, values }) => `${name} (${values.join(', ')})`), 'by');

/** What the contract reader gets of one criterion: what its test has to be, the combinations no test names, and its mutant. */
function readerLines(tree, context, { criterion, text, facts }) {
  const count = countOf(facts);
  const owesMutant = !gateMark(text) && !proofMark(text);
  const lines = [`  facts of criterion ${criterion}: ${bySet(facts)} make ${count} combinations. Hold each set to the code or the schema first. The test of this criterion builds the combinations from the whole ` +
    `sets and is red on one without an expected outcome: a list picked by hand is a finding, ground: check${owesMutant ? '. Your mutant for it takes one value out of one of these sets where the code gives it, and the test has to go red' : ''}`];
  if (count > HELD) return lines;
  const files = testsOf(tree, context, text);
  const named = new Set(files.flatMap((file) => [...namedIn(lib.git(tree, ['show', `HEAD:${file}`], { tolerate: true }) || '', facts)]));
  const open = combinations(facts).filter((one) => !named.has(one));
  if (open.length === 0) return lines;
  const where = files.length > 0 ? listed(files.slice(0, 5)) : 'no test file of the item';
  return [...lines, `  not named for criterion ${criterion}: ${files.length === 0 ? `${where} names a combination` : `${where} ${files.length > 1 ? 'name' : 'names'} ${named.size} of the ${count}, and not ` +
    `${listed(open.slice(0, NAMED))}${open.length > NAMED ? ` and ${open.length - NAMED} more` : ''}`}. Each is a finding, ground: check, unless the test builds it and holds an outcome for it`];
}

/** The lines the contract reader gets, of a cut lens the reader that has the criterion among `only`. */
const toReader = (tree, context, only = null) => marked(tree, context.intent.id, context.item)
  .filter(({ criterion }) => !only || only.includes(criterion)).flatMap((one) => readerLines(tree, context, one));

// --- one owner ---------------------------------------------------------------------------------------------------

/** A text as a name is looked for in it: its letters and digits alone, so that `paid` is found in `isPaid` and `order paid` in `order_paid`. */
const bare = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** The number a finding's criterion opens with, or NaN for one that names none. */
const numberOf = ({ criterion }) => Number((/^(?:AC)?(\d+)\b/i.exec(String(criterion || '')) || [])[1]);

/** The facts whose rule stands in several files and came back, each with the `files` the findings on record name, or none. */
function spread(tree, intentId, item) {
  const open = item.review === 'fix' && item.review_commit ? marked(tree, intentId, item) : [];
  const back = open.length > 0 ? openRepeats(tree, intentId, item.id) : [];
  if (back.length === 0) return [];
  const findings = findingsOf(tree, intentId, item.id).filter((finding) => !inPlan(finding.file) && !isStruck(item, finding))
    .map((finding) => ({ file: path.posix.normalize(String(finding.file)), criterion: numberOf(finding), came: isOpen(back, finding) })).filter(({ file }) => !isTestFile(file));
  if (!findings.some(({ came }) => came)) return [];
  const texts = new Map([...new Set(findings.map(({ file }) => file))].map((file) => [file, bare(lib.git(tree, ['show', `HEAD:${file}`], { tolerate: true }) || '')]));
  return open.map(({ criterion, facts }) => ({
    criterion, facts,
    files: [...texts].filter(([file, text]) => facts.every(({ name }) => text.includes(bare(name))) || findings.some((finding) => finding.file === file && finding.criterion === criterion)).map(([file]) => file),
  })).filter(({ files }) => files.length > 1);
}

/** What the ladder and the dispatch of its next builder say of a rule that came back in several files. */
const ownerLines = (tree, intentId, item) => spread(tree, intentId, item).map(({ criterion, facts, files }) =>
  `the correction of ${item.id} gives the rule of criterion ${criterion} one owner first: ${listed(files)} each combine ${listed(facts.map(({ name }) => name))}, and a finding on that came back. ` +
  'Move the rule to one place, and let every file that combines these facts read it there, also one no finding names. Then fix it in that place, and nowhere else');

/** What the builder of `items` gets with its dispatch: the table each criterion over facts needs, and the owner a rule gets first. */
function toBuilder(tree, intent, items) {
  const lines = intent.items.filter((item) => items.includes(item.id)).flatMap((item) => [
    ...ownerLines(tree, intent.id, item),
    ...marked(tree, intent.id, item).map(({ criterion, facts }) => `criterion ${criterion} of ${item.id} is over ${bySet(facts)}, ${countOf(facts)} combinations. Its test builds them from the whole set of each fact, ` +
      `as the code or the schema gives it, and never from a list picked by hand. It names each as ${facts.map(({ name }) => `<${name}>`).join(' + ')} beside its expected outcome, and is red on a combination without an outcome and on an outcome without a combination`),
  ]);
  return lines.length > 0 ? ['paste this into the dispatch:', ...lines] : [];
}

module.exports = { factFindings, factsIn, namedIn, ownerLines, toBuilder, toReader };
