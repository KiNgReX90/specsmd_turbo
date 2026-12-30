'use strict';

/**
 * `verification.ship_runs`: the paths whose fold ship answers itself. Ship folds the base in and
 * reads `green` on the folded tree, and a finalize command with no scope reads every path, so a
 * base that moved by one page of a knowledge base cost the branch a whole gate round. When all that
 * fold brought in lies under the key's globs, ship runs each finalize command it left without a proof,
 * in the tree and before the merge, as the gate runs one: through `runCommand`, in the host's session,
 * with the one retry of a refused run. A green one mints its proof, and ship reads `green` again.
 * A ledger path that no scope of the config names, such as another intent's claim, is in no proof, so
 * beside those paths it counts for nothing. The tree is marked while the commands run (run-busy.cjs).
 *
 * The close of the intent itself is answered the same way. It comes after the gate and changes the ledgers and the folders of
 * intents alone, so a command whose scope names one of those had its proof on a ledger that was still open, and every ship of such
 * a host ended owing a gate for that one command. A command with a proof on an earlier commit of the branch runs here on the
 * closed tree when every commit since changed only those paths, whoever wrote them, unless it was red on just what it reads now.
 * A merge is never such a commit, since the ledger paths it brought in are another intent's.
 *
 * No command reads less for it: the same commands run on the same tree, at the ship in place of
 * the gate. So everything else stays the gate's, and ship then runs nothing and ends as it does
 * without the key: a fold that brought in any other path, or nothing since an earlier ship folded; a
 * review, evidence or a lane the fold or the close leaves owed, and behind a close any lane that is red or never
 * walked; a command that had no proof before the fold nor before the close, or that a gate or an earlier ship was
 * red on; and, with the merge slot on, a branch behind another.
 *
 * A red or a refused command merges nothing. A red writes the verdict a gate's red writes
 * (run-gate-rerun.cjs), so the gate after it is a rerun and asks for its cause. The commands take
 * time the base can move in, so ship merges only a base the tree still holds.
 */

const path = require('path');

const lib = require('./run-lib.cjs');
const busy = require('./run-busy.cjs');
const { stateDir } = require('./run-state-dir.cjs');
const proofs = require('./run-proofs.cjs');
const { changedPaths, describe, green, mergeBase } = require('./run-gate.cjs');
const { redOn, settle } = require('./run-gate-rerun.cjs');
const { mergeSlot, shipRuns } = require('./run-config-gates.cjs');
const { configuredLanes } = require('./run-lane-config.cjs');
const { unwalked } = require('./run-lanes.cjs');
const { checkRounds } = require('./run-check-session.cjs');
const { MAX_LINES, noVerdictOut } = require('./run-check-refused.cjs');
const { gateStartCall } = require('./run-call.cjs');
const { readBy, readCommit, takes } = require('./run-tree-read.cjs');
const slot = require('./run-slot.cjs');

/** What close-intent and archive-intent write: the two ledgers and the folders of intents. */
const CLOSES = [`${lib.SPECS_DIR}/state.yaml`, `${lib.SPECS_DIR}/archive/**`, `${lib.SPECS_DIR}/intents/**`];
// Without rename detection a move names both its paths, and -z gives each as it is on disk.
const between = (tree, from, to) => lib.git(tree, ['diff', '--name-only', '--no-renames', '-z', from, to]).split('\0').filter(Boolean);

/** The branch's own commits since `base` along its first parents, newest first, each as its hash and those of its parents. */
const ownCommits = (tree, base) => lib.gitLines(tree, ['rev-list', '--first-parent', '--parents', 'HEAD', '--not', mergeBase(tree, base)], { tolerate: true })
  .map((line) => line.split(' '));

/**
 * Those of `commands`, none proven at HEAD, that the close moved, with the files it changed: each has a proof on an earlier commit
 * of this branch, every commit since changed nothing but what a close writes, and none was red on what it reads now. A close
 * committed in steps may have moved each at another one, so the walk goes on until every command is found or a commit is no close's.
 */
