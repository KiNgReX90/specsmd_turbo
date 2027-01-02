'use strict';

/**
 * The tests an item changed, as verify-item puts them in its proof (`tests_changed`, run-item-proof.cjs):
 *
 *   modified, deleted   the test files (run-test-files.cjs) the diff's start `from` held and the item
 *                       modified or deleted, a new one never
 *   switched_off        every line the item added that switches a test off, a new test too, as
 *                       { file, line, text }, `line` 1-based in the new file
 *   guarded             every line it added that mutes nothing new, in the same shape: a guard of a new
 *                       test, and a line that rewords a switch-off of the base or puts one back, that
 *                       one with `was`, the base's line
 *
 * A JS or TS test's call may go on over several lines: one that holds its skip and does not say so by itself, an option
 * on a line of its own or a name behind a line break, is read with that call (`markedLines` in run-test-calls.cjs).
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
 * A line rewords a switch-off of the base when the call it stands on is the one the base had in its place, the
 * same code but for the words of its title and of the reason for its skip, and nothing it runs ran on the base
 * (`rewordsIn`). What the diff does not prove to be one stays switched off, but where the item puts a test back that a
 * sibling took out, skipped as the base has it (run-test-put-back.cjs).
 *
 * Whatever the words say, code that ran on the base and now stands only under a skip is switched off (`addMuted`):
 * a live test renamed and guarded, or moved into a group that was skipped before, where the item added no skip.
 */

const { baseLines } = require('./run-fold.cjs');
const { bodiesIn, conditionsOf, count } = require('./run-test-bodies.cjs');
const { OFF, bareAt, markedLines, readTests, view } = require('./run-test-calls.cjs');
const { unquoted } = require('./run-test-code.cjs');
const { bracket, guardsIn, holdsTests, isGuard, isScript, isSwitchOff, isTestFile, nextCall, parseAddedLines } = require('./run-test-files.cjs');
const { handedLines } = require('./run-answer-list.cjs');
const { blobAt, moveSources, movedSwitchOffs } = require('./run-test-moves.cjs');
const { ranOver, standing } = require('./run-test-gone.cjs');
const { onlyNewRows, rowsKept } = require('./run-test-new-rows.cjs');
const { broughtBack, goneOf } = require('./run-test-put-back.cjs');
const { NAMED, WORDS, before, partsOf } = require('./run-test-rows.cjs');

/** What a file that is read by its lines alone holds as code, in the shape `textOf` gives (codeOver). */
const NO_CODE = { marked: new Map(), read: { makers: new Map() } };
const literal = (file) => `:(literal)${file}`;
const depth = (text) => /^\s*/.exec(text)[0].length;

/** How many lines a guard's condition and the title after it may take. */
const REACH = 40;
/** Any call that may name a test or a group, up to the literal it opens with: wide, since a title it misses would pass a mute. `test.step(` names none. */
const TITLED = /(?:\b[xf]?(?:it|test|describe|context|suite)\w*(?:\.(?!step\b)\w+)*|[)`])\s*\(\s*(?=(['"`]))/g;
/** A call of a test, by its name or by a conditional callee. */
const TEST = /(?<![\w$])(?:it|test|xit|fit|xtest)(?:\.(?:only|skip|fixme|fails?|concurrent|sequential|serial|todo))*(\.(?:each|for|skipIf|runIf))?\s*\(|\?\s*(?:it|test)(?:\.\w+)*\s*:\s*(?:it|test)(?:\.\w+)*\s*\)\s*\(/g;

/** A call that mutes every other test, by its name or by its options. */
const ONLY = /^\w+(?:\.\w+)*\.only\b|^f(?:it|describe)\b|\bonly:/;
/** A file that may hold a skip, a guard, a todo or an only. */
const MAY_SKIP = /skip|fixme|todo|only|fails|runIf|\bx(?:it|test|describe|context|suite|specify)\b/;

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
  let after = at + 1;
  while (after < lines.length && !(/\S/.test(lines[after]) && depth(lines[after]) <= depth(lines[at]))) after += 1;
  return guardsIn(text.slice(start, starts[at + REACH])).filter((guard) => guard.cut[0] < lines[at].length).map(({ cut, value, when, call }) => {
    const { title, name } = call === null ? around(file, at, cut[0]) : named(file, call < 0 ? call : start + call);
    const block = call === null ? [] : titlesIn(file, start + cut[0], starts[after]);
    const condition = raw.slice(start + value[0], start + value[1]).replace(/\s+/g, '');
    return { key: JSON.stringify([title, title === null ? name : '', when, condition]), titles: title === null ? null : [title, ...block] };
  });
}

