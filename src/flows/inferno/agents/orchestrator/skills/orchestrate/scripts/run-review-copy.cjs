'use strict';

/**
 * The copy a reviewer reads, breaks and runs in.
 *
 * The checks of the commit under review may be running on the intent tree, so a reviewer that breaks
 * a line there by hand voids them, and a rule in its text that asked it to make a copy first left the
 * making to it, and a copy that failed broke the live tree instead. So the step that prints a
 * reviewer's dispatch makes the copy: a detached worktree at HEAD, the end of every range a dispatch
 * prints, beside the intent tree and so on its filesystem, with the host's `worktree.bootstrap` run
 * in it. The dispatch names it under `copy`, and the intent tree in its `write` line alone.
 *
 * The path is fixed per item and lens, or for the intent review, so the first dispatch for a new HEAD
 * takes the copy it finds, puts it back to HEAD and pays the bootstrap once. A dispatch printed again
 * for the same HEAD, as a record that waits on one lens prints it, leaves the copy as its reviewer
 * has it, who may be at work there; the line tells one who starts anew how to put it back.
 *
 * A copy is known by its note, never by its name. The tree of an intent `<id>-review-page` and every
 * copy of it start as the copies of `<id>` do, and a rebase leaves such a tree detached too. So the
 * runner writes a note in the copy's own git dir, with the tree it is a copy of, and puts back,
 * makes again or removes only a detached worktree whose note names this tree. The git dir stays while
 * the folder is away, so what git holds for another's folder is never dropped either.
 *
 * The record removes the copies of what it recorded, but for the contract reviewer's when it asks that
 * reviewer for an answer (`answerLine`): that one goes with the answer's record. Ship and teardown
 * remove every one the tree still has. A copy that could not be made, or whose bootstrap failed,
 * stops no review: its line says so.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { atomicWrite } = require('./state-store.cjs');
const { bootstrap, worktreeEntries } = require('./run-worktrees.cjs');

/** The note in a copy's git dir: `tree` it is a copy of, `head` once it stood there whole, and `failed`, what its bootstrap left to say. */
const NOTE = 'inferno-review-copy.json';

const real = (dir) => {
  try {
    return fs.realpathSync(dir);
  } catch (error) {
    return path.resolve(dir);
  }
};

/** Where every copy of `tree` starts its name. */
const stem = (tree) => `${real(tree)}-review-`;

/** The copy of `tree` for `name`, an item and its lens or the intent. */
const copyPath = (tree, name) => `${stem(tree)}${name}`;

/** What `parse` makes of a file, or null when it is not there or does not read: a sibling's worktree may go while this looks. */
function read(file, parse) {
  try {
    return parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    return null;
  }
}

/** The git dir of each linked worktree, by the real path of its folder, whether that folder is there or not. */
function gitDirs(tree) {
  const root = path.join(real(path.resolve(tree, lib.git(tree, ['rev-parse', '--git-common-dir']))), 'worktrees');
  const names = fs.existsSync(root) ? fs.readdirSync(root).map((name) => path.join(root, name)) : [];
  return new Map(names.map((dir) => [read(path.join(dir, 'gitdir'), (text) => real(path.dirname(path.resolve(dir, text.trim())))), dir]));
}

/** Every worktree of the repository: its `dir`, its `branch` or null, its `gitDir`, the note `name` there or null, and `own`, whether that names `tree`. */
function worktrees(tree, name = NOTE) {
  const dirs = gitDirs(tree);
  return worktreeEntries(tree).map((entry) => {
    const dir = real(entry.path);
    const gitDir = dirs.get(dir) || null;
    const note = gitDir && read(path.join(gitDir, name), JSON.parse);
    return { dir, branch: entry.branch, gitDir, note, own: Boolean(note) && note.tree === real(tree) };
  });
}

const gitDirOf = (dir) => lib.git(dir, ['rev-parse', '--absolute-git-dir'], { tolerate: true });

/**
 * A detached worktree at `dir` on `head`: a new one, the copy of this tree there put back as
 * committed, or that copy as it is when it already stood at `head`. Returns its note's file, and
 * the note of a copy left as it is.
 */
