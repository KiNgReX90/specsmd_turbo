'use strict';

const fs = require('fs');
const path = require('path');
const { createHash } = require('crypto');
const lib = require('./run-lib.cjs');
const { readRun } = require('./run-check-refused.cjs');
const { baseScoped, rewritesOf } = require('./run-config-gates.cjs');
const { aliveLine, besides } = require('./run-moved-by.cjs');
const { entriesOf, movedPaths, namePaths, readTree, readsBase, rewriteLine, takes } = require('./run-tree-read.cjs');

const DEFAULT_CONFIG = `${lib.SPECS_DIR}/config.yaml`;
const digest = (value) => createHash('sha256').update(value).digest('hex');

/**
 * Hash the effective code contents under a command's globs, a ledger path only where one of them
 * names it (`takes`). With `exact`, the scope is a list of literal paths instead and never holds a
 * ledger path, which is how an item review binds exactly the files it read: a glob without a
 * slash would match the same name in every folder. A file `options.skip`
 * returns true for is left out, which is how the intent review leaves out a kb the base synced.
 * With `options.ref` it hashes that commit as committed, with no working-tree file on top, and
 * with `options.reading` the tree as that reading holds it (run-tree-read.cjs), not as it stands now.
 */
function scopeHash(tree, scope, options = {}) {
  const inScope = (file) => (options.exact ? !lib.inLedger(file) && scope.includes(file) : takes(scope, file));
  const included = (file) => inScope(file) && !(options.skip && options.skip(file));
  const entries = options.reading
    ? [...options.reading.entries].filter(([file]) => included(file)) : [...entriesOf(tree, included, options.ref)];
  const sorted = entries.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  return digest(JSON.stringify([scope ? [...scope].sort() : null, sorted]));
}

const REVOKED = '.flake-revoked.json';
const revokedIn = new Set();

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    return null;
  }
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const pending = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(pending, `${JSON.stringify(value)}\n`);
  fs.renameSync(pending, file);
}

/** Every gate-job.result.json under the cache dir: a branch name holds slashes, so the walk recurses. */
function gateResults(dir) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (error) { return []; }
  return entries.flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'green-commands' ? [] : gateResults(full);
    return entry.name === 'gate-job.result.json' ? [full] : [];
  });
}

/**
 * A rerun that went green once minted an ordinary proof for a red command. Each gate result that
 * names a flake has the proof it minted (same command, branch and seconds) deleted, once: the
 * handled result is listed in green-commands/.flake-revoked.json, so a proof a later green run
 * mints with the same three values stands. A result file is never rewritten, because a new
 * `gate --detach` reopens that path for writing.
 */
function revokeFlakeProofs(tree) {
  const cache = lib.cacheDir(tree);
  if (revokedIn.has(cache)) return;
  revokedIn.add(cache);
  const greens = path.join(cache, 'green-commands');
  const ledger = path.join(greens, REVOKED);
  const handled = readJson(ledger);
  const done = Array.isArray(handled) ? handled : [];
  const seen = (result, log) => done.some((entry) => entry && entry.result === result && entry.log === log);
  const pending = [];
  for (const file of gateResults(cache)) {
    const result = readJson(file);
    if (!result || !Array.isArray(result.results)) continue;
    for (const entry of result.results) {
      if (entry && entry.result === 'flake' && !seen(file, entry.log)) pending.push({ file, branch: result.branch, entry });
    }
  }
  if (pending.length === 0) return;
  let proofFiles;
  try { proofFiles = fs.readdirSync(greens, { withFileTypes: true }).filter((entry) => entry.isFile()); } catch (error) { proofFiles = []; }
  for (const { file, branch, entry } of pending) {
    for (const proof of proofFiles) {
      const full = path.join(greens, proof.name);
      const record = readJson(full);
      if (record && record.command === entry.command && record.branch === branch && record.seconds === entry.seconds) {
        fs.rmSync(full, { force: true });
      }
    }
    done.push({ result: file, log: entry.log });
  }
  writeJson(ledger, done);
}

/** The globs a command is scoped to by `finalize_scopes`, or undefined for one that reads the whole tree. */
const scopeOf = (config, command) =>
  config.verification && config.verification.finalize_scopes && config.verification.finalize_scopes[command];

