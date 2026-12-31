'use strict';

/**
 * Who owns an intent worktree right now, as a fact `select` can read without touching the tree.
 *
 * The recovery heuristic used to be two signals: no process with its cwd in the worktree, and
 * no commit or edit there for `recovery.idle_minutes`. Both are false for a live session whose
 * run is a detached gate: the gate is parented by systemd and works from the cache dir, and its
 * last step is a 39-minute integration suite that commits nothing. On 2026-09-10 a second
 * session recovered such an intent, and the two sessions' gates went red on each other's
 * binary until both had killed the other's job. Idle time in a worktree is not evidence that
 * nobody owns it.
 *
 * So every tree-bound step of run.cjs stamps the session it serves into `owner.json` beside the
 * branch's gate job, and `select` treats a live owner session, or a live gate job, as ownership.
 * Recovery is offered only when both are gone. A session that lives on after its run ended owns nothing: `frontier`
 * gives its record up where it says to end the run (endRun).
 *
 * A tree with neither is read by the older signals: the processes working inside it, those of
 * the asking session left out, and the age of its last commit or edit. `select` prints either as
 * a `busy` line, so an intent another session may still build is listed and not offered.
 *
 * Zero dependencies, like everything in this directory. Linux /proc only: elsewhere the session
 * cannot be found, nothing is recorded, and the older signals decide as before.
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const lib = require('./run-lib.cjs');
const { RUNNER } = require('./run-call.cjs');
const { real, stateDir } = require('./run-state-dir.cjs');
const { alive, everyJob } = require('./run-jobs.cjs');

/** The kernel's start tick for a pid, or null when it is gone. Field 22 of /proc/pid/stat. */
function processStart(pid) {
  try {
    const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
    const fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
    return Number(fields[19]) || null;
  } catch (error) {
    return null;
  }
}

const isAgent = ([program]) => ['claude', 'codex'].includes(path.basename(program));

/**
 * The agent session this runner serves: the nearest ancestor whose program is `claude` or
 * `codex`, with its start tick so a recycled pid is never mistaken for it. Null where no such
 * ancestor exists (a detached gate, a hand-run shell), and null means no record is written
 * rather than a wrong one.
 */
function sessionProcess(pid = process.pid) {
  let current = pid;
  for (let depth = 0; depth < 32 && current > 1; depth += 1) {
    let cmdline;
    let status;
    try {
      cmdline = fs.readFileSync(`/proc/${current}/cmdline`, 'utf8');
      status = fs.readFileSync(`/proc/${current}/status`, 'utf8');
    } catch (error) {
      return null;
    }
    if (isAgent(cmdline.split('\0'))) return { pid: current, start: processStart(current) };
    const parent = /^PPid:\s*(\d+)/m.exec(status);
    if (!parent) return null;
    current = Number(parent[1]);
  }
  return null;
}

/** `pid` and every process above it, nearest first. */
function lineage(pid) {
  const chain = [];
  let at = pid;
  while (at) {
    chain.push(at);
    try {
      at = Number((/^PPid:\s*(\d+)/m.exec(fs.readFileSync(`/proc/${at}/status`, 'utf8')) || [])[1]);
    } catch (error) {
      at = 0;
    }
  }
  return chain;
}

/**
 * Whether a pid is the asker's own: `pid`, a process above it, or any process under the session
 * it serves. A session's other shells and background commands are its children and no ancestors
 * of this one, and they sit in the same folder, so a session made its own tree busy by asking.
 */
function askedBy(pid = process.pid) {
  const above = lineage(pid);
  const session = sessionProcess(pid);
  return (other) => above.includes(other) || (session !== null && lineage(other).includes(session.pid));
}

/**
 * Whether the process `pid` still stands in `dir`, by its `cwd` there. Of a folder that was removed the kernel names the old
 * path and marks it `(deleted)`, also once another folder is made at `dir`, so the folders above it are asked which they are.
 */
function standsIn(pid, cwd, dir) {
  if (!cwd.endsWith(' (deleted)')) return true;
  const above = '/..'.repeat(path.relative(dir, cwd).split(path.sep).filter(Boolean).length);
  try {
    const [there, here] = [`/proc/${pid}/cwd${above}`, dir].map((folder) => fs.statSync(folder));
    return there.dev === here.dev && there.ino === here.ino;
  } catch (error) {
    return false;
  }
}

