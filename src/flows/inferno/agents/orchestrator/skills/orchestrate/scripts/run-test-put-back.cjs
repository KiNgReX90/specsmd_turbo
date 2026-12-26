'use strict';

/**
 * A test the item puts back, skipped as the base has it (run-test-changes.cjs). A sibling of the item took that test out,
 * so nothing at the item's start tells that its skip is an old one: the base does. A line of the item is no switch-off
 * where all of this holds:
 *
 *   the base skips it    the base skips the test as much as the line does, by its title and those of the groups around it, or
 *                        by its title alone where it stands in none of those, as often as the file has it now, and runs no
 *                        more of that name than the file does
 *   nothing ran it       of every title under the line, as many run beside it as ran at the item's start and as folds of the
 *                        base brought in since, and no test that ran is gone from the test files of the item, by its title and
 *                        its steps, but one the base runs too, beside the test with the very steps the item puts back
 *   it covers no more    a group holds no test the base's does not, but new ones under a guard, and beside its tests nothing
 *                        else than the base's
 *
 * The base is read as the item's tree holds it (`baseTips`), so what it did since is no reason, and where the tree holds
 * two lines of it, both have to say so. A file that does not read as code to its end (run-test-calls.cjs) puts nothing back.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const lib = require('./run-lib.cjs');
const { bodiesIn, count } = require('./run-test-bodies.cjs');
const { MAY_RUN, OFF, bareAt } = require('./run-test-calls.cjs');
const { unquoted } = require('./run-test-code.cjs');
const { NAMED, WORDS, before } = require('./run-test-rows.cjs');

/** A call that mutes every other test. */
const ALONE = /(?<![\w$.])f(?:it|describe)\s*\(/;

/**
 * The newest commits of the base `base` that the tree holds, with the fold `ranges` since the item's start (run-fold.cjs),
 * none of them part of another: what a stale branch says of the base is no word of it. A landing is no base, and on the
 * base branch itself the base holds the item's own commits, so there nothing is the base's word.
 */
function baseTips(tree, base, ranges) {
  if (!base || lib.currentBranch(tree) === base) return [];
  const held = [base, `origin/${base}`].map((ref) => lib.git(tree, ['merge-base', 'HEAD', ref], { tolerate: true }));
  const tips = [...new Set([...held, ...ranges.filter(({ landing }) => !landing).map(({ tip }) => tip)].filter(Boolean))];
  return tips.length < 2 ? tips : lib.gitLines(tree, ['merge-base', '--independent', ...tips]);
}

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

/** Where each whole literal of a file stands, by what it says: the title of a test, in its call or in a row of a table, is one. */
function literalsIn(read) {
  if (read.literals) return read.literals;
  read.literals = new Map();
  for (const { 0: held, index } of read.text.matchAll(/(['"`])\s*\1/g)) {
    const said = unquoted(read.raw.slice(index, index + held.length));
    if (!read.literals.has(said)) read.literals.set(said, []);
    read.literals.get(said).push(index);
  }
  return read.literals;
}

/** The code of `[from, to]` of a file as it is written, bare of its spaces. */
const written = ({ raw }, from, to) => raw.slice(from, to).replace(/\s+/g, '');

/** What tells when a computed skip of a file skips: its condition, or its whole test where no condition shows. */
const whenOf = (read, { value, when, from, to }) => (value === null ? written(read, from, to) : `${when} ${written(read, ...value)}`);

/** Whether the test `one` of the base is skipped as much as `skip` of the file `now` does. */
function mutedAs({ read, call }, skip, now) {
  const state = read.state[call.open];
  if (state !== MAY_RUN || skip.state !== MAY_RUN) return state === OFF || state === skip.state;
  return read.skipsOver(call.open).some((over) => over.state === MAY_RUN && whenOf(read, over) === whenOf(now, skip));
}

/** What a group runs beside the tests it holds by a title: hooks, tables, and calls of the host's own that may hold tests. */
function besideTests({ read, call }) {
  const { all, starts } = namedIn(read);
  const inner = all.slice(before(starts, call.start + 1), before(starts, call.end)).filter(({ title }) => title !== null);
  return call.parts.slice(1).filter((part) => read.text[part[0]] !== '{').map(([from, to]) => {
    const said = [];
    let at = from;
    for (const { call: { start, end } } of inner) {
      if (start < at || end > to) continue;
      said.push(bareAt(read, [at, start]));
      at = end + 1;
    }
    return [...said, bareAt(read, [at, to])].join('');
  }).join(',');
}

/** The tests in `reads` that go by the path of `one`, or by its title where none does. */
function alikeIn(reads, { path, title }) {
  const named = (key) => reads.flatMap((read) => namedIn(read).by.get(key) || []);
  const there = named(path);
  return there.length > 0 ? there : named(title);
}

/** Whether the base's file, as `reads` has it, skips each test of `under`, those `skip` stands over in `now`, as much, `own` the one it is written on. */
function heldBy(reads, own, under, skip, now) {
  return under.filter(({ title }) => title !== null).every((one) => {
    const theirs = alikeIn(reads, one);
    // A new test under a guard mutes nothing, and a new step of a test is that test's.
    if (theirs.length === 0) return !one.group && (skip.state === MAY_RUN || !own.group);
    const ours = namedIn(now).by.get(theirs[0].path === one.path ? one.path : one.title);
    const [skipped, held] = [ours, theirs].map((some) => some.filter((each) => mutedAs(each, skip, now)).length);
    return held >= skipped && ours.length - skipped >= theirs.length - held && (!one.group || theirs.some((each) => besideTests(each) === besideTests(one)));
  });
}

/**
 * Whether fewer tests by the title `title` run now, beside those `skip` stands over, than ran at the item's start and came
 * with a fold since, up to one of the states a test may run in. One that ran then and that a fold muted counts as well.
 */
function ranBefore({ at, from, file, every, ranges }, title, skip) {
  const states = [from, ...ranges.flatMap(({ held, tip }) => [held, tip])];
  // A text that does not read as code may run each title it holds.
  const plain = (read) => { read.plain ??= read.raw.replace(/\\(['"`])/g, '$1'); return read.plain; };
  if (states.some((state) => every.some((path) => !at(state, path).whole && plain(at(state, path)).includes(title)))) return true;
  const runs = (state, upTo) => every.reduce((sum, path) => {
    const read = at(state, path);
    return sum + (literalsIn(read).get(title) || [])
      .filter((place) => read.state[place] <= upTo && !(state === '' && path === file && place >= skip.from && place <= skip.to)).length;
  }, 0);
  return [0, 1, MAY_RUN].some((upTo) => runs('', upTo) < ranges.reduce((sum, { held, tip }) => sum + Math.max(0, runs(tip, upTo) - runs(held, upTo)), runs(from, upTo)));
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

/** How often the test files `every` run `code` in `state`, by `at`. */
const ranIn = ({ at, every }, state, code) => every.reduce((sum, path) => count(at(state, path), code).slice(0, OFF).reduce((all, times) => all + times, sum), 0);

/**
 * The tests of the item's start, and those a fold brought in since, one of whose steps runs less often now, each with
 * the `state` it is of. None holds others, and one without steps runs nothing.
 */
function goneIn(item) {
  const { at, from, every, ranges } = item;
  const known = new Map();
  const less = (code) => {
    if (!known.has(code)) {
      const ran = ranges.reduce((sum, { held, tip }) => sum + ranIn(item, tip, code) - ranIn(item, held, code), ranIn(item, from, code));
      known.set(code, ranIn(item, '', code) < ran);
    }
    return known.get(code);
  };
  return [from, ...ranges.map(({ tip }) => tip)].flatMap((state) => every.flatMap((path) => {
    const { all, starts } = namedIn(at(state, path));
    return all.filter((one, index) => !(starts[index + 1] < one.call.end) && stepsOf(one).some(less)).map((one) => ({ ...one, state }));
  }));
}

/**
 * Whether a test that ran, at the item's start or since a fold brought it in, is gone from its test files, by its steps and
 * its title, or by the words for one that is no literal: it may stand anywhere under a new name. `item` is one as `broughtBack`
 * takes it.
 */
function liveGone(item) {
  const { at, from, every, ranges } = item;
  const runs = (state, path) => every.flatMap((file) => namedIn(at(state, file)).all)
    .filter((one) => one.path === path && one.read.state[one.call.open] === 0).length;
  return goneIn(item).some(({ title, path }) => (title !== null ? ranBefore(item, title, { from: -1, to: -1 })
    : runs('', path) < ranges.reduce((sum, { held, tip }) => sum + runs(tip, path) - runs(held, path), runs(from, path))));
}

/**
 * Whether each base in `tips` runs the test `one` as well, as often as its `state` did, by its title or, where that is no
 * literal, by its steps.
 */
function baseRuns(item, tips, one, skip, now) {
  const runs = (state) => (one.title === null ? Math.min(...stepsOf(one).map((code) => ranIn(item, state, code)))
    : item.every.flatMap((path) => namedIn(item.at(state, path)).by.get(one.title) || []).filter((each) => !mutedAs(each, skip, now)).length);
  return tips.every((tip) => runs(tip) >= runs(one.state));
}

/**
 * Whether `skip` may mute one of `gone`, tests that ran: one of `under`, those it stands over, `own` the one it is written
 * on, by the name and with the steps a sibling gave it. No line tells so, so any test that is gone may be it, but one the
 * base runs beside `own`, where that has the steps of one of `theirs`, what the base has for it.
 */
function overLive(item, now, skip, under, own, theirs, gone) {
  const asHeld = theirs.some((each) => stepsOf(each).join() === stepsOf(own).join());
  return gone.some((one) => !mutedAs(one, skip, now) && !(asHeld && baseRuns(item, item.tips, one, skip, now))
    // By a title that still runs it is there with other steps, but where a test under the skip has that title as well.
    && (one.title === null || under.some(({ title }) => title === one.title) || ranBefore(item, one.title, skip)));
}

/** The base's words for the skip of its test `one`: from where that call begins to where it says so. */
function wordsOf({ read, call }) {
  const { from, to, mark } = read.skipsOver(call.open).find(({ state }) => state === read.state[call.open]);
  const [first, last] = [to === read.text.length ? mark : from, mark].map(read.lineOf);
  return read.lines.slice(first - 1, last).map((row) => row.trim()).join(' ');
}

/** What the base says of the test that `skip` of `now` is written on, where that puts back what the base has, else null. */
function putBack(item, now, skip, tips, gone) {
  const { all, starts } = namedIn(now);
  const under = all.slice(before(starts, skip.from), before(starts, skip.to));
  const own = under.find(({ call }) => (skip.call === undefined ? call.start === skip.from : call.open === skip.call));
  if (skip.state === 0 || !own) return null;
  const held = tips.filter((reads) => alikeIn(reads, own).length > 0);
  if (held.length === 0 || !held.every((reads) => heldBy(reads, own, under, skip, now))) return null;
  const theirs = alikeIn(held[0], own);
  if (under.some(({ title }) => title !== null && ranBefore(item, title, skip)) || overLive(item, now, skip, under, own, theirs, gone())) return null;
  return wordsOf(theirs.find((one) => mutedAs(one, skip, now)));
}

/**
 * The lines among `lines` of a test file on which the item puts back a skip the base has, by their number, each with the
 * base's words for it. `item` holds `at` of `codeOver` (run-test-changes.cjs), the `file`, `was`, where it stood at `from`,
 * the item's start, `every` file of tests the item changed, the fold `ranges` since, and `tips`, as `baseTips` gives them.
 */
function broughtBack(item, lines) {
  const { at, from, file, was, tips } = item;
  const now = at('', file);
  const held = tips.map((tip) => [...new Set([file, was])].map((path) => at(tip, path)));
  if (![now, at(from, was), ...held.flat()].every(({ whole }) => whole)) return new Map();
  let read = null;
  const gone = () => { read ??= goneIn(item); return read; };
  const on = new Map(lines.map((line) => [line, []]));
  for (const skip of now.skips) if (on.has(now.lineOf(skip.mark))) on.get(now.lineOf(skip.mark)).push(skip);
  const found = new Map();
  for (const line of lines) {
    if (ALONE.test(now.text.slice(now.starts[line - 1], now.starts[line]))) continue;
    const said = on.get(line).map((skip) => putBack(item, now, skip, held, gone));
    if (said.length > 0 && said.every((words) => words !== null)) found.set(line, said[0]);
  }
  return found;
}

module.exports = { baseTips, broughtBack, liveGone };
