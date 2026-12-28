'use strict';

/**
 * Whether what a function does now steps over what it did (run-test-still.cjs): it sets anew or takes away what it had by a name. That
 * is `session.send = noop`, `Object.assign(session, stub)`, `delete session.send` and `session = stub`, the same in a loop over the
 * fields, and an object with two fields by one name. A plain value is no such thing, nor is a field it did not have. What stands in a
 * function that is made there is not read: nobody may call that.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { fieldOf, partsIn } = require('./run-test-often.cjs');
const { held } = require('./run-test-states.cjs');
const { NAME, WORD, pairsOf } = require('./run-test-tokens.cjs');

const BLOCK = /^(?:for|while|if|else|try|do)(?: |$)/;
/** The head of what a step stands in there: a block, or what a list runs for each of its own. */
const isAround = (text) => BLOCK.test(text) || / \. forEach \( .*=> \{$/.test(text);
/** The head of a function that a step stands in. */
const isWithin = (text) => /(?:=>|\)) \{$/.test(text) && !isAround(text);
/** What a loop runs over the fields of: `Object.keys(session)`, `key in session`. */
const OVER = /(?:Object \. (?:keys|entries|getOwnPropertyNames) \( | in )([\w$]+) \)/g;
const PLAIN = /^(?:true|false|\d[\w.]*|'.*'|`.*`)$/;
/** Any field. */
const ANY = '.';

/** What `tokens` name from `at` on, up to where that `ends`: the first `name`, and the last `field` of it, its tokens, or null where it has none, and whether that is `dotted`. */
function pathAt(tokens, at) {
  if (!NAME.test(tokens[at] ?? '') || WORD.test(tokens[at])) return null;
  let [ends, field, dotted] = [at + 1, null, false];
  while (tokens[ends] === '.' || tokens[ends] === '[') {
    dotted = tokens[ends] === '.';
    const to = dotted ? ends + 2 : pairsOf(tokens).get(ends);
    field = tokens.slice(ends + 1, to);
    ends = dotted ? to : to + 1;
  }
  return { name: tokens[at], field, dotted, ends };
}

/** The fields of an object that is written out, any where it is not or something is spread into it. */
const fieldsIn = (tokens) => (tokens[0] === '{' ? partsIn(tokens).parts.map(fieldOf) : [ANY]);

const overs = new WeakMap();
/** What a step sets anew or takes away: each a `name` with its `field`, null where that is the name itself. */
const oversIn = (step) => held(overs, step, () => oversOf(step));
function oversOf({ gives, said, waits }) {
  if (waits.some(isWithin)) return [];
  const all = [...(gives.length > 0 ? [...gives, '='] : []), ...said];
  const from = /^(?:for|while|if)$/.test(all[0]) ? (pairsOf(all).get(all.indexOf('(')) ?? 0) + 1 : 0;
  const tokens = all.slice(from);
  const around = [...waits.filter(isAround), all.slice(0, from).join(' ')].join('\n');
  const text = tokens.join(' ');
  // An object with two by one name holds the last.
  const object = tokens.slice(tokens[0] === 'return' ? 1 : tokens.findIndex((token) => /^[=({[]$/.test(token)) + 1);
  if (object[0] === '{') {
    const seen = new Set();
    const twice = fieldsIn(object).filter((field) => field !== ANY && (seen.has(field) || !seen.add(field)));
    if (twice.length > 0) return twice.map((name) => ({ name, field: null }));
  }
  const told = (name, fields) => fields.map((field) => ({ name, field }));
  /** The fields that stand in brackets there: one by its text, and by a name all that a loop runs over, or those it lists. */
  const named = (name, field) => {
    if (field.length === 1 && /^['\d]/.test(field[0])) return [field[0].replace(/'/g, '')];
    return [...around.matchAll(OVER)].some(([, over]) => over === name) ? [ANY] : [...around.matchAll(/'([\w$]+)'/g)].map(([, each]) => each);
  };
  const call = /^Object \. (assign|defineProperty|defineProperties) \(/.exec(text)?.[1];
  if (call) {
    const [on, ...others] = partsIn(tokens.slice(3)).parts;
    if (on === undefined || !NAME.test(on[0])) return [];
    return told(on[0], call === 'defineProperty' ? [others[0]?.[0]?.replace(/'/g, '') ?? ANY] : others.flatMap(fieldsIn));
  }
  const path = pathAt(tokens, tokens[0] === 'delete' ? 1 : 0);
  if (path === null) return [];
  const { name, field, dotted, ends } = path;
  if (tokens[0] !== 'delete') {
    const value = tokens.slice(ends + 1);
    if (tokens[ends] !== '=' || (value.length === 1 && PLAIN.test(value[0]))) return [];
    // `script = [...script, one]` holds what it did, and `session = { ...session, send: noop }` all but that.
    if (field === null && value.includes(name)) return value[0] === '{' ? told(name, fieldsIn(value).filter((each) => each !== ANY)) : [];
  }
  return told(name, field === null ? [null] : dotted ? field : named(name, field));
}

const tallies = new WeakMap();
/** How often the steps of a list set each anew or take it away. */
const tallyOf = (steps) => held(tallies, steps, () => {
  const by = new Map();
  for (const over of steps.flatMap(oversIn)) held(by, `${over.name} ${over.field}`, () => ({ ...over, times: 0 })).times += 1;
  return by;
});
const timesOf = (steps, id) => tallyOf(steps).get(id)?.times ?? 0;
/** Whether the steps `now` of a function step over what one of `had`, the words of the steps `then`, names, more often than those did. */
const stepsOver = (then, now, had) => [...tallyOf(now)].some(([id, { name, field, times }]) => times > timesOf(then, id) && had.has(name) && (field === null || field === ANY || had.has(field)));
/** Whether what a file runs by itself, the steps `now`, gives `name` something else more often than the steps `then` did. */
const givenOver = (then, now, name) => timesOf(now, `${name} null`) > timesOf(then, `${name} null`);

module.exports = { givenOver, stepsOver };
