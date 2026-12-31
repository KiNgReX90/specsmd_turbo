'use strict';

/**
 * The smoke and Windows lanes in the gate. `gate --detach` starts each configured lane whose
 * scope the branch touched as a job of its own, `gate --wait` waits for the gate and every lane,
 * and `green` owes the smoke lane while it is in scope and unproven.
 *
 * Exit contract of a host lane command: 0 green, 10 product red, 11 instrument red, and any
 * other code is instrument red too. The host runner does its own single retry; the flow never
 * retries a lane. An instrument red is accepted only against a harness fix already on the base
 * branch, recorded by `run.cjs smoke --accept --harness-fix <sha>` for the tree it ran on and any
 * tree that differs from it only by that fix (run-lanes-fix.cjs). A
 * product red is accepted only when the lane's verdicts file proves every red test intermittent
 * (run-lanes-intermittent.cjs).
 *
 * The early checks (run-gate-early.cjs) start the same lanes in a tree beside this one, and a gate that
 * finds one still walking waits on it when it walks the bytes this tree holds.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { homeOf, stateDir } = require('./run-state-dir.cjs');
const proofs = require('./run-proofs.cjs');
const jobs = require('./run-jobs.cjs');
const { configuredLanes } = require('./run-lane-config.cjs');
const { mergeSlot, rewritesOf } = require('./run-config-gates.cjs');
const { movedPaths, namePaths, readTree, rewriteLine } = require('./run-tree-read.cjs');
const slot = require('./run-slot.cjs');
const { resolveBase } = require('./run-intents.cjs');
const intermittent = require('./run-lanes-intermittent.cjs');
const fix = require('./run-lanes-fix.cjs');
const { foundLines, redReader } = require('./run-lane-log.cjs');
const {
  gateEarlyCall, gateLaneCall, gateStartCall, gateSupersedeCall, gateWaitCall, laneAcceptCall, laneIntermittentCall,
} = require('./run-call.cjs');
const { NO_VERDICT } = require('./run-exit.cjs');
const { capAbove } = require('./run-check-refused.cjs');

const { RunError } = lib;
const DEFAULT_CONFIG = `${lib.SPECS_DIR}/config.yaml`;
const PRODUCT_RED = 10;
/** gate --wait's exit when every job ended and a lane red waits on its accept: an instrument red, or a product red proven intermittent. */
const UNBOUNDED_EXIT = 3;
/** run.cjs prints at most this many human lines. */
const MAX_LINES = 30;
/** gate --wait looks twice a second for this long, then at the queue's pace, so a long wait costs next to nothing. */
const BRISK_MS = 10000;
const BRISK_POLL_MS = 500;

/**
 * A lane's proof is keyed like a finalize command's, by its command, its config and its own scope.
 * The smoke lane folds a configured Windows lane in, so its proof stands only for the Windows
 * definition and scope it was minted under.
 */
function laneInputs(lane, config) {
  const windows = lane.name === 'smoke' && configuredLanes(config).find((entry) => entry.name === 'windows');
  if (!windows) return { command: lane.command, scope: lane.scope };
  return { command: `${lane.command} (folds windows: ${windows.command})`, scope: [...new Set([...lane.scope, ...windows.scope])].sort() };
}

function laneProof(tree, selected, lane, config, reading = null) {
  const { command, scope } = laneInputs(lane, config);
  return proofs.commandProof(tree, {}, selected, command, scope, reading);
}

function writeRecord(file, record) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const pending = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(pending, `${JSON.stringify(record)}\n`);
  fs.renameSync(pending, file);
}

/** The accepted instrument red that holds for this proof of `lane`, or null (run-lanes-fix.cjs). */
const readAccepted = (tree, lane, config, proof) => fix.readAccepted(tree, lane.name, proof, laneInputs(lane, config).scope);

const short = (sha) => sha.slice(0, 7);

const heldLines = (name, record) => record.tests.map((test) => `ACCEPTED lane ${name} intermittent: ${test}`);

/** Each configured lane an intermittent accept holds on this tree, with its record, as ship writes them down. */
function intermittentHeld(tree, config, selected) {
  return configuredLanes(config)
    .map((lane) => ({ lane: lane.name, record: intermittent.readAccepted(tree, lane.name, laneProof(tree, selected, lane, config)) }))
    .filter((entry) => entry.record);
}

