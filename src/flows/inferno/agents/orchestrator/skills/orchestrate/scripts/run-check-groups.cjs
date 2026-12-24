'use strict';

/**
 * The checks of one `run.cjs integrate` or one gate run, and `verification.groups`, which runs the
 * ones that belong together beside the others.
 *
 * Without the key every command runs after the one before it, in one host session, so a step takes the
 * sum of its suites where two of them could run side by side. The key maps a group's name to commands of
 * `verification.integrate` and `verification.finalize`, each in at most one group. A command no group
 * names runs first, in list order, as an install does that every suite reads. Then every group runs at
 * once, its commands in list order, in a process of its own (run-check-group.cjs), in the same tree and
 * log folder, with a host session of its own whose commands also get INFERNO_GROUP, the group's name.
 * The browser step of an integrate runs last, in the step's own process, once every command passed.
 *
 * Nothing about a proof changes. It is keyed by its command as without the key, and each group holds each
 * of its commands to its own two readings of the tree, or to its own session's copy (run-proofs.cjs), so
 * a command that writes what another group reads voids that green. The caller holds the whole step to
 * the tree once, after the last group ended, and writes the one verdict, which may name several reds.
 *
 * An integrate runs every command, red or not. In a gate a red among the plain commands starts no group,
 * and a red in a group ends that group at once and every other after the command it is running, whose
 * proof or red stands. A check the host's wrapper refused runs once more in its own group, unless a red
 * has stopped the gate by then.
 *
 * The step waits for all of it, blocked on one keeper (run-check-group-keeper.cjs) that ends the groups
 * when the step is stopped or killed, so none outlives the step. A group whose process died names no
 * result, and the step ends with GROUP_ENDED: never green, and no verdict for a later step to read.
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const lib = require('./run-lib.cjs');
const proofs = require('./run-proofs.cjs');
const journal = require('./run-journal.cjs');
const { readJson, sleepSync } = require('./run-jobs.cjs');
const { groupsOf } = require('./run-config-gates.cjs');
const { checkRounds, closeLeft } = require('./run-check-session.cjs');

const { RunError } = lib;
const KEEPER = path.join(__dirname, 'run-check-group-keeper.cjs');
const LAST = 'e2e';
/** How long a step waits for groups whose keeper was killed: they end themselves well within it. */
const ENDED_MS = 15000;

const passed = (entry) => entry.result === 'pass' || entry.result === 'green';

/** The line a moved check's log ends with when other groups of its step ran then. */
const besideLine = (others) => `group${others.length === 1 ? '' : 's'} ${others.join(', ')} of this step ran beside it: ` +
  'a command that writes what another group reads belongs before the groups, so leave it out of verification.groups';

/**
 * Run `list`, `[{ index, command }]`, in order in one session, and `last` after it when every one passed:
 * the whole step without groups, the commands no group names, or one group. `step` holds `selected`, the
 * config as the call named it, `dir`, the step's log folder, `force`, `landing`, and `stop`, whether a red
 * ends the list. A group also gets its name, the `others` beside it, `halted`, which says a red of
 * another group stopped the step, and `halt`, which says so to them. Returns `ran`, `[[index, result]]`,
 * the result of `last` or null, and the lines the closes left.
 */
function runList(tree, config, step, list, { last = null, group, others = [], halted, halt = () => {} } = {}) {
  const run = (command, name) => (shell) => {
    const result = proofs.runCommand(tree, config, step.selected, command, path.join(step.dir, `${name}.log`), step.force, shell, step.landing);
    if (result.moved && others.length > 0) fs.appendFileSync(result.log, `${besideLine(others)}\n`);
    return result;
  };
  const { value, notes } = checkRounds(tree, config, step.dir, (check) => {
    const ran = [];
    for (const { index, command } of list) {
      const result = check(index, run(command, index));
      if (!result) continue;
      ran.push([index, result]);
      if (step.stop && result.result === 'fail') {
        halt();
        break;
      }
    }
    return { ran, last: last && ran.every(([, result]) => passed(result)) ? check(LAST, run(last, LAST)) : null };
  }, { group, halted });
  return { ...value, notes };
}

/** Wait until no process of the groups `files` name is left, after their keeper was killed. */
function waitGone(files) {
  const lives = (file) => {
    try {
      process.kill(-Number(fs.readFileSync(`${file}.pid`, 'utf8')), 0);
      return true;
    } catch (error) {
      return error.code === 'EPERM';
    }
  };
  for (const deadline = Date.now() + ENDED_MS; files.some(lives) && Date.now() < deadline;) sleepSync(100);
}

