'use strict';

/**
 * `run.cjs ship`: fold the base branch in, confirm the folded tree is green, merge, push,
 * prove the merge landed, and tear the worktree and branch down.
 *
 * It runs from the PRIMARY checkout, never from inside the worktree, because git refuses to
 * check the base branch out twice and the improvisation around that refusal (pushing
 * HEAD:base from the worktree) advances origin while the local base never moves. Every
 * precondition is its own refusal, and nothing after the merge is skipped silently: a
 * failure there prints exactly what is left to do. For an intent whose base the primary
 * checkout does not stand on, such as a release line, the merge is made and pushed in a tree
 * of its own detached at `origin/<base>` (run-base.cjs), and the primary stays as it is.
 *
 * `run.cjs teardown` is ship's last step on its own, for the host that merges by hand and
 * for a worktree an interrupted ship left standing. It removes nothing the base branch
 * does not already hold.
 *
 * Both end with the host's `verification.ship_cleanup`, when set: one command run from the primary
 * checkout once the tree and branch are gone. Its failure prints a line and never undoes the ship.
 * Without it, the branch's cache folder outlives the ship, and one line names it and the key.
 * The tree's dispatch records go with the tree, whatever the host set (run-dispatch-cleanup.cjs).
 *
 * With `verification.ship_runs`, a fold that brought in only the paths that key names is answered here, and so is the
 * intent's own close: ship runs the finalize commands either left without a proof before the merge (run-ship-runs.cjs).
 *
 * A lane red accepted as intermittent goes into the ship commit as one `exception:` line per lane,
 * written here so nobody writes it by hand; those lines on the base are the ledger a later accept
 * reads (run-lanes-intermittent.cjs), and ship refuses an accept the base already holds twice.
 * A finalize command a gate ran again on the code it was red on, with its cause, gets its own
 * `exception:` line the same way, and its red log is copied out of the branch's cache folder before
 * the merge and the cleanup (run-gate-rerun.cjs).
 *
 * A proof only the landing makes possible, an `after_ship` criterion of the intent review whose
 * evidence path is missing, never stops the merge: the ship prints one `owed after ship:` line per
 * entry as its last output, and `run.cjs select` lists it until the path exists (run-after-ship.cjs).
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { branchDir } = require('./run-state-dir.cjs');
const { baseStart, fetchBase, ledgerOnBases, onBase, onTheirBases, recordedBase, resolveBase } = require('./run-base.cjs');
const { baseRefs } = require('./run-intent-fold.cjs');
const { intentOf, worktreeEntries } = require('./run-worktrees.cjs');
const { answerFold, beforeFold } = require('./run-ship-runs.cjs');
const { forgetUnwritten, heldIndex, mergeAside, metMerge, openMerge, runMerge } = require('./run-dirt.cjs');
const { intermittentHeld } = require('./run-lanes.cjs');
const { shipExceptions } = require('./run-lanes-intermittent.cjs');
const { shipReruns } = require('./run-gate-rerun.cjs');
const { linkedTree, loadOwnership, stopOwnedProcesses } = require('./run-processes.cjs');
const gates = require('./run-config-gates.cjs');
const { causeLines } = require('./run-cause-log.cjs');
const { asideLines } = require('./run-review-aside.cjs');
const { owedLine } = require('./run-after-ship.cjs');
const { clearPlan } = require('./run-scan-rounds.cjs');
const { removeCopies } = require('./run-review-copy.cjs');
const { removeSides } = require('./run-side-tree.cjs');
const { closeInterrupted } = require('./run-mutate-journal.cjs');
const { dispatchDirectory } = require('./run-snapshot.cjs');
const { removeRecords } = require('./run-dispatch-cleanup.cjs');
const { holdWaited } = require('./run-journal.cjs');

const { mergeSlot } = gates;
const slot = require('./run-slot.cjs');

const { RunError } = lib;
const TERMINAL = new Set(['completed', 'done']);

/** The intent is shippable when the branch already closed it, archived or not. */
function closedInTree(tree, intentId) {
  const ledger = lib.readLedger(tree);
  const intent = ledger.intents.find((entry) => entry.id === intentId);
  if (intent) {
    if (TERMINAL.has(intent.status)) return { where: 'ledger', base_branch: intent.base_branch };
    throw new RunError(
      `refusing to ship ${intentId}: the worktree ledger has it ${intent.status || 'unset'}, not completed. Run close-intent first.`,
      'NOT_COMPLETE'
    );
  }
  const archive = path.join(tree, lib.SPECS_DIR, 'archive', 'state.yaml');
  if (fs.existsSync(archive) && new RegExp(`^ *- id: ${intentId}\\s*$`, 'm').test(fs.readFileSync(archive, 'utf8'))) {
    return { where: 'archive', base_branch: recordedBase(tree, intentId) };
  }
  throw new RunError(
    `refusing to ship ${intentId}: the worktree knows nothing about it, neither open nor completed in its ledger.`,
    'INTENT_NOT_FOUND'
  );
}

