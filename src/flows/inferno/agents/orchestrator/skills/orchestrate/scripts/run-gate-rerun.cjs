'use strict';

/**
 * A command red in one integrate or gate and run again by the next one on the same code. The second
 * step used to be a new run nothing tied to the red one, and why it ran lived only in what the agent
 * that ran it reported; the red run's log went with the branch's cache folder at ship.
 *
 * Every integrate and gate whose commands reached a verdict writes it into the branch's cache folder
 * (`gate-verdict.json`), one verdict for both, since a command both lists hold has one proof: the
 * code tree hash taken past the fold, and each red command with its log and the hash of the inputs it
 * was red on, its own scope as its proof is keyed. A step killed mid-run, refused before a command
 * ran, given no verdict by the host's wrapper (run-check-refused.cjs) or whose code moved while it
 * ran writes none, so the verdict before it stands; a red lane has its own accept
 * (run-lanes-intermittent.cjs). The next step is a rerun when a command it runs is red there on what
 * it reads now: a fix, or a fold that brought it a change, the host's config among them when its
 * scope names it, makes the command's run a new one. A red from before reds held their inputs is
 * read by the code tree hash.
 *
 * A rerun takes `--cause "<why>" --by <who>`; any other step refuses them, and the cap a lane accept
 * has refuses them once the base holds two of the command since a commit named its fix. Without
 * them it runs and says what its green loses. A red rerun keeps the reds that stood, adding its own,
 * so the step after it is a rerun again. A green one clears the reds of the commands it ran and keeps
 * every other: a red only integrate runs outlives a green gate. It writes its cause beside the proof
 * each red command's green minted (`<proof>.rerun`), bound to that proof and the branch: it lives as
 * long as that green, which a commit outside a scoped command's scope keeps and one inside it
 * replaces. Every step that ends green shows the causes that stand, and ship reads them from there,
 * never from the operator's words at ship time. The record ends once the merge commit that carries
 * its line is written, so no later branch of the same name that reads the same green ships it twice.
 *
 * No reader of the flow takes a test name from a log, so the command stands in for the tests its
 * red log names, under its name (run-lanes-intermittent.cjs `commandName`): the rest after the
 * session's match, or the command with the tree's path as `{tree}`, so a wrapper that takes the tree
 * as an argument spells one check once. The record keeps that name, which the cap counts at the gate
 * and at ship and `Fixes-intermittent: <name>` lifts; its file stays beside the proof of the command
 * as written. Ship writes one line per cause
 * and first copies the red log, that one file, to `<cache>/rerun-evidence/`, which no branch cleanup
 * owns; the line names the copy relative to the cache, so the base's history holds no machine path.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { homeDir, homeOf } = require('./run-state-dir.cjs');
const jobs = require('./run-jobs.cjs');
const proofs = require('./run-proofs.cjs');
const slot = require('./run-slot.cjs');
const { readTree } = require('./run-tree-read.cjs');
const { atomicWrite } = require('./state-store.cjs');
const { resolveBase } = require('./run-intents.cjs');
const { commandName, repeats, rerunLine } = require('./run-lanes-intermittent.cjs');
const { gateCauseCall, gateStartCall, integrateAgainCall, integrateCauseCall } = require('./run-call.cjs');

const { RunError } = lib;
const VERDICT = 'gate-verdict.json';
const PENDING = 'gate-cause.json';
const RECORD = '.rerun';
const EVIDENCE = 'rerun-evidence';
const NOT_KEPT = 'not kept: gone before ship';
const GATE_USAGE = 'usage: node run.cjs gate [--detach] [--supersede] --cause "<why>" --by <who> [--tree <dir>] [--config <file>]: ' +
  'both filled, on a gate run again on the code a finalize command was red on; never with --wait, --lane, --lanes-only or --test, ' +
  'since the cap counts the command by its name';
const INTEGRATE_USAGE = 'usage: node run.cjs integrate [--detach] [--item <id> | --items <a,b>] [--since <ref>] --cause "<why>" --by <who> [--tree <dir>] [--config <file>]: ' +
  'both filled, on an integrate run again on the code a command of it was red on; never with --wait or --test, since the cap counts the command by its name';

/** What each step that takes a cause says of itself: `ids` and `since` are the landing an integrate was called for. */
const STEPS = {
  gate: {
    usage: GATE_USAGE,
    none: (tree) => `no finalize command was red on the last gate of ${lib.currentBranch(tree)} on this code, so there is no cause to record: ` +
      `run the gate without --cause, ${gateStartCall(tree)}`,
    again: 'run the gate again with its cause',
    red: (tree) => `if this red is not this branch's work, gate the same code again with its cause: ${gateCauseCall(tree)}`,
  },
  integrate: {
    usage: INTEGRATE_USAGE,
    none: (tree, { ids, since }) => `no integrate command was red on this code of ${lib.currentBranch(tree)}, so there is no cause to record: ` +
      `run integrate without --cause, ${integrateAgainCall(tree, ids, since)}`,
    again: 'run integrate again with its cause',
    red: (tree, { ids, since }) => `if this red is not this branch's work, integrate the same code again with its cause: ${integrateCauseCall(tree, ids, since)}`,
  },
};

