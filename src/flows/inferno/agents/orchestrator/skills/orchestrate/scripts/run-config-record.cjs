'use strict';

/**
 * The host config an intent run branch was given, kept between calls.
 *
 * Why this exists: a step reads the `--config` its own call names, else the tree's repo
 * config, and the flags of one process die with it. A later step that forgot the flag ran the
 * repo's checks on the host the run config sent elsewhere (Skoft_CRA, 2026-11-09: a local test
 * run on a reserved machine, killed for memory). The record keeps the config claim, worktree,
 * integrate or gate was last called with, per run branch, and the steps that run or prove
 * configured commands read it when their call names none.
 *
 * Keyed by the run branch in the cache dir of the primary checkout, beside the gate job, so a
 * claim on the primary (before the worktree exists) and every step inside the worktree address
 * one file. Only an `inferno-intent/<id>-<stamp>` branch records or recalls: sessions share the
 * primary checkout on the base branch, and a record there would hand one session's config to
 * the next. The config is kept as given, so a relative path resolves against each step's own
 * tree, as readConfig resolves it.
 *
 * A branch no call ever named a config for has no record, and ran on the repo config without a word. A host whose
 * runs all read another one names it once: `verification.run_config`, a path in the run's tree. A call that names
 * none, on a run branch without a record, reads that file, and is refused where the tree has none.
 *
 * On such a host every step that reads a config in a run's tree reads that one, and so does each in a tree that
 * works for the run and stands on no run branch (`runOf`): an item's own branch, a proof tree, a reviewer's copy.
 * Those read the run's record, and a file git ignores where the run's tree has it. The key is read from the
 * project's own config alone, never from the file a run names, so no file sends a run on to another one.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { branchDir, homeOf } = require('./run-state-dir.cjs');
const { LANES } = require('./run-lane-config.cjs');
const { runConfig } = require('./run-config-gates.cjs');
const { intentOf, worktreeEntries, worktreeFor } = require('./run-worktrees.cjs');
const { onTheirBases } = require('./run-base.cjs');
const { ITEM_BRANCH } = require('./run-landing.cjs');
const { loadOwnership } = require('./run-processes.cjs');
const { copiedTree } = require('./run-review-copy.cjs');
const { atomicWrite } = require('./state-store.cjs');

const VERSION = 1;

/** The steps whose calls name the config that becomes the branch's record. */
const WRITERS = new Set(['claim', 'worktree', 'integrate', 'gate']);

/**
 * The steps a run calls before its first landing. On a host that names a config for its runs, one they name instead is the
 * record while the branch has none, so the landing that follows reads what the proof was made under; it never takes the
 * place of one a step above left. On any other host they leave none, and a call reads the config it read before.
 */
const FIRST = new Set(['verify-item', 'review']);

/**
 * The steps that run or prove configured commands, so a call without `--config` reads the record. A
 * review holds a gate mark to the proof integrate minted under the recorded config and an item's proof
 * to the `real_app.prove` verify-item ran, so the three read the one config, and each call a review
 * prints carries it (run-call.cjs).
 */
const READERS = new Set(['worktree', 'integrate', 'gate', 'green', 'ship', ...LANES,
  'review', 'mutate', 'verify-item',
]);

/**
 * The other steps that read a config in a run's tree. They read the repo's when a call names none, unless the host names
 * one for its runs: a frontier, a scan or a teardown there reads what the integrate beside it does.
 */
const HOSTED = new Set([...READERS, 'frontier', 'plan-lint', 'probes', 'scan', 'doubles', 'real-app', 'cases', 'slot', 'teardown',
  'dispatch-log', 'accept-dispatch',
]);

function recordFile(tree, branch) {
  return path.join(branchDir(tree, branch), 'run-config.json');
}

function remember(tree, branch, config, step) {
  if (!intentOf(branch)) return;
  const record = { version: VERSION, branch, config, step, recorded_at: new Date().toISOString() };
  atomicWrite(recordFile(tree, branch), `${JSON.stringify(record, null, 2)}\n`);
}

