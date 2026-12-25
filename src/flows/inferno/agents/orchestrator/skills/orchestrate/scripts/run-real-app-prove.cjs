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
 * The prove of a commit runs there in a tree of its own, beside what is being edited (run-prove-beside.cjs).
 *
 * verify-item runs the command last, not beside a red its builder clears first (`voidedBy`), and only
 * where a fold of the base would neither conflict with the item nor change it (run-prove-fold.cjs), so
 * no walk goes to a tree that cannot land. Under `--no-prove` it leaves the run out, and the item's first review goes out on that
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
 * `cheap` under --no-prove, `voided`, why the proof is red already (`voidedBy`), `base`, the branch a fold
 * comes from, and `verify`, the call that walks. `{ record, out }` holds a run kept: --no-prove keeps the run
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
  if (door.voided) return { out: [`SKIP real_app.prove: ${door.voided}, so this proof is red whatever the prove says`] };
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
 * `name` names the log and the journeys file, and `door.beside` the tree the item's commit is walked in
 * (run-prove-beside.cjs), this one without it.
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
  if (door.beside) door.beside.ready();
  const at = door.beside ? door.beside.dir : tree;
  const env = { INFERNO_TREE: path.resolve(at), INFERNO_JOURNEYS: list, INFERNO_SINCE: diff.from };
  const walk = () => readRun(config, lib.runShell, host.command, at, `${base}.log`, { env });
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

/** The paths a line names before it counts the rest. */
const SHOWN = 5;
const named = (files) => `${files.slice(0, SHOWN).join(', ')}${files.length > SHOWN ? ` and ${files.length - SHOWN} more` : ''}`;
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
 * Why a proof read from the signed dispatches `attributed` is red whatever the prove says, or null: a
 * path one of them claimed is in `outside`, which a grant clears before the next proof, one of
 * the `checks` failed, or `mutes`, the lines that switch a test off, holds one. A path no dispatch
 * claims, which no grant clears, stops nothing. A guard, which runs a new test on a machine that can,
 * is no red at all (run-test-changes.cjs).
 *
 * This one predicate says which red stops the item: the proof keeps the answer as `void`, and
 * the clean record and the landing refuse on it and pass the other kind by name (run-prove-owed.cjs).
 */
function voidedBy(attributed, outside, checks, mutes) {
  const beyond = outside.filter((file) => attributed.some((entry) => entry.changed.includes(file)));
  if (beyond.length > 0) return `${named(beyond)} ${beyond.length > 1 ? 'lie' : 'lies'} outside the item's dispatch`;
  const red = checks.filter((check) => check.code !== 0);
  // A check the host adds for a path (item_checks) names the items it ran for.
  if (red.length > 0) return `the check of ${[...new Set(red.flatMap((check) => check.items || [check.item]))].join(', ')} failed`;
  return mutes.length > 0 ? `a test is switched off at ${named(mutes.map(({ file, line }) => `${file}:${line}`))}` : null;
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
  if (run === undefined || run === null) return `its proof ${file} holds no run of real_app.prove over ${named(journeys)}`;
  if (run.command !== host.command || !Array.isArray(run.journeys) || !sameList(run.journeys, journeys)) {
    return `its proof ${file} ran real_app.prove as another command or over other journeys than its diff changes now`;
  }
  return null;
}

module.exports = { journeysOf, owedProof, proveItem, provesItem, proving, voidedBy };
