'use strict';

/**
 * A closed set that mirrors the code or the schema, and the command that derives it. For an intent planned under the new rules (run-rules.cjs).
 *
 * The types a value may hold, the columns a page may read, the members behind a name: typed by hand into a criterion and again into its test, such
 * a set holds what its writer saw, and every reader finds the next member. So under that criterion stands the command that prints the set:
 *
 *   - [ ] The page reads `total`, `paid` and `parcel` of an order and nothing else (`test/page.test.ts` :: reads nothing else)
 *     Derived: `npx tsx tools/members.ts Order`
 *
 * Its test derives the set the same way whenever it runs, so a member that is added later joins by itself. A set that is a decision, such as what
 * may come out under Allowed of a closed form, stays typed, each entry with its source, and has no such line.
 *
 * Which of the two a set is only a reader sees, so the cross-check is asked for a mirror without its line (run-scan-plan.cjs). Plan lint holds the
 * line to its form (`derivedFindings`). The builder is told what its test owes (`builderLine`), and the contract reader where a test looks by its
 * words as if it holds a typed copy (`readerLines`): a literal with half or more of the entries the criterion names in code spans, or of the values
 * of one of its facts (run-facts.cjs), which is where both get their lines. A copy written some other way is missed, so the line says what to look for.
 */

const fs = require('fs');

const lib = require('./run-lib.cjs');
const { criteriaWith, isStruck } = require('./run-criterion-lines.cjs');
const { isNew } = require('./run-rules.cjs');

const FORM = 'Derived: `<command>`';
/** The command a line gives, in its code span, or null. */
const commandOf = (says) => ((/(`+)(.+?)\1/.exec(says) || [])[2] || '').trim() || null;
/** A command that prints what somebody typed into it, and the one the form shows. */
const TYPES = /^(?:echo|printf)\b/;
const isShape = (command) => /^<[^<>]*>$/.test(command);

/** The `Derived:` lines of a work item's text, each with the number and the `text` of its `criterion`, its `command` and the `problem` of one that gives none or that nothing reads. */
function derivedIn(content) {
  const gives = (text) => /^[\s*_]*`[^`]+`/.test(text);
  return criteriaWith(content, 'Derived', gives).filter((one) => !isStruck(one)).flatMap(({ criterion, said, kept }) => kept.map(({ says, problem }) => {
    const command = problem ? null : commandOf(says);
    const none = command === null || isShape(command) ? 'gives no command in a code span' : TYPES.test(command) ? 'types the set itself' : null;
    return { criterion, text: said.join(' '), command, problem: problem || none, stands: problem === null };
  }));
}

/** The findings of plan lint on the lines of `item`, whose work item reads `text`. None for an intent of the old rules. */
const derivedFindings = (intent, item, text) => (isNew(intent) ? derivedIn(text) : []).filter(({ problem }) => problem).map(({ criterion, problem, stands }) => (stands
  ? `${item.id}: the Derived: line of criterion ${criterion} ${problem}: write ${FORM}, the one that prints the set from the code or the schema of this tree, or drop the line where the set is a decision, and give each entry its source`
  : `${item.id}: a Derived: line ${problem}${criterion > 0 ? ` at criterion ${criterion}` : ''}: write it as ${FORM} on a line of its own under its criterion, without a dash`));

/** The sets an item derives, as its spec stands on disk. None for an older intent. */
const derivedOf = (tree, intentId, item) => (isNew(item) ? derivedIn(fs.readFileSync(lib.readItemSpec(tree, intentId, item.id).file, 'utf8')).filter(({ problem }) => !problem) : []);

/** What the builder of `item` is told of one such set. */
const builderLine = (item, { criterion, command }) =>
  `criterion ${criterion} of ${item.id} is over a set that mirrors the code: \`${command}\` prints it. Its test derives the set the same way each time it runs, down to the members behind each name, and holds no typed copy of it or of a part, ` +
  'so that a member added later joins by itself. Where that command does not run here or stops short of a member, say so in the notes of the hand-back';

// --- a typed copy ------------------------------------------------------------------------------------------------

/** A literal of one level, whatever brackets its language writes, and a word in quotes. */
const LITERAL = /[[({]([^[\](){}]{2,4000})[\])}]/g;
const QUOTED = /(["'`])((?:(?!\1)[^\\\n]){1,80})\1/g;
/** A name as a criterion shows a member, a type or a column in a code span. */
const MEMBER = /^[\p{L}_$][\p{L}\p{N}_$-]*(?:\.[\p{L}_$][\p{L}\p{N}_$-]*)*$/u;
const lastOf = (name) => name.split('.').at(-1);

/** The sets a criterion names: the members its `text` shows in code spans, and the values of each of its `facts`. */
const setsOf = (text, facts) => [[...text.replace(/\(facts:[^()]*\)/gi, '').matchAll(/`([^`]+)`/g)].map((match) => match[1].trim()).filter((name) => MEMBER.test(name)), ...facts.map(({ values }) => values)]
  .map((entries) => [...new Set(entries)]).filter((entries) => entries.length > 1);

/** The lines of a test's `text`, counted from 1, that open a literal with half or more of the entries of one of `sets`, two at least. */
function copiesIn(text, sets) {
  return [...text.matchAll(LITERAL)].flatMap((match) => {
    // `order.total` and `total` are one member, whichever of the two writes the name in front.
    const words = new Set([...match[1].matchAll(QUOTED)].map(([, , word]) => lastOf(word)));
    const holds = (entries) => entries.filter((one) => words.has(lastOf(one))).length >= Math.max(2, Math.ceil(entries.length / 2));
    return sets.some(holds) ? [text.slice(0, match.index).split('\n').length] : [];
  });
}

/** What the contract reader gets of one such set, whose test stands in `files`, `read` giving the text of one. `range` says that it reads a correction. */
function readerLines({ criterion, text, command }, facts, files, read, range) {
  const sets = setsOf(text, facts);
  const at = [...new Set(files.flatMap((file) => copiesIn(read(file), sets).map((line) => `${file}:${line}`)))];
  return [
    `  set of criterion ${criterion}: it mirrors the code, and \`${command}\` prints it. Its test derives the set the same way each time it runs. One that holds a typed copy of the set or of a part of it, ` +
      `or derives it some other way that stops short of a member, is a finding${range ? ' on a line of this range' : ''}, ground: check`,
    ...(at.length === 0 ? [] : [`  typed: ${at.slice(0, 5).join(', ')}${at.length > 5 ? ` and ${at.length - 5} more` : ''} ${at.length > 1 ? 'look' : 'looks'} by the words like a typed copy of that set. ` +
      'Judge each: what the test expects of an entry is none, a list it holds the code to is one']),
  ];
}

module.exports = { builderLine, copiesIn, derivedFindings, derivedIn, derivedOf, readerLines, setsOf };
