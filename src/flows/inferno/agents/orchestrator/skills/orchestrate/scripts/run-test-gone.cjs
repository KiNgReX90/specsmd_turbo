'use strict';

/**
 * The tests that ran before an item and run no more, anywhere in the test files it changed (run-test-changes.cjs): one that
 * comes back under a skip has the name and the steps the item gives it, and no line tells which one it was.
 *
 * What ran is what the item's start held and what each fold of the base brought in since, less what a fold took out. A test
 * is gone when its title runs less often, or the words for one that is no literal, and a step of it too. A row of a table
 * (run-test-ran-rows.cjs) is a test: it is gone when the tables hold it less often and its title runs less often, or, where no title
 * shows, a row with its literals.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { bodiesIn, count } = require('./run-test-bodies.cjs');
const { MAY_RUN, OFF } = require('./run-test-calls.cjs');
const { unquoted } = require('./run-test-code.cjs');
const { ranRows } = require('./run-test-ran-rows.cjs');
const { NAMED, WORDS, before } = require('./run-test-rows.cjs');

/** Up to each of the states a test may run in, from the one that surely does. */
const WAYS = [0, 1, MAY_RUN];
const NONE = [0, 0, 0];

/**
 * The tests and groups of a file `read` (run-test-calls.cjs), in order, each with its `call`, `title`, null when that is no
 * whole literal, `path`, that title behind those of the groups around it, and `group`, whether it holds others: `all` of
 * them, `starts`, where each begins, and `by`, those of one path and of one title.
 */
function namedIn(read) {
  if (read.named) return read.named;
  const { raw, text, calls, tests } = read;
  const [all, around, by] = [[], [], new Map()];
  for (const call of calls.values()) {
    const { names: [name, how], parts: [first], open, start, end } = call;
    if (!first || !(tests.has(open) || (NAMED.test(name) && how === 'todo'))) continue;
    while (around.length > 0 && around[around.length - 1].end < start) around.pop();
    const said = raw.slice(...first);
    const title = WORDS.test(text.slice(...first)) && !said.includes('${') ? unquoted(said) : null;
    around.push({ end, title: title ?? said });
    const one = { read, call, title, path: JSON.stringify(around.map((each) => each.title)), group: tests.has(open) && tests.get(open).group };
    all.push(one);
    if (title === null) continue;
    for (const key of [one.path, title]) {
      if (!by.has(key)) by.set(key, []);
      by.get(key).push(one);
    }
  }
  read.named = { all, starts: all.map(({ call }) => call.start), by };
  return read.named;
}

/** How the tests and groups by `title` stand in a file: each with the skips over it, by when they hold. */
function standing(read, title) {
  return JSON.stringify((namedIn(read).by.get(title) || []).map(({ call: { open } }) => [read.state[open],
    ...read.skipsOver(open).map(({ state, when, value }) => `${state} ${when} ${value === null ? '' : read.raw.slice(...value).replace(/\s+/g, '')}`)].join('; ')).sort());
}

