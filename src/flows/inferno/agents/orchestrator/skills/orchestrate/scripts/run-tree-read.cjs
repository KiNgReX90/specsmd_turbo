'use strict';

/**
 * One reading of a tree: what every path a check may read holds, and when each was last written.
 *
 * A proof stands for the bytes its command read. The content of the tree before a run and after it
 * does not say which bytes those were: a line broken after the first reading and put back before
 * the second leaves both equal. So `readTree` takes a stamp per path too, its inode and its change
 * time, which no tool puts back as it can put back a file's bytes and its modification time, and
 * `movedPaths` names the paths that differ between two readings or were written between them.
 * run-proofs.cjs holds a command and a lane to the two readings around its run,
 * run-check-session.cjs takes the two around the open of a host session, whose copy the checks of
 * that session read, and run-item-proof.cjs the two around a verify-item.
 *
 * `takes` is the one place that says whether a scope reads a path: the hash of a proof's inputs and
 * the paths that moved under it both ask it, and so does the refusal of an uncommitted file
 * (run-dirt.cjs), so they never disagree on what a command reads. A path of the ledger, the host's
 * configs among them, is read only through a glob that starts with `.specs-inferno/`: a check that
 * reads one names it, and no record's commit moves the proof of a check that named none.
 *
 * Two things no reading sees: a file git ignores, and an untracked file made and removed between
 * two readings. A folder that is a repository of its own is one path here, its HEAD, so what is
 * written inside it moves nothing.
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const lib = require('./run-lib.cjs');
const { baseScoped } = require('./run-config-gates.cjs');
const { configuredLanes } = require('./run-lane-config.cjs');
const { homeOf } = require('./run-state-dir.cjs');

/** The paths one line names before it counts the rest. */
const NAMED = 10;