function touched(lane, changed) {
  return changed.some((file) => lib.matchesAny(file, lane.scope));
}

function laneOf(config, name, selected) {
  const lane = configuredLanes(config).find((entry) => entry.name === name);
  if (!lane) {
    throw new RunError(`no verification.${name} in ${selected || DEFAULT_CONFIG}: configure the lane there first.`, 'NO_LANE');
  }
  return lane;
}

/** Start one lane as its own job, by the one detach call every lane start shares; `head` is the commit it walks, `proof` the key its green would hold. */
function startLane(tree, options, config, lane, head) {
  const args = ['gate', '--lane', lane.name, '--tree', tree, '--json'];
  if (options.config) args.push('--config', options.config);
  return jobs.detach(tree, args, jobs.jobPaths(tree, lane.name), { lane: lane.name, head, proof: path.basename(laneProof(tree, options.config, lane, config).file) });
}

/**
 * The lanes that walk already, by name, each on the bytes this tree holds: a walk of the early checks
 * is a gate's own, so a second one beside it would only take its machine. One that walks other bytes
 * is refused before any lane starts, with the call that stops it.
 */
function walking(tree, options, config, lanes) {
  const live = lanes.map((lane) => [lane, jobs.readJson(jobs.jobPaths(tree, lane.name).job)]).filter(([, job]) => jobs.alive(job));
  const stale = live.find(([lane, job]) => job.proof !== path.basename(laneProof(tree, options.config, lane, config).file));
  if (stale) {
    const [lane, job] = stale;
    throw new RunError(`the ${lane.name} lane walks commit ${String(job.head).slice(0, 7)} (pid ${job.pid}, started ${job.started}), and what it reads changed since: ` +
      `stop it and start the gate with ${gateSupersedeCall(tree)}, or wait for it: ${gateWaitCall(tree)}`, 'GATE_RUNNING');
  }
  return new Map(live.map(([lane, job]) => [lane.name, job]));
}

/** Start every configured lane the branch touched and holds no proof for, or take the one that walks already; returns the names to wait for. */
function startLanes(tree, options, config, changed) {
  const started = [];
  const out = [];
  const live = walking(tree, options, config, configuredLanes(config).filter((lane) => touched(lane, changed)));
  // Each lane job records the head it walks, so a supersede can tell what a fix changed since.
  const head = lib.git(tree, ['rev-parse', 'HEAD']);
  for (const lane of configuredLanes(config)) {
    if (!touched(lane, changed)) {
      out.push(`SKIP ${lane.name} (no path in scope changed)`);
      continue;
    }
    if (live.has(lane.name)) {
      const job = live.get(lane.name);
      started.push(lane.name);
      out.push(`${lane.name} lane walks this code already pid ${job.pid}, started ${job.started}`, `log ${job.log}`);
      continue;
    }
    const proof = laneProof(tree, options.config, lane, config);
    const green = !options.force && proofs.readProof(proof);
    const accepted = !options.force && readAccepted(tree, lane, config, proof);
    const flaky = !options.force && intermittent.readAccepted(tree, lane.name, proof);
    if (green) out.push(`GREEN lane ${lane.name} (unchanged since ${green.stamp})`);
    else if (accepted) out.push(`ACCEPTED lane ${lane.name} instrument red, harness fix ${accepted.harness_fix.slice(0, 7)}`);
    else if (flaky) out.push(...heldLines(lane.name, flaky));
    if (green || accepted || flaky) continue;
    const job = startLane(tree, options, config, lane, head);
    started.push(lane.name);
    out.push(`${lane.name} lane started pid ${job.pid}`, `log ${job.log}`);
  }
  return { started, out };
}

/**
 * `gate --lane <name>`: run one lane's command in this process and classify its exit. The lane reads
 * the tree while it walks, so a path of its scope written meanwhile, its bytes back or not, makes the
 * walk `moved`, whatever its exit, and files nothing, as it does a command's green (run-proofs.cjs).
 */
