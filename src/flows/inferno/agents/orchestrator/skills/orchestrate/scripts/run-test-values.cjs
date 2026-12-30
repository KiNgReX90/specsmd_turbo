'use strict';

/**
 * What a statement says with the values of its names in their place (run-test-done.cjs): `LABELS . all` as what the object holds by that, `Send ${all}` as
 * the text that it is, and `'Sa' + 've'` as one.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { fieldIn } = require('./run-test-behind.cjs');
const { labels } = require('./run-test-followed.cjs');
const { held } = require('./run-test-states.cjs');
const { NAME, WORD, pairsOf, tokensIn } = require('./run-test-tokens.cjs');

const NONE = [];
const templates = new Map();
/** The texts of a template and, between those, what stands in each hole of it, as tokens: `Send ${all}` is `Send `, [`all`] and ``. */
const cutIn = (template) => held(templates, template, () => {
  const parts = [''];
  let [from, depth] = [0, 0];
  for (let at = 1; at < template.length - 1; at += 1) {
    const sign = template[at];
    if (depth === 0 && sign === '\\') { parts[parts.length - 1] += template.slice(at, at + 2); at += 1; }
    else if (depth === 0 && sign === '$' && template[at + 1] === '{') [from, depth, at] = [at + 2, 1, at + 1];
    else if (depth === 0) parts[parts.length - 1] += sign;
    else {
      depth += { '{': 1, '}': -1 }[sign] || 0;
      const raw = template.slice(from, at);
      if (depth === 0) parts.push(tokensIn({ raw, text: raw.replace(/(['"])(.*?)\1/g, (text) => text.replace(/[^'"]/g, ' ')) }, 0, raw.length), '');
    }
  }
  return parts;
});
const isTemplate = (token) => token[0] === '`' && token.includes('${');
/** What stands in the holes of the templates among `tokens`, hole by hole. */
const holesOf = (tokens) => tokens.filter(isTemplate).flatMap((token) => cutIn(token).filter(Array.isArray));
/** All tokens that `tokens` say, also in a template. */
const allIn = (tokens) => (tokens.some(isTemplate) ? [...tokens, ...holesOf(tokens).flat()] : tokens);
/** A template with what `put` makes of each hole in it: a text where all of those say a value, `Send ${all}` with `all` as `'both'` is `'Send both'`. */
function filled(token, put) {
  let isNew = false;
  const said = cutIn(token).map((part) => {
    if (!Array.isArray(part)) return part;
    const own = joined(put(part));
    if (own.join(' ') !== part.join(' ')) isNew = true;
    return own.length === 1 && /^(?:'|\d)/.test(own[0]) ? own[0].replace(/^'(.*)'$/s, '$1') : `\${${own.join(' ')}}`;
  }).join('');
  return !isNew ? token : said.includes('${') ? `\`${said}\`` : `'${said}'`;
}

/**
 * What the tokens say of a thing from the name at `at` on, `LABELS . all` and `rows [ 0 ]`: its `path`, that name first, and where it ends, `to`.
 * Null where that is asked or called, or a place in it is worked out.
 */
function pathAt(tokens, at) {
  const path = [tokens[at]];
  let to = at + 1;
  for (;;) {
    if (/^\??\.$/.test(tokens[to] || '') && NAME.test(tokens[to + 1] || '')) [to] = [to + 2, path.push(tokens[to + 1])];
    else if (tokens[to] === '[' && /^(?:'.*'|\d+)$/.test(tokens[to + 1] || '') && tokens[to + 2] === ']') [to] = [to + 3, path.push(tokens[to + 1].replace(/^'(.*)'$/, '$1'))];
    else return /^(?:\??\.|\[|\()$/.test(tokens[to] || '') ? null : { path, to };
  }
}
/** Whether what stands at `at` is a name that is said by itself, no field of another and no key. */
const isOwn = (tokens, at) => NAME.test(tokens[at]) && !WORD.test(tokens[at]) && !/^\??\.$/.test(tokens[at - 1] || '') && !labels(tokens, at);
/** The `tokens` with what `valueOf` gives for each name that is said by itself, by its place, as `{ value, to }`, or null. */
function putBy(tokens, valueOf) {
  const found = [];
  for (let at = 0; at < tokens.length; at += 1) {
    const one = isTemplate(tokens[at]) ? { value: [filled(tokens[at], (some) => putBy(some, valueOf))], to: at + 1 } : isOwn(tokens, at) ? valueOf(tokens, at) : null;
    found.push(...(one ? one.value : [tokens[at]]));
    if (one) at = one.to - 1;
  }
  return found;
}
/** The `tokens` with each name that `given` has as its value there, and what they say of that as what it holds. */
const putIn = (tokens, given) => (given.size === 0 ? tokens : putBy(tokens, (some, at) => {
  if (!given.has(some[at])) return null;
  const { path, to } = pathAt(some, at) ?? { path: NONE };
  const field = path.slice(1).reduce((value, name) => value && fieldIn(value, name), given.get(some[at]));
  return field && path.length > 0 ? { value: field, to } : { value: given.get(some[at]), to: at + 1 };
}));
/**
 * The same for `values` that show by themselves, each by its path: a name of which something is asked or called, `asked.push(one)`, is a thing,
 * whatever it began as.
 */
const putValues = (tokens, values) => (values.size === 0 ? tokens : putBy(tokens, (some, at) => {
  const { path, to } = pathAt(some, at) ?? { path: NONE };
  return values.has(path.join(' . ')) ? { value: values.get(path.join(' . ')), to } : null;
}));
/** Whether tokens only name a thing, `desk` or `desk . page`. */
const isChain = (tokens) => tokens.length % 2 === 1 && tokens.every((token, at) => (at % 2 === 0 ? NAME : /^\??\.$/).test(token));
/** The tokens with what an object holds as what it was given by that name: `this . page` is `page`. */
const ofOwn = (tokens) => (tokens.includes('this') ? tokens.filter((token, at) => !(token === 'this' && tokens[at + 1] === '.' && tokens[at + 3] !== '(') && !(token === '.' && tokens[at - 1] === 'this' && tokens[at + 2] !== '(')) : tokens);
/** The names that `tokens` say by themselves, no field of another and no key, and what they say of each, as paths, by that. */
const namesIn = (tokens) => new Set([tokens, ...holesOf(tokens)].flatMap((some) => some.filter((token, at) => isOwn(some, at))));
const pathsIn = (tokens) => new Map([tokens, ...holesOf(tokens)].flatMap((some) => some.flatMap((token, at) => (isOwn(some, at) ? [pathAt(some, at)?.path ?? NONE] : NONE)))
  .filter(({ length }) => length > 0).map((path) => [path.join(' . '), path]));
/** Those of the values `given` for a name that `tokens` say. */
const among = (given, tokens) => new Map([...given].filter(([name]) => tokens.has(name)));
/**
 * What `found` ends with an object and a dot for, by the name that comes after it: that name, or what the object holds by it, which takes the place
 * of both.
 */
function takenOf(found, name) {
  const open = pairsOf(found).get(found.length - 2);
  const value = open === undefined ? null : fieldIn(found.slice(open, -1), name);
  if (value) found.splice(open);
  return value ?? [name];
}
/**
 * The tokens with each text that is written in parts, `'Sa' + 've'`, as one, each number that is read out of a text, `Number('10')`, as that, and what
 * is taken there and then of an object, `{ all : 'Send' } . all`.
 */
function joined(tokens) {
  const found = [];
  tokens.forEach((token, at) => {
    const last = found.length - 1;
    if (token[0] === "'" && tokens[at - 1] === '+' && found[last - 1]?.[0] === "'") found.splice(last - 1, 2, `${found[last - 1].slice(0, -1)}${token.slice(1)}`);
    else if (token === ')' && found[last - 1] === '(' && /^'\d[\d.]*'$/.test(found[last]) && /^(?:Number|parseInt|parseFloat)$/.test(found[last - 2])) found.splice(last - 2, 3, found[last].slice(1, -1));
    else if (found[last] === '.' && found[last - 1] === '}') found.push(...takenOf(found, token));
    else found.push(token);
  });
  return found;
}

module.exports = { allIn, among, isChain, joined, namesIn, ofOwn, pathsIn, putIn, putValues };
