'use strict';

/**
 * The lines of a closed set that wait on a run, for an intent planned under the new rules (run-rules.cjs).
 *
 * A line of a closed form, a closed list or the closed set of a cause is closed by a run, red on a planted break and green on the
 * code, and never by reading. One that cannot run when its builder hands back is an owed run: `accept-dispatch --owed-runs` puts it
 * on the list of its item (run-owed-list.cjs), with the break and the command its run takes. `review --run-owed` runs them
 * (run-owed-turn.cjs), and nothing else closes one.
 *
 * A run counts while the files it read have the bytes it read: the one it broke, those its command names, and where none of these
 * is a test file every test file of the item too. They are known by their blobs, so a rebase, a fold and another machine void
 * nothing that left them alone. One that showed a line does not hold is past once anything of the item changed.
 *
 * A command that is red on the code before any break proves nothing on its line: the fault may be the code's or the test's, or the
 * machine lacks what the command needs, as a browser. Nothing tells the two apart but its log, so such a line stays owed, on this
 * machine or another, and its builder comes second.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { acceptDispatchCall, forReaders, itemReviewCall, owedRunsCall, recordStartCall, recordWaitCall } = require('./run-call.cjs');
const dispatch = require('./run-dispatch.cjs');
const { namedPaths } = require('./run-mutant-tests.cjs');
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
 * the flag, which accept-dispatch refuses for an old intent before this reads it (`refuseFlags` in run-rules.cjs).
 */
