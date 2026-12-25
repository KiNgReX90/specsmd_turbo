'use strict';

/**
 * What runs in a tree now, and which running step keeps which call out of it.
 *
 * A review's record and a mutate plant mistakes in the tree, and an integrate, a gate, a lane and a
 * verify-item read it for as long as they run. Two of them at once lose the reader's time, since a
 * file written while a check ran voids its green (run-proofs.cjs), or turn it red on a mistake
 * nobody made. So neither starts beside the other: `KEEPS_OUT` is the one table both directions
 * read. A record keeps the readers out before each step (run-review-job.cjs `keepOut`), and a reader
 * keeps out a mutate, and a record that has a mutant to run (run-mutant-runs.cjs), with TREE_BUSY.
 *
 * A `fold` is one of a gate, its early checks or the intent review that would move the tree: the base's
 * commits under a check that runs turn it red or void it, so an integrate and a verify-item keep it out
 * (`refuseFold`). The fold of an integrate asks nothing, since it lands beside its siblings' checks by
 * design and a base that moves would put them all one after another.
 *
 * A detached gate, a lane, a detached record and a detached integrate or verify-item have a job file
 * (run-jobs.cjs), from their start on. In the foreground those steps have none, so `begin` writes a mark
 * of the process beside those, one file per process since two integrates may run in one tree, with what
 * its checks read, and `end` removes it. A mark whose process is gone is of a killed run: it counts for
 * nothing and the next look removes it. A mark is written whole under a name of its own and then named,
 * so a look never reads half of one, and that name goes the same way when its writer was killed.
 *
 * A step looks for a record before it starts, and an integrate and a gate then fold their base, which
 * may fetch for seconds, before they mark the tree. So `begin` looks once more, after the mark. A
 * record looks for marks once its job file stands, just before it plants (run-mutant-runs.cjs), so
 * whichever of the two comes second sees the other.
 *
 * An item's detached record that starts beside another item's waits its turn (run-record-turn.cjs). It
 * has its job file, so it keeps out what a running one keeps out and every line names it, but it plants
 * nothing before its turn: it never keeps out the record it waits for.
 *
 * A dispatch is never refused beside a running check: with one check that reads the whole tree a
 * refusal would put builders and integrates one after another. Its log says which run it meets
 * (`meetLines`).
 *
 * A step that proves a commit of an intent's own worktree does so in a tree beside it
 * (run-proof-tree.cjs), and is kept apart there: its job says so (`at`) and its mark lies there. A
 * record of an item plants its mutants there too, so its lock lies there: a verify-item in the intent
 * tree runs beside it, whichever item it is of (`refuseRacingHere`). Every other step of the table
 * stands that tree at a commit of its own, or lands what was proven there, so it asks both trees
 * (`refuseRacing`) and waits for the one that works there, whichever it is (`refuseStanding`).
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const jobs = require('./run-jobs.cjs');
const { homeDir, homeOf, proofTree, real, stateDir } = require('./run-state-dir.cjs');
const { alive, journalPath, owner, ownerOf } = require('./run-mutate-journal.cjs');
const { gateWaitCall, integrateWaitCall, recordWaitCall, verifyItemWaitCall } = require('./run-call.cjs');
const { atomicWrite } = require('./state-store.cjs');

/** Per step that runs in a tree, the calls it keeps out. A `record` call is one that has a mutant to run. */
const KEEPS_OUT = {
  record: ['verify-item', 'integrate', 'gate', 'record'],
  integrate: ['record', 'mutate', 'fold'],
  gate: ['record', 'mutate'],
  lane: ['record', 'mutate'],
  'verify-item': ['record', 'mutate', 'fold'],
  ship: ['record', 'mutate'],
};

/** The processes that are this step: this one, and for a group of a step (run-check-group.cjs) the step that started it. */
const own = new Set([process.pid]);
const partOf = (pid) => own.add(pid);

/** Whether the running step `step` keeps the call `call` out of its tree. */
const keepsOut = (step, call) => KEEPS_OUT[step].includes(call);

