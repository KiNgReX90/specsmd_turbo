'use strict';

/**
 * `review --item <id> --run-owed`: every open line of an item that waits on a run (run-owed-runs.cjs), in one turn. Nothing else
 * closes one.
 *
 * The lines go through the batch a record runs its mutants in (run-mutant-runs.cjs), in the tree the item's commit is proven in
 * (run-record-tree.cjs), so its control run, its restore, the host's session and every guard hold. A line holds where its command is
 * green on the code and red on the break. It does not where the command stays green on the break, or is red on the code as it
 * stands. Any other end of a run is no verdict, and the line stays owed. A command that is red on the code stops a batch of
 * switched entries whole, so the lines beside it start again without it.
 *
 * A verdict goes onto the record that answers for the item, with the hash of the entry it ran and the blobs of what it read.
 */

const lib = require('./run-lib.cjs');
const dispatch = require('./run-dispatch.cjs');
const { dirtyFiles } = require('./run-dirt.cjs');
const { afterRecovery, recoverInterrupted } = require('./run-mutate.cjs');
const { runEntries } = require('./run-mutant-runs.cjs');
const { sealCheck } = require('./run-mutate-seal.cjs');
const { boundTo, openRuns, owedLines, reviewOn, waysOn } = require('./run-owed-runs.cjs');
const { besideTree } = require('./run-record-tree.cjs');
const { itemOf } = require('./run-review.cjs');
const { reviewClaims } = require('./run-review-commits.cjs');
const { reviewPath } = require('./run-review-file.cjs');
const { LENSES, lensPath } = require('./run-review-lenses.cjs');
const { endedByMachine, redAlready } = require('./run-review-mutants.cjs');
const { dispatchedLenses } = require('./run-review-quality.cjs');
const { itemFiles, specOwned } = require('./run-review-span.cjs');

const { RunError } = lib;

const GREEN = 'its test stayed green on the break';
const RED = 'it is red on the code as it stands';
/** What a stopped batch says of the one test that stopped it (run-mutate-batch.cjs `control`). */
const STOPPED = [
  [/^the test (.+) is red with every switch off \(exit \d+ -> (.+?)\)/s, ([, test, log]) => ({ test, said: { holds: 'no', why: RED, log } })],
  [/^the control run of (.+) has no verdict, (.+) \(-> (.+?)\), so no entry has one/s, ([, test, why, log]) => ({ test, said: { holds: null, why, log, anew: true } })],
];
const logIn = (why) => (/ -> ([^)]+)\)/.exec(why) || [])[1];

/** What the run of `entry` says of its line: `holds`, yes, no or null for no verdict, and then `why`, with `anew` where no run of these words ever gives one. */
function saidOf({ said, caught, why, log, skipped, unrun }) {
  if (said) return said;
  if (caught === 'yes') return { holds: 'yes', log };
  if (caught === 'no') return { holds: 'no', why: GREEN, log };
  if (redAlready(why)) return { holds: 'no', why: RED, log: logIn(why) };
  const words = (skipped || why || 'not run').replace(/\bcriterion (?=owed run \d)/g, '');
  return { holds: null, why: words, log, anew: !unrun && words !== 'not run' && !endedByMachine(words) };
}

/** Run `entries` on `tree` until each has its say. Returns the lines to print; where the tree is not free no entry says anything, and `busy` says why. */
async function runEach(tree, entries, { config, configFile }, { rel, signs }) {
  const out = [];
  for (const entry of entries) {
    const why = sealCheck(config, entry.file, entry.test);
    if (why) entry.said = { holds: null, why: `it ${why}`, anew: true };
  }
  let left = entries.filter(({ said }) => !said);
  while (left.length > 0) {
    const result = await runEntries(tree, left, { configFile, rel, signs, stops: true });
    out.push(...(result.warned || []));
    if (result.busy) return { out, busy: result.busy };
    if (!result.stopped) break;
    const [pattern, read] = STOPPED.find(([one]) => one.test(result.stopped)) || [];
    const { test, said } = pattern ? read(pattern.exec(result.stopped)) : {};
    const stopped = left.filter((entry) => entry.test === test);
    // A signal or a machine without room stops every line that had no say yet, and this command runs them again.
    const unsaid = left.filter((entry) => entry.caught === undefined || entry.why === 'not run');
    (stopped.length > 0 ? stopped : unsaid).forEach((entry) => Object.assign(entry, { said: stopped.length > 0 ? said : { holds: null, why: result.stopped } }));
    left = unsaid.filter((entry) => !entry.said);
  }
  return { out };
}

