'use strict';

/**
 * The real-app proof of an item, on a host whose config sets `real_app.prove`: one shell command
 * that runs, on the real app binary, the journeys an item changed. A test of what only the real
 * binary shows then runs in the item that wrote it, and a wrong one goes back to its warm builder
 * instead of reaching the final gate's lanes first.
 *
 * The journeys are the paths of the item's diff under `real_app.paths` that the tree still
 * holds. verify-item runs the command when there is one, in the tree under bash, with
 * INFERNO_TREE, the tree, INFERNO_JOURNEYS, a file outside the tree listing those paths one
 * per line, relative to the tree, the way a lane's accept_check gets its log in INFERNO_LANE_LOG,
 * and INFERNO_SINCE, the commit the item's work starts from, the one its proof reads the diff from.
 * A command that walks more than whole journey files, such as the cases, red-first tests and
 * mutants of a range, may narrow them to what changed since that commit: what changed before it was
 * proven at the item that changed it, and the gate's lanes still walk whole. The flow narrows nothing.
 * It records the run in the item's proof as `real_app`, beside the item's checks, and a red fails
 * verify-item as a failing check does. A diff with no journey records `real_app: null`. A run the
 * host's wrapper refused (`verification.refused`, run-check-refused.cjs) ran nothing, so it runs
 * once more as a refused check does, and refused twice it is no verdict: no record, no proof.
 *
 * verify-item runs the command last, and only over an item that is green so far and that a fold of
 * the base would neither conflict with nor change (run-prove-fold.cjs), so no walk goes to a tree that
 * cannot land. Under `--no-prove` it leaves the run out, and the item's first review goes out on that
 * proof. `owedProof` names why a proof does not hold the run of the journeys as the host proves
 * them now. The clean record of the item's review, its settle and `integrate --item` owe that run
 * (run-prove-owed.cjs). Without the key nothing here runs and a proof has no `real_app` field.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { stateDir } = require('./run-state-dir.cjs');
const { realAppPaths, realAppProve } = require('./run-real-app.cjs');
const { readRun } = require('./run-check-refused.cjs');
const { foldAhead } = require('./run-prove-fold.cjs');
const { integrateAgainCall } = require('./run-call.cjs');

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
 * Why the prove over `diff` does not walk now, or null when it does. `door` is what verify-item knows:
 * `cheap` under --no-prove, `failed` once a check before it is red, `base`, the branch a fold comes
 * from, and `verify`, the call that walks. `{ record, out }` holds a run kept: --no-prove keeps the run
 * of `door.last`, the proof before it, taken at the same commit `door.head` over the same bytes, and a
 * red one stays that commit's red. `{ out }` alone leaves the proof without a run, and `owed` says that
 * a fold comes first.
 */
function atDoor(tree, config, diff, files, door) {
  if (door.cheap) {
    const last = door.last;
    const kept = last && last.head === door.head && last.diff && last.diff.sha256 === diff.sha256 &&
      owedProof(tree, config, last, '', () => []) === null;
    if (kept) return { record: last.real_app, out: [`real_app.prove kept from ${lib.git(tree, ['rev-parse', '--short', door.head])}, the same commit and the same bytes` +
      `${last.real_app.exit === 0 ? '' : `: it exited ${last.real_app.exit} -> ${last.real_app.log}`}`] };
    return { out: [`real_app.prove not run over ${files} (--no-prove), so the clean record owes it: ${door.verify}`] };
  }
  if (door.failed) return { out: [`real_app.prove not run over ${files}: a check above is red, and the prove walks only a green item`] };
  const ahead = foldAhead(tree, door.base, diff.paths);
  if (!ahead) return null;
  return { owed: true, out: [`real_app.prove not run over ${files}: folding ${ahead.ref} into HEAD ${ahead.what}, and the item lands only on the folded tree; ` +
    `${ahead.conflicts ? 'resolve' : 'fold'} it with ${integrateAgainCall(tree, [])}, then ${door.verify}`] };
}

/**
 * Run the proof over `diff`, the item's `{ from, paths, sha256 }`. Returns undefined without the key,
 * `{ record: null }` when the diff changed no journey, what `atDoor` says of `door` when it does not
 * walk, `{ refused, out }` when the wrapper refused it twice, `refused` naming the run, else
 * `{ record, out }`. `summarize(output)` gives the `counts` and `tail` the item's checks record.
 * `name` names the log and the journeys file.
 */
