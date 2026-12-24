'use strict';

/**
 * What an item's own check, its `finalize_check`, says and its command does not do. verify-item judges
 * the check by its exit code alone, and three slips give it an exit code its words do not mean:
 *   - prose behind an npm script goes to the script as arguments;
 *   - a `git grep` over a path that holds no file finds nothing, so `! git grep` and a count of zero are
 *     green over a path that is mistyped, moved or gone. Prose behind the last path is such a path;
 *   - a `git grep` without `--untracked` skips the files the item adds, since verify-item runs before
 *     the commit that makes git track them.
 * plan-lint asks all three before a builder starts (run-plan-lint-check.cjs), and verify-item asks the
 * paths again, since a build may move one (run-item-check.cjs).
 *
 * A finding stops a plan, so each rule holds to what the line and the tree say for certain, and says
 * nothing about the rest: a line run-check-shell.cjs does not read, a command with a variable or a
 * substitution among its words, one a wrapper of the host is handed, any path of a line that changes
 * directory, and a `git grep` that reads a revision, the index or files git ignores. Nor does it name
 * a path the check itself asks `test` about, as `test ! -e <path>` does. Only `git grep` is read, whose
 * files the tree can name on any machine: a plain `grep` may read what a build makes elsewhere.
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const lib = require('./run-lib.cjs');
const { commandsOf } = require('./run-check-shell.cjs');

const texts = (words) => words.map((word) => word.text);
const sure = (words) => words.every((word) => word.sure);
/** A path without what changes nothing in it: `./src/` is `src`. */
const plain = (file) => path.posix.normalize(file).replace(/(?<=.)\/$/, '');

// ---------------------------------------------------------------------------
// Words behind an npm script
// ---------------------------------------------------------------------------

/** The options of npm that take the next word. An option npm does not know takes none: the word behind it goes to the script. */
const NPM_VALUE = /^(?:-w|-C|--(?:prefix|workspace|loglevel|script-shell|node-options|userconfig|globalconfig|cache|registry|omit|include))$/;
const PATH_LIKE = /[/.][\w*]/;

/**
 * The first npm script of a check that is handed prose, `{ script, words }`, or null. A word that is a
 * path, as in `npm run test test/store.test.ts`, is an argument npm hands on with a `--` or without.
 */
function handedOn(tree, check) {
  const isPath = (word) => PATH_LIKE.test(word) || fs.existsSync(path.join(tree, word));
  for (const command of (commandsOf(check) || []).filter((words) => words[0].text === 'npm' && sure(words))) {
    const all = texts(command).slice(1);
    const given = all.includes('--') ? all.slice(0, all.indexOf('--')) : all;
    const [verb, ...behind] = given.filter((word, at) => !word.startsWith('-') && !NPM_VALUE.test(given[at - 1]));
    if (!/^(?:run|run-script|test|t)$/.test(verb)) continue;
    const [script, ...words] = verb.startsWith('run') ? behind : ['test', ...behind];
    if (!words.every(isPath)) return { script, words: words.join(' ') };
  }
  return null;
}

// ---------------------------------------------------------------------------
// The paths of a git grep
// ---------------------------------------------------------------------------

/** The long options of `git grep` that take the next word. */
const LONG_VALUE = /^--(?:max-depth|max-count|after-context|before-context|context|threads)$/;
/** A cluster of short ones: its flags, then the one that takes the rest of the word or else the next one (`-O` the rest alone). */
const SHORT = /^-?([^ABCmefO]*)([ABCmefO]?)(.*)$/s;
/** The options that make it read other files than the tree's own, tracked or new. */
const OTHER_FILES = /^--(?:cached|no-index|no-exclude-standard|recurse-submodules)$/;
/** A pattern every line holds, so a quiet grep for it asks only whether its paths hold a line at all. */
const ANY_LINE = new Set(['', '.', '^']);

const PATHSPEC = /^(?::\(([^)]*)\)|:([!^/]*):?)?(.*)$/s;
const KNOWN_MAGIC = new Set(['top', 'exclude', 'glob', 'literal']);
const WILD = /[*?]/;

/**
 * One path of a `git grep`, or null for a form this reader does not know: its `text`, the `path` in it,
 * whether git leaves it `out`, and `covers(file, wide)`. A `*` of a pathspec crosses folders, which one
 * of a host's globs does not (lib.readGlob), but for `:(glob)` and for a bare one the shell expands
 * first; `wide` reads those two as crossing as well.
 */