/** A mark, or the temporary name `atomicWrite` gives one before it stands: the pid that wrote it, and what follows the mark's name. */
const MARK = /^(?:integrate|gate|verify-item|ship|record)-run-(\d+)\.json(\..+\.tmp)?$/;
const RECORD = /^review-.+-job\.json$/;
const STEP = /^(?:integrate|verify-item)(?:-items?-.+)?-job\.json$/;
const STEP_WAITS = { integrate: integrateWaitCall, 'verify-item': verifyItemWaitCall };
const markFile = (tree, step) => path.join(stateDir(tree), `${step}-run-${process.pid}.json`);

/**
 * Mark the tree as read by this process until `end`: `step`, the items it is for, and `reads`, the
 * globs its checks read, null for the whole tree. A record that started since the step looked refuses
 * it here, in the same words; the step's own way out removes the mark.
 */
function begin(tree, step, { items = [], reads = null } = {}) {
  atomicWrite(markFile(tree, step), `${JSON.stringify({ step, ...owner(), started: new Date().toISOString(), items, reads })}\n`);
  (step === 'verify-item' ? refuseRacingHere : refuseRacing)(tree);
}

/** Remove this process's mark of `step`, on every exit of the step. */
function end(tree, step) {
  fs.rmSync(markFile(tree, step), { force: true });
}

/** The files in the tree's folder, or in `dir`, whose name `pattern` matches. */
function named(tree, pattern, dir = stateDir(tree)) {
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter((name) => pattern.test(name)).map((name) => path.join(dir, name)) : [];
}

/** Whether no process has the pid; one that took it since reads as there, and its end is waited for. */
function gone(pid) {
  try {
    process.kill(pid, 0);
    return false;
  } catch (error) {
    return error.code === 'ESRCH';
  }
}

/**
 * The marks of the steps that run now; what a killed run left is removed, half written or whole. A
 * file that reads as no mark while the process in its name lives is that process's to finish or remove.
 */
function marks(tree) {
  return named(tree, MARK).flatMap((file) => {
    const [, pid, temporary] = MARK.exec(path.basename(file));
    const mark = temporary ? null : jobs.readJson(file);
    if (mark && alive(mark)) return [mark];
    if (mark || gone(Number(pid))) fs.rmSync(file, { force: true });
    return [];
  });
}

/** Whether a job runs in `tree`, whose folder `home` is: one started in a side tree, or that proves its commit in one (`at`), is filed with its intent tree's and reads only its own. */
const within = (tree, home) => (job) => real(job.at || (job.home ? job.tree : home)) === real(tree);

/**
 * The record jobs that run in the tree now, this process's own included, in the order their processes
 * started. An item's record waits its turn behind those in `ahead`, the other items' that started before it.
 */
function records(tree) {
  const home = homeOf(tree);
  const live = named(tree, RECORD, homeDir(tree)).map(jobs.readJson).filter((job) => jobs.alive(job)).filter(within(tree, home))
    .map((job) => ({ step: 'record', items: job.item ? [job.item] : [], started: job.started, wait: recordWaitCall(home, job.item), ...ownerOf(job.pid) }))
    .sort((a, b) => Number(a.start) - Number(b.start) || a.pid - b.pid);
  const items = live.filter((job) => job.items.length > 0).map(({ pid, items: [item] }) => ({ pid, item }));
  return live.map((job) => ({ ...job, ahead: items.slice(0, Math.max(0, items.findIndex((one) => one.pid === job.pid))) }));
}

/** The records of the items in `list`, for a line. */
const recordsNamed = (list) => `the record${list.length === 1 ? '' : 's'} of ${list.map((one) => `item ${one.item}`).join(' and ')}`;

/**
 * Every step that runs in the tree now, this process's own and the one it is a part of left out: `{ step, pid, started, items }`,
 * with the `lane` it walks, `wait`, the call that waits on it when it is a job, and `reads` when it marked
 * what it reads. A detached step has a job from its start and a mark once it folded, and is one.
 */
