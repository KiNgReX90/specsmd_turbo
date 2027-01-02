'use strict';

/**
 * The tests and the assertions an item took out, and what each was answered with, for an intent planned under the new rules (run-rules.cjs).
 *
 * Code that is rightly removed takes its tests along, and one of them may be the only one over a case the spec still promises. So a hand-back says
 * for each, by `accept-dispatch --removed`, one of these:
 *
 *   held_by    the test that holds its case now: it stands in the tree, runs there and is of a file that a check of the item runs
 *   left       the criterion or the row of Edge Cases that left the spec with it: one the spec held since the item began and holds no more
 *   ended_by   for a case the spec never held, as a test from before the item or one over a helper has: the criterion of the item that ends
 *              it, or that has no more use for what it tested. The reader of it hears which rows are left without a test
 *
 * verify-item refuses one without, and one whose name no longer holds, before its first check. Whether a name is the right one is the contract
 * reader's to judge, who gets each of them. What counts is every test that stood when the item began or in a commit of the item since, so one that
 * an earlier round wrote counts too, and a name holds no longer than what it names. Of a test that stays, one name for the test answers for
 * every assertion that is gone out of it.
 *
 * A test is gone as run-test-gone.cjs tells it, and accounted for as run-test-went.cjs does: it runs on under another title, or another item took it
 * out. A row of a table that says another outcome, or an assertion that does (run-test-assertions.cjs), is an edit. What the item put under a skip is
 * told as switched off. Of a file in another language than JS and TS the names of the tests are read, and no assertion.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { acceptDispatchCall } = require('./run-call.cjs');
const { edgeRows } = require('./run-criterion-lines.cjs');
const { acceptanceCriteria } = require('./run-criterion-marks.cjs');
const { opens, wordsOf } = require('./run-criterion-says.cjs');
const { digestOf, foldRanges } = require('./run-fold.cjs');
const { listed } = require('./run-listings.cjs');
const { namedPaths } = require('./run-mutant-tests.cjs');
const { WAYS, bare, keyOf, placesOf, squash, titleIs, wayOf } = require('./run-removed-names.cjs');
const { isNew } = require('./run-rules.cjs');
const { attemptsOf } = require('./run-sweep-item.cjs');
const { assertionsIn, lostAssertions } = require('./run-test-assertions.cjs');
const { readTests } = require('./run-test-calls.cjs');
const { codeOver } = require('./run-test-changes.cjs');
const { holdsTests, isScript, isTestFile } = require('./run-test-files.cjs');
const { namedIn, ranOver } = require('./run-test-gone.cjs');
const { eachOf, stoodIn } = require('./run-test-put-back.cjs');
const { ranRows } = require('./run-test-ran-rows.cjs');
const { wentOver } = require('./run-test-went.cjs');

const { RunError } = lib;

const literal = (file) => `:(literal)${file}`;
/** What `make` gives for `key`, made once: a hand-back may name hundreds out of one file. */
const once = (held, key, make) => (held.has(key) ? held : held.set(key, make())).get(key);
/** Whether a file may hold tests: Rust keeps them beside its code. */
const mayTest = (file) => isTestFile(file) || /\.rs$/i.test(file);
/** The commits `git log` gives for `range`, the last one first, each with the items its message names. */
const commitsOf = (git, range) => git(['log', '--no-merges', '--format=%H%x02%(trailers:key=Item,valueonly,unfold,separator=%x20)', ...range]).split('\n').filter(Boolean)
  .map((line) => line.split('\x02')).map(([sha, names]) => ({ sha, items: names.split(/[\s,]+/).filter(Boolean) }));

// --- what an item took out ---------------------------------------------------------------------------------------

