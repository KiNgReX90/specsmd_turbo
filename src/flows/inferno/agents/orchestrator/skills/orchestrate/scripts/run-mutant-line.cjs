'use strict';

/**
 * The line a caught mutant ran on, as the tree holds it now.
 *
 * A record that runs an entry writes beside its verdict `at`, the commit it read the entry's line
 * at. The diff since then tells a line that shifted from one that was rewritten or removed: a line
 * outside every hunk keeps its verdict on the number the hunks above it move it to, and a line
 * inside one has none, however often its find still stands elsewhere (run-mutant-runs.cjs `locate`).
 *
 * An entry recorded before the key takes as `at` the newest commit of its review file whose tree
 * holds its find on its line. A review file no commit of this clone holds yet was run on the tree
 * as it is.
 */

const path = require('path');
const { spawnSync } = require('child_process');

const lib = require('./run-lib.cjs');
const { carried, hunksOf } = require('./run-fold.cjs');

const DIFF = ['diff', '-U0', '--inter-hunk-context=0', '--no-renames', '--no-color', '--no-ext-diff', '--no-textconv'];
/** A commit as the runner writes one, so nothing a review file holds reads as an option of git. */
const COMMIT = /^[0-9a-f]{40,64}$/;

/**
 * The number the line of `entry` has in its file now, by the diff since `at`, or null when that diff
 * changed the line or the entry has no `at`. It reads the file as it stands in the tree, as `locate` does.
 */
function lineNow(tree, entry) {
  if (!COMMIT.test(entry.at || '')) return null;
  const diff = lib.git(tree, [...DIFF, entry.at, '--', `:(literal)${path.posix.normalize(entry.file)}`], { tolerate: true });
  const line = diff === null ? null : carried(hunksOf(diff), Number(entry.line));
  return line === null ? null : String(line);
}

/** The lines of `file` at `commit`, blank first ones included, which `lib.git` would trim; none when that commit holds no such file. */
function linesAt(tree, commit, file) {
  const result = spawnSync('git', ['show', `${commit}:${path.posix.normalize(file)}`], { cwd: tree, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  return result.status === 0 ? result.stdout.split('\n') : [];
}

/** `based` gives a caught entry of the review file `rel` the commit its line was read at, and leaves any other as it is. */
function runLines(tree, rel) {
  const memo = new Map();
  const once = (key, read) => {
    if (!memo.has(key)) memo.set(key, read());
    return memo.get(key);
  };
  const held = (commit) => once(commit, () => lib.git(tree, ['cat-file', '-e', `${commit}^{commit}`], { tolerate: true }) !== null);
  const commits = () => once('commits', () => lib.gitLines(tree, ['log', '--format=%H', '--', rel.split(path.sep).join('/')], { tolerate: true }));
  const holds = (commit, entry) => (once(`${commit}:${entry.file}`, () => linesAt(tree, commit, entry.file))[Number(entry.line) - 1] || '').includes(entry.find);
  const based = (entry) => {
    if (entry.caught !== 'yes' || typeof entry.find !== 'string') return entry;
    if (COMMIT.test(entry.at || '') && held(entry.at)) return entry;
    const at = commits().length === 0 ? lib.git(tree, ['rev-parse', 'HEAD'], { tolerate: true }) : commits().find((commit) => holds(commit, entry));
    return { ...entry, at: at || undefined };
  };
  return { based };
}

/** Put `entry` on the line of `place`, where it stands now. No run read that line yet, so the commit its old one was read at goes. */
const standAt = (entry, { file = entry.file, line }) => Object.assign(entry, { file, line, at: undefined });

module.exports = { lineNow, runLines, standAt };
