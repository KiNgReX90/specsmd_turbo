'use strict';

// A repository of its own in which a test reads what run-test-changes.cjs says of an item: the base it found and the
// tree it leaves, each a path to its text.

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const { answersOver } = require('./run-test-answer.cjs');
const { testsChanged } = require('./run-test-changes.cjs');
const { offLines } = require('./run-test-put-back.cjs');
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
 * `tips` of the base its tree holds, for the ids `items` and with the `answers` given, where `helps` tells a file that the config names as one that drives the
 * real app: the lines switched `off` and those `guarded`, as testsChanged gives them.
 */
function changedOver(base, now, ranges = [], tips = [], items = [], answers = null, helps = undefined) {
  const from = typeof base === 'string' ? base : committed(base);
  hold(now);
  // The files the item changed, since its start or since a fold.
  const files = [...new Set([from, ...ranges.map(({ tip }) => tip)].flatMap((state) => git(['diff', '--cached', '--name-only', '-z', '--no-renames', state]).split('\0').filter(Boolean)))];
  calls = 0;
  const { switched_off: off, guarded } = testsChanged(counted, DIFF, from, files, ranges, tips, items, answers, helps);
  return { off, guarded };
}

const at = (entries) => entries.map(({ file, line }) => `${file}:${line}`);
/** What `changedOver` gives of an item: the lines `off`, those `reworded` and the `guards`, each as `<file>:<line>`. */
function told(...item) {
  const { off, guarded } = changedOver(...item);
  return { off: at(off), reworded: at(guarded.filter(({ was }) => was !== undefined)), guards: at(guarded.filter(({ was }) => was === undefined)) };
}

const lines = (...rows) => `${rows.join('\n')}\n`;

/**
 * What `changedOver` gives of item a with the `answers` given, where the base holds `main`, and after a fold `main2`,
 * the item found `start`, the commits `since` came, each its files and trailers, then a landing cut from the last of them that leaves
 * `landing`, and the item leaves `now`: each the rows of one file, or of more by their path. `helps` is as `changedOver` takes it.
 */
function itemOver({ main, main2 = null, start, since = [], landing = null, now, helps }, answers = null) {
  const files = (held) => Object.fromEntries(Object.entries(Array.isArray(held) ? { [JS]: held } : held).map(([file, rows]) => [file, Array.isArray(rows) ? lines(...rows) : rows]));
  const [held, tip, from] = [main, main2 || main, start].map((rows) => committed(files(rows)));
  const cut = since.reduce((_, [rows, ...trailers]) => committed(files(rows), ...trailers), from);
  const ranges = [...(main2 ? [{ held, tip }] : []), ...(landing ? [{ held: cut, tip: committed(files(landing)), landing: 'a merge' }] : [])];
  return changedOver(from, files(now), ranges, [tip], ['a'], answers, helps);
}
/** What is `off` of that item, each as `<file>:<line>`, and what is `said` of it. */
function offOver(item) {
  const { off } = itemOver(item);
  return { off: at(off), said: off.flatMap(offLines) };
}
/**
 * What `itemOver` gives where a call has the answers `given`, each `[test, because]`, and its `own` flags, and the last `proofs` of the item hold others, with those
 * `refused`, `how` the lines that are off are answered, the call that `readsOn`, and what the proof says of the read, `readAs`.
 */
function answeredOver(item, given = [], proofs = [], own = {}) {
  const answers = answersOver({ put_backs: given.map(([name]) => name), becauses: given.map(([, because]) => because), ...own }, proofs);
  const told = itemOver(item, answers);
  return { ...told, refused: answers.refused(), how: answers.howTo('/tree', ['a'], told.off), readsOn: answers.readsOn('/tree', ['a']), readAs: answers.readAs() };
}

module.exports = { JS, answeredOver, asked: () => calls, committed, git, lines, offOver, told };