/** How a test is written in another language, each up to its name. */
const WRITTEN = [
  /\bdef\s+(test\w*)/g, /^\s*func\s+(?:\([^)]*\)\s*)?(Test\w+)/gm, /\bfunction\s+(test\w+)/g, /#\[(?:\w+::)*(?:test|rstest)\b[^\]]*\]\s*(?:#\[[^\]]*\]\s*)*(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?fn\s+(\w+)/g,
];
/** What says nothing of a test in the code of a language that marks one: its texts and its comments, but for a name in backticks. */
const NOISE = /`[^`\n]*`|"""[\s\S]*?"""|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|\/\/[^\n]*|\/\*[\s\S]*?\*\//g;
/** Those languages by their files: how a mark opens, and the names of the marks that make a test. */
const MARKED = [
  [/\.(?:java|kts?|groovy|scala)$/i, /@([\w.]+)(\s*\()?/g, /^(?:[\w.]+\.)?(?:Test|ParameterizedTest|RepeatedTest|TestFactory|TestTemplate)$/],
  [/\.cs$/i, /\[()/g, /(?:Fact|Theory|Test|TestMethod|TestCase)$/],
];
/** Where the bracket that opens at `from` is closed, or the end of the code. */
function behind(code, from) {
  let depth = 0;
  for (let at = from; at < code.length; at += 1) {
    if ('([{'.includes(code[at])) depth += 1;
    else if (')]}'.includes(code[at]) && (depth -= 1) === 0) return at + 1;
  }
  return code.length;
}
/** The names of the tests in the `text` of a file in another language than JS and TS. Between a mark and the name of its test may stand others, as `@DisplayName("..")`. */
function namesIn(file, text) {
  const [, opens, tests] = MARKED.find(([files]) => files.test(file)) || [];
  if (!opens) return WRITTEN.flatMap((one) => [...text.matchAll(one)].map(([, name]) => name));
  const code = text.replace(NOISE, (one) => (one.startsWith('`') ? one : /^["']/.test(one) ? '""' : ' '));
  let [out, at] = ['', 0];
  for (const mark of code.matchAll(opens)) {
    if (mark.index < at || (!mark[1] && /[\w)]/.test(code[mark.index - 1] ?? ''))) continue;
    const to = mark[1] && !mark[2] ? mark.index + mark[0].length : behind(code, mark.index + mark[0].length - 1);
    const marks = mark[1] ? [mark[1]] : [...code.slice(mark.index + 1, to).matchAll(/(?:^|,)\s*([\w.]+)/g)].map(([, name]) => name);
    out += `${code.slice(at, mark.index)}${marks.some((name) => tests.test(name)) ? '\x01' : ' '}`;
    at = to;
  }
  return [...`${out}${code.slice(at)}`.matchAll(/\x01[^;{}()=\x01]*?(\w+|`[^`\n]+`)\s*\(/g)].map(([, name]) => name.replace(/`/g, ''));
}
const count = (list, one) => list.filter((each) => each === one).length;
/** The values a row of a table says. */
const valuesOf = (code) => code.split(/[[\](){},]+/).filter((one) => one !== '' && !/^(?:true|false|null|undefined)$/.test(one));

/** The rows among `gone` that are no edit: one in whose table of its file a row came that says some of the same. */
function unedited({ at, ran, state }, gone) {
  const fresh = new Map();
  const freshIn = (file) => fresh.get(file) ?? fresh.set(file, ranRows(at('', file)).rows.map(({ code }) => code)
    .filter((code, index, all) => count(all.slice(0, index + 1), code) > count(ranRows(at(state, file)).rows.map((row) => row.code), code))).get(file);
  return gone.filter((one) => {
    if (one.call) return true;
    const some = ran.every.includes(one.file) ? freshIn(one.file) : [];
    const by = some.findIndex((code) => valuesOf(code).some((value) => valuesOf(one.code).includes(value)));
    if (by >= 0) some.splice(by, 1);
    return by < 0;
  });
}

/** Whether a test that is gone stands in its file all the same, under a skip: verify-item tells that as switched off. */
const isMuted = (at, { file, title }) => title !== null && (namedIn(at('', file)).by.get(title) || []).some(({ read, call }) => read.state[call.open] !== 0);

/**
 * What the item took out of the test files among `files` since `from`, its start, read through `git`, its scratch index (run-item-proof.cjs): each as
 * { file, title, assertion, path }, `assertion` the code of one out of a test that stays, and `path` the groups a test stands in, with its title. `own` are the commits of the item since, `base` is the branch whose
 * folds are no work of it, and `ids` are the items themselves.
 */
