'use strict';

/**
 * A detached tree beside the intent tree, at a fixed path, in which a step proves a commit while the
 * intent tree goes on: a review's record plants its mutants there and a builder corrects a finding, and
 * neither reaches a check that runs beside it. The early checks of `gate --detach --early` run in
 * `<tree>.lanes` (run-gate-early.cjs), and what proves one item's commit in `<tree>.proof` (run-proof-tree.cjs).
 *
 * What it proves counts for the intent tree only when both give a proof the same key: the command, the
 * config's path in the tree and the bytes in scope (run-proofs.cjs). So the step
 *
 *   - refuses a command that spells the intent tree's own path, which run here would still check that
 *     tree and file its green for the commit;
 *   - copies a config git ignores to the same path here, since no checkout brings it;
 *   - clears what git calls untracked before each checkout, since such a file is in the bytes a proof is
 *     of, and refuses while a tracked file is changed, which a check did and the checkout would hide;
 *   - runs `worktree.bootstrap` after each checkout, which runs only what a changed dependency file owes.
 *
 * The tree is known by a note in its own git dir that names the intent tree, never by its path alone, so
 * no folder somebody else put there is ever cleared or removed. The note also sends the jobs, verdicts and
 * logs of what runs here to the intent tree's folder (`homeOf`, run-state-dir.cjs), where the gate looks;
 * its marks, sessions and journal stay its own. Ship and teardown remove it with the intent tree.
 *
 * The note stands before a file is checked out, so a second step that comes meanwhile sees whose the tree is
 * and what works there. It names the commit the tree stands at only while all of it is there: one that names
 * none was left by a step that was ended while it made or moved the tree, and the next step checks it out over.
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const lib = require('./run-lib.cjs');
const jobs = require('./run-jobs.cjs');
const { atomicWrite } = require('./state-store.cjs');
const { SIDE_NOTE, real, stateDir } = require('./run-state-dir.cjs');
const { bootstrap } = require('./run-worktrees.cjs');
const { closeLeft } = require('./run-check-session.cjs');
const busy = require('./run-busy.cjs');
const { closeInterrupted } = require('./run-mutate-journal.cjs');
const { gitDirOf, worktrees } = require('./run-review-copy.cjs');
const { refuseSpelled } = require('./run-tree-path.cjs');

const { RunError } = lib;
const DEFAULT_CONFIG = `${lib.SPECS_DIR}/config.yaml`;
/** How long a removal waits for the jobs a teardown just stopped, and a checkout for a git its killed step left at work. */
const STOPPED_MS = 10000;
/** Every suffix a step gives one: the proof of a commit (run-state-dir.cjs) and the early checks (run-gate-early.cjs). */
const SUFFIXES = ['proof', 'lanes'];

const noteFile = (dir) => path.join(gitDirOf(dir), SIDE_NOTE);
const save = (dir, note) => atomicWrite(noteFile(dir), `${JSON.stringify(note)}\n`);

/**
 * Make the tree at `dir` on `head`, or find the one there whose note says it is this tree's. Returns whether it was made
 * now. One made now holds no file yet: `move` writes them, once the caller marked the tree as in use.
 */
function make(tree, dir, head) {
  const there = fs.existsSync(dir);
  const found = worktrees(tree, SIDE_NOTE).find((entry) => entry.dir === dir);
  const own = found && found.own && !found.branch && (!there || gitDirOf(dir) === found.gitDir);
  if ((found || there) && !own) {
    throw new RunError(`${dir} exists, and nothing in it says a step of ${tree} made it: move it away, or remove it when it is nobody's, then run the step again`, 'PATH_TAKEN');
  }
  if (there) return false;
  // -f takes the path from what git still holds there, and that is this tree's own whose folder is gone.
  lib.git(tree, ['worktree', 'add', '-q', '--no-checkout', ...(found ? ['-f'] : []), '--detach', dir, head]);
  save(dir, { tree: real(tree) });
  return true;
}

/** Drop the lock a killed git left on the index of `dir`, once a git that still writes there had its time to let go of it. */
function freeIndex(dir) {
  const lock = path.join(gitDirOf(dir), 'index.lock');
  const age = () => Date.now() - (fs.statSync(lock, { throwIfNoEntry: false }) || { mtimeMs: 0 }).mtimeMs;
  for (const deadline = Date.now() + STOPPED_MS; age() < STOPPED_MS && Date.now() < deadline;) jobs.sleepSync(100);
  fs.rmSync(lock, { force: true });
}

/** Stand a tree of `make` at `head`, cleared of what a check left there that git does not ignore. */
function move(dir, head) {
  const { tree, head: whole } = JSON.parse(fs.readFileSync(noteFile(dir), 'utf8'));
  const changed = whole ? lib.gitLines(dir, ['diff', '--name-only', '--no-renames', 'HEAD']) : [];
  if (changed.length > 0) {
    throw new RunError(`only the runner's own checks write in ${dir}, and one changed ${changed.slice(0, 5).join(', ')}${changed.length > 5 ? ` and ${changed.length - 5} more` : ''} there: ` +
      `see why, put it back with git -C ${dir} checkout -qf HEAD, then run the step again`, 'SIDE_CHANGED');
  }
  save(dir, { tree });
  freeIndex(dir);
  // Over what a cut off checkout left there, which no check wrote. It goes first, since it brings the ignore file the clearing reads.
  if (!whole) lib.git(dir, ['checkout', '-qf', '--detach', head]);
  // Forced twice, or git leaves a repository a check made there, as a test that died over its fixture does.
  lib.git(dir, ['clean', '-ffdq']);
  if (whole) lib.git(dir, ['checkout', '-q', '--detach', head]);
  save(dir, { tree, head });
}

