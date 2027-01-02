'use strict';

/**
 * The integrate checks an item's reviews run beside.
 *
 * `integrate` with no item folds the base, runs `verification.integrate` and completes nothing, and
 * each green leaves a proof the landing reads as GREEN (run-proofs.cjs). Run only after a clean review,
 * a red that no other check finds, as of a guard test over the whole tree, came back after every
 * reviewer had read the item, and cost another correction and another review of it. So the dispatch of
 * an item's review, a first one and a delta, starts these checks on the commit it reads, the record
 * waits for them, and the verdict names a red run, so one correction holds every finding and every red.
 * Under the new rules a red stops those readers, and the correction goes out first (run-red-range.cjs).
 *
 * The record waits because its mutants and these checks read one tree (run-busy.cjs). A run counts for
 * the dispatch when the code it ran on is the code HEAD holds, the ledger aside, and reached a verdict
 * or still runs. It counts for a verdict when it holds the commit that review read: a run of before the
 * item's correction says nothing of it, and a sibling's commit since takes nothing away.
 */

const lib = require('./run-lib.cjs');
const jobs = require('./run-jobs.cjs');
const busy = require('./run-busy.cjs');
const { stepJob } = require('./run-step-job.cjs');
const { proofTree } = require('./run-state-dir.cjs');
const { integrateStartCall, integrateWaitCall } = require('./run-call.cjs');

/** Whether an integrate of this host checks anything beside its fold: a command, a browser step, the doubles or the tester cases. */
function configured(config) {
  const { integrate, integrate_e2e: browser } = config.verification || {};
  return (Array.isArray(integrate) && integrate.length > 0) || Boolean(browser || config.doubles || config.cases);
}

const holds = (tree, args) => lib.git(tree, args, { tolerate: true }) !== null;

/** The last run of the checks alone, started as a job in this tree: `{ head, state }`, `state` is running, green or red, or null without a verdict. */
function lastRun(tree) {
  const job = stepJob(tree, 'integrate', []);
  if (!job || !job.head) return null;
  if (jobs.alive(job)) return { head: job.head, state: 'running' };
  const result = jobs.readJson(job.result);
  // A red whose every failure read inputs written while it ran names nothing a builder corrects, so those checks start again.
  const moved = Boolean(result && result.payload && result.payload.moved);
  const state = result && !result.refused && !moved && { 0: 'green', 2: 'red' }[result.exit];
  return state ? { head: job.head, state } : null;
}

/** How the dispatch of a review starts the checks of the commit it reads, or that they ran, and what its record waits for; no lines on a host without checks. `stops` is whether a red there stops its readers. */
function besideReview(tree, config, stops = false) {
  if (!configured(config)) return { start: [], record: [] };
  const last = lastRun(tree);
  const wait = integrateWaitCall(tree, []);
  const record = [`record only once ${wait} exits other than 4: the record's mutants and those checks read one tree, and ` +
    (stops ? 'a red there stops these readers: do first what it prints' : 'one correction holds every finding and every red')];
  if (last && holds(tree, ['diff', '--quiet', last.head, 'HEAD', '--', '.', `:(exclude)${lib.SPECS_DIR}`])) {
    return { start: [`the integrate checks of this commit ${last.state === 'running' ? 'run already' : `ran already and were ${last.state}`}`], record };
  }
  const other = busy.running(proofTree(tree)).find((entry) => entry.step === 'integrate');
  const after = other ? `, once ${busy.say(other)} has ended${other.wait ? ` (${other.wait} blocks on it)` : ''}` : '';
  return { start: [`start the integrate checks of this commit in the same message as its reviewers${after}: ${integrateStartCall(tree, [])} folds the base, runs them and lands nothing`], record };
}

/** The line under a verdict on the item as it stood at `commit` whose checks run still or were red, or none. */
function besideVerdict(tree, commit, verdict) {
  const last = lastRun(tree);
  if (!last || last.state === 'green' || !commit || !holds(tree, ['merge-base', '--is-ancestor', commit, last.head])) return [];
  const wait = integrateWaitCall(tree, []);
  const when = verdict === 'clean' ? 'to its builder before the item lands' : 'in the same correction';
  return [last.state === 'running' ? `the integrate checks still run: once ${wait} exits other than 4, send each red it names ${when}`
    : `the integrate checks were red at ${lib.git(tree, ['rev-parse', '--short', last.head])}: send each red ${wait} names ${when}`];
}

module.exports = { besideReview, besideVerdict };