/** The guards of a call that goes on over several lines, `skips` as markedLines gives them, each as `guardsAt` gives one. */
function guardsOver(read, skips) {
  return skips.map(({ mark, to, value, when, call }) => {
    const { title, name } = named(read, call);
    const condition = read.raw.slice(...value).replace(/\s+/g, '');
    return { key: JSON.stringify([title, title === null ? name : '', when, condition]), titles: title === null ? null : [title, ...titlesIn(read, mark, to)] };
  });
}

/** The guards that stand on `line` of a test file, by the line alone or by its call, or null where one that is none stands there. */
function guardsOn({ read, seen, marked }, line, file) {
  if (isGuard(seen.lines[line - 1], file)) return guardsAt(seen, line - 1);
  const over = marked.get(line);
  return over && over.guards !== null && (over.first < line || !isSwitchOff(seen.lines[line - 1], file)) ? guardsOver(read, over.guards) : null;
}

/** Adds to `counts` how often `text`, one of the test file `file`, holds each guard, times `sign`. */
function countGuards(counts, text, file, sign = 1) {
  text.seen.lines.forEach((_, at) => {
    for (const { key } of guardsOn(text, at + 1, file) || []) counts.set(key, (counts.get(key) || 0) + sign);
  });
  return counts;
}

/**
 * The guards among `off`, the switch-off lines the item added to `file`, whose text is `now`: `guarded`, those on
 * a test the base did not hold, and `held`, those the base held on the same test. `base` holds what the base has of
 * the file, `at` its start and, per fold since, `[tip, held, landing]`. Each text is one `textOf` gives, of '' where there is none.
 *
 * A landing may be cut from the run itself (run-landing.cjs). What it holds at both ends is then the run's own, so only what it
 * brought in is the base's: a test that it added, or gave or took a skip, and nothing of a file it left as it was.
 */
function sortGuards(file, now, off, base) {
  const guards = off.filter((entry) => guardsOn(now, entry.line, file) !== null);
  if (guards.length === 0) return { guarded: [], held: [] };
  const folds = base.folds.filter(([tip, held, landing]) => !(landing && tip.seen.raw === held.seen.raw));
  const texts = [...base.at, ...folds.map(([tip]) => tip)].filter(({ seen }) => seen.raw !== '');
  const brought = folds.flatMap(([tip, held, landing]) => {
    const [came, stood] = [tip, held].map(({ seen }) => titlesIn(seen));
    const more = (title) => [came, stood].map((titles) => titles.filter((one) => one === title).length).reduce((now, then) => now > then);
    return landing ? came.filter((title) => more(title) || standing(tip.read, title) !== standing(held.read, title)) : came;
  });
  const titles = new Set([...base.at.flatMap(({ seen }) => titlesIn(seen)), ...brought]);
  const over = countGuards(new Map(), now, file);
  for (const text of base.at) countGuards(over, text, file, -1);
  for (const [tip, held] of base.folds) { countGuards(over, tip, file, -1); countGuards(over, held, file); }
  const sorted = { guarded: [], held: [] };
  for (const entry of guards) {
    const muting = guardsOn(now, entry.line, file).filter((guard) => texts.length > 0 && (guard.titles === null || guard.titles.some((title) => titles.has(title))));
    // Where the file holds more of one than the base did, no line tells which is the item's, so each counts.
    if (!muting.some(({ key }) => over.get(key) > 0)) sorted[muting.length === 0 ? 'guarded' : 'held'].push(entry);
  }
  return sorted;
}

const sum = (counts) => counts.reduce((all, one) => all + one, 0);

/**
 * The calls of tests and groups by their own name in a file `read` (run-test-calls.cjs), in order: `code`, the call with
 * the words of its title and of the reason for its skip left out, `title`, null when that is no whole literal, `marks`,
 * the lines its name, its skips and its reason stand on, `last`, its last line, `alone`, whether nothing else stands on
 * the first and the last, `off`, whether a literal skips it, `own`, what it says up to its skip, and `open` and `end`.
 */
