'use strict';

/**
 * What a step stands behind (run-test-done.cjs), read from the texts it waits for (run-test-steps.cjs): what may keep it from being done,
 * and the rows of a loop or a table that is written out, each of which does it with values of its own.
 *
 * What keeps it is a condition, a loop over what does not show or shows nothing, or a statement before it that ends or skips its test. A
 * function that is called runs, and so does what a step of a report or a wait is given. A `try` may swallow what fails there, and a callback
 * may never be called: that does not show.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { opensOf, tokensOf } = require('./run-test-followed.cjs');
const { partsIn } = require('./run-test-often.cjs');
const { held } = require('./run-test-states.cjs');
const { NAME, WORD, codeOf, pairsOf } = require('./run-test-tokens.cjs');

const NONE = [];
/** How surely something keeps a step from being done: OTHER where a condition that stood there hands other values to what it calls, which in a helper says nothing. */
const [NOT, OTHER, MAY, SURE] = [0, 0.5, 1, 2];
/** What a list calls with each value of it. */
const LISTS = /^(?:forEach|map|flatMap)$/;
/** What runs the function it is given. */
const RUNS = /^(?:step|act|waitFor|within|then|describe|context|suite|test|it|specify)$/;
/** What a call of a test or group is named by that may skip it. */
const SKIPS = /^(?:skip|skipIf|runIf|todo|fixme|fails|failing)$/;