/**
 * Merge `ref` into the tree: null once it is in, else the files in conflict, what git said, whole, since the files it
 * names follow its first line, and the way out where git's own words lose what `ref` brings (run-dirt.cjs).
 */
function foldInto(tree, ref) {
  const open = openMerge(tree);
  const run = runMerge(tree, ['--no-edit', ref]);
  if (run.status === 0) return null;
  const conflicts = lib.gitLines(tree, ['diff', '--name-only', '--diff-filter=U'], { tolerate: true });
  const { aside } = conflicts.length === 0 ? forgetUnwritten(tree, open, run) : {};
  const notes = conflicts.length === 0 ? [metMerge(tree), heldIndex(tree), aside].filter(Boolean) : [];
  return { ref, conflicts, notes, said: (run.stderr || run.stdout || String(run.error || '')).trim().split('\n') };
}

function ship(intentId, options) {
  if (!options.tree) throw new RunError('ship requires --tree <worktree path>', 'BAD_ARGS', 1);
  const tree = path.resolve(options.tree);
  const primary = lib.primaryRoot(options.cwd);
  // Before anything merges, pushes or signals: the tree is this intent's linked worktree.
  linkedTree(primary, tree, intentId);
  const config = lib.readConfig(options.config ? tree : primary, options.config);
  const closed = closedInTree(tree, intentId);
  const base = options.base || resolveBase(config, closed, primary);
  const branch = lib.currentBranch(tree);
  const out = [];

  // Null when the primary checkout stands on the base; else the commit of origin's base the merge is made on.
  const start = baseStart(primary, base);
  // The primary checkout usually carries other sessions' edits; every merge below runs with --autostash.
  const dirtyTree = lib.dirtyPaths(tree);
  if (dirtyTree.length > 0) {
    throw new RunError(`refusing to ship: the worktree carries ${dirtyTree.slice(0, 5).join(', ')}`, 'DIRTY');
  }

  // (1) Fold the base in, so the tree the gate passed is the tree that becomes the base.
  const remote = lib.git(primary, ['remote'], { tolerate: true });
  if (remote && !start) {
    lib.git(primary, ['fetch', '--quiet', 'origin', base], { tolerate: true });
    const behind = lib.git(primary, ['rev-list', '--count', `${base}..origin/${base}`], { tolerate: true });
    if (behind && Number(behind) > 0) mergeAside(primary, ['--no-edit', `origin/${base}`]);
  }
  const before = beforeFold(base, tree, options.config);
  let failed = null;
  for (const ref of start ? baseRefs(primary, base) : [base]) failed = failed || foldInto(tree, ref);
  if (failed) {
    const { ref, conflicts, notes, said } = failed;
    if (conflicts.length > 0) out.push(`conflict folding ${base} into ${branch}:`, ...conflicts.slice(0, 10));
    else out.push(`merging ${ref} into ${branch} failed with no conflicted file, and git said:`, ...said.slice(0, 10), ...notes);
    out.push(`${conflicts.length > 0 ? 'resolve them in the worktree, commit' : 'put that right in the worktree'}, then run ship again. Nothing else was done.`);
    return { exit: 2, payload: { ok: false, step: 'fold', conflicts }, out };
  }

  // (2) The folded tree has to be the tree that passed the gate, or one ship proved itself (run-ship-runs.cjs).
  const { proof, lines, results } = answerFold(base, { tree, config: options.config, intent: intentId }, before, out.length + 1);
  if (proof.exit !== 0) {
    out.push(`${branch} is not green after folding ${base} in`, ...lines, ...proof.out);
    return { exit: 3, payload: { ok: false, step: 'green', hash: proof.payload.hash, owed: proof.payload.owed, ...(results.length > 0 ? { results } : {}) }, out };
  }
  out.push(...lines);
  // What ships held by an accept rather than walked, so the ship says so.
  out.push(...proof.out.filter((line) => line.startsWith('ACCEPTED ')));

  // The findings the user put after the release and the causes of this intent, read before the teardown removes the tree.
  const deferred = [...asideLines(tree, intentId), ...causeLines(tree, intentId)];
  // The proofs only the landing makes possible: the ship's last lines, and select's until each path exists.
  const after = (proof.payload.after_ship || []).map(owedLine);

  // The lane reds accepted as intermittent, refused before anything merges once the base holds two accepts of a test.
  const folded = lib.readConfig(tree, options.config);
  const exceptions = shipExceptions(primary, base, intermittentHeld(tree, folded, options.config));
  // A finalize command gated again on the code it was red on, with its cause: its line, its red log kept outside the folder the cleanup removes.
  const reruns = shipReruns(primary, base, tree, options.config, out);
  exceptions.push(...reruns.lines);

  // (3) Merge, from the primary checkout, or on origin's base, where the push is part of it: one that is refused merged nothing.
  const tip = lib.git(tree, ['rev-parse', 'HEAD']);
  const sha = onBase(primary, base, start, (at) => {
    mergeAside(at, ['--no-ff', '-m', `Merge branch '${branch}'`, ...exceptions.flatMap((line) => ['-m', line]), `refs/heads/${branch}`]);
    return lib.git(at, ['rev-parse', '--short', 'HEAD']);
  });
  // The merge commit carries each rerun's line now, so its record is spent: no later branch of the same name ships it twice.
  reruns.spend();
  out.push(`merged ${branch} into ${base} as ${sha}`);

  const left = [];
  let cleanup = null;
  try {
    // (4) Push, and (5) prove the merge is an ancestor of what the base now points at.
    if (remote && !start) {
      left.push(`push ${base}`);
      lib.git(primary, ['push', '--quiet', 'origin', base]);
      left.pop();
    }
    const target = remote ? `origin/${base}` : base;
    if (lib.git(primary, ['merge-base', '--is-ancestor', tip, target], { tolerate: true }) === null) {
      throw new RunError(`${branch} is not an ancestor of ${target} after the merge`, 'NOT_ANCESTOR');
    }
    out.push(`${base} verified against ${target}`);

    // (6) Teardown, safe because step 5 proved the work is reachable from the base branch.
    // A `--config` was read above, from the tree every step reads its path in: it may name a file that goes with the tree.
    cleanup = removeWorktree(primary, tree, branch, base, out, left, options, gates.shipCleanup(config), options.config ? folded : null);
  } catch (error) {
    out.push(`${error.message}`, `left to do: ${left.join('; ')}`, ...after);
    return { exit: 2, payload: { ok: false, step: 'after-merge', sha, left, after_ship: proof.payload.after_ship || [] }, out };
  }

  out.push(...deferred, 'shipped', ...after);
  return {
    exit: 0,
    payload: { ok: true, intent: intentId, branch, base, sha, tip, cleanup, exceptions, after_ship: proof.payload.after_ship || [] },
    out,
  };
}

