'use strict';

/**
 * `verification.refused`: the line a host's wrapper prints when it ran nothing. A wrapper whose
 * machine did not answer, or whose session slot was gone, exits non-zero, and a check read only by
 * its exit was a failed check: integrate printed FAIL and sent the builder after a machine fault,
 * and the gate read a red. With the key, a check that exits non-zero with a last line the regex
 * matches, or that ran in a session whose open did so, is no verdict. It mints no proof
 * and runs once more in a fresh session (`checkRounds`, run-check-session.cjs); a second refusal
 * ends the step with its own exit (NO_VERDICT, run-exit.cjs) and the line `noVerdictLine` builds,
 * under the wrapper's own: a wrapper also refuses for a setup its caller has to repair first, and only
 * its line knows which command does that.
 * A non-zero exit without such a line is a failed check as before, and a host without the key
 * sees no change.
 *
 * A refusal is read only where a wrapper writes one: the run's last non-empty line, past blank
 * lines, carriage returns and colour codes, never a line before it, since a suite whose tests
 * print a refusal line as a fixture and then fail is a red. `verification.refused_exit`, the exit
 * code the wrapper ends a refusal with, narrows it to that exit; without it any non-zero exit counts.
 *
 * The regex is read per line, so `^` and `$` hold a line. One an empty line matches would read
 * every failed check as refused, so it is refused, as `mutate.wrapped` is (run-mutate-host.cjs).
 * A leaf: it loads no script that loads the config reader.
 */

const fs = require('fs');

const { RunError } = require('./run-error.cjs');

/** The most lines the runner prints of one answer (lib.capLines). */
const MAX_LINES = 30;

/** Refuse a `verification.refused` or `verification.refused_exit` this runner cannot use, naming the file. */
function validateRefused(verification, file) {
  validateRefusedExit(verification, file);
  const value = verification.refused;
  if (value === undefined) return;
  const bad = (what) => new RunError(`verification.refused in ${file} must be ${what}.`, 'BAD_CONFIG');
  if (typeof value !== 'string' || value.trim() === '') throw bad('a non-empty regex');
  let regex;
  try {
    regex = new RegExp(value);
  } catch (error) {
    throw bad(`a regex (${error.message})`);
  }
  if (regex.test('')) throw bad('a regex that an empty line does not match, or every failed check reads as refused');
}

/** Refuse a `verification.refused_exit` that is no exit code, or that stands without `verification.refused`. */
function validateRefusedExit(verification, file) {
  const value = verification.refused_exit;
  if (value === undefined) return;
  const key = `verification.refused_exit in ${file}`;
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value) || Number(value) > 255) {
    throw new RunError(`${key} must be an exit code from 1 to 255: "refused_exit: 75" under verification:.`, 'BAD_CONFIG');
  }
  if (verification.refused === undefined) {
    throw new RunError(`${key} needs verification.refused, the line the host's wrapper prints when it ran nothing.`, 'BAD_CONFIG');
  }
}

/** The refusal regex a config names, or null without the key. */
function refusedOf(config) {
  const value = config.verification && config.verification.refused;
  return typeof value === 'string' ? new RegExp(value) : null;
}

/** The bytes `log` holds now, so a later read takes only what one run wrote after it. */
function logSize(log) {
  try {
    return fs.statSync(log).size;
  } catch (error) {
    return 0;
  }
}

/**
 * The last line `log` holds from byte `from` on with more than blanks, its colour codes cut and a
 * carriage return read as a line's end, or '' when there is none, a line no refusal regex matches.
 */
function lastLine(log, from) {
  let text = '';
  try {
    text = fs.readFileSync(log).subarray(from).toString('utf8');
  } catch (error) {
    // A run that wrote no log printed no line.
  }
  return text.replace(/\x1b\[[0-9;]*m/g, '').split(/[\r\n]+/).reverse().find((line) => line.trim() !== '') || '';
}

/**
 * The refusal line a run that ended with `code` wrote to `log` from byte `from` on: its last
 * non-empty line, when the config names a refusal, the line matches it and `code` is the refusal
 * exit (any non-zero one without `refused_exit`); else null. Every reader of a refusal reads it here.
 */
function refusal(config, code, log, from) {
  const regex = refusedOf(config);
  if (!regex || code === 0) return null;
  const exit = config.verification.refused_exit;
  if (exit !== undefined && code !== Number(exit)) return null;
  const line = lastLine(log, from);
  return regex.test(line) ? line : null;
}

/**
 * Run `command` with `shell` (lib.runShell, or a host session's) and read whether the host's wrapper
 * refused it: `run` as the shell returned it, `from`, the byte of `log` this run's output starts at,
 * and `line`, its refusal line (`refusal`), null for a run with a verdict or without the key. `rest` goes to `shell` after the log. Integrate, the gate and verify-item read
 * a refusal only here.
 */
function readRun(config, shell, command, cwd, log, ...rest) {
  const from = logSize(log);
  const run = shell(command, cwd, log, ...rest);
  return { run, from, line: refusal(config, run.code, log, from) };
}

/**
 * The last line of a step whose checks got no verdict twice: what is known of it, and the call that runs it again.
 * `said` is whether a line of the wrapper stands above; a result an older runner wrote may hold none.
 */
function noVerdictLine(list, count, total, again, said) {
  const why = said ? 'Its own line above says why, and where that line names a command, that command goes first' : 'It left no line that says why';
  return `${count} of ${total} ${list} check(s) got no verdict: the host's wrapper ran nothing, twice, which is no fault of the code. ${why}; run the step again: ${again}`;
}

/**
 * `lines` cut at their end to `room` (lib.capLines), with one of the wrapper's own among them, since the last
 * line of the answer points at it: where the cut took every one, the first stands last here. `refused` holds
 * that line of each check the wrapper refused, or nothing for one whose result has none.
 */
function capAbove(lines, refused, room) {
  // Required here: run-lib.cjs loads this file.
  const { capLines } = require('./run-lib.cjs');
  const said = refused.filter(Boolean);
  const above = capLines(lines, room);
  if (said.length === 0 || said.some((line) => above.includes(line))) return above;
  return [...(room > 1 ? capLines(lines, room - 1) : []), said[0]];
}

/**
 * What such a step prints: its `lines`, and `noVerdictLine` under them. An answer is cut at its end to the lines the
 * runner prints, so what stands above is cut here, to leave the last line its place. `room` is what the
 * step has of those lines, less than all where it prints others around these.
 */
function noVerdictOut(lines, list, refused, total, again, room = MAX_LINES) {
  return [...capAbove(lines, refused, room - 1), noVerdictLine(list, refused.length, total, again, refused.some(Boolean))];
}

module.exports = { MAX_LINES, capAbove, logSize, noVerdictOut, readRun, refusal, validateRefused };