/** The place of the last bracket among `tokens` that nothing closes, or -1. */
const lastOpen = (tokens, pairs, to = tokens.length) => {
  for (let at = to - 1; at >= 0; at -= 1) if (/^[([{]$/.test(tokens[at]) && !pairs.has(at)) return at; else if (/^[)\]}]$/.test(tokens[at])) at = pairs.get(at) ?? at;
  return -1;
};
/** What a head gives its function, each parameter as its tokens without their type and default. */
function paramsOf(text) {
  const tokens = tokensOf(text);
  const pairs = pairsOf(tokens);
  let end = tokens[tokens.length - 1] === '{' ? tokens.length - 1 : tokens.length;
  if (tokens[end - 1] === '=>') end -= 1;
  if (NAME.test(tokens[end - 1] || '') && tokens[end] === '=>') return [[tokens[end - 1]]];
  while (end > 0 && tokens[end - 1] !== ')') end -= 1;
  if (end === 0) return NONE;
  return partsIn(tokens.slice(pairs.get(end - 1), end)).parts.map(bareParam);
}
/** `{ page , what } : Shop = {}` as `{ page , what }`. */
function bareParam(part) {
  const to = /^[[{]$/.test(part[0]) ? (pairsOf(part).get(0) ?? part.length - 1) + 1 : 1;
  return part.slice(0, to);
}

/** What the pattern `param` gives its names of the value `tokens`, in `found`: a list by its places and an object by its fields. */
function bind(param, tokens, found = new Map()) {
  if (param.length === 1 && NAME.test(param[0])) found.set(param[0], tokens);
  // `[, size]` leaves one out: what it gives is not told.
  else if (param[0] === '[' && tokens[0] === '[' && !param.some((token, at) => token === ',' && /^[[,]$/.test(param[at - 1]))) {
    const values = partsIn(tokens).parts;
    partsIn(param).parts.forEach((each, at) => values[at] && bind(bareParam(each), values[at], found));
  } else if (param[0] === '{' && tokens[0] === '{') {
    const values = new Map(partsIn(tokens).parts.map((part) => [part[0].replace(/^'(.*)'$/, '$1'), part[1] === ':' ? part.slice(2) : part.slice(0, 1)]));
    for (const each of partsIn(param).parts) if (values.has(each[0])) bind(bareParam(each[1] === ':' ? each.slice(2) : each), values.get(each[0]), found);
  }
  return found;
}

/** The rows of a list that is written out, or null where it does not show all of them: also the values of an object that is. */
function rowsIn(tokens, valueOf) {
  const [how, name] = tokens[0] === 'Object' && tokens[1] === '.' && tokens[3] === '(' ? [tokens[2], tokens.slice(4, pairsOf(tokens).get(3))] : [null, tokens];
  let list = name.length === 1 && NAME.test(name[0]) ? valueOf(name[0]) : name;
  if (list?.[0] === '(') list = list.slice(1, pairsOf(list).get(0));
  if (!list || !(how ? /^\{$/ : /^\[$/).test(list[0])) return null;
  const { parts, rest } = partsIn(list);
  if (!/^(?:as const|)$/.test(rest) || parts.some(([first]) => first === '.' || first === '...')) return null;
  if (!how) return parts;
  if (parts.some((part) => part[1] !== ':')) return null;
  const key = ([first]) => (first[0] === "'" ? first : `'${first}'`);
  return parts.map((part) => ({ keys: () => [key(part)], values: () => part.slice(2), entries: () => ['[', key(part), ',', ...part.slice(2), ']'] }[how]?.() ?? null)).filter(Boolean);
}

/**
 * The loop or the table that a head stands for, `over` its list and `names`, what gives each row its names, with `spread` where a row that is a
 * list gives each parameter one, or null. `given` are the parameters of the function that a table is for.
 */
function loopOf(text, given = NONE) {
  const tokens = tokensOf(text);
  const pairs = pairsOf(tokens);
  if (tokens[0] === 'for') {
    const at = tokens.indexOf('(');
    const end = pairs.get(at) ?? tokens.length;
    const of = tokens.indexOf('of', at);
    return of < 0 || of > end ? { over: null } : { over: tokens.slice(of + 1, end), names: [tokens.slice(at + 1, of).filter((token) => !/^(?:const|let|var)$/.test(token))] };
  }
  const each = tokens.findIndex((token, at) => /^(?:each|for)$/.test(token) && tokens[at - 1] === '.' && tokens[at + 1] === '(');
  if (each > 0 && text.endsWith('(')) return { over: tokens.slice(each + 2, pairs.get(each + 1)), names: given, spread: tokens[each] === 'each' };
  const open = lastOpen(tokens, pairs, tokens.length - 1);
  if (tokens[open] !== '(' || !LISTS.test(tokens[open - 1] || '') || tokens[open - 2] !== '.') return null;
  let from = open - 2;
  while (from > 0 && !/^(?:[;{},=(]|=>|await|return)$/.test(tokens[from - 1])) from = pairs.get(from - 1) < from ? pairs.get(from - 1) : from - 1;
  return { over: tokens.slice(from, open - 2), names: paramsOf(text) };
}
/** The rows that a head stands for, each with what it gives its names, or null where it is no loop or does not show them all. `valueOf` gives the tokens of a name's one value. */
function rowsOf(text, given, valueOf) {
  const loop = loopOf(text, given);
  const rows = loop?.over ? rowsIn(loop.over, valueOf) : null;
  return rows && rows.map((row) => {
    if (!loop.spread || row[0] !== '[') return loop.names.length > 0 ? bind(loop.names[0], row) : new Map();
    const found = new Map();
    partsIn(row).parts.forEach((value, at) => loop.names[at] && bind(loop.names[at], value, found));
    return found;
  });
}

/** The call that a head hands its function to, by its `name`, with the place `at` of that among what it is given, or null where a thing does that call: `later ( 'one' , ( ) => {`. */
function handedTo(text) {
  const tokens = tokensOf(text);
  const open = lastOpen(tokens, pairsOf(tokens), tokens.length - 1);
  if (tokens[open] !== '(' || !NAME.test(tokens[open - 1] || '') || /^\??\.$/.test(tokens[open - 2] || '')) return null;
  return { name: tokens[open - 1], at: partsIn([...tokens.slice(open), ')']).parts.length - 1 };
}

/** The names that a head asks itself, `how` of `if ( how )` and of `if ( how === 'card' )`: what it only hands to a call, `if ( isShown ( page , label ) )`, is not one. */
function asksIn(text) {
  const tokens = tokensOf(text);
  const pairs = pairsOf(tokens);
  const inCall = (at) => tokens.some((token, open) => token === '(' && open < at && at < (pairs.get(open) ?? tokens.length) && NAME.test(tokens[open - 1] || '') && !WORD.test(tokens[open - 1]));
  return new Set(tokens.filter((token, at) => NAME.test(token) && !WORD.test(token) && !inCall(at)));
}

/** The tokens of a statement but what stands in a function in it. */
function outerOf(tokens) {
  const pairs = pairsOf(tokens);
  const found = [];
  for (let at = 0; at < tokens.length; at += 1) {
    found.push(tokens[at]);
    if (tokens[at] === '{' && (tokens[at - 1] === '=>' || opensOf(tokens.slice(0, at + 1).join(' ')) !== null)) at = pairs.get(at) ?? at;
  }
  return found;
}

/** Whether `tokens` skip the test they stand in by the runner itself: a function by such a name, `skipsLinks()`, may skip something else. */
const skipsTest = (tokens) => /(?:^| )(?:(?:it|test|t|ctx|context|this|testInfo|info \( \)) \??\. (?:skip|fixme|todo|fail)|pending|skip) \(/.test(codeOf(tokens));

const [kinds, MAKES] = [new Map(), /^(?:(?:export|default|async|declare|abstract) )*(?:function|class|type|interface|enum) |^(?:export )?(?:const|let|var) [\w$]+ (?:: .*?)?= (?:async )?(?:function |\([^=]*\) (?:: [^=]*)?=>|[\w$]+ =>)/];
/**
 * How surely the text `said`, one that a step waits for, may keep it from being done, by itself: NOT, MAY or SURE. Null for a loop, which its rows
 * tell of, and for a statement that only what it calls tells of.
 */
const kindOf = (said) => held(kinds, said, () => {
  const tokens = tokensOf(said);
  const pairs = pairsOf(tokens);
  if (said.endsWith('{')) {
    if (loopOf(said)) return null;
    const name = opensOf(said);
    if (name === null) return outerOf(tokens).some((token) => /^(?:if|else|while|switch|catch|case)$/.test(token)) ? SURE : Number(tokens[tokens.length - 2] === 'try');
    const open = name === '' ? lastOpen(tokens, pairs, tokens.length - 1) : -1;
    return name === '' && !(tokens[open] === '(' && RUNS.test(tokens[open - 1] || '')) && open >= 0 ? MAY : NOT;
  }
  if (/\($/.test(said) || tokens[0] === '{') {
    if (tokens.some((token, at) => SKIPS.test(token) && tokens[at + 1] !== ':') || tokens.includes('?')) return SURE;
    if (tokens.some((token, at) => /^(?:skip|todo|fixme)$/.test(token) && tokens[at + 1] === ':' && tokens[at + 2] !== 'false')) return SURE;
    return loopOf(said) ? null : NOT;
  }
  if (MAKES.test(said)) return NOT;
  const own = outerOf(tokens);
  if (own.some((token) => /^(?:return|break|continue)$/.test(token)) || skipsTest(own) || own.some((token, at) => /^(?:exit|abort|bail)$/.test(token) && own[at + 1] === '(')) return SURE;
  return own.some((token, at) => own[at + 1] === '(' && NAME.test(token) && !WORD.test(token)) ? null : NOT;
});

module.exports = { MAY, NOT, OTHER, SURE, asksIn, bind, handedTo, kindOf, paramsOf, rowsOf, skipsTest };
