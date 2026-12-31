'use strict';

/**
 * What a step stands behind (run-test-done.cjs), read from the texts it waits for (run-test-steps.cjs): what may keep it from being done,
 * and the rows of a loop or a table that is written out, each of which does it with values of its own.
 *
 * What keeps it is a condition, a loop over nothing, or a statement before it that ends or skips its test. A function that is called runs, and so
 * does what a step of a report or a wait is given. A loop over a list that does not show may run no time, a `try` may swallow what fails there, and
 * a callback may never be called: that does not show.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { nameOfHead, opensOf, tokensOf } = require('./run-test-followed.cjs');
const { partsIn } = require('./run-test-often.cjs');
const { held } = require('./run-test-states.cjs');
const { bareOf } = require('./run-test-steps.cjs');
const { NAME, WORD, codeOf, pairsOf } = require('./run-test-tokens.cjs');

const NONE = [];
/** How surely something keeps a step from being done: OTHER where a condition that stood there hands other values to what it calls, which in a helper says nothing. */
const [NOT, OTHER, MAY, SURE] = [0, 0.5, 1, 2];
/** What a list calls with each value of it. */
const LISTS = /^(?:forEach|map|flatMap)$/;
/** What runs the function it is given. */
const RUNS = /^(?:step|act|poll|waitFor|within|then|describe|context|suite|test|it|specify)$/;
/** What a call of a test or group is named by that may skip it. */
const SKIPS = /^(?:skip|skipIf|runIf|todo|fixme|fails|failing)$/;