function laneNow(options) {
  const tree = options.tree || lib.repoRoot(options.cwd);
  const config = lib.readConfig(tree, options.config);
  const lane = laneOf(config, options.lane, options.config);
  const proof = laneProof(tree, options.config, lane, config);
  fs.rmSync(proof.file, { force: true });
  const runId = `${lib.stamp()}-${process.pid}`;
  const home = homeOf(tree);
  const log = path.join(stateDir(home), `lane-${lane.name}-${lib.stamp()}.log`);
  // The lane names its log while it walks, so a wait can read a red line before the result exists.
  // The result keeps the start too, so a verdicts file written before this run never speaks for it.
  const started = new Date().toISOString();
  // The commit it walks, so an accept on a tree that folded the fix in since can read the walked tree.
  const head = lib.git(tree, ['rev-parse', 'HEAD']);
  writeRecord(jobs.jobPaths(tree, lane.name).run, { run: runId, log, started });
  // runShell inherits this one-shot process's environment, so the lane reads the config the gate used.
  process.env.INFERNO_GATE_CONFIG = proof.config;
  const before = readTree(tree, config);
  const run = lib.runShell(lane.command, tree, log);
  const now = lib.readConfig(tree, options.config);
  const after = readTree(tree, now);
  const written = movedPaths(before, after, laneInputs(lane, config).scope, rewritesOf(config, lane.name));
  const moved = written.length > 0 || laneProof(tree, options.config, laneOf(now, lane.name), now, after).file !== proof.file;
  let result = 'instrument-red';
  if (moved) result = 'moved';
  else if (run.code === 0) result = 'green';
  else if (run.code === PRODUCT_RED) result = 'product-red';
  if (result === 'green') proofs.mint(tree, proof, run.seconds);
  const payload = { lane: lane.name, run: runId, result, code: run.code, seconds: run.seconds, log, hash: proof.hash, head, started,
    ...(home === tree ? {} : { tree }),
    ...(moved ? { written, rewrite: rewriteLine(before, after, written, lane.name) } : {}) };
  return { exit: result === 'green' ? 0 : 2, payload, out: [`${result} lane ${lane.name} exit ${run.code} -> ${log}`] };
}

/**
 * The first line of a running lane's log that matches the lane's `red_line`, or null. Only the
 * run file of this job counts: one stamped before the job started belongs to an earlier run.
 * `read` is the wait's own reader of that lane's log, which goes on from its last pass.
 */
function redLine(tree, lane, job, read) {
  if (!lane || !lane.red_line) return null;
  const run = jobs.readJson(jobs.jobPaths(tree, lane.name).run);
  if (!run || typeof run.log !== 'string' || !(Date.parse(run.started) >= Date.parse(job.started))) return null;
  const line = read(run.log, lane.red_line);
  return line === null ? null : { log: run.log, line };
}

/** One lane job as it stands: running, running with a red line, its result, or a process that ended without one. */
function laneState(tree, name, config, read) {
  const paths = jobs.jobPaths(tree, name);
  const job = jobs.readJson(paths.job);
  const redOf = () => redLine(tree, configuredLanes(config).find((entry) => entry.name === name), job, read);
  // A red line speaks for the head the lane walks. Once a commit lands after it, the lane reads
  // running, so the wait blocks on it until its result decides instead of exiting 2 on every call,
  // and the line shows as the walked head's.
  const walked = () => typeof job.head !== 'string' || !job.head || lib.git(tree, ['rev-parse', 'HEAD']) === job.head;
  if (jobs.alive(job)) {
    const red = redOf();
    if (red && walked()) return { lane: name, state: 'running-red', pid: job.pid, log: red.log, line: red.line };
    if (red) return { lane: name, state: 'running', pid: job.pid, log: red.log, line: red.line, head: job.head };
    return { lane: name, state: 'running', pid: job.pid, log: paths.log };
  }
  const result = jobs.readJson(paths.result);
  if (result && result.lane === name) return { ...result, state: result.result };
  const red = job && redOf();
  return { lane: name, state: 'died', pid: job && job.pid, log: paths.log, ...(red && walked() ? { line: red.line, red_log: red.log } : {}) };
}

function acceptFix(tree, lane, selected) {
  const base = resolveBase(lib.readConfig(tree, selected), null, tree);
  return `land the harness fix on ${base}, then: ${laneAcceptCall(lane, tree)}`;
}

