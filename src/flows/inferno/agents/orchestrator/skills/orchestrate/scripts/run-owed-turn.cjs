'use strict';

/**
 * `review --item <id> --run-owed`: every open line of an item that waits on a run (run-owed-runs.cjs), in one turn. Nothing else
 * closes one.
 *
 * The lines go through the batch a record runs its mutants in (run-mutant-runs.cjs), in the tree the item's commit is proven in
 * (run-record-tree.cjs), so its control run, its restore, the host's session and every guard hold. A line holds where its command is
 * green on the code and red on the break, and it does not where the command stays green on the break. Any other end of a run is no
 * verdict, and the line stays owed: a command that is red on the code as it stands too, since a machine may lack what it needs.
 *
 * In the tree beside, the lines go together, so they share one build and one turn in the host's line. Where a command stops that
 * batch or leaves a file changed, that tree is put back and each line goes again alone, so no line pays for another's command. In
 * the intent tree others write too and nothing is put back, so there each goes alone from the start.
 *
 * A verdict goes at once onto the record that answers for the item, with the hash of the entry it ran and the blobs of what it read.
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
/** What a batch says that a signal to this very call stopped, behind which nothing starts any more. */
const halted = ({ stopped }) => /^the batch stopped on /.test(stopped || '');
const isRed = (why) => redAlready(why) || /^the test .+ is red with every switch off /s.test(why);
/** Whether the control run of a shared build, and so the command of a line that went alone, read no verdict. */
const unread = (stopped) => /^the control run of /.test(stopped || '');
const logIn = (why) => (/-> ([^)]+)\)/.exec(why) || [])[1];

/**
 * What the batch `result` says of the line `entry` broke: `holds`, yes, no or null for no verdict, and then `why`. `red` is set for a
 * command that is red on the code, `anew` where no run of these words ever gives a verdict, and `idle` where it never ran.
 */
function saidOf({ caught, why, log, skipped, unrun }, { busy, left, stopped }) {
  if (left) return { holds: null, why: `its command left ${left.slice(0, 5).join(', ')} changed, and it has to leave the tree as it found it`, anew: true };
  if (caught === 'yes') return { holds: 'yes', log };
  if (caught === 'no') return { holds: 'no', why: GREEN, log };
  const own = skipped || (why === 'not run' ? null : why) || (unread(stopped) || isRed(stopped) ? stopped : null);
  if (!own) return { holds: null, why: busy || stopped || why, idle: true };
  if (isRed(own)) return { holds: null, red: true, why: RED, log: logIn(own) };
  return { holds: null, why: own.replace(/\bcriterion (?=owed run \d)/g, ''), log, anew: !unrun && !endedByMachine(own) };
}

/** The entry of a batch that breaks the line `n`. */
const planted = ({ n, entry: { file, line, find, replace, test, check } }) => ({ criterion: `owed run ${n}`, file, line, find, replace, test, ...(check ? { check: 'true' } : {}) });

/** Run the lines of `open` on `tree` and give `say` what each run said. Returns what the runs warn of. */
async function runEach(tree, open, { config, configFile, back }, review, say) {
  const out = [];
  const go = async (entries) => {
    const result = await runEntries(tree, entries, { configFile, ...review, answers: true });
    out.push(...(result.warned || []));
    if (result.left && back) back();
    return result;
  };
  const lines = open.filter((line) => {
    const why = sealCheck(config, line.entry.file, line.entry.test);
    if (why) say(line, { holds: null, why: `it ${why}`, anew: true });
    return !why;
  });
  if (back && lines.length > 1) {
    const entries = lines.map(planted);
    const result = await go(entries);
    if (!result.left && (!result.stopped || halted(result))) {
      lines.forEach((line, index) => say(line, saidOf(entries[index], result)));
      return out;
    }
  }
  let result = {};
  for (const line of lines) {
    const entry = planted(line);
    if (!halted(result)) result = await go([entry]);
    say(line, saidOf(entry, result));
  }
  return out;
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
  const signs = LENSES.map((lens) => lensPath(intent.id, item.id, lens));
  const said = new Map();
  const out = await besideTree(tree, { item, config, configFile: options.config, files: open.map(({ entry }) => entry.file), reads: mine, commands: open.map(({ entry }) => entry.test) }, async (dir, at) => {
    at.ready();
    const head = lib.git(dir, ['rev-parse', 'HEAD']);
    const bound = boundTo(dir, head, owned);
    return runEach(dir, open, at, { rel: reviewPath(intent.id, item.id), signs }, (line, { idle, ...one }) => {
      said.set(line, one);
      if (!idle) dispatch.recordRuns(tree, intent.id, item.id, [{ run: line.key, item: item.id, ...one, files: bound(line.entry), at: head, time: new Date().toISOString() }]);
    });
  });
  const now = owedLines(tree, intent, item).filter(({ state }) => state !== 'ran');
  const pending = signs.some((rel) => lib.gitLines(tree, ['status', '--porcelain', '--', rel]).length > 0);
  const exit = [...said.values()].some(({ holds }) => holds === 'no') ? 2 : now.length > 0 ? 3 : 0;
  return {
    exit, whole: true,
    payload: { ok: exit === 0, item: item.id, runs: open.map((line) => ({ n: line.n, says: line.entry.says, holds: said.get(line).holds, why: said.get(line).why || null, log: said.get(line).log || null })) },
    out: [...restored, ...out, ...open.map((line) => lineOf(line, said.get(line))),
      ...(now.length > 0 ? waysOn(tree, context, now) : []), `then ${reviewOn(tree, intent, item, pending ? dispatchedLenses(tree, intent.id, item.id) : null)}`],
  };
}

module.exports = { owesRun, runOwed };
