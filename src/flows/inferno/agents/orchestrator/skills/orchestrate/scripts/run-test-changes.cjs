'use strict';

/**
 * The tests an item changed, as verify-item puts them in its proof (`tests_changed`, run-item-proof.cjs):
 *
 *   modified, deleted   the test files (run-test-files.cjs) the diff's start `from` held and the item
 *                       modified or deleted, a new one never
 *   switched_off        every line the item added that switches a test off, a new test too, as
 *                       { file, line, text }, `line` 1-based in the new file
 *   guarded             every line it added that guards a new test, in the same shape
 *
 * Lines are read in test files, and in every Rust file, whose own test module may hold an `#[ignore]`.
 * A line a fold of the base added (run-fold.cjs) is the base's, and a switch-off a moved file's source
 * already held on the same test is no new one (run-test-moves.cjs).
 *
 * A guard is a skip that is computed (`isGuard` in run-test-files.cjs). On a test the base did not hold it
 * mutes nothing: the test is new, and it runs where the machine has what it needs. On a test the base held
 * it can mute that test where the proof runs, so there it is a switch-off, unless the base held that test
 * under the same condition. The base holds a test when the file at `from`, the source of its move, or
 * either as a fold brought it in since, calls a test or a group by the same title literal.
 *
 * A guard on a test's own line stands on that test, and on a group on every test in its block. One in a
 * test's body stands on the nearest test around it. One outside any test covers its whole file, and one
 * whose title is no literal may stand on any test, so both are guards only in a file the base did not hold.
 */

const { baseLines } = require('./run-fold.cjs');
const { blanked, bracket, guardsIn, isGuard, isSwitchOff, isTestFile, nextCall, parseAddedLines } = require('./run-test-files.cjs');
const { blobAt, moveSources, movedSwitchOffs } = require('./run-test-moves.cjs');

const literal = (file) => `:(literal)${file}`;
const depth = (text) => /^\s*/.exec(text)[0].length;

