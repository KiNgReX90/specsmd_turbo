'use strict';

/**
 * A red owed run stops the readers of the range it is red on. For an intent planned under the new rules (run-rules.cjs).
 *
 * The readers of an item and the integrate checks of the commit they read start in one message (run-review-beside.cjs). A
 * red there means a correction whatever the readers say, and what they write is then of a state nobody lands. So the red
 * integrate names first whose readers stop, `review --green` names the red, and the dispatch that takes it to the builder
 * lets the open print go: no record is owed for it, and no miss is counted, since nobody read that round to its end.
 *
 * A command is red on a range when integrate runs it for that range, its last run was red (run-gate-rerun.cjs holds the
 * newest, and a green takes the red away), and the range's end is what it was red on: by the hash of what it reads, or as a
 * commit under the one it ran on, which integrate folds the base into first. One green on the end itself is not red there.
 * A failure whose inputs another wrote while it ran is red on nothing anybody knows.
 *
 * It is the dispatch that lets the print go and not the red, since a run again with its cause may turn green on the same
 * code. Its signed record keeps the ranges it let go as `stopped`, under the commit of the review on record then, so the
 * next record ends them. Until then a review file of a stopped reader that comes in all the same is moved to the cache, and
 * one that does not say which range it read is refused once the next print is out, since nobody can tell whose it is.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const proofs = require('./run-proofs.cjs');
const { configFile } = require('./run-config-gates.cjs');
const { attemptsOf } = require('./run-sweep-item.cjs');
const { READ_KEY, bad, readDoc } = require('./run-review-file.cjs');
const { lensOf } = require('./run-review-lenses.cjs');
const { fullRange, noteDispatched, notedRanges } = require('./run-review-quality.cjs');
const { isNew } = require('./run-rules.cjs');
const { readCommit } = require('./run-tree-read.cjs');

const holds = (tree, commit, later) => lib.git(tree, ['merge-base', '--is-ancestor', commit, later], { tolerate: true }) !== null;

/** The intents under the new rules, none in a tree without a ledger, which integrates too. */
const intentsOf = (tree) => (fs.existsSync(lib.statePath(tree)) ? lib.readLedger(tree).intents.filter(isNew) : []);

/** The reds of the branch on the ranges from `starts` to the commit `end`, or on all of `end` without a start, each `{ command, log }`. */
function redsOn(tree, config, starts, end) {
  // Required here, not at the top: both load run-intents, which loads this file.
  const reds = require('./run-gate-rerun.cjs').redsOf(tree).filter((red) => !red.beside);
  if (reds.length === 0) return [];
  const { reached } = require('./run-green.cjs');
  const { finalize = [], integrate = [] } = config.verification || {};
  const changed = starts.flatMap((from) => lib.gitLines(tree, ['diff', '--name-only', '--no-renames', from, end], { tolerate: true }));
  const commands = reached(config, starts.length > 0 ? changed : null);
  // The browser step has the command its landing chose, which stands in neither list.
  const runs = ({ command }) => commands.includes(command) || ![...finalize, ...integrate].includes(command);
  const at = lib.git(tree, ['rev-parse', end]);
  const reading = readCommit(tree, at, config);
  return reds.filter(runs).filter((red) => {
    const proof = proofs.commandProof(tree, config, configFile(config), red.command, undefined, reading);
    return !proofs.readProof(proof) && (red.hash === proof.hash || Boolean(red.head && holds(tree, at, red.head)));
  }).map(({ command, log }) => ({ command, log }));
}

/** The reds on the newest print of the item that no record holds, none without one. */
function redsOnPrint(tree, config, intentId, itemId) {
  const ranges = notedRanges(tree, intentId, itemId).map(({ range }) => range.split('..'));
  if (ranges.length === 0) return [];
  const [, end] = ranges.at(-1);
  return redsOn(tree, config, ranges.filter(([, to]) => to === end).map(([from]) => from), end);
}

/** The lines a red integrate that lands nothing opens with: whose readers stop over `failed`, the commands it was red on. */
function stopLines(tree, config, failed) {
  const { dispatchLine } = require('./run-review-ladder.cjs');
  return intentsOf(tree).flatMap((intent) => intent.items.flatMap((item) => {
    const reds = redsOnPrint(tree, config, intent.id, item.id).map(({ command }) => command).filter((command) => failed.includes(command));
    if (reds.length === 0) return [];
    return [`stop the readers of ${item.id}, unless this red is another item's: ${reds.join(', ')} ${reds.length > 1 ? 'are' : 'is'} red on the commit they read. ` +
      `Record nothing they wrote, and it is no miss. Send this red to its warm builder ${dispatchLine(tree, intent.id, item, config)}, and review it again once the correction is committed`];
  }));
}

