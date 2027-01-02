'use strict';

/**
 * The list of the lines of a closed set that wait on a run, as the signed record of a dispatch holds it under `owedRuns`.
 * What such a line is and who asks for it: run-owed-runs.cjs.
 *
 * The list only grows. It holds an entry as a hand-back gave it, `{item, says, file, line, find, replace, test}` and `check` for a
 * plain check, or a run of one, `{run, item, holds, log, why, red, anew, files, at, time}`, whose `run` is the hash of the entry it ran.
 * A line is known by its item and its words. The newest entry with them holds, under the number the first one got, and its last run
 * says how it stands, so a run of an entry that was replaced meanwhile closes nothing. A record without the key is one that owes none,
 * as every record before this rule is.
 *
 * Two machines may each run a line of one record. Neither verdict is lost by a carry: the list that comes in takes those of the one
 * here along, and the newest holds. An entry is another matter, since a hand-back of one dispatch is given in one place.
 */

const { hash } = require('./run-snapshot.cjs');

const listOf = (record) => (record && Array.isArray(record.owedRuns) ? record.owedRuns : []);
const keyOf = (entry) => hash(entry);

/** The lines of `item` on the list of `record`, by their number: the entry that holds with its `key`, every entry a hand-back gave it, and its last run or null. */
function linesOf(record, item) {
  const mine = listOf(record).filter((one) => one.item === item);
  const given = new Map();
  for (const entry of mine.filter((one) => one.run === undefined)) given.set(entry.says, [...(given.get(entry.says) || []), entry]);
  return [...given.values()].map((versions, index) => {
    const entry = versions.at(-1);
    const key = keyOf(entry);
    return { n: index + 1, item, entry, key, versions, run: mine.filter((one) => one.run === key).at(-1) || null };
  });
}

/** `record` with `more` on its list, or as it is without any. */
const withMore = (record, more) => (more.length > 0 ? { ...record, owedRuns: [...listOf(record), ...more] } : record);

/** `record` with the entries a hand-back gave: one that holds as it was given before is not put on the list again. */
const withEntries = (record, entries = []) => entries.reduce((held, entry) =>
  (linesOf(held, entry.item).some(({ key }) => key === keyOf(entry)) ? held : withMore(held, [entry])), record);

/** What the record of a new dispatch takes along of the list: for each of `items` its own part of the one in `recordOf(item)`, the record that answered for it. */
const inheritedList = (items, recordOf) => withMore({}, items.flatMap((item) => listOf(recordOf(item)).filter((one) => one.item === item)));

const isRun = (one) => one.run !== undefined;

/** The words of the first entry on the list of `record` that the one of `other` does not go on from, or null where it holds them all. */
function beyondList(record, other) {
  const [mine, theirs] = [record, other].map((one) => listOf(one).filter((entry) => !isRun(entry)));
  const more = mine.find((entry, index) => theirs[index] === undefined || keyOf(entry) !== keyOf(theirs[index]));
  return more ? more.says : null;
}

/** Those of `runs` that the list of `record` lacks and that ran an entry on it, each once. */
function lackedRuns(record, runs) {
  const held = new Set(listOf(record).map(keyOf));
  return runs.filter((one) => held.has(one.run) && !held.has(keyOf(one)) && held.add(keyOf(one)));
}

/** The runs on the list of `record`. */
const runsOf = (record) => listOf(record).filter(isRun);

/** `record` as another machine brought it, with the verdicts of `runs`, which this one read, in the order of their time. A run without a verdict gives way to any. */
function withRuns(record, runs) {
  const mine = lackedRuns(record, runs).filter(({ holds }) => holds !== null);
  if (mine.length === 0) return record;
  const when = ({ holds, time }) => (holds === null || !time ? 0 : Date.parse(time));
  return { ...record, owedRuns: [...listOf(record).filter((one) => !isRun(one)), ...[...runsOf(record), ...mine].sort((one, other) => when(one) - when(other))] };
}

module.exports = { beyondList, inheritedList, keyOf, lackedRuns, linesOf, runsOf, withEntries, withMore, withRuns };
