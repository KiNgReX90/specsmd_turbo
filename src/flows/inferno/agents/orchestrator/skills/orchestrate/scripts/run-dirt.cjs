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
 * What it requires loads none of `run-gate.cjs` and `run-review.cjs`, so both load it without a cycle.
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const lib = require('./run-lib.cjs');
const { shellPath } = require('./run-call.cjs');
const { autoMerge } = require('./run-fold.cjs');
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

/** What stands in `tree` of a merge that did not end, read before one too: the commit it brings in and the edits `--autostash` put aside for it, each null without one. */
const openMerge = (tree) => ({ merge: commitAt(tree, 'MERGE_HEAD'), aside: commitAt(tree, 'MERGE_AUTOSTASH') });

/** `git merge` with all it says. Git prints every file it merged, or could not, before it closes the merge: cut off there, it leaves a finished merge open. */
const runMerge = (tree, args) => spawnSync('git', ['merge', ...args], { cwd: tree, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });

/**
 * Whether the merge `run` put the edits of the commit `aside` aside: git names that commit when it does. The sentence is
 * in the user's language and the commit as short as `core.abbrev` has it, so any word of it that begins the commit counts.
 */
const putAside = (run, aside) => [run.stdout, run.stderr].join(' ').split(/[^0-9a-f]+/).some((word) => word.length >= 4 && aside.startsWith(word));

/**
 * Whether the index of `tree` holds nothing of what a merge of `theirs` brings into HEAD: a commit then records that side
 * as merged and none of its content. What a sibling staged meanwhile is no part of it. In a merge of the caller's `own`,
 * just made, nobody resolved a file yet, so one the merge brings and the index has otherwise is a sibling's too; in any
 * other, or one git cannot do alone, somebody may have.
 */
function holdsNothing(tree, theirs, own = false) {
  const changed = (...range) => gitFiles(tree, ['diff', '--name-only', '--no-renames', '-z', ...range], { tolerate: true });
  const staged = changed('--cached', 'HEAD');
  if (!staged || staged.length === 0) return Boolean(staged);
  const merge = autoMerge(tree, 'HEAD', theirs);
  if (own && merge && merge.conflicted.size === 0) {
    const otherwise = new Set(changed('--cached', merge.merged));
    return staged.every((file) => otherwise.has(file));
  }
  const brought = merge ? changed('HEAD', merge.merged) : changed(`HEAD...${theirs}`);
  const files = new Set([...(brought || []), ...(merge ? merge.conflicted : [])]);
  return Boolean(brought) && !staged.some((file) => files.has(file));
}

/** What the merge open in `tree` is: '' without one, 'ending' once HEAD holds it and git has only its hooks and clean-up left, 'empty' when it `holdsNothing`, else 'open'. */
function mergeState(tree, own = false) {
  const merge = commitAt(tree, 'MERGE_HEAD');
  if (!merge) return '';
  if (lib.git(tree, ['merge-base', '--is-ancestor', merge, 'HEAD'], { tolerate: true }) !== null) return 'ending';
  return holdsNothing(tree, merge, own) ? 'empty' : 'open';
}

/**
 * What to do about the merge open in `tree` by its `mergeState`, or nothing. An empty one has the way out first: one
 * somebody resolved to their own side in every file looks the same. One that is ending may be a live one, which is to be
 * waited for, or one whose git was killed over its hook, which nothing ends: quitting it moves the edits it put aside to
 * the stash. No step tells the two apart, or quits it itself: a hook that writes its output elsewhere outlives its git unseen.
 */
function wayOut(tree, state) {
  if (state === 'empty') {
    return 'nothing of it stands in the index, and a commit records it as merged all the same. ' +
      'Run git merge --quit and fold again, or, where you chose your own side of every change, commit it';
  }
  if (state !== 'ending') return '';
  const { aside } = openMerge(tree);
  const git = `git -C ${shellPath(tree)}`;
  return 'HEAD holds it already, and git or a hook of the merge still runs there, or was killed. ' +
    `Wait until that has ended, or, once neither runs there, run ${git} merge --quit` +
    `${aside ? `, which keeps the uncommitted edits it put aside in the stash, and ${git} stash apply ${aside}, which brings them back` : ''}`;
}

