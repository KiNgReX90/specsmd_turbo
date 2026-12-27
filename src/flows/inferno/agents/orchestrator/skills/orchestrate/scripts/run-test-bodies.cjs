'use strict';

/**
 * The bodies of the tests a JS or TS test file holds, as run-test-calls.cjs reads it, and how often a file holds one
 * where it runs and under a skip (run-test-changes.cjs).
 *
 * A body is a function, or a name or a call in the place of one: what stands behind the title of a test's call, or in a
 * row that a test's call runs. What a step is handed, a variable, a setting or a mock, is none.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { MAY_RUN, bareAt } = require('./run-test-calls.cjs');
const { FUNCTION, before, rowParts } = require('./run-test-rows.cjs');

/** A const that holds a value of the file's own and so no function. */
const VALUED = /\b(?:const|let|var)\s+([\w$]+)\s*(?::[^=;\n]*)?=\s*(?=[{[\d'"`]|-\d|(?:true|false|null)\b)/g;

/** What the function `[from, to]` of a file runs, its block or its expression, as [from, to]: all of it when it is none. */
function bodyOf({ text, close }, [from, to]) {
  let at = from;
  if (/^(?:async\s+)?function\b/.test(text.slice(from, to))) at = text.indexOf('{', close.get(text.indexOf('(', from)));
  else {
    while (at < to && !text.startsWith('=>', at)) at = close.has(at) ? close.get(at) + 1 : at + 1;
    at = at < to ? at + 2 + text.slice(at + 2).search(/\S/) : from;
  }
  return at < from || at >= to ? [from, to] : [at, to];
}

/**
 * The code of `[from, to]` of a file as `placesOf` looks for it, '' for an empty body. The same steps stand in a block,
 * behind an arrow and under a name of their own: `{ return pay(); }`, `pay()` and `pay` are one.
 */
function codeAt(read, part) {
  const said = bareAt(read, part);
  return (said.startsWith('{') ? said.slice(1, -1) : said).replace(/^(?:return|await)+/, '').replace(/^([\w$.]+)\((?:t|ctx)?\)$/, '$1');
}

/** What the call of a test at `open` runs, each as [from, to]: the functions it is given, else the names and calls behind its title. */
function callParts({ text, calls }, open, values) {
  const { parts } = calls.get(open);
  const said = parts.map((part) => text.slice(...part));
  const functions = parts.filter((_, index) => FUNCTION.test(said[index]) && !said[index].startsWith('{'));
  if (functions.length > 0) return functions;
  return parts.filter((_, index) => index > 0 && /^[A-Za-z_$(]/.test(said[index]) && !values.has(said[index]));
}

/**
 * The bodies of a file, each as { open, own, code, from, to, made }: `open`, where the bracket it stands in opens, `own`,
 * whether that is a call by the name of a test, `code`, `from` and `to`, where it stands, and `made`, whether no function
 * shows there, in the order of `open`.
 */
function bodiesIn(read) {
  if (read.bodies) return read.bodies;
  const { text, close, calls, tests } = read;
  const values = new Set([...text.matchAll(VALUED)].map((match) => match[1]));
  const found = [];
  for (const open of close.keys()) {
    const { own } = tests.get(open) || { own: false };
    const parts = tests.has(open) ? callParts(read, open, values) : calls.has(open) ? [] : rowParts(read, open);
    for (const [from, to] of parts) found.push({ open, own, code: codeAt(read, bodyOf(read, [from, to])), from, to, made: !FUNCTION.test(text.slice(from, to)) });
  }
  read.bodies = found.sort((one, two) => one.open - two.open);
  return found;
}

/** Whether a body of the file `read` that is `code`, or one a call makes, stands at `place`. */
function isBody(read, place, code) {
  if (!read.stretches) {
    read.stretches = new Map();
    for (const { code: own, from, to, made } of [...bodiesIn(read)].sort((one, two) => one.from - two.from)) {
      for (const key of made ? [own, null] : [own]) {
        if (!read.stretches.has(key)) read.stretches.set(key, { starts: [], ends: [] });
        read.stretches.get(key).starts.push(from);
        read.stretches.get(key).ends.push(to);
      }
    }
  }
  // Those of one code stand apart, and so do those a call makes, which hold no function.
  return [code, null].some((key) => {
    const { starts, ends } = read.stretches.get(key) || { starts: [], ends: [] };
    return place < ends[before(starts, place + 1) - 1];
  });
}

/** By how many of its first characters a piece of code is looked up: the most it has. */
const KEYS = [48, 8];

/** Where a whole piece of code may begin in `said` of the file `read`, by its first `size` characters. */
function leadsOf(read, size) {
  read.leads ??= new Map();
  if (read.leads.has(size)) return read.leads.get(size);
  const leads = new Map();
  for (const { index } of read.said.matchAll(/[(,[:>{]/g)) {
    for (let at = index + 1; at > 0;) {
      const key = read.said.slice(at, at + size);
      if (leads.has(key)) leads.get(key).push(at);
      else leads.set(key, [at]);
      const word = /^(?:return|await)/.exec(key);
      at = word ? at + word[0].length : 0;
    }
  }
  read.leads.set(size, leads);
  return leads;
}

/** Where in `said` of the file `read` the text `code` stands, for one that is no short word only where a whole piece may begin. */
function standsAt(read, code) {
  const { said } = read;
  const size = KEYS.find((many) => code.length >= many);
  if (size) return (leadsOf(read, size).get(code.slice(0, size)) || []).filter((at) => said.startsWith(code, at));
  const found = [];
  for (let at = said.indexOf(code); at !== -1; at = said.indexOf(code, at + 1)) found.push(at);
  return found;
}

/**
 * Where the file `read` holds `code` as a whole body, argument or value, as offsets of its text. Among the steps of a
 * test an argument is no body, and a function handed to one may be.
 */
function placesOf(read, code) {
  const { said, at, stepsAt } = read;
  return standsAt(read, code).filter((start) => {
    const lead = said.slice(Math.max(0, start - 12), start);
    if (!/[(,[:>{](?:return|await)*$/.test(lead) || !/^(?:\((?:t|ctx)?\))?[),\]}]/.test(said.slice(start + code.length, start + code.length + 6))) return false;
    return !stepsAt(at[start]) || /[>{](?:return|await)*$/.test(lead) || isBody(read, at[start], code);
  }).map((start) => at[start]);
}

/** How often the file `read` holds `code` under RUNS, TODO, MAY_RUN and OFF. */
function count(read, code) {
  const found = [0, 0, 0, 0];
  for (const place of placesOf(read, code)) found[read.state[place]] += 1;
  return found;
}

/** The conditions each `code` of the file `read` stands under that may run, one text for each. */
function conditionsOf(read, code) {
  return placesOf(read, code).filter((place) => read.state[place] === MAY_RUN).map((place) => read.skipsOver(place)
    .filter(({ state }) => state === MAY_RUN)
    .map(({ value, when }) => `${when} ${value === null ? '' : read.raw.slice(...value).replace(/\s+/g, '')}`).sort().join('; '));
}

module.exports = { bodiesIn, bodyOf, conditionsOf, count };