/**
 * A product red holds on its intermittent accept. Unaccepted, it is red, or owed that accept when
 * the lane's verdicts file proves every red test of this run on this tree intermittent. A red it
 * is not owed ends on why: the key its lane does not set, or the refusal of its verdicts.
 */
function productRed(tree, selected, config, entry) {
  const lane = laneOf(config, entry.lane, selected);
  const proof = laneProof(tree, selected, lane, config);
  const held = intermittent.readAccepted(tree, entry.lane, proof);
  if (held) return { verdict: 'hold', out: heldLines(entry.lane, held) };
  const out = [`RED lane ${entry.lane}: product red (exit ${entry.code}) -> ${entry.log}`, ...lib.tail(entry.log, 5)];
  const read = intermittent.proven(tree, lane, entry, proof);
  if (read.refusal) return { verdict: 'red', out: [...out, intermittent.unproven(lane, read)] };
  return { verdict: 'unbounded', out: [...out, `the lane proved every red intermittent: ${laneIntermittentCall(entry.lane, tree, read.tests)}`] };
}

/**
 * A lane the code moved under owes its walk again, whatever it ended as, and is never owed an accept
 * for a tree it did not walk. What it found still stands for the head it walked, so a walk that did
 * not exit 0 prints its red lines and the end of its log there.
 */
function movedLane(config, entry) {
  const written = Array.isArray(entry.written) && entry.written.length > 0 ? ` (${namePaths(entry.written)})` : '';
  const out = [`RED lane ${entry.lane}: the code changed while the lane ran${written}. Re-run the gate.`, ...(entry.rewrite ? [entry.rewrite] : [])];
  if (entry.code === 0) return { verdict: 'red', out: [...out, `the walk exited 0 -> ${entry.log}`] };
  const lane = configuredLanes(config).find((candidate) => candidate.name === entry.lane) || {};
  const walked = entry.head ? ` at ${short(entry.head)}, the head it walked` : '';
  return { verdict: 'red', out: [...out, `RED lane ${entry.lane}${walked} (exit ${entry.code}); the gate walks again for HEAD -> ${entry.log}`, ...foundLines(entry.log, lane.red_line)] };
}

/** The lines for a lane, and whether it holds (green or bounded), fails (2), is unbounded or died with no verdict. */
function describeLane(tree, selected, config, entry) {
  if (entry.state === 'running') {
    const at = entry.line === undefined ? `, log ${entry.log}` : `; red at the walked head ${short(entry.head)}: ${entry.line} -> ${entry.log}`;
    return { verdict: 'running', out: [`${entry.lane} lane still running pid ${entry.pid}${at}`] };
  }
  // The lane walks on and writes its result as today; its red line only ends the wait sooner.
  if (entry.state === 'running-red') return { verdict: 'red', out: [`RED lane ${entry.lane} while it walks: ${entry.line} -> ${entry.log}`] };
  if (entry.state === 'green') return { verdict: 'hold', out: [`GREEN lane ${entry.lane} ${entry.seconds}s`] };
  if (entry.state === 'product-red') return productRed(tree, selected, config, entry);
  if (entry.state === 'moved') return movedLane(config, entry);
  if (entry.state === 'died') {
    const found = entry.line === undefined ? [] : [`RED lane ${entry.lane}: ${entry.line} -> ${entry.red_log}`];
    return {
      verdict: found.length > 0 || jobs.refused(entry.log) ? 'red' : 'died',
      out: [...found, `lane ${entry.lane} process ${entry.pid} ended without a result -> ${entry.log}`, ...lib.tail(entry.log, 5)],
    };
  }
  const lane = laneOf(config, entry.lane, selected);
  const accepted = readAccepted(tree, lane, config, laneProof(tree, selected, lane, config));
  if (accepted) return { verdict: 'hold', out: [`ACCEPTED lane ${entry.lane} instrument red, harness fix ${accepted.harness_fix.slice(0, 7)}`] };
  return {
    verdict: 'unbounded',
    out: [`INSTRUMENT RED lane ${entry.lane} (exit ${entry.code}) -> ${entry.log}`, ...lib.tail(entry.log, 5), acceptFix(tree, entry.lane, selected)],
  };
}