const MET = { empty: 'A merge stood open there already', ending: 'A merge there is still finishing' };

/** The same, for a step that met one it did not open. */
const metMerge = (tree, state = mergeState(tree)) => (MET[state] ? `${MET[state]}: ${wayOut(tree, state)}` : '');

/**
 * Forget a merge the caller's own `git merge`, `run`, could not write, where `before` is the `openMerge` it read first;
 * `forgot` says whether there was one. One somebody else left open stays, and so does one whose content is staged, as after
 * a commit hook that refused. `git merge --quit` works while the index is held; `--abort` there loses the edits
 * `--autostash` put aside. Those go back into the tree, or stay in the stash, and then `aside` is the sentence that says
 * where. What another session's merge put aside stays with that merge, which gives it back when it ends.
 */
function forgetUnwritten(tree, before, run) {
  const { merge, aside } = openMerge(tree);
  if (merge && (merge === before.merge || mergeState(tree, true) !== 'empty')) return { forgot: false, aside: '' };
  // A git that was killed may not have said so yet.
  const own = aside && aside !== before.aside && (run.signal || putAside(run, aside)) ? aside : null;
  const back = own && lib.git(tree, ['stash', 'apply', '--quiet', own], { tolerate: true }) !== null;
  // Once they are back git may forget them; what it still knows of when it quits it keeps as a stash entry.
  if (back) lib.git(tree, ['update-ref', '-d', 'MERGE_AUTOSTASH'], { tolerate: true });
  if (aside && !own) {
    // Quitting would take the other merge's edits from it, so only what this one left goes.
    if (merge) forgetFiles(tree);
  } else if (merge || own) lib.git(tree, ['merge', '--quit'], { tolerate: true });
  // A fast forward git could not write stashes them itself, and so does another session's commit they conflict with.
  // Every worktree shares the stash, and the newest entry may be another's.
  const entry = commitAt(tree, 'refs/stash');
  const kept = own ? !back && own : entry && putAside(run, entry) && entry;
  return {
    forgot: Boolean(merge),
    aside: kept ? `The uncommitted edits git put aside for it are in the stash: git -C ${shellPath(tree)} stash apply ${kept} brings them back` : '',
  };
}

/** Take away what an open merge left in `tree`, and leave the edits git put aside. Each is a file of git's own: a newer git refuses an `update-ref` of MERGE_HEAD. */
function forgetFiles(tree) {
  for (const name of ['MERGE_HEAD', 'MERGE_MSG', 'MERGE_MODE']) fs.rmSync(path.resolve(tree, lib.git(tree, ['rev-parse', '--git-path', name])), { force: true });
}

/** Who holds the index of `tree` now and what to do about it, or nothing. */
function heldIndex(tree) {
  const lock = path.resolve(tree, lib.git(tree, ['rev-parse', '--git-path', 'index.lock']));
  return fs.existsSync(lock) ? `another git process holds ${lock}, or was killed over it: wait until it is gone, or remove it once no git runs there` : '';
}

/** `git merge --autostash` in a checkout other sessions edit. A refusal that left no merge open says so, with the way out. */
function mergeAside(tree, args) {
  const before = openMerge(tree);
  const run = runMerge(tree, ['--autostash', ...args]);
  if (run.status === 0) return;
  const why = (run.stderr || '').trim().split('\n')[0] || run.signal || '';
  const failed = `git merge --autostash ${args.join(' ')} failed in ${tree}: ${why}`;
  const { aside } = forgetUnwritten(tree, before, run);
  const state = mergeState(tree);
  if (state === 'open') throw new RunError(failed, 'GIT');
  // A fast forward that could not move the branch has written its files all the same.
  const nothing = holdsNothing(tree, args[args.length - 1], true) ? '. Nothing was merged there' : '';
  throw new RunError(`${failed.replace(/\.$/, '')}${state ? `. ${metMerge(tree, state)}` : `${nothing}: ${heldIndex(tree) || 'put that right'}`}, ` +
    `then run ship again${aside ? `. ${aside}` : ''}`, 'GIT');
}

module.exports = {
  dirtyFiles, foldBlockers, forgetUnwritten, heldIndex, mergeAside, mergeState, metMerge, openMerge, reads, refuseDirt, runMerge, scopeOf, wayOut,
};
