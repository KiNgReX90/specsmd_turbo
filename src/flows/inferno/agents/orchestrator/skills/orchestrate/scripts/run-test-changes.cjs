'use strict';

/**
 * The tests an item changed, as verify-item puts them in its proof (`tests_changed`, run-item-proof.cjs):
 *
 *   modified, deleted   the test files (run-test-files.cjs) the diff's start `from` held and the item
 *                       modified or deleted, a new one never
 *   switched_off        every line the item added that switches a test off, a new test too, as
 *                       { file, line, text }, `line` 1-based in the new file
 *   guarded             every line it added that mutes nothing new, in the same shape: a guard of a new
 *                       test, and a line that rewords a switch-off of the base, that one with `was`, the
 *                       base's line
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
 *
 * A line rewords a switch-off of the base when one hunk of the file's diff takes that line out and puts this
 * one in, and it calls one test by a literal title: the title it had, or a new one. Both lines mute their
 * test by a literal: an `only` runs its test, and so does a guard somewhere. What the diff does not tell from
 * a live test muted stays switched off (`rewordsIn`).
 */

const { baseLines } = require('./run-fold.cjs');
const { codeOf, unquoted } = require('./run-test-code.cjs');
const { SWITCH_OFF_BY_LANGUAGE, blanked, bracket, guardsIn, isGuard, isSwitchOff, isTestFile, nextCall, parseAddedLines, switchOffMarkers } = require('./run-test-files.cjs');
const { blobAt, moveSources, movedSwitchOffs } = require('./run-test-moves.cjs');

const literal = (file) => `:(literal)${file}`;
const depth = (text) => /^\s*/.exec(text)[0].length;

