'use strict';

/**
 * A criterion over facts that the code combines, and the table its test has to be. For an intent planned under the new rules (run-rules.cjs).
 *
 * Two facts the code branches on together, an order paid or not and where its parcel is, have as many cases as their values make pairs. Who picks
 * the columns of a test by hand leaves one out, and no reader sees which. So the criterion names its facts, each with every value it can have:
 *
 *   - [ ] The page says how an order stands (facts: order.paid = yes | no | failed; parcel.status = packed | sent | absent)
 *
 * The facts are the inputs the code reads, a stored column, a file or a call, with the absent and the failed value of each, and never the ones
 * a finding named: a table that is whole over those still misses the input nobody thought of. So its test builds the combinations from those
 * sets as the code or the schema gives them, is red on one without an expected outcome, and records what the code reads, red on an input the
 * sets do not hold (facts-table-example.cjs). The builder is told so with the dispatch (`toBuilder`), plan lint holds the mark to its form
 * (`factFindings`), and the contract reader gets the combinations that no test names (`toReader`), and each guard of the item that lists what
 * may not be read or shown (run-open-guards.cjs). That is read by the words: a combination is named where its values stand behind each other, in
 * the order of the mark, as in `yes + packed`, `['yes', 'packed']` or `{ paid: 'yes', parcel: 'packed' }`. A test may write its table some other
 * way, so the line leaves the verdict to the reader. A second review takes no finding outside its range and no mutant but on a line of it, so its reader gets
 * the lines only where the range holds the table or the spec.
 *
 * A rule over the same facts that stands in several files comes back once per file, since a correction closes the sentence a finding names and
 * not the rule behind it. So where a finding came back and the findings name two such files or more, the rule gets one owner before its fix
 * (`ownerLines`), for the ladder and for the dispatch of the builder. A file combines the facts where it holds the name of each as words of
 * its own, of `order.paid` the column alone, or where a finding on that criterion names it.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { grantCall } = require('./run-call.cjs');
const { findingsOf, inPlan } = require('./run-correction.cjs');
const derived = require('./run-derived.cjs');
const { FACTS_MARK, acceptanceCriteria, gateMark, proofMark, unfacted } = require('./run-criterion-marks.cjs');
const { namedPaths } = require('./run-mutant-tests.cjs');
const { openGuards } = require('./run-open-guards.cjs');
const { isStruck } = require('./run-review-cause.cjs');
const { isOpen, openRepeats } = require('./run-review-rounds.cjs');
const { isNew } = require('./run-rules.cjs');
const { isTestFile } = require('./run-test-files.cjs');

/** A mark in a code span is a text the criterion shows. */
const QUOTED = /`\(facts:[^`]*`/gi;
/** What was meant as a mark and is none, so that it is named instead of passed over. */
const NEAR = /\(\s*facts?\b[^()]*=/i;
const FORM = '(facts: <fact> = <value> | <value>; <fact> = <value> | <value>)';
/** The test such a criterion owes, written out once for a builder to follow in the host's own language. */
const EXAMPLE = path.join(__dirname, 'facts-table-example.cjs');
/** The most combinations that are held against a test one by one, and the most combinations and files a line names. */
const [HELD, NAMED, FILES] = [2000, 20, 5];

const listed = (words, last = 'and') => (words.length > 1 ? `${words.slice(0, -1).join(', ')} ${last} ${words.at(-1)}` : words.join(''));
const shown = (words, most) => (words.length > most ? `${words.slice(0, most).join(', ')} and ${words.length - most} more` : listed(words));
const twice = (words) => words.find((word, index) => words.findIndex((one) => one.toLowerCase() === word.toLowerCase()) !== index);
/** A name or a value as the mark means it: without the marks of a text or a code span around it. */
const plain = (text) => text.trim().replace(/\s+/g, ' ').replace(/^([`'"])(.*)\1$/, '$2').trim();
/** The column of `<table>.<column>`, as code that took it out of its table names it. */
const columnOf = (name) => name.split('.').at(-1).trim() || name;

