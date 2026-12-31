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
 *                        its steps, but one the base runs too, beside the test with the very steps the item puts back, and
 *                        one that went elsewhere (run-test-went.cjs)
 *   it covers no more    a group holds no test the base's does not, but new ones under a guard, and beside its tests nothing
 *                        else than the base's
 *
 * A test whose title is no plain text is proven by none of that. It goes by its title as the code writes it, and is freed by an
 * answer alone (run-test-answer.cjs), where one test is written so, in the file and in the base, and no name in that title
 * means another text there.
 *
 * The base is read as the item's tree holds it (`baseTips`), so what it did since is no reason, and where the tree holds
 * two lines of it, both have to say so. A file that does not read as code to its end (run-test-calls.cjs) puts nothing back.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const lib = require('./run-lib.cjs');
const { MAY_RUN, OFF, bareAt } = require('./run-test-calls.cjs');
const { namedIn, stepsOf } = require('./run-test-gone.cjs');
const { sizeWords } = require('./run-test-limit.cjs');
const { FUNCTION, before } = require('./run-test-rows.cjs');
const { wentOver } = require('./run-test-went.cjs');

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

/** The title of a test as its code writes it. */
const codeOf = ({ read, call }) => read.raw.slice(...call.parts[0]);

/**
 * Where a test that ran at `state` stood, for who compares it: its `line` in the file `read` as that commit has it, and the `commit`. One with no plain
 * `title` has that as its code writes it, `written`. `open` is the bracket of its call. Of a row, which begins at `row`, that is the line of the row, with
 * what that says, `code`, beside the title its call gives it.
 */
function stoodIn(read, { state, title, open, row = null, code }) {
  const call = read.calls.get(open);
  const place = { line: read.lineOf(row ?? call.start), commit: state };
  if (title !== null) return place;
  return { ...place, written: call ? codeOf({ read, call }) : code, ...(row !== null && call ? { row: code } : {}) };
}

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

/** The tests in `reads` that go by the path of `one`, whose title is no plain text, as their code writes it. */
const codedIn = (reads, one) => reads.flatMap((read) => namedIn(read).all.filter((each) => each.title === null && each.path === one.path));
/** `alikeIn`, and `codedIn` for a test whose title is no plain text. */
const writtenIn = (reads, one) => (one.title === null ? codedIn(reads, one) : alikeIn(reads, one));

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

/**
 * The tests that ran and that `skip` may mute, each with its `title`, `path`, `file` and `state`, the bracket `open` of its call, where its
 * `row` stands, null where it is no row, where it `stood`, as `stoodIn` gives it, and `why` it may be (run-test-went.cjs): one of
 * `under`, those it stands over, `own` the one it is written on, by the name and with the steps a sibling gave it. No line tells
 * so, so any test or row that is gone may be it, but a test that went elsewhere, and one the base runs beside `own`, where that
 * has the steps of one of `theirs`, what the base has for it.
 */
function overLive(item, now, skip, under, own, theirs) {
  const asHeld = theirs.some((each) => stepsOf(each).join() === stepsOf(own).join());
  const titles = under.map(({ title }) => title).filter((title) => title !== null);
  item.ran.went ??= wentOver(item);
  return item.ran.gone({ file: item.file, from: skip.from, to: skip.to, titles })
    .filter((one) => !(one.call && mutedAs(one, skip, now)) && !(asHeld && baseRuns(item, one, skip, now)))
    .map((one) => ({ file: one.file, title: one.title, state: one.state, path: one.path ?? one.code, open: one.call ? one.call.open : one.open, row: one.call ? null : one.place, why: one.call ? item.ran.went(one) : { by: 'unread' } })).filter(({ why }) => why)
    .map((one) => ({ ...one, stood: stoodIn(item.at(one.state, one.file), { ...one, code: one.path }) }));
}

/** The base's words for the skip of its test `one`: from where that call begins to where it says so. */
function wordsOf({ read, call }) {
  const { from, to, mark } = read.skipsOver(call.open).find(({ state }) => state === read.state[call.open]);
  const [first, last] = [to === read.text.length ? mark : from, mark].map(read.lineOf);
  return read.lines.slice(first - 1, last).map((row) => row.trim()).join(' ');
}

/** Where the tests of the base stand that `under` goes by, in each of the `tips`. */
const placesOf = (tips, under, alike) => tips.flatMap(({ tip, paths, reads }) => reads.map((read, at) => ({
  state: tip, file: paths[at], ranges: under.flatMap((one) => alike(reads, one)).filter((each) => each.read === read && reads.indexOf(read) === at).map(({ call }) => [call.start, call.end]),
})).filter(({ ranges }) => ranges.length > 0));

/**
 * Why the base does not tell that it skips the test `own` of the file `now` as `skip` does, by its title as the code writes it, or null where each of the
 * `tips` that `held` it does: one test alone is written so, here and there, its names mean the same, a group runs the same beside its tests, and none ran.
 */