function gitFields(tree, args) {
  const result = spawnSync('git', args, { cwd: tree, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  if (result.status !== 0) throw new lib.RunError(`cannot read verification inputs: ${result.stderr}`, 'GIT');
  return result.stdout.split('\0').filter(Boolean);
}

/** The globs of `scope` that name paths of the ledger: the ones that start inside its folder. */
const ledgerGlobs = (scope) => (scope || []).filter((glob) => lib.readGlob(glob).source.startsWith(`${lib.SPECS_DIR}/`));

/** Whether a command with `scope`, its globs or none for the whole tree, reads `file`: a path of the ledger only by a glob that names it there. */
const takes = (scope, file) => (lib.inLedger(file) ? lib.matchesAny(file, ledgerGlobs(scope)) : !scope || lib.matchesAny(file, scope));

/** Every ledger glob a command's or a lane's scope of `config` names. */
function ledgerRead(config) {
  const scopes = Object.values((config.verification || {}).finalize_scopes || {});
  return ledgerGlobs([...scopes, ...configuredLanes(config).map((lane) => lane.scope)].flat());
}

/** Whether some check of `config` may read a path: each outside the ledger, and in it only one a scope names. */
function readBy(config) {
  const named = ledgerRead(config);
  return (file) => takes(null, file) || takes(named, file);
}

const gone = (error) => error.code === 'ENOENT' || error.code === 'ENOTDIR';

/** Each path `included` takes, as `mode type object`: HEAD's with the working tree on top, or those of `ref` as committed. */
function entriesOf(tree, included, ref) {
  const entries = new Map();
  for (const row of gitFields(tree, ['ls-tree', '-rz', ref || 'HEAD'])) {
    const separator = row.indexOf('\t');
    const file = row.slice(separator + 1);
    if (included(file)) entries.set(file, row.slice(0, separator));
  }
  const dirty = ref ? new Set() : new Set([
    ...gitFields(tree, ['diff', '--name-only', '--no-renames', '-z', 'HEAD']),
    ...gitFields(tree, ['ls-files', '--others', '--exclude-standard', '-z']),
  ]);
  for (const file of dirty) {
    if (!included(file)) continue;
    const full = path.join(tree, file);
    let stat;
    let content;
    try {
      stat = fs.lstatSync(full);
      if (!stat.isDirectory()) content = stat.isSymbolicLink() ? fs.readlinkSync(full, { encoding: 'buffer' }) : fs.readFileSync(full);
    } catch (error) {
      if (!gone(error)) throw error;
      entries.delete(file);
      continue;
    }
    if (stat.isDirectory()) {
      entries.set(file, `160000 commit ${lib.git(full, ['rev-parse', 'HEAD'])}`);
      continue;
    }
    const object = spawnSync('git', ['hash-object', '--stdin'], { cwd: tree, input: content, encoding: 'utf8' });
    if (object.status !== 0) throw new lib.RunError(`cannot hash verification input: ${file}`, 'GIT');
    const mode = stat.isSymbolicLink() ? '120000' : stat.mode & 0o100 ? '100755' : '100644';
    entries.set(file, `${mode} blob ${object.stdout.trim()}`);
  }
  return entries;
}

/** When the file at `full` was last written: its inode and its change time. A folder is a repository of its own, read by its HEAD alone. */
function stampOf(full) {
  try {
    const stat = fs.lstatSync(full, { bigint: true });
    return stat.isDirectory() ? 'folder' : `${stat.ino}:${stat.ctimeNs}`;
  } catch (error) {
    if (!gone(error)) throw error;
    return 'gone';
  }
}

/**
 * The merge base a `verification.base_scoped` command reads: `git merge-base HEAD <base>` off the
 * base, as integrate anchors a landing there (run-since.cjs). On the base itself, on a detached tree
 * with no base to name, or with no such base branch, there is no merge base to bind: the proof binds
 * HEAD, so green reads only what the last run minted there, and `rerun` makes every run spawn. Another
 * commit than HEAD is `ref`.
 */
function readsBase(tree, config, ref = 'HEAD') {
  // A side tree is on no branch: whether it stands on the base is its intent tree's to say, or one key would read green here and rerun there.
  const home = homeOf(tree);
  const base = require('./run-intents.cjs').resolveBase(config, null, home);
  const sha = base === lib.currentBranch(home) ? null : lib.git(tree, ['merge-base', ref, base], { tolerate: true });
  return sha ? { base: sha } : { base: lib.git(tree, ['rev-parse', ref]), rerun: true };
}

/**
 * The tree at one moment: `entries`, what each path outside the ledger holds, and each path in it that
 * some scope of `config` names, `stamps`, when each was written, and `bound`, the merge base a
 * base_scoped command of `config` reads. The stamps come last, so a write that lands between the two
 * is in the next reading as a move, never lost.
 */
function readTree(tree, config = {}) {
  const entries = entriesOf(tree, readBy(config));
  const stamps = new Map([...entries.keys()].map((file) => [file, stampOf(path.join(tree, file))]));
  return { entries, stamps, bound: baseScoped(config).length > 0 ? readsBase(tree, config) : null };
}

/** The reading of the commit `ref` as committed, which nothing written in the tree moves: what a copy of the tree at `ref` holds. */
const readCommit = (tree, ref, config = {}) =>
  ({ entries: entriesOf(tree, readBy(config), ref), stamps: new Map(), bound: baseScoped(config).length > 0 ? readsBase(tree, config, ref) : null });

/** Whether `file` holds the same in two readings. */
const sameBytes = (before, after, file) => before.entries.get(file) === after.entries.get(file);

/**
 * The paths of `scope`, globs, none for the whole tree or a test of a path, that differ between two
 * readings, or were written between them with the bytes they held and are none of `rewrites`.
 */
function movedPaths(before, after, scope, rewrites = []) {
  const read = typeof scope === 'function' ? scope : (file) => takes(scope, file);
  return [...new Set([...before.entries.keys(), ...after.entries.keys()])]
    .filter((file) => (!sameBytes(before, after, file) || before.stamps.get(file) !== after.stamps.get(file)) && read(file))
    .filter((file) => !sameBytes(before, after, file) || !lib.matchesAny(file, rewrites)).sort();
}

/** The first ten of `paths` for a line, and how many more there are. */
const namePaths = (paths) => `${paths.slice(0, NAMED).join(', ')}${paths.length > NAMED ? ` and ${paths.length - NAMED} more` : ''}`;

/**
 * The line that names `verification.rewrites` for those of `paths` that were written with the bytes
 * they held, or null: a command that writes its own input anew on each run would never prove a thing.
 * `command` is the key to list them under, left out where more than one ran, and `who` what wrote them.
 */
function rewriteLine(before, after, paths, command, who = 'a check') {
  const same = paths.filter((file) => sameBytes(before, after, file));
  return same.length === 0 ? null
    : `written with the bytes it held: ${namePaths(same)}; when ${who} does that itself on every run, list the path under verification.rewrites ` +
      (command ? `"${command}"` : 'by that check\'s command');
}

module.exports = { entriesOf, ledgerGlobs, movedPaths, namePaths, readBy, readCommit, readTree, readsBase, rewriteLine, takes };
