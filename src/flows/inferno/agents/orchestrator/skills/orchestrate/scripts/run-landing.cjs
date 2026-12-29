'use strict';

/**
 * A landing that rides in a run: a small branch the host orders into a running intent before the base
 * holds it, because the run needs it now. It reaches the base with that run's ship.
 *
 * The host names its landings by branch (`delivery.landings`). A merge of one on the run's own line is
 * then a fold beside the base's (`foldRanges` in run-fold.cjs): what it brought is no item's own, a review
 * stands over it where it merged cleanly, and its commits answer for its own change alone. No base holds
 * it yet, so what reads the run against its base goes on reading it as the run's: the intent review, the
 * lanes, the gate and the ship. A merge of any branch the key does not name stays the run's own change,
 * and so does one of an item branch or of the run's own branch, whatever the key names: a wide glob
 * reads neither as a landing, or an item's correction would land under the review of what it replaced.
 *
 * The key is read from the project's own config, whatever `--config` a step was given: a dispatch, a
 * proof, a review and an integrate have to read one merge the same way. Nothing else in that file is
 * judged here, since a step given another config is not held to it.
 */

const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { landings } = require('./run-config-gates.cjs');
const { homeOf } = require('./run-state-dir.cjs');

/** The branches items land through in merge-request mode, `inferno-item/<intent>/<item>`. */
const ITEM_BRANCH = 'inferno-item/';

/** The globs `delivery.landings` of the project's own config names, or none. */
function named(tree) {
  const file = path.resolve(tree, lib.SPECS_DIR, 'config.yaml');
  return fs.existsSync(file) ? landings(lib.parseYaml(fs.readFileSync(file, 'utf8')), file) : [];
}

/**
 * Whether `merge` folded in a landing: its second parent `tip` is a commit of the own line of a branch,
 * here or on origin, that the key names. A branch that only merged `tip` in did not make it, and one that
 * holds the merge itself was cut from the run afterwards or took it in: neither says where `tip` came from.
 * An item branch and the branch the run stands on, or its copy on origin as another clone pushed it, hold
 * the run's own work.
 */
