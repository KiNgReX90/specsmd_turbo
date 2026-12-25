'use strict';

/**
 * What was measured for an item on this tree before its builder goes out: the receipts of
 * `run.cjs probes` and `run.cjs scan --item`, and the door of dispatch-log that asks for them.
 *
 * A builder that goes out on the plan's numbers alone builds on what may have moved since, and an
 * orchestrator whose context was compacted keeps the steps the runner asks for and drops the ones
 * nothing asks for. So `probes` keeps the commit it measured and the lines it printed, `scan --item`
 * keeps the lines of its check or the line that says the item gets none, and dispatch-log refuses a
 * builder until both stand. The probes are owed again once the base folded in after them, or once
 * HEAD no longer holds the commit they measured. The slice check runs once, right before the first
 * builder of the item, so a correction owes none. An oracle, and a dispatch no builder takes, owe
 * neither. What the receipts hold is printed under the dispatch id, so it reaches the builder
 * whatever the orchestrator still remembers.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const dispatch = require('./run-dispatch.cjs');
const { stateDir } = require('./run-state-dir.cjs');
const { foldRanges } = require('./run-fold.cjs');
const { startedItems } = require('./run-manifest-paths.cjs');
const { itemScanCall, probesCall } = require('./run-call.cjs');

const { RunError } = lib;

const probesFile = (tree, id) => path.join(stateDir(tree), 'probes', `${id}.txt`);

/** Keep that the probes of `id` ran on HEAD and what they printed, one line each. A tree with no commit keeps nothing. */
function keepProbes(tree, id, lines) {
  const head = lib.git(tree, ['rev-parse', '--verify', '--quiet', 'HEAD'], { tolerate: true });
  if (!head) return;
  const file = probesFile(tree, id);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${[`head ${head}`, ...lines.map((line) => line.replace(/\n/g, '\\n'))].join('\n')}\n`);
}

/** The commit the probes of `id` measured last and the lines they printed, or null when none ran. */
function keptProbes(tree, id) {
  const file = probesFile(tree, id);
  const kept = fs.existsSync(file) && /^head ([0-9a-f]+)\n([\s\S]*)$/.exec(fs.readFileSync(file, 'utf8'));
  return kept ? { head: kept[1], lines: kept[2].split('\n').filter(Boolean) } : null;
}

/** The lines the slice check of `id` left, or null while it is owed (run-scan-item.cjs). */
function keptSlice(tree, intentId, id) {
  // Required here, not at the top: run-scan loads run-intents, which loads this file.
  const { itemDir } = require('./run-scan.cjs');
  const { predecessors, sliceReceipt } = require('./run-scan-item.cjs');
  return sliceReceipt(itemDir(tree, id), id, predecessors(tree, intentId, id));
}

/** Why the probes of `id` have to run before its builder goes out, or null while they hold; `base` is the branch whose fold is the base's; a landing's (run-landing.cjs) moves the code they measured as well. */
function probesOwed(tree, id, base) {
  const kept = keptProbes(tree, id);
  if (!kept) return `no probes ran for ${id} in this tree`;
  const at = kept.head.slice(0, 7);
  if (lib.git(tree, ['merge-base', '--is-ancestor', kept.head, 'HEAD'], { tolerate: true }) === null) {
    return `the probes of ${id} measured ${at}, which HEAD does not hold`;
  }
  const folds = foldRanges(tree, kept.head, base);
  const names = [...(folds.some(({ landing }) => !landing) ? [base] : []),
    ...folds.filter(({ landing }) => landing).map(({ tip }) => `the landing ${lib.git(tree, ['rev-parse', '--short', tip])}`)];
  return names.length > 0 ? `${names.join(' and ')} folded in since the probes of ${id} measured ${at}` : null;
}

/**
 * Refuse a builder for `items` until the probes of each hold for this tree, and until the slice check
 * of each that no builder took yet ran. One refusal names every call owed, so one pass clears it.
 */
function refuseUnmeasured(tree, intentId, items, options, base) {
  if (options.no_builder) return;
  const probes = items.map((id) => [id, probesOwed(tree, id, base)]).filter(([, why]) => why);
  const taken = startedItems(tree, intentId, lib.findIntent(lib.readLedger(tree), intentId).items);
  const recorded = new Set(dispatch.currentRecords(tree).filter((record) => record.assignment.intent === intentId).flatMap(dispatch.itemsOf));
  const slices = items.filter((id) => !taken.has(id) && !recorded.has(id) && !keptSlice(tree, intentId, id));
  if (probes.length === 0 && slices.length === 0) return;
  const why = [...probes.map(([, reason]) => reason), ...slices.map((id) => `no slice check ran for ${id}`)];
  const calls = [...probes.map(([id]) => probesCall(tree, id, intentId)), ...slices.map((id) => itemScanCall(tree, id, false, intentId))];
  throw new RunError(`refusing a builder for ${items.join(', ')}: ${why.join(', and ')}, so it would build on the plan's numbers. ` +
    `Run ${calls.join('; then ')}; then log this dispatch again`, probes.length > 0 ? 'PROBES_OWED' : 'SCAN_OWED');
}

/** The lines the builder of `items` gets from the receipts, under a line per item that says so, or none. */
function measuredLines(tree, intentId, items, options) {
  if (options.no_builder) return [];
  return items.flatMap((id) => {
    const kept = [...(keptProbes(tree, id) || { lines: [] }).lines.filter((line) => /^(?:drift|real-app) /.test(line)),
      ...(keptSlice(tree, intentId, id) || []).filter((line) => line.startsWith('SLICE '))];
    return kept.length > 0 ? [`paste these into the dispatch, as measured for ${id}:`, ...kept] : [];
  });
}

module.exports = { keepProbes, measuredLines, refuseUnmeasured };