/** One line of a run: what it says of the line `n`. */
function lineOf({ n, entry: { says } }, { holds, why, log }) {
  const at = log ? ` (log ${log})` : '';
  if (holds === 'yes') return `owed run ${n} holds: ${says}${at}`;
  return holds === 'no' ? `owed run ${n} does not hold: ${says}, ${why}${at}` : `owed run ${n} stays owed: ${says}, ${why}${at}`;
}

/** The item a call names, in its tree, with its open lines. */
function asked(options) {
  const tree = options.tree || lib.repoRoot(options.cwd);
  const { intent, item } = itemOf(lib.readLedger(tree), options.item, options);
  return { tree, intent, item, open: openRuns(tree, intent, item) };
}

/** Whether the call has a line to run. */
const owesRun = (options) => asked(options).open.length > 0;

/** The step itself. */
async function runOwed(options) {
  const { tree, intent, item, open } = asked(options);
  if (open.length === 0) return { exit: 0, payload: { ok: true, item: item.id, runs: [] }, out: [`no run is owed for ${item.id}`] };
  const config = lib.readConfig(tree, options.config);
  const context = { intent, item, config, editable: specOwned(tree, intent.id, item.id), ...reviewClaims(tree, { intent, item, config }) };
  const owned = itemFiles(context);
  const mine = (file) => lib.ownedBy(file, owned, tree);
  const restored = recoverInterrupted(tree, { keepLive: (file) => !mine(file) });
  const dirty = dirtyFiles(tree).filter(mine);
  if (dirty.length > 0) {
    throw new RunError(afterRecovery(restored, `refusing to run what ${item.id} owes over uncommitted work in ${dirty.slice(0, 5).join(', ')}: ` +
      'a run counts for the code of a commit, so commit the item first, then run this command again.'), 'DIRTY');
  }
  const entries = open.map(({ n, entry: { file, line, find, replace, test, check } }) => ({ criterion: `owed run ${n}`, file, line, find, replace, test, ...(check ? { check: 'true' } : {}) }));
  const signs = LENSES.map((lens) => lensPath(intent.id, item.id, lens));
  let ran;
  const moved = await besideTree(tree, { item, config, configFile: options.config, files: entries.map(({ file }) => file), reads: mine, commands: entries.map(({ test }) => test) }, async (dir, at) => {
    at.ready();
    ran = await runEach(dir, entries, at, { rel: reviewPath(intent.id, item.id), signs });
    const head = lib.git(dir, ['rev-parse', 'HEAD']);
    ran.runs = ran.busy ? [] : entries.map((entry, index) => ({ run: open[index].key, item: item.id, ...saidOf(entry), files: boundTo(dir, head, open[index].entry, owned), at: head }));
    return [];
  });
  const said = ran.busy ? open.map(() => ({ holds: null, why: ran.busy })) : ran.runs;
  if (ran.runs.length > 0) dispatch.recordRuns(tree, intent.id, item.id, ran.runs);
  const now = owedLines(tree, intent, item).filter(({ state }) => state !== 'ran');
  const pending = signs.some((rel) => lib.gitLines(tree, ['status', '--porcelain', '--', rel]).length > 0);
  const exit = said.some(({ holds }) => holds === 'no') ? 2 : now.length > 0 ? 3 : 0;
  return {
    exit, whole: true,
    payload: { ok: exit === 0, item: item.id, runs: open.map(({ n, entry: { says } }, index) => ({ n, says, holds: said[index].holds, why: said[index].why || null, log: said[index].log || null })) },
    out: [...restored, ...moved, ...ran.out, ...open.map((line, index) => lineOf(line, said[index])),
      ...(now.length > 0 ? waysOn(tree, context, now) : []), `then ${reviewOn(tree, intent, item, pending ? dispatchedLenses(tree, intent.id, item.id) : null)}`],
  };
}

module.exports = { owesRun, runOwed };
