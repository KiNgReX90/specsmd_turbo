'use strict';

/**
 * `verify-item` and `integrate` with `--detach` and `--wait`: the step as a job of its own, the way
 * the gate and a review's record run.
 *
 * An item's check and its real-app prove, or an integrate's checks, can run past the cap a host puts
 * on one tool call. The host then moves the call to the background and stops it there, and hours of a
 * walk are lost with it. So the step may start as its own detached process through the gate's job
 * runner (run-jobs.cjs), and `--wait` blocks on it under the cap: 4 while it runs, then the exit code,
 * the lines and the payload the step called in the foreground would have given, a refusal on stderr as
 * the call itself prints it. The step runs exactly the checks it runs in the foreground, whose form is
 * untouched, and its proofs are its own. A verify-item that proved some of its items ahead of a machine's
 * queue (run-item-split.cjs) says so to one wait at once, with 4, and the waits after it block as ever.
 *
 * What the step refuses before its first command it refuses at the detach, so a usage error or an owed
 * review never waits for a `--wait`. An integrate folds the base there too: a conflict is told at once,
 * and once the detach returned the tree moves no more under what its caller starts next, a verify-item
 * or a review. Its job folds nothing, and gets the `--since` as the commit it named and, as `--from`,
 * where HEAD stood before the fold. A job that ended without a result, as one that was killed, exits
 * 5: no verdict, so it runs again, and it never reads as running nor as a red a builder is sent to fix.
 * A result of another commit than HEAD opens with a line that says so (run-job-head.cjs).
 *
 * An integrate commits the ledger, and the next one would fold under its checks, so a tree runs one
 * integrate job at a time, whatever items it lands. A verify-item job stands beside those of other
 * items, as its foreground form does. Neither is a job `everyJob` names, so no supersede stops it.
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const jobs = require('./run-jobs.cjs');
const { otherHead } = require('./run-job-head.cjs');
const { proofTree, sameTree } = require('./run-state-dir.cjs');
const { NO_VERDICT } = require('./run-exit.cjs');
const { refuseRacing, refuseRacingHere } = require('./run-busy.cjs');
const { aheadIn, unproven } = require('./run-item-split.cjs');
const { atomicWrite } = require('./state-store.cjs');
const { TransitionError } = require('./state-transition.cjs');
const { answerFlags } = require('./run-test-answer.cjs');
const { integrateStartCall, integrateWaitCall, verifyItemStartCall, verifyItemWaitCall } = require('./run-call.cjs');

const { RunError } = lib;

/** The start and the wait each step prints. */
const CALLS = {
  'verify-item': { start: verifyItemStartCall, wait: verifyItemWaitCall },
  integrate: { start: integrateStartCall, wait: integrateWaitCall },
};

/** The flags of the starting call the job runs with, beside its tree and its items. A printed call carries the first two by itself. */
const PRINTED = ['--intent', '--config'];
const CARRIED = [...PRINTED, '--since', '--base', '--dispatch-id', '--peers', '--read-most', '--cause', '--by'];
/** The job's own flag, in no printed call: where HEAD stood before the detach folded the base. */
const FROM = '--from';
/** Another of its own: how many commits the base is ahead of a landing that kept the base its branch holds (run-integrate-held.cjs). */
const HELD = '--held';
/** The carried flags that stand alone. */
const BARE = ['--no-prove'];

const treeOf = (options) => options.tree || lib.repoRoot(options.cwd);
const listOf = (text) => String(text || '').split(',').map((id) => id.trim()).filter(Boolean);
const label = (step, ids) => (ids.length > 0 ? `${step} of ${ids.join(', ')}` : `${step} of this tree`);

/** The carried flags a call was given, each a name and its value, or a name alone. */
const given = (options) => {
  const valueOf = (flag) => options[flag.slice(2).replace(/-/g, '_')];
  return [...CARRIED.map((flag) => [flag, valueOf(flag)]).filter(([, value]) => value !== undefined), ...answerFlags(options), ...BARE.filter(valueOf).map((flag) => [flag])];
};

