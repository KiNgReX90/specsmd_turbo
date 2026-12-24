'use strict';

/**
 * `gate --detach --early`: the gate's checks started once the last item integrates, beside the scan and
 * the intent review, so a red only the full suite or a lane can find is met then and not after them.
 *
 * It folds the base the gate folds, a `--base` before the intent's own, stands `<tree>.lanes` at that
 * commit (run-side-tree.cjs) and starts one job there. The job runs the finalize commands to their
 * verdicts, cheapest first: it starts the lanes the branch touched only when every command is green, so a
 * lane of hours never holds the machine a suite of minutes waits for, and no fix the suite asks for voids
 * a walk. A red starts no lane.
 *
 * Nothing is proven here that the gate would not prove itself. Each command and lane files the proof a
 * gate files, keyed by the bytes it read, and the gate runs again whatever a later commit or fold
 * reached. The step takes no merge slot ticket and asks for no intent review: the gate asks for both. It
 * does ask for the tester cases, as the gate does, and it is refused while an item of the intent is open.
 *
 * Its job, results, logs and verdict stand in the intent tree's folder. So `gate --wait` there waits on
 * it, a red command is the red a rerun gives its cause for, an instrument red takes its accept, and a
 * gate started while a lane still walks the same code waits on that lane and starts no second one
 * (`startLanes`, run-lanes.cjs). `--supersede` stops a lane whose code a fix changed, as it does a gate's.
 */

const lib = require('./run-lib.cjs');
const jobs = require('./run-jobs.cjs');
const lanes = require('./run-lanes.cjs');
const rerun = require('./run-gate-rerun.cjs');
const busy = require('./run-busy.cjs');
const { configuredLanes } = require('./run-lane-config.cjs');
const { resolveBase } = require('./run-base.cjs');
const { intentFor } = require('./run-intent-owed.cjs');
const { homeOf } = require('./run-state-dir.cjs');
const { bootstrapSide, sideTree } = require('./run-side-tree.cjs');
const { closeLeft } = require('./run-check-session.cjs');
const { isClosed } = require('./state-ledger.cjs');
const { refusePlain, supersede } = require('./run-supersede.cjs');
const { gateWaitCall } = require('./run-call.cjs');

const { RunError } = lib;
const SUFFIX = 'lanes';

/** Refuse while an item of the intent is open: its commit would void what this proves. */
function refuseOpen(tree, intent) {
  const open = lib.findIntent(lib.readLedger(tree), intent).items.filter((item) => !isClosed(item.status));
  if (open.length === 0) return;
  throw new RunError(`the early checks prove the whole intent, and ${open.length} item(s) of ${intent} have not landed: ` +
    `${open.map((item) => `${item.id} (${item.status || 'no status'})`).join(', ')}. Integrate them first`, 'ITEMS_OPEN', 3);
}

/** Every command line of `config` that runs in the side tree. */
function commandsOf(config) {
  const { finalize = [], session = {} } = config.verification || {};
  const { open, run, close } = session;
  return [...finalize, ...configuredLanes(config).map((lane) => lane.command), open, run, close, ...((config.worktree && config.worktree.bootstrap) || [])];
}

/** `gate --detach --early` in the intent tree: fold, stand the side tree at the result, and start its job. */
function earlyDetach(options) {
  const gate = require('./run-gate.cjs');
  const tree = gate.treeOf(options);
  const shown = gate.refuseDirty(tree);
  const { config } = gate.gateCommands(tree, options.config);
  const intent = intentFor(tree, options);
  refuseOpen(tree, intent);
  // A side tree a lane still walks in is never moved to another commit under it, so any live job refuses this step.
  if (options.supersede) shown.push(...supersede(tree, config, options.config, { lanesOnly: true }));
  else refusePlain(tree);
  const base = options.base || resolveBase(config, intent, tree);
  const folded = gate.foldBase(tree, base);
  busy.refuseRacing(tree);
  shown.push(...folded);
  const { config: current } = gate.gateCommands(tree, options.config);
  const stale = gate.casesRefusal(tree, current, base, intent, folded.length > 0, shown);
  if (stale) return stale;
  // Refused here too, or the job dies of it and --wait reports one with no result.
  const again = rerun.rerunOf(tree, current, options, lib.codeTreeHash(tree));
  const side = sideTree(tree, SUFFIX, options.config, commandsOf(current));
  const args = ['gate', '--early', '--tree', side.dir, '--intent', intent, '--json'];
  if (options.base) args.push('--base', options.base);
  if (side.selected) args.push('--config', side.selected);
  if (options.force) args.push('--force');
  if (again.cause) args.push('--cause', again.cause, '--by', again.by);
  const job = jobs.detach(side.dir, args, jobs.jobPaths(tree), {
    config: options.config || `${lib.SPECS_DIR}/config.yaml`, early: true, lanes: [], head: lib.git(tree, ['rev-parse', 'HEAD']),
  });
  return {
    exit: 0,
    payload: { started: true, folded: folded.length > 0, ...job },
    out: [...shown, ...again.out, `early checks started in ${side.dir} pid ${job.pid}: the finalize commands, then each lane the branch touched once all are green`,
      `log ${job.log}`, `result ${job.result}`, `wait with: ${gateWaitCall(tree)}`],
  };
}

/** The job itself, in the side tree: the finalize commands, and on their green the lanes. */
function earlyNow(options) {
  const gate = require('./run-gate.cjs');
  const side = gate.treeOf(options);
  const home = homeOf(side);
  if (home === side) throw new RunError('gate takes --early only with --detach', 'BAD_ARGS', 1);
  const left = closeLeft(side);
  const { config, commands } = gate.gateCommands(side, options.config);
  bootstrapSide(side, config);
  const ended = gate.verify(side, options, { config, commands, shown: left, folded: false });
  const payload = { ...ended.payload, tree: home, branch: lib.currentBranch(home), early: true };
  if (ended.exit !== 0) return { ...ended, payload };
  const base = options.base || resolveBase(config, options.intent, side);
  const { started, out } = lanes.startLanes(side, options, config, gate.changedPaths(side, gate.mergeBase(side, base)));
  return { exit: 0, payload: { ...payload, started, notes: [...(payload.notes || []), ...out] }, out: [...ended.out, ...out] };
}

module.exports = { earlyDetach, earlyNow };
