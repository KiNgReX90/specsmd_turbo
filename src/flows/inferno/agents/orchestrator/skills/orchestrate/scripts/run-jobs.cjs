'use strict';

/**
 * The detached jobs of a tree: the gate, and one per configured lane. Each job is a run.cjs
 * process of its own with a job file, a result file and a log beside the branch's cache, so
 * `gate --wait`, `select` and teardown can find it without the session that started it. The job of a
 * side tree (run-side-tree.cjs) sits with its intent tree's and names that tree as its `home`.
 */

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const lib = require('./run-lib.cjs');
const { homeDir, homeOf, sameTree } = require('./run-state-dir.cjs');
const processes = require('./run-processes.cjs');
const { LANES } = require('./run-lane-config.cjs');
const { RUNNER, RUNNER_PATH, gateStartCall } = require('./run-call.cjs');
const { jobEnv } = require('./run-journal.cjs');
const { alive: lives, ownerOf } = require('./run-mutate-journal.cjs');

/** The option of a step called for its refusals alone: it stops before its first command (run-step-job.cjs). */
const PREFLIGHT = Symbol('preflight');

/** How often a wait that may last looks again: one queued behind another ticket, and a gate --wait past its first seconds. */
const QUEUE_POLL_MS = 5000;

/** The gate's files, or a lane's when `lane` names one; `run` is where a running lane names its own log. */
function jobPaths(tree, lane) {
  const dir = homeDir(tree);
  const stem = lane ? `lane-${lane}-job` : 'gate-job';
  return {
    job: path.join(dir, `${stem}.json`),
    result: path.join(dir, `${stem}.result.json`),
    log: path.join(dir, `${stem}.log`),
    run: path.join(dir, `${stem}.run.json`),
  };
}

function readJson(file) {
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    return null;
  }
}

/**
 * Is the job's process still the runner we started, and still running. Its pid and the runner's name do not
 * say so: pids go round, and the number of a job that ended is another tree's runner by then. So a job
 * holds the start time of its process. One written before it did has ended once its result stands.
 */
function alive(job) {
  if (!job || !job.pid) return false;
  if (job.start) return lives(job);
  if (job.result && readJson(job.result)) return false;
  try {
    if (!fs.readFileSync(`/proc/${job.pid}/cmdline`, 'utf8').includes(RUNNER)) return false;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
  }
  try {
    process.kill(job.pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

/**
 * Whether a job that left no result ended on a refusal of its own, which its log holds as the runner
 * prints one. Any other end without a result, as a kill, a crash or a reboot, says nothing of the code.
 */
const refused = (log) => fs.existsSync(log) && /^ERROR \[/m.test(fs.readFileSync(log, 'utf8'));

/** The gate job and every lane job recorded for the tree's branch, whether running or not, the early ones of its side tree among them. */
function everyJob(tree) {
  return [null, ...LANES]
    .map((lane) => readJson(jobPaths(tree, lane).job))
    .filter((job) => job && job.pid);
}

/**
 * Refuse a gate job of another tree, by the real path of the tree it names: a wait answers for its
 * own tree only, whatever folder the job was found in.
 */
function refuseOtherTree(job, tree) {
  if (sameTree(job.home || job.tree, tree)) return;
  throw new lib.RunError(`the gate job in this tree's folder was started for ${job.tree}, not for ${tree}: ` +
    `start this tree's own gate with ${gateStartCall(tree)}`, 'GATE_OTHER_TREE');
}

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/**
 * Start `node run.cjs <args>` as its own process with stdout in the result file and stderr in
 * the log, register it so teardown may stop it, and write its job file. A side tree's job starts in the
 * intent tree, which is what lets it be registered there, and works in the tree its `args` name.
 */
function detach(tree, args, paths, fields) {
  fs.mkdirSync(path.dirname(paths.job), { recursive: true });
  const home = homeOf(tree);
  // Taken before the spawn, so a run file the child writes is never stamped before its own job.
  const started = new Date().toISOString();
  const out = fs.openSync(paths.result, 'w');
  const err = fs.openSync(paths.log, 'w');
  const child = spawn(process.execPath, [RUNNER_PATH, ...args], {
    cwd: home, detached: true, stdio: ['ignore', out, err], env: jobEnv(paths),
  });
  fs.closeSync(out);
  fs.closeSync(err);
  child.unref();
  const owner = processes.loadOwnership(home);
  const identity = processes.processIdentity(child.pid);
  if (owner && identity) processes.registerProcess(home, child.pid, owner.run_id, { inspect: () => identity });
  const files = { job: paths.job, result: paths.result, log: paths.log };
  const job = { ...ownerOf(child.pid), ...fields, started, tree, branch: lib.currentBranch(home), ...(home === tree ? {} : { home }), ...files };
  fs.writeFileSync(paths.job, `${JSON.stringify(job)}\n`, 'utf8');
  return job;
}

module.exports = { PREFLIGHT, QUEUE_POLL_MS, alive, detach, everyJob, jobPaths, readJson, refuseOtherTree, refused, sleepSync };
