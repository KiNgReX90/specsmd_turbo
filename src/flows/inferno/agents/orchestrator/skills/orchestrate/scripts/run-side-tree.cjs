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
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

const lib = require('./run-lib.cjs');
const jobs = require('./run-jobs.cjs');
const { atomicWrite } = require('./state-store.cjs');
const { SIDE_NOTE, real, stateDir } = require('./run-state-dir.cjs');
const { bootstrap } = require('./run-worktrees.cjs');
const { closeLeft } = require('./run-check-session.cjs');
const busy = require('./run-busy.cjs');
const { gitDirOf, worktrees } = require('./run-review-copy.cjs');
const { spelled } = require('./run-lanes-intermittent.cjs');

const { RunError } = lib;
const DEFAULT_CONFIG = `${lib.SPECS_DIR}/config.yaml`;
/** How long a removal waits for the jobs a teardown just stopped. */
const STOPPED_MS = 10000;

/** Every way a shell line spells `dir`: whole, and from the home folder it lies in. */
function spellings(dir) {
  const home = os.homedir();
  return dir.startsWith(`${home}${path.sep}`) ? [dir, ...['~', '$HOME', '${HOME}'].map((start) => `${start}${dir.slice(home.length)}`)] : [dir];
}

function refuseSpelled(tree, dir, commands) {
  const forms = [...new Set([path.resolve(tree), real(tree)])].flatMap(spellings);
  const stray = commands.find((command) => typeof command === 'string' && forms.some((form) => spelled(form).test(command)));
  if (stray === undefined) return;
  throw new RunError(`this step runs in ${dir}, and "${stray}" names ${tree} by its path, so it would check that tree and file its green for another: ` +
    'write . in place of that path where the command stands, then run the step again', 'TREE_PATH');
}

/** Make the tree at `dir` on `head`, or find the one there whose note says it is this tree's. Returns whether it was made now. */
function make(tree, dir, head) {
  const there = fs.existsSync(dir);
  const found = worktrees(tree, SIDE_NOTE).find((entry) => entry.dir === dir);
  const own = found && found.own && !found.branch && (!there || gitDirOf(dir) === found.gitDir);
  if ((found || there) && !own) {
    throw new RunError(`${dir} exists, and nothing in it says a step of ${tree} made it: move it away, or remove it when it is nobody's, then run the step again`, 'PATH_TAKEN');
  }
  if (there) return false;
  // -f takes the path from what git still holds there, and that is this tree's own whose folder is gone.
  lib.git(tree, ['worktree', 'add', '-q', ...(found ? ['-f'] : []), '--detach', dir, head]);
  atomicWrite(path.join(gitDirOf(dir), SIDE_NOTE), `${JSON.stringify({ tree: real(tree) })}\n`);
  return true;
}

/** Stand a tree made before at `head`, cleared of what a check left there that git does not ignore. */
function move(dir, head) {
  const changed = lib.gitLines(dir, ['diff', '--name-only', '--no-renames', 'HEAD']);
  if (changed.length > 0) {
    throw new RunError(`only the runner's own checks write in ${dir}, and one changed ${changed.slice(0, 5).join(', ')}${changed.length > 5 ? ` and ${changed.length - 5} more` : ''} there: ` +
      `see why, put it back with git -C ${dir} checkout -qf HEAD, then run the step again`, 'SIDE_CHANGED');
  }
  lib.git(dir, ['clean', '-fdq']);
  lib.git(dir, ['checkout', '-q', '--detach', head]);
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
  if (!make(tree, dir, head)) move(dir, head);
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

/** Remove every side tree of `tree`, once the jobs that ran there have ended, with its own records. Returns a line for each that would not go. */
function removeSides(tree) {
  return worktrees(tree, SIDE_NOTE).filter((entry) => entry.own && !entry.branch).flatMap(({ dir }) => {
    for (const deadline = Date.now() + STOPPED_MS; busy.running(dir).length > 0 && Date.now() < deadline;) jobs.sleepSync(100);
    const there = fs.existsSync(dir);
    const out = there ? closeLeft(dir) : [];
    const records = there ? stateDir(dir) : null;
    if (lib.git(tree, ['worktree', 'remove', '--force', dir], { tolerate: true }) === null) return [...out, `left ${dir}: remove it with git worktree remove --force ${dir}`];
    if (records) fs.rmSync(records, { recursive: true, force: true });
    return out;
  });
}

module.exports = { bootstrapSide, copyConfig, make, move, refuseSpelled, removeSides, sideTree };