/** Every process there is and this user may read, as `{ pid, cwd, args }`, or null where /proc cannot answer. */
function processList() {
  let pids;
  try {
    pids = fs.readdirSync('/proc').filter((name) => /^\d+$/.test(name)).map(Number);
  } catch (error) {
    return null;
  }
  return pids.flatMap((pid) => {
    try {
      return [{ pid, cwd: fs.readlinkSync(`/proc/${pid}/cwd`), args: argsOf(pid) }];
    } catch (error) {
      return [];
    }
  });
}

/** Whether a process of `processList` stands inside `dir`. */
const inside = ({ pid, cwd }, dir) => (cwd === dir || cwd.startsWith(`${dir}${path.sep}`)) && standsIn(pid, cwd, dir);

/** Pids whose cwd is inside `dir`, those `skip` answers for left out, or null where /proc cannot answer. */
function processesIn(dir, skip = () => false) {
  const all = processList();
  return all && all.filter((one) => inside(one, dir) && !skip(one.pid)).map(({ pid }) => pid);
}

/** The arguments of a process, its program first, none when it is gone. */
function argsOf(pid) {
  try {
    return fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').split('\0');
  } catch (error) {
    return [''];
  }
}

/** The arguments of a call of run.cjs, its step first, or null for any other process, as a server of terminals that was given the call to start. */
function callOf(args) {
  const at = args.findIndex((arg) => path.basename(arg) === RUNNER);
  return at > 0 && /^node/.test(path.basename(args[0])) ? args.slice(at + 1) : null;
}

/** Whether a process of `processList` is a call on the tree at the real path `dir`, made with `--tree` from whatever folder. */
function onTree({ cwd, args }, dir) {
  const call = callOf(args) || [];
  const at = call.indexOf('--tree') + 1;
  return at > 0 && `${real(path.resolve(cwd, call[at]))}${path.sep}`.startsWith(`${dir}${path.sep}`);
}

/** The pid of the call of run.cjs the process is or runs under, or undefined. */
const callAbove = (pid) => lineage(pid).find((above) => callOf(argsOf(above)));

/** The pid of the agent the process is or runs under, or undefined. */
const agentAbove = (pid) => lineage(pid).find((above) => isAgent(argsOf(above)));

/** Whether a process of `processList` is a server of terminals. What runs in those is a process of its own, and the server stays in the folder it was started from for good. */
const isTerminals = ({ args }) => /^(?:tmux|screen)$/i.test(path.basename(args[0]));

/**
 * What the runner can tell of a process that is no stray one: `wait`, the call of its own it is or runs under, or the agent it
 * is, or `agent`, the one it runs under. Nothing for one it knows nothing of.
 */
function workOf(pid) {
  const [call, agent] = [callAbove(pid), agentAbove(pid)];
  if (call) return { wait: `the ${callOf(argsOf(call))[0]} call (${call})` };
  return agent === pid ? { wait: `${path.basename(argsOf(pid)[0])} (${pid})` } : { agent };
}

const ASKED_BY = 'SPECSMD_INFERNO_ASKED_BY';
const named = (pid) => `${pid}:${processStart(pid)}`;

/** Hand this call and the shells above it to the job it starts next, which runs under none of them. */
function handOn() {
  process.env[ASKED_BY] = lineage(process.pid).map(named).join(' ');
}

/**
 * Whether a pid only asks, as a function of the pid: this call and the shells above it, those of the call that started this
 * job, and a wait for a record in the list `all` with the shells above that.
 */
function isAsking(all) {
  const waits = all.filter(({ args }) => ['review', '--wait'].every((word) => (callOf(args) || []).includes(word)));
  const above = [process.pid, ...waits.map(({ pid }) => pid)].flatMap(lineage);
  const handed = (process.env[ASKED_BY] || '').split(' ');
  return (pid) => above.includes(pid) || handed.includes(named(pid));
}

/**
 * Minutes since the worktree last showed work: its tip commit, or the newest
 * edit among its changed and untracked (non-ignored) paths. A process check
 * alone misses every interactive orchestrator, which sits in the primary
 * checkout while its builders edit here; the edits and commits are the signal.
 * Null when nothing can be read.
 *
 * Read with `-z` and untrimmed: a blank index letter opens the first record, and git quotes no
 * name there. A rename or a copy is two records, the second its old name alone.
 */