function takenOut(tree, git, { from, files, own, base, ids }) {
  const tests = files.filter(mayTest);
  if (tests.length === 0) return [];
  const paths = tests.map(literal);
  const there = new Set(git(['ls-files', '--cached', '-z', '--', ...paths]).split('\0'));
  const { at, blob } = codeOver(git, from, [], tests.filter(isScript), new Map(tests.map((file) => [file, there.has(file) ? 'M' : 'D'])));
  const taken = new Map();
  const add = (file, title, assertion, by) => {
    const one = { file, title: squash(title), ...(assertion === undefined ? {} : { assertion }), ...(by === undefined ? {} : { path: by }) };
    const key = JSON.stringify([file, by ?? one.title, assertion && bare(assertion)]);
    if (!taken.has(key)) taken.set(key, one);
  };
  const states = [from, ...own];
  for (const [index, state] of states.entries()) {
    const every = git(['diff', '--cached', '--name-only', '--no-renames', '-z', state, '--', ...paths]).split('\0').filter(Boolean);
    if (every.length === 0) continue;
    const ranges = foldRanges(tree, state, base);
    // A commit of other items alone is no work of this one either.
    const others = commitsOf(git, [`${state}..HEAD`, ...(ranges.length > 0 ? ['--not', ...ranges.map(({ tip }) => tip)] : []), '--', ...paths])
      .filter(({ items }) => items.length > 0 && !items.some((id) => ids.includes(id))).map(({ sha }) => ({ held: `${sha}^`, tip: sha }));
    const scripts = every.filter(holdsTests);
    const ran = ranOver({ at, from: state, every: scripts, ranges });
    const gone = scripts.length > 0 ? ran.gone() : [];
    const judges = new Map();
    const atEnd = (end) => (rev, file) => at(rev === '' ? end : rev, file);
    /** Whether a test is accounted for where the item left its files as the state `end` has them, '' for the tree: it runs on there, whatever a step of it came back under. */
    const wentBy = (end, one) => {
      if (!judges.has(end)) judges.set(end, wentOver({ at: atEnd(end), from: state, ran, git, files, items: ids, answers: null }));
      return !judges.get(end).lacks(one);
    };
    /** The first commit since that leaves it out. What it became there is a test of that state, and is asked for by that. */
    const leftAt = (one) => states.slice(index + 1).find((later) => !namedIn(at(later, one.file)).all.some(({ path: by }) => by === one.path));
    const isToldOf = (one) => isMuted(at, one) || wentBy('', one) || [leftAt(one)].filter(Boolean).some((later) => wentBy(later, one));
    const open = unedited({ at, ran, state }, gone).filter((one) => !(one.call ? isToldOf(one) : others.some(({ held, tip }) => tookRow(at, one, held, tip))));
    for (const { file, title, written, row, path: by } of eachOf(open.map((one) => ({
      file: one.file, title: one.title, state: one.state, path: one.path ?? one.code, open: one.call ? one.call.open : one.open, row: one.call ? null : one.place,
      stood: stoodIn(at(one.state, one.file), { state: one.state, title: one.title, open: one.call ? one.call.open : one.open, row: one.call ? null : one.place, code: one.path ?? one.code }),
    })), (one) => (one.row === null ? { path: one.path } : {}))) {
      // Of those that one title names there, each goes by the groups it stands in.
      const twice = by && title !== null && [state, ...ranges.map(({ tip }) => tip)].some((rev) => (namedIn(at(rev, file)).by.get(title) || []).filter(({ group }) => !group).length > 1);
      add(file, twice ? JSON.parse(by).join(' > ') : title ?? row ?? written, undefined, by);
    }
    const [lost, atNext] = ['', states[index + 1] ?? ''].map((end) => lostAssertions({ at: atEnd(end), files: scripts, from: state, ranges: [...ranges, ...others] }));
    const placeOf = ({ file, path: by, code }) => JSON.stringify([file, by, code]);
    for (const one of lost) {
      // One that an edit turned into another is asked for by that. With a test that is gone went all it asserts.
      if (atNext.some((each) => placeOf(each) === placeOf(one)) && !open.some(({ file, path: by }) => file === one.file && by === one.path)) add(one.file, one.title ?? '', one.said);
    }
    const rest = every.filter((file) => !holdsTests(file));
    const names = new Map();
    const namesAt = (rev) => names.get(rev) ?? names.set(rev, rest.flatMap((file) => namesIn(file, blob(rev, file)))).get(rev);
    for (const file of rest) {
      for (const name of new Set(namesIn(file, blob(state, file)))) {
        const stood = [...ranges, ...others].reduce((sum, { held, tip }) => sum + count(namesAt(tip), name) - count(namesAt(held), name), count(namesAt(state), name));
        if (count(namesAt(''), name) < stood) add(file, name);
      }
    }
  }
  return [...taken.values()];
}