/** The whole literals of a file, in order: `places`, where each stands, and `said`, what each says. The title of a test, in its call or in a row of a table, is one. */
function literalsIn(read) {
  if (read.literals) return read.literals;
  read.literals = { places: [], said: [] };
  for (const { 0: held, index } of read.text.matchAll(/(['"`])\s*\1/g)) {
    read.literals.places.push(index);
    read.literals.said.push(unquoted(read.raw.slice(index, index + held.length)));
  }
  return read.literals;
}

/** The literals of a file that stand from `from` to `to`, each as [what it says, where it stands]. */
function literalsFrom(read, { from, to }) {
  const { places, said } = literalsIn(read);
  return places.slice(before(places, from), before(places, to + 1)).map((place, index) => [said[before(places, from) + index], place]);
}

/** The code of each thing the test `one` runs (run-test-bodies.cjs), none of an empty body. */
function stepsOf({ read, call }) {
  if (!read.stepsIn) {
    read.stepsIn = new Map();
    for (const { open, code } of bodiesIn(read)) {
      if (code === '') continue;
      if (!read.stepsIn.has(open)) read.stepsIn.set(open, []);
      read.stepsIn.get(open).push(code);
    }
  }
  return read.stepsIn.get(call.open) || [];
}

/** What a file that does not read as code may run by the title `title`: how often that stands there between quotes, and how often outside a comment too. */
function quotedIn(read, title) {
  read.quoted ??= [read.raw, read.raw.replace(/\/\*[^]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1')].map((text) => text.replace(/\\(['"`])/g, '$1'));
  return read.quoted.map((text) => ['\'', '"', '`'].reduce((sum, quote) => sum + text.split(`${quote}${title}${quote}`).length - 1, 0));
}

/** What of a file is counted, by kind, each as [key, state]: `said`, what a title may stand in, `title`, those that surely are one, `words`, those of a title that is no literal, `row` and `rowWords`. */
const KINDS = {
  said: (read) => [...literalsIn(read).said.map((said, index) => [said, read.state[literalsIn(read).places[index]]]), ...ranRows(read).rows.flatMap(({ title, own, state }) => (title === null || own ? [] : [[title, state]]))],
  title: (read) => {
    const named = namedIn(read).all.filter(({ title }) => title !== null);
    // A call of a function that holds a test is read as a test by its title and as a row: it runs once.
    const told = new Set(named.map(({ title, call }) => `${call.open}:${title}`));
    return [...named.map(({ title, call }) => [title, read.state[call.open]]), ...ranRows(read).rows.flatMap(({ title, state, place }) => (title === null || told.has(`${place}:${title}`) ? [] : [[title, state]]))];
  },
  words: (read) => namedIn(read).all.flatMap(({ title, path, call }) => (title === null ? [[path, read.state[call.open]]] : [])),
  row: (read) => ranRows(read).rows.map(({ code, state }) => [code, state]),
  rowWords: (read) => ranRows(read).rows.map(({ words, state }) => [words, state]),
};

/**
 * What ran in the test files `every` of an item and runs no more, read by `at` (codeOver in run-test-changes.cjs), from `from`, the
 * item's start, with the fold `ranges` since. A `place` is a skip of the item's tree, { file, from, to, titles }: what stands under it
 * is no run, and a test by one of its titles may be the one that is gone also where that title runs on.
 */
function ranOver({ at, from, every, ranges }) {
  const states = [from, ...ranges.map(({ tip }) => tip)];
  const all = [...new Set(['', from, ...ranges.flatMap(({ held, tip }) => [held, tip])])];
  const tallies = new Map();
  /** How often each key of a kind stands in the files of a state, up to each of WAYS. */
  const tallied = (kind, state) => {
    const key = `${kind}:${state}`;
    if (!tallies.has(key)) {
      const counts = new Map();
      for (const path of every) {
        for (const [said, how] of KINDS[kind](at(state, path))) {
          if (!counts.has(said)) counts.set(said, [0, 0, 0]);
          for (const way of WAYS) if (how <= way) counts.get(said)[way] += 1;
        }
      }
      tallies.set(key, counts);
    }
    return tallies.get(key);
  };
  /** Whether `now` is less than what `times` gives of the start and the folds, one of which `held` more than it leaves only where that is `told`. */
  const lessThan = (now, times, told) => now < ranges.reduce((sum, { held, tip }) => sum + (told ? times(tip) - times(held) : Math.max(0, times(tip) - times(held))), times(from));
  /** Whether what `key` says of a kind runs less often now than it ran, up to one of the states a test may run in, `besides` left out. */
  const less = (kind, key, { besides = NONE, told = true } = {}) => WAYS.some((way) => lessThan((tallied(kind, '').get(key) || NONE)[way] - besides[way], (state) => (tallied(kind, state).get(key) || NONE)[way], told));

  // A text that does not read as code may run each title it holds.
  const torn = every.filter((path) => all.some((state) => !at(state, path).whole));
  const quoted = (state, title, way) => torn.reduce((sum, path) => sum + quotedIn(at(state, path), title)[way], 0);
  const lessQuoted = (title, way, told) => torn.length > 0 && lessThan(quoted('', title, way), (state) => quoted(state, title, way), told);

  /**
   * Whether fewer tests by the title `title` run now, beside what stands under `place`, than ran, up to one of the states a test may
   * run in. One that ran and that a fold took out or muted counts as well, unless that is `told`: the item may bring that mute in.
   */
  const titleLess = (title, place = null, told = false) => {
    const read = place && at('', place.file);
    const under = !place ? [] : literalsFrom(read, place).filter(([said]) => said === title).map(([, where]) => read.state[where]);
    return lessQuoted(title, 0, told) || lessQuoted(title, 1, told) || less('said', title, { besides: WAYS.map((way) => under.filter((how) => how <= way).length), told });
  };

  /** How often `code` runs in a state. */
  const ranIn = (state, code) => every.reduce((sum, path) => count(at(state, path), code).slice(0, OFF).reduce((ran, times) => ran + times, sum), 0);
  const known = new Map();
  const codeLess = (code) => {
    if (!known.has(code)) known.set(code, lessThan(ranIn('', code), (state) => ranIn(state, code), true));
    return known.get(code);
  };
  // Where a file reads by the line, a test in a comment has its steps still.
  const stepLess = (one) => stepsOf(one).some(codeLess) || (one.title !== null && !lessQuoted(one.title, 0, true) && lessQuoted(one.title, 1, true));

  let held = null;
  /** The tests that ran, none that holds others, and the rows, each with the `state` and the `file` it is of, and the tests by their titles. */
  const ran = () => {
    if (held) return held;
    const tests = states.flatMap((state) => every.flatMap((path) => {
      const { all: named, starts } = namedIn(at(state, path));
      return named.filter((one, index) => !(starts[index + 1] < one.call.end)).map((one) => ({ ...one, state, file: path }));
    }));
    const rows = states.flatMap((state) => every.flatMap((path) => ranRows(at(state, path)).rows.map((row) => ({ ...row, state, file: path }))));
    const by = new Map();
    for (const one of tests) if (one.title !== null) by.set(one.title, [...(by.get(one.title) || []), one]);
    held = { tests, rows, by };
    return held;
  };

  /** Whether the test `one`, whose title is no literal, may be gone by it: not while each title its rows gave it runs on. */
  const wordsLess = ({ read, call, path }, told) => (!told || less('words', path)) && (ranRows(read).titled.get(call.open) || [null]).some((title) => title === null || less('title', title));
  const rowLess = ({ code, title, words }, told) => less('row', code, { told }) && (title === null ? less('rowWords', words, { told }) : less('title', title, { told }));
  const goneAnyway = new Map();
  /** The tests and rows that are gone: beside what stands under `place`, or, without one, from what the folds left as well. */
  const gone = (place = null) => {
    const told = place === null;
    const { tests, rows, by } = ran();
    if (!goneAnyway.has(told)) goneAnyway.set(told, [...tests.filter((one) => (one.title === null ? wordsLess(one, told) : titleLess(one.title, null, told)) && stepLess(one)), ...rows.filter((one) => rowLess(one, told))]);
    if (told) return goneAnyway.get(told);
    const besides = place.titles.flatMap((title) => (by.get(title) || []).filter(stepLess));
    return [...new Set([...goneAnyway.get(told), ...besides, ...rows.filter(({ code, title }) => place.titles.includes(title) && less('row', code, { told }))])];
  };

  /** How often the title of the row `one` runs in a state, or a row with its literals, up to each of WAYS. */
  const rowIn = ({ title, words }, state) => tallied(title === null ? 'rowWords' : 'title', state).get(title ?? words) || NONE;
  /** Whether a test, a group or a row went by `title` where the item began, or a fold or a landing brought one that did. What the item's own tree held when that came is no other's. */
  const stood = (title) => tallied('title', from).has(title) || ranges.some(({ held, tip }) => tallied('title', tip).has(title) && !tallied('title', held).has(title));
  return { every, ranges, gone, ranIn, rowIn, stood, titleLess };
}

module.exports = { namedIn, ranOver, standing, stepsOf };
