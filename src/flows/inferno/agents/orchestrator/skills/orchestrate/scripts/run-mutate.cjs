'use strict';

/**
 * `run.cjs mutate`: the reviewer's mutant. It breaks one line of a committed file in place,
 * runs the test that should notice, and puts the line back whatever happens. With `--batch` it
 * plants every mistake of a review in one call, the Rust ones on one shared build
 * (run-mutate-batch.cjs).
 *
 * In place, because a fresh copy of the tree has no dependencies and no build cache, so a
 * mutant there costs a full install or compile. That is safe only on a clean tree, so a dirty
 * one is refused. The restore runs in a finally, a signal is held until it has run, and a run
 * killed outright leaves a journal that the next call restores from before it starts
 * (run-mutate-journal.cjs). The test runs once before the line is broken: red on the tree as it is, it
 * proves nothing, and the mutant is not written. A red run counts as caught only when the test ran and its summary
 * reports a failure: a build that failed, a file that does not parse, a killed run and a red run
 * with no failing test summary read no verdict (run-mutate-verdict.cjs). A mutant in a file the
 * host seals is resealed before the test, and the seal is put back after (run-mutate-seal.cjs).
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const journals = require('./run-mutate-journal.cjs');
const { batch } = require('./run-mutate-batch.cjs');
const { committedFile } = require('./run-mutate-entries.cjs');
const { readLog, selectsNone, verdictOf } = require('./run-mutate-verdict.cjs');
const { runHere } = require('./run-mutate-oom.cjs');
const seals = require('./run-mutate-seal.cjs');
const { commandOf, hostOf } = require('./run-mutate-host.cjs');
const { leftBehind, settle, snapshot } = require('./run-mutate-left.cjs');
const { redThere } = require('./run-mutate-check.cjs');

const { RunError } = lib;
const { afterRecovery, recoverInterrupted, sha } = journals;
const USAGE = 'usage: node run.cjs mutate --file <f> --line <n> --replace <text> --test <cmd> [--tree <dir>] [--config <file>]\n' +
  '       node run.cjs mutate --batch <file> [--tree <dir>] [--config <file>]   a JSON or YAML list of {criterion, file, line, find, replace, test}';

function target(tree, options) {
  const { rel, abs, original, lines, count } = committedFile(tree, options.file);
  const n = Number(options.line);
  if (!Number.isInteger(n) || n < 1 || n > count) throw new RunError(`--line ${options.line} is not a line of ${rel} (1 to ${count})`, 'BAD_TARGET');
  if (lines[n - 1] === options.replace) throw new RunError(`--replace leaves ${rel}:${n} as it is, so it is no mutant`, 'BAD_TARGET');
  const was = lines[n - 1];
  lines[n - 1] = options.replace;
  return { rel, abs, n, was, original, mutant: Buffer.from(lines.join('\n'), 'utf8') };
}

function single(options) {
  if (!options.file || !options.line || options.replace === undefined || !options.test) {
    throw new RunError(USAGE, 'BAD_ARGS', 1);
  }
  const tree = options.tree || lib.repoRoot(options.cwd);
  const config = lib.readConfig(tree, options.config);
  const sealed = seals.sealOf(config);
  const host = hostOf(config);
  const out = recoverInterrupted(tree);
  const dirty = lib.dirtyPaths(tree);
  if (dirty.length > 0) {
    throw new RunError(afterRecovery(out,
      `refusing to mutate a dirty tree: ${dirty.slice(0, 5).join(', ')} is uncommitted. Mutate once the tree is clean.`), 'DIRTY');
  }
  const { rel, abs, n, was, original, mutant } = target(tree, options);
  // What git calls changed before the first write, so a path the test command wrote is named after.
  const before = snapshot(tree);
  const journal = journals.journalPath(tree);
  fs.mkdirSync(path.dirname(journal), { recursive: true });
  const line = { line: n, original: was, replace: options.replace, before: sha(original) };
  const entry = { file: rel, ...line, mutant: sha(mutant), ...journals.owner(), seal: { running: null, paths: [] } };
  const logs = `mutate-${lib.stamp()}-${process.pid}`;
  const ctx = {
    tree,
    seal: entry.seal,
    save: () => fs.writeFileSync(journal, `${JSON.stringify(entry)}\n`),
    log: (label) => path.join(path.dirname(journal), `${logs}-${label}.log`),
    // A reseal that rewrote the mutant itself leaves other bytes, which recovery must know as the mutant.
    rehash: (_rel, hash) => {
      entry.mutant = hash;
    },
  };
  ctx.save();
  const release = journals.holdSignals();
  const test = (log) => (host.run ? lib.runShell : runHere)(commandOf(host, tree, options.test), tree, log, { wrap: !host.run });
  let run = null;
  let green = false;
  let unsealed = null;
  let failed = [];
  try {
    // First on the tree as it is, under the journal that keeps any other mutate out: not green there, no mutant is written.
    run = test(ctx.log('asis'));
    green = run.code === 0 && !run.signal && !selectsNone(readLog(run.log), config);
    if (green) {
      fs.writeFileSync(abs, mutant);
      unsealed = seals.reseal(ctx, sealed, [rel], 'mutant');
      run = unsealed ? null : test(path.join(path.dirname(journal), `${logs}.log`));
    }
  } finally {
    failed = [journals.restore(tree, rel, abs, original), ...seals.unseal(ctx)].filter(Boolean);
    if (failed.length === 0) fs.rmSync(journal, { force: true });
    release();
  }
  if (failed.length > 0) return { exit: 2, payload: { restored: false, file: rel, line: n, failed }, out: [...out, ...failed] };
  return settle(outcome(out, options, { rel, abs, n, checks: host.checks, config, asIs: !green }, unsealed, run), leftBehind(tree, before));
}

/** The verdict of a mutant whose files are all back: no verdict, or caught yes or no. */
function outcome(out, options, { rel, abs, n, checks, config, asIs = false }, unsealed, run) {
  const at = `${rel}:${n}`;
  if (unsealed) {
    return {
      // A reseal a signal or the timeout ended is this machine's failure; one that refused the mutant is the mutant's.
      exit: unsealed.signal ? 2 : 0,
      payload: { caught: null, why: unsealed.why, file: rel, line: n, test: options.test, code: unsealed.code, log: unsealed.log },
      out: [...out, `no verdict: ${unsealed.why}`, `  mutant ${at}`, `  reseal exit ${unsealed.code} -> ${unsealed.log}`],
    };
  }
  if (!run || run.signal) {
    const how = run ? `ended on ${run.signal}` : 'never ran';
    return { exit: 2, payload: { file: rel, line: n, signal: run && run.signal }, out: [...out, `the test ${how}, so there is no verdict; ${at} is restored`] };
  }
  const read = verdictOf(run, readLog(run.log), abs, { rel, test: options.test, checks, config });
  const verdict = asIs && read.caught ? { caught: null, why: redThere(run) } : read;
  const said = verdict.caught === null ? `no verdict: ${verdict.why}` : `caught ${verdict.caught ? 'yes' : 'no'}`;
  return {
    // A killed or refused run is the machine's failure, not the mutant's; a build that failed is the mutant's.
    exit: verdict.caught === null && /^(?:killed|refused)\b/.test(verdict.why) ? 2 : 0,
    payload: { caught: verdict.caught, why: verdict.why, file: rel, line: n, test: options.test, code: run.code, log: run.log },
    out: [...out, said, `  mutant ${at}`, `  test exit ${run.code} -> ${run.log}`],
  };
}

function mutate(options) {
  if (options.batch !== undefined) {
    if (options.file || options.line || options.replace !== undefined || options.test) throw new RunError(USAGE, 'BAD_ARGS', 1);
    return batch(options);
  }
  return single(options);
}

module.exports = { afterRecovery, mutate, recoverInterrupted };