function notCoded(item, now, skip, own, held) {
  // `test.skip(() => slow, 'why')` skips what stands around it.
  if (own.call.parts.length === 2 && FUNCTION.test(now.text.slice(...own.call.parts[0]))) return 'around';
  if ([[now], ...held.map(({ reads }) => reads)].some((reads) => codedIn(reads, own).length !== 1)) return 'many';
  const theirs = held.map(({ tip, paths, reads }) => ({ tip, one: codedIn(reads, own)[0], paths, reads })).map((each) => ({ ...each, file: each.paths[each.reads.indexOf(each.one.read)] }));
  if (!theirs.every(({ one }) => mutedAs(one, skip, now) && (!own.group || besideTests(one) === besideTests(own)))) return 'base';
  if (codedIn([item.at(item.from, item.was)], own).some((one) => !mutedAs(one, skip, now))) return 'ran';
  item.ran.went ??= wentOver(item);
  /** The test and the groups around it whose title is no plain text either, the test first. */
  const titled = ({ read, call }) => namedIn(read).all.filter((each) => each.title === null && each.call.start <= call.start && call.end <= each.call.end).reverse();
  const { meant, read } = item.ran.went;
  // Where that cannot be read, what failed is told of the line, and no answer for it is taken.
  return read(() => theirs.every(({ tip, file, one }) => meant(tip, file, titled(one)) === meant('', item.file, titled(own)))) === false ? 'means' : null;
}

/**
 * What the base says of the test that `skip` of `now` is written on, its `own`: its `words`, where that puts back what the base has, with those `live` that
 * `overLive` gives, and where it stands `now` and in the `bases`. Else why it does not, `no`: the `base` has no such skip, or a test by that title `ran`.
 * One whose title is no plain text is told by that as its code writes it where `coded` is set, and why it is not by `notCoded`.
 */
function putBack(item, now, skip, tips, coded = false) {
  const { all, starts } = namedIn(now);
  const under = all.slice(before(starts, skip.from), before(starts, skip.to));
  const own = under.find(({ call }) => (skip.call === undefined ? call.start === skip.from : call.open === skip.call));
  if (skip.state === 0 || !own) return { no: 'base', own };
  const alike = coded ? writtenIn : alikeIn;
  const held = tips.filter(({ reads }) => alike(reads, own).length > 0);
  if (held.length === 0 || !held.every(({ reads }) => heldBy(reads, own, under, skip, now))) return { no: 'base', own };
  const no = coded && own.title === null ? notCoded(item, now, skip, own, held) : null;
  if (no) return { no, own };
  const theirs = alike(held[0].reads, own);
  const place = { file: item.file, from: skip.from, to: skip.to };
  if (under.some(({ title }) => title !== null && item.ran.titleLess(title, place))) return { no: 'ran', own };
  const [live, by] = [overLive(item, now, skip, under, own, theirs), theirs.find((one) => mutedAs(one, skip, now))];
  // Where its title is no plain one, the base may have it and not under that skip.
  if (!by) return { no: 'base', own, live };
  return {
    own, words: wordsOf(by), live,
    now: { state: '', file: item.file, ranges: [[skip.from, skip.to]] }, bases: placesOf(held, under, alike),
  };
}

/**
 * The lines among `lines` of a test file on which the item puts back a skip the base has, `back`, by their number, each with the
 * base's words for it, and by theirs, `gone`, what `overLive` gives of those that would but for a test that is gone. `item` holds `at` of `codeOver` (run-test-changes.cjs), the `file`, `was`, where it stood at `from`,
 * the item's start, `ran`, what ran in the files the item changed (run-test-gone.cjs), `tips`, as `baseTips` gives them, and
 * `git`, `files` and `items` as run-test-went.cjs reads them, and `answers`, those given for such a line (run-test-answer.cjs), or none.
 */
function broughtBack(item, lines) {
  const { at, from, file, was, tips, answers } = item;
  const now = at('', file);
  const paths = [...new Set([file, was])];
  const held = tips.map((tip) => ({ tip, paths, reads: paths.map((path) => at(tip, path)) }));
  if (![now, at(from, was), ...held.flatMap(({ reads }) => reads)].every(({ whole }) => whole)) return { back: new Map(), gone: new Map() };
  const on = new Map(lines.map((line) => [line, []]));
  for (const skip of now.skips) if (on.has(now.lineOf(skip.mark))) on.get(now.lineOf(skip.mark)).push(skip);
  const [back, gone, asks] = [new Map(), new Map(), []];
  for (const line of lines) {
    if (ALONE.test(now.text.slice(now.starts[line - 1], now.starts[line]))) continue;
    const plain = on.get(line).map((skip) => putBack(item, now, skip, held));
    // That a title is written as in the base proves nothing by itself: such a line is freed by an answer alone.
    const coded = plain[0]?.no !== undefined && plain[0].own?.title === null;
    const said = coded ? on.get(line).map((skip) => putBack(item, now, skip, held, true)) : plain;
    const live = said.flatMap((one) => one.live || []);
    if (live.length > 0) gone.set(line, live);
    else if (!coded && said.length > 0 && said.every(({ no }) => !no)) back.set(line, said[0].words);
    asks.push({ line, said, live, coded });
  }
  for (const line of answers?.take(item, asks) ?? []) back.set(line, asks.find((ask) => ask.line === line).said[0].words);
  return { back, gone };
}