/** Whether the change from `held` to `tip` took the row `one` out of its file. */
const tookRow = (at, one, held, tip) => {
  const [then, now] = [held, tip].map((state) => count(ranRows(at(state, one.file)).rows.map(({ code }) => code), one.code));
  return now < then;
};

// --- whether a name holds ----------------------------------------------------------------------------------------

const WORD = /(?:es|ed|ing|s)$/;
/** Words that say nothing of what a sentence is about. */
const PLAIN = /^(?:with|without|from|when|where|while|that|this|then|than|into|over|every|each|does|only|still|after|before|have|been|there|their|which)$/;
const stemsOf = (text) => new Set(wordsOf(text).filter((word) => (word.length > 3 && !PLAIN.test(word)) || /\d/.test(word)).map((word) => word.replace(WORD, '')));
const shared = (a, b) => [...a].filter((word) => b.has(word)).length;
/** Whether a title says what a row does: two words and half of the shorter one. */
function tells(row, title) {
  const [a, b] = [stemsOf(row), stemsOf(title)];
  const both = shared(a, b);
  return both >= 2 && both * 2 >= Math.min(a.size, b.size);
}

/** What a spec promises, in order: each criterion and each row of Edge Cases that is not struck, by its `name`, the words it goes `by` and the `test` it names. */
function rowsIn(content) {
  const text = content.replace(/\r\n?/g, '\n');
  return [
    ...acceptanceCriteria(text).map((says, index) => ({ name: `criterion ${index + 1}`, says, test: '' })),
    ...edgeRows(text).map(([says, , cell = ''], index) => ({ name: `edge ${index + 1}`, says, test: cell, isEdge: true })),
  ].filter(({ says }) => !says.startsWith('~~'));
}

/** The rows a hand-back means by `says`: those it says whole, or else those it opens, and a row of Edge Cases it gives with what stands behind its case. */
function meant(rows, says) {
  const said = wordsOf(says.replace(/^\|?\s*(?:[-*]\s+)?(?:\[[ xX]\]\s+)?/, ''));
  const whole = rows.filter((row) => wordsOf(row.says).join(' ') === said.join(' '));
  if (whole.length > 0) return whole.map((row) => ({ ...row, whole: true }));
  return rows.filter((row) => {
    const words = wordsOf(row.says);
    return said.length >= Math.min(3, words.length) && (opens(words, said) || (row.isEdge && opens(said, words)));
  });
}

/** Whether a path leads to a file: one of the same name may be a folder, or a link to one. */
const isFile = (abs) => Boolean(fs.statSync(abs, { throwIfNoEntry: false })?.isFile());
/** The tests of a file that run as it lies in the tree, or null where it is none, and those it holds at all. */
function testsIn(tree, file) {
  const abs = path.join(tree, file);
  return file === '' || path.posix.isAbsolute(file) || file.startsWith('../') || !mayTest(file) || !isFile(abs) ? null : testsOf(file, fs.readFileSync(abs, 'utf8'));
}
/** The same of a file by its `text`. */
function testsOf(file, text) {
  if (!holdsTests(file)) return { runs: namesIn(file, text), all: namesIn(file, text) };
  const read = readTests(text);
  const all = [...namedIn(read).all.filter(({ group }) => !group).map(({ title, call }) => [title ?? read.raw.slice(...call.parts[0]), read.state[call.open]]),
    ...ranRows(read).rows.map(({ title, code, state }) => [title ?? code, state])].map(([title, state]) => [squash(title), state]);
  return { runs: all.filter(([, state]) => state === 0).map(([title]) => title), all: all.map(([title]) => title) };
}