/** Copy each config a step reads that git does not track to its place in `dir`; returns the config `selected` names there. */
function copyConfig(tree, dir, selected) {
  const rel = path.relative(tree, path.resolve(tree, selected || DEFAULT_CONFIG));
  for (const file of new Set([DEFAULT_CONFIG, rel])) {
    if (file.startsWith('..') || !fs.existsSync(path.join(tree, file)) || lib.gitLines(tree, ['ls-files', '--', file]).length > 0) continue;
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.copyFileSync(path.join(tree, file), path.join(dir, file));
  }
  if (!selected) return undefined;
  return rel.startsWith('..') ? path.resolve(tree, selected) : path.join(dir, rel);
}

/**
 * Stand `<tree>.<suffix>` at the intent tree's HEAD for a step that runs `commands` there. Returns its
 * `dir` and `selected`, the config the call named as that tree has it. Its bootstrap is the caller's.
 */
function sideTree(tree, suffix, selected, commands) {
  const dir = `${real(tree)}.${suffix}`;
  refuseSpelled(tree, dir, commands);
  const head = lib.git(tree, ['rev-parse', 'HEAD']);
  make(tree, dir, head);
  move(dir, head);
  return { dir, selected: copyConfig(tree, dir, selected) };
}

/**
 * Run what `worktree.bootstrap` owes in a side tree, before anything checks there. It may take minutes, so
 * each command is named before it runs, on stderr: that is the log of a job, whose --wait shows its last line.
 */
function bootstrapSide(dir, config) {
  const commands = (config.worktree && config.worktree.bootstrap) || [];
  const runShell = (command, cwd, log, options) => {
    process.stderr.write(`worktree.bootstrap runs in ${dir} since ${new Date().toISOString()}: ${command} -> ${log}\n`);
    return lib.runShell(command, cwd, log, options);
  };
  const done = bootstrap(dir, path.basename(dir), commands, { root: lib.primaryRoot(dir), runShell });
  if (done.ok) return;
  throw new RunError(`worktree.bootstrap ${done.log ? `failed in ${dir} -> ${done.log}` : `left ${done.dirty.slice(0, 5).join(', ')} changed in ${dir}`}, so nothing was checked there`, 'BOOTSTRAP_FAILED');
}

/**
 * Whether the detached worktree `dir` holds nothing but what the branch of `tree` does: a commit of it, and no file that differs
 * from that commit. A missing file is nobody's work: a checkout that was cut off never wrote it.
 */
function holdsNothing(tree, dir) {
  if (!fs.existsSync(dir)) return true;
  const at = lib.git(dir, ['rev-parse', 'HEAD'], { tolerate: true });
  if (!at || lib.git(tree, ['merge-base', '--is-ancestor', at, 'HEAD'], { tolerate: true }) === null) return false;
  // Read by an index of its own: a checkout that was cut off wrote none, so all it got to would read as untracked, and its lock may stand.
  const index = path.join(gitDirOf(dir), `inferno-look-${process.pid}`);
  const ask = (...args) => spawnSync('git', args, { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_INDEX_FILE: index } });
  const [read, seen] = [ask('read-tree', 'HEAD'), ask('status', '--porcelain', '--untracked-files=all')];
  fs.rmSync(index, { force: true });
  return read.status === 0 && seen.status === 0 && seen.stdout.split('\n').filter(Boolean).every((line) => line.startsWith(' D '));
}

/**
 * Remove every side tree of `tree`, once the jobs that ran there have ended, with its own records, and one at the path of a side tree
 * that a step was ended before it could note, as long as nothing is lost with it. Returns a line for each that stays.
 */
function removeSides(tree) {
  const paths = SUFFIXES.map((suffix) => `${real(tree)}.${suffix}`);
  return worktrees(tree, SIDE_NOTE).filter((entry) => !entry.branch && (entry.own || (!entry.note && paths.includes(entry.dir)))).flatMap(({ dir, own }) => {
    if (!own && !holdsNothing(tree, dir)) {
      return [`left ${dir}: nothing in it says a step of ${tree} made it, and it holds work this branch does not. When it is nobody's, remove it with git worktree remove --force ${dir}`];
    }
    for (const deadline = Date.now() + STOPPED_MS; busy.running(dir).length > 0 && Date.now() < deadline;) jobs.sleepSync(100);
    const there = fs.existsSync(dir);
    const out = there ? [...closeInterrupted(dir), ...closeLeft(dir)] : [];
    const records = there ? stateDir(dir) : null;
    // Forced twice: git locks a worktree for as long as it adds it, and a killed git left that lock.
    if (lib.git(tree, ['worktree', 'remove', '-f', '-f', dir], { tolerate: true }) === null) return [...out, `left ${dir}: remove it with git worktree remove --force ${dir}`];
    if (records) fs.rmSync(records, { recursive: true, force: true });
    return out;
  });
}

module.exports = { bootstrapSide, copyConfig, make, move, removeSides, sideTree };