/**
 * What a proof's `read` holds since a proof is of the bytes its command read. A record without it was
 * filed under the tree as it stood beside the run, and a false one looks like a true one, so none is read.
 */
const READ = 2;

/**
 * A command's proof, keyed by its `finalize_scopes` entry unless the caller names a scope, as a lane
 * does, and by the merge base it reads when the config lists it in `base_scoped`. Any other command
 * keeps the key it always had, so none of its proofs goes stale. With a `reading` (run-tree-read.cjs)
 * it is the proof of the tree as that reading holds it, else of the tree as it stands.
 */
function commandProof(tree, config, selected, command, scope = scopeOf(config, command), reading = null) {
  revokeFlakeProofs(tree);
  const file = path.relative(tree, path.resolve(tree, selected || DEFAULT_CONFIG));
  const hash = scopeHash(tree, scope, { reading });
  const bound = baseScoped(config).includes(command) ? (reading ? reading.bound : readsBase(tree, config)) : null;
  const key = digest(JSON.stringify(bound ? [command, file, hash, bound.base] : [command, file, hash]));
  return { command, config: file, hash, ...bound, file: path.join(lib.cacheDir(tree), 'green-commands', key) };
}

function readProof(proof) {
  try {
    const record = JSON.parse(fs.readFileSync(proof.file, 'utf8'));
    return record.read === READ &&
      record.command === proof.command && record.config === proof.config && record.hash === proof.hash && record.base === proof.base &&
      Number.isFinite(record.seconds) && record.seconds >= 0 && Number.isFinite(Date.parse(record.stamp)) &&
      typeof record.branch === 'string' ? record : null;
  } catch (error) {
    return null;
  }
}

/**
 * File `proof` as earned in `seconds`: only for a run that exited 0 on exactly the bytes the proof is keyed by. A command's
 * holds its `log` too, which a review dispatch names (run-green.cjs); one the released flow wrote holds none.
 */
function mint(tree, proof, seconds, log) {
  const { file, rerun, ...identity } = proof;
  writeJson(file, { ...identity, read: READ, stamp: new Date().toISOString(), seconds, log, branch: lib.currentBranch(tree) });
}

/** Whose work wrote `paths` while a command ran, as the field a failed result carries when somebody else's did. */
function besideOf(tree, paths, landing) {
  const beside = besides(tree, paths, landing);
  return beside.length > 0 ? { beside } : {};
}

/** The paths written since `before`, or none when what a red run left cannot be read: a red is told all the same. */
function writtenSince(tree, config, before, scope, rewrites) {
  try {
    return movedPaths(before, readTree(tree, config), scope, rewrites);
  } catch (error) {
    if (error instanceof lib.RunError) return [];
    throw error;
  }
}

/**
 * What a green ends as when its inputs moved: a red that is no verdict on the code, its log naming
 * the paths written, what else ran in the tree and `lines`, what to do. `beside` says whose they are.
 */
function movedRun(tree, landing, { command, log, seconds }, paths, when, ...lines) {
  fs.mkdirSync(path.dirname(log), { recursive: true });
  const written = `written ${when}: ${namePaths(paths) || 'the config, or the merge base it reads'}`;
  fs.appendFileSync(log, `\n${[written, aliveLine(tree), ...lines].filter(Boolean).join('\n')}\n`);
  return { command, result: 'fail', seconds, log, moved: true, ...besideOf(tree, paths, landing) };
}

/** The line that names `verification.rewrites` for paths a session's open wrote with the bytes they held, or null, and why a hard link is no such rewrite. */
function openRewrites(copy, paths, command) {
  const line = rewriteLine(copy.before, copy.after, paths, command, 'the open of the session');
  return line && `${line}; an open that hard-links the tree has to copy it instead, since an edit in place reaches both`;
}