/** What a builder dispatch of `items` lets go: `has(id)` for each whose open print is red, `keeps` for its record, and `letGo()`, which drops those prints and says so. */
function stoppedBy(tree, intent, items, config) {
  const red = new Map();
  const has = (id) => {
    if (!red.has(id)) red.set(id, isNew(intent) && redsOnPrint(tree, config, intent.id, id).length > 0);
    return red.get(id);
  };
  const kept = (id) => ({ ranges: notedRanges(tree, intent.id, id).map(({ range }) => range), at: intent.items.find((item) => item.id === id).review_commit || null });
  return {
    has,
    get keeps() {
      const stopped = items.filter(has);
      return stopped.length > 0 ? { stopped: Object.fromEntries(stopped.map((id) => [id, kept(id)])) } : {};
    },
    letGo: () => items.filter(has).map((id) => {
      noteDispatched(tree, intent.id, id, null, [], {});
      return `the open review of ${id} is let go: a red stopped its readers, nothing they write is recorded, and it is no miss`;
    }),
  };
}

/** The ranges whose readers a red stopped since the last record of the item. */
function stoppedRanges(tree, { intent, item }) {
  if (!isNew(intent)) return [];
  return attemptsOf(tree, intent.id, item.id).map((record) => (record.stopped || {})[item.id])
    .filter((stop) => stop && stop.at === (item.review_commit || null)).flatMap(({ ranges }) => ranges);
}

const STOPPED = 'a reader that a red stopped wrote it, so nobody reads it';

/** Move `file`, what a stopped reader wrote, or what else nobody records as `why` says, to the cache under `name`, and say so of it as `shown`. */
function keepStopped(tree, intent, file, name, shown = file, why = STOPPED) {
  const dir = path.join(lib.cacheDir(tree), 'stopped-reviews', intent.id);
  fs.mkdirSync(dir, { recursive: true });
  const stem = `${name}-${lib.stamp()}`;
  let kept = path.join(dir, `${stem}.yaml`);
  for (let more = 2; fs.existsSync(kept); more += 1) kept = path.join(dir, `${stem}-${more}.yaml`);
  fs.copyFileSync(file, kept);
  fs.rmSync(file);
  return `set aside ${shown}: ${why}. It is kept at ${kept}`;
}

/** Move the review file `rel` to the cache, put back what the last record wrote there, and say so. */
function moveAside(tree, rel, { intent, item }, why) {
  const said = keepStopped(tree, intent, path.join(tree, rel), `${item.id}-${lensOf(rel)}`, rel, why);
  lib.git(tree, ['reset', '-q', '--', rel], { tolerate: true });
  lib.git(tree, ['checkout', '-q', 'HEAD', '--', rel], { tolerate: true });
  return said;
}

/** The `read` line of a review file, undefined without one, and null where the file does not read, which its record refuses. */
function rangeRead(tree, rel) {
  try {
    return (readDoc(tree, rel) || {})[READ_KEY];
  } catch (error) {
    if (error instanceof lib.RunError) return null;
    throw error;
  }
}

/** Take the files stopped readers wrote, of `files` by lens, out of the way of this review, each a line. One that may be theirs is refused. */
function setAside(tree, context, files) {
  const stopped = stoppedRanges(tree, context);
  if (stopped.length === 0) return [];
  const printed = notedRanges(tree, context.intent.id, context.item.id);
  const pending = (rel) => fs.existsSync(path.join(tree, rel)) && lib.gitLines(tree, ['status', '--porcelain', '--', rel]).length > 0;
  return Object.entries(files).filter(([, rel]) => pending(rel)).flatMap(([lens, rel]) => {
    const prints = printed.filter((one) => one.lens === lens);
    if (prints.length === 0) return [moveAside(tree, rel, context)];
    const named = rangeRead(tree, rel);
    if (named === undefined) {
      throw bad(rel, `it has no ${READ_KEY} line, and a reader that a red stopped may have written it: its dispatch printed ${prints.at(-1).printed}, so its reviewer names that range under ${READ_KEY}`);
    }
    const range = typeof named === 'string' ? fullRange(tree, named) : null;
    return stopped.includes(range) && !prints.some((one) => one.range === range) ? [moveAside(tree, rel, context)] : [];
  });
}

/** The reds of `review --green` on the open dispatch whose ranges run from `starts` to `end`: for its payload, and their lines. Null for an old intent. */
function redNow(tree, config, options, starts, end = 'HEAD') {
  const intents = intentsOf(tree);
  if (intents.length === 0) return null;
  const id = options.intent || (options.item ? null : require('./run-intent-owed.cjs').intentFor(tree, options));
  if (!intents.some((intent) => (id ? intent.id === id : intent.items.some((item) => item.id === options.item)))) return null;
  const red = redsOn(tree, config, starts, end);
  return { red, lines: red.map(({ command, log }) => `  red ${command} ${log}`) };
}

module.exports = { keepStopped, moveAside, redNow, setAside, stopLines, stoppedBy, stoppedRanges };