/**
 * Each lane's state and verdict, pass after pass of one wait. A lane's result does not change once it
 * is written, while its proof key costs a hash of the tree, so an ended lane is judged when it ends
 * and that verdict is kept by its run. An accept or a commit since can still turn it, so a pass that
 * answers calls `again`, which judges every kept verdict afresh. A pass names its lanes, since the early
 * checks start theirs while the wait runs.
 */
function laneWatch(tree, selected, config) {
  const kept = new Map();
  const readers = new Map();
  const judge = (name, state) => ({ name, state, fresh: true, ...describeLane(tree, selected, config, state) });
  const pass = (names) => names.map((name) => {
    if (!readers.has(name)) readers.set(name, redReader());
    const state = laneState(tree, name, config, readers.get(name));
    const held = kept.get(name);
    if (held && state.run !== undefined && held.state.run === state.run) return { ...held, fresh: false };
    const lane = judge(name, state);
    if (state.run === undefined) kept.delete(name);
    else kept.set(name, lane);
    return lane;
  });
  const again = (lanes) => lanes.map((lane) => (lane.fresh ? lane : judge(lane.name, lane.state)));
  return { pass, again };
}

/** Whether a pass found a red, which ends the wait at once, and whether anything still runs. */
const standing = (gate, lanes) => ({
  red: (Boolean(gate) && gate.exit !== 0 && gate.exit !== NO_VERDICT) || lanes.some((entry) => entry.verdict === 'red'),
  running: !gate || lanes.some((entry) => entry.verdict === 'running'),
});

/**
 * The last lines of a wait on a gate or a lane whose process died without a result: the call that starts
 * it again, the one its job was started with. A job of lanes alone started no gate, so each lane that
 * died starts by itself. None when nothing died.
 */
function startAgain(job, tree, gate, lanes) {
  const died = lanes.filter((entry) => entry.verdict === 'died').map((entry) => entry.name);
  if (!gate.payload.died && died.length === 0) return [];
  const calls = job.lanes_only ? died.map((name) => gateLaneCall(tree, name)) : [(job.early ? gateEarlyCall : gateStartCall)(tree)];
  return calls.map((call) => `start it again with: ${call}`);
}

/**
 * gate --wait over the gate and every lane it started: 2 as soon as the gate or a lane is red,
 * a running lane's red line included, 4 while anything runs at the deadline, 5 when the gate reached
 * no verdict or a process died without a result, else 0 when every lane holds. `lead` are lines printed
 * before the wait's own. A red or a 5 releases the tree's merge slot ticket, or the holder a lanes-only
 * job names; a 0 or 3 keeps it, since the tree is next to ship or owes an accept. The early checks start
 * their lanes once their commands are green, so their result names them, and not the job.
 */
function waitAll(job, options, deadline, gateResult, lead = []) {
  const tree = job.home || job.tree;
  const config = lib.readConfig(tree, options.config);
  const watch = laneWatch(tree, options.config, config);
  const brisk = Date.now() + BRISK_MS;
  for (;;) {
    const gate = jobs.alive(job) ? null : gateResult();
    const lanes = watch.pass([...new Set([...(job.lanes || []), ...((gate && gate.payload.started) || [])])]);
    const { red, running } = standing(gate, lanes);
    if (red || !running || Date.now() >= deadline) return waitAnswer(job, config, gate, watch.again(lanes), lead);
    const pace = Date.now() < brisk ? BRISK_POLL_MS : jobs.QUEUE_POLL_MS;
    jobs.sleepSync(Math.min(pace, Math.max(1, deadline - Date.now())));
  }
}