/**
 * Only a successful command can mint a proof, and only of the bytes it read. `force` reruns a command
 * whose proof still holds, and revokes that proof first so a run that never finishes cannot
 * leave the old success standing. `shell` runs the command as lib.runShell does, which a host
 * session replaces (run-check-session.cjs); the proof is keyed the same either way. A run that
 * exits non-zero with the host's `verification.refused` line in what it wrote is `refused`: the
 * wrapper ran nothing, so it is no verdict and no failure (run-check-refused.cjs). A failure
 * carries the `hash` of the inputs it was red on, by which a later step knows it runs that red
 * again (run-gate-rerun.cjs).
 *
 * Which bytes a command read depends on where it ran. Here it read the tree while it ran, so a path
 * of its scope that differs or was written between its start and its end, its bytes back or not,
 * makes its green `moved`, which files nothing; `verification.rewrites` names the paths a command
 * writes itself with the bytes they hold. In a host session it read the copy the session's open made
 * (`shell.copyOf`): its green is filed under the tree at that open, whatever the tree holds by then,
 * and when a path of its scope moved during the open it runs nothing and is `moved` too, since
 * nobody can tell whether the copy holds the write. An open that moves the change time of files on
 * every run, as a chmod or a hard link does, has the same way on: `verification.rewrites` names those
 * paths, and one whose bytes differ stays moved. A hard link gives the copy the tree's own bytes, so an
 * edit in place after the open reaches the check, which the line for such a move says.
 *
 * A red stays a red. One of a command that ran here is held to the same two readings all the same:
 * a path written while it ran by another's work, a dispatch of none of the `landing` items or a
 * record beside it, is named with its owner under `beside`, since that write may be the red's cause.
 */
function runCommand(tree, config, selected, command, log, force = false, shell = lib.runShell, landing = []) {
  const scope = scopeOf(config, command);
  const before = readTree(tree, config);
  let proof = commandProof(tree, config, selected, command, scope, before);
  const previous = readProof(proof);
  if (previous && !force && !proof.rerun) return { command, result: 'green', seconds: previous.seconds, stamp: previous.stamp };
  fs.rmSync(proof.file, { force: true });
  const copy = shell.copyOf ? shell.copyOf(command) : null;
  if (copy) {
    const paths = movedPaths(copy.before, copy.after, scope, rewritesOf(config, command));
    proof = commandProof(tree, config, selected, command, scope, copy.before);
    if (paths.length > 0 || commandProof(tree, config, selected, command, scope, copy.after).file !== proof.file) {
      return movedRun(tree, landing, { command, log, seconds: 0 }, paths, 'while the host session opened, so nobody knows which bytes its copy holds',
        openRewrites(copy, paths, command), 'verification inputs changed before the command could run, so it did not run. Run it again.');
    }
    fs.rmSync(proof.file, { force: true });
  }
  const { run, line } = readRun(config, shell, command, tree, log);
  if (line) return { command, result: 'refused', seconds: run.seconds, log: run.log, line };
  if (run.code !== 0) {
    const written = copy ? [] : writtenSince(tree, config, before, scope, rewritesOf(config, command));
    return { command, result: 'fail', seconds: run.seconds, log: run.log, hash: proof.hash, ...besideOf(tree, written, landing) };
  }
  if (!copy) {
    const now = lib.readConfig(tree, selected);
    const after = readTree(tree, now);
    const paths = movedPaths(before, after, scope, rewritesOf(config, command));
    if (paths.length > 0 || commandProof(tree, now, selected, command, scopeOf(now, command), after).file !== proof.file) {
      return movedRun(tree, landing, { command, log, seconds: run.seconds }, paths, 'while the command ran', rewriteLine(before, after, paths, command),
        'verification inputs changed while the command ran. Run it again.');
    }
  }
  mint(tree, proof, run.seconds, run.log);
  return { command, result: 'pass', seconds: run.seconds };
}

/**
 * Whether the tree moved under a step: what its checks read, `scope`, no longer hashes as at the
 * step's start, or a command of `results` that passed or read green has no proof of the tree as it
 * stands. An edit that stood only while one command ran, and was gone before the step ended, moves
 * no hash and no other command, and that command's green is of the edited bytes.
 */
function movedUnder(tree, config, selected, { scope, started }, results) {
  const now = readTree(tree, config);
  return scopeHash(tree, scope, { reading: now }) !== started || results
    .filter((entry) => entry.result === 'pass' || entry.result === 'green')
    .some((entry) => !readProof(commandProof(tree, config, selected, entry.command, scopeOf(config, entry.command), now)));
}

module.exports = { commandProof, mint, movedUnder, readProof, revokeFlakeProofs, runCommand, scopeHash };
