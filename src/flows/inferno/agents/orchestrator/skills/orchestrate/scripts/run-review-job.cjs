'use strict';

/**
 * `run.cjs review ... --detach` and `review --wait`: a review's record as a job of its own, the
 * way the gate runs.
 *
 * The record runs the review's mutants before it writes anything, and on a cold machine that
 * batch outlives the ten-minute cap a host puts on one tool call: the call is cut, the batch puts
 * every file back and closes its session, and its run is lost. So a record may start as its own
 * detached process through the gate's job runner (run-jobs.cjs), and `--wait` blocks on it under
 * the cap: 4 while it runs, then the exit code, the lines and the payload the record called in the
 * foreground would have given, a refusal on stderr as the call itself prints it. A job that ended
 * without a result did not finish: the wait says so, puts back what it left, and prints the call
 * that starts it again. The record called in the foreground is untouched.
 *
 * The batch changes files in place in the tree it runs in, for an item's record on a linked worktree the
 * one beside it (run-record-tree.cjs), and a caller blocked on the record started nothing beside it. A
 * caller of a job does, so while a record job runs it keeps out of that tree every call that would race it. A second record would meet the batch's journal and leave its own mutants
 * owed, so the job of another item waits for its turn in the tree (run-record-turn.cjs), and any
 * other second record is refused. verify-item and integrate run checks that may read a
 * planted mutant, and integrate's own guard sees a batch only while its journal is open. The gate
 * was refused by the record's pending review file all along; it now names the wait. A dispatch
 * and a commit of another item's own files stay free: neither runs a check, and neither writes a
 * file the batch breaks or the record commits. The other direction stands in the same table
 * (run-busy.cjs): a record with a mutant to run and a mutate are kept out while an integrate, a
 * gate, a lane or a verify-item runs in the tree, a detached record before its job starts.
 *
 * A record commits its files by path, which git refuses while a merge is open, and by then the ledger
 * and the review files are written. So every record refuses an open fold first (`refuseMerging`): the
 * call before it starts a job, and the job again once its turn came. A settle does so itself, since the
 * call that settles names no reviewer (run-review.cjs).
 *
 * `review --item <id> --run-owed` runs the lines of a closed set that wait on a run (run-owed-turn.cjs). It plants as a record does, so it
 * is one to every step above, with the same start, wait and turn. It writes no review and commits nothing, so an open fold does not stop it.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const jobs = require('./run-jobs.cjs');
const { review } = require('./run-review.cjs');
const { reviewItems } = require('./run-review-items.cjs');
const { clearCopies } = require('./run-review-room.cjs');
const { owesRun, runOwed } = require('./run-owed-turn.cjs');
const { rerunCall, reviewIntent } = require('./run-intent-review.cjs');
const { refuseOpenFold } = require('./run-prove-fold.cjs');
const { recoverInterrupted } = require('./run-mutate.cjs');
const { TransitionError } = require('./state-transition.cjs');
const { owedRunsCall, recordStartCall, recordWaitCall } = require('./run-call.cjs');
const busy = require('./run-busy.cjs');
const { mutantsDue } = require('./run-review-due.cjs');
const { greenNow } = require('./run-green.cjs');
const { closeLeft } = require('./run-check-session.cjs');
const { waitTurn } = require('./run-record-turn.cjs');
const { proofTree } = require('./run-state-dir.cjs');
const { ensure } = require('./run-proof-tree.cjs');
const { handOn } = require('./run-owner.cjs');

const { RunError } = lib;

/** The flags of the call that started a record that its job runs with, as given. */
const CARRIED = ['--tree', '--item', '--reviewer', '--quality-reviewer', '--breaker', '--rerun', '--intent', '--base', '--config'];

/** The lenses beside the contract's that a record with these flags signs for. */
const signedFor = (options) => [...(options.quality_reviewer ? ['quality'] : []), ...(options.breaker ? ['breaker'] : [])];

const treeOf = (options) => options.tree || lib.repoRoot(options.cwd);

const named = (id) => (id ? `item ${id}` : 'the intent review');
/** What a job with these flags is, for its own lines. */
const jobOf = (id, { run_owed: owed }) => (owed ? `run of what ${id} owes` : `record of ${named(id)}`);

/** The job files of the record of item `id`, or of the intent review without one, beside the gate's. */
function recordPaths(tree, id) {
  const stem = path.join(path.dirname(jobs.jobPaths(tree).job), id ? `review-item-${id}-job` : 'review-intent-job');
  return { job: `${stem}.json`, result: `${stem}.result.json`, log: `${stem}.log` };
}

/** run.cjs refuses each call a step running in its tree keeps out, before the call starts; a --wait only waits, and a step's own job refuses in its result. */
function keepOut(command, options) {
  if (busy.keepsOut('record', command) && !options.wait && !options.job) {
    (command === 'verify-item' ? busy.refuseRacingHere : busy.refuseRacing)(treeOf(options));
  }
  if (command === 'mutate') busy.refuseBusy(treeOf(options), 'mutate');
}

