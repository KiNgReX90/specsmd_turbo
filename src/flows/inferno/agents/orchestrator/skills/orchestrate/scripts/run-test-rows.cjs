'use strict';

/**
 * Which calls of a JS or TS test file run a test, which of its code is the steps of one, and what a test runs of a row
 * of a table (run-test-calls.cjs).
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

/** A name a test or a group is called by. */
const NAMED = /^[xf]?(?:it|test|describe|context|suite|specify)$/;
const WORDS = /^\s*(['"`])\s*\1\s*$/;
const PLAIN = /^\s*(?:(['"`])\s*\1|-?\d[\w.]*|true|false|null|undefined)?\s*$/;
const FUNCTION = /=>|\bfunction\b/;
/** A test by its own name, as against a group of them. */
const SINGLE = /^[xf]?(?:it|test|specify)$/;
const HOOK = /^(?:before|after)(?:Each|All)?$/;
const MOCK = /^(?:vi|jest)$|mock/i;
/** An options object that names a skip or a todo. */
const SKIPPING = /^\{[^]*\b(?:skip|todo)\b/;
/** What stands before a call whose value is used, also as what a function of a const or a helper gives: no test is called so. */
const VALUE = /(?:[=,(:[?&|!.+]|\breturn|=\s*(?:async\b\s*)?(?:\([^()]*\)|[\w$]+)\s*=>)\s*(?:await\s+)?$/;
/** What a test's name gives that is no test: the callee of one, a step of one, its fixtures. */
const GIVES = /^(?:each|for|skipIf|runIf|step|extend|use)$/;

/** How many of the ascending `list` are less than `value`. */
function before(list, value) {
  let [low, high] = [0, list.length];
  while (low < high) {
    const mid = (low + high) >> 1;
    if (list[mid] < value) low = mid + 1;
    else high = mid;
  }
  return low;
}

/** The parts the bracket at `open` holds between its own commas, blank ones left out, each as [from, to] without the spaces around it. */
function partsOf({ text, close }, open) {
  const end = close.get(open) ?? text.length;
  const parts = [];
  for (let from = open + 1, at = open + 1; at <= end; at += 1) {
    if (at < end && close.has(at)) at = close.get(at);
    else if (at === end || text[at] === ',') {
      const said = text.slice(from, at);
      if (said.trim() !== '') parts.push([from + said.search(/\S/), from + said.trimEnd().length]);
      from = at + 1;
    }
  }
  return parts;
}

/** The names of the callee that ends at `end` of a file, through the brackets it is made with: `test.each(rows)` gives test and each. */
function calleeOf({ text, open: opens }, end) {
  const names = [];
  for (let at = end; at > 0;) {
    const last = text[at - 1];
    if (/\s/.test(last)) at -= 1;
    else if (last === '`') at = text.lastIndexOf('`', at - 2);
    else if (opens.has(at - 1)) {
      const from = opens.get(at - 1);
      const lead = text.slice(Math.max(0, from - 20), from);
      // A bracket nothing is called on holds the callee: `(till ? test : test.skip)`.
      if (!/[\w$)\]`]\s*$/.test(lead) || /\b(?:return|await)\s*$/.test(lead)) return [...(text.slice(from, at).match(/[\w$]+/g) || []), ...names];
      at = from;
    } else {
      const [word] = /[\w$]*$/.exec(text.slice(Math.max(0, at - 80), at));
      if (word !== '') names.unshift(word);
      const dot = /\??\.\s*$/.exec(text.slice(Math.max(0, at - word.length - 20), at - word.length));
      if (word === '' || !dot) break;
      at -= word.length + dot[0].length;
    }
  }
  return names;
}

/**
 * The calls of a file that run a test or a group, `tests`, by where their bracket opens, each with whether it does so by
 * the `own` name of one and over a `table`, and `steps`, the stretches that hold the steps of one test or of a hook, in order and apart.
 *
 * A call by a name of the host's own runs one when it stands by itself outside any test, a title, a function or a skip in it.
 * Among steps only a test's own name does: what a step is handed is no test, whatever it is called.
 */
function testsIn(read) {
  const { text, calls } = read;
  const [tests, steps] = [new Map(), []];
  const named = [...calls.values()].map((call) => {
    const callee = call.names.length === 0 ? calleeOf(read, call.start + 1) : call.names;
    return { ...call, callee, word: callee.filter((name) => NAMED.test(name)).pop() };
  });
  const starts = named.filter(({ word }) => word !== undefined).map(({ start }) => start);
  let end = -1;
  for (const { start, open, end: to, names, callee, word, parts } of named) {
    const among = start < end;
    const last = callee[callee.length - 1] || '';
    const whole = (part) => FUNCTION.test(text.slice(...part));
    let one = HOOK.test(last);
    if (!one && !(names.length > 0 && GIVES.test(last))) {
      if (word !== undefined) {
        const table = callee.includes('each') || callee.includes('for');
        if (parts.length > 1 || parts.some(whole)) tests.set(open, { own: true, table });
        one = SINGLE.test(word);
      } else if (!among && parts.length > 1 && (WORDS.test(text.slice(...parts[0])) || parts.slice(1).some((part) => whole(part) || SKIPPING.test(text.slice(...part)))) && !callee.some((name) => MOCK.test(name))
        && !VALUE.test(text.slice(Math.max(0, start - 120), start))) {
        tests.set(open, { own: false, table: false });
        one = before(starts, start) === before(starts, to);
      }
    }
    if (one && !among) steps.push([open, to]);
    if (one) end = Math.max(end, to);
  }
  return { tests, steps };
}

/**
 * What the tests of a file run of the rows of a table: `keys`, the names they call it by, `places`, where in a row it
 * stands, and `within`, the steps such a test stands in. A row is told by a test whose title is no literal, or by one that
 * is called over a table.
 */
function rowsRun({ raw, text, calls, tests, stepsAt }) {
  const [keys, within] = [new Set(), new Set()];
  const lists = [...text.matchAll(/\[([^[\](){}]*)\]\s*(?=of\b|=(?!=)|\)\s*=>)/g)].map((match) => match[1]);
  for (const [open, { table }] of tests) {
    const { parts } = calls.get(open);
    if (!table && WORDS.test(text.slice(...parts[0])) && !raw.slice(...parts[0]).includes('${')) continue;
    for (const part of parts.slice(1)) {
      const said = text.slice(...part);
      const named = /^[\w$.]+$/.test(said);
      if (!named && !FUNCTION.test(said)) continue;
      within.add(stepsAt(open));
      if (named) keys.add(said.split('.').pop());
      for (const [, name] of said.matchAll(/([\w$]+)\s*\(/g)) keys.add(name);
      const taken = /^(?:async\b\s*)?(?:function\b[^(]*)?\(([^()]*)\)/.exec(said);
      if (taken) lists.push(taken[1]);
    }
  }
  return { keys, within, places: new Set(lists.flatMap((list) => list.split(',').flatMap((name, index) => (keys.has(/^\s*([\w$]*)/.exec(name)[1]) ? [index] : [])))) };
}

/**
 * What the row at `open` of a table holds that a test runs, each as [from, to]. Among steps that is one a test there runs.
 * Where nothing in the file tells how its rows are run, that is each function in one outside any test.
 */
function rowParts(read, open) {
  const { text, inside, runs, stepsAt } = read;
  const among = stepsAt(open);
  if (text[inside[open]] !== '[' || !'[{'.includes(text[open]) || (among && !runs.within.has(among))) return [];
  return partsOf(read, open).flatMap(([from, to], index) => {
    const key = text[open] === '{' ? /^([\w$]+)\s*(?::\s*|$)/.exec(text.slice(from, to)) : null;
    if (text[open] === '{' && !key) return [];
    const at = from + (key && key[0].includes(':') ? key[0].length : 0);
    const said = text.slice(at, to);
    const run = key ? runs.keys.has(key[1]) : index > 0 && runs.places.has(index);
    return run || (runs.keys.size === 0 && FUNCTION.test(said)) ? [[at, to]] : [];
  });
}

module.exports = { FUNCTION, NAMED, PLAIN, WORDS, before, partsOf, rowParts, rowsRun, testsIn };