function proveItem(tree, config, label, diff, name, summarize, door) {
  const host = proving(config, label);
  if (!host) return undefined;
  const journeys = journeysOf(tree, diff ? diff.paths : [], host.globs);
  if (journeys.length === 0) return { record: null, out: [] };
  const files = `${journeys.length} journey file${journeys.length === 1 ? '' : 's'}`;
  const held = atDoor(tree, config, diff, files, door);
  if (held) return held;
  const base = path.join(stateDir(tree), `real-app-${name}-${lib.stamp()}`);
  const list = `${base}.txt`;
  fs.mkdirSync(path.dirname(list), { recursive: true });
  fs.writeFileSync(list, `${journeys.join('\n')}\n`);
  // A second run in the same second writes the same log, and its record reads only its own lines.
  fs.rmSync(`${base}.log`, { force: true });
  const env = { INFERNO_TREE: path.resolve(tree), INFERNO_JOURNEYS: list, INFERNO_SINCE: diff.from };
  const walk = () => readRun(config, lib.runShell, host.command, tree, `${base}.log`, { env });
  const first = walk();
  const { run, from, line } = first.line ? walk() : first;
  const named = `real_app.prove ${host.command}`;
  if (line) return { refused: named, out: [`NO VERDICT ${named} -> ${run.log}`, line] };
  const output = fs.readFileSync(run.log).subarray(from).toString('utf8');
  const record = { command: host.command, journeys, exit: run.code, seconds: run.seconds, ...summarize(output), log: run.log };
  const out = run.code === 0
    ? [`PASS ${run.seconds}s ${named} over ${files}`]
    : [`FAIL ${run.seconds}s ${named} -> ${run.log}`, ...output.split('\n').filter(Boolean).slice(-5)];
  return { record, out };
}

/** The journeys a refusal names before it counts the rest. */
const SHOWN = 5;
const sameList = (left, right) => left.length === right.length && left.every((entry, index) => entry === right[index]);

/** Whether `owned`, ownership entries, hold a journey HEAD has. */
function ownsJourney(tree, host, owned) {
  return lib.gitLines(tree, ['-c', 'core.quotePath=false', 'ls-tree', '-r', '--name-only', 'HEAD'])
    .some((entry) => lib.matchesAny(entry, host.globs) && lib.ownedBy(entry, owned, tree));
}

/**
 * Whether an item owes the real-app prove before it lands: the host sets the key, and `proof`'s diff
 * changed a journey the tree holds or the item owns one, `owned()` being its files as its review reads them.
 */
function provesItem(tree, config, proof, owned) {
  const host = proving(config);
  if (!host) return false;
  return journeysOf(tree, (proof && proof.diff && proof.diff.paths) || [], host.globs).length > 0 || ownsJourney(tree, host, owned());
}

/**
 * Why `proof` does not hold the run of the journeys the host proves now, or null when it does or
 * no run is owed. `proof` is the item's proof file, read; with none, `owned()`, the item's
 * files, decides: an item owning a journey the tree holds may have changed it, and only
 * verify-item reads its diff.
 */
function owedProof(tree, config, proof, file, owned) {
  const host = proving(config);
  if (!host) return null;
  if (!proof) {
    return ownsJourney(tree, host, owned())
      ? 'no proof is on record, and the item owns journeys under real_app.paths that real_app.prove runs before its clean record' : null;
  }
  const journeys = journeysOf(tree, (proof.diff && proof.diff.paths) || [], host.globs);
  if (journeys.length === 0) return null;
  const run = proof.real_app;
  const named = `${journeys.slice(0, SHOWN).join(', ')}${journeys.length > SHOWN ? ` and ${journeys.length - SHOWN} more` : ''}`;
  if (run === undefined || run === null) return `its proof ${file} holds no run of real_app.prove over ${named}`;
  if (run.command !== host.command || !Array.isArray(run.journeys) || !sameList(run.journeys, journeys)) {
    return `its proof ${file} ran real_app.prove as another command or over other journeys than its diff changes now`;
  }
  return null;
}

module.exports = { journeysOf, owedProof, proveItem, provesItem, proving };
