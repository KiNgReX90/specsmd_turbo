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
/** The const a list is given to, up to that list. */
const CONST_LIST = /\b(?:export\s+)?(?:const|let|var)\s+([\w$]+)\s*(?::[^=;\n]*)?=\s*$/;
/** What says of a list what type it is, up to the end of its statement: no test is called there. */
const TYPED = /^(?:\s*\b(?:as|satisfies)\b(?:\{[^{}()]*\}|[^;\n(){}])*)+/;
/** A test by its own name, as against a group of them. */
const SINGLE = /^[xf]?(?:it|test|specify)$/;
const HOOK = /^(?:before|after)(?:Each|All)?$/;
const MOCK = /^(?:vi|jest)$|mock/i;
/** An options object that names a skip or a todo. */
const SKIPPING = /^\{[^]*\b(?:skip|todo)\b/;
/** What stands before a call whose value is used, also as what a function of a const or a helper gives, or before one that makes an object: no test is called so. */
const VALUE = /(?:(?:[=,(:[?&|!.+]|\breturn|=\s*(?:async\b\s*)?(?:\([^()]*\)|[\w$]+)\s*=>)\s*(?:await\s+)?|\bnew\s+)$/;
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
 * the `own` name of one, over a `table` and as a `group` of them, and `steps`, the stretches that hold the steps of one test or of a hook, in order and apart.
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
        if (parts.length > 1 || parts.some(whole)) tests.set(open, { own: true, table, group: !SINGLE.test(word) });
        one = SINGLE.test(word);
      } else if (!among && parts.length > 1 && (WORDS.test(text.slice(...parts[0])) || parts.slice(1).some((part) => whole(part) || SKIPPING.test(text.slice(...part)))) && !callee.some((name) => MOCK.test(name))
        && !VALUE.test(text.slice(Math.max(0, start - 120), start))) {
        one = before(starts, start) === before(starts, to);
        tests.set(open, { own: false, table: false, group: !one });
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

/** The last character of `text` before `at` that says something. */
const lastSaid = (text, at) => at - /\s*(?:\bawait\s*)?$/.exec(text.slice(Math.max(0, at - 80), Math.max(0, at)))[0].length - 1;

/** Where the head of the loop opens in which the call of a test at `start` stands itself, behind that head or in its block, or undefined. */
const loopOver = ({ text, open: opens, inside }, start) => opens.get(lastSaid(text, start)) ?? opens.get(lastSaid(text, inside[start]));

/**
 * What an item writes again that gives the list at `open` of a file a skip for a new row, as [from, to]: the list with the const
 * it is given to, and for each test over it its loop up to the end of the line on which what the test runs begins.
 */
function loopsOf(read, open) {
  const { text, close, calls, tests } = read;
  const back = Math.max(0, open - 200);
  const given = CONST_LIST.exec(text.slice(back, open));
  const over = given && new RegExp(`\\bof\\s+${given[1].replaceAll('$', '\\$')}\\s*$`);
  const loops = [];
  for (const at of tests.keys()) {
    const { start, end, parts } = calls.get(at);
    const head = loopOver(read, start);
    if (head === undefined || !(over ? over.test(text.slice(head, close.get(head))) : head < open && open < close.get(head))) continue;
    const run = parts.find((part) => FUNCTION.test(text.slice(...part)));
    const line = run ? text.indexOf('\n', run[0]) : -1;
    loops.push([head - /(?:\bfor\s*(?:await\s*)?)?$/.exec(text.slice(Math.max(0, head - 80), head))[0].length, line < 0 ? end + 1 : Math.min(end + 1, line)]);
  }
  const end = close.get(open) + 1;
  const [typed] = TYPED.exec(text.slice(end, end + 400)) || [''];
  return { list: [given ? back + given.index : open, end + typed.length], loops };
}

/**
 * The rows of the table a loop reads, where the call of a test at `start` stands in that loop itself and `value`, its skip, is
 * what the loop reads of a row, by its place or by the name `skip`: each with `at`, `skip`, where the row says so, or null for
 * nothing, undefined or false, and `parts`, all else it holds. Null where the file does not show all of that, or where no row runs.
 */
function tableRows(read, start, value) {
  const { text, close } = read;
  const head = loopOver(read, start);
  if (head === undefined) return null;
  const end = close.get(head);
  const [lead, said = '', name] = /^\s*(?:const|let|var)\s+(\{[^{}]*\}|\[[^[\]]*\]|[\w$]+)\s+of\b\s*(?:([\w$]+)\s*$)?/.exec(text.slice(head + 1, end)) || [];
  const [, one, field] = /^(?:([\w$]+)\.)?([\w$]+)$/.exec(text.slice(...value)) || [];
  const place = said.slice(1, -1).split(',').findIndex((each) => each.trim() === field);
  const placed = said.startsWith('[');
  if ((one ? said !== one : place < 0) || (!placed && field !== 'skip')) return null;
  let list = head + 1 + lead.length;
  if (name) {
    // A table by a name is read where it is given its list, when nothing but the loop uses that name.
    const word = `(?<![\\w$.])${name.replaceAll('$', '\\$')}(?![\\w$])`;
    const given = new RegExp(`${word}\\s*(?::[^=;\\n]*)?=\\s*(?=\\[)`).exec(text);
    if (!given || text.match(new RegExp(word, 'g')).length !== 2) return null;
    list = given.index + given[0].length;
  }
  // What is called on the list may give other rows.
  if (name ? /^\s*[.[(]/.test(text.slice(close.get(list) + 1, close.get(list) + 80)) : close.get(list) !== lastSaid(text, end)) return null;
  const rows = [];
  for (const at of partsOf(read, list)) {
    if (close.get(at[0]) !== at[1] - 1) return null;
    const held = partsOf(read, at[0]);
    if (held.some(([from]) => text[from] === '.')) return null;
    const part = placed ? held[place] : held.find((each) => /^skip\s*(?::|$)/.test(text.slice(...each)));
    const skip = part && [part[0] + (placed ? 0 : /^(?:skip\s*:\s*)?/.exec(text.slice(...part))[0].length), part[1]];
    rows.push({ at, skip: skip && !/^(?:false|undefined)$/.test(text.slice(...skip)) ? skip : null, parts: held.filter((each) => each !== part) });
  }
  return rows.some(({ skip }) => skip === null) ? rows : null;
}

module.exports = { FUNCTION, NAMED, PLAIN, WORDS, before, lastSaid, loopsOf, partsOf, rowParts, rowsRun, tableRows, testsIn };