const GLOB = /[*?{[]|[@+]\(/;
/** Each glob that one with a choice in it stands for, `{a,b}.test.ts` or `@(a|b).test.ts`, with any sign where it takes one of a few. */
const spread = (word) => {
  const [all, before, some, after] = /^(.*?)\{([^{}]*)\}(.*)$/s.exec(word.replace(/[@+?*]\(([^()]*)\)/g, (_, one) => `{${one.replace(/\|/g, ',')}}`).replace(/\[[^\]]*\]/g, '?')) || [];
  return all === undefined ? [word.replace(/\[[^\]]*\]/g, '?')] : some.split(',').flatMap((one) => spread(`${before}${one}${after}`));
};
/** Whether a command runs a test file: it names it, a folder of it, a part of its path or a glob that takes it, or it names no test file at all. */
function runsFile(command, file) {
  const words = [...namedPaths(command)];
  return words.some((word) => word === file || file.startsWith(`${word}/`) || (word.length > 3 && file.includes(word)) || (GLOB.test(word) && lib.matchesAny(file, spread(word))))
    || !words.some((word) => isTestFile(word) || (GLOB.test(word) && spread(word).some((one) => isTestFile(one.replace(/[*?]+/g, 'a')))));
}

/** The titles of a file closest to `title`, three at most, as its code writes them. */
function nearest(titles, title) {
  const words = stemsOf(title);
  const by = [...new Set(titles)].map((one) => [one, shared(words, stemsOf(one))]).sort(([, a], [, b]) => b - a);
  const some = by.filter(([, both]) => both > 0);
  return (some.length > 0 ? some : by).slice(0, 3).map(([one]) => one).join(' | ');
}

/** Why the name an entry gives for `one` does not hold, or null. */
function problemOf(entry, { testsAt, now, then, commands, journeys }) {
  const way = wayOf(entry);
  const says = entry[way];
  if (way === 'held_by') {
    const [file, title, tests] = placesOf(says).map(([name, rest]) => [name, rest, testsAt(name)]).find(([, , held]) => held) || [];
    if (!file) return 'held_by names no test file of this tree';
    const same = (each) => titleIs(title, each);
    if (!tests.all.some(same)) return `held_by names no test of ${file}${tests.all.length > 0 ? `, which has ${nearest(tests.all, title)}` : ''}`;
    if (!tests.runs.some(same)) return 'held_by names a test that does not run';
    if (!journeys(file) && commands.length > 0 && !commands.some((command) => runsFile(command, file))) return `held_by names a test in a file that no check of the item runs: ${commands.join(', ')}`;
    return null;
  }
  const [stands] = meant(now, says);
  if (way === 'left') {
    const left = meant(then(), says);
    if (stands && (stands.whole || !left[0]?.whole)) return `left names ${stands.name}, which still stands: a test has to hold it`;
    return left.length > 0 ? null : 'left names no criterion and no row of Edge Cases that the spec held since the item began';
  }
  return stands && !stands.isEdge ? null : 'ended_by names no criterion of the item that stands';
}

/** The rows that still stand and that a test which is gone told of, where no test that runs does. */
function rowsLeft({ testsAt, now, files }, one) {
  const mine = now.filter((row) => tells(`${row.says} ${row.test}`, one.title));
  if (one.assertion !== undefined) return mine;
  const titles = files.flatMap((file) => testsAt(file)?.runs ?? []);
  return mine.filter((row) => !titles.some((title) => tells(`${row.says} ${row.test}`, title)));
}

/** A test by its file and its title, and what stands beside the tests of a file, as a helper, by the file and that word. */
const nameOf = ({ file, title }) => `${file}: ${title === '' ? 'beside its tests' : title}`;
const saysOf = (one) => ({ gone: nameOf(one), ...(one.assertion === undefined ? {} : { assertion: one.assertion }) });

/**
 * What answers for each of `taken` among the `named` entries: one by its own words, one that means it alone by the title its run prints, for an assertion
 * one for its test, or for a file that is gone one for all of it. An entry is one for what its own hand-back took out, so it answers for nothing that
 * stood again where a later one began: `later` gives those commits of an entry for a file.
 */
function answersTo(tree, taken, named, later) {
  const reads = new Map();
  /** A file in a state, as each of the three ways to count in it reads it. */
  const readAt = (sha, file) => once(reads, `${sha}:${file}`, () => {
    const text = sha !== '' ? lib.git(tree, ['show', `${sha}:${file}`], { tolerate: true }) || '' : isFile(path.join(tree, file)) ? fs.readFileSync(path.join(tree, file), 'utf8') : '';
    const read = holdsTests(file) ? readTests(text) : null;
    return { asserted: read ? assertionsIn(read) : [], named: read ? namedIn(read).all : [], titles: testsOf(file, text).all };
  });
  /** How often a state holds `one`, '' for the tree. */
  const timesAt = (sha, { file, title, assertion, path: by }) => {
    const { asserted, named: tests, titles } = readAt(sha, file);
    if (assertion !== undefined) return asserted.filter((one) => squash(one.title ?? '') === title && bare(one.said) === bare(assertion)).length;
    return by === undefined ? count(titles, title) : tests.filter((one) => one.path === by).length;
  };
  const inTime = (entry, one) => (entry && later(entry, one.file).some((sha) => timesAt(sha, one) > timesAt('', one)) ? undefined : entry);
  const isOf = (entry, one) => bare(entry.assertion ?? '') === bare(one.assertion ?? '') && placesOf(entry.gone).some(([file, title]) => file === one.file && titleIs(title, one.title));
  const byTitle = (one) => named.get(keyOf(saysOf(one))) ?? [...named.values()].filter((entry) => isOf(entry, one) && taken.filter((other) => isOf(entry, other)).length < 2).at(-1);
  return (one) => inTime(byTitle(one), one) ?? inTime(one.assertion === undefined ? undefined : byTitle({ ...one, assertion: undefined }), one) ?? (isFile(path.join(tree, one.file)) ? undefined : inTime(named.get(keyOf({ gone: one.file })), one));
}

const SHOWN = 3;
/** What a refusal says of the `open` ones of one test, and the entry its call asks: of more than one assertion, one for the test. */
function asked(open, context) {
  const [{ one, says }] = open;
  const more = open.length - SHOWN;
  return {
    lines: [
      ...open.slice(0, SHOWN).map((each) => `  ${each.says.gone}${each.says.assertion === undefined ? '' : ` | ${each.says.assertion}`}`), ...(more > 0 ? [`  and ${more} more of that test`] : []),
      ...[...new Set(open.map(({ problem }) => problem).filter(Boolean))].map((problem) => `    ${problem}`),
      ...rowsLeft(context, one).map((row) => `    ${row.name} still stands, and ${one.assertion === undefined ? 'no test that runs says it' : 'goes by that test'}: ${row.says}`),
    ],
    place: { ...(open.length > 1 ? { gone: says.gone } : says), held_by: WAYS.held_by },
  };
}

/**
 * What the `items` of a verify-item took out of their tests, each as its hand-back named it, for the proof. Refuses, before a check runs, where one has no
 * name or one that does not hold. Undefined for an old intent and for an item no dispatch answers for, which has no hand-back to say it. `read` hands out the
 * scratch index over files, `files` are those of the item's diff from `from`, `commands` are the checks the proof runs, and `journeys` tells a file the
 * real-app run walks.
 */
function removedNow(tree, { ledger, items, files, from, base, commands, journeys, read }) {
  if (!from || !items.every((entry) => isNew(lib.findIntent(ledger, entry.intent)))) return undefined;
  const attempts = [...new Map(items.flatMap((entry) => attemptsOf(tree, entry.intent, entry.id)).map((record) => [record.dispatchId, record])).values()]
    .sort((a, b) => ((a.beforeSnapshot || {}).seq || 0) - ((b.beforeSnapshot || {}).seq || 0));
  if (attempts.length === 0) return undefined;
  const ids = items.map(({ id }) => id);
  // A test file that the item wrote and took away again is in neither end of its diff, so each of its own commits is asked what it wrote.
  const own = commitsOf((args) => lib.git(tree, args), [`${from}..HEAD`]).filter((commit) => commit.items.some((id) => ids.includes(id))).reverse()
    .map(({ sha }) => ({ sha, tests: lib.git(tree, ['diff-tree', '-r', '-z', '--no-commit-id', '--name-only', '--no-renames', sha]).split('\0').filter((file) => file !== '' && mayTest(file)) }))
    .filter(({ tests }) => tests.length > 0);
  const all = [...new Set([...files, ...own.flatMap(({ tests }) => tests)])].sort();
  const taken = read(all, (git) => takenOut(tree, git, { from, files: all, own: own.map(({ sha }) => sha), base, ids }));
  if (taken.length === 0) return [];
  const named = new Map(attempts.flatMap((record) => (record.completion || {}).removed || []).map((entry) => [keyOf(entry), entry]));
  const [committed, held] = [new Map(), new Map()];
  const homes = new Map(attempts.flatMap((record, index) => ((record.completion || {}).removed || []).map((entry) => [entry, index])));
  /** The commits that a hand-back after that of `entry` began from, where its tree held `file` as that commit does: what was not committed yet no commit tells. */
  const later = (entry, file) => [...new Set(attempts.slice(homes.get(entry) + 1).map((record) => record.beforeSnapshot).filter((snapshot) => snapshot && once(committed, `${snapshot.seq}:${file}`, () => {
    const held = lib.git(tree, ['rev-parse', '--verify', '--quiet', `${snapshot.head_sha}:${file}`], { tolerate: true });
    return Boolean(held) && (listed(tree, snapshot).files[file] || {}).hash === digestOf(tree, held, file);
  })).map((snapshot) => snapshot.head_sha))];
  const specs = items.map((entry) => path.relative(tree, entry.spec.file));
  let stood = null;
  const context = {
    files: all, commands, journeys, testsAt: (file) => once(held, file, () => testsIn(tree, file)),
    now: specs.flatMap((file) => rowsIn(fs.readFileSync(path.join(tree, file), 'utf8'))),
    then: () => {
      stood ??= specs.flatMap((file) => [from, ...lib.gitLines(tree, ['log', '--format=%H', `${from}..HEAD`, '--', literal(file)])]
        .flatMap((state) => rowsIn(lib.git(tree, ['show', `${state}:${file}`], { tolerate: true }) || '')));
      return stood;
    },
  };
  const entryOf = answersTo(tree, taken, named, later);
  const answers = taken.map((one) => {
    const entry = entryOf(one);
    return { one, says: saysOf(one), entry, problem: entry ? problemOf(entry, context) : null };
  });
  const open = answers.filter(({ entry, problem }) => !entry || problem);
  if (open.length === 0) {
    return answers.map(({ one, says, entry }) => {
      const stands = wayOf(entry) === 'ended_by' ? rowsLeft(context, one).map(({ name }) => name) : [];
      return { ...says, [wayOf(entry)]: entry[wayOf(entry)], ...(stands.length > 0 ? { stands } : {}) };
    });
  }
  const last = attempts.at(-1);
  const tests = new Map();
  for (const each of open) tests.set(each.says.gone, [...(tests.get(each.says.gone) || []), each]);
  const asks = [...tests.values()].map((some) => asked(some, context));
  const unmet = ((last.completion || {}).removed || []).filter((entry) => !answers.some((each) => each.entry && keyOf(each.entry) === keyOf(entry)));
  throw new RunError([
    `${ids.join(', ')} took ${open.length} out of its tests without a name that holds:`,
    ...asks.flatMap(({ lines }) => lines),
    ...unmet.map((entry) => `its hand-back names ${entry.gone}${entry.assertion === undefined ? '' : ` | ${entry.assertion}`}, which is none of what is gone, or more than one of it`),
    'name for each the test that holds its case now, as the notes of its builder do, or under "left" the criterion or the Edge Cases row that left the spec with it. Where a row still stands and no test holds it, its builder writes that test first',
    `a case the spec never held, as that of a test from before the item or over a helper, goes by the criterion of the item that ends it or its use: "ended_by":"${WAYS.ended_by}"`,
    ...([...tests.values()].some((some) => some.length > 1) ? ['one entry for a test, without "assertion", answers for all that is gone out of it'] : []),
    `then verify it again: ${acceptDispatchCall(tree, last.dispatchId, last.phase === 'accepted' ? JSON.stringify(last.completion.reported) : undefined, null, null, JSON.stringify(asks.map(({ place }) => place)))}`,
  ].join('\n'), 'TESTS_REMOVED');
}

// --- what the reader of the contract gets ------------------------------------------------------------------------

const HOW = { held_by: 'its case is held now by', left: 'its row left the spec:', ended_by: 'its case is ended by the criterion' };

/** A line for each test and assertion the current `proof` says was taken out (proofAtHead), of those that still stood at `start`, in a file that `mine` takes. */
function removedLines(tree, proof, start, mine = () => true) {
  if (proof.state !== 'current') return [];
  const texts = new Map();
  const textOf = (file) => texts.get(file) ?? texts.set(file, lib.git(tree, ['show', `${start}:${file}`], { tolerate: true }) || '').get(file);
  return proof.removed.filter(({ gone, assertion }) => {
    const [file] = gone.split(': ');
    if (!mine(file) || proof.from === start) return mine(file);
    return assertion === undefined ? testsOf(file, textOf(file)).all.some((title) => titleIs(gone.slice(file.length + 2), title)) : bare(textOf(file)).includes(bare(assertion));
  }).map((entry) => `  removed ${entry.gone}${entry.assertion === undefined ? '' : ` | ${entry.assertion}`} | ${HOW[wayOf(entry)]} ${entry[wayOf(entry)]}`
    + `${entry.stands ? ` | ${entry.stands.join(', ')} still stands, and no test that runs says it` : ''}`);
}

module.exports = { removedLines, removedNow };
