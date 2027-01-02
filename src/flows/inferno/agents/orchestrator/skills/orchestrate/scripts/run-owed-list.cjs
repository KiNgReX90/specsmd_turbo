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
 * here along. An entry is another matter: a file that lacks one of this machine is refused, until the other one was given it too.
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

/** The words of the first entry on the list of `record` that the one of `other` lacks, or null where it holds them all, as often as they were given. */
function beyondList(record, other) {
  const [mine, theirs] = [record, other].map((one) => listOf(one).filter((entry) => !isRun(entry)));
  const keys = theirs.map(keyOf);
  const more = mine.find((entry) => {
    const at = keys.indexOf(keyOf(entry));
    if (at >= 0) keys.splice(at, 1);
    return at < 0;
  });
  return more ? more.says : null;
}

/** Those of `runs` that the list of `record` lacks and that ran an entry on it. */
function lackedRuns(record, runs) {
  const held = new Set(listOf(record).map(keyOf));
  return runs.filter((one) => held.has(one.run) && !held.has(keyOf(one)));
}

/** The runs on the list of `record`. */
const runsOf = (record) => listOf(record).filter(isRun);

/**
 * `record` as another machine brought it, its list in the order it has, with the verdicts of `runs`, which this machine holds. Those on
 * one line stand behind that list, where the last one holds, or in front of it. They go behind a last verdict there that this machine
 * holds too, and in front where the last of this machine is on that list already. Only two that no list ever held together go by their
 * time, since the clocks of two machines differ. A run without a verdict gives way to any.
 */
function withRuns(record, runs) {
  const [theirs, mine] = [runsOf(record), runs].map((list) => new Map(list.filter(({ holds }) => holds !== null).map((one) => [keyOf(one), one])));
  const lacked = lackedRuns(record, [...mine.values()]);
  if (lacked.length === 0) return record;
  const last = (held, run) => [...held].filter(([, one]) => one.run === run).at(-1);
  const behind = ({ run }) => {
    const [brought, own] = [last(theirs, run), last(mine, run)];
    return !brought || (!theirs.has(own[0]) && (mine.has(brought[0]) || (own[1].time || '') > (brought[1].time || '')));
  };
  return { ...record, owedRuns: [...lacked.filter((one) => !behind(one)), ...listOf(record), ...lacked.filter(behind)] };
}

module.exports = { beyondList, inheritedList, keyOf, lackedRuns, linesOf, runsOf, withEntries, withMore, withRuns };
