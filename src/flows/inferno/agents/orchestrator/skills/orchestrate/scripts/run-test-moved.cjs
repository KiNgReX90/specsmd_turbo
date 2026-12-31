'use strict';

/**
 * Whether what stands under a skip may be a step that a test lost where a name in it has another value there (run-test-under.cjs): a line that went into a
 * function which is handed something else, one with other names, and a call by a name of which no value shows.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { SURE } = require('./run-test-behind.cjs');
const { LITERAL, tokensOf } = require('./run-test-followed.cjs');
const { mayHold, mayMean } = require('./run-test-lost.cjs');
const { held, stepsOf } = require('./run-test-states.cjs');
const { NAME, WORD } = require('./run-test-tokens.cjs');

/** What a text says before what it gives a call. */
const callOf = (text) => text.split(' ( ', 1)[0];
/** The tokens of a text, each with a hole in it as `text`: what that says does not show. */
const holedIn = (text) => tokensOf(text).map((token) => (/^`.*\$\{/.test(token) ? 'text' : token));
/** What it says before that as `isOpen` reads it, to which two texts that differ there are never of one step. */
const headOf = (text) => callOf(text.includes('${') ? holedIn(text).join(' ') : text);
/**
 * Whether the text `open` may be that of a step that says `form`, by a name of which no value shows: `click(page, what)` of `click(page, 'Lines')`, where it
 * `isGiven` each value that `open` does not say.
 */
const isOpen = (open, form, isGiven = () => true) => {
  const [some, all] = [open, form].map(holedIn);
  const [few, more] = [some, all].map((tokens) => tokens.filter((token) => LITERAL.test(token)));
  return few.length < more.length && few.every((token) => more.includes(token)) && more.every((token) => few.includes(token) || isGiven(token)) && mayMean(some, all);
};

/** What a function without a block does, `(said) => shows(said)`, and any other step as it is. */
const bodyOf = (said) => {
  const at = said.lastIndexOf('=>');
  return at < 0 || said[at + 1] === '{' ? said : said.slice(at + 1);
};
/** Whether an entry there is the very line of the step `was`. */
const isVeryLine = ({ step }, was) => [step.said, bodyOf(step.said)].some((said) => said.join(' ') === was.said.join(' '));
/**
 * Whether it is that line but for its names, each in the place of the same one, or for a name that is handed what stands there: `text.includes(what)` of
 * `said.includes('Till')`. A line in which no value shows is said by many.
 */
const isAsSaid = (each, was) => isVeryLine(each, was) || [each.step.said, bodyOf(each.step.said)].some((said) => {
  const [names, others] = [new Map(), new Map()];
  const isName = (tokens, at) => NAME.test(tokens[at]) && !WORD.test(tokens[at]) && tokens[at - 1] !== '.' && tokens[at + 1] !== '(';
  return said.length === was.said.length && was.said.some((token) => LITERAL.test(token)) && said.every((token, at) => {
    const other = was.said[at];
    if (token === other || each.given.get(token)?.join(' ') === other) return true;
    return isName(said, at) && isName(was.said, at) && held(names, token, () => other) === other && held(others, other, () => token) === token;
  });
});

/** What a value says: `Lines` of `'Lines'`, and of `/Lines/`. */
const textOf = (token) => token.replace(/^['"`/]|['"`]$|\/\w*$/g, '');
/**
 * Gives `isAlone`, whether the step `was` that a test `each` said itself is said by nobody but `found`, its very line in a function that no running test
 * surely runs. A running test may come to that function by a callback, a loop, a table, the name of a whole file or a condition that may hold, and does it
 * then, unless something surely keeps it from that. The line itself may stand in a running test of the file still, with another value for a name in it. A line
 * in which no value shows is said by many, and a test that says each value of it in a new step, a short one as it is, may say it in other words.
 */
function movedOver({ testsAt }, { doneBy, ranBy }, { hinders, placeOf }) {
  const does = (one, is, by = doneBy) => by({ one, state: '' }).some((each) => is(each) && !each.behind.all().some((head) => hinders(head) === SURE && !mayHold(head.text)));
  // A test that only reads the file as a text comes to all of it as well, and does nothing of it.
  const isDone = ({ file, step: { from } }) => testsAt('').some((one) => one.state === 0 && [doneBy, ranBy].every((by) => does(one, (each) => each.step.from === from && each.file === file, by)));
  const isStill = (each, was) => [...placeOf(each).some, ...testsAt('').filter((one) => one.state === 0 && one.file === each.one.file)]
    .some((one) => does(one, (now) => now.name === null && isVeryLine(now, was.step)));
  const isReworded = (each, values) => {
    const had = new Set(stepsOf(each.one).map(({ key }) => key));
    const says = ({ said }, value) => said.some((token) => LITERAL.test(token) && (textOf(token) === value || (value.length > 2 && textOf(token).includes(value))));
    return placeOf(each).some.some((one) => stepsOf(one).some((step) => !had.has(step.key) && values.every((value) => says(step, value))));
  };
  const isAlone = (each, was, found) => {
    const values = was.step.said.filter((token) => LITERAL.test(token)).map(textOf);
    return values.length > 0 && !isReworded(each, values) && !isStill(each, was) && !isDone(found);
  };
  return { isAlone };
}

module.exports = { bodyOf, callOf, headOf, isAsSaid, isOpen, isVeryLine, movedOver };
