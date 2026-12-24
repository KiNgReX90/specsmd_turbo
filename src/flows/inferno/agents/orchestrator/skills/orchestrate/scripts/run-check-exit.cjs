'use strict';

/**
 * A check or a diagnosis probe the host sends to its test machine, whose verdict is what it did
 * there. A session may run on a machine where heavy work must not run, and a check mutant
 * (run-mutate-check.cjs) and a diagnosis probe (run-probes.cjs) run in place, bare. An entry of
 * `mutate.checks` that reads `{match, exit: true}` names the ones that go through the host's wrapper
 * instead: a check through `mutate.run`, and through `mutate.session` where its match reaches the
 * placed command, and a probe through `verification.run`, or `mutate.run` without it.
 *
 * A wrapper has ways of its own to fail. A sync that broke ends 2, a connection that dropped ends
 * 255, and read by its exit alone each would be a red check, a caught mutant. So the exit is never
 * the wrapper's: the shell that runs the command prints it, on a line with a word drawn for that run,
 * which no text in the tree can hold. A log without that line has no verdict, and the entry is marked
 * `unrun`, so it stays owed. A kill and the host's `verification.refused` line are read before it.
 * The same shell prints a line before the command, so a probe's text is what stands between the two,
 * whatever the wrapper prints around it. The command's error stream joins its output, which holds
 * the two in the order they came.
 *
 * What no entry names still runs here. Past `inPlace.seconds` it is named once, so the host learns
 * which command its config forgot.
 */

const crypto = require('crypto');

const { refusal } = require('./run-check-refused.cjs');
const { hostOf, startsWrapped, wrapperOf } = require('./run-mutate-host.cjs');
const { readLog, verdictOf } = require('./run-mutate-verdict.cjs');

/** The cap of a `probes:` entry, and what a check or a diagnosis probe may take on this machine before it is named. */
const inPlace = { seconds: 60 };
const MARK = 'inferno-check';

/** Whether an entry with `exit: true` among `checks` names `command`. */
const named = (checks, command) => checks.some((entry) => entry.exit && entry.match.test(command));

/** Entry `e`, with the command it goes to the host as when the host names its check; any other entry as it is, and a refused one stays refused. */
function sendCheck(host, e, commandOf) {
  if (!e.check || !named(host.checks, e.test)) return e;
  return { ...e, command: commandOf(e.test), exit: true };
}

/** The shell text that runs `command` between its two lines; the line end closes a comment `command` may end in. */
const between = (command, word) =>
  `echo "${MARK} ${word} start"; ( ${command}\n) 2>&1; code=$?; echo "${MARK} ${word} $code"; exit $code`;

/**
 * Run `command` by `run(text)`, which places the shell text and returns the run, and read its own
 * answer: `run` with the command's exit as its `code`, and `printed`, what the command printed,
 * undefined when its log lost the first line. A run a signal or a kill ended comes back as it is, and
 * `lost` says why any other log holds no answer.
 */
function ask(command, config, run) {
  const word = crypto.randomBytes(8).toString('hex');
  const ran = run(between(command, word));
  if (ran.signal || /^killed\b/.test(verdictOf(ran, '', null).why || '')) return { run: ran };
  const refused = refusal(config, ran.code, ran.log, 0);
  if (refused) return { run: ran, lost: `refused by the host's wrapper (exit ${ran.code}): ${refused}` };
  const text = readLog(ran.log);
  const last = new RegExp(`${MARK} ${word} (\\d+)\\r?$`, 'm').exec(text);
  if (!last) return { run: ran, lost: `the host's wrapper ended before the command did (exit ${ran.code} -> ${ran.log})` };
  const first = new RegExp(`${MARK} ${word} start\\r?$`, 'm').exec(text);
  return { run: { ...ran, code: Number(last[1]) }, printed: first ? text.slice(first.index + first[0].length, last.index).trim() : undefined };
}

/**
 * Where a diagnosis probe runs: `wrapper` when the host names it, else `here`, whether it runs on
 * this machine. One written behind the host's wrapper by hand runs as written, and not here.
 */
function placeOf(config, probe) {
  const host = hostOf(config);
  const wrappers = [wrapperOf(config.verification), host.run].filter(Boolean);
  if (wrappers.some((one) => startsWrapped(one, probe))) return { wrapper: null, here: false };
  return named(host.checks, probe) ? { wrapper: wrappers[0], here: false } : { wrapper: null, here: true };
}

/** Add the line that names `command` to `notes`, once, when its run on this machine took past the limit. */
function nameSlow(notes, command, seconds, config) {
  if (!(seconds > inPlace.seconds) || notes.some((line) => line.startsWith(`${command} ran `))) return;
  notes.push(`${command} ran ${seconds} s on this machine: name it under mutate.checks with exit: true${hostOf(config).run ? '' : ', beside mutate.run'}`);
}

module.exports = { ask, inPlace, nameSlow, placeOf, sendCheck };