function running(tree) {
  if (!fs.existsSync(tree)) return [];
  const home = homeOf(tree);
  const waitOf = (job) => STEP_WAITS[job.step](home, job.items);
  const stepJobs = named(tree, STEP, homeDir(tree)).map(jobs.readJson).filter((job) => jobs.alive(job));
  // A detached step that marks the tree beside its own is waited for as the job it is.
  const marked = marks(tree).map((mark) => ({ ...mark, wait: stepJobs.filter((job) => job.pid === mark.pid).map(waitOf)[0] }));
  const started = [...jobs.everyJob(tree), ...stepJobs].filter((job) => jobs.alive(job)).filter(within(tree, home)).map((job) => ({
    step: job.lane ? 'lane' : job.step || 'gate', items: job.items || [], ...marked.find((mark) => mark.pid === job.pid),
    pid: job.pid, started: job.started, lane: job.lane, wait: job.step ? waitOf(job) : gateWaitCall(home),
  }));
  const known = [...records(tree), ...started];
  return [...known, ...marked.filter((mark) => !known.some((job) => job.pid === mark.pid))].filter((entry) => !own.has(entry.pid));
}

/** A running step for a line. */
function say({ step, items, lane, pid, started, ahead = [] }) {
  const of = items.length > 0 ? ` of ${items.join(', ')}` : '';
  const what = { record: items.length > 0 ? `a record${of}` : 'a record of the intent review', gate: 'a gate', lane: `the ${lane} lane`, integrate: `an integrate${of}`, 'verify-item': `a verify-item${of}` };
  return `${what[step] || `a ${step}`} (pid ${pid}, started ${started})${ahead.length > 0 ? `, waiting its turn behind ${recordsNamed(ahead)}` : ''}`;
}

/**
 * Whether the record `entry` races its caller. One that waits its turn behind this process does not, nor does
 * another item's race the detached record of item `queued`, which will wait its turn behind it.
 */
const races = ({ items: [item], ahead = [] }, queued) => !(queued && item && item !== queued) && !ahead.some((one) => one.pid === process.pid);

/** What runs in `tree` and in the tree its commits are proven in, which is `tree` itself where it has none beside it. */
const runningFor = (tree) => [...new Set([tree, proofTree(tree)])].flatMap(running);

/**
 * Refuse, with the wait on it, a call that would race a record of `tree`, running in it or beside it. `queued` is
 * the item of a call that starts a detached record. Where more records wait their turn, the wait is on the last.
 */
const refuseRacing = (tree, queued = null) => refuseRecords(tree, runningFor(tree), queued);

/** As `refuseRacing`, for a call that reads nothing but the files of `tree`: a record that plants beside it is none of its business. */
const refuseRacingHere = (tree) => refuseRecords(tree, running(tree), null);

function refuseRecords(tree, steps, queued) {
  const found = steps.filter((entry) => entry.step === 'record' && races(entry, queued));
  if (found.length === 0) return;
  const [{ items: [id], pid, started, ahead = [] }, ...behind] = found;
  const { wait } = found[found.length - 1];
  const turn = ahead.length > 0 ? `, waiting its turn behind ${recordsNamed(ahead)}`
    : behind.length > 0 ? `, with ${recordsNamed(behind.map(({ items: [item] }) => ({ item })))} behind it` : '';
  throw new lib.RunError(`a record of ${id ? `item ${id}` : 'the intent review'} is running in this tree (pid ${pid}, started ${started})${turn}; ` +
    (wait ? `wait for ${behind.length > 0 ? 'the last' : 'it'}: ${wait}` : 'wait until that process has ended'), 'RECORD_RUNNING');
}

/** What waits for the steps `found` to end: the wait of each that is a job, and the end of every other. */
function waitFor(found) {
  const waits = [...new Set(found.map((entry) => entry.wait).filter(Boolean))];
  if (waits.length === 0) return 'wait until that process has ended';
  return `wait for it with ${waits.join(' and ')}${found.some((entry) => !entry.wait) ? ' and until every other process named has ended' : ''}`;
}

const reading = (found) => `${found.map(say).join(' and ')} ${found.length === 1 ? 'reads' : 'read'} this tree now`;

