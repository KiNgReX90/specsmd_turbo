#!/usr/bin/env node
'use strict';

/**
 * Planner A/B eval: plan one fixed statement at one fixed commit of one invented consumer with
 * two planner texts, on Claude Code and on Codex, two runs per arm at least, and count each run.
 *
 *   node evals/planner-ab/planner-ab.cjs run --b <source tree | patch> --out <dir>
 *     [--source <src>] [--a <source tree | patch>] [--hosts claude,codex] [--runs 2]
 *     [--hard | [--consumer <dir>] [--statement <file>]] [--timeout-min 90] [--dry]
 *   node evals/planner-ab/planner-ab.cjs build --run <dir>/runs/<run> --out <build dir>
 *     [--intent <id>] [--model <model>] [--timeout-min 180] [--dry]
 *   node evals/planner-ab/planner-ab.cjs count <dir | build dir> [--json]
 *
 * Arm A is `--source` as it is (default: this repository's src/), or `--a`. Arm B is `--b`: a
 * second source tree, or a patch made with `git diff` from the repository root or from src/,
 * applied to a copy of `--source`. A patch is the cheapest arm: change the planner text, run
 * `git diff > /tmp/change.patch`, put the text back if you like, and measure.
 *
 * `run` plans, one run after the other, and keeps every run under `<dir>/runs/<arm>-<host>-<n>/`:
 * the tree the planner left, its transcript, its frontier record and its meta. It ends with the
 * table. `run --dry` prints every command it would run and writes nothing. `count` reads a kept
 * folder into the table again, without running or writing anything: per run the model rounds,
 * the shell calls and the subcommands they batch, the output tokens, the wall time, the work
 * items planned and the frontier result, then each arm's mean on each host. It exits 1 when a
 * run could not be counted, 2 on a usage error.
 *
 * `build` builds the plan one kept Claude run left with the installed orchestrator, headless,
 * the same command for every arm (build.cjs), and ends with its count: the whole build's wall
 * time, cost, output tokens and subagents by role, then per work item the builder's rounds,
 * output tokens and wall time for the first build and each correction, the corrections and the
 * red integrate steps (count-build.cjs). `count <build dir>` counts a kept build again.
 * `build --dry` prints every step and writes nothing. A Codex build is not built yet.
 *
 * The consumer is evals/planner-ab/consumer, an invented gift card shop with its own code,
 * tests, rules and host configs; the statement is evals/planner-ab/statement.md. `--hard` plans
 * another pair, for what the shop is too easy for: evals/planner-ab/consumer-hard, the invented
 * controller of the tide gates of a harbour basin with its simulator, and
 * evals/planner-ab/statement-hard.md. A result counts only beside one on the same pair.
 */

const fs = require('node:fs');
const path = require('node:path');

const { CONSUMER, HARD_CONSUMER, HARD_STATEMENT, SRC, STATEMENT } = require('./paths.cjs');
const { ArmError } = require('./arms.cjs');
const { HOSTS } = require('./hosts.cjs');
const { RunError, dryRun, realRun } = require('./run.cjs');
const { CountError, countRuns, table } = require('./count.cjs');
const { buildDry, buildReal } = require('./build.cjs');
const { countBuild, buildTable } = require('./count-build.cjs');
const { TranscriptError } = require('./count-claude.cjs');

const USAGE = [
  'usage: planner-ab.cjs run --b <source tree | patch> --out <dir> [--source <src>] [--a <source tree | patch>]',
  '         [--hosts claude,codex] [--runs 2] [--hard | [--consumer <dir>] [--statement <file>]] [--timeout-min 90] [--dry]',
  '       planner-ab.cjs build --run <kept run> --out <dir> [--intent <id>] [--model <model>] [--timeout-min 180] [--dry]',
  '       planner-ab.cjs count <dir | build dir> [--json]',
].join('\n');

class UsageError extends Error {}

const VALUED = ['--a', '--b', '--out', '--source', '--hosts', '--runs', '--consumer', '--statement', '--timeout-min'];