function idleMinutes(dir, now = Date.now()) {
  let newest = null;
  const tip = lib.git(dir, ['log', '-1', '--format=%ct'], { tolerate: true });
  if (tip && /^\d+$/.test(tip)) newest = Number(tip) * 1000;
  const status = spawnSync('git', ['status', '--porcelain', '-z', '--untracked-files=all'],
    { cwd: dir, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  const records = status.status === 0 ? status.stdout.split('\0').slice(0, -1) : [];
  for (let at = 0, read = 0; at < records.length && read < 2000; at += 1, read += 1) {
    const file = records[at].slice(3);
    if (/[RC]/.test(records[at].slice(0, 2))) at += 1;
    try {
      const mtime = fs.statSync(path.join(dir, file)).mtimeMs;
      if (newest === null || mtime > newest) newest = mtime;
    } catch (error) {
      continue;
    }
  }
  if (newest === null) return null;
  return Math.max(0, Math.floor((now - newest) / 60000));
}

/**
 * What a tree nobody is on record for shows, from the pids inside it, its idle minutes and the
 * recovery window: busy with what was read, or free to recover with why.
 */
function activity(live, idle, window) {
  if (live && live.length > 0) return { busy: true, reason: `process ${live.join(', ')} in the worktree` };
  if (idle !== null && idle < window) return { busy: true, reason: `last work ${idle} min ago, inside the ${window} min recovery window` };
  if (idle !== null) return { busy: false, reason: `no process in the worktree and idle for ${idle} min` };
  if (live) return { busy: false, reason: 'no process running in the worktree' };
  return { busy: true, reason: 'neither a process nor the last work in the worktree can be read here' };
}

function ownerFile(tree) {
  return path.join(stateDir(tree), 'owner.json');
}

/** Stamp the session running this step as the tree's owner. Never throws: a step must not fail on bookkeeping. */
function recordOwner(tree, step, session = sessionProcess()) {
  if (!session) return null;
  const record = { pid: session.pid, start: session.start, step, at: new Date().toISOString() };
  try {
    const file = ownerFile(tree);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `${JSON.stringify(record)}\n`, 'utf8');
  } catch (error) {
    return null;
  }
  return record;
}

function readOwner(tree) {
  try {
    return JSON.parse(fs.readFileSync(ownerFile(tree), 'utf8'));
  } catch (error) {
    return null;
  }
}

/**
 * Give the tree up for the session running this step, whose run ended: from here nobody is on record for it until a later step stamps it
 * again. Another session's record stays. The moment of the end is kept, as what was done here before it is no sign of a live run (idleSinceEnd).
 */
function endRun(tree, session = sessionProcess()) {
  const owner = readOwner(tree);
  if (!session || !owner || owner.pid !== session.pid || owner.start !== session.start) return;
  fs.writeFileSync(ownerFile(tree), `${JSON.stringify({ ended: new Date().toISOString() })}\n`, 'utf8');
}

/** The idle minutes of a tree, or null where its last run ended and nothing was edited or committed since. */
function idleSinceEnd(tree, now = Date.now()) {
  const idle = idleMinutes(tree, now);
  const { ended } = readOwner(tree) || {};
  return ended && idle !== null && idle >= Math.floor((now - Date.parse(ended)) / 60000) ? null : idle;
}

/** Is the recorded owner still the same live process. */
function ownerAlive(owner) {
  if (!owner || !owner.pid) return false;
  const start = processStart(owner.pid);
  if (start === null) return false;
  return owner.start === null || owner.start === undefined || start === owner.start;
}

/** The detached gate job or lane job still running for this tree's branch, whoever started it, or null. */
function gateJobAlive(tree) {
  return everyJob(tree).find((job) => alive(job)) || null;
}

/** What `select` says about a tree: a live owner, a live gate, or nothing. */
function ownership(tree, now = Date.now()) {
  const owner = readOwner(tree);
  if (ownerAlive(owner)) {
    const minutes = Math.max(0, Math.floor((now - Date.parse(owner.at)) / 60000));
    return { kind: 'session', pid: owner.pid, step: owner.step, minutes };
  }
  const job = gateJobAlive(tree);
  if (job) return { kind: 'gate', pid: job.pid, started: job.started, ...(job.lane ? { lane: job.lane } : {}) };
  return null;
}

module.exports = {
  activity, agentAbove, askedBy, callAbove, endRun, gateJobAlive, handOn, idleMinutes, idleSinceEnd, inside, isAsking, isTerminals, lineage, onTree, ownerAlive, ownerFile, ownership, processList,
  processStart, processesIn, readOwner, recordOwner, sessionProcess, workOf,
};