/** The place of the last bracket among `tokens` that nothing closes, or -1. */
const lastOpen = (tokens, pairs, to = tokens.length) => {
  for (let at = to - 1; at >= 0; at -= 1) if (/^[([{]$/.test(tokens[at]) && !pairs.has(at)) return at; else if (/^[)\]}]$/.test(tokens[at])) at = pairs.get(at) ?? at;
  return -1;
};
const heads = new Map();
/** What a head gives its function, each parameter as its tokens without their type, with `other`, what it is where nothing is given for it. Each test that runs a harness asks it of every method there. */
const paramsOf = (text) => held(heads, text, () => paramsIn(text));
function paramsIn(text) {
  const tokens = tokensOf(text);
  const pairs = pairsOf(tokens);
  let end = tokens[tokens.length - 1] === '{' ? tokens.length - 1 : tokens.length;
  if (tokens[end - 1] === '=>') end -= 1;
  if (NAME.test(tokens[end - 1] || '') && tokens[end] === '=>') return [[tokens[end - 1]]];
  while (end > 0 && tokens[end - 1] !== ')') end -= 1;
  if (end === 0) return NONE;
  return partsIn(tokens.slice(pairs.get(end - 1), end)).parts.map(bareParam);
}
/** `{ page , what } : Shop = {}` as `{ page , what }`, which is `{}` where nothing is given. */
function bareParam(part) {
  const to = /^[[{]$/.test(part[0]) ? (pairsOf(part).get(0) ?? part.length - 1) + 1 : 1;
  const given = part.indexOf('=', to);
  return given < 0 ? part.slice(0, to) : Object.assign(part.slice(0, to), { other: part.slice(given + 1) });
}

/**
 * What the pattern `param` gives its names of the value `given`, in `found`: a list by its places and an object by its fields, and where there is none
 * what it says itself, `what = 'Till'`.
 */
function bind(param, given, found = new Map()) {
  const tokens = given && given.join(' ') !== 'undefined' ? given : param.other;
  if (!tokens) return found;
  if (param.length === 1 && NAME.test(param[0])) found.set(param[0], tokens);
  // `[, size]` leaves one out: what it gives is not told.
  else if (param[0] === '[' && tokens[0] === '[' && !param.some((token, at) => token === ',' && /^[[,]$/.test(param[at - 1]))) {
    const values = partsIn(tokens).parts;
    partsIn(param).parts.forEach((each, at) => bind(bareParam(each), values[at], found));
  } else if (param[0] === '{' && tokens[0] === '{') {
    const values = fieldsIn(tokens);
    for (const each of partsIn(param).parts) if (values.has(each[0]) ? values.get(each[0]) : !values.has('.')) bind(bareParam(each[1] === ':' ? each.slice(2) : each), values.get(each[0]), found);
  }
  return found;
}

/** What the object `tokens` holds by each name, null for a method, with `.` or `[` where something else is spread into it or a name is worked out. */
const fieldsIn = (tokens) => new Map(partsIn(tokens).parts.map((part) => [part[0].replace(/^'(.*)'$/, '$1'), part[1] === ':' ? part.slice(2) : part.length === 1 ? part : null]));
/** A value without what only holds it: `( [ 1 ] )`, `[ 1 ] as const` and `Object . freeze ( [ 1 ] )`. */
function heldBy(tokens) {
  const from = tokens[0] === '(' ? 0 : tokens.slice(0, 4).join(' ') === 'Object . freeze (' ? 3 : -1;
  if (tokens.slice(-2).join(' ') === 'as const') return heldBy(tokens.slice(0, -2));
  return from >= 0 && pairsOf(tokens).get(from) === tokens.length - 1 ? heldBy(tokens.slice(from + 1, -1)) : tokens;
}
/** What a list or an object that is written out holds by a name or a place, or null where that does not show. */
function fieldIn(value, field) {
  const tokens = heldBy(value);
  if (!/^[[{]$/.test(tokens[0]) || pairsOf(tokens).get(0) !== tokens.length - 1) return null;
  const { parts } = partsIn(tokens);
  if (parts.some(([first]) => first === '.' || first === '[' && tokens[0] === '{')) return null;
  return (tokens[0] === '{' ? fieldsIn(tokens).get(field) : parts[/^\d+$/.test(field) ? Number(field) : -1]) ?? null;
}

/** As many rows as a count gives that are told apart. */
const MANY = 20;
/** What a value stands for, `{ tokens, valueOf }`, where a name leads to another: `valueOf` gives that of a name in it, or null. */
function standsFor(value, depth = 0) {
  const tokens = heldBy(value.tokens);
  const isPath = tokens.length % 2 === 1 && depth < 8 && tokens.every((token, at) => (at % 2 === 0 ? NAME.test(token) && !WORD.test(token) : token === '.'));
  if (!isPath) return { ...value, tokens };
  const next = value.valueOf(tokens.filter((token) => token !== '.'));
  return next && standsFor(next, depth + 1);
}
/** What `rows` are by the call `how` of their list, `entries ( )` and `slice ( 0 , 2 )`, or null where that does not show. */
function rowsBy(rows, how) {
  const [, name, from, to] = /^(?:(entries|keys|values|reverse|sort) \( \)|slice \( (?:((?:- )?\d+)(?: , ((?:- )?\d+))? )?\))$/.exec(how) ?? [];
  if (name === 'keys') return rows.map((row, at) => ({ ...row, tokens: [`${at}`] }));
  if (name === 'entries') return rows.map((row, at) => ({ ...row, tokens: row.tokens && ['[', `${at}`, ',', ...row.tokens, ']'] }));
  if (name) return name === 'reverse' ? [...rows].reverse() : rows;
  // How many rows one stands for that shows none is not told.
  if (!how.startsWith('slice') || rows.some((row) => row.tokens === null)) return null;
  return how.endsWith('( )') || from ? rows.slice(...[from, to].filter(Boolean).map((text) => Number(text.replace(' ', '')))) : null;
}
/**
 * The rows of the list `value`, each with its `tokens`, null where they do not show, or null where it does not show that there is one: also of the
 * names or the values of an object, and of a part of a list, `ALL.slice(1)`.
 */
function rowsIn(value) {
  const { tokens, valueOf } = standsFor(value) ?? { tokens: NONE };
  const rowOf = (some) => ({ tokens: some, valueOf });
  // The bracket that its last one closes.
  const open = pairsOf(tokens).get(tokens.length - 1);
  if (tokens[0] === 'Object' && open === 3 && /^(?:keys|values|entries)$/.test(tokens[2])) {
    const object = standsFor({ tokens: tokens.slice(4, -1), valueOf });
    if (object?.tokens[0] !== '{') return null;
    const fields = fieldsIn(object.tokens);
    if (fields.has('.') || fields.has('[')) return null;
    const sayOf = (name, own) => ({ keys: [`'${name}'`], values: own, entries: own && ['[', `'${name}'`, ',', ...own, ']'] })[tokens[2]];
    return [...fields].map(([name, own]) => ({ valueOf: object.valueOf, tokens: sayOf(name, own) }));
  }
  if (open > 2 && tokens[open - 2] === '.') {
    const rows = rowsIn({ tokens: tokens.slice(0, open - 2), valueOf });
    return rows && rowsBy(rows, tokens.slice(open - 1).join(' '));
  }
  if (tokens[0] !== '[' || open !== 0) return null;
  const { parts } = partsIn(tokens);
  const rows = parts.flatMap((part) => (part[0] === '.' ? rowsIn({ tokens: part.slice(3), valueOf }) ?? [rowOf(null)] : [rowOf(part)]));
  return parts.length > 0 && rows.every((row) => row.tokens === null) ? null : rows;
}
/** The rows of a loop that counts, `for ( let at = 0 ; at < 2 ; at += 1 )`, as `rowsIn` gives them. */
function countIn(tokens, valueOf) {
  const [first, asked, next] = tokens.join(' ').split(' ; ').map((part) => part.split(' '));
  const [name, from] = [first.at(-3), Number(first.at(-1))];
  if (!next || first.at(-2) !== '=' || asked[0] !== name || !/^[<>]=?$/.test(asked[1])) return null;
  const isLength = asked.slice(-2).join(' ') === '. length';
  const to = isLength ? { tokens: [`${rowsIn({ tokens: asked.slice(2, -2), valueOf })?.length}`] } : standsFor({ tokens: asked.slice(2), valueOf });
  const many = (Number(to?.tokens.join('')) - from) * (asked[1][0] === '<' ? 1 : -1) + Number(asked[1].endsWith('='));
  if (Number.isNaN(many)) return null;
  const isPlain = asked[1][0] === '<' && /^(?:\S+ \+ \+|\+ \+ \S+|\S+ \+ = 1)$/.test(next.join(' '));
  return many <= 0 ? [] : isPlain && many <= MANY ? Array.from({ length: many }, (_, at) => ({ tokens: [`${from + at}`], valueOf })) : [{ tokens: null, valueOf }];
}

/**
 * The loop or the table that a head stands for, `over` its list, or `count`, what a loop that counts says, and `names`, what gives each row its names, with
 * `spread` where a row that is a list gives each parameter one, or null. `given` are the parameters of the function that a table is for.
 */
function loopOf(text, given = NONE) {
  const tokens = tokensOf(text);
  const pairs = pairsOf(tokens);
  if (tokens[0] === 'for') {
    const at = tokens.indexOf('(');
    const end = pairs.get(at) ?? tokens.length;
    const of = tokens.findIndex((token, index) => index > at && index < end && /^(?:of|in)$/.test(token));
    const names = [tokens.slice(at + 1, of < 0 ? at + 3 : of).filter((token) => !/^(?:const|let|var)$/.test(token))];
    if (of < 0) return { count: tokens.slice(at + 1, end), names };
    return { over: tokens[of] === 'of' ? tokens.slice(of + 1, end) : ['Object', '.', 'keys', '(', ...tokens.slice(of + 1, end), ')'], names };
  }
  const each = tokens.findIndex((token, at) => /^(?:each|for)$/.test(token) && tokens[at - 1] === '.' && tokens[at + 1] === '(');
  if (each > 0 && text.endsWith('(')) return { over: tokens.slice(each + 2, pairs.get(each + 1)), names: given, spread: tokens[each] === 'each' };
  const open = lastOpen(tokens, pairs, tokens.length - 1);
  if (tokens[open] !== '(' || !LISTS.test(tokens[open - 1] || '') || tokens[open - 2] !== '.') return null;
  let from = open - 2;
  while (from > 0 && !/^(?:[;{},=(]|=>|await|return)$/.test(tokens[from - 1])) from = pairs.get(from - 1) < from ? pairs.get(from - 1) : from - 1;
  return { over: tokens.slice(from, open - 2), names: paramsOf(text) };
}
/** The names that the head of a loop or a table gives a value each time that what stands in it is done, or null where a text is no such head. */
const turnsOf = (text) => (/[({]$/.test(text) ? loopOf(text)?.names.flat().filter((token) => NAME.test(token)) ?? null : null);
/**
 * The rows that a head stands for, each with what it gives its names, none where the value of a row does not show, or null where it is no loop or it does not
 * show that it runs. `valueOf` gives what a name stands for, by its path: `{ tokens, valueOf }`.
 */
function rowsOf(text, given, valueOf) {
  const loop = loopOf(text, given);
  const rows = loop && (loop.count ? countIn(loop.count, valueOf) : rowsIn({ tokens: loop.over, valueOf }));
  return rows && rows.map((row) => {
    const found = new Map();
    if (row.tokens === null || loop.names.length === 0) return found;
    if (loop.spread && row.tokens[0] === '[') partsIn(row.tokens).parts.forEach((value, at) => loop.names[at] && bind(loop.names[at], value, found));
    else bind(loop.names[0], row.tokens, found);
    // `[20, TEN]`
    for (const [name, value] of found) if (value.length === 1 && NAME.test(value[0]) && !WORD.test(value[0])) found.set(name, row.valueOf(value)?.tokens ?? value);
    // A function in a list is done where it stands.
    return new Map([...found].filter(([, value]) => !value.some((token) => /^(?:=>|function)$/.test(token))));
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

/** The tokens of a statement but what stands in a function in it, or for `but` in one that is handed to a call by such a name. */
function outerOf(tokens, but = null) {
  const pairs = pairsOf(tokens);
  const found = [];
  for (let at = 0; at < tokens.length; at += 1) {
    found.push(tokens[at]);
    const isArrow = tokens[at] === '=>';
    // By the tokens, since `opensOf` keeps each text it is asked by, and that would be all that stands before each brace.
    if (!isArrow && !(tokens[at] === '{' && nameOfHead(tokens.slice(0, at + 1)) !== null)) continue;
    const before = tokens.slice(0, at);
    if (but?.test(tokens[lastOpen(before, pairsOf(before)) - 1] ?? '')) continue;
    // `(route) => route.abort()` goes on to the next comma, or to the end of what it is handed to.
    if (tokens[at + 1] === '{' || !isArrow) at = pairs.get(isArrow ? at + 1 : at) ?? at;
    else while (at + 1 < tokens.length && !/^[,;)\]}]$/.test(tokens[at + 1])) at = pairs.get(at + 1) > at ? pairs.get(at + 1) : at + 1;
  }
  return found;
}

/**
 * Whether `tokens` end or skip the test they stand in there and then, by the runner itself or with all of its process: `route.abort()` and
 * `tour.skip()` end what they are asked of, and what a function that is handed on does ends no more than that.
 */
const endsTest = (tokens) => /(?:^| )(?:(?:it|test|t|ctx|context|this|testInfo|info \( \)) \??\. (?:skip|fixme|todo|fail)|process \. (?:exit|abort)) \(/.test(codeOf(outerOf(tokens, RUNS)));
const SKIPS_BY = /(?<![\w$])(await )?((?:[\w$]+ \??\. )*)((?:skip|[a-z][\w$]*Skip)[\w$]*|pending|todo|fixme) (?:\?\. )?\(/g;
/**
 * How surely `tokens` do so by a name that shows no more: `skip()` and `pending()` that the file does not give itself, as `isGiven` tells, are the
 * runner's, and `tc.skip()` may be. What the test waits for is none, since a runner hands nothing back there.
 */
function skipsBy(tokens, isGiven) {
  const found = [...codeOf(outerOf(tokens, RUNS)).matchAll(SKIPS_BY)].filter(([, waits, on, name]) => !waits && (on !== '' || !isGiven(name)));
  return found.length === 0 ? NOT : found.some(({ index, 2: on, 3: name }) => index === 0 && on === '' && /^(?:skip|pending)$/.test(name)) ? SURE : MAY;
}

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
    // `if (true) {` asks nothing, and `while (true) {` is begun.
    if (/^(?:if|while) \( true \) \{$/.test(bareOf(tokens).join(' '))) return NOT;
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
  if (own[0] === 'throw' || own.some((token) => /^(?:return|break|continue)$/.test(token)) || endsTest(tokens)) return SURE;
  // `if (!page) throw new Error('no page')`
  if (own.includes('throw')) return MAY;
  return own.some((token, at) => own[at + 1] === '(' && NAME.test(token) && !WORD.test(token)) ? null : NOT;
});

/**
 * Whether a function that is handed on, as a statement begins it, `land ( ) . catch ( ( error ) => {`, throws again what it is given, by the steps
 * `beside`.
 */
const throwsAgain = (head, beside) => beside.some(({ key, waits }) => /^throw /.test(key) && waits.some((text) => bareOf(tokensOf(text)).join(' ') === head));
/** Whether an error of what ends at `end` of a statement goes no further, `land ( ) . catch ( ( ) => { } )`. */
function isCaught(tokens, pairs, end, beside) {
  for (let at = end + 1; /^\??\.$/.test(tokens[at] || '') && tokens[at + 2] === '(';) {
    const to = pairs.get(at + 2) ?? tokens.length;
    if (tokens[at + 1] === 'catch' || (tokens[at + 1] === 'then' && partsIn(tokens.slice(at + 2, to + 1)).parts.length > 1)) return !tokens.slice(at, to).includes('throw') && !throwsAgain(`${tokens.slice(0, tokens.indexOf('=>', at) + 1).join(' ')} {`, beside);
    at = to + 1;
  }
  return false;
}
/** What makes it unsure that what stands behind it in a statement is done, and what is glad with less than all it is given. */
const [CHOOSES, LOOSE] = [/^(?:\?|\?\.|\?\?|&&|\|\||if|else|for|while)$/, /^Promise \. (?:allSettled|any|race)$/];
/**
 * What stands in a statement around that in it from `at` to `end`, each as the text of a head: `wide && land ( )`, `Promise . race ( [ land ( ) ] )`
 * and `land ( ) . catch ( ... )`, each of which may do it no more or not say that it failed, and a function that is handed on with it, `later ( ( )
 * => land ( ) )`.
 */
function aroundOf(tokens, at, end, beside = NONE) {
  const [pairs, found] = [pairsOf(tokens), []];
  let [inner, chooses, isPast] = [at, false, false];
  // What stands in brackets of its own, or before a comma, is beside it.
  const leave = (from) => { if (chooses) found.push(`if ( ${tokens.slice(from, inner).join(' ')} ) {`); [inner, chooses, isPast] = [from - 1, false, false]; };
  if (isCaught(tokens, pairs, end, beside)) found.push(`catch ( ${tokens[at]} ) {`);
  for (let index = at - 1; index >= 0; index -= 1) {
    const token = tokens[index];
    if (/^[)\]}]$/.test(token)) index = pairs.get(index) ?? index;
    else if (/^[([{]$/.test(token)) {
      leave(index + 1);
      const by = tokens.slice(Math.max(0, index - 3), index).join(' ');
      if (LOOSE.test(by) || isCaught(tokens, pairs, pairs.get(index) ?? tokens.length, beside)) found.push(`catch ( ${by} ) {`);
      // What a condition asks is done.
      if (token === '(' && /^(?:if|while|for)$/.test(tokens[index - 1])) index -= 1;
    } else if (/^[,;]$/.test(token)) isPast = true;
    else if (isPast) continue;
    else if (token === '=>') found.push(`${tokens.slice(0, index + 1).join(' ')} {`);
    else if (CHOOSES.test(token)) chooses = true;
  }
  leave(0);
  return found;
}
/**
 * The same for the function by one of `names` that the statement calls or hands on, `later ( land )`: where it does so more than once, for that with
 * the least around it.
 */
function aroundCall(tokens, names, beside) {
  const pairs = pairsOf(tokens);
  const all = tokens.flatMap((token, at) => {
    if (!names.includes(token)) return NONE;
    if (tokens[at + 1] === '(') return [aroundOf(tokens, at, pairs.get(at + 1) ?? tokens.length, beside)];
    const before = tokens.slice(0, at);
    const open = lastOpen(before, pairsOf(before));
    const isHanded = /^[(,]$/.test(tokens[at - 1] || '') && /^[),]$/.test(tokens[at + 1] || '') && tokens[open] === '(' && NAME.test(tokens[open - 1] || '') && !WORD.test(tokens[open - 1]);
    return isHanded ? [[`${before.join(' ')} ( ) => {`, ...aroundOf(tokens, at, at, beside)]] : NONE;
  });
  return all.reduce((least, some) => (least === null || some.length < least.length ? some : least), null) ?? NONE;
}

module.exports = { MAY, NOT, OTHER, SURE, aroundCall, aroundOf, asksIn, bind, endsTest, fieldIn, handedTo, kindOf, paramsOf, rowsOf, skipsBy, turnsOf };