function parseRun(argv) {
  const hard = argv.includes('--hard');
  if (hard && (argv.includes('--consumer') || argv.includes('--statement'))) {
    throw new UsageError('--hard names its own consumer and statement: leave --consumer and --statement out');
  }
  const pair = hard ? { consumer: HARD_CONSUMER, statement: HARD_STATEMENT } : { consumer: CONSUMER, statement: STATEMENT };
  const options = { source: SRC, ...pair, hosts: [...HOSTS], runs: 2, timeoutMin: 90, dry: false };
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    if (flag === '--hard') continue;
    if (flag === '--dry') {
      options.dry = true;
      continue;
    }
    if (!VALUED.includes(flag)) throw new UsageError(`${flag} is no option of run`);
    const value = argv[index + 1];
    if (value === undefined || value.startsWith('--')) throw new UsageError(`${flag} needs a value`);
    index += 1;
    if (flag === '--hosts') options.hosts = value.split(',').map((host) => host.trim()).filter(Boolean);
    else if (flag === '--runs') options.runs = Number(value);
    else if (flag === '--timeout-min') options.timeoutMin = Number(value);
    else options[flag.slice(2).replace(/-(\w)/g, (_, c) => c.toUpperCase())] = path.resolve(value);
  }
  if (!options.b) throw new UsageError('--b is required: the source tree or patch of the changed planner text');
  if (!options.out) throw new UsageError('--out is required: the folder the runs are kept in');
  if (!Number.isInteger(options.runs) || options.runs < 2) {
    throw new UsageError('--runs must be two runs per arm at least: one planner text gave 10 items once and 12 the next time');
  }
  if (!(options.timeoutMin > 0)) throw new UsageError('--timeout-min must be a positive number of minutes');
  if (options.hosts.length === 0 || options.hosts.some((host) => !HOSTS.includes(host))) {
    throw new UsageError(`--hosts names ${HOSTS.join(' and ')} only`);
  }
  return options;
}

const BUILD_VALUED = ['--run', '--out', '--intent', '--model', '--timeout-min'];

function parseBuild(argv) {
  const options = { timeoutMin: 180, dry: false };
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    if (flag === '--dry') {
      options.dry = true;
      continue;
    }
    if (!BUILD_VALUED.includes(flag)) throw new UsageError(`${flag} is no option of build`);
    const value = argv[index + 1];
    if (value === undefined || value.startsWith('--')) throw new UsageError(`${flag} needs a value`);
    index += 1;
    if (flag === '--timeout-min') options.timeoutMin = Number(value);
    else if (flag === '--run' || flag === '--out') options[flag.slice(2)] = path.resolve(value);
    else options[flag.slice(2)] = value;
  }
  if (!options.run) throw new UsageError('--run is required: the folder of the kept planner run whose plan is built');
  if (!options.out) throw new UsageError('--out is required: the folder the build is kept in');
  if (!(options.timeoutMin > 0)) throw new UsageError('--timeout-min must be a positive number of minutes');
  return options;
}

/** A kept build counted, or the planner runs of an eval folder. */
function countFolder(dir) {
  const meta = path.join(dir, 'meta.json');
  if (!fs.existsSync(path.join(dir, 'ab.json')) && fs.existsSync(meta) && JSON.parse(fs.readFileSync(meta, 'utf8')).kind === 'build') {
    const result = countBuild(dir);
    return { result, text: buildTable(result), ok: result.whole.finished && result.exit === 0 };
  }
  const result = countRuns(dir);
  return { result, text: table(result), ok: result.ok };
}

function main(argv) {
  const [command, ...rest] = argv;
  try {
    if (command === 'run') {
      const options = parseRun(rest);
      if (options.dry) {
        process.stdout.write(dryRun(options));
        return 0;
      }
      realRun(options);
      const result = countRuns(options.out);
      process.stdout.write(table(result));
      return result.ok ? 0 : 1;
    }
    if (command === 'build') {
      const options = parseBuild(rest);
      if (options.dry) {
        process.stdout.write(buildDry(options));
        return 0;
      }
      const counted = countFolder(buildReal(options));
      process.stdout.write(counted.text);
      return counted.ok ? 0 : 1;
    }
    if (command === 'count') {
      const json = rest.includes('--json');
      const dirs = rest.filter((arg) => arg !== '--json');
      if (dirs.length !== 1 || dirs[0].startsWith('--')) throw new UsageError('count takes one folder');
      const counted = countFolder(path.resolve(dirs[0]));
      process.stdout.write(json ? `${JSON.stringify(counted.result, null, 2)}\n` : counted.text);
      return counted.ok ? 0 : 1;
    }
    throw new UsageError(command ? `${command} is no command: run, build or count` : 'name a command: run, build or count');
  } catch (error) {
    if (error instanceof TranscriptError) {
      process.stderr.write(`${error.message}\n`);
      return 1;
    }
    if (![UsageError, ArmError, RunError, CountError].some((kind) => error instanceof kind)) throw error;
    process.stderr.write(`${error.message}\n${USAGE}\n`);
    return 2;
  }
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = { main };
