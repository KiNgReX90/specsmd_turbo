'use strict';

/**
 * The uncommitted files of a tree, one entry per file, and the refusal of the ones a step reads
 * or commits.
 *
 * `git status --porcelain` collapses an untracked directory to `dir/`, so a path filter on it
 * misses every file inside: `ownedBy("src/new/", ["src/new/a.ts"])` is false. Here a file is read
 * as `proofs.scopeHash` reads it, the tracked changes against HEAD and every untracked file, each
 * by its own path.
 *
 * Integrate lands an item while sibling builders and reviewers work in the same tree, so it
 * refuses only what it would read or commit. A check reads the tree it runs in, uncommitted
 * sibling bytes included: one with a `finalize_scopes` entry reads its globs, one without reads
 * every path outside the ledger (lib.inLedger), exactly what `proofs.scopeHash` hashes for it: both
 * ask `takes` (run-tree-read.cjs), so a config a check names is refused uncommitted too.
 *
 * Beside them, what a merge git could not write leaves in a tree. Over an index another git process holds,
 * git 2.43 leaves the merge open beside an index that equals HEAD and says to commit it: that commit records
 * the other side as merged and none of its content, and no later merge brings it back (`forgetUnwritten`).
 *
 * Requires `run-lib.cjs` and `run-tree-read.cjs` only, so `run-gate.cjs` and `run-review.cjs` load it
 * without a cycle.
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const lib = require('./run-lib.cjs');
const { ledgerGlobs, takes } = require('./run-tree-read.cjs');

const { RunError } = lib;

/** NUL-separated git output, so a path with a space or a non-ASCII name arrives unquoted. Null when tolerated and git fails. */
function gitFiles(tree, args, options = {}) {
  const result = spawnSync('git', args, { cwd: tree, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  if (result.status !== 0) {
    if (options.tolerate) return null;
    throw new RunError(`git ${args.join(' ')} failed in ${tree}: ${(result.stderr || '').trim().split('\n')[0]}`, 'GIT');
  }
  return result.stdout.split('\0').filter(Boolean);
}

/** Every uncommitted file once: a tracked change against HEAD, or an untracked file git does not ignore. */
function dirtyFiles(tree) {
  return [...new Set([
    ...gitFiles(tree, ['diff', '--name-only', '--no-renames', '-z', 'HEAD']),
    ...gitFiles(tree, ['ls-files', '--others', '--exclude-standard', '-z']),
  ])];
}

/**
 * What a set of checks reads, one scope per check, null for a check with no scope entry: the
 * union of their globs, or null, every path outside the ledger, once one is unscoped. A ledger
 * path another of them names is read all the same, so it then stands beside a glob for every
 * path. No check reads nothing.
 */
function scopeOf(scopes) {
  const named = [...new Set(scopes.filter(Boolean).flat())];
  if (scopes.every(Boolean)) return named;
  const ledger = ledgerGlobs(named);
  return ledger.length > 0 ? ['**', ...ledger] : null;
}

/** Whether checks reading `scope` (from scopeOf) read `file`. */
const reads = takes;

/**
 * The uncommitted files git refuses to merge `ref` over before it starts: the dirty files the
 * incoming commits change since the merge base, and every staged file, since a merge that is not
 * a fast forward refuses any staged change, touched or not. A file only HEAD's side changed and
 * left unstaged never stops a merge, so the diff is three-dot.
 */
function foldBlockers(tree, ref) {
  const incoming = new Set(gitFiles(tree, ['diff', '--name-only', '--no-renames', '-z', `HEAD...${ref}`], { tolerate: true }) || []);
  const staged = gitFiles(tree, ['diff', '--cached', '--name-only', '--no-renames', '-z', 'HEAD'], { tolerate: true }) || [];
  return [...new Set([...dirtyFiles(tree).filter((file) => incoming.has(file)), ...staged])];
}

/** Refuse with DIRTY when there is any file: up to five named, `lead` says whose they are and `advice` what to do. */
function refuseDirt(files, lead, advice) {
  if (files.length === 0) return;
  const named = `${files.slice(0, 5).join(', ')}${files.length > 5 ? ` and ${files.length - 5} more` : ''}`;
  throw new RunError(`${lead}: ${named}. ${advice}`, 'DIRTY');
}

const commitAt = (tree, ref) => lib.git(tree, ['rev-parse', '--verify', '--quiet', ref], { tolerate: true });

/** What stands in `tree` of a merge that did not end, read before one too: the commit it brings in, the edits `--autostash` put aside for it, and the newest stash entry, each null without one. */
const openMerge = (tree) => ({ merge: commitAt(tree, 'MERGE_HEAD'), aside: commitAt(tree, 'MERGE_AUTOSTASH'), stash: commitAt(tree, 'refs/stash') });

/** Whether the index equals HEAD: a commit of a merge open there records the other side as merged and none of its content. */
const holdsNothing = (tree) => lib.git(tree, ['diff', '--cached', '--quiet', 'HEAD'], { tolerate: true }) !== null;

/** What to do about an open merge that `holdsNothing`, the way out first: one somebody resolved to their own side in every file looks the same. */
const HOLDS_NOTHING = 'nothing of it stands in the index, and a commit records it as merged all the same. ' +
  'Run git merge --quit and fold again, or, where you chose your own side of every change, commit it';

/** The same, for a step that met one it did not open. */
const OPEN_ALREADY = `A merge stood open there already: ${HOLDS_NOTHING}`;

/**
 * Forget a merge the caller's own `git merge` could not write, where `before` is the `openMerge` it read first. One
 * somebody else left open stays, and so does one whose content is staged, as after a commit hook that refused.
 * `git merge --quit` works while the index is held; `--abort` there loses the edits `--autostash` put aside. Those go
 * back into the tree, or stay in the stash, and then this returns the sentence that says where.
 */
function forgetUnwritten(tree, before) {
  const { merge, aside } = openMerge(tree);
  if (before.merge || (merge && !holdsNothing(tree))) return '';
  const own = aside === before.aside ? null : aside;
  // Once they are back git may forget them; what it still knows of when it quits it keeps as a stash entry.
  if (own && lib.git(tree, ['stash', 'apply', '--quiet', own], { tolerate: true }) !== null) {
    lib.git(tree, ['update-ref', '-d', 'MERGE_AUTOSTASH'], { tolerate: true });
  }
  if (merge || own) lib.git(tree, ['merge', '--quit'], { tolerate: true });
  // A fast forward git could not write stashes them itself. Every worktree shares the stash: this merge's own entry is new, an autostash, and made on this HEAD.
  const stash = commitAt(tree, 'refs/stash');
  if (!stash || stash === before.stash) return '';
  const [parents, subject] = lib.git(tree, ['log', '-1', '--format=%P%n%s', stash]).split('\n');
  if (!subject.endsWith(': autostash') || parents.split(' ')[0] !== commitAt(tree, 'HEAD')) return '';
  return `The uncommitted edits git put aside for it are in the stash: git -C ${tree} stash apply ${stash} brings them back`;
}

/** Who holds the index of `tree` now and what to do about it, or nothing. */
function heldIndex(tree) {
  const lock = path.resolve(tree, lib.git(tree, ['rev-parse', '--git-path', 'index.lock']));
  return fs.existsSync(lock) ? `another git process holds ${lock}, or was killed over it: wait until it is gone, or remove it once no git runs there` : '';
}

/** `git merge --autostash` in a checkout other sessions edit. A refusal that left no merge open says so, with the way out. */
function mergeAside(tree, args) {
  const before = openMerge(tree);
  try {
    lib.git(tree, ['merge', '--autostash', ...args]);
  } catch (error) {
    const aside = forgetUnwritten(tree, before);
    const open = openMerge(tree).merge;
    if (open && !holdsNothing(tree)) throw error;
    throw new RunError(`${error.message}. ${open ? OPEN_ALREADY : `Nothing was merged there: ${heldIndex(tree) || 'put that right'}`}, ` +
      `then run ship again${aside ? `. ${aside}` : ''}`, error.code);
  }
}

module.exports = {
  HOLDS_NOTHING, OPEN_ALREADY, dirtyFiles, foldBlockers, forgetUnwritten, heldIndex, holdsNothing, mergeAside, openMerge, reads, refuseDirt, scopeOf,
};
