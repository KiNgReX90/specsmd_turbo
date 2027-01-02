'use strict';

/**
 * The turns of a tree's item records. A record waits in the host's line at its session's open
 * (run-mutate-session.cjs), often far longer than its mutants run, and the reviews of other items
 * become ready meanwhile. So an item's record that runs as its own job (run-review-job.cjs) is not
 * refused beside another item's: it waits until no item record started before it lives in the
 * tree (run-busy.cjs `records`), and it takes over the session the one before it leaves open, so
 * the records of one tree take one turn in that line together. It reads its review, its proof and
 * the tree once its turn came, never before.
 *
 * A session serves the next record only while its copy is the tree: its open copied the tree at a
 * commit, and since then nothing outside the ledger may have moved, in a commit or beside one. The
 * ledger's own paths, which the record before committed, are sent. It serves no record whose config
 * names other session commands. A copy that may hold a mutant, a session whose host left an entry
 * unrun, and one a signal or a stop ended are closed as before and never handed on.
 *
 * A session on its way from one record to the next stands in the folder of the check sessions
 * (run-check-session.cjs) under the next job's pid and start time, so once that job died the next
 * step that reads the tree closes it, and the job closes at its own end one it never took.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const jobs = require('./run-jobs.cjs');
const busy = require('./run-busy.cjs');
const { recordsOf } = require('./run-check-session.cjs');
const { reach } = require('./run-host-session.cjs');
const { sendCheck } = require('./run-check-exit.cjs');
const { placed } = require('./run-mutate-check.cjs');
const { commandOf, hostOf } = require('./run-mutate-host.cjs');
const { alive } = require('./run-mutate-journal.cjs');
const { homeOf } = require('./run-state-dir.cjs');
const { atomicWrite } = require('./state-store.cjs');

const POLL_MS = 500;
/** How often a job looks for the file its caller writes just after the start: one started by hand has none. */
const LOOKS = 5;

/** Block until no item record started before this job lives in the tree. A job no file names waits for nobody. */
function waitTurn(tree) {
  for (let missed = 0; missed < LOOKS;) {
    const mine = busy.records(tree).find((job) => job.pid === process.pid);
    if (mine && mine.ahead.length === 0) return;
    if (!mine) missed += 1;
    // A look at the folder asks git for the branch, so while a record ahead lives only that process is looked at.
    do jobs.sleepSync(POLL_MS); while (mine && mine.ahead.some(jobs.alive));
  }
}

const leftFor = (tree, pid) => path.join(recordsOf(tree), `record-${pid}.json`);

/** The session the record before left to this process, `{ head }` the commit its copy is of, or null. */
function leftTo(tree) {
  if (!fs.existsSync(tree)) return null;
  const left = jobs.readJson(leftFor(tree, process.pid));
  return left && alive(left) ? left : null;
}

/** The commands of a session key, by which two records know that they mean one session. */
const commandsOf = ({ open, send, run, close }) => ({ open, send, run, close });

/**
 * Whether the record of `item`, which plants in `tree`, may run a test in the session of the key `hosted`: one its `match` reaches
 * as that record's batch runs it, as written or as the host's `mutate.run` wraps it, a plain check in place never. The review lies
 * in the intent tree, where `tree` stands beside it, and the wrapper is of the config that record was started with. A review
 * nobody can read yet may hold one.
 */
function mayUse(tree, item, { match }) {
  // Required here, not at the top: both load the batch, and so this file.
  const { runsOne } = require('./run-review-due.cjs');
  const { recordPaths } = require('./run-review-job.cjs');
  try {
    const home = homeOf(tree);
    const { intents } = lib.readLedger(home);
    const intent = intents.find((entry) => entry.status !== 'completed' && entry.items.some((one) => one.id === item));
    const job = jobs.readJson(recordPaths(home, item).job);
    // Without a tree beside the runs of a closed set go one by one (run-owed-turn.cjs), and the first may wait in the line this session holds.
    if (job.run_owed && home === tree) return false;
    const host = hostOf(lib.readConfig(home, job.config));
    const place = (test) => commandOf(host, tree, test);
    return runsOne(home, intent, item, (entry) => {
      const { check, exit, command } = sendCheck(host, placed(host, entry, place), place);
      return (!check || exit === true) && reach(match, command) !== null;
    }, Boolean(job.run_owed));
  } catch (error) {
    return true;
  }
}

/**
 * Leave the open session `{dir, head}` of the key `hosted` to the oldest item record that waits
 * behind this one, `head` the commit its open copied; false when none waits, or when that one has no
 * run for it: it would hold the host's line and leave the session unused until its own end.
 */
function handOn(tree, hosted, { dir, head }) {
  const next = busy.records(tree).find((job) => job.ahead.some((one) => one.pid === process.pid));
  if (!next || !mayUse(tree, next.items[0], hosted)) return false;
  const left = { pid: next.pid, start: next.start, handed: true, close: hosted.close, dir, tree, head, commands: commandsOf(hosted) };
  atomicWrite(leftFor(tree, next.pid), `${JSON.stringify(left)}\n`);
  return true;
}

/** Every path that differs between `commit` and the tree, committed or not, each file by its own name and a move by both. */
function movedSince(tree, commit) {
  const list = (args) => lib.git(tree, args).split('\0').filter(Boolean);
  return [...list(['diff', '--name-only', '--no-renames', '-z', commit]), ...list(['ls-files', '--others', '--exclude-standard', '-z'])];
}

/**
 * The session the record before left to this process, `{close, dir, paths, stale}`, or null. `paths`
 * are the ledger's paths that moved since its open. `stale` says that it cannot serve this record: a path
 * outside the ledger moved too, so its copy is not the tree, or `hosted` names other commands. `hold`
 * records it in the batch's journal before its file here goes, so a kill between the two closes it.
 */
function takeOver(tree, hosted, hold) {
  const left = leftTo(tree);
  if (!left) return null;
  hold({ close: left.close, dir: left.dir });
  fs.rmSync(leftFor(tree, process.pid), { force: true });
  const paths = movedSince(tree, left.head);
  const other = Object.entries(commandsOf(hosted)).some(([key, command]) => left.commands[key] !== command);
  return { close: left.close, dir: left.dir, paths, stale: other || paths.some((rel) => !lib.inLedger(rel)) };
}

module.exports = { handOn, leftTo, takeOver, waitTurn };