function pathspec({ text, glob }) {
  const [, long, short, rest] = PATHSPEC.exec(text);
  const magic = long === undefined ? [...(short || '')].map((sign) => (sign === '/' ? 'top' : 'exclude')) : long.split(',');
  const literal = magic.includes('literal');
  if (magic.some((name) => !KNOWN_MAGIC.has(name)) || rest.startsWith('/') || (!literal && /[[\\]/.test(rest))) return null;
  const file = plain(rest);
  const wild = !literal && WILD.test(file);
  const crossing = new RegExp(`^${file.split(/(\*+|\?)/).map((part) => (/^\*/.test(part) ? '.*' : part === '?' ? '.' : part.replace(/[.+^${}()|]/g, '\\$&'))).join('')}$`, 's');
  const covers = (one, wide = false) => {
    if (!wild) return file === '.' || one === file || one.startsWith(`${file}/`);
    return wide || !(glob || magic.includes('glob')) ? crossing.test(one) : lib.matchesAny(one, [`/${file}`]);
  };
  return { text, path: file, wild, out: magic.includes('exclude'), covers };
}

/** Whether `word`, the first behind the pattern with no `--` in the line, is a revision, as git reads it before it reads a path. */
const isRevision = (tree, word) => lib.git(tree, ['rev-parse', '--verify', '--quiet', word], { tolerate: true }) !== null;

/**
 * What a command reads as a `git grep` over the tree's own files, or null when it is none, or one this
 * reader cannot tell: its `paths` (pathspec), whether it reads `untracked` files, whether it stays
 * `shallow` under a depth, and whether it only `asks` if its paths hold a line at all.
 */
function grepOf(tree, command) {
  const words = texts(command);
  if (words[0] !== 'git' || words[1] !== 'grep' || !sure(command)) return null;
  const patterns = [];
  const flags = new Set();
  let at = 2;
  for (; at < words.length && words[at] !== '--' && /^(?:-.+|[()])$/s.test(words[at]); at += 1) {
    const word = words[at];
    if (OTHER_FILES.test(word)) return null;
    if (word.startsWith('--')) {
      flags.add(word.split('=')[0]);
      if (LONG_VALUE.test(word)) at += 1;
      continue;
    }
    const [, cluster, letter, attached] = SHORT.exec(word);
    if (cluster.includes('q')) flags.add('--quiet');
    if (letter === 'e' || letter === 'f') patterns.push(letter === 'e' ? attached || words[at + 1] : null);
    if (letter && letter !== 'O' && !attached) at += 1;
  }
  if (patterns.length === 0) {
    if (words[at] === '--') at += 1;
    if (at >= words.length) return null;
    patterns.push(words[at]);
    at += 1;
  }
  const cut = words.indexOf('--', at);
  const named = command.slice(cut < 0 ? at : cut + 1);
  // What stands before the `--` is a revision, whose files are not the tree's, or an option git refuses there.
  if (cut > at || (cut < 0 && named.length > 0 && (named.some((word) => word.text.startsWith('-')) || isRevision(tree, named[0].text)))) return null;
  const paths = named.map(pathspec);
  return paths.includes(null) ? null : {
    paths, untracked: flags.has('--untracked'), shallow: flags.has('--max-depth'),
    asks: flags.has('--quiet') && patterns.length === 1 && ANY_LINE.has(patterns[0]),
  };
}

/** Each `git grep` of a check that reads the tree from its top, and the paths the check asks `test` about itself. */
function grepsOf(tree, check) {
  const commands = commandsOf(check) || [];
  const named = (...names) => commands.filter((command) => names.includes(command[0].text));
  const greps = named('cd', 'pushd', 'popd').length > 0 ? [] : commands.map((command) => grepOf(tree, command)).filter(Boolean);
  return { greps, asked: new Set(named('test', '[', '[[').flatMap(texts).filter(Boolean).map(plain)) };
}

/** Whether the tree holds a file under `spec` that a `git grep` can read, one git does not track yet included. A tree or a path git cannot read says yes. */
function holds(tree, spec) {
  const listed = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', spec],
    { cwd: tree, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  return listed.status !== 0 || listed.stdout.split('\0').some((file) => file && fs.existsSync(path.join(tree, file)));
}

/** Whether an entry of an item's `ownership.editable` may make a file under `spec`; in doubt it may. */
function mayMake(tree, entry, spec) {
  if (!spec.wild) return lib.overlaps(entry, spec.path, tree);
  const file = plain(entry);
  if (spec.covers(file, true)) return true;
  const [one, other] = [file, spec.path].map((text) => text.split(/[*?[]/)[0]);
  return (one !== file || other.startsWith(`${file}/`)) && (one.startsWith(other) || other.startsWith(one));
}

/** Each path a `git grep` of the check names where git reads no file, but for one that an entry of `coming` may still make. */
function lostPaths(tree, check, coming = []) {
  const { greps, asked } = grepsOf(tree, check);
  const lost = greps.flatMap((grep) => grep.paths)
    .filter((spec) => !spec.out && !asked.has(spec.path) && !holds(tree, spec.text) && !coming.some((entry) => mayMake(tree, entry, spec)));
  return [...new Set(lost.map((spec) => spec.text))];
}

/**
 * The files of `adds`, which the item adds, that a `git grep` of the check covers and skips, since git
 * does not track them yet. One that only asks whether its paths hold a line at all, the guard in front of
 * another, answers the same without them where a path holds a file today.
 */
function skippedFiles(tree, check, adds) {
  if (adds.length === 0) return [];
  const skips = grepsOf(tree, check).greps.filter((grep) => !grep.untracked && !grep.shallow).map(({ paths, asks }) => {
    const [out, read] = [paths.filter((spec) => spec.out), paths.filter((spec) => !spec.out)];
    if (asks && (read.length === 0 || read.some((spec) => holds(tree, spec.text)))) return () => false;
    return (file) => (read.length === 0 || read.some((spec) => spec.covers(file))) && !out.some((spec) => spec.covers(file, true));
  });
  return adds.filter((file) => skips.some((skip) => skip(plain(file))));
}

module.exports = { handedOn, lostPaths, skippedFiles };
