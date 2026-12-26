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
 *                        base brought in since, and no test of the file that ran is gone, by its title and its code, in whose
 *                        place the line stands or whose steps are much the same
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

/** What the test `one` runs, each its `code` (run-test-bodies.cjs) and its `words`, none a number or one that only says how. */
function stepsOf({ read, call }) {
  if (!read.stepsIn) {
    read.stepsIn = new Map();
    for (const { open, code, from, to } of bodiesIn(read)) {
      if (code === '') continue;
      if (!read.stepsIn.has(open)) read.stepsIn.set(open, []);
      read.stepsIn.get(open).push({ code, words: (read.raw.slice(from, to).match(/(?<![\w$])[A-Za-z_$][\w$]*/g) || []).filter((word) => !/^(?:async|await|return|function)$/.test(word)) });
    }
  }
  return read.stepsIn.get(call.open) || [];
}

/** Whether two lists of words have half of them in common, as git asks of a file that moved. */
function muchAlike(words, others) {
  const left = new Map();
  for (const word of words) left.set(word, (left.get(word) || 0) + 1);
  const common = others.filter((word) => left.set(word, (left.get(word) || 0) - 1).get(word) >= 0).length;
  return 4 * common >= words.length + others.length;
}

/** The tests of the file at the item's start, none that holds others, whose code runs less often since, there and anywhere. */
function goneIn({ at, from, file, was, tally }) {
  const [old, now] = [at(from, was), at('', file)];
  const ran = (states) => states.slice(0, OFF).reduce((sum, times) => sum + times, 0);
  const { all, starts } = namedIn(old);
  return all.filter((one, index) => !(starts[index + 1] < one.call.end)).map((one) => ({ ...one, steps: stepsOf(one) }))
    .filter(({ steps }) => steps.every(({ code }) => ran(count(now, code)) < ran(count(old, code)) && ran(tally(code)[1]) < ran(tally(code)[0])));
}

/**
 * Whether `skip` mutes one of `gone`, tests that ran at the item's start: the test it stands on, under the name and with the steps
 * a sibling gave it. No line tells so, but that it is written in its place, by the `hunks` of the diff since, or that the
 * steps of the tests `under` it are much the same.
 */
function overLive(item, now, skip, under, { gone, hunks }) {
  const [first, last] = [skip.from, skip.mark].map(now.lineOf);
  const over = hunks.filter(({ to, added }) => to <= last && to + added > first);
  const steps = under.flatMap(stepsOf);
  return gone.some((one) => {
    if (mutedAs(one, skip, now) || (one.title !== null && !ranBefore(item, one.title, skip))) return false;
    const [start, end] = [one.call.start, one.call.end].map(one.read.lineOf);
    return over.some(({ from, removed }) => end >= from && start < from + removed) || one.steps.some(({ words }) => steps.some((other) => muchAlike(words, other.words)));
  });
}

/** The base's words for the skip of its test `one`: from where that call begins to where it says so. */
function wordsOf({ read, call }) {
  const { from, to, mark } = read.skipsOver(call.open).find(({ state }) => state === read.state[call.open]);
  const [first, last] = [to === read.text.length ? mark : from, mark].map(read.lineOf);
  return read.lines.slice(first - 1, last).map((row) => row.trim()).join(' ');
}

/** What the base says of the test that `skip` of `now` is written on, where that puts back what the base has, else null. */
function putBack(item, now, skip, tips, since) {
  const { all, starts } = namedIn(now);
  const under = all.slice(before(starts, skip.from), before(starts, skip.to));
  const own = under.find(({ call }) => (skip.call === undefined ? call.start === skip.from : call.open === skip.call));
  if (skip.state === 0 || !own) return null;
  const held = tips.filter((reads) => alikeIn(reads, own).length > 0);
  if (held.length === 0 || !held.every((reads) => heldBy(reads, own, under, skip, now))) return null;
  if (under.some(({ title }) => title !== null && ranBefore(item, title, skip)) || overLive(item, now, skip, under, since())) return null;
  return wordsOf(alikeIn(held[0], own).find((one) => mutedAs(one, skip, now)));
}

/**
 * The lines among `lines` of a test file on which the item puts back a skip the base has, by their number, each with the
 * base's words for it. `item` holds `git` and what `codeOver` gives (run-test-changes.cjs), the `file`, `was`, where it stood at `from`,
 * the item's start, `every` file of tests the item changed, the fold `ranges` since, and `tips`, as `baseTips` gives them.
 */
function broughtBack(item, lines) {
  const { git, at, from, file, was, tips } = item;
  const now = at('', file);
  const held = tips.map((tip) => [...new Set([file, was])].map((path) => at(tip, path)));
  if (![now, at(from, was), ...held.flat()].every(({ whole }) => whole)) return new Map();
  let read = null;
  const since = () => {
    if (read === null) {
      const patch = at(from, was).raw === '' ? '' : git(['diff', '-U0', '--inter-hunk-context=0', '--no-color', '--no-ext-diff', '--no-textconv', `${from}:${was}`, `:0:${file}`]);
      const hunks = [...patch.matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)].map(([, ...said]) => said.map((many) => Number(many ?? 1)))
        .map(([old, removed, to, added]) => ({ from: old, removed, to, added }));
      read = { gone: goneIn(item), hunks };
    }
    return read;
  };
  const on = new Map(lines.map((line) => [line, []]));
  for (const skip of now.skips) if (on.has(now.lineOf(skip.mark))) on.get(now.lineOf(skip.mark)).push(skip);
  const found = new Map();
  for (const line of lines) {
    if (ALONE.test(now.text.slice(now.starts[line - 1], now.starts[line]))) continue;
    const said = on.get(line).map((skip) => putBack(item, now, skip, held, since));
    if (said.length > 0 && said.every((words) => words !== null)) found.set(line, said[0]);
  }
  return found;
}

module.exports = { baseTips, broughtBack };