function onLanding(tree, tip, merge) {
  const globs = named(tree);
  if (globs.length === 0) return false;
  const run = lib.currentBranch(homeOf(tree));
  return lib.gitLines(tree, ['for-each-ref', '--format=%(refname)', '--contains', tip, '--no-contains', merge, 'refs/heads', 'refs/remotes/origin'])
    .some((ref) => {
      const branch = ref.replace(/^refs\/(heads|remotes\/origin)\//, '');
      return !branch.startsWith(ITEM_BRANCH) && branch !== run && lib.matchesAny(branch, globs) &&
        lib.gitLines(tree, ['rev-list', '--first-parent', ref, '--not', `${tip}^@`]).includes(tip);
    });
}

/** The two-parent merges on `to`'s own line since `from`, newest first, each as `[merge, first, second]`. */
function ownMerges(tree, from, to = 'HEAD') {
  return lib.gitLines(tree, ['rev-list', '--first-parent', '--min-parents=2', '--max-parents=2', '--parents', `${from}..${to}`], { tolerate: true })
    .map((row) => row.split(' '));
}

/** The landings merged on `to`'s own line since `from`, oldest first, each as `{ tip, commits }`, `commits` what it brought that `from` lacks. One that brought nothing is none. */
function landingsSince(tree, from, to = 'HEAD') {
  if (named(tree).length === 0) return [];
  return ownMerges(tree, from, to).filter(([merge, , second]) => onLanding(tree, second, merge)).reverse()
    .map(([, first, second]) => ({ tip: second, commits: lib.gitLines(tree, ['rev-list', second, '--not', first, from]) }))
    .filter(({ commits }) => commits.length > 0);
}

/** Every commit those landings brought, by sha: none of them is an item's, whatever its trailers say. */
const landedCommits = (tree, from, to) => new Set(landingsSince(tree, from, to).flatMap(({ commits }) => commits));

/** Who wrote the commit of `asCommit`, and when: always the same, so one tree has one commit. */
const WRITER = 'inferno <inferno@localhost> 0 +0000';

/**
 * `object` as a commit, since an older git (2.43) merges no bare tree: a tree an earlier merge wrote gets one that
 * holds it and stands on no branch, a child of `parents` where the next merge has to find what it shares with it. Its
 * bytes are given whole, so no name, clock, signing or encoding of the host reaches them.
 */
function asCommit(tree, object, parents = []) {
  if (lib.git(tree, ['cat-file', '-t', object]) !== 'tree') return object;
  const input = `tree ${object}\n${parents.map((parent) => `parent ${parent}\n`).join('')}author ${WRITER}\ncommitter ${WRITER}\n\na merged tree\n`;
  return spawnSync('git', ['hash-object', '-t', 'commit', '-w', '--stdin'], { cwd: tree, encoding: 'utf8', input }).stdout.trim();
}

/** The tree git's merge of `ours` and `theirs` writes, a conflict with its markers in it, from the ancestor they share or from `base`; null with a git too old to answer. */
function mergedTree(tree, ours, theirs, base = null) {
  const result = spawnSync('git', ['merge-tree', '--write-tree', '--no-messages', ...(base ? [`--merge-base=${asCommit(tree, base)}`] : []), asCommit(tree, ours), theirs],
    { cwd: tree, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  // Exit 1 is a conflict, whose tree git writes all the same, or an object an older git cannot merge, with no tree.
  return ((result.status === 0 || result.status === 1) && result.stdout.split('\n')[0]) || null;
}

/** The commit of `commits` where it is one, and of several the tree they make, merged one after the other. Null for none, and when git cannot tell. */
function treeOf(tree, [first, ...rest]) {
  let held = first || null;
  let ours = first;
  for (const [at, next] of rest.entries()) {
    held = mergedTree(tree, ours, next);
    if (!held) return null;
    if (at + 1 < rest.length) ours = asCommit(tree, held, [ours, next]);
  }
  return held;
}

/**
 * What of the landing `tip` stood in `others` before its merge: the last commit it shares with them. A
 * landing cut from the run that took the base in as the run did shares two, and one of them alone would
 * read the run's work or the base's as the landing's, so it is then the tree their merge writes. It shares more
 * where it took in several commits of the base, those a ref of `refs` holds, and all but one have to be such.
 * Null when git cannot tell, and the merge stays the run's own.
 */
function heldBefore(tree, tip, others, refs = []) {
  const shared = lib.gitLines(tree, ['merge-base', '--all', tip, ...others], { tolerate: true });
  const ofBase = (commit) => refs.some((ref) => lib.git(tree, ['merge-base', '--is-ancestor', commit, ref], { tolerate: true }) !== null);
  return shared.length < 3 || shared.filter((commit) => !ofBase(commit)).length < 2 ? treeOf(tree, shared) : null;
}

/**
 * What of `tip`, a commit of the base, stood in `others`, as the one start its change is read from: the last commit it shares
 * with them, or where an earlier merge brought several, the tree those make, merged one after the other. One of them alone would
 * name what the others had brought. With a git that cannot tell each of them is a start, which misses nothing the base changed.
 */
function heldOfBase(tree, tip, others) {
  const shared = lib.gitLines(tree, ['merge-base', '--all', tip, ...others], { tolerate: true });
  const held = treeOf(tree, shared);
  return held ? [held] : shared;
}

/** `ours` with what a fold changed from `held` to `tip` in it, as a tree, or null with a git too old to answer. */
const withRange = (tree, ours, { held, tip }) => (ours === held ? tip : mergedTree(tree, ours, tip, held));

module.exports = { ITEM_BRANCH, asCommit, heldBefore, heldOfBase, landedCommits, landingsSince, onLanding, ownMerges, withRange };