function testCalls(read) {
  const { raw, text, lines, starts, calls, skips, lineOf } = read;
  const over = new Map();
  for (const skip of skips) over.set(skip.from, [...(over.get(skip.from) || []), skip]);
  const worded = ([from, to]) => WORDS.test(text.slice(from, to)) && !raw.slice(from, to).includes('${');
  return [...calls.values()].filter(({ names, start }) => NAMED.test(names[0]) && text[start - 1] !== '.').map(({ start, open, end, parts }) => {
    const [title, options] = parts;
    const named = title !== undefined && worded(title);
    const own = over.get(start) || [];
    const reason = options && text[options[0]] === '{' ? partsOf(read, options[0]).filter(([from, to]) => /^skip\s*:/.test(text.slice(from, to)))
      .map(([from, to]) => [from + /^skip\s*:\s*/.exec(text.slice(from, to))[0].length, to]).find(worded) : undefined;
    const said = parts.map((part) => {
      if (part === title && named) return '';
      return part === options && reason ? bareAt(read, [part[0], reason[0]]) + bareAt(read, [reason[1], part[1]]) : bareAt(read, part);
    });
    const marks = [start, ...own.map(({ mark }) => mark), ...(reason ? [reason[0]] : [])].map(lineOf);
    const last = lineOf(end);
    const beside = text.slice(starts[marks[0] - 1], start) + text.slice(end + 1, starts[last] ?? text.length);
    return {
      title: named ? unquoted(raw.slice(...title)) : null, marks, last, code: [bareAt(read, [start, open + 1]), ...said].join(','),
      alone: /^\s*(?:await\s+|return\s+)?[;,)\s]*$/.test(beside), off: own.some(({ state }) => state === OFF),
      own: lines.slice(marks[0] - 1, Math.max(...marks)).map((row) => row.trim()).join(' '), open, end,
    };
  });
}

/** Whether one of `texts`, bare of the escapes of their quotes, holds the literal `title`. */
const stands = (texts, title) => texts.some((text) => ['\'', '"', '`'].some((quote) => text.includes(`${quote}${title}${quote}`)));

/** Whether the body `code` ran in one of the files `reads`. An empty one ran where a test by its own name has one too, since many a call takes an empty function. */
function ranIn(reads, code) {
  if (code === '') return reads.some((read) => bodiesIn(read).some((body) => body.own && body.code === '' && read.state[body.open] !== OFF));
  return reads.some((read) => count(read, code).slice(0, OFF).some((times) => times > 0));
}

/**
 * The added lines of a test file that reword a line of the base, by their number, each with that line. `now` is the file
 * and `base` one state of the base of it, as readTests gives them, `patch` the diff between the two without context,
 * `reads` every test file the item changed as that state has it, and `texts` the text of each.
 *
 * A hunk rewords only when it takes out calls of tests alone and puts in as many: a line outside those calls may hold a
 * test under another name. The call at the same place among them has the same code, no test it holds ran on the base, and
 * no text of the base holds its new title: no line tells then which of the two went.
 */
function rewordsIn(now, base, patch, reads, texts) {
  const found = new Map();
  if (!now.whole || !base.whole) return found;
  const [came, gone] = [now, base].map((read) => {
    const marked = new Map();
    for (const call of testCalls(read)) for (const line of new Set(call.marks)) marked.set(line, [...(marked.get(line) || []), call]);
    return marked;
  });
  /** The calls whose name, skip or reason stands on one of the `many` lines from `from`, or null when a line is part of none of them. */
  const on = (marked, from, many = 1) => {
    const held = new Set();
    for (let line = Number(from); line < Number(from) + Number(many); line += 1) for (const call of marked.get(line) || []) held.add(call);
    const calls = [...held].sort((one, two) => one.open - two.open);
    let reach = Number(from) - 1;
    for (const { marks, last } of calls) if (marks[0] <= reach + 1) reach = Math.max(reach, last);
    return reach >= Number(from) + Number(many) - 1 ? calls : null;
  };
  let [bodies, opens] = [null, null];
  const ran = new Map();
  for (const [, from, removed, to, added] of patch.matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)) {
    const [out, put] = [on(gone, from, removed), on(came, to, added)];
    if (!out || !put || out.length !== put.length) continue;
    put.forEach((call, index) => {
      const was = out[index];
      if (!call.off || !was.off || call.code !== was.code || !call.alone || !was.alone || ONLY.test(call.code)) return;
      if (call.title !== was.title && stands(texts, call.title)) return;
      if (bodies === null) {
        bodies = bodiesIn(base).filter(({ own }) => own);
        opens = bodies.map(({ open }) => open);
      }
      const held = bodies.slice(before(opens, was.open), before(opens, was.end));
      if (held.some(({ open, code }) => (open === was.open || code !== '') && ran.set(code, ran.get(code) ?? ranIn(reads, code)).get(code))) return;
      for (const line of call.marks) found.set(line, was.own);
    });
  }
  return found;
}

