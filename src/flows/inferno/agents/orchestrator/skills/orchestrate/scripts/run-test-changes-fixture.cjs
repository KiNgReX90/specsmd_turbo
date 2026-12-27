'use strict';

// A repository of its own in which a test reads what run-test-changes.cjs says of an item: the base it found and the
// tree it leaves, each a path to its text.

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const { testsChanged } = require('./run-test-changes.cjs');
const { tempDir } = require('./test-temp.cjs');
const { writeFile } = require('./test-write.cjs');

const JS = 'web/cart.test.js';
const DIFF = ['diff', '--cached', '--no-renames', '--no-color', '--no-ext-diff', '--no-textconv'];
const root = tempDir('inferno-reworded-');
const git = (args) => execFileSync('git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test', ...args], { cwd: root, encoding: 'utf8' });
git(['init', '-q', '-b', 'main']);
// A commit starts git's own maintenance in the background, which packs the objects a case reads.
git(['config', 'maintenance.auto', 'false']);

/** The tree holds `files`, a path to its text, and nothing else, all of it staged. */
function hold(files) {
  for (const name of fs.readdirSync(root)) if (name !== '.git') fs.rmSync(path.join(root, name), { recursive: true });
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFile(path.join(root, file), text);
  }
  git(['add', '-A']);
}

/** The commit of `files`, with `trailers` as its last lines. */
function committed(files, ...trailers) {
  hold(files);
  git(['commit', '-q', '--allow-empty', '-m', 'the base', ...(trailers.length > 0 ? ['-m', trailers.join('\n')] : [])]);
  return git(['rev-parse', 'HEAD']).trim();
}

let calls = 0;
const counted = (args) => { calls += 1; return git(args); };

/**
 * What the item reads as that finds `base`, its files or their commit, and leaves `now`, with the fold `ranges` since and the
 * `tips` of the base its tree holds, for the ids `items`: the lines `off`, those `reworded` and the `guards`, each as `<file>:<line>`.
 */
function told(base, now, ranges = [], tips = [], items = []) {
  const from = typeof base === 'string' ? base : committed(base);
  hold(now);
  // The files the item changed, since its start or since a fold.
  const files = [...new Set([from, ...ranges.map(({ tip }) => tip)].flatMap((state) => git(['diff', '--cached', '--name-only', '-z', '--no-renames', state]).split('\0').filter(Boolean)))];
  calls = 0;
  const { switched_off: off, guarded } = testsChanged(counted, DIFF, from, files, ranges, tips, items);
  const at = (entries) => entries.map(({ file, line }) => `${file}:${line}`);
  return { off: at(off), reworded: at(guarded.filter(({ was }) => was !== undefined)), guards: at(guarded.filter(({ was }) => was === undefined)) };
}

const lines = (...rows) => `${rows.join('\n')}\n`;

module.exports = { JS, asked: () => calls, committed, git, lines, told };
