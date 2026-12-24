'use strict';

/**
 * The real-app proof of an item, on a host whose config sets `real_app.prove`: one shell command
 * that runs, on the real app binary, the journeys an item changed. A test of what only the real
 * binary shows then runs in the item that wrote it, and a wrong one goes back to its warm builder
 * instead of reaching the final gate's lanes first.
 *
 * The journeys are the paths of the item's diff under `real_app.paths` that the tree still
 * holds. verify-item runs the command when there is one, in the tree under bash, with
 * INFERNO_TREE, the tree, and INFERNO_JOURNEYS, a file outside the tree listing those paths one
 * per line, relative to the tree, the way a lane's accept_check gets its log in INFERNO_LANE_LOG.
 * It records the run in the item's proof as `real_app`, beside the item's checks, and a red fails
 * verify-item as a failing check does. A diff with no journey records `real_app: null`.
 *
 * On such a host the review waits for that record: `owedProof` names why a proof does not hold
 * the run of the journeys as the host proves them now, and proofAtHead then calls the proof one
 * of an older state. Without the key nothing here runs and a proof has no `real_app` field.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { stateDir } = require('./run-state-dir.cjs');
const { realAppPaths, realAppProve } = require('./run-real-app.cjs');

/** The command and globs of `config`, or null without `real_app.prove`. */
function proving(config, label = path.join(lib.SPECS_DIR, 'config.yaml')) {
  const command = realAppProve(config, label);
  return command ? { command, globs: realAppPaths(config, label) } : null;
}

const present = (tree, file) => {
  try {
    fs.lstatSync(path.join(tree, file));
    return true;
  } catch (error) {
    return false;
  }
};

/** The journeys of a diff over `paths`: those under the globs the tree still holds, in order. */
function journeysOf(tree, paths, globs) {
  return paths.filter((file) => lib.matchesAny(file, globs) && present(tree, file));
}

/**
 * Run the proof over the item's diff `paths`. Returns undefined without the key, `{ record: null }`
 * when the diff changed no journey, else `{ record, out }`. `summarize(output)` gives the
 * `counts` and `tail` the item's checks record. `name` names the log and the journeys file. With
 * `voided`, why the proof is red already, it runs nothing and returns no record, so a review of the
 * journeys still asks for one.
 */
function proveItem(tree, config, label, paths, name, summarize, voided = null) {
  const host = proving(config, label);
  if (!host) return undefined;
  const journeys = journeysOf(tree, paths, host.globs);
  if (journeys.length === 0) return { record: null, out: [] };
  if (voided) return { out: [`SKIP real_app.prove: ${voided}, so this proof is red whatever the prove says`] };
  const base = path.join(stateDir(tree), `real-app-${name}-${lib.stamp()}`);
  const list = `${base}.txt`;
  fs.mkdirSync(path.dirname(list), { recursive: true });
  fs.writeFileSync(list, `${journeys.join('\n')}\n`);
  // A second run in the same second writes the same log, and its record reads only its own lines.
  fs.rmSync(`${base}.log`, { force: true });
  const run = lib.runShell(host.command, tree, `${base}.log`, { env: { INFERNO_TREE: path.resolve(tree), INFERNO_JOURNEYS: list } });
  let output = '';
  try {
    output = fs.readFileSync(run.log, 'utf8');
  } catch (error) {
    output = '';
  }
  const record = { command: host.command, journeys, exit: run.code, seconds: run.seconds, ...summarize(output), log: run.log };
  const files = `${journeys.length} journey file${journeys.length === 1 ? '' : 's'}`;
  const out = run.code === 0
    ? [`PASS ${run.seconds}s real_app.prove ${host.command} over ${files}`]
    : [`FAIL ${run.seconds}s real_app.prove ${host.command} -> ${run.log}`, ...lib.tail(run.log, 5)];
  return { record, out };
}

/** The paths a line names before it counts the rest. */
const SHOWN = 5;
const named = (files) => `${files.slice(0, SHOWN).join(', ')}${files.length > SHOWN ? ` and ${files.length - SHOWN} more` : ''}`;
const sameList = (left, right) => left.length === right.length && left.every((entry, index) => entry === right[index]);

/**
 * Why a proof read from the signed dispatches `attributed` is red whatever the prove says, or null: a
 * path one of them claimed is in `outside`, which a grant clears before the next proof, or one of
 * the `checks` failed. A path no dispatch claims, which no grant clears, and a switched-off line,
 * which may be a guard, stop nothing.
 */
function voidedBy(attributed, outside, checks) {
  const beyond = outside.filter((file) => attributed.some((entry) => entry.changed.includes(file)));
  if (beyond.length > 0) return `${named(beyond)} ${beyond.length > 1 ? 'lie' : 'lies'} outside the item's dispatch`;
  const red = checks.filter((check) => check.code !== 0);
  return red.length > 0 ? `the check of ${red.map((check) => check.item).join(', ')} failed` : null;
}

/**
 * Why `proof` does not hold the run of the journeys the host proves now, or null when it does or
 * no run is owed. `proof` is the item's proof file, read; with none, `owned()`, the item's
 * editable list, decides: an item owning a journey the tree holds may have changed it, and only
 * verify-item reads its diff.
 */
function owedProof(tree, config, proof, file, owned) {
  const host = proving(config);
  if (!host) return null;
  if (!proof) {
    const editable = owned();
    const holds = lib.gitLines(tree, ['-c', 'core.quotePath=false', 'ls-tree', '-r', '--name-only', 'HEAD'], { tolerate: true })
      .some((entry) => lib.matchesAny(entry, host.globs) && lib.ownedBy(entry, editable, tree));
    return holds ? 'no proof is on record, and the item owns journeys under real_app.paths that real_app.prove runs before its review' : null;
  }
  const journeys = journeysOf(tree, (proof.diff && proof.diff.paths) || [], host.globs);
  if (journeys.length === 0) return null;
  const run = proof.real_app;
  if (run === undefined || run === null) return `its proof ${file} holds no run of real_app.prove over ${named(journeys)}`;
  if (run.command !== host.command || !Array.isArray(run.journeys) || !sameList(run.journeys, journeys)) {
    return `its proof ${file} ran real_app.prove as another command or over other journeys than its diff changes now`;
  }
  return null;
}

module.exports = { journeysOf, owedProof, proveItem, proving, voidedBy };