/** The facts one mark names, each `{ name, values }`, or under `problem` why it is none. */
function parsed(mark) {
  const facts = mark.split(';').map((entry) => entry.trim()).filter(Boolean).map((entry) => {
    const [, name, values] = /^([^=]*)=([\s\S]*)$/.exec(entry) || [null, entry, ''];
    return { name: plain(name), values: values.split('|').map(plain).filter(Boolean) };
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
    if (!(/\(facts:/i.test(said) || NEAR.test(said)) || text.startsWith('~~')) return [];
    const marks = [...said.matchAll(FACTS_MARK)];
    const none = /\(facts:/i.test(said) ? 'does not end, or holds a bracket' : 'is spelled another way, and nothing reads it';
    const read = marks.length === 1 ? parsed(marks[0][1]) : { facts: [], problem: marks.length > 1 ? 'stands twice' : none };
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

/** The criteria of `item` as plan lint reads them for what proves them: a value in the mark is no test, no command and no list. */
const withoutFacts = (item, criteria) => (isNew(item) ? criteria.map(unfacted) : criteria);

// --- the combinations --------------------------------------------------------------------------------------------

const countOf = (facts) => facts.reduce((count, { values }) => count * values.length, 1);
const sayCount = (count) => (count > HELD ? `more than ${HELD}` : String(count));
const combined = (values) => values.join(' + ');
const combinations = (facts) => facts.reduce((rows, { values }) => rows.flatMap((row) => values.map((value) => [...row, value])), [[]]).map(combined);

const escaped = (text, blank = '\\s+') => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, blank);
/** What stands between two values of one row: marks and blanks that end no row of an array, an object or a table, and the name of the next fact. */
const IN_ROW = '(?:(?!\\|[ \\t]*\\r?\\n)[^\\p{L}\\p{N}\\])}]){1,40}';
const loose = (name) => name.split(/[\s.]+/).filter(Boolean).map((word) => escaped(word)).join('[\\s._-]*');
const inRow = (name) => `${IN_ROW}(?:(?:${loose(name)}|${loose(columnOf(name))})${IN_ROW})?`;
/** The same for a combination as the builder is asked to write it. */
const PLUS = '\\s*\\+\\s*';

/** The combinations of `facts` that `text` names. The longest value is tried first, so `not sent` is never read as `sent`. A line with one written `a + b` writes each so, and its outcomes are never read as the next row. */
function namedIn(text, facts) {
  const value = ({ values }) => `(?<![\\p{L}\\p{N}_])(${[...values].sort((a, b) => b.length - a.length).map((one) => escaped(one)).join('|')})(?![\\p{L}\\p{N}_])`;
  const pattern = (gap, flags) => new RegExp(facts.map((fact, index) => `${index > 0 ? gap(fact.name) : ''}${value(fact)}`).join(''), flags);
  const asMarked = (found, { values }) => values.find((one) => one.toLowerCase() === found.replace(/\s+/g, ' ').toLowerCase());
  const written = pattern(() => PLUS, 'iu');
  const rest = text.split('\n').map((line) => (written.test(line) ? ']' : line)).join('\n');
  return new Set([...text.matchAll(pattern(() => PLUS, 'giu')), ...rest.matchAll(pattern(inRow, 'giu'))].map((match) => combined(facts.map((fact, index) => asMarked(match[index + 1], fact)))));
}

/** The files that hold the table of a criterion at HEAD: the tests its `text` names, else every test the item `changed`, else what it names whatever its ending. */
function testsOf(held, changed, text) {
  const names = namedPaths(unfacted(text).replace(/`/g, ' '));
  const named = held().filter((file) => names.has(file) && !lib.inLedger(file));
  const tests = named.filter(isTestFile);
  if (tests.length > 0) return tests;
  const own = changed().filter((file) => isTestFile(file) && held().includes(file));
  return own.length > 0 ? own : named;
}

const bySet = (facts) => listed(facts.map(({ name, values }) => `${name} (${values.join(', ')})`), 'by');
/** `read` once, and then as it was. */
const once = (read) => {
  let kept;
  return () => (kept === undefined ? (kept = read()) : kept);
};

/** The line on the combinations of a criterion that none of `files` names, `read` giving the text of one, or none. */
function notNamed({ criterion, facts }, files, read, range) {
  const count = countOf(facts);
  if (count > HELD) return [`  not held for criterion ${criterion}: its combinations are too many to name here. See yourself that its test builds them all`];
  const named = new Set(files.flatMap((file) => [...namedIn(read(file), facts)]));
  const open = combinations(facts).filter((one) => !named.has(one));
  if (open.length === 0) return [];
  const verdict = `${range ? ', on a file of this range' : ''}, ground: check, unless the test builds ${files.length > 0 ? 'it and holds an outcome for it' : 'them all'}`;
  if (files.length === 0) return [`  not named for criterion ${criterion}: no test of the item was found that names a combination. That is a finding${verdict}`];
  return [`  not named for criterion ${criterion}: ${shown(files, FILES)} ${files.length > 1 ? 'name' : 'names'} ${named.size} of the ${count}, and not ${shown(open, NAMED)}. Each is a finding${verdict}`];
}

/** The mutant a criterion over facts asks for, or none where a gate or a proof stands for it. A later review, with a `range`, holds none but on a line of it. */
function mutantOf({ text }, range) {
  if (gateMark(text) || proofMark(text)) return '';
  const takes = range ? 'Where this range changes a line that gives one of these sets, your mutant takes a value out of it there' : 'Your mutant for it takes one value out of one of these sets where the code gives it';
  return `. ${takes}, and the test has to go red`;
}

/** What a later review gets whose range holds code of the item and not the table: its record takes a finding on a line that range changed. */
const changedLine = (one, range) => `  facts of criterion ${one.criterion}: ${bySet(one.facts)} are the inputs the code reads for it. ` +
  `A line this range changes that reads another input for it, or gives one of these a value its set lacks, is a finding, ground: check${mutantOf(one, range)}`;

/** What the contract reader gets of one criterion: what its test has to be, and its mutant. */
function setsLine(one, range) {
  const { criterion, facts } = one;
  return `  facts of criterion ${criterion}: ${bySet(facts)} make ${sayCount(countOf(facts))} combinations. Hold the sets to the code and the schema first: they are the inputs the code reads, each stored ` +
    'column, file or call, and a finding is an input they lack, a value one lacks, the absent and the failed one of a read among them, and a fact two sources answer where no sentence of the plan says which wins. ' +
    'The test of this criterion builds the combinations from the whole sets, is red on one without an expected outcome, and records what the code reads on the real store, red on an input outside the sets: ' +
    `a list picked by hand and a read it does not see are findings, ground: check${mutantOf(one, range)}`;
}

/** The line on the guards in `files` that read as a list of what may not be read or shown, or none. They are found by their words, so the reader judges each. */
function guardLines(files, read) {
  const at = files.flatMap((file) => openGuards(read(file)).map((line) => `${file}:${line}`));
  return at.length === 0 ? [] : [`  not closed: ${shown(at, FILES)} ${at.length > 1 ? 'look' : 'looks'} by the words like a list of what the code may not read or show. Judge each: such a list never ends, so a guard names what may and is red on anything else. ` +
    'One that is such a list is a finding, ground: check'];
}

/**
 * The lines the contract reader gets, of a cut lens the reader that has the criterion among `only` and the files of `share`. `changed` gives the
 * files the item changed, and `range` the files of a later review, null for a first one: its record takes no finding outside them, so what
 * the table lacks is said only where they hold the table. The sets it derives by a command (run-derived.cjs) come behind them.
 */
function toReader(tree, context, { only = null, share = null, range = null, changed }) {
  const held = once(() => lib.git(tree, ['ls-tree', '-r', '-z', '--name-only', '--full-tree', 'HEAD']).split('\0').filter(Boolean));
  const [own, texts] = [once(changed), new Map()];
  const read = (file) => {
    if (!texts.has(file)) texts.set(file, lib.git(tree, ['show', `HEAD:${file}`], { tolerate: true }) || '');
    return texts.get(file);
  };
  const [all, sets] = [marked(tree, context.intent.id, context.item), derived.derivedOf(tree, context.intent.id, context.item)];
  if (all.length + sets.length === 0) return [];
  const inside = (file, files) => !files || lib.ownedBy(file, files, tree);
  const mine = own().filter((file) => inside(file, share) && inside(file, range));
  const code = own().some((file) => inside(file, range) && !isTestFile(file) && !lib.inLedger(file));
  const asked = ({ criterion }) => !only || only.includes(criterion);
  return [...all.filter(asked).flatMap((one) => {
    const files = testsOf(held, own, one.text);
    if (range && !files.some((file) => inside(file, range))) return code ? [changedLine(one, range)] : [];
    return [setsLine(one, range), ...notNamed(one, files, read, range)];
  }), ...(all.length > 0 ? guardLines(mine, read) : []), ...sets.filter(asked).flatMap((one) => {
    const files = testsOf(held, own, one.text);
    const ofIt = all.filter(({ criterion }) => criterion === one.criterion).flatMap(({ facts }) => facts);
    return range && !files.some((file) => inside(file, range)) ? [] : derived.readerLines(one, ofIt, files, read, range !== null);
  })];
}

// --- one owner ---------------------------------------------------------------------------------------------------

/** The words of a text or a name, each between blanks, so that `paid` is found in `isPaid`, `order paid` in `order_paid` and `orderPaid`, and `role` never in `controlled`. */
const wordsOf = (text) => ` ${text.replace(/([\p{Ll}\p{N}])(?=\p{Lu})|(\p{Lu})(?=\p{Lu}\p{Ll})/gu, '$1$2 ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().toLowerCase()} `;
/** The words of `file` at HEAD, or null for a folder and for one HEAD does not hold. */
const wordsAt = (tree, file) => (lib.git(tree, ['cat-file', '-t', `HEAD:${file}`], { tolerate: true }) === 'blob' ? wordsOf(lib.git(tree, ['show', `HEAD:${file}`])) : null);

/** The number a finding's criterion opens with, or null for one that names none. */
const numberOf = ({ criterion }) => Number((/^(?:AC)?(\d+)\b/i.exec(String(criterion || '')) || [])[1]) || null;

/** The facts whose rule stands in several files and came back, each with the `files` the findings on record name, or none. */
function spread(tree, intentId, item) {
  const open = item.review === 'fix' && item.review_commit ? marked(tree, intentId, item) : [];
  const back = open.length > 0 ? openRepeats(tree, intentId, item.id) : [];
  if (back.length === 0) return [];
  const findings = findingsOf(tree, intentId, item.id).filter((finding) => !inPlan(finding.file) && !isStruck(item, finding))
    .map((finding) => ({ file: path.posix.normalize(String(finding.file)), on: numberOf(finding), came: isOpen(back, finding) })).filter(({ file }) => !isTestFile(file));
  const words = new Map([...new Set(findings.map(({ file }) => file))].map((file) => [file, wordsAt(tree, file)]).filter(([, text]) => text !== null));
  return open.map(({ criterion, facts }) => {
    // Two columns of one name, as `order.id` and `parcel.id`, say nothing without their tables.
    const apart = !twice(facts.map(({ name }) => columnOf(name)));
    const files = [...words].filter(([file, text]) => facts.every(({ name }) => text.includes(wordsOf(apart ? columnOf(name) : name))) || findings.some((one) => one.file === file && one.on === criterion)).map(([file]) => file);
    return { criterion, facts, files, back: findings.some(({ file, on, came }) => came && files.includes(file) && (on === null || on === criterion)) };
  }).filter((one) => one.back && one.files.length > 1);
}

/** What the ladder and the dispatch of its next builder say of a rule that came back in several files. */
const ownerLine = (item, { criterion, facts, files }) =>
  `the correction of ${item.id} gives the rule of criterion ${criterion} one owner first: ${listed(files)} each name ${listed(facts.map(({ name }) => name))}, and a finding on that came back. ` +
  'Where they decide over these facts, move the rule to one place, and let every file that combines these facts read it there, also one no finding names: the hand-back names each of those the item does not own. Then fix it in that place, and nowhere else';
const ownerLines = (tree, intentId, item) => spread(tree, intentId, item).map((one) => ownerLine(item, one));

/** What the builder of `items` gets with `record`, its dispatch: the table each criterion over facts needs, and the owner a rule gets first, with the call that grants it a file of that rule. */
function toBuilder(tree, intent, items, record) {
  const own = intent.items.filter((item) => items.includes(item.id));
  const rules = own.flatMap((item) => spread(tree, intent.id, item).map((one) => ({ item, ...one })));
  const lines = [
    ...rules.map((one) => ownerLine(one.item, one)),
    ...own.flatMap((item) => marked(tree, intent.id, item).map(({ criterion, facts }) => `criterion ${criterion} of ${item.id} is over ${bySet(facts)}, ${sayCount(countOf(facts))} combinations. ` +
      'These are the inputs the code reads, each stored column, file or call with its absent and its failed value, and never only the ones a finding names: one that is missing here goes into the notes of the hand-back. ' +
      'Its test builds the combinations from the whole set of each, as the code or the schema gives it, and never from a list picked by hand. ' +
      `It names each as ${facts.map(({ name }) => `<${name}>`).join(' + ')} beside its expected outcome, and is red on a combination without an outcome and on an outcome without a combination. ` +
      'It runs on the real store with every read recorded, and is red on a read of anything else, which it names. ' +
      'A read fails there by a real cause, as a dropped table, a closed handle, a file that is gone or, for one column alone, a column a migration has not added yet, and never by a double of the store')),
  ];
  if (lines.length > rules.length) lines.push(`the shape of such a test, to write in the language of this repo: ${EXAMPLE}`);
  lines.push(...own.flatMap((item) => derived.derivedOf(tree, intent.id, item).map((one) => derived.builderLine(item, one))));
  const loose = [...new Set(rules.flatMap(({ files }) => files))].filter((file) => !lib.ownedBy(file, record.assignment.ownership.editable, tree));
  return lines.length === 0 ? [] : ['paste this into the dispatch:', ...lines,
    ...(loose.length > 0 ? [`${listed(loose)} ${loose.length > 1 ? 'are' : 'is'} not its own: grant each that has to change, ${grantCall(tree, record.dispatchId, '<file>')}`] : [])];
}

module.exports = { factFindings, factsIn, namedIn, ownerLines, toBuilder, toReader, withoutFacts };