/**
 * The branch's record, or null when none was written or it is of another version. A record that
 * exists but cannot be read, is cut short, or names no config path is refused: answering null
 * there would hand the step the repo config, the fallback the record exists to close.
 */
function readRecord(file, branch) {
  const unreadable = () => new lib.RunError(`the run config record ${file} for ${branch} cannot be read: pass --config <file>`, 'BAD_CONFIG');
  let body;
  try {
    body = fs.readFileSync(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw unreadable();
  }
  let record;
  try {
    record = JSON.parse(body);
  } catch {
    throw unreadable();
  }
  if (!record || typeof record !== 'object') throw unreadable();
  if (record.version !== VERSION) return null;
  if (typeof record.config !== 'string') throw unreadable();
  return record;
}

/**
 * The config recorded for the branch, or null. A recorded file that is gone is refused, never
 * answered with the repo config: that fallback is the defect the record exists to close.
 */
function recall(tree, branch) {
  if (!intentOf(branch)) return null;
  const record = readRecord(recordFile(tree, branch), branch);
  if (!record) return null;
  if (!fs.existsSync(path.resolve(tree, record.config))) {
    throw new lib.RunError(`the run config ${record.config} recorded for ${branch} is gone: pass --config <file>`, 'BAD_CONFIG');
  }
  return record.config;
}

/** What the project's own config in `tree` names for its runs, or null, as where there is no tree yet. One that does not read, or whose key has another form, is refused by the step that reads it. */
function hostKey(tree) {
  try {
    return runConfig(lib.parseYaml(fs.readFileSync(path.join(tree, lib.SPECS_DIR, 'config.yaml'), 'utf8')));
  } catch {
    return null;
  }
}

const isFile = (file) => fs.existsSync(file) && fs.statSync(file).isFile();

/** The branch of a git tree, or null when the dir is no repository (the step itself reports that). */
function branchOf(dir) {
  const branch = lib.git(dir, ['rev-parse', '--abbrev-ref', 'HEAD'], { tolerate: true });
  return branch || null;
}

/** The run the ledger of `tree` has `intent` claimed by, or null. */
function claimOf(tree, intent) {
  try {
    return lib.findIntent(lib.readLedger(tree), intent).claimed_by || null;
  } catch {
    return null; // the step refuses a ledger it needs itself
  }
}

/**
 * The run the tree `dir` on `branch` works for: its `branch`, which keeps the record, or null when nobody knows it, `home`, the
 * tree that holds its files, and `tree`, the one a step asks for. Null for a tree of no run, as the base branch's is. Off a run
 * branch stand the tree beside an intent's or the copy a reviewer has (each by its note), the run's own tree in a rebase, by the
 * note `worktree` left there, and an item's branch, checked out in the run's tree or in one of its own.
 */
function runOf(dir, branch, tree = dir) {
  if (intentOf(branch)) return { tree, branch, home: dir };
  if (branch === 'HEAD') {
    const home = [homeOf(dir), copiedTree(dir)].find((other) => other !== dir);
    if (home) return runOf(home, branchOf(home), tree);
    const { branch: opened } = loadOwnership(dir) || {};
    return intentOf(opened) ? { tree, branch: opened, home: dir } : null;
  }
  if (!branch || !branch.startsWith(ITEM_BRANCH)) return null;
  const intent = branch.slice(ITEM_BRANCH.length).split('/')[0];
  const claimed = claimOf(dir, intent);
  const open = worktreeEntries(dir).filter((entry) => intentOf(entry.branch) === intent && fs.existsSync(entry.path));
  const own = open.find((entry) => entry.branch === claimed) || open[0];
  return own ? { tree, branch: own.branch, home: own.path } : { tree, branch: claimed, home: dir };
}

/**
 * The config a step of `run` reads on a host that names `key` for its runs: the record's, else `key`. A path the step's own
 * tree lacks is read where the run's tree has it, as a file git ignores is in no other checkout.
 */
function runsOn({ tree, branch, home }, key) {
  const record = branch && readRecord(recordFile(tree, branch), branch);
  const config = record ? record.config : key;
  if (!config) return null;
  if (isFile(path.resolve(tree, config))) return config;
  if (isFile(path.resolve(home, config))) return path.resolve(home, config);
  throw new lib.RunError(record ? `the run config ${config} recorded for ${branch} is gone: pass --config <file>`
    : `verification.run_config names ${config} for the runs of this host, and ${home} has no such file: make it there, or pass --config <file>`, 'BAD_CONFIG');
}

/** The tree a step resolves its config against and the run branch it works on, or null; for `worktree` also `home`, that branch's tree once it stands. */
function target(command, args, options) {
  if (command === 'worktree') {
    const root = lib.git(options.cwd, ['rev-parse', '--show-toplevel'], { tolerate: true }) && lib.primaryRoot(options.cwd);
    if (!root || !args[0]) return null;
    const open = worktreeFor(root, args[0]);
    if (open) return { tree: root, branch: open.branch, home: open.path };
    let intent = null;
    try {
      // The claim of an intent on another base than the primary stands on is in that base's ledger (run-base.cjs).
      [intent] = onTheirBases(root, lib.readConfig(root), [lib.findIntent(lib.readLedger(root), args[0])]);
    } catch {
      return null; // the step refuses an unknown intent itself
    }
    return intentOf(intent.claimed_by) === args[0] ? { tree: root, branch: intent.claimed_by } : null;
  }
  const tree = options.tree || lib.git(options.cwd, ['rev-parse', '--show-toplevel'], { tolerate: true });
  const branch = tree ? branchOf(tree) : null;
  return branch ? { tree, branch } : null;
}

/** The config `command` reads in `at` when its call names none, or null for the repo's own. `worktree` asks for the record alone: the tree that holds the host's file may not be there yet. */
function readIn(command, at) {
  const run = command === 'worktree' ? at : runOf(at.tree, at.branch);
  const key = run && hostKey(run.home);
  if (key) return runsOn(run, command === 'worktree' ? null : key);
  return READERS.has(command) ? recall(at.tree, at.branch) : null;
}

/** Before the step: one that names no `--config` takes the branch's recorded one, else the one the host names for its runs. */
function recallInto(command, args, options) {
  if (options.config || !HOSTED.has(command)) return;
  const at = target(command, args, options);
  const config = at && readIn(command, at);
  if (config) options.config = config;
}

/** The config a ledger call reads in `tree` when it names none: on a host that names one for its runs, what the steps there read. */
const ledgerConfig = (tree) => readIn('state', { tree, branch: branchOf(tree) }) || undefined;

/** What `worktree` says of a tree whose run reads a file the host names and nobody made there yet: every step after it is refused until then. */
function toMake(tree) {
  const key = hostKey(tree);
  if (!key || isFile(path.resolve(tree, key))) return [];
  return [`verification.run_config names ${key} for this run, and ${tree} has no such file yet: make it there before the run's next step, or name --config <file> on it`];
}

/** Whether the branch has no record. One that cannot be read is there: the next step that reads it says so. */
function unrecorded(tree, branch) {
  try {
    return readRecord(recordFile(tree, branch), branch) === null;
  } catch {
    return false;
  }
}

/** After a step that returned: the `--config` its own call named becomes the branch's record, that of a `FIRST` step only while there is none, on a host that names one for its runs. */
function rememberFrom(command, options, named, result) {
  if (!named || !(WRITERS.has(command) || FIRST.has(command))) return;
  const payload = (result && result.payload) || {};
  const tree = options.tree || options.cwd;
  let branch = null;
  if (command === 'claim') branch = payload.run;
  else if (command === 'worktree') branch = payload.branch;
  else branch = branchOf(tree);
  if (branch && (WRITERS.has(command) || (hostKey(tree) && unrecorded(tree, branch)))) remember(tree, branch, named, command);
}

module.exports = { ledgerConfig, recall, recallInto, recordFile, remember, rememberFrom, toMake };