/** As many of the tests that are gone as a line is told with. */
const TOLD = 5;
/** The most of a title or a step that is printed. */
const LONG = 80;
/** A text of the host's as it is printed: on one line, not longer than `most`, and with nothing in it that a terminal acts on. */
function shown(text, most = LONG) {
  const all = [...text];
  return JSON.stringify(all.length > most ? `${all.slice(0, most - 3).join('')}...` : text)
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, (one) => one.split('').map((unit) => `\\u${unit.charCodeAt(0).toString(16).padStart(4, '0')}`).join(''));
}
/** What stopped a test that is gone, in words. */
const STOPPED = {
  half: () => 'no test of its file runs on with more than half of its steps',
  size: (why) => sizeWords(why),
  unread: ({ why }, most) => `its steps could not be read${why ? `: ${shown(why, most)}` : ''}`,
  step: ({ step, at, of }, most) => `${of === undefined ? 'its step' : `a step of ${of === null ? 'another test' : shown(of, most)},`} ${shown(step, most)} ${at ? `came back at ${at.file}:${at.line}` : 'runs no more as it did'}`,
};

/**
 * The tests of `live`, as `overLive` gives it, each once: one that ran in two states is one, and as many go by one path as did in the
 * state that had the most. A table is its rows, each stopped by what stopped the call that runs them. Each is told with where it `stood`. `more` gives what else is told of one.
 */
function eachOf(live, more = () => null) {
  const callOf = ({ state, file, open }) => JSON.stringify([state, file, open]);
  const calls = new Map(live.filter(({ row }) => row === null).map((one) => [callOf(one), one]));
  const tables = new Set(live.filter(({ row }) => row !== null).map(callOf));
  const by = new Map();
  for (const one of live) {
    const call = calls.get(callOf(one));
    if (one.row === null && tables.has(callOf(one))) continue;
    const { file, state, path, title, why, stood: { written, row, ...place } = {} } = one.row === null || !call ? one : { ...one, title: one.title ?? call.title, why: call.why };
    const key = JSON.stringify([file, title, path]);
    if (!by.has(key)) by.set(key, new Map());
    // More than one skip of a line may mute it.
    if (!by.get(key).has(state)) by.get(key).set(state, new Map());
    by.get(key).get(state).set(`${one.open} ${one.row}`, { file, title, ...place, ...(title === null && written !== undefined && { written, ...(row !== undefined && { row }) }), ...why, ...more(one) });
  }
  return [...by.values()].flatMap((states) => [...[...states.values()].reduce((most, some) => (some.size > most.size ? some : most)).values()]);
}

/** What a line that is switched off is told with for `live`: `gone`, each of those tests with its `file`, where it stood and what stopped it. */
function goneOf(live = []) {
  const gone = eachOf(live);
  return gone.length === 0 ? {} : { gone };
}

/** A test by its title, no longer than `most`, or by that as its code writes it where it is no plain text: a line of it, since that may be a whole function. */
const titled = ({ title, written, row }, most = LONG) => (title !== null ? shown(title, most)
  : `a test with no plain title${written === undefined ? '' : `, written ${shown(written)}`}${row === undefined ? '' : `, for the row ${shown(row)}`}`);
/** A test that is gone, by where it stood and its title. A proof of the version before says its file alone. */
const nameOf = (one, most) => `${one.file}${one.line === undefined ? '' : `:${one.line} in commit ${one.commit.slice(0, 12)}`}: ${titled(one, most)}`;
/** The line of a test that is gone, no text in it longer than `most`. */
const goneLine = (one, most = LONG) => `  gone: ${nameOf(one, most)}: ${STOPPED[one.by](one, most)}`;
/** The lines of a handful of those tests, and how many more there are. */
const goneLines = (gone) => [...gone.slice(0, TOLD).map((one) => goneLine(one)), ...(gone.length > TOLD ? [`  and ${gone.length - TOLD} more, each in the proof`] : [])];

/** The lines verify-item prints of a line that is `switched_off`. */
const offLines = ({ file, line, text, gone = [] }) => [`switched off: ${file}:${line}: ${text}`, ...goneLines(gone)];

module.exports = { TOLD, baseTips, broughtBack, codeOf, eachOf, goneLine, goneLines, goneOf, nameOf, offLines, shown, stoodIn, titled };