/**
 * Refuse `call`, a record with a mutant to run or a mutate, while a step that keeps it out runs in the tree: what
 * runs, and how to wait for it. A record commits what an integrate beside it lands over, so it asks both trees; an
 * item's names the tree it plants in. `queued` as in `refuseRacing`: that one plants beside this tree where it can, and
 * a verify-item here goes on.
 */
function refuseBusy(tree, call, queued = null) {
  const beside = proofTree(tree);
  const here = running(tree).filter((entry) => !(queued && beside !== tree && entry.step === 'verify-item'));
  const steps = call === 'record' && beside !== tree ? [...here, ...running(beside)] : here;
  const found = steps.filter((entry) => keepsOut(entry.step, call) && (entry.step !== 'record' || races(entry, queued)));
  if (found.length === 0) return;
  throw new lib.RunError(`${reading(found)}, and a mutant planted under a check voids it ` +
    `or turns it red, so nothing was planted: ${waitFor(found)}, then run this again`, 'TREE_BUSY');
}

/** Refuse a step that would stand the side tree `tree` at a commit of its own while another works there: what runs, and how to wait for it. */
function refuseStanding(tree) {
  refuseRacing(tree);
  // A record that waits its turn behind this process touches nothing there before it.
  const found = running(tree).filter((entry) => entry.step !== 'record');
  if (found.length === 0) return;
  throw new lib.RunError(`${found.map(say).join(' and ')} ${found.length === 1 ? 'works' : 'work'} in ${tree} now, and it stands at one commit at a time, ` +
    `so nothing was started there: ${waitFor(found)}, then run this again`, 'TREE_BUSY');
}

/** Refuse to fold `base`, which holds commits this tree lacks, while a step that keeps a fold out runs in the tree. */
function refuseFold(tree, base) {
  const found = running(tree).filter((entry) => keepsOut(entry.step, 'fold'));
  if (found.length === 0) return;
  throw new lib.RunError(`${base} moved, and ${reading(found)}, so nothing was folded under it: ${waitFor(found)}, then run this again`, 'TREE_BUSY');
}

/** Whether an ownership entry is one file, there or not yet: no glob and no folder. */
function isFile(tree, entry) {
  if (/[*?[]|\/$/.test(entry)) return false;
  const stat = fs.statSync(path.join(tree, entry), { throwIfNoEntry: false });
  return !stat || !stat.isDirectory();
}

/**
 * The first entry of `editable` that names a file `reads` takes, globs or null for the whole tree,
 * else null. An entry that is one file is held to the globs themselves, since as an ownership entry
 * it owns everything below it too, which any glob of a bare name would meet.
 */
function metBy(tree, reads, editable) {
  const globs = reads && reads.map(lib.readGlob).map(({ source, anchored }) => (anchored ? source : `**/${source}`));
  const met = (entry) => (isFile(tree, entry) ? lib.matchesAny(path.posix.normalize(entry), reads) : globs.some((glob) => lib.overlaps(entry, glob, tree)));
  return editable.find((entry) => !lib.inLedger(entry) && (reads === null || met(entry))) || null;
}

/** One line per step running in the tree whose checks read a path of `editable`, for the dispatch-log of the builder that will write there. */
function meetLines(tree, editable) {
  return running(tree).filter((entry) => entry.reads !== undefined).map((entry) => [entry, metBy(tree, entry.reads, editable)])
    .filter(([, met]) => met)
    .map(([entry, met]) => `${say(entry)} reads ${met}, which this dispatch owns: an edit there before it ends can void that run or turn it red`);
}

/** The mutate whose mutants stand in the tree now, by its journal: this process's own is none. */
function mutating(tree) {
  const journal = jobs.readJson(journalPath(tree));
  return journal && Number.isInteger(journal.pid) && journal.pid !== process.pid && alive(journal) ? journal : null;
}

module.exports = {
  KEEPS_OUT, begin, end, keepsOut, meetLines, mutating, partOf, records, recordsNamed, refuseBusy, refuseFold, refuseRacing, refuseRacingHere, refuseStanding, running, runningFor, say,
};
