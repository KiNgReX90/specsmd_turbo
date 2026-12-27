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
const { bodiesIn, bodyOf } = require('./run-test-bodies.cjs');
const { MAY_RUN, OFF, bareAt } = require('./run-test-calls.cjs');
const { namedIn, stepsOf } = require('./run-test-gone.cjs');
const { before } = require('./run-test-rows.cjs');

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
 * Whether each base in `tips` runs the test or the row `one` as well, as often as its `state` did, by its title or, where that is
 * no literal, by its steps.
 */
function baseRuns({ at, tips, ran }, one, skip, now) {
  const runs = (state) => (!one.call ? ran.rowIn(one, state) : one.title === null ? stepsOf(one).map((code) => ran.ranIn(state, code))
    : [ran.every.flatMap((path) => namedIn(at(state, path)).by.get(one.title) || []).filter((each) => !mutedAs(each, skip, now)).length]);
  return tips.every((tip) => runs(tip).every((times, index) => times >= runs(one.state)[index]));
}

/** What makes a piece of code a step, and no name or value by itself: it calls, sets, awaits, returns or throws something. */
const STEP = /[\w$\])]\(|[\w$\])]=(?![=>])|^(?:await|return|throw)/;

/**
 * The steps a test says in its own bodies, each up to a `;`, a brace or the end of its line, bare of what a formatter
 * changes. None where a body stands elsewhere.
 */
function saidIn({ read, call }) {
  read.saidBy ??= new Map();
  if (!read.saidBy.has(call.open)) {
    const own = bodiesIn(read).filter(({ open }) => open === call.open);
    const said = own.some(({ made }) => made) ? [] : own.map(({ from, to }) => bodyOf(read, [from, to])).flatMap(([from, to]) => [...read.text.slice(from, to).matchAll(/[^;{}\n]+/g)]
      .map(({ 0: step, index }) => bareAt(read, [from + index, from + index + step.length])).filter((step) => STEP.test(step)));
    read.saidBy.set(call.open, new Set(said));
  }
  return read.saidBy.get(call.open);
}

/** The tests of a file that surely run. */
const liveIn = (read) => namedIn(read).all.filter((other) => !other.group && read.state[other.call.open] === 0);

/**
 * Whether a step of the test `one`, which is gone, that none of the tests `live` holds still stands in one of the files `reads`,
 * in a test under a skip or in a helper it may call. A test whose steps stand elsewhere counts as one that left some.
 */
function leftIn(one, live, reads) {
  const steps = [...saidIn(one)];
  return steps.length === 0 || steps.some((step) => !live.some((other) => saidIn(other).has(step)) && reads.some(({ said }) => said.includes(step)));
}

/**
 * Whether the test `one`, which is gone by its title, runs on in its file under a name that file did not have: more than half of
 * its steps stand in one test that surely runs now, and it left none in that file or in the one of `own`, what is put back.
 */
function runsOn({ at }, one, own) {
  const [now, steps] = [at('', one.file), [...saidIn(one)]];
  const live = liveIn(now);
  return live.some((other) => other.title !== null && !namedIn(one.read).by.has(other.title) && steps.filter((step) => saidIn(other).has(step)).length * 2 > steps.length)
    && !leftIn(one, live, [now, own.read]);
}

/**
 * Whether another item took the test `one` out since the item's start, and `own`, what is put back, stands in a file that has no
 * step of it: the last commit that did names, in its `Item:` trailers, others alone than the `items` this proof is of. That loss
 * is told where that item is proven.
 */
function takenByOther({ at, git, from, items }, one, own) {
  // What HEAD still has, this item took out itself, whoever named the title last.
  if (one.title === null || at('HEAD', one.file).raw.includes(one.title) || leftIn(one, liveIn(own.read), [own.read])) return false;
  const [last = ''] = git(['log', '--no-merges', '--format=.%(trailers:key=Item,valueonly,separator=%x20)', `-S${one.title}`, `${from}..HEAD`, '--', `:(literal)${one.file}`]).split('\n');
  const named = last.slice(1).split(/\s+/).filter(Boolean);
  return named.length > 0 && !named.some((id) => items.includes(id));
}

/**
 * Whether `skip` may mute a test that ran: one of `under`, those it stands over, `own` the one it is written on, by the name
 * and with the steps a sibling gave it. No line tells so, so any test or row that is gone may be it, but one that runs on under
 * another name (`runsOn`), one another item took out (`takenByOther`), and one the base runs beside `own`, where that has the
 * steps of one of `theirs`, what the base has for it.
 */
function overLive(item, now, skip, under, own, theirs) {
  const asHeld = theirs.some((each) => stepsOf(each).join() === stepsOf(own).join());
  const titles = under.map(({ title }) => title).filter((title) => title !== null);
  return item.ran.gone({ file: item.file, from: skip.from, to: skip.to, titles })
    .some((one) => !(one.call && (mutedAs(one, skip, now) || runsOn(item, one, own) || takenByOther(item, one, own))) && !(asHeld && baseRuns(item, one, skip, now)));
}

/** The base's words for the skip of its test `one`: from where that call begins to where it says so. */
function wordsOf({ read, call }) {
  const { from, to, mark } = read.skipsOver(call.open).find(({ state }) => state === read.state[call.open]);
  const [first, last] = [to === read.text.length ? mark : from, mark].map(read.lineOf);
  return read.lines.slice(first - 1, last).map((row) => row.trim()).join(' ');
}

/** What the base says of the test that `skip` of `now` is written on, where that puts back what the base has, else null. */
function putBack(item, now, skip, tips) {
  const { all, starts } = namedIn(now);
  const under = all.slice(before(starts, skip.from), before(starts, skip.to));
  const own = under.find(({ call }) => (skip.call === undefined ? call.start === skip.from : call.open === skip.call));
  if (skip.state === 0 || !own) return null;
  const held = tips.filter((reads) => alikeIn(reads, own).length > 0);
  if (held.length === 0 || !held.every((reads) => heldBy(reads, own, under, skip, now))) return null;
  const theirs = alikeIn(held[0], own);
  const place = { file: item.file, from: skip.from, to: skip.to };
  if (under.some(({ title }) => title !== null && item.ran.titleLess(title, place)) || overLive(item, now, skip, under, own, theirs)) return null;
  return wordsOf(theirs.find((one) => mutedAs(one, skip, now)));
}

/**
 * The lines among `lines` of a test file on which the item puts back a skip the base has, by their number, each with the
 * base's words for it. `item` holds `at` of `codeOver` (run-test-changes.cjs), the `file`, `was`, where it stood at `from`,
 * the item's start, `ran`, what ran in the files the item changed (run-test-gone.cjs), `tips`, as `baseTips` gives them, `git`,
 * which reads the tree, and `items`, those the proof is of.
 */
function broughtBack(item, lines) {
  const { at, from, file, was, tips } = item;
  const now = at('', file);
  const held = tips.map((tip) => [...new Set([file, was])].map((path) => at(tip, path)));
  if (![now, at(from, was), ...held.flat()].every(({ whole }) => whole)) return new Map();
  const on = new Map(lines.map((line) => [line, []]));
  for (const skip of now.skips) if (on.has(now.lineOf(skip.mark))) on.get(now.lineOf(skip.mark)).push(skip);
  const found = new Map();
  for (const line of lines) {
    if (ALONE.test(now.text.slice(now.starts[line - 1], now.starts[line]))) continue;
    const said = on.get(line).map((skip) => putBack(item, now, skip, held));
    if (said.length > 0 && said.every((words) => words !== null)) found.set(line, said[0]);
  }
  return found;
}

module.exports = { baseTips, broughtBack };
