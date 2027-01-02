'use strict';

/**
 * The lines of a closed set that wait on a run, for an intent planned under the new rules (run-rules.cjs).
 *
 * A line of a closed form, a closed list or the closed set of a cause is closed by a run, red on a planted break and green on the
 * code, and never by reading. One that cannot run when its builder hands back is an owed run: `accept-dispatch --owed-runs` puts it
 * on the list of its item (run-owed-list.cjs), with the break and the command its run takes.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { occurrences } = require('./run-mutate-entries.cjs');
const { keyOf, linesOf } = require('./run-owed-list.cjs');
const { isNew } = require('./run-rules.cjs');
const { isTestFile } = require('./run-test-files.cjs');
const { namesCopy, namesTree } = require('./run-tree-path.cjs');

const { RunError } = lib;

const squash = (text) => String(text).replace(/\s+/g, ' ').trim();
const counted = (count, one) => `${count} ${one}${count === 1 ? '' : 's'}`;

// --- what a hand-back may put on the list ------------------------------------------------------------------------

/** What a printed call leaves to fill in of an entry. */
const PLACES = { says: '<the line of the set>', file: '<path>', line: '<n>', find: '<text>', replace: '<the break>', test: '<command>' };
const KEYS = ['item', ...Object.keys(PLACES), 'check'];
/** Entries with the places of a printed call, each with what its site knows already. */
const placed = (known) => `[${known.map((one) => `{${Object.entries({ item: '<id>', ...PLACES, ...one })
  .map(([key, value]) => `"${key}":${key === 'line' ? value : JSON.stringify(value)}`).join(',')}}`).join(',')}]`;
const USAGE = `--owed-runs is a JSON array with one entry for each line that cannot run now, and [] where every line ran: '${placed([{}])}', ` +
  'with "check":true in it for a command that is no test but a plain check';

/** The lines of `file` as they lie in the tree, or null for what is no file in it. A review plants the break in the commit, and this reads what it will hold. */
function linesIn(tree, file) {
  const abs = path.join(tree, file);
  if (path.posix.isAbsolute(file) || file.startsWith('../') || file === '..' || !fs.existsSync(abs) || !fs.statSync(abs).isFile()) return null;
  return fs.readFileSync(abs, 'utf8').replace(/\n$/, '').split('\n');
}

/** One entry of `--owed-runs` as the list keeps it. `bad` makes its refusal. */
function entryOf(tree, items, raw, bad) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) throw bad('is no object');
  const unknown = Object.keys(raw).filter((key) => !KEYS.includes(key));
  if (unknown.length > 0) throw bad(`holds ${unknown.join(', ')}, and an entry holds ${KEYS.join(', ')} alone`);
  for (const key of ['says', 'file', 'find', 'replace', 'test']) {
    const value = raw[key];
    if (typeof value !== 'string' || (key !== 'replace' && value.trim() === '') || value === PLACES[key]) throw bad(`has no ${key}`);
    if (/[\r\n]/.test(value)) throw bad(`has more than one line in its ${key}`);
  }
  if (raw.check !== undefined && raw.check !== true) throw bad('has a check that is not true: leave it out where the command is a test');
  const { item = items.length === 1 ? items[0] : undefined, line, find, replace, test } = raw;
  if (item === undefined) throw bad(`names no item, and the dispatch covers ${items.join(', ')}`);
  if (!items.includes(item)) throw bad(`names the item ${item}, and the dispatch covers ${items.join(', ')}`);
  const file = path.posix.normalize(raw.file);
  if (lib.inLedger(file)) throw bad(`breaks ${file}, a file of the plan, which no test reads`);
  if (isTestFile(file)) throw bad(`breaks ${file}, a test file: the break is one in what the test holds`);
  const text = linesIn(tree, file);
  if (text === null) throw bad(`breaks ${file}, which is no file of this tree`);
  if (!Number.isInteger(line) || line < 1 || line > text.length) throw bad(`breaks line ${line} of ${file}, which has ${counted(text.length, 'line')}`);
  const times = occurrences(text[line - 1], find);
  if (times !== 1) throw bad(`has a find that stands ${times === 0 ? 'nowhere' : `${times} times`} on ${file}:${line}, and it has to stand there once`);
  if (find === replace) throw bad('has a replace that changes nothing, so it is no break');
  if (namesTree(tree, test) || namesCopy(tree, test)) throw bad('has a test that names the tree by its path: write . in its place, since the run may go in a tree beside it');
  return { item, says: squash(raw.says), file, line, find, replace, test: test.trim(), ...(raw.check ? { check: true } : {}) };
}

/**
 * What `--owed-runs` of an accept says, as the list keeps it, each entry checked against the files as they lie. Undefined without
 * the flag and for an old intent.
 */
function owedOf(tree, record, text) {
  const { intent, items } = (record || {}).assignment || {};
  if (text === undefined || !intent || !isNew(lib.findIntent(lib.readLedger(tree), intent))) return undefined;
  const refused = (problem) => new RunError(problem ? `--owed-runs: ${problem}. ${USAGE}` : USAGE, 'BAD_ARGS', 1);
  let given;
  try {
    given = JSON.parse(text);
  } catch (error) {
    throw refused();
  }
  if (!Array.isArray(given)) throw refused();
  const entries = given.map((raw, index) => entryOf(tree, items, raw, (problem) => refused(`entry ${index + 1} ${problem}`)));
  const twice = entries.findIndex((one, index) => entries.findIndex(({ item, says }) => item === one.item && says === one.says) !== index);
  if (twice >= 0) throw refused(`entry ${twice + 1} says the same line of ${entries[twice].item} again: ${entries[twice].says}`);
  return entries;
}

/** What an accept prints of the entries it took. */
const entryLines = (record, entries = []) => entries.map((entry) =>
  `owed run ${linesOf(record, entry.item).find(({ key }) => key === keyOf(entry)).n} of ${entry.item}: ${entry.says}`);

module.exports = { entryLines, owedOf };
