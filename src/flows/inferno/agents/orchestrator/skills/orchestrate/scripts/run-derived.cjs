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
 * words as if it holds a typed copy (`readerLines`): a literal, or the first words of a table's rows, with half or more of the entries the criterion
 * names in code spans, or of the values of one of its facts (run-facts.cjs), which is where both get their lines. The keys of a map are a row of data as
 * often as a list, so they count for none. A copy written some other way is missed, so the line says what to look for. Where a review asks for an end to
 * such a set, the line is the decision that gives it one (run-review-decided.cjs).
 */

const fs = require('fs');

const lib = require('./run-lib.cjs');
const { criteriaWith, criterionAt, isStruck, saying } = require('./run-criterion-lines.cjs');
const { isNew } = require('./run-rules.cjs');

const FORM = 'Derived: `<command>`';
/** A name alone and a folder, which a line may show beside its command, and the one the form shows. */
const NAME = /^(?:[\p{L}_$][\p{L}\p{N}_$]*(?:\.[\p{L}_$][\p{L}\p{N}_$]*)*|<[^<>]*>|.*\/)$/u;
/** The commands a line gives, each in a code span. Beside one of several words a span of one word is a folder or a file. */
function commandsOf(says) {
  const spans = [...says.matchAll(/(`+)(.+?)\1/g)].map(([, , span]) => span.trim()).filter((span) => span && !NAME.test(span));
  const wide = spans.filter((span) => /\s/.test(span));
  return wide.length > 0 ? wide : spans;
}
/** Whether a command prints what somebody typed into it, and hands it to no other. */
function isTyped(command) {
  const bare = command.replace(/'[^']*'/g, "''").replace(/"[^"`$]*"/g, '""');
  return !/\$\(|`/.test(bare) && bare.split(/[|;]|&&/).filter((part) => part.trim()).every((part) => /^\s*(?:echo|printf)\b/.test(part));
}

const criteriaIn = (content) => criteriaWith(content, 'Derived', (text) => /^[\s*_]*`[^`]+`/.test(text));

/** A line of a criterion with its `command`, and the `problem` of one that gives none or that nothing reads. */
function checked({ says, problem }) {
  const [command = null, ...more] = problem ? [] : commandsOf(says);
  const none = command === null ? 'gives no command in a code span, where a name alone is none' : more.length > 0 ? 'gives more than one command, and each has a line of its own'
    : isTyped(command) ? 'types the set itself' : null;
  return { command, problem: problem || none, stands: problem === null };
}

/** The `Derived:` lines of a work item's text, each with the number and the `text` of its `criterion`. */
const derivedIn = (content) => criteriaIn(content).filter((one) => !isStruck(one)).flatMap(({ criterion, said, kept }) => kept.map((line) => ({ criterion, text: said.join(' '), ...checked(line) })));

/** The commands a work item's text derives its sets by, where a line that stands gives one. */
const derivedAt = (content) => derivedIn(content).filter(({ problem }) => !problem).map(({ command }) => command);

/** Whether the criterion on line `line` of the spec as it read `then` has a command in the one of `now` that it had not: a set that a command prints has an end. */
function derivesSince(then, now, line) {
  const before = criterionAt(criteriaIn(then), line);
  const sound = ({ kept }) => kept.map(checked).filter(({ problem }) => !problem).map(({ command }) => command);
  return Boolean(before) && criteriaIn(now).some((one) => !isStruck(one) && saying(one) === saying(before) && sound(one).some((command) => !sound(before).includes(command)));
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

/** A literal of one level, whatever brackets its language writes, a table of such rows, and a word in quotes, with what makes it the key of a map. */
const LITERAL = /[[({]([^[\](){}]{2,4000})[\])}]/g;
const TABLE = /[[({]((?:\s*[[({][^[\](){}]{1,400}[\])}](?:\s*,)?){2,200})\s*[\])}]/g;
const QUOTED = /(["'`])((?:(?!\1)[^\\\n]){1,80})\1(\s*(?::|=>))?/g;
/** A name as a criterion shows a member, a type or a column in a code span. */
const MEMBER = /^[\p{L}_$][\p{L}\p{N}_$-]*(?:\.[\p{L}_$][\p{L}\p{N}_$-]*)*$/u;
const lastOf = (name) => name.split('.').at(-1);

/** The sets a criterion names: the members its `text` shows in code spans, and the values of each of its `facts`. */
const setsOf = (text, facts) => [[...text.replace(/\(facts:[^()]*\)/gi, '').matchAll(/`([^`]+)`/g)].map((match) => match[1].trim()).filter((name) => MEMBER.test(name)), ...facts.map(({ values }) => values)]
  .map((entries) => [...new Set(entries)]).filter((entries) => entries.length > 1);

/** The lines of a test's `text`, counted from 1, that open a literal with half or more of the entries of one of `sets`, two at least. */
function copiesIn(text, sets) {
  // `order.total` and `total` are one member, whichever of the two writes the name in front, and so are two that end alike.
  const named = sets.map((entries) => [...new Set(entries.map(lastOf))]);
  const isCopy = (found) => named.some((members) => members.filter((one) => found.includes(one)).length >= Math.max(2, Math.ceil(members.length / 2)));
  const wordsIn = (part) => [...part.matchAll(QUOTED)].filter(([, , , key]) => !key).map(([, , word]) => lastOf(word));
  const firsts = (rows) => [...rows.matchAll(LITERAL)].flatMap(([, row]) => wordsIn(row).slice(0, 1));
  const at = [[LITERAL, wordsIn], [TABLE, firsts]].flatMap(([shape, read]) => [...text.matchAll(shape)].filter((match) => isCopy(read(match[1]))).map(({ index }) => index));
  return [...new Set(at.sort((a, b) => a - b).map((index) => text.slice(0, index).split('\n').length))];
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

module.exports = { builderLine, copiesIn, derivedAt, derivedFindings, derivedIn, derivedOf, derivesSince, readerLines, setsOf };
