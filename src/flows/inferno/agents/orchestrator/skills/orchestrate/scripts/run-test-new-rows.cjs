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
const { hunksOf } = require('./run-test-moves.cjs');
const { loopsOf, partsOf } = require('./run-test-rows.cjs');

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

/**
 * Those of the lines `gone` of the file `read` of the base that hold more than what the item wrote again of tables that got a
 * skip for new rows, in `now`, that file as `textOf` gives it since: a table whose rows all run there still, under as many tests.
 */
function besideTables(read, { read: now, marked }, gone) {
  const spared = new Map();
  for (const rows of [...marked.values()].flatMap(({ tables }) => tables.filter(Boolean))) {
    const [ran] = rowCodes(now, rows);
    const list = listsIn(read).find(({ open, codes }) => !spared.has(open) && codes.length > 0 && codes.every((code) => ran.has(code)));
    if (!list) continue;
    const { list: held, loops } = loopsOf(read, list.open);
    if (loopsOf(now, now.inside[rows[0].at[0]]).loops.length >= loops.length) spared.set(list.open, [held, ...loops]);
  }
  const parts = [...spared.values()].flat();
  return gone.filter((line) => [...read.text.slice(read.starts[line - 1], read.starts[line]).matchAll(/[\w$'"`]/g)]
    .some(({ index }) => !parts.some(([from, to]) => from <= read.starts[line - 1] + index && read.starts[line - 1] + index < to)));
}

/**
 * Gives whether an item took nothing out of the test files `paths` but what it wrote again of a table with a skip for new rows
 * (`besideTables`): of what they held at `from`, its start, but for what a fold of `ranges` took out since, and of what each fold
 * brought. The rest of the base is no word of the item: a sibling may have taken it out before. `at`, `blob` and `textOf` are
 * those of `codeOver` (run-test-changes.cjs), `sources` where a moved file stood.
 */
function onlyNewRows({ git, at, blob, textOf, from, ranges, sources, paths }) {
  /** What changed in the file `path` between the states `was` and `now` ('' for the item's tree), where it stands as `to`, as hunksOf tells it. */
  const between = (was, now, path, to = path) => {
    const [one, two] = [blob(was, path), blob(now, to)];
    if (one === two) return [];
    if (one !== '' && two !== '') return hunksOf(git, `${was}:${path}`, `${now || ':0'}:${to}`);
    return [{ from: 1, removed: one === '' ? 0 : at(was, path).starts.length, to: 1, added: two === '' ? 0 : at(now, to).starts.length }];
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
    if (gone.length > 0) gone = besideTables(at(state, path), textOf(blob('', to)), gone);
    if (gone.length === 0) return true;
    const folded = new Map();
    for (const { held, tip } of ranges.slice(nth)) {
      for (const line of linesOf(between(held, tip, path), 'from', 'removed')) {
        const said = at(held, path).lines[line - 1];
        folded.set(said, (folded.get(said) || 0) + 1);
      }
    }
    const { lines } = at(state, path);
    return gone.every((line) => {
      const times = folded.get(lines[line - 1]) || 0;
      folded.set(lines[line - 1], times - 1);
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