const filled = (text) => typeof text === 'string' && text.trim().length > 0;
const branchFile = (tree, name) => path.join(homeDir(tree), name);
const save = (file, value) => atomicWrite(file, `${JSON.stringify(value)}\n`);

/** Refuse a cause on any step but integrate and the gate, and theirs without its signer or beside a call that runs no command of the step. */
function causeUsage(command, options) {
  if (!Object.hasOwn(STEPS, command)) {
    // An oracle ask for a cause is another thing by the same word (run-oracle-route.cjs refuses it where no cause is owed).
    if (options.cause === undefined || (command === 'dispatch-log' && options.tier === 'oracle')) return;
    throw new RunError(`${command} takes no --cause: only integrate or a gate run again on the code a command of it was red on records one`, 'BAD_ARGS', 1);
  }
  if (options.cause === undefined && options.by === undefined) return;
  if (filled(options.cause) && filled(options.by) && !options.wait && !options.lane && !options.lanes_only && !options.tests) return;
  throw new RunError(STEPS[command].usage, 'BAD_ARGS', 1);
}

/** Every red of this branch's verdict: each the newest run of its command, of whatever code. */
function redsOf(tree) {
  const last = jobs.readJson(branchFile(tree, VERDICT));
  return last && Array.isArray(last.reds) ? last.reds : [];
}

/** The reds of this branch's verdict whose command reads in `reading` what it was red on; one that holds no inputs, on the code `hash` names. */
function redOn(tree, config, selected, hash, reading = readTree(tree, config)) {
  const last = jobs.readJson(branchFile(tree, VERDICT));
  const reads = (command) => proofs.commandProof(tree, config, selected, command, undefined, reading).hash;
  return redsOf(tree).filter((red) => (red.hash ? red.hash === reads(red.command) : last.hash === hash));
}

/** The gate as a step: it runs every finalize command. */
const gateStep = (config) => ({ name: 'gate', commands: config.verification.finalize });

/**
 * Past the fold and before any command runs: whether this step, the gate or integrate as `step`
 * (`name`, the `commands` it runs, and an integrate's landing) runs a standing red again, with the
 * cause it records or the line that says it records none. A cause on a step that is no rerun is
 * refused, and so is one the base holds the limit for, since its run would be wasted. The `reading`
 * of the tree the commands run in rides along, so `settle` asks what stood on this code whatever was written meanwhile.
 */
function rerunOf(tree, config, options, hash, step = gateStep(config), reading = readTree(tree, config)) {
  const { none, again } = STEPS[step.name];
  const reds = redOn(tree, config, options.config, hash, reading).filter((red) => step.commands.includes(red.command));
  if (reds.length === 0 && options.cause !== undefined) throw new RunError(none(tree, step), 'NO_RERUN');
  if (reds.length === 0) return { step, reading, out: [] };
  const commands = reds.map((red) => red.command);
  if (options.cause === undefined) {
    return { step, reading, out: [`no --cause on a rerun of the red ${commands.join(', ')} on unchanged code: its green records no cause, and ship writes no exception line`] };
  }
  const cause = options.cause.trim();
  const by = options.by.trim();
  const name = (command) => commandName(config, command, tree);
  const earlier = repeats(tree, resolveBase(config, null, tree), commands.map(name), again, name);
  const said = commands.map((command) => `rerun of the red ${command} on unchanged code, cause by ${by}: ${JSON.stringify(cause)}`);
  return { step, reading, reds, cause, by, out: [...said, ...earlier] };
}

/** A queued gate --detach leaves its cause, or none, for the start at the head, which a --wait makes. */
function pend(tree, options) {
  save(branchFile(tree, PENDING), { cause: options.cause, by: options.by });
}

/**
 * gate --detach: `rerunOf` on the code past its fold, with the cause a queued detach left when a
 * --wait starts it at the head; a refusal gives the merge slot ticket back, as a red cases check does.
 */
function detachRerun(tree, config, options) {
  const left = options.wait ? jobs.readJson(branchFile(tree, PENDING)) : null;
  try {
    return rerunOf(tree, config, { ...options, ...left }, lib.codeTreeHash(tree));
  } catch (error) {
    slot.release(tree);
    throw error;
  }
}

/** Where the rerun record of `command` sits: beside its proof as `reading` holds the tree, or as it stands. */
const recordFile = (tree, config, selected, command, reading) => `${proofs.commandProof(tree, config, selected, command, undefined, reading).file}${RECORD}`;

/** The rerun record beside `proof`, a command's as `commandProof` names it, or null: the red its green came after, with the cause given. */
const rerunOn = (proof) => jobs.readJson(`${proof.file}${RECORD}`);

/**
 * Each rerun record beside a proof that stands, of a finalize or an integrate command or of integrate's
 * browser step, whose command only its landing knows, in that order: the causes the greens hold. Only
 * the records from this tree's folder, where the red each ran again sits; a branch name alone is HEAD
 * in every detached tree.
 */