/** The files of the job of one step over `ids`, beside the gate's: by its item, by its chain whatever its order, or by the tree. */
function stepPaths(tree, step, ids) {
  const chain = () => crypto.createHash('sha256').update([...ids].sort().join(',')).digest('hex').slice(0, 12);
  const name = ids.length > 1 ? `-items-${chain()}` : ids.length === 1 ? `-item-${ids[0]}` : '';
  const stem = path.join(path.dirname(jobs.jobPaths(tree).job), `${step}${name}-job`);
  return { job: `${stem}.json`, result: `${stem}.result.json`, log: `${stem}.log` };
}

/** The live job a start of `step` over `ids` would run beside, other than this process, or null. */
function running(tree, step, ids) {
  const own = stepPaths(tree, step, ids).job;
  const dir = path.dirname(own);
  const files = step !== 'integrate' ? [own]
    : (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter((name) => /^integrate(-items?-.+)?-job\.json$/.test(name)).map((name) => path.join(dir, name));
  return files.map(jobs.readJson).find((job) => job && job.pid !== process.pid && jobs.alive(job)) || null;
}

function refuseRunning(tree, step, ids) {
  const job = running(tree, step, ids);
  if (!job) return;
  throw new RunError(`${label(step, job.items)} is already running in this tree (pid ${job.pid}, started ${job.started}); ` +
    `wait for it: ${CALLS[step].wait(tree, job.items)}`, 'STEP_RUNNING');
}

/** Start the step as its own process, once everything it refuses before its first command let it through. */
async function start(step, ids, options, foreground) {
  const tree = treeOf(options);
  const ready = await foreground({ ...options, [jobs.PREFLIGHT]: true });
  // An integrate folded the base, so a --since that counts from HEAD goes along as the commit it named.
  const { from, held, ...carried } = ready.carried || {};
  const flags = given({ ...options, ...carried });
  const items = ids.length > 1 || (ids.length > 0 && step === 'integrate') ? ['--items', ids.join(',')] : ids;
  const at = step === 'integrate' ? proofTree(tree) : tree;
  const job = jobs.detach(tree, [step, ...items, '--tree', tree, ...flags.flat(), ...(from ? [FROM, from] : []), ...(held ? [HELD, held] : []), '--job'], stepPaths(tree, step, ids), {
    step, items: ids, head: lib.git(tree, ['rev-parse', 'HEAD']), own: flags.filter(([flag]) => !PRINTED.includes(flag)), ...(at === tree ? {} : { at }),
  });
  return {
    exit: 0,
    payload: { started: true, ...ready.payload, ...job },
    out: [...ready.out, `${label(step, ids)} started pid ${job.pid}`, `log ${job.log}`, `result ${job.result}`, `wait with: ${CALLS[step].wait(tree, ids)}`],
  };
}

/** What a job prints: one JSON line, and the same JSON as its payload; `record` is what the journal reads as its end. */
const jobResult = (record) => ({ payload: record, out: [JSON.stringify(record)], record: record.refused || record });

/** The job's own run: the step's result or its refusal as one JSON line on its stdout. A crash prints none, and its log says why. */
async function asJob(step, options, foreground) {
  // Where HEAD stands as the step ends, beside what it read: another item may be committed meanwhile (run-job-head.cjs).
  const end = () => lib.git(treeOf(options), ['rev-parse', 'HEAD'], { tolerate: true });
  try {
    (step === 'verify-item' ? refuseRacingHere : refuseRacing)(treeOf(options));
    const { exit, payload, out, whole } = await foreground(options);
    return jobResult({ exit, payload, out, whole, end: end() });
  } catch (error) {
    if (!(error instanceof RunError) && !(error instanceof TransitionError)) throw error;
    return jobResult({ refused: { code: error.code, message: error.message, exit: error.exit || 2 }, end: end() });
  }
}

/** How a step's job that is no longer running ended: as the step did, or without a result. A result of another commit than HEAD says so first. */
function ended(tree, job, options) {
  const record = jobs.readJson(job.result);
  const other = record && otherHead(tree, job, (own) => CALLS[job.step].start(tree, job.items, own), options, record);
  const first = other ? [other.line] : [];
  if (record && record.refused) throw new RunError([...first, record.refused.message].join('\n'), record.refused.code, record.refused.exit);
  if (record) return { exit: record.exit, payload: other ? { ...record.payload, behind: other.behind } : record.payload, out: [...first, ...record.out], whole: record.whole };
  const left = job.step === 'verify-item' ? unproven(tree, job, options) : job.items;
  const written = job.items.filter((id) => !left.includes(id));
  return {
    exit: NO_VERDICT,
    payload: { ok: false, step: job.step, items: job.items, died: true },
    out: [`${label(job.step, job.items)} ended without a result, so it reached no verdict: pid ${job.pid} -> ${job.log}`, ...lib.tail(job.log, 5),
      `${written.length > 0 ? `the proof of ${written.join(', ')} was written before that; start the rest` : 'start it again'} with: ${CALLS[job.step].start(tree, left, job.own)}`],
  };
}

/** The last job of `step` over `ids` started in this tree, running or not, or null; one of another checkout of the branch is none. */
function stepJob(tree, step, ids) {
  const job = jobs.readJson(stepPaths(tree, step, ids).job);
  return job && sameTree(job.tree, tree) ? job : null;
}

/** Block on the step's job under the cap, then end as it ended; 4 while it still runs at the deadline. */
function wait(step, ids, options) {
  const tree = treeOf(options);
  const minutes = Number(options.minutes || 9);
  if (!(minutes >= 0)) throw new RunError(`${step} takes --minutes as a number of minutes, not ${options.minutes}`, 'BAD_ARGS', 1);
  const job = stepJob(tree, step, ids);
  if (!job) {
    throw new RunError(`no ${label(step, ids)} has been started as a job in this tree; start one with ${CALLS[step].start(tree, ids)}`, 'NO_STEP_JOB');
  }
  const deadline = Date.now() + minutes * 60000;
  while (jobs.alive(job)) {
    // What a verify-item proved ahead of a machine's queue goes to its caller at once, and once.
    const ahead = step === 'verify-item' && !job.told ? aheadIn(job.log) : [];
    if (ahead.length > 0) atomicWrite(stepPaths(tree, step, ids).job, `${JSON.stringify({ ...job, told: true })}\n`);
    if (ahead.length > 0 || Date.now() >= deadline) {
      const elapsed = Math.round((Date.now() - Date.parse(job.started)) / 60000);
      return {
        exit: 4,
        payload: { running: true, ...job, elapsed_minutes: elapsed },
        out: [`${label(step, ids)} still running pid ${job.pid}, ${elapsed} min so far`, `log ${job.log}`, ...(ahead.length > 0 ? ahead : lib.tail(job.log, 1)), `call ${CALLS[step].wait(tree, ids)} again`],
        whole: ahead.length > 0,
      };
    }
    jobs.sleepSync(Math.min(500, Math.max(1, deadline - Date.now())));
  }
  return ended(tree, job, options);
}

/**
 * One call of `step`: misuse refused first, then the job's own run, the wait, the start, or the step as
 * it always ran. `args` are the item ids it names by position, and `foreground` runs the step on the
 * options it is given.
 */
function stepCall(step, args, options, foreground) {
  const ids = [...new Set([...listOf(options.items), ...(step === 'integrate' ? listOf(options.item) : options.items ? [] : args.slice(0, 1))])];
  if (options.detach && options.wait) throw new RunError(`${step} takes --detach or --wait, not both`, 'BAD_ARGS', 1);
  if (options.job) return asJob(step, options, foreground);
  if (options.wait) return wait(step, ids, options);
  refuseRunning(treeOf(options), step, ids);
  if (options.detach) return start(step, ids, options, foreground);
  return foreground(options);
}

module.exports = { stepCall, stepJob };