/** The tree the record of item `id` plants in: the one its commit is proven in, and for the intent review, which every item has landed for, `tree` itself. */
const plantsIn = (tree, id) => (id ? proofTree(tree) : tree);

/** Refuse a record over a fold nobody finished, naming the record to run once it is committed. */
function refuseMerging(options) {
  const tree = treeOf(options);
  const { item: id } = options;
  refuseOpenFold(tree, options.rerun && !id ? rerunCall(tree)
    : `${recordStartCall(tree, id, signedFor(options))}, then ${recordWaitCall(tree, id)}`);
}

const foreground = (options) => (options.run_owed ? runOwed(options) : options.item ? review(options) : reviewIntent(options));

/** Start the record as its own process, with the flags it was called with; it writes its own result. */
function start(options) {
  const tree = treeOf(options);
  const id = options.item;
  const paths = recordPaths(tree, id);
  const at = plantsIn(tree, id);
  const made = at === tree ? [] : ensure(tree, lib.readConfig(tree, options.config));
  // Only an item's record starts beside others, and all of them are of other items (`refuseRacing`).
  const ahead = busy.records(at).map(({ items: [item] }) => ({ item }));
  const kept = at === tree ? 'only the ledger moves meanwhile' : 'no commit changes what it reads meanwhile';
  const behind = ahead.length > 0 ? [`it runs after ${busy.recordsNamed(ahead)}, in the same host session when ${kept}`] : [];
  const carried = CARRIED.flatMap((flag) => {
    const value = options[flag.slice(2).replace(/-/g, '_')];
    return value ? [flag, value] : [];
  });
  // `config` is for the record before this one, which asks whether this one has a run for its session (run-record-turn.cjs).
  handOn();
  const job = jobs.detach(tree, ['review', ...carried, ...(options.run_owed ? ['--run-owed'] : []), '--job'], paths,
    { item: id, quality: Boolean(options.quality_reviewer), ...(options.breaker ? { breaker: true } : {}), ...(options.run_owed ? { run_owed: true } : {}), config: options.config, ...(at === tree ? {} : { at }) });
  return {
    exit: 0,
    payload: job,
    out: [...made, `${jobOf(id, options)} started pid ${job.pid}`, ...behind, `log ${paths.log}`, `result ${paths.result}`, `wait with: ${recordWaitCall(tree, id)}`],
  };
}

/** What a job prints: one JSON line, and the same JSON as its payload; `record` is what the journal reads as its end. */
const jobResult = (record) => ({ payload: record, out: [JSON.stringify(record)], record: record.refused || record });

/** The record as the call runs it once its turn came, or its refusal. */
async function inTurn(tree, options) {
  try {
    waitTurn(plantsIn(tree, options.item));
    busy.refuseRacing(tree);
    if (!options.run_owed) refuseMerging(options);
    const { exit, payload, out, whole } = await foreground(options);
    return { exit, payload, out, whole };
  } catch (error) {
    if (!(error instanceof RunError) && !(error instanceof TransitionError)) throw error;
    return { refused: { code: error.code, message: error.message, exit: error.exit || 2 } };
  }
}

/**
 * The job's own run, as one JSON line on its stdout. A crash prints none, so the wait reads a job
 * that did not finish and points at its log. A session the record before left to this one, and this
 * record never took, is closed on every exit.
 */
async function asJob(options) {
  const tree = treeOf(options);
  let closed = [];
  let record;
  try {
    record = await inTurn(tree, options);
  } finally {
    closed = closeLeft(tree);
  }
  if (record.refused) record.refused.message = [record.refused.message, ...closed].join('\n');
  else record.out = [...record.out, ...closed];
  return jobResult(record);
}

/** How a record job that is no longer running ended: as the record did, or without a result. */
function ended(tree, job) {
  const record = jobs.readJson(job.result);
  if (record && record.refused) throw new RunError(record.refused.message, record.refused.code, record.refused.exit);
  if (record) return { exit: record.exit, payload: record.payload, out: record.out, whole: record.whole };
  // A job killed outright left its mutant and its session to the next step that reads the tree: this is that step.
  // The tree beside is another step's by now when one runs there, and that step put it back.
  const beside = job.at && fs.existsSync(job.at) && busy.running(job.at).length === 0 ? recoverInterrupted(job.at) : [];
  const restored = [...recoverInterrupted(tree), ...beside];
  return {
    exit: 2,
    payload: { ok: false, item: job.item, died: true },
    out: [`${jobOf(job.item, job)} ended without a result, so it did not finish: pid ${job.pid} -> ${job.log}`, ...lib.tail(job.log, 5),
      ...restored, `start it again with: ${job.run_owed ? owedRunsCall(tree, job.item) : recordStartCall(tree, job.item, signedFor({ quality_reviewer: job.quality, breaker: job.breaker }))}`],
  };
}

