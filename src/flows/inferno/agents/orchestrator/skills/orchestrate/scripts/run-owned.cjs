'use strict';

/**
 * Which paths an `ownership.editable` entry covers, and whether two entries can name the same
 * file. One predicate serves dispatch, batching and verification, so the scheduler can never
 * send two builders to a file that verify-item would then attribute to only one of them.
 *
 * An entry is a repository-relative path or glob. A plain path owns itself and everything
 * below it, with or without a trailing slash. `./`, `a/../b` and, given the tree, a directory
 * symlink resolve to the real path first, so an alias cannot slip a write past ownership. An
 * entry or a symlink that leaves the tree is refused rather than ignored, while a changed file
 * that leaves it (an untracked link to a shared folder) is simply owned by nobody.
 *
 * No require of run-lib.cjs: run-lib re-exports these as its own.
 */

const fs = require('fs');
const path = require('path');

const { RunError } = require('./run-error.cjs');

function refuse(message) {
  return new RunError(message, 'OWNERSHIP');
}

const GLOB = /[*?[]/;

/** The entry as a normalized path relative to the tree, its symlinked prefix resolved. `real` is the tree's real path when the caller holds it. */
function canonical(entry, tree, real = null) {
  // A spec's entry is refused earlier, with its item and line (run-item-spec.cjs); this names the value.
  if (typeof entry !== 'string' || !entry.trim()) throw refuse(`Ownership requires a path, not ${JSON.stringify(entry)}`);
  const root = real || (tree && fs.realpathSync(tree));
  let value = entry.replace(/\\/g, '/').replace(/\/+$/, '');
  if (root && path.isAbsolute(value)) value = path.relative(root, value).replace(/\\/g, '/');
  value = path.posix.normalize(value).replace(/^\.\//, '');
  if (value === '..' || value.startsWith('../') || path.isAbsolute(value)) {
    throw refuse(`Ownership escapes the tree: ${entry}`);
  }
  if (!root) return value;
  // Resolve the longest existing prefix before the first glob segment: a symlinked directory
  // there is the alias, and what lies past it may not exist yet.
  const parts = value.split('/');
  let count = parts.findIndex((part) => GLOB.test(part));
  if (count === -1) count = parts.length;
  while (count && !fs.existsSync(path.join(root, ...parts.slice(0, count)))) count -= 1;
  const prefix = fs.realpathSync(path.join(root, ...parts.slice(0, count)));
  value = path.relative(root, path.join(prefix, ...parts.slice(count))).replace(/\\/g, '/') || '.';
  if (value === '..' || value.startsWith('../')) throw refuse(`Ownership alias escapes the tree: ${entry}`);
  return value;
}

/** The characters a `[...]` class takes, or null when a range in it runs backwards: `[user-id]` is no class but the name of a route's folder. */
function classOf(text) {
  try {
    return new RegExp(`^[${text.slice(1, -1).replace(/^!/, '^')}]$`);
  } catch {
    return null;
  }
}

/**
 * Whether every `[...]` of `value` can be a name, as the folder of a route is: `[id]`, `[...rest]`, `[[lang]]`. One that
 * holds a negation or a range that runs forward is a class, `[a-z]`, and a bracket nothing closes cannot be read at all.
 */
function spelled(value) {
  const classes = value.match(/\[[^\]/]*\]?/g) || [];
  return classes.every((text) => text.endsWith(']') && (classOf(text) === null || !/^\[(?:[!^]|.*.-.)/.test(text.slice(0, -1))));
}

/** One path segment as tokens: a literal, `?`, `*` or a `[...]` class. */
function segmentTokens(value) {
  const tokens = [];
  for (let i = 0; i < value.length; i += 1) {
    const char = value[i];
    if (char === '[') {
      const end = value.indexOf(']', i + 1);
      if (end === -1) throw refuse(`Unclosed ownership character class: ${value}`);
      const text = value.slice(i, end + 1);
      const regex = classOf(text);
      if (regex) tokens.push({ accepts: (letter) => regex.test(letter) });
      else tokens.push(...text.split('').map((char) => ({ accepts: (letter) => letter === char })));
      i = end;
    } else {
      tokens.push({ star: char === '*', accepts: (letter) => char === '*' || char === '?' || char === letter });
    }
  }
  return tokens;
}

const ASCII = Array.from({ length: 127 }, (_, i) => String.fromCharCode(i + 1));

/** Whether some name matches both segment patterns: a search over the pair of positions. */
function segmentOverlap(a, b) {
  const left = segmentTokens(a);
  const right = segmentTokens(b);
  const alphabet = [...new Set([...a, ...b, ...ASCII])].filter((char) => char !== '/');
  const seen = new Set();
  const queue = [[0, 0]];
  while (queue.length) {
    const [i, j] = queue.pop();
    const key = `${i}:${j}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (i === left.length && j === right.length) return true;
    if (left[i] && left[i].star) queue.push([i + 1, j]);
    if (right[j] && right[j].star) queue.push([i, j + 1]);
    if (!left[i] || !right[j]) continue;
    if (alphabet.some((char) => left[i].accepts(char) && right[j].accepts(char))) {
      queue.push([left[i].star ? i : i + 1, right[j].star ? j : j + 1]);
    }
  }
  return false;
}

/** Whether some path matches both patterns, `**` spanning any number of segments. */
function patternsOverlap(a, b) {
  const left = a.split('/');
  const right = b.split('/');
  const seen = new Set();
  const queue = [[0, 0]];
  while (queue.length) {
    const [i, j] = queue.pop();
    const key = `${i}:${j}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (i === left.length && j === right.length) return true;
    if (left[i] === '**') queue.push([i + 1, j]);
    if (right[j] === '**') queue.push([i, j + 1]);
    if (i === left.length || j === right.length) continue;
    if (left[i] === '**' || right[j] === '**' || segmentOverlap(left[i], right[j])) {
      queue.push([left[i] === '**' ? i : i + 1, right[j] === '**' ? j : j + 1]);
    }
  }
  return false;
}

/** The entry as the glob of every path it owns. */
function pattern(entry, tree, real) {
  const normalized = canonical(entry, tree, real);
  if (normalized === '.') return '**';
  return GLOB.test(normalized) ? normalized : `${normalized}/**`;
}

/** Whether two ownership entries can name the same file. */
function overlaps(left, right, tree) {
  return patternsOverlap(pattern(left, tree), pattern(right, tree));
}

/** What only the search can compare: a glob, and a character of two code units, which it reads as no match. */
const SEARCHED = /[*?[\ud800-\udfff]/;

/** Whether the path `target` matches `glob`, as `patternsOverlap` tells it: under a plain folder by its start, anywhere else by that search. */
function under(target, glob) {
  const folder = glob.slice(0, -3);
  if (!glob.endsWith('/**') || SEARCHED.test(folder) || SEARCHED.test(target)) return patternsOverlap(target, glob);
  return target === folder || target.startsWith(`${folder}/`);
}

/**
 * Whether a file falls under one of an item's `ownership.editable` entries, as a function of the file. It reads
 * each entry from the disk once, at the first file held against it, so it is good for one moment of the tree:
 * a caller that asks again after something wrote there makes a new one.
 */
function owner(editable, tree) {
  const globs = new Map();
  let real = null;
  return (file) => {
    let target;
    try {
      real = real || (tree && fs.realpathSync(tree));
      target = canonical(file, tree, real);
    } catch (error) {
      if (error instanceof RunError && /escapes the tree/.test(error.message)) return false;
      throw error;
    }
    return (editable || []).some((entry) => {
      if (!globs.has(entry)) globs.set(entry, pattern(entry, tree, real));
      return under(target, globs.get(entry));
    });
  };
}

/** Whether `file` falls under one of an item's `ownership.editable` entries, read from the disk as it stands. */
const ownedBy = (file, editable, tree) => owner(editable, tree)(file);

/**
 * Why no file can be held against `entry`, or null when one can: the refusal a file meets that reaches the part at
 * fault. An entry that leaves the tree can be read, and is refused with its own words where a file is held against it.
 */
function unreadable(entry, tree) {
  try {
    canonical(entry, tree).split('/').forEach(segmentTokens);
    return null;
  } catch (error) {
    return /escapes the tree/.test(error.message) ? null : error.message;
  }
}

/** One error per entry of `editable` that cannot be read, naming its item: said when the plan is checked, before a file meets it. */
const editableErrors = (id, editable, tree) => (Array.isArray(editable) ? editable : []).map((entry) => [entry, unreadable(entry, tree)]).filter(([, why]) => why)
  .map(([entry, why]) => `${id}: ownership.editable lists ${entry}, which cannot be read: ${why}; write it as a path or a glob, each [ with its ]`);

module.exports = { canonical, editableErrors, overlaps, ownedBy, owner, spelled, unreadable };