/** How many lines a guard's condition and the title after it may take. */
const REACH = 40;
/** Any call that may name a test or a group, up to the literal it opens with: wide, since a title it misses would pass a mute. */
const TITLED = /(?:\b[xf]?(?:it|test|describe|context|suite)\w*(?:\.\w+)*|[)`])\s*\(\s*(?=(['"`]))/g;
/** A call of a test, by its name or by a conditional callee. */
const TEST = /(?<![\w$])(?:it|test|xit|fit|xtest)(?:\.(?:only|skip|fixme|fails?|concurrent|sequential|serial|todo))*(\.(?:each|for|skipIf|runIf))?\s*\(|\?\s*(?:it|test)(?:\.\w+)*\s*:\s*(?:it|test)(?:\.\w+)*\s*\)\s*\(/g;

/** A test file's text: its lines, all of them as one text, that text blanked line by line, and where each line starts in both. */
function view(content) {
  const lines = content.split(/\r?\n/);
  const starts = [];
  lines.reduce((at, line) => { starts.push(at); return at + line.length + 1; }, 0);
  return { lines, starts, raw: lines.join('\n'), text: lines.map((line) => blanked(line) ?? line).join('\n') };
}

const unquoted = (text) => text.slice(1, -1).replace(/\\(['"`])/g, '$1');

/** The titles a file calls its tests and groups by from offset `from` to `to`. */
function titlesIn({ raw, text }, from = 0, to = text.length) {
  return [...text.slice(from, to).matchAll(TITLED)].map((match) => {
    const at = from + match.index + match[0].length;
    return unquoted(raw.slice(at, text.indexOf(match[1], at + 1) + 1));
  });
}

/** What the call opening at `open` names its test: `title`, or null when that is no literal, and `name`, the words it stands under then. */
function named({ raw, text }, open) {
  const [first] = open < 0 ? [] : bracket(text, open).parts;
  if (!first) return { title: null, name: '' };
  const name = raw.slice(...first).trim();
  return /^\s*(['"`])\s*\1\s*$/.test(text.slice(...first)) ? { title: unquoted(name), name } : { title: null, name };
}

/** The test whose body holds the character `before` of line `at`, as `named` gives it, or for one outside any test the line that encloses it. */
function around(file, at, before) {
  const { lines, starts, text } = file;
  let outer = '';
  for (let i = at, inner = Infinity; i >= 0; i -= 1) {
    if (!/\S/.test(lines[i]) || depth(lines[i]) >= inner) continue;
    inner = depth(lines[i]);
    const end = starts[i] + (i === at ? before : lines[i].length);
    // Closed on its own line, a call encloses nothing after it.
    const open = [...text.slice(starts[i], end).matchAll(TEST)].map((match) => {
      const call = starts[i] + match.index + match[0].length - 1;
      const args = match[1] ? bracket(text, call).end : null;
      return match[1] ? (args === null ? -1 : nextCall(text, args + 1)) : call;
    }).filter((call) => call < end && bracket(text.slice(0, end), Math.max(call, 0)).end === null).pop();
    if (open !== undefined) return named(file, open);
    if (i !== at && outer === '') outer = lines[i].trim();
  }
  return { title: null, name: outer };
}

/**
 * The guards on line `at` of a file, each as { key, titles }: `key` tells the test, the condition and which way it
 * goes, the same however the guard is spelled, and `titles`, the tests it stands on, is null when none can be read.
 */
function guardsAt(file, at) {
  const { lines, starts, raw, text } = file;
  const start = starts[at];
  const after = lines.findIndex((line, i) => i > at && /\S/.test(line) && depth(line) <= depth(lines[at]));
  return guardsIn(text.slice(start, starts[at + REACH])).filter((guard) => guard.cut[0] < lines[at].length).map(({ cut, value, when, call }) => {
    const { title, name } = call === null ? around(file, at, cut[0]) : named(file, call < 0 ? call : start + call);
    const block = call === null ? [] : titlesIn(file, start + cut[0], starts[after]);
    const condition = raw.slice(start + value[0], start + value[1]).replace(/\s+/g, '');
    return { key: JSON.stringify([title, title === null ? name : '', when, condition]), titles: title === null ? null : [title, ...block] };
  });
}

/** Adds to `counts` how often `content`, read as the test file `file`, holds each guard, times `sign`. */
function countGuards(counts, content, file, sign = 1) {
  const read = view(content);
  read.lines.forEach((line, at) => {
    if (isGuard(line, file)) for (const { key } of guardsAt(read, at)) counts.set(key, (counts.get(key) || 0) + sign);
  });
  return counts;
}

/**
 * The guards among `off`, the switch-off lines the item added to `file`, whose text is `now`: `guarded`, those on
 * a test the base did not hold, and `held`, those the base held on the same test. `base` holds what the base has of
 * the file, `at` its start and, per fold since, `[tip, held]`, each text '' where there is none.
 */
function sortGuards(file, now, off, base) {
  const guards = off.filter((entry) => isGuard(entry.text, file));
  if (guards.length === 0) return { guarded: [], held: [] };
  const texts = [...base.at, ...base.folds.map(([tip]) => tip)].filter((text) => text !== '');
  const titles = new Set(texts.flatMap((text) => titlesIn(view(text))));
  const over = countGuards(new Map(), now, file);
  for (const text of base.at) countGuards(over, text, file, -1);
  for (const [tip, held] of base.folds) { countGuards(over, tip, file, -1); countGuards(over, held, file); }
  const read = view(now);
  const sorted = { guarded: [], held: [] };
  for (const entry of guards) {
    const muting = guardsAt(read, entry.line - 1).filter((guard) => texts.length > 0 && (guard.titles === null || guard.titles.some((title) => titles.has(title))));
    // Where the file holds more of one than the base did, no line tells which is the item's, so each counts.
    if (!muting.some(({ key }) => over.get(key) > 0)) sorted[muting.length === 0 ? 'guarded' : 'held'].push(entry);
  }
  return sorted;
}

/**
 * The tests the item changed over its `files` from `from`, read through `git`, its scratch index, by `diff`, the
 * arguments of its diff (run-item-proof.cjs), with the fold `ranges` since.
 */
function testsChanged(git, diff, from, files, ranges) {
  const changed = { modified: [], deleted: [], switched_off: [], guarded: [] };
  const read = files.filter((file) => isTestFile(file) || /\.rs$/i.test(file));
  if (read.length === 0) return changed;
  const sources = moveSources(git, from, files);
  const moved = movedSwitchOffs(git, from, sources, ranges);
  const status = new Map();
  const fields = git([...diff, '--name-status', '-z', from, '--', ...read.map(literal)]).split('\0').filter(Boolean);
  for (let i = 0; i + 1 < fields.length; i += 2) status.set(fields[i + 1], fields[i][0]);
  for (const file of read) {
    const letter = status.get(file);
    if (isTestFile(file) && (letter === 'M' || letter === 'T')) changed.modified.push(file);
    if (isTestFile(file) && letter === 'D') changed.deleted.push(file);
    if (!letter || letter === 'D') continue;
    const added = parseAddedLines(git([...diff, '-U0', from, '--', literal(file)])).filter((entry) => isSwitchOff(entry.text, file));
    const base = added.length > 0 && ranges.length > 0 ? baseLines(git, ranges, file) : new Set();
    const off = moved(file, added.filter((entry) => !base.has(entry.line)));
    if (off.length === 0) continue;
    const paths = [file, sources.get(file)].filter(Boolean);
    const { guarded, held } = sortGuards(file, git(['cat-file', 'blob', `:0:${file}`]), off, {
      at: paths.map((path) => blobAt(git, from, path)),
      folds: ranges.flatMap((range) => paths.map((path) => [blobAt(git, range.tip, path), blobAt(git, range.held, path)])),
    });
    for (const entry of off.filter((one) => !held.includes(one))) {
      changed[guarded.includes(entry) ? 'guarded' : 'switched_off'].push({ file, line: entry.line, text: entry.text.trim() });
    }
  }
  return changed;
}

/**
 * The lines that show the reviewer of an item each guard its current proof holds, `proof` as proofAtHead reads it:
 * a guard fails no check, so whether the item may skip that test where it does is the reviewer's to weigh.
 */
function guardLines(proof) {
  if (proof.state !== 'current') return [];
  return proof.guarded.filter(({ file }) => proof.paths.includes(file)).map(({ file, line, text }) => `  guard ${file}:${line}: ${text}`);
}

module.exports = { guardLines, testsChanged };