function heldReruns(tree, config, selected, reading) {
  const folder = homeDir(tree);
  const greens = path.join(lib.cacheDir(tree), 'green-commands');
  const names = fs.existsSync(greens) ? fs.readdirSync(greens).filter((name) => name.endsWith(RECORD)) : [];
  const { finalize = [], integrate = [] } = config.verification || {};
  const listed = [...finalize, ...integrate];
  const place = (record) => (listed.includes(record.command) ? listed.indexOf(record.command) : listed.length);
  return names.map((name) => ({ name, record: jobs.readJson(path.join(greens, name)) }))
    .filter(({ record }) => record && path.dirname(record.dir) === folder)
    .filter(({ name, record }) => path.basename(recordFile(tree, config, selected, record.command, reading)) === name)
    .map(({ record }) => record).sort((a, b) => place(a) - place(b));
}

/**
 * After the commands of the step `again` was read for: write the verdict it reached, a red one, on
 * the result or the results `failed` names, beside the other reds that stand, a green one without the
 * reds of its own commands, and for a green rerun with a cause its record beside each red command's
 * proof. Ship, which reads no rerun, settles as the gate. A result whose inputs moved is no red.
 * `head` is the commit an integrate ran on, which a red keeps, as it does whose inputs another wrote meanwhile (run-red-range.cjs).
 * Returns the lines that ride in the result and what a green result carries.
 */
function settle(tree, config, selected, again, { hash, dir, head, failed, green }) {
  const file = branchFile(tree, VERDICT);
  const { step = gateStep(config), reading } = again;
  const standing = (own) => redOn(tree, config, selected, hash, reading).filter((red) => !own.includes(red.command));
  const reds = [failed || []].flat().filter((entry) => !entry.moved);
  if (reds.length > 0) {
    const kept = standing(reds.map((entry) => entry.command));
    save(file, { hash, reds: [...kept, ...reds.map((entry) => ({ command: entry.command, dir, log: entry.log, hash: entry.hash, ...(head ? { head } : {}), ...(entry.beside ? { beside: true } : {}) }))] });
    // The early checks run in a tree of their own, so the wait in the intent tree prints their next call.
    return { notes: homeOf(tree) === tree ? [STEPS[step.name].red(tree, step)] : [], payload: {} };
  }
  if (!green) return { notes: [], payload: {} };
  const branch = lib.currentBranch(homeOf(tree));
  for (const red of again.reds || []) {
    save(recordFile(tree, config, selected, red.command, reading), {
      hash, branch, command: red.command, tests: [commandName(config, red.command, tree)], cause: again.cause, by: again.by, run: path.basename(red.dir), dir: red.dir, log: red.log, stamp: new Date().toISOString(),
    });
  }
  const kept = standing(step.commands);
  save(file, kept.length > 0 ? { hash, reds: kept } : { hash });
  const held = heldReruns(tree, config, selected, reading);
  return {
    notes: held.map((record) => `RERUN ${record.command}: red in ${record.run}, cause by ${record.by}: ${JSON.stringify(record.cause)}`),
    payload: held.length > 0 ? { rerun: held } : {},
  };
}

/** Copy one red log out of the branch's folder into the cache's evidence folder; returns its path relative to the cache, or why there is none. */
function keep(primary, branch, record, out) {
  if (!fs.existsSync(record.log)) {
    out.push(`the red log of ${record.command} was gone before ship, so its exception line keeps none: ${record.log}`);
    return NOT_KEPT;
  }
  // A branch name holds slashes: encoded it names one folder, and no two branches the same one.
  const folder = path.posix.join(`${encodeURIComponent(branch)}-${record.run}`, path.basename(record.log));
  const kept = path.posix.join(EVIDENCE, folder);
  const to = path.join(lib.cacheDir(primary), EVIDENCE, folder);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(record.log, to);
  out.push(`kept the red log of ${record.command} at ${to}`);
  return kept;
}

/**
 * Ship, before the merge commit is written and before any cleanup runs: the exception line of each
 * cause the shipped greens hold, every one refused first once the base holds its limit, then each
 * red log kept where the line names it. `spend` removes those records, and only them, once the merge
 * commit is written; a record something else already removed by then stops nothing, as the merge stands.
 */
function shipReruns(primary, base, tree, selected, out) {
  const config = lib.readConfig(tree, selected);
  const held = heldReruns(tree, config, selected);
  // Each under the name its gate recorded; a record from before names holds the command, named here.
  const name = (test) => commandName(config, test, tree);
  const names = held.map((record) => record.tests.map(name));
  for (const tests of names) repeats(primary, base, tests, 'ship again', name);
  const branch = lib.currentBranch(tree);
  const lines = held.map((record, at) => rerunLine({
    command: names[at][0], tests: names[at], cause: record.cause, by: record.by, run: record.run, log: keep(primary, branch, record, out),
  }));
  const files = held.map((record) => recordFile(tree, config, selected, record.command));
  return { lines, spend: () => files.forEach((file) => fs.rmSync(file, { force: true })) };
}

module.exports = { causeUsage, detachRerun, pend, redOn, redsOf, rerunOf, rerunOn, settle, shipReruns };