function closedOver(base, tree, config, selected, commands) {
  const closed = { commands: [], files: [] };
  const reds = redOn(tree, config, selected, lib.codeTreeHash(tree)).map((red) => red.command);
  let asked = commands.filter((command) => !reds.includes(command));
  const own = ownCommits(tree, base);
  // The oldest one's parent is the base's, whose proofs no gate of this branch earned.
  for (let at = 0; asked.length > 0 && at < own.length - 1; at += 1) {
    const [commit, earlier, merged] = own[at];
    if (!earlier || merged || !between(tree, earlier, commit).every((file) => lib.matchesAny(file, CLOSES))) break;
    const reading = readCommit(tree, earlier, config);
    const moved = asked.filter((command) => proofs.readProof(proofs.commandProof(tree, config, selected, command, undefined, reading)));
    if (moved.length > 0) Object.assign(closed, { commands: [...closed.commands, ...moved], files: between(tree, earlier, 'HEAD') });
    asked = asked.filter((command) => !moved.includes(command));
  }
  return closed;
}

/**
 * The tree right before ship's fold: its commit, the finalize commands proven on it and those the close moved, or null without the key.
 * A record running then is waited for here, since one refused after the fold would leave the next ship nothing to answer.
 */
function beforeFold(base, tree, selected) {
  const config = lib.readConfig(tree, selected);
  if (shipRuns(config).length === 0) return null;
  busy.refuseRacing(tree);
  const commands = config.verification.finalize || [];
  const proven = commands.filter((command) => proofs.readProof(proofs.commandProof(tree, config, selected, command)));
  const closed = closedOver(base, tree, config, selected, commands.filter((command) => !proven.includes(command)));
  return { head: lib.git(tree, ['rev-parse', 'HEAD']), proven, closed };
}

/** True when the fold brought in no path a check reads but those under the key, and each command without a proof lost it to one of them, or to the close. */
function answers(config, before, folded, missing) {
  const [read, named] = [readBy(config), (file) => lib.matchesAny(file, shipRuns(config))];
  return folded.every((file) => named(file) || !read(file)) &&
    missing.every((command) => before.closed.commands.includes(command) || (folded.some(named) && before.proven.includes(command)));
}

/**
 * The lane the branch touched whose proof reads a path of `moved`, what the fold or the close changed: a gate starts it again,
 * and `green` reads no lane but smoke. A lane's proof takes a ledger path only by a glob that names it there (run-tree-read.cjs).
 */
function voidedLane(tree, config, base, moved) {
  const own = changedPaths(tree, mergeBase(tree, base));
  return configuredLanes(config)
    .find((lane) => own.some((file) => lib.matchesAny(file, lane.scope)) && moved.some((file) => takes(lane.scope, file)));
}

/** True when the base, here or on origin, holds a commit the tree does not. */
function baseMoved(tree, base) {
  lib.git(tree, ['fetch', '--quiet', 'origin', base], { tolerate: true });
  return [base, `origin/${base}`].filter((ref) => lib.git(tree, ['rev-parse', '--verify', '--quiet', ref], { tolerate: true }))
    .some((ref) => lib.git(tree, ['merge-base', '--is-ancestor', ref, 'HEAD'], { tolerate: true }) === null);
}

/**
 * Run `commands` in the tree up to the first red; returns their results, the lines to print and whether each has a
 * green verdict. `room` is how many lines ship has left for an answer on refused ones.
 */