/**
 * Stop the processes the run registered in the worktree, remove it, delete its branch and its
 * dispatch records, then run the host's ship cleanup when one is set. A process that merely sits in the tree is never
 * signalled; see run-processes.cjs. `left` names what a failure leaves owed. `named` is the config a `--config`
 * names, which its caller read while the tree stood, or null for the one the primary checkout holds now. Returns the
 * cleanup's `{ code, log }`, or null without one; then a branch cache folder that still stands is
 * named, since nothing else would ever remove it.
 */
function removeWorktree(primary, tree, branch, base, out, left, options, command, named) {
  const deletes = branchDelete(primary, branch, base);
  left.push(`git -C ${primary} worktree remove ${tree}`, deletes.map((args) => `git -C ${primary} ${args.join(' ')}`).join(' && '));
  if (command) left.push(`INFERNO_BRANCH=${branch} INFERNO_TREE=${tree} ${command} (in ${primary})`);
  const config = named || lib.readConfig(primary);
  // The base holds the branch's work, so its merge slot ticket goes first: a failed removal never holds the slot.
  if (mergeSlot(config)) slot.release(primary, branch);
  const killed = stopOwnedProcesses(loadOwnership(tree), options.processTransport);
  if (killed.length > 0) out.push(`stopped ${killed.length} process(es) in the worktree`);
  out.push(...closeInterrupted(tree), ...removeCopies(tree), ...removeSides(tree));
  // Named by the tree's real path, which is gone with the tree, and so is the config the journal reads a check's wait lines by.
  const records = dispatchDirectory(tree);
  holdWaited();
  lib.git(primary, ['worktree', 'remove', tree]);
  left.shift();
  for (const args of deletes) lib.git(primary, args);
  left.shift();
  out.push(...removeRecords(primary, tree, records, config));
  if (intentOf(branch)) clearPlan(primary, intentOf(branch), ledgerOnBases(primary, config));
  if (!command) {
    const folder = branchDir(primary, branch);
    if (fs.existsSync(folder)) out.push(`left ${folder}: set verification.ship_cleanup to remove it`);
    return null;
  }
  const cleanup = shipCleanup(primary, tree, branch, command, out);
  left.shift();
  return cleanup;
}

/**
 * The git calls that delete a merged run branch. `git branch -d` asks the branch's upstream whether it
 * holds the branch, and the primary's HEAD without one, and neither is the base: a run branch pushed before
 * its last commit is past its own upstream, and the primary may stand on another branch. So the upstream is
 * pointed at the base first, and git's own check still keeps a branch the base does not hold.
 */
