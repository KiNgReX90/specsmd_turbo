'use strict';

/**
 * The commit a step on the base branch diffs from. On the base the merge base with the base is
 * HEAD, so a selection anchored on it sees nothing: `--since` names the commit instead, else
 * `origin/<base>`, whose diff is exactly the commits a driver has not pushed yet.
 *
 * Requires `run-lib.cjs` only: `run-gate.cjs` loads `run-lanes-only.cjs`, which loads this, so
 * requiring the gate here would close a cycle.
 */

const lib = require('./run-lib.cjs');

const { RunError } = lib;

/** The commit `since` names, refused when it names none, so a typo never skips every lane nor proves an item over nothing (run-since-outside.cjs). */
function sinceCommit(tree, since) {
  const sha = lib.git(tree, ['rev-parse', '--verify', '--quiet', `${since}^{commit}`], { tolerate: true });
  if (!sha) throw new RunError(`--since ${since} names no commit in ${tree}`, 'BAD_REF');
  return sha;
}

/**
 * The base-branch step both callers share: the `origin/<base>` commit when it resolves and
 * differs from HEAD, so the diff from it is exactly the unpushed commits; else null, and each
 * caller gives its own answer to having no diff.
 */
function unpushedFrom(tree, base) {
  const origin = lib.git(tree, ['rev-parse', '--verify', '--quiet', `origin/${base}^{commit}`], { tolerate: true });
  return origin && origin !== lib.git(tree, ['rev-parse', 'HEAD']) ? origin : null;
}

/**
 * Where integrate's landing starts. `--since` on any branch; null off the base, whose caller
 * keeps the merge base; on the base `origin/<base>` when it lacks commits HEAD has. With
 * neither there is no diff, and integrate runs every scoped check rather than skip its proof:
 * `ref` is null, `all` is true and `why` and `out` say why.
 */
function landingSince(tree, base, since) {
  if (since) return { ref: sinceCommit(tree, since), all: false, out: [] };
  if (lib.currentBranch(tree) !== base) return null;
  const origin = unpushedFrom(tree, base);
  if (origin) return { ref: origin, all: false, out: [] };
  const why = `on ${base} with no unpushed commit and no --since`;
  return { ref: null, all: true, why, out: [`${why}: every scoped check runs`] };
}

module.exports = { landingSince, sinceCommit, unpushedFrom };
