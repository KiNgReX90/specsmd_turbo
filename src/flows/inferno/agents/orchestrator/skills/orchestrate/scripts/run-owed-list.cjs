'use strict';

/**
 * The list of the lines of a closed set that wait on a run, as the signed record of a dispatch holds it under `owedRuns`.
 * What such a line is and who asks for it: run-owed-runs.cjs.
 *
 * The list only grows. It holds an entry as a hand-back gave it, `{item, says, file, line, find, replace, test}` and `check` for a
 * plain check, or a run of one, `{run, item, holds, log, why, anew, files, at}`, whose `run` is the hash of the entry it ran. A line is
 * known by its item and its words. The newest entry with them holds, under the number the first one got, and its last run says how
 * it stands, so a run of an entry that was replaced meanwhile closes nothing. A record without the key is one that owes none, as
 * every record before this rule is.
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

/** The words of the first line on the list of `record` that the one of `other` does not go on from, or null where it holds the whole. */
function beyondList(record, other) {
  const theirs = listOf(other);
  const more = listOf(record).find((one, index) => theirs[index] === undefined || keyOf(one) !== keyOf(theirs[index]));
  if (!more) return null;
  return more.says || (listOf(record).find((one) => one.run === undefined && keyOf(one) === more.run) || {}).says || more.run;
}

module.exports = { beyondList, inheritedList, keyOf, linesOf, withEntries, withMore };