function runMoved(tree, config, selected, commands, room) {
  const hash = lib.codeTreeHash(tree);
  const dir = path.join(stateDir(tree), `ship-${lib.stamp()}`);
  const checked = checkRounds(tree, config, dir, (check) => {
    const ran = [];
    for (const [index, command] of commands.entries()) {
      ran.push(check(index, (shell) => proofs.runCommand(tree, config, selected, command, path.join(dir, `${index}.log`), false, shell)));
      if (ran[index].result === 'fail') break;
    }
    return ran;
  });
  const results = checked.value;
  const failed = results.find((entry) => entry.result === 'fail');
  const lines = [...describe(results), ...checked.notes];
  if (failed) lines.push(...settle(tree, config, selected, {}, { hash, dir, failed, green: false }).notes);
  const refused = failed ? [] : checked.refused.map((entry) => entry.line);
  return {
    results, passed: !failed && checked.refused.length === 0,
    lines: refused.length > 0 ? noVerdictOut(lines, 'finalize', refused, results.length, gateStartCall(tree), room) : lines,
  };
}

/**
 * What ship reads as its green after the fold: `proof`, green as it stands or read again once the
 * commands ran, `lines`, what ran or why nothing did, and `results`. `asked` is what ship asked
 * green, `before` what `beforeFold` returned, and `above` how many lines ship prints over these.
 */
function answerFold(base, asked, before, above = 0) {
  const { tree, config: selected } = asked;
  const proof = green(asked);
  const asBefore = { proof, lines: [], results: [] };
  if (proof.exit === 0 || !before || proof.payload.owed.length > 0) return asBefore;
  const config = lib.readConfig(tree, selected);
  const { missing } = proof.payload;
  const folded = between(tree, before.head, 'HEAD');
  if (!answers(config, before, folded, missing)) return asBefore;
  const byClose = missing.filter((command) => before.closed.commands.includes(command));
  for (const [by, files] of [['fold', folded], ['close', byClose.length > 0 ? before.closed.files : []]]) {
    const lane = voidedLane(tree, config, base, files);
    if (lane) return { ...asBefore, lines: [`the ${by} changed what the ${lane.name} lane reads, so ship ran nothing`] };
  }
  // `green` reads no lane but smoke, and the command the close left without a proof is what sent such a ship to the gate, which walks them.
  const red = byClose.length > 0 && unwalked(tree, config, selected, changedPaths(tree, mergeBase(tree, base)));
  if (red) return { ...asBefore, lines: [`the ${red.name} lane has no green or accepted run for this tree, so ship ran nothing`] };
  const turn = mergeSlot(config) ? slot.take(tree, { intent: asked.intent }) : { head: true, out: [] };
  if (!turn.head) return { ...asBefore, lines: [...turn.out, `queued behind ${turn.ahead[0]} (${turn.ahead.length} ahead), so ship ran nothing`] };

  // Marked while they run, so no mutate and no record plants a mistake under them.
  let ran;
  try {
    busy.begin(tree, 'ship');
    // Below them ship prints what `green` said, whose last line is the gate to run, and above them one line on why they ran.
    ran = runMoved(tree, config, selected, missing, MAX_LINES - above - turn.out.length - 1 - proof.out.length);
  } finally {
    busy.end(tree, 'ship');
  }
  const { results, lines, passed } = ran;
  const why = [
    ...(byClose.length > 0 ? [`the close changed the ledger after the gate, and ${byClose.join(', ')} read${byClose.length > 1 ? '' : 's'} it`] : []),
    ...(byClose.length < missing.length ? [`the fold of ${base} brought in no path a check reads but those of verification.ship_runs`] : []),
  ];
  const said = [...turn.out, `${why.join(', and ')}, so ship ran what that left without a proof:`, ...lines];
  if (!passed) {
    // As a red gate --wait gives its ticket up: the next step is a fix or a gate, which takes one again.
    slot.release(tree);
    return { proof, lines: said, results };
  }
  if (baseMoved(tree, base)) {
    const out = [`${base} moved while ship ran them, so nothing is merged: run ship again`];
    return { proof: { exit: 3, payload: { ...proof.payload, missing: [] }, out }, lines: said, results };
  }
  return { proof: green(asked), lines: said, results };
}

module.exports = { answerFold, beforeFold };
