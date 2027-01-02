'use strict';

/**
 * Whether the test that caught a mutant still is the test it was.
 *
 * A caught entry counts while its line stands (run-mutant-line.cjs), and its test may have changed
 * meanwhile: weakened by a correction, a sibling or a fold of the base, or gone from its path. Its
 * verdict is then about a test nobody has any more. So an entry runs again at the next record once a
 * file its `test` command names, held by the tree at the commit it ran at, is gone at HEAD or lost or
 * changed a line since. It counts for nothing until then, as one whose find strayed does. The file the
 * mutant breaks is no test of it, though a check names it: its line is held on its own, and a check red
 * without the mutant is found by `caughtChecks` (run-mutant-checks.cjs).
 *
 * Two limits, by choice. A file that only gained lines runs nothing again: a sibling that adds its own
 * case to a shared test file is the common one, and a run of every mutant for it would cost a host
 * hours. What an added line does to a test, a skip or a return before its check, is left to its
 * readers: verify-item names a changed test (run-test-changes.cjs) and the review reads it. And only a
 * file the command names is held: a test it selects by name or by folder, as `cargo test <name>` or a
 * package does, and a helper that test loads, are read by nobody here.
 */

const path = require('path');

const lib = require('./run-lib.cjs');

/** Words of a command, a quoted one whole and, where it holds a command of its own, by its words too. */
function wordsOf(text) {
  return [...text.matchAll(/"([^"]*)"|'([^']*)'|[^\s"'`;|&()<>]+/g)].flatMap(([word, double, single]) => {
    const quoted = double === undefined ? single : double;
    return quoted === undefined ? [word] : [quoted, ...(/\s/.test(quoted) ? wordsOf(quoted) : [])];
  });
}

/**
 * The paths a test command may name: each word, without the flag or the variable it is given to
 * (`--config=<path>`) and without the case it selects in the file (`<path>::<case>`, `<path>:<line>`), as
 * it stands and under each other word, as after `cd web` or `--prefix web`. Most are no path at all, which
 * the tree tells.
 */
function namedPaths(command) {
  const words = [...new Set(wordsOf(command).map((word) => word.replace(/^[\w-]+=/, '').replace(/::.*$|:\d+(:\d+)?$/, '')))]
    .filter((word) => word !== '' && !word.startsWith('-'));
  return new Set(words.flatMap((word) => [word, ...words.map((dir) => path.posix.join(dir, word))]).map((word) => path.posix.normalize(word)));
}

/** What git said of a pair of commits, kept by the call: a review holds tens of mutants that ran at one commit. */
const known = new Map();

function once(tree, args) {
  const key = [tree, ...args].join('\0');
  if (!known.has(key)) known.set(key, (lib.git(tree, args, { tolerate: true }) || '').split('\0').filter(Boolean));
  return known.get(key);
}

const DIFF = ['--literal-pathspecs', 'diff', '-z', '--no-renames', '--no-ext-diff', '--no-textconv'];

/** Whether `row` of a `--numstat` says a line of its file went, or that git counts no lines in it. */
const lostLine = (row) => row.split('\t')[1] !== '0';

/**
 * A function that names the files the test of a caught `entry` reads by name and that lost or changed a
 * line between its `at` and HEAD, none for an entry without that commit. The files changed since a
 * commit are read once for all its mutants, and their lines once for each set of files a test names.
 */
function testsChanged(tree) {
  let head = null;
  return (entry) => {
    if (!entry.at || typeof entry.test !== 'string') return [];
    head = head || lib.git(tree, ['rev-parse', 'HEAD']);
    const paths = namedPaths(entry.test);
    const broken = path.posix.normalize(entry.file || '');
    const files = once(tree, [...DIFF, '--name-only', '--diff-filter=DMT', entry.at, head]).filter((file) => paths.has(file) && file !== broken);
    if (files.length === 0) return [];
    return once(tree, [...DIFF, '--numstat', entry.at, head, '--', ...files]).filter(lostLine).map((row) => row.split('\t').slice(2).join('\t'));
  };
}

/**
 * `where`, the place of an entry on the tree (run-mutant-runs.cjs `locate`), holding a caught one to its
 * test as well: one that stands on the line it ran on names that place under `strayed` all the same, and
 * the changed files under `tests`, when its test changed since.
 */
function heldToTest(tree, where) {
  const changed = testsChanged(tree);
  return (entry) => {
    const at = where(entry);
    if (entry.caught !== 'yes' || at.why || at.strayed) return at;
    const tests = changed(entry);
    return tests.length > 0 ? { ...at, strayed: `${entry.file}:${at.line}`, tests } : at;
  };
}

module.exports = { heldToTest, namedPaths, testsChanged };
