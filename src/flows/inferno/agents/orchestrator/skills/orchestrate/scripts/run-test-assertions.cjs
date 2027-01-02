'use strict';

/**
 * What the tests of a JS or TS test file assert, and which of it is gone since a state (run-test-removed.cjs).
 *
 * An assertion is a call by `expect`, `assert` or a name that starts with one of them, `expectTotals(`, with all that is called on what
 * it gives, in the test around it. It is gone where its code runs less often in the files than it did and stands no more in its own
 * test, and nothing came in its place there. In its place came one that is new to that test and looks at the same, `expect(sum)`, or
 * expects the same, `.toBe('paid')`: that is an edit, and its reader's to weigh. So did a new one that looks at the whole of which it
 * looked at a part, and names that part: `expect(order).toMatchObject({ sum: 3 })`. Many expect `true`, so one of those is an edit only
 * where the two look at what may be one thing under two names. One that moved to another test is not gone.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { OFF, bareAt } = require('./run-test-calls.cjs');
const { namedIn } = require('./run-test-gone.cjs');

const ASSERTS = /^(?:expect|assert)(?:[A-Z_]\w*)?$/;
/** What goes by such a name and checks nothing by itself: a count, a setting, and what stands for a value in another one. */
const TELLS = /^(?:assertions|hasAssertions|extend|configure|addSnapshotSerializer|any|anything|closeTo|(?:array|object|string)(?:Containing|Matching)|not)$/;
const NEXT = /\s*\??\.\s*[\w$]+/y;
/** Whether `whole` looks at what `part` looks at a part of, `order.sum`, and names that part. */
function takesIn(whole, part) {
  const [, rest] = part.subject.startsWith(whole.subject) && whole.subject !== '' ? /^(?:\?\.|[.[])(.*)$/s.exec(part.subject.slice(whole.subject.length)) || [] : [];
  const names = (rest || '').match(/[A-Za-z_$][\w$]*/g) || [];
  return names.length > 0 && new RegExp(`(?<![\\w$])${names.at(-1).replace(/\$/g, '\\$')}(?![\\w$])`).test(whole.wants);
}

/** An expectation that tells nothing of what it is about: `.toBe(true)`. */
const COMMON = /^[.\w$]*(?:\((?:true|false|null|undefined|-?\d+|''|"")?\)[.\w$]*)*$/;
const LITERAL = /^(?:true|false|null|undefined|\d.*|["'`].*)?$/s;
const NAME = /^[A-Za-z_$][\w$]*$/;
/** The texts and the numbers in what an assertion looks at: `noteOf('door', 3)`. */
const VALUES = /(["'`])(?:(?!\1)[^\\]|\\.)*\1|(?<![\w$.])\d[\w.]*/gs;
const valuesIn = (subject) => subject.match(VALUES) || [];
/** Words in a name that say nothing of what it is about. */
const FILLER = /^(?:is|has|get|find|query|by|all|to|of|await)?$/;
/** The words of the names in what an assertion looks at, without that of the object it asks: `order.isPaid` has `paid`. */
const wordsIn = (subject) => (subject.replace(/^[A-Za-z_$][\w$]*(?=\??\.|\[)/, '').replace(VALUES, '').match(/[A-Za-z_$][\w$]*/g) || [])
  .flatMap((name) => name.replace(/([a-z\d])([A-Z])/g, '$1 $2').toLowerCase().split(/[\s_$]+/)).filter((word) => !FILLER.test(word));
/** Whether the code `text` gives what `subject` says the name `name`: `const sent = await isSent(order)`. */
function isGiven(text, name, subject) {
  const at = text.indexOf(`=${subject}`);
  const [, given] = at > 0 && NAME.test(name) ? /([\w$]+)(?::[^=;(]*)?$/.exec(text.slice(Math.max(0, at - 200), at)) || [] : [];
  return given !== undefined && given.endsWith(name);
}
/**
 * Whether `other` may look at what `one` did, by another name: both are one plain name, both ask by a same text or number, they share a word where
 * one of them asks by none, or the test `within` gives the old one that name.
 */
function akin(one, other, within) {
  if (LITERAL.test(other.subject)) return false;
  if (NAME.test(one.subject) && NAME.test(other.subject)) return true;
  const [values, asked, words] = [valuesIn(one.subject), valuesIn(other.subject), wordsIn(one.subject)];
  if (asked.some((value) => values.includes(value))) return true;
  if ((values.length === 0 || asked.length === 0) && wordsIn(other.subject).some((word) => words.includes(word))) return true;
  return isGiven(within(), other.subject, one.subject);
}

const squash = (text) => text.replace(/\s+/g, ' ').trim();

/** Where the statement ends that goes on behind the bracket at `end`: `expect(sum).not.toBe(3)`. */
function endOf({ text, close }, end) {
  let at = end + 1;
  for (;;) {
    NEXT.lastIndex = at;
    const next = NEXT.exec(text);
    if (next) at = NEXT.lastIndex;
    else if (text[at] === '(' && close.has(at)) at = close.get(at) + 1;
    else return at;
  }
}

/** The assertions of a file `read` (run-test-calls.cjs), in order: `code`, `said` as the file says it, what each looks at, `subject`, and expects, `wants`, the `path`, the `title` and the place `within` which it stands of its test, and whether it `runs`. */
function assertionsIn(read) {
  if (read.assertions) return read.assertions;
  const { calls, text, raw, state } = read;
  const { all } = namedIn(read);
  read.assertions = [...calls.values()].filter(({ names, start }) => {
    const at = names.findIndex((name) => ASSERTS.test(name));
    return at >= 0 && !TELLS.test(names[at + 1] ?? '') && !/\bfunction\s*$/.test(text.slice(Math.max(0, start - 20), start));
  }).map(({ names, start, end, parts }) => {
    const around = all.filter(({ call }) => call.start < start && start < call.end).at(-1);
    const to = endOf(read, end);
    return {
      code: bareAt(read, [start, to]), said: squash(raw.slice(start, to)), subject: parts.length > 0 ? bareAt(read, parts[0]) : '',
      wants: `${names.slice(1).map((name) => `.${name}`).join('')}${parts.slice(1).map((part) => `(${bareAt(read, part)})`).join('')}${bareAt(read, [end + 1, to])}`,
      within: around ? [around.call.start, around.call.end] : [0, 0], path: around ? around.path : '', title: around && !around.group ? around.title ?? squash(raw.slice(...around.call.parts[0])) : null, runs: state[start] < OFF,
    };
  });
  return read.assertions;
}

const tally = (list, keyOf) => list.reduce((counts, one) => counts.set(keyOf(one), (counts.get(keyOf(one)) || 0) + 1), new Map());

/**
 * The assertions of `files` that ran at the state `from` and are gone, each as `assertionsIn` gives it with its `file`. `at` reads a file in a
 * state (codeOver in run-test-changes.cjs), and each of `ranges`, { held, tip }, is a change others made since.
 */
function lostAssertions({ at, files, from, ranges }) {
  const read = (state, all = false) => files.flatMap((file) => assertionsIn(at(state, file)).filter(({ runs }) => runs || all).map((one) => ({ ...one, file })));
  const [then, now] = [read(from), read('', true)];
  const place = ({ file, path, code }) => JSON.stringify([file, path, code]);
  const test = ({ file, path }) => JSON.stringify([file, path]);
  const [left, here, there] = [tally(then, ({ code }) => code), tally(then, place), tally(now, place)];
  for (const { held, tip } of ranges) {
    for (const [state, sign] of [[tip, 1], [held, -1]]) for (const { code } of read(state)) if (left.has(code)) left.set(code, left.get(code) + sign);
  }
  for (const { code } of now) if (left.has(code)) left.set(code, left.get(code) - 1);
  const [tests, stood] = [now, then].map((some) => new Set(some.map(test)));
  const fresh = now.filter((one) => (there.get(place(one)) || 0) > (here.get(place(one)) || 0));
  const came = fresh.filter(({ runs }) => runs);
  return then.filter((one) => {
    if (!(left.get(one.code) > 0) || (there.get(place(one)) || 0) >= here.get(place(one))) return false;
    left.set(one.code, left.get(one.code) - 1);
    here.set(place(one), here.get(place(one)) - 1);
    // A test by another title may be this one.
    const mine = (other) => other.file === one.file && (test(other) === test(one) || (!tests.has(test(one)) && !stood.has(test(other))));
    const same = (key) => fresh.findIndex((other) => mine(other) && one[key] !== '' && other[key] === one[key] &&
      (key === 'subject' || !COMMON.test(one.wants) || akin(one, other, () => bareAt(at('', other.file), other.within))));
    const by = [same('subject'), same('wants')].find((index) => index >= 0) ?? -1;
    if (by >= 0) fresh.splice(by, 1);
    return by < 0 && !came.some((other) => mine(other) && takesIn(other, one));
  });
}

module.exports = { assertionsIn, lostAssertions };