/** What the wait's last pass answers: its exit, its payload and its lines. */
function waitAnswer(job, config, gate, lanes, lead) {
  const tree = job.home || job.tree;
  const { red, running } = standing(gate, lanes);
  // An unbounded lane prints last, so its accept line is the last line of the wait.
  const laneOut = [...lanes.filter((entry) => entry.verdict !== 'unbounded'), ...lanes.filter((entry) => entry.verdict === 'unbounded')]
    .flatMap((entry) => entry.out);
  // The gate block gives way to the lane lines, so the 30-line cap never cuts an accept line.
  const fit = (gateOut, tail = [], refused = []) =>
    [...lead, ...capAbove(gateOut, refused, Math.max(1, MAX_LINES - lead.length - laneOut.length - tail.length)), ...laneOut, ...tail];
  const lanePayload = { lanes: lanes.map((entry) => entry.state) };
  if (red) {
    const gateOut = gate ? gate.out : [`gate still running pid ${job.pid}`];
    if (mergeSlot(config)) slot.release(tree, job.holder);
    return { exit: 2, payload: { ...(gate ? gate.payload : { ok: false }), ok: false, ...lanePayload }, out: fit(gateOut) };
  }
  if (running) {
    const elapsed = Math.round((Date.now() - Date.parse(job.started)) / 60000);
    const gateOut = gate ? (gate.payload.died ? gate.out : []) : [`gate still running pid ${job.pid}, ${elapsed} min so far`, `log ${job.log}`];
    return {
      exit: 4,
      payload: { running: true, ...job, elapsed_minutes: elapsed, ...lanePayload },
      out: fit(gateOut, [`call ${gateWaitCall(tree)} again`]),
    };
  }
  // A gate that reached no verdict waited for its lanes, since a red lane is still a verdict, and ends as itself.
  const again = startAgain(job, tree, gate, lanes);
  if (gate.exit === NO_VERDICT || again.length > 0) {
    if (mergeSlot(config)) slot.release(tree, job.holder);
    // The gate's line on a check the host's wrapper refused holds the call to make, so it stands last and no cut takes it, nor the wrapper's own line it points at.
    const [last, said] = gate.payload.no_verdict ? [gate.out.slice(-1), gate.payload.results.map((entry) => entry.line)] : [[], []];
    return { exit: NO_VERDICT, payload: { ...gate.payload, ok: false, ...lanePayload }, out: fit(gate.out.slice(0, gate.out.length - last.length), [...last, ...again], said) };
  }
  const owed = lanes.filter((entry) => entry.verdict === 'unbounded').map((entry) => entry.name);
  if (owed.length > 0) return { exit: UNBOUNDED_EXIT, payload: { ...gate.payload, ok: false, owed, ...lanePayload }, out: fit(gate.out) };
  return { exit: 0, payload: { ...gate.payload, ...lanePayload }, out: fit(gate.out) };
}

/**
 * The host's own check of the instrument red about to be accepted, when the lane sets
 * `accept_check`. It runs in the tree and sees the lane, the run, its log, the harness fix and the gate's config;
 * a non-zero exit refuses the accept.
 */
function acceptCheck(tree, lane, last, proof, sha) {
  // runShell inherits this one-shot process's environment.
  Object.assign(process.env, {
    INFERNO_LANE: lane.name, INFERNO_LANE_LOG: String(last.log || ''), INFERNO_LANE_RUN: last.run, INFERNO_HARNESS_FIX: sha, INFERNO_GATE_CONFIG: proof.config,
  });
  const log = path.join(stateDir(tree), `lane-${lane.name}-accept-${lib.stamp()}.log`);
  const run = lib.runShell(lane.accept_check, tree, log);
  if (run.code === 0) return;
  const said = fs.readFileSync(log, 'utf8').split('\n').map((line) => line.trim()).filter(Boolean).pop() || '(no output)';
  throw new RunError(`refused: the ${lane.name} lane's accept_check exited ${run.code}: ${said}\nlog ${log}`, 'ACCEPT_REFUSED');
}

/** `run.cjs <lane> --accept-intermittent`: the lane's own inputs for its intermittent accept. */
function acceptIntermittent(name, options) {
  intermittent.usage(name, options);
  const tree = options.tree || lib.repoRoot(options.cwd);
  const config = lib.readConfig(tree, options.config);
  const lane = laneOf(config, name, options.config);
  return intermittent.accept(tree, config, lane, laneProof(tree, options.config, lane, config), options);
}

/**
 * `run.cjs <lane> --accept --harness-fix <sha>`: bound that lane's instrument red on this tree, or on
 * a tree this one differs from only by the fix, and no other lane's.
 */