/** How many lines a guard's condition and the title after it may take. */
const REACH = 40;
/** Any call that may name a test or a group, up to the literal it opens with: wide, since a title it misses would pass a mute. */
const TITLED = /(?:\b[xf]?(?:it|test|describe|context|suite)\w*(?:\.\w+)*|[)`])\s*\(\s*(?=(['"`]))/g;
/** A call of a test, by its name or by a conditional callee. */
const TEST = /(?<![\w$])(?:it|test|xit|fit|xtest)(?:\.(?:only|skip|fixme|fails?|concurrent|sequential|serial|todo))*(\.(?:each|for|skipIf|runIf))?\s*\(|\?\s*(?:it|test)(?:\.\w+)*\s*:\s*(?:it|test)(?:\.\w+)*\s*\)\s*\(/g;

/** What a callee may carry after its first name and still call a test or a group. */
const HOW = '(?:\\.(?:only|skip|fixme|fails?|concurrent|sequential|serial|parallel|todo|describe|each|for|skipIf|runIf))*';
/** A type argument: `test<Till>(`. */
const TYPED = '(?:<[^()]*>)?';
/**
 * Every call that may be one of a test or a group: `named`, by its name, a subtest's `t.test` too, by any name that
 * starts like one, and by what a table, a condition or a wrapper gave. Which of the others are one, `isTest` tells.
 */
const CALL = new RegExp(`(?<named>(?<![\\w$]|(?<!\\bt)\\.)[xf]?(?:it|test|describe|context|suite)${HOW}${TYPED}\\s*\\()|` +
  `(?<![\\w$])[xf]?(?:it|test|describe|context|suite)\\w*${HOW}${TYPED}\\s*\\(|[)\`]\\s*\\(`, 'g');
/** A callee that says how its test runs. */
const MARKED = /\.|^[xf](?:it|test|describe|context|suite)\s*\(/;
const WORDS = /^\s*(['"`])\s*\1\s*$/;
const PLAIN = /^\s*(?:(['"`])\s*\1|-?[\d._]+|true|false|null|undefined)\s*$/;
/** The next call on what a call gave, up to its bracket: `testCase('pays')(...)`, `testCase('pays').run(...)`. */
const CALLED = /^\s*(?:(?:\?\.|[.!])\s*[\w$]*\s*)*\(/;
/** A marker under which the test itself runs, or may: a skip in its body can stand behind a return. */
const RUNS = /\bonly\b|\.fails\b|\bf(?:it|describe)\b|\bt\.(?:skip|todo|fixme)\b/;

/** A test file's text: its lines, all of them as one text, that text blanked line by line, and where each line starts in both. */
function view(content) {
  const lines = content.split(/\r?\n/);
  const starts = [];
  lines.reduce((at, line) => { starts.push(at); return at + line.length + 1; }, 0);
  return { lines, starts, raw: lines.join('\n'), text: lines.map((line) => blanked(line) ?? line).join('\n') };
}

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

/** Whether a call on what the call closing at `end` gave holds more than plain values, so a body may stand there. */
function calledOn(text, end) {
  for (let at = end + 1, next = CALLED.exec(text.slice(at)); next; next = CALLED.exec(text.slice(at))) {
    const call = bracket(text, at + next[0].length - 1);
    if (call.parts.some((part) => !PLAIN.test(text.slice(...part)))) return true;
    at = call.end + 1;
  }
  return false;
}

/**
 * Whether a call that CALL finds may run a test: `parts`, its arguments in `text`, and `end`, where it closes. A test
 * has its body behind its title, as an argument, by name too, or in a call on what this one gave. So a literal with
 * nothing but plain values behind it names none, as in `testUser('jane')` or `it('later')`, unless its callee marks a
 * test, as `test.todo('later')` does. A test called by its own name may take its title from anywhere.
 */
function isTest(text, { callee, named: own, parts, end }) {
  if (parts.length === 0) return false;
  const all = parts.map((part) => text.slice(...part));
  const title = all.findIndex((part) => WORDS.test(part));
  if (title !== -1 && (all.slice(title + 1).some((part) => !PLAIN.test(part)) || calledOn(text, end))) return true;
  if (MARKED.test(callee) || all.slice(1).some((part) => /=>|\bfunction\b/.test(part))) return true;
  return !PLAIN.test(all[0]) && (own || /^\s*['"`]/.test(all[0]));
}

/**
 * A test file's text `content`, read as `file`: `words`, how often its code holds each literal, and `calls`, those of
 * tests and groups, in order: `line`, 1-based, and `own`, its text, `title`, null when that is no whole literal,
 * `mutes`, whether the line switches off that one test by a literal, and `holds`, null for a test that holds no other,
 * else all that stands after its title, spaces and the reason of its skip left out. Null when it does not read as code.
 */
function callsOf(content, file) {
  const { lines, starts, raw } = view(content);
  const code = codeOf(raw);
  if (code === null) return null;
  const { text, words } = code;
  let line = 1;
  const found = [...text.matchAll(CALL)].map((match) => {
    while (starts[line] <= match.index) line += 1;
    const open = match.index + match[0].length - 1;
    return { line, open, callee: match[0], named: Boolean(match.groups.named), ...bracket(text, open) };
  }).filter((call) => isTest(text, call));
  const calls = found.map(({ line: at, callee, parts: [first], end }, index) => {
    const literal = WORDS.test(text.slice(...first)) ? unquoted(raw.slice(...first).trim()) : null;
    const title = literal !== null && literal.includes('${') ? null : literal;
    const alone = [found[index - 1], found[index + 1]].every((other) => !other || other.line !== at);
    // A template that goes on over the line has one quote here, which is no literal to a reader of lines.
    const said = text.slice(starts[at - 1], starts[at]);
    const own = said.split('`').length % 2 === 0 ? said.replaceAll('`', ' ') : said;
    const parent = /describe|context|suite/.test(callee) || (found[index + 1] && found[index + 1].open < end);
    const holds = parent ? raw.slice(first[1], end).replace(/\s+/g, '').replace(/\b(skip|todo):(['"`])(?:[^\\]|\\.)*?\2/, '$1') : null;
    return { line: at, own: lines[at - 1].trim(), title, mutes: alone && title !== null && isSwitchOff(own, file) && !isGuard(own, file) && !RUNS.test(own), holds };
  });
  return { words, calls };
}

/** Whether one of `texts`, bare of the escapes of their quotes, holds the literal `title`. */
const stands = (texts, title) => texts.some((text) => ['\'', '"', '`'].some((quote) => text.includes(`${quote}${title}${quote}`)));

/**
 * The added lines of a test file that reword a line of the base, by their number, each with that line. `now` is the file
 * and `base` one state of the base of it, both as `callsOf` reads them, `patch` the diff between the two without context,
 * and `elsewhere` gives every text that state has of the test files the item changed.
 *
 * Each line of the base answers for one, first for the one that kept its title. That title must stand in the file as
 * often as it did, or another test of it went. A new title must stand in no text of `elsewhere`, and the hunk must take
 * out no test that ran: no line tells then which of the two was renamed. Nor does one where a test that ran went from
 * the file with none in its place, since git may pair the lines of two tests alike the other way round. A group, or a
 * test that holds others, must hold what it held.
 */
function rewordsIn(now, base, patch, elsewhere) {
  const found = new Map();
  if (now === null || base === null) return found;
  const within = (from, count = 1) => ({ line }) => line >= Number(from) && line < Number(from) + Number(count);
  const hunks = [...patch.matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)]
    .map(([, from, removed, to, added]) => ({ gone: base.calls.filter(within(from, removed)), came: now.calls.filter(within(to, added)) }));
  const [then, since] = [base, now].map(({ calls }) => new Set(calls.map(({ title }) => title)));
  const ranOnlyIn = (some, other) => some.filter(({ mutes, title }) => !mutes && (title === null || !other.has(title))).length;
  const lost = hunks.some(({ gone, came }) => ranOnlyIn(gone, since) > ranOnlyIn(came, then));
  const often = ({ words }, title) => words.get(title) || 0;
  for (const { gone, came } of hunks) {
    const was = gone.filter(({ mutes }) => mutes);
    const renames = !lost && was.length === gone.length;
    const pair = (call, fits) => {
      const at = was.findIndex((one) => (call.holds === null || call.holds === one.holds) && fits(one));
      if (at !== -1) found.set(call.line, was.splice(at, 1)[0].own);
    };
    const muted = came.filter(({ mutes }) => mutes);
    for (const call of muted) if (often(now, call.title) >= often(base, call.title)) pair(call, ({ title }) => title === call.title);
    for (const call of muted) if (renames && !found.has(call.line) && !stands(elsewhere(), call.title)) pair(call, () => true);
  }
  return found;
}

/**
 * What `rewordsIn` gives for `file` in every state of the base the item's tree holds: `from`, and the tip of each fold
 * in `ranges` that changed the file since. A line counts when it rewords one in each. `changed` are the test files
 * the item changed.
 */
function reworded(git, diff, from, file, now, ranges, changed) {
  if (!switchOffMarkers(file).includes(SWITCH_OFF_BY_LANGUAGE.js[0])) return new Map();
  const folds = ranges.filter(({ held, tip }) => blobAt(git, held, file) !== blobAt(git, tip, file));
  const read = callsOf(now, file);
  const [first, ...since] = [from, ...folds.map(({ tip }) => tip)].map((state) => {
    let texts = null;
    const elsewhere = () => {
      texts ??= changed.map((path) => blobAt(git, state, path).replace(/\\(['"`])/g, '$1'));
      return texts;
    };
    return rewordsIn(read, callsOf(blobAt(git, state, file), file), git([...diff, '-U0', '--inter-hunk-context=0', state, '--', literal(file)]), elsewhere);
  });
  return new Map([...first].filter(([line]) => since.every((lines) => lines.has(line))));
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
    const now = git(['cat-file', 'blob', `:0:${file}`]);
    const { guarded, held } = sortGuards(file, now, off, {
      at: paths.map((path) => blobAt(git, from, path)),
      folds: ranges.flatMap((range) => paths.map((path) => [blobAt(git, range.tip, path), blobAt(git, range.held, path)])),
    });
    const before = reworded(git, diff, from, file, now, ranges, [...status.keys()]);
    for (const entry of off.filter((one) => !held.includes(one))) {
      const was = before.has(entry.line) ? { was: before.get(entry.line) } : null;
      changed[guarded.includes(entry) || was ? 'guarded' : 'switched_off'].push({ file, line: entry.line, text: entry.text.trim(), ...was });
    }
  }
  return changed;
}

/** What one of `guarded` is, in words, `mark` after its name: a guard, or a test the base had switched off, with its line of then. */
function guardWords({ file, line, text, was }, mark = '') {
  return was === undefined ? `guard${mark} ${file}:${line}: ${text}` : `already off${mark} ${file}:${line}: ${text}, before the item: ${was}`;
}

/**
 * The lines that show the reviewer of an item each of the `guarded` its current proof holds, `proof` as proofAtHead reads
 * it: a guard fails no check, so whether the item may skip that test where it does is the reviewer's to weigh, and so is
 * whether a line that rewords a switched-off test still names the same one.
 */
function guardLines(proof) {
  if (proof.state !== 'current') return [];
  return proof.guarded.filter(({ file }) => proof.paths.includes(file)).map((entry) => `  ${guardWords(entry)}`);
}

module.exports = { guardLines, guardWords, testsChanged };
