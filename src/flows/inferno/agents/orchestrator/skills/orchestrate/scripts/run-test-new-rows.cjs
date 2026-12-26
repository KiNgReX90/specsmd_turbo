'use strict';

/**
 * Whether a table of tests got its skip for new rows alone (run-test-changes.cjs): the loop reads a skip of each row, and only
 * one that the item adds has any. Then that skip is a guard of a new test, and no switch-off.
 *
 * Each row the base held runs as it did, and the item took nothing else out of any test file (`onlyNewRows`): a
 * test or a row that is gone may be the one under the skip now, in other words. An item that changes more in its tests
 * writes the new case as a test of its own, which its title tells for one.
 *
 * Node builtins only: the scripts run inside projects with no node_modules.
 */

const { bareAt } = require('./run-test-calls.cjs');
const { holdsTests } = require('./run-test-files.cjs');
const { hunksOf } = require('./run-test-moves.cjs');
const { FUNCTION, loopsOf, partsOf } = require('./run-test-rows.cjs');

/** A statement that brings names in from another file, up to where it ends. One without a name runs that file, which may hold tests. */
const BRINGS = /^[ \t]*(?:import\s+(?:type\s+)?([\w$*{][^;'"`()=]*?)\s*\bfrom\s*|(?:const|let|var)\s+([\w$]+|\{[^{}()]*\})\s*=\s*(?:require|await\s+import)\s*\(\s*)(['"])\s*\3\s*\)?[ \t]*;?/gm;

/** The code of each row of the table `rows` of a file (tableRows) but for its skip: of those that run, and of those that have one. */
function rowCodes(read, rows) {
  const codeOf = ({ at: [from, to], parts }) => read.text[from] + parts.map((part) => bareAt(read, part)).join(',') + read.text[to - 1];
  return [true, false].map((runs) => new Set(rows.filter(({ skip }) => (skip === null) === runs).map(codeOf)));
}

/** The lists of a file, each with where it opens and the code of each thing it holds. */
function listsIn(read) {
  read.lists ??= [...read.close.keys()].filter((open) => read.text[open] === '[').map((open) => ({ open, codes: partsOf(read, open).map((part) => bareAt(read, part)) }));
  return read.lists;
}

/** Whether the files `reads` of the base hold a row of the table `rows` of `now` (tableRows) that runs there, and none that has a skip there. */
function rowsKept(now, rows, reads) {
  const [ran, muted] = rowCodes(now, rows);
  const held = reads.flatMap((read) => listsIn(read).flatMap(({ codes }) => codes));
  return held.some((code) => ran.has(code)) && !held.some((code) => muted.has(code));
}

/** The statements of a file that bring names in (BRINGS), each as `at`, [from, to], and `by`, what each name is there and of which file. */
function broughtInto({ raw, text }) {
  return [...text.matchAll(BRINGS)].map(({ 0: said, 1: names, 2: asked, index }) => {
    const [, , file] = /(['"])([^'"]*)\1/.exec(raw.slice(index, index + said.length));
    const by = new Map();
    const [, whole, inner = ''] = /^([^{]*)(?:\{([^{}]*)\})?/.exec(names || asked);
    for (const [list, open] of [[whole, ''], [inner, '{']]) {
      for (const part of list.split(',').map((each) => each.trim()).filter(Boolean)) {
        by.set(/[\w$]*$/.exec(part)[0], `${open}${part.replace(/^type\s+(?!as\b)/, '').replace(/\s+as\s+|\s*:\s*/, ':')} of ${file}`);
      }
    }
    return { at: [index, index + said.length], by };
  });
}

/**
 * The statements of the file `read` that bring names in and took no test with them when they changed, each as [from, to]: in
 * `now`, that file since, each name is what it was or stands in the steps of tests alone. By another one a table may have other
 * rows, and a test another condition.
 */
function broughtStill(read, now) {
  const brings = broughtInto(now);
  const since = new Map(brings.flatMap(({ by }) => [...by]));
  const inSteps = (place) => (now.calls.get((now.stepsAt(place) || [])[0])?.parts || []).some(([from, to]) => place < to && FUNCTION.test(now.text.slice(from, place)));
  const used = (name) => [...now.text.matchAll(new RegExp(`(?<![\\w$.])${name.replaceAll('$', '\\$')}(?![\\w$])`, 'g'))]
    .some(({ index }) => !brings.some(({ at: [from, to] }) => from <= index && index < to) && !inSteps(index));
  return broughtInto(read).filter(({ by }) => [...by].every(([name, from]) => since.get(name) === from || !used(name))).map(({ at }) => at);
}

/**
 * Those of the lines `gone` of the file `read` of the base that hold more than what the item wrote again of tables that got a
 * skip for new rows, in `now`, that file as `textOf` gives it since, or of what brings names in (`broughtStill`): a table whose
 * rows all run there still, under as many tests. Of two with the same rows it is the one whose loop is among those lines.
 */
function besideTables(read, { read: now, marked }, gone) {
  const spared = new Map();
  for (const rows of [...marked.values()].flatMap(({ tables }) => tables.filter(Boolean))) {
    const [ran] = rowCodes(now, rows);
    const fit = listsIn(read).filter(({ open, codes }) => !spared.has(open) && codes.length > 0 && codes.every((code) => ran.has(code))).map(({ open }) => ({ open, ...loopsOf(read, open) }));
    const one = fit.find(({ loops }) => loops.some(([from]) => gone.includes(read.lineOf(from)))) || fit[0];
    if (one && loopsOf(now, now.inside[rows[0].at[0]]).loops.length >= one.loops.length) spared.set(one.open, [one.list, ...one.loops]);
  }
  const parts = [...[...spared.values()].flat(), ...broughtStill(read, now)];
  return gone.filter((line) => [...read.text.slice(read.starts[line - 1], read.starts[line]).matchAll(/[\w$'"`]/g)]
    .some(({ index }) => !parts.some(([from, to]) => from <= read.starts[line - 1] + index && read.starts[line - 1] + index < to)));
}

/**
 * Gives whether an item took nothing out of the test files `paths` but what it wrote again of a table with a skip for new rows
 * (`besideTables`): of what they held at `from`, its start, but for what a fold of `ranges` took out since, and of what each fold
 * brought. The rest of the base is no word of the item: a sibling may have taken it out before. `at`, `blob` and `textOf` are
 * those of `codeOver` (run-test-changes.cjs), `sources` where a moved file stood. A file that can hold no test is read by its lines:
 * it may hold rows, but for a picture and the like.
 */
function onlyNewRows({ git, at, blob, textOf, from, ranges, sources, paths }) {
  const saidIn = (state, path) => blob(state, path).split(/\r?\n/);
  /** What changed in the file `path` between the states `was` and `now` ('' for the item's tree), where it stands as `to`, as hunksOf tells it. */
  const between = (was, now, path, to = path) => {
    const [one, two] = [blob(was, path), blob(now, to)];
    if (one === two || (!holdsTests(path) && `${one}${two}`.includes('\0'))) return [];
    if (one !== '' && two !== '') return hunksOf(git, `${was}:${path}`, `${now || ':0'}:${to}`);
    return [{ from: 1, removed: one === '' ? 0 : saidIn(was, path).length, to: 1, added: two === '' ? 0 : saidIn(now, to).length }];
  };
  /** The lines of hunks, by where each begins and how many it holds. */
  const linesOf = (hunks, first, many) => hunks.flatMap((hunk) => Array.from({ length: hunk[many] }, (_, index) => hunk[first] + index));
  const moved = new Map([...sources].map(([file, source]) => [source, file]));
  const kept = (state, nth, path) => {
    const to = moved.get(path) || path;
    let gone = linesOf(between(state, '', path, to), 'from', 'removed');
    if (gone.length > 0 && nth > 0) {
      const brought = new Set(linesOf(between(ranges[nth - 1].held, state, path), 'to', 'added'));
      gone = gone.filter((line) => brought.has(line));
    }
    const said = saidIn(state, path);
    gone = gone.filter((line) => /[\w$'"`]/.test(said[line - 1]));
    if (gone.length > 0 && holdsTests(path)) gone = besideTables(at(state, path), textOf(blob('', to)), gone);
    if (gone.length === 0) return true;
    const folded = new Map();
    for (const { held, tip } of ranges.slice(nth)) {
      for (const line of linesOf(between(held, tip, path), 'from', 'removed')) {
        const was = saidIn(held, path)[line - 1];
        folded.set(was, (folded.get(was) || 0) + 1);
      }
    }
    return gone.every((line) => {
      const times = folded.get(said[line - 1]) || 0;
      folded.set(said[line - 1], times - 1);
      return times > 0;
    });
  };
  let all = null;
  return () => {
    all ??= [from, ...ranges.map(({ tip }) => tip)].every((state, nth) => paths.every((path) => kept(state, nth, path)));
    return all;
  };
}

module.exports = { onlyNewRows, rowsKept };