/** What ends the step when a group has no result, or a refusal of its own; the reds the others found are named with it. */
function broken(tree, groups, answers, ends) {
  const at = answers.findIndex((answer) => !answer || answer.error);
  if (at === -1) return null;
  const { name, file } = groups[at];
  const reds = answers.flatMap((answer) => (answer && answer.ran) || []).map(([, result]) => result).filter((result) => result.result === 'fail')
    .map((result) => `; ${result.command} failed beside it -> ${result.log}`).join('');
  if (answers[at]) return new RunError(`${answers[at].error.message}${reds}`, answers[at].error.code, answers[at].error.exit);
  const { signal, code, error } = (ends && ends[at]) || {};
  const how = error ? ` did not start (${error})` : signal ? ` ended on ${signal}` : code ? ` ended (exit ${code})` : ' ended';
  // Its session is nobody's now, so it is closed here and not left holding its machine until the next step.
  const left = closeLeft(tree).map((line) => `; ${line}`).join('');
  return new RunError(`the ${name} group of this step${how} before its checks did, so they have no verdict -> ${file}.log${reds}${left}; run the step again`, 'GROUP_ENDED');
}

/** Run every group of `groups`, `[{ name, list }]`, side by side until the last one ended. Returns what runList does for each. */
function runGroups(tree, config, step, groups) {
  fs.mkdirSync(step.dir, { recursive: true });
  // The log folder is named by the second, so two steps may share it; this one is the step's own.
  const own = fs.mkdtempSync(path.join(step.dir, 'groups-'));
  const stopped = path.join(own, 'stopped');
  const placed = groups.map((group, index) => ({ ...group, file: path.join(own, `${index}-${group.name}`) }));
  for (const { name, list, file } of placed) {
    fs.writeFileSync(`${file}.json`, JSON.stringify({
      tree, config, step, list, group: name, others: groups.map((other) => other.name).filter((other) => other !== name),
      pid: process.pid, stop: stopped, result: `${file}.result.json`,
    }));
  }
  const files = placed.map(({ file }) => file);
  const kept = spawnSync(process.execPath, [KEEPER, String(process.pid), step.stop ? stopped : '-', ...files], { cwd: tree, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  if (kept.status !== 0) waitGone(files);
  const answers = files.map((file) => readJson(`${file}.result.json`));
  journal.adopt(answers.flatMap((answer) => (answer && answer.checks) || []));
  const error = broken(tree, placed, answers, kept.status === 0 ? JSON.parse(kept.stdout) : null);
  if (error) throw error;
  return answers;
}

/**
 * Run the checks of one step: `commands` in the config's order, each one `runs` keeps out reported as
 * skipped, then `last`, the browser step, when every other passed. Returns `ran`, the results in the
 * config's order, `last`, its result or null, `notes`, the lines every close left, and `refused`, the
 * results the host's wrapper ran nothing for twice.
 */
function runChecks(tree, config, { commands, runs = () => true, last = null, selected, dir, force = false, landing = [], stop = false }) {
  const step = { selected, dir, force, landing, stop };
  const list = commands.map((command, index) => ({ index, command })).filter(({ command }) => runs(command));
  const groups = Object.entries(groupsOf(config))
    .map(([name, named]) => ({ name, list: list.filter(({ command }) => named.includes(command)) })).filter((group) => group.list.length > 0);
  const plain = list.filter((entry) => !groups.some((group) => group.list.includes(entry)));
  const parts = [runList(tree, config, step, plain, { last: groups.length === 0 ? last : null })];
  const results = () => new Map(parts.flatMap((part) => part.ran));
  if (groups.length > 0) {
    if (!stop || ![...results().values()].some((entry) => entry.result === 'fail')) parts.push(...runGroups(tree, config, step, groups));
    if (last && [...results().values()].every(passed)) parts.push(runList(tree, config, step, [], { last }));
  }
  const byIndex = results();
  const ran = commands.flatMap((command, index) => (!runs(command) ? [{ command, result: 'skip' }] : byIndex.has(index) ? [byIndex.get(index)] : []));
  const end = parts.at(-1).last;
  return { ran, last: end, notes: parts.flatMap((part) => part.notes), refused: [...ran, end].filter((entry) => entry && entry.result === 'refused') };
}

module.exports = { runChecks, runList };