/** Block on the record job under the cap, then end as it ended; 4 while it still runs at the deadline. */
function wait(options) {
  const tree = treeOf(options);
  const id = options.item;
  const minutes = Number(options.minutes || 9);
  if (!(minutes >= 0)) throw new RunError(`review takes --minutes as a number of minutes, not ${options.minutes}`, 'BAD_ARGS', 1);
  const job = jobs.readJson(recordPaths(tree, id).job);
  if (!job) {
    throw new RunError(`no record of ${named(id)} has been started in this tree; start one with ${recordStartCall(tree, id)}`, 'NO_RECORD_JOB');
  }
  const deadline = Date.now() + minutes * 60000;
  while (jobs.alive(job)) {
    if (Date.now() >= deadline) {
      const elapsed = Math.round((Date.now() - Date.parse(job.started)) / 60000);
      const { ahead = [] } = busy.records(plantsIn(tree, id)).find((entry) => entry.pid === job.pid) || {};
      return {
        exit: 4,
        payload: { running: true, ...job, elapsed_minutes: elapsed, ...(ahead.length > 0 ? { waits_for: ahead.map((one) => one.item) } : {}) },
        out: [`${jobOf(id, job)} still running pid ${job.pid}, ${elapsed} min so far`,
          ...(ahead.length > 0 ? [`it waits its turn behind ${busy.recordsNamed(ahead)}`] : []), `log ${job.log}`, `call ${recordWaitCall(tree, id)} again`],
      };
    }
    jobs.sleepSync(500);
  }
  return ended(tree, job);
}

/**
 * What `--fold` cannot stand beside, each with why: it folds the base before the intent review's dispatch is printed, so a call
 * that prints no such dispatch, or that names what to fold itself, would drop one of the two in silence.
 */
const NO_FOLD = {
  item: 'an item review folds nothing', items: 'an item review folds nothing',
  base: 'a call that names a base folds that one',
  reviewer: 'a record binds the tree its reviewer read', quality_reviewer: 'a record binds the tree its reviewer read',
  breaker: 'a record binds the tree its reviewer read',
  rerun: 'the survivors run on the tree the review read',
  green: 'it prints what is proven and folds nothing',
  wait: 'it waits on a record', detach: 'it starts a record', job: 'it runs a record',
};

function refuseFoldBeside(options) {
  const beside = options.fold && Object.keys(NO_FOLD).find((name) => options[name] !== undefined);
  if (beside) throw new RunError(`review takes --fold without --${beside.replace(/_/g, '-')}: ${NO_FOLD[beside]}`, 'BAD_ARGS', 1);
}

/** What `--run-owed` runs is no review, so a flag that asks for one, or that names no single item, would be dropped in silence. */
const NO_RUN = ['items', 'reviewer', 'quality_reviewer', 'breaker', 'rerun', 'fold', 'base', 'green', 'clear_copies', 'wait'];

function refuseRunBeside(options) {
  if (!options.run_owed) return;
  const beside = NO_RUN.find((name) => options[name] !== undefined);
  if (!beside && options.item) return;
  throw new RunError(`review takes --run-owed with --item${beside ? ` and without --${beside.replace(/_/g, '-')}` : ''}: it runs the lines of one item that wait on a run, and reviews nothing. ` +
    'Add --detach to start it as its own process, and --wait without it waits on that', 'BAD_ARGS', 1);
}

/** `run.cjs review`: misuse refused first, then the job's own run, the wait, the start, or the call as it always ran. */
function reviewCall(options) {
  refuseRunBeside(options);
  refuseFoldBeside(options);
  if (options.clear_copies) return clearCopies(options);
  // One reader over several items is a print alone: each item is recorded by its own call.
  if (options.items !== undefined) return reviewItems(options);
  // A reviewer's read, which runs beside a live record: answered before anything puts a mutant back or notes a print (run-green.cjs).
  if (options.green) return greenNow(options);
  if (options.detach && options.wait) throw new RunError('review takes --detach or --wait, not both', 'BAD_ARGS', 1);
  if (options.wait && (options.reviewer || options.quality_reviewer || options.breaker || options.rerun)) {
    throw new RunError('review takes --wait without --reviewer, --quality-reviewer, --breaker or --rerun: it waits on the record --detach started', 'BAD_ARGS', 1);
  }
  if (options.detach && !options.reviewer && !options.rerun && !options.run_owed) {
    throw new RunError('review takes --detach only on a call that records: with --reviewer, or the intent\'s --rerun survivors', 'BAD_ARGS', 1);
  }
  if (options.job) return asJob(options);
  if (options.wait) return wait(options);
  const queued = options.detach ? options.item : null;
  if (options.run_owed && !owesRun(options)) return foreground(options);
  if (options.reviewer || options.rerun || options.run_owed) {
    busy.refuseRacing(treeOf(options), queued);
    if (!options.run_owed) refuseMerging(options);
  }
  if (options.detach) {
    if (mutantsDue(treeOf(options), options)) busy.refuseBusy(treeOf(options), 'record', queued);
    return start(options);
  }
  return foreground(options);
}

module.exports = { keepOut, recordPaths, reviewCall };