function accept(name, options) {
  if (options.accept_intermittent) return acceptIntermittent(name, options);
  if (!options.accept || !options.harness_fix) {
    throw new RunError(`usage: node run.cjs ${name} --accept --harness-fix <sha> [--tree <dir>] [--config <file>]`, 'BAD_ARGS', 1);
  }
  const tree = options.tree || lib.repoRoot(options.cwd);
  const config = lib.readConfig(tree, options.config);
  const lane = laneOf(config, name, options.config);
  const base = options.base || resolveBase(config, null, tree);
  const sha = lib.git(tree, ['rev-parse', '--verify', '--quiet', `${options.harness_fix}^{commit}`], { tolerate: true });
  const refs = [base, `origin/${base}`].filter((ref) => lib.git(tree, ['rev-parse', '--verify', '--quiet', ref], { tolerate: true }));
  if (!sha || !refs.some((ref) => lib.git(tree, ['merge-base', '--is-ancestor', sha, ref], { tolerate: true }) !== null)) {
    throw new RunError(`harness fix ${options.harness_fix} is not on ${base}: land the harness fix on ${base} first, then accept its sha.`, 'NOT_ON_BASE');
  }
  const proof = laneProof(tree, options.config, lane, config);
  const last = jobs.readJson(jobs.jobPaths(tree, name).result);
  const red = last && last.lane === name && last.result === 'instrument-red' && typeof last.run === 'string';
  const held = red && fix.acceptable(tree, laneInputs(lane, config).scope, proof, last, sha);
  if (!held) {
    throw new RunError(`no instrument red of the ${name} lane on this tree to accept: run ${gateStartCall(tree)}, ` +
      `then ${gateWaitCall(tree)}.`, 'NOTHING_TO_ACCEPT');
  }
  if (lane.accept_check) acceptCheck(tree, lane, last, proof, sha);
  writeRecord(fix.placeOf(tree, name), {
    command: proof.command, config: proof.config, hash: proof.hash, harness_fix: sha, run: last.run, code: last.code,
    fix_files: held.fix_files, fix_hash: held.fix_hash,
    stamp: new Date().toISOString(), branch: lib.currentBranch(tree),
  });
  if (mergeSlot(config)) slot.renew(tree);
  return {
    exit: 0,
    payload: { accepted: true, lane: name, harness_fix: sha, hash: proof.hash },
    out: [
      `accepted ${name} instrument red against harness fix ${sha.slice(0, 7)} for this tree`,
      ...fix.acceptLines(name, sha, held),
      `wait with: ${gateWaitCall(tree)}`,
    ],
  };
}

/** The first configured lane `changed` touched that has neither a green run for this tree nor an accept of its red, or undefined. */
function unwalked(tree, config, selected, changed) {
  return configuredLanes(config).filter((lane) => touched(lane, changed)).find((lane) => {
    const proof = laneProof(tree, selected, lane, config);
    return !proofs.readProof(proof) && !readAccepted(tree, lane, config, proof) && !intermittent.readAccepted(tree, lane.name, proof);
  });
}

/** What green owes for the smoke lane: nothing when unset or out of scope, else a green or accepted proof. */
function smokeOwed(tree, config, selected, changed) {
  const lane = configuredLanes(config).find((entry) => entry.name === 'smoke');
  if (!lane) return { owed: [], out: [`SKIP smoke (no verification.smoke in ${selected || DEFAULT_CONFIG})`] };
  if (!touched(lane, changed)) return { owed: [], out: ['SKIP smoke (no path in scope changed)'] };
  const proof = laneProof(tree, selected, lane, config);
  if (proofs.readProof(proof)) return { owed: [], out: [] };
  const accepted = readAccepted(tree, lane, config, proof);
  if (accepted) return { owed: [], out: [`ACCEPTED smoke instrument red, harness fix ${accepted.harness_fix.slice(0, 7)}`] };
  const flaky = intermittent.readAccepted(tree, 'smoke', proof);
  if (flaky) return { owed: [], out: flaky.tests.map((test) => `ACCEPTED smoke intermittent: ${test}`) };
  return {
    owed: ['smoke'],
    out: [`smoke owed: no green or accepted instrument-red smoke run for this tree; run ${gateStartCall(tree)}, ` +
      `then ${gateWaitCall(tree)}`],
  };
}

module.exports = { accept, intermittentHeld, laneNow, laneOf, laneProof, smokeOwed, startLane, startLanes, unwalked, waitAll };