function branchDelete(primary, branch, base) {
  const asks = lib.git(primary, ['remote'], { tolerate: true })
    ? [['branch', `--set-upstream-to=origin/${base}`, branch]]
    : lib.git(primary, ['config', `branch.${branch}.merge`], { tolerate: true }) ? [['branch', '--unset-upstream', branch]] : [];
  return [...asks, ['branch', '-d', branch]];
}

/**
 * Run the host's ship cleanup from the primary checkout, with the branch and the tree in its
 * environment. Its log sits in the primary's cache, outside the branch's folder the host removes.
 * Nothing here throws: the ship already stands, so a failure is one printed line.
 */
function shipCleanup(primary, tree, branch, command, out) {
  let log = null;
  try {
    // runShell inherits this one-shot process's environment.
    Object.assign(process.env, { INFERNO_BRANCH: branch, INFERNO_TREE: path.resolve(tree) });
    log = path.join(lib.cacheDir(primary), 'ship-cleanup', `${branch.replace(/[^A-Za-z0-9._-]/g, '-')}-${lib.stamp()}.log`);
    const run = lib.runShell(command, primary, log);
    const said = fs.readFileSync(log, 'utf8').split('\n').map((line) => line.trim()).filter(Boolean).pop() || '(no output)';
    if (run.code === 0) out.push(`ship cleanup: ${said}`);
    else out.push(`ship cleanup exited ${run.code}: ${said}`, `log ${log}`);
    return { code: run.code, log };
  } catch (error) {
    out.push(`ship cleanup failed: ${error.message}`);
    return { code: null, log };
  }
}

/**
 * `run.cjs teardown --tree <dir>`: remove an intent worktree whose work the base branch
 * already holds. Refuses the primary checkout, a tree that is not a linked worktree, a dirty
 * tree, a branch with commits the base does not reach, and the worktree of an intent the
 * ledger still has in progress, since that tree is a run or a recovery.
 */
function teardown(options) {
  if (!options.tree) throw new RunError('teardown requires --tree <worktree path>', 'BAD_ARGS', 1);
  const tree = path.resolve(options.tree);
  const primary = path.resolve(lib.primaryRoot(options.cwd));
  if (tree === primary) throw new RunError('refusing to tear down the primary checkout', 'PRIMARY');
  const entry = worktreeEntries(primary).find((candidate) => path.resolve(candidate.path) === tree);
  if (!entry || !entry.branch) throw new RunError(`${tree} is not a linked worktree of ${primary} on a branch`, 'NOT_A_WORKTREE');
  const branch = entry.branch;

  const intentId = intentOf(branch);
  // A relative `--config` the primary checkout does not hold is one of the tree's, as the steps in that tree read it.
  const holds = (root) => fs.existsSync(path.resolve(root, options.config));
  const config = lib.readConfig(options.config && !holds(primary) && holds(tree) ? tree : primary, options.config);
  // The intent's own base, as the tree's ledger or archive names it.
  const base = options.base || resolveBase(config, { base_branch: intentId && recordedBase(tree, intentId) }, primary);
  if (intentId) {
    const known = lib.readLedger(primary).intents.find((candidate) => candidate.id === intentId) || { id: intentId };
    // Claimed on another base than the primary stands on, it is in progress in that base's ledger alone.
    const [intent] = onTheirBases(primary, config, [{ ...known, base_branch: base }]);
    if (intent.status === 'in_progress') {
      throw new RunError(`refusing to tear down ${tree}: ${intentId} is in progress in the ledger`, 'LIVE_RUN');
    }
  }
  const dirty = lib.dirtyPaths(tree);
  if (dirty.length > 0) {
    throw new RunError(`refusing to tear down ${tree}: it carries ${dirty.slice(0, 5).join(', ')}`, 'DIRTY');
  }

  const remote = lib.git(primary, ['remote'], { tolerate: true });
  if (remote) fetchBase(primary, base);
  const target = remote ? `origin/${base}` : base;
  const tip = lib.git(tree, ['rev-parse', 'HEAD']);
  if (lib.git(primary, ['merge-base', '--is-ancestor', tip, target], { tolerate: true }) === null) {
    throw new RunError(`refusing to tear down ${tree}: ${branch} carries commits ${target} does not hold. Ship it first.`, 'NOT_MERGED');
  }

  const out = [];
  const left = [];
  let cleanup = null;
  try {
    cleanup = removeWorktree(primary, tree, branch, base, out, left, options, gates.shipCleanup(config), config);
  } catch (error) {
    out.push(`${error.message}`, `left to do: ${left.join('; ')}`);
    return { exit: 2, payload: { ok: false, tree, branch, left }, out };
  }
  out.push(`removed ${tree}`, `deleted ${branch}`);
  return { exit: 0, payload: { ok: true, tree, branch, base, tip, cleanup }, out };
}

module.exports = { ship, teardown };
