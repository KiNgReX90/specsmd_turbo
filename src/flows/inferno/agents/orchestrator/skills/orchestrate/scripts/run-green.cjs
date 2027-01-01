'use strict';

/**
 * What a reviewer need not run: the commands of `verification.integrate` that are proven on the very
 * commit it reads, each with the log of the run that proved it.
 *
 * A reviewer runs one narrow test on a doubt, and on a host whose tests run on shared machines each
 * such run waits for one, behind the suites that prove the same test. So every review dispatch prints
 * `  green <command> <log>` for each command integrate would run for its range whose proof holds, and
 * the reviewer reads the test in that log. The proof is the one integrate and the gate go by
 * (`commandProof`), looked up under the config file the call selected and for the commit the range
 * ends at, as committed: that is what the reviewer's copy holds, whatever a sibling writes in the
 * intent tree meanwhile. A proof that names no log, as the released flow wrote one, or whose log is
 * gone, prints no line, since there is nothing to read.
 *
 * A green that came on a rerun, with the cause of the red before it on record (run-gate-rerun.cjs),
 * prints a `rerun` line below its own with that red's log and cause: the same code was red once, so
 * the green alone settles no doubt about it.
 *
 * A review runs beside integrate, so a suite may pass after the dispatch was printed. While a command
 * of the range has no green line the dispatch names the call that prints the lines as they stand by
 * then, `run.cjs review --green`. It names the reviewer's copy, since a dispatch names the intent tree
 * in its `write` line alone, and the call finds the tree by the copy's note. The call is a read: it
 * folds nothing, puts no mutant back, notes no print and is no owner of the tree, since it runs
 * beside a live record or integrate.
 */

const fs = require('fs');

const lib = require('./run-lib.cjs');
const proofs = require('./run-proofs.cjs');
const slot = require('./run-slot.cjs');
const jobs = require('./run-jobs.cjs');
const { configFile } = require('./run-config-gates.cjs');
const { readCommit } = require('./run-tree-read.cjs');
const { greenCall } = require('./run-call.cjs');
const { redNow } = require('./run-red-range.cjs');
const { copiedTree } = require('./run-review-copy.cjs');

/** The integrate commands whose scope holds a path of `changed`, as integrate picks them, or every one without `changed`. */
function reached(config, changed) {
  const { integrate, finalize_scopes: scopes } = config.verification || {};
  return (Array.isArray(integrate) ? integrate : []).filter((command) => !changed || !(scopes || {})[command] ||
    changed.some((file) => lib.matchesAny(file, scopes[command])));
}

/** The proof of `command` in `reading` as a dispatch prints it: `{ command, log }`, and the red a rerun was green after. */
function held(tree, config, command, reading) {
  // Required here, not at the top: run-gate-rerun loads run-intents, which loads run-review, which loads this file.
  const { rerunOn } = require('./run-gate-rerun.cjs');
  const proof = proofs.commandProof(tree, config, configFile(config), command, undefined, reading);
  const record = proofs.readProof(proof);
  if (!record || !record.log || !fs.existsSync(record.log)) return [];
  const red = rerunOn(proof);
  return [{ command, log: record.log, ...(red ? { rerun: { log: red.log, by: red.by, cause: red.cause } } : {}) }];
}

/**
 * What is green of the commands the ranges from `starts` to the commit `end` reach, or of every one
 * without a start: `green`, an entry each, their `lines`, and `open`, whether one has none. `seen` is one
 * Map for one print: the commit is read once and each command held to it once, for every item and lens in it.
 */
function greenOn(tree, config, starts, end = 'HEAD', seen = new Map()) {
  const changed = starts.flatMap((from) => lib.gitLines(tree, ['diff', '--name-only', '--no-renames', from, end], { tolerate: true }));
  const commands = reached(config, starts.length > 0 ? changed : null);
  if (commands.length === 0) return { green: [], lines: [], open: false };
  // By the commit and not by its name: HEAD may move while a print of several items is made.
  const at = lib.git(tree, ['rev-parse', end]);
  if (!seen.has(at)) seen.set(at, { reading: readCommit(tree, at, config), of: new Map() });
  const { reading, of } = seen.get(at);
  for (const command of commands) if (!of.has(command)) of.set(command, held(tree, config, command, reading));
  const green = commands.flatMap((command) => of.get(command));
  const lines = green.flatMap(({ command, log, rerun }) => [`  green ${command} ${log}`,
    ...(rerun ? [`  rerun ${command}: red on the same code in ${rerun.log}, cause by ${rerun.by}: ${JSON.stringify(rerun.cause)}`] : [])]);
  return { green, lines, open: green.length < commands.length };
}

/**
 * What the dispatch of the range from `from` to HEAD carries, for the reviewer of item `id` or of the intent in `copy`: `green` for
 * its payload, and its `lines`. `seen` is greenOn's, for a print of more than one dispatch.
 */
function greenLines(tree, config, from, copy, id = null, seen = new Map()) {
  const { green, lines, open } = greenOn(tree, config, [from], 'HEAD', seen);
  return { green, lines: [...lines, ...(open ? [`  before you run a test: ${greenCall(copy || tree, id)} prints the green lines as they stand by then`] : [])] };
}

/** The full ranges the open dispatch of the item, or of the intent review, was printed for, oldest first; none when nobody noted one. */
function printedRanges(tree, options) {
  if (!options.item) {
    const intent = require('./run-intent-owed.cjs').intentFor(tree, options);
    const sent = jobs.readJson(slot.reviewDispatchPath(tree));
    return sent && sent.intent === intent && Array.isArray(sent.ranges) ? sent.ranges : [];
  }
  const { intents } = lib.readLedger(tree);
  const intent = options.intent ? lib.findIntent({ intents }, options.intent) : intents.find((entry) => entry.items.some((item) => item.id === options.item));
  if (!intent || !intent.items.some((item) => item.id === options.item)) {
    throw new lib.RunError(`work item not found in the live ledger: ${options.item}`, 'ITEM_NOT_FOUND');
  }
  return require('./run-review-quality.cjs').notedRanges(tree, intent.id, options.item);
}

/**
 * `run.cjs review [--item <id>] --green`: the green lines of the open dispatch as they stand now, on
 * the commit its newest print ends at, which is where the reviewer's copy stands. With no dispatch on
 * record, those of every integrate command on HEAD. A command red there gets a `red` line with its log, for an
 * intent planned under the new rules (run-red-range.cjs): its reader waits for no green.
 */
function greenNow(options) {
  if (['reviewer', 'quality_reviewer', 'breaker', 'rerun', 'detach', 'wait', 'job'].some((name) => options[name])) {
    throw new lib.RunError('--green prints what is proven and records nothing, so review takes it with --item, --intent, --tree and --config alone', 'BAD_ARGS', 1);
  }
  const tree = copiedTree(options.tree || lib.repoRoot(options.cwd));
  const ranges = printedRanges(tree, options).map(({ range }) => range.split('..'));
  const [, end] = ranges.at(-1) || [];
  const config = lib.readConfig(tree, options.config);
  const starts = ranges.filter(([, to]) => to === end).map(([from]) => from);
  const { green, lines } = greenOn(tree, config, starts, end);
  const red = redNow(tree, config, options, starts, end);
  return { exit: 0, whole: true, payload: { green, ...(red ? { red: red.red } : {}) }, out: [...lines, ...(red ? red.lines : [])] };
}

module.exports = { greenLines, greenNow, reached };