/**
 * What `rewordsIn` gives for `file` in every state of the base the item's tree holds: `from`, and the tip of each fold
 * in `ranges` that changed the file since. A line counts when it rewords one in each. `changed` are the test files
 * the item changed, and `at` reads one of them in a state.
 */
function reworded(git, diff, from, file, now, ranges, changed, at) {
  const folds = ranges.filter(({ held, tip }) => blobAt(git, held, file) !== blobAt(git, tip, file));
  const [first, ...since] = [from, ...folds.map(({ tip }) => tip)].map((state) => {
    const reads = changed.map((path) => at(state, path));
    return rewordsIn(now, at(state, file), git([...diff, '-U0', '--inter-hunk-context=0', state, '--', literal(file)]), reads, reads.map(({ raw }) => raw.replace(/\\(['"`])/g, '$1')));
  });
  return new Map([...first].filter(([line]) => since.every((lines) => lines.has(line))));
}

/**
 * Adds to `red`, of each of the files `held`, the lines where code stands only under a skip that ran on the base. `now` is
 * the file, `added` the lines the item added a skip on, and `red` holds those of them that are switched off without this.
 * `tally` gives how often the base and the item's tree hold a piece of code, each as `count` does, and `strange` how often
 * it went from one condition to another.
 *
 * Under a skip the item added, any run less of that code is enough, since no line tells which of its copies went. Under
 * one that stood before, it must have come there. A run less that a line of `red` answers for is told already.
 */
function addMuted(held, tally, strange) {
  const under = new Map();
  for (const file of held) {
    for (const { open, code } of bodiesIn(file.now)) if (file.now.state[open] !== 0 && code !== '') under.set(code, [...(under.get(code) || []), { ...file, open }]);
  }
  for (const [code, places] of under) {
    const [was, is] = tally(code);
    // Up to each way of standing, how many fewer of it there are, and whether as many more stand under a stronger skip.
    const fewer = [1, 2, OFF].map((upTo) => sum(was.slice(0, upTo)) - sum(is.slice(0, upTo)));
    // As many may run, but some under a condition that was not theirs.
    const turned = was[2] > 0 && is[2] > 0 ? strange(code) : 0;
    const less = Math.max(...fewer, turned);
    if (less <= 0) continue;
    const came = turned > 0 || fewer.some((times, index) => times > 0 && sum(is.slice(index + 1)) > sum(was.slice(index + 1)));
    const found = places.map(({ now, added, red, open }) => {
      const over = now.skipsOver(open).filter(({ state }) => state !== 0);
      const marks = over.map(({ mark }) => now.lineOf(mark));
      const start = now.calls.has(open) ? now.calls.get(open).start : open;
      const own = over.find(({ from }) => from === start);
      return { red, told: marks.some((line) => red.has(line)), line: now.lineOf(own ? own.mark : start), new: marks.find((line) => added.has(line)) };
    });
    if (found.filter(({ told }) => told).length >= less) continue;
    const by = found.filter((one) => !one.told && one.new !== undefined);
    for (const one of by) one.red.add(one.new);
    if (by.length === 0 && came) for (const { red, told, line } of found) if (!told) red.add(line);
  }
}

/**
 * How the test files `scripts` of the item hold a piece of code, over the base and the item's tree: `blob` and `at` give
 * one of them in a state, as text and as code, `textOf` reads a text both ways, `tally` gives how often the base and the
 * item's tree hold a piece, each as `count` does, and `strange` how often it went from one condition to another.
 *
 * The base is what `from` holds and what each fold in `ranges` brought in since. `status` tells how the item changed each
 * file.
 */
function codeOver(git, from, ranges, scripts, status) {
  const texts = new Map();
  /** `content` read line by line, `seen`, and as code, `read`, with the lines a test is switched off on, `marked`. */
  const textOf = (content) => {
    if (!texts.has(content)) {
      const read = readTests(content);
      texts.set(content, { seen: view(content), read, marked: markedLines(read) });
    }
    return texts.get(content);
  };
  const blobs = new Map();
  /** The text of `path` as `state` of the base has it, or as the item's tree has it for the state ''. */
  const blob = (state, path) => {
    const key = `${state}:${path}`;
    if (!blobs.has(key)) blobs.set(key, state === '' && (status.get(path) || 'D') === 'D' ? '' : blobAt(git, state === '' ? ':0' : state, path));
    return blobs.get(key);
  };
  const reads = new Map();
  const at = (state, path) => {
    if (!reads.has(state)) reads.set(state, new Map());
    const held = reads.get(state);
    if (!held.has(path)) held.set(path, textOf(blob(state, path)).read);
    return held.get(path);
  };
  const tallies = new Map();
  const tally = (code) => {
    const over = (state) => scripts.map((path) => count(at(state, path), code)).reduce((all, one) => all.map((times, index) => times + one[index]), [0, 0, 0, 0]);
    if (!tallies.has(code)) {
      const folded = ranges.map(({ held: old, tip }) => [over(tip), over(old)]);
      tallies.set(code, [folded.reduce((all, [more, less]) => all.map((times, index) => times + more[index] - less[index]), over(from)), over('')]);
    }
    return tallies.get(code);
  };
  const strange = (code) => {
    const under = new Map();
    const add = (state, sign) => scripts.flatMap((path) => conditionsOf(at(state, path), code)).forEach((one) => under.set(one, (under.get(one) || 0) + sign));
    add('', 1);
    for (const [state, sign] of [[from, -1], ...ranges.flatMap(({ held: old, tip }) => [[tip, -1], [old, 1]])]) add(state, sign);
    const [more, fewer] = [1, -1].map((sign) => sum([...under.values()].map((times) => Math.max(0, sign * times))));
    return Math.min(more, fewer);
  };
  return { at, blob, textOf, tally, strange };
}

/**
 * The tests the item changed over its `files` from `from`, read through `git`, its scratch index, by `diff`, the
 * arguments of its diff (run-item-proof.cjs), with the fold `ranges` since, the `tips` of the base the tree holds, the ids of
 * the `items` themselves, the `answers` for what they put back (run-test-answer.cjs), and `helps`, which tells a file that the config names as one that drives
 * the real app for the tests.
 */
function testsChanged(git, diff, from, files, ranges, tips = [], items = [], answers = null, helps = undefined) {
  const changed = { modified: [], deleted: [], switched_off: [], guarded: [] };
  const read = files.filter((file) => isTestFile(file) || /\.rs$/i.test(file));
  if (read.length === 0) return changed;
  const sources = moveSources(git, from, files);
  const moved = movedSwitchOffs(git, from, sources, ranges);
  const status = new Map();
  // A file that is what it was at `from` though a fold changed it: the item undid that, and no line of the diff says so.
  for (const { held: old, tip } of ranges) {
    for (const file of git(['diff', '--name-only', '--no-renames', '-z', old, tip, '--', ...read.map(literal)]).split('\0').filter(Boolean)) status.set(file, '=');
  }
  const fields = git([...diff, '--name-status', '-z', from, '--', ...read.map(literal)]).split('\0').filter(Boolean);
  for (let i = 0; i + 1 < fields.length; i += 2) status.set(fields[i + 1], fields[i][0]);
  const every = [...new Set([...status.keys(), ...sources.values()])];
  const scripts = every.filter(isScript);
  const { at, blob, textOf, tally, strange } = codeOver(git, from, ranges, scripts, status);
  const nothingWent = onlyNewRows({ git, at, blob, textOf, from, ranges, sources, paths: every.filter(isTestFile) });
  let ledger = null;
  const ran = () => { ledger ??= ranOver({ at, from, every: every.filter(holdsTests), ranges }); return ledger; };
  const wentLive = () => ran().gone().length > 0;
  const held = [];
  for (const file of read) {
    const letter = status.get(file);
    if (isTestFile(file) && (letter === 'M' || letter === 'T')) changed.modified.push(file);
    if (isTestFile(file) && letter === 'D') changed.deleted.push(file);
    if (!letter || letter === 'D') continue;
    // Any other file is read by its lines, and as code only for a line that switches a test off.
    const script = isScript(file);
    const { marked, read: { makers } } = script && MAY_SKIP.test(blob('', file)) ? textOf(blob('', file)) : NO_CODE;
    const paths = [file, sources.get(file)].filter(Boolean);
    const bases = () => paths.flatMap((path) => [from, ...ranges.map(({ tip }) => tip)].map((state) => at(state, path)));
    const added = parseAddedLines(git([...diff, '-U0', from, '--', literal(file)])).filter(({ line, text }) => {
      const { name, on, alone } = makers.get(line) || {};
      // A const the base had may mute each test by it, and no line of those says so. By a new one each stands on a line of its own,
      // as a new test does, and one that is gone may be any of them.
      if (on && bases().some(({ known }) => known.has(name)) && !bases().some(({ known }) => known.get(name) === on)) return true;
      return !(alone && !wentLive()) && (isSwitchOff(text, file) || marked.has(line));
    });
    const base = added.length > 0 && ranges.length > 0 ? baseLines(git, ranges, file) : new Set();
    const off = moved(file, added.filter((entry) => !base.has(entry.line)));
    if (off.length === 0 && !(script && MAY_SKIP.test(blob('', file)))) continue;
    const { guarded, held: same } = sortGuards(file, textOf(blob('', file)), off, {
      at: paths.map((path) => textOf(blob(from, path))),
      folds: ranges.flatMap((range) => paths.map((path) => [textOf(blob(range.tip, path)), textOf(blob(range.held, path)), range.landing !== undefined])),
    });
    const words = off.length > 0 ? reworded(git, diff, from, file, at('', file), ranges, [...new Set([...scripts, file])], at) : new Map();
    /** Whether the skips on `line` are told by the rows of a table, and only new ones have one. */
    const kept = (line) => (marked.get(line)?.tables ?? [null]).every((rows) => rows && rowsKept(at('', file), rows, bases()) && nothingWent() && !wentLive());
    const left = off.filter((entry) => !same.includes(entry) && !guarded.includes(entry) && !words.has(entry.line) && !kept(entry.line)).map(({ line }) => line);
    const { back, gone } = left.length > 0 ? broughtBack({ at, from, file, was: sources.get(file) || file, ran: ran(), tips, git, files, items, answers, helps }, left) : { back: new Map(), gone: new Map() };
    for (const [line, said] of back) words.set(line, said);
    const red = new Set(left.filter((line) => !back.has(line)));
    held.push({ file, now: at('', file), off: off.filter((entry) => !same.includes(entry)), words, added: new Set(off.map(({ line }) => line)), red, gone });
  }
  addMuted(held, tally, strange);
  for (const { file, off, words, red, gone } of held) {
    const rows = red.size > 0 ? git(['cat-file', 'blob', `:0:${file}`]).split(/\r?\n/) : [];
    for (const line of [...red].sort((a, b) => a - b)) changed.switched_off.push({ file, line, text: rows[line - 1].trim(), ...goneOf(gone.get(line)), ...answers?.offAt(file, line) });
    for (const { line, text } of off.filter((entry) => !red.has(entry.line))) changed.guarded.push({ file, line, text: text.trim(), ...(words.has(line) ? { was: words.get(line) } : null), ...answers?.freeAt(file, line) });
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
 * whether a line that rewords a switched-off test still names the same one. One that was answered comes with each test it was told
 * with; `answered` gives those alone, for a reader who weighs no other.
 */
function guardLines(proof, answered = false) {
  if (proof.state !== 'current') return [];
  return proof.guarded.filter(({ file, answer }) => proof.paths.includes(file) && (answer || !answered)).flatMap((entry) => [`  ${guardWords(entry)}`, ...handedLines(entry, proof.file)]);
}

module.exports = { codeOver, guardLines, guardWords, testsChanged };
