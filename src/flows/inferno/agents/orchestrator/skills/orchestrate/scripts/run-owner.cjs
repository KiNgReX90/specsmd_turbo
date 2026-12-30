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
const { stateDir } = require('./run-state-dir.cjs');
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
    const program = path.basename(cmdline.split('\0')[0] || '');
    if (program === 'claude' || program === 'codex') return { pid: current, start: processStart(current) };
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
  const [there, here] = [`/proc/${pid}/cwd${above}`, dir].map((folder) => fs.statSync(folder, { throwIfNoEntry: false }));
  return Boolean(there && here) && there.dev === here.dev && there.ino === here.ino;
}

/** Pids `holds` answers for, those `skip` does left out, or null where /proc cannot answer. */
function processesWhere(holds, skip) {
  let entries;
  try {
    entries = fs.readdirSync('/proc').filter((name) => /^\d+$/.test(name));
  } catch (error) {
    return null;
  }
  const found = [];
  for (const pid of entries.map(Number)) {
    let held;
    try {
      held = holds(pid);
    } catch (error) {
      continue;
    }
    if (held && !skip(pid)) found.push(pid);
  }
  return found;
}

/** Pids whose cwd is inside `dir`, those `skip` answers for left out, or null where /proc cannot answer. */
function processesIn(dir, skip = () => false) {
  return processesWhere((pid) => {
    const cwd = fs.readlinkSync(`/proc/${pid}/cwd`);
    return (cwd === dir || cwd.startsWith(`${dir}${path.sep}`)) && standsIn(pid, cwd, dir);
  }, skip);
}

/** Pids whose arguments `holds` answers for, given the pid too, with `skip` and null as in `processesIn`. */
function processesWith(holds, skip = () => false) {
  return processesWhere((pid) => holds(fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').split('\0'), pid), skip);
}

/** Pids of the calls on the tree at the real path `dir`, made with `--tree` from whatever folder, with `skip` and null as in `processesIn`. */
function callsOn(dir, skip) {
  return processesWith((args, pid) => {
    const at = args.indexOf('--tree') + 1;
    return at > 0 && `${fs.realpathSync(path.resolve(fs.readlinkSync(`/proc/${pid}/cwd`), args[at]))}${path.sep}`.startsWith(`${dir}${path.sep}`);
  }, skip);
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
  activity, askedBy, callsOn, endRun, gateJobAlive, idleMinutes, idleSinceEnd, lineage, ownerAlive, ownerFile, ownership, processStart, processesIn, processesWith,
  readOwner, recordOwner, sessionProcess,
};