function owedOf(tree, record, text) {
  const { intent, items } = (record || {}).assignment || {};
  if (text === undefined || !intent) return undefined;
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

// --- how the lines of an item stand ------------------------------------------------------------------------------

const listed = (words) => (words.length > 3 ? `${words.slice(0, 3).join(', ')} and ${words.length - 3} more` : words.join(' and '));

/** The blob of each of `files` at the commit `at`, null for what is no file there. */
function blobsAt(tree, at, files) {
  const rows = files.length === 0 ? [] : lib.git(tree, ['ls-tree', '-z', '--full-tree', at, '--', ...files]).split('\0').filter(Boolean);
  const held = new Map(rows.map((row) => row.split('\t')).map(([head, file]) => [file, head.split(' ')]));
  return Object.fromEntries(files.map((file) => [file, held.has(file) && held.get(file)[1] === 'blob' ? held.get(file)[2] : null]));
}

/** What the runner writes itself under the ledger, which a command may name and no run is held to. */
const written = (file) => lib.inLedger(file) && !/\/(?:work-items\/[^/]+|brief)\.md$/.test(file);

/** What tells the blobs a run of an entry at the commit `at` read, `owned` the files of its item. It lists the tree once for all of them. */
function boundTo(tree, at, owned) {
  const all = lib.git(tree, ['ls-tree', '-r', '-z', '--name-only', '--full-tree', at]).split('\0').filter((file) => file !== '' && !written(file));
  let tests = null;
  return (entry) => {
    const names = namedPaths(entry.test);
    const named = all.filter((file) => names.has(file));
    if (!named.some(isTestFile)) tests = tests || all.filter((file) => isTestFile(file) && lib.ownedBy(file, owned, tree));
    return blobsAt(tree, at, [...new Set([entry.file, ...named, ...(named.some(isTestFile) ? [] : tests)])].sort());
  };
}

/** The files that are no longer what the last `run` of a line read: those it is bound to, and for one that does not hold or is red on the code whatever its builder may have corrected. */
function movedSince(tree, record, run) {
  const now = blobsAt(tree, 'HEAD', Object.keys(run.files));
  const moved = Object.keys(now).filter((file) => now[file] !== run.files[file]);
  if (moved.length > 0 || !(run.holds === 'no' || run.red)) return moved;
  return lib.gitLines(tree, ['diff', '--name-only', '--no-renames', run.at, 'HEAD'], { tolerate: true })
    .filter((file) => !lib.inLedger(file) && lib.ownedBy(file, record.assignment.ownership.editable, tree));
}

/** How a line stands: `state`, `ran` for one whose run holds and counts, and for any other the `words` that say why it is open. */
function stateOf(tree, record, { run }) {
  if (!run) return { state: 'unrun', words: 'it never ran' };
  const moved = movedSince(tree, record, run);
  if (moved.length > 0) return { state: 'stale', words: `${listed(moved)} changed since it ran` };
  if (run.holds === 'yes') return { state: 'ran' };
  if (run.holds === 'no' || run.red) return { state: run.red ? 'red' : 'fails', words: `${run.why} (log ${run.log})` };
  return { state: 'unread', words: `its last run read nothing: ${run.why}` };
}

/** Every line of `item` on the list of the record that answers for it, with how it stands. None for an old intent. */
function owedLines(tree, intent, item) {
  if (!isNew(intent)) return [];
  const record = dispatch.lastRecord(tree, intent.id, item.id);
  return linesOf(record, item.id).map((line) => ({ ...line, ...stateOf(tree, record, line) }));
}

/** Those of them that no run closes. */
const openRuns = (tree, intent, item) => owedLines(tree, intent, item).filter(({ state }) => state !== 'ran');

// --- what comes next ---------------------------------------------------------------------------------------------

const MACHINE = 'a machine that lacks what a command needs, as a browser or a service, is no fault of the builder: the same call runs there or later';

/** What ends each way `open`, the open lines of an item, can stand: the builder of one that does not hold, the machine or the builder of one that is red on the code, the break or the command given anew, then the runs. */
function waysOn(tree, { intent, item, config }, open) {
  // Required here, not at the top: run-review-ladder loads run-review-decided, which loads the modules this one is loaded by.
  const { dispatchLine } = require('./run-review-ladder.cjs');
  const [fails, red, unread] = ['fails', 'red', 'unread'].map((kind) => open.some(({ state }) => state === kind));
  const correct = () => dispatchLine(tree, intent.id, item, config).replace(/ --why .*$/, '');
  const anew = open.filter(({ state, run }) => state === 'unread' && run.anew);
  const { dispatchId, phase, completion } = anew.length > 0 ? dispatch.lastRecord(tree, intent.id, item.id) : {};
  const reported = phase === 'accepted' ? JSON.stringify(completion.reported) : undefined;
  return [
    ...(fails ? [`a line that does not hold is its builder's to correct, in the code or in the test. ${correct()}`] : []),
    ...(red || unread ? [MACHINE] : []),
    ...(red && !fails ? [`where the log of a command that is red on the code shows a fault of the code or of the test, that is its builder's to correct. ${correct()}`] : []),
    ...(anew.length > 0 ? [`owed run ${listed(anew.map(({ n }) => String(n)))} ${anew.length > 1 ? 'need' : 'needs'} another break or another command: ` +
      acceptDispatchCall(tree, dispatchId, reported, null, placed(anew.map(({ entry }) => ({ item: entry.item, says: entry.says }))))] : []),
    `${fails ? 'once its correction is committed, ' : ''}run ${owedRunsCall(tree, item.id)}`,
  ];
}

/** The call that goes on with the review of an item: the record of the files `lenses` wrote, by a reader per part of a lens, or the review itself where none waits. */
function reviewOn(tree, intent, item, lenses = null) {
  if (!lenses) return itemReviewCall(tree, item.id);
  // Required here, not at the top: run-review-quality loads the modules this one is loaded by.
  const { notedRanges } = require('./run-review-quality.cjs');
  const noted = notedRanges(tree, intent.id, item.id);
  const readers = (lens) => ((noted.filter((one) => one.lens === lens).at(-1) || {}).parts || [null]).length;
  return forReaders(`${recordStartCall(tree, item.id, lenses)}, then ${recordWaitCall(tree, item.id)}`,
    { contract: readers('contract'), quality: readers('quality') });
}

module.exports = { boundTo, entryLines, openRuns, owedLines, owedOf, placed, reviewOn, waysOn };