function place(tree, dir, head) {
  const there = fs.existsSync(dir);
  const found = worktrees(tree).find((entry) => entry.dir === dir);
  // A folder somebody put where a copy was is no worktree, and git would work in the repository around it.
  const own = found && found.own && !found.branch && (!there || gitDirOf(dir) === found.gitDir);
  if ((found || there) && !own) throw new lib.RunError(`${dir} exists and is no copy of this tree`, 'PATH_TAKEN');
  if (there) {
    const file = path.join(found.gitDir, NOTE);
    if (found.note.head === head) return { file, standing: found.note };
    // What its last reviewer broke or left goes; what git ignores, as an install, stays.
    lib.git(dir, ['reset', '-q', '--hard']);
    lib.git(dir, ['clean', '-fdq']);
    lib.git(dir, ['checkout', '-q', '--detach', head]);
    return { file, standing: null };
  }
  // -f takes the path from what git still holds there, and that is this tree's own copy whose folder is gone.
  lib.git(tree, ['worktree', 'add', '-q', ...(found ? ['-f'] : []), '--detach', dir, head]);
  const file = path.join(gitDirOf(dir), NOTE);
  save(file, { tree: real(tree) });
  return { file, standing: null };
}

const save = (file, note) => atomicWrite(file, `${JSON.stringify(note)}\n`);

/**
 * The copy for `name`, made, put back or left to its reviewer, and its bootstrap: `{ dir, line }`,
 * `line` the dispatch's. `dir` is null when there is none, and the line then says how to make one.
 */
function reviewerCopy(tree, config, name) {
  const dir = copyPath(tree, name);
  const head = lib.git(tree, ['rev-parse', 'HEAD']);
  let placed;
  try {
    placed = place(tree, dir, head);
  } catch (error) {
    if (!(error instanceof lib.RunError)) throw error;
    return { dir: null, line: `  copy none: ${error.message}. Read here, and break and run nothing in this tree: make a detached worktree beside it for that` };
  }
  const { file, standing } = placed;
  let failed = '';
  if (!standing || standing.failed) {
    const commands = (config.worktree && config.worktree.bootstrap) || [];
    const done = bootstrap(dir, `review-${name}`, commands, { root: lib.primaryRoot(tree) });
    failed = done.ok ? '' : `, though its worktree.bootstrap ${done.log ? `failed -> ${done.log}` : `left ${done.dirty.slice(0, 5).join(', ')} changed`}`;
    save(file, { tree: real(tree), head, failed });
  }
  // One text for every print, since a dispatch sent again is the one that went out, and it may go to a new reviewer.
  return {
    dir,
    line: `  copy ${dir}: read, break and run in this folder alone${failed}; the tree in the write line takes your review file and nothing else; ` +
      `to clear what a reviewer before you left there, run git checkout -qf --detach ${head} && git clean -fdq`,
  };
}

/**
 * Remove the copies of `tree` for `names`, or every one without them. Returns a line for each that
 * would not go, and for each worktree under such a name that nothing says is a copy of this tree.
 */
function removeCopies(tree, names = null) {
  const wanted = names && names.map((name) => copyPath(tree, name));
  return worktrees(tree).flatMap(({ dir, branch, note, own }) => {
    if (wanted ? !wanted.includes(dir) : !own && !dir.startsWith(stem(tree))) return [];
    // The copy of another tree, and a tree on its own branch, are known to be somebody's.
    if (!own && (note || branch)) return [];
    const byHand = `When it is nobody's, remove it with git worktree remove ${dir}`;
    if (!own) return [`left ${dir}: a detached worktree under the name of a reviewer's copy, and nothing in it says it is one of ${real(tree)}. ${byHand}`];
    if (branch) return [`left the reviewer's copy ${dir}: it stands on branch ${branch}. ${byHand}`];
    return lib.git(tree, ['worktree', 'remove', '--force', dir], { tolerate: true }) === null
      ? [`left the reviewer's copy ${dir}: remove it with git worktree remove --force ${dir}`] : [];
  });
}

const ANSWER = 'the reviewer that wrote this file may answer criterion ';

/** What a record says to the reviewer of `rel` whose mutants for `criteria` read no verdict: its copy stays for the answer. */
const answerLine = (tree, rel, criteria) => `${ANSWER}${criteria.join(', ')} now: ` +
  `another line or another test under mutants in ${path.join(tree, rel)}, or the same entry without caught and why where a kill ended its run, then the same record call`;

/** Whether the lines of a record ask its contract reviewer for an answer. */
const asksAnswer = (lines) => lines.some((line) => line.startsWith(ANSWER));

/** The tree `dir` is a copy of, by its note, or `dir` itself when it is no copy. */
function copiedTree(dir) {
  const gitDir = gitDirOf(dir);
  const note = gitDir && read(path.join(gitDir, NOTE), JSON.parse);
  return note ? note.tree : dir;
}

module.exports = { answerLine, asksAnswer, copiedTree, copyPath, gitDirOf, real, removeCopies, reviewerCopy, worktrees };
