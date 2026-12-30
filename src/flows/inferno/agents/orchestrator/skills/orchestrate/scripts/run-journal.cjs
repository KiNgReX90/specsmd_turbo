'use strict';

/**
 * The runner's journal: what each `run.cjs` call did, each call of the ledger's writer that was made at
 * state-transition.cjs itself, and when each detached job started and ended.
 *
 * Why this exists: a step prints its answer and exits, and its logs, its job files and its results
 * sit in the branch's folder, which a host's ship cleanup removes. After a ship nothing said when a
 * gate, a lane or a record ran or how it ended, and a transcript shows the exit of the shell a call
 * was piped through, not the step's.
 *
 * One JSON object a line in `<cache>/journal/<UTC day>.jsonl`, the day the line was written, outside
 * every branch folder:
 *
 *   {event: 'call', t, step, argv, tree, branch, head, exit, ms, code, err, next, checks, job}
 *   {event: 'started', t, job, pid, tree, branch, head}
 *   {event: 'ended', t, job, pid, tree, branch, head, exit, ms, result}
 *
 * A call of the writer has `script` beside its step, `state-transition.cjs`, and one of `run.cjs` has
 * none, so neither reads as the other's. `t` is when the call started, or when the event happened;
 * `head` is the commit the call started on; `code` and `err` are its refusal; `next` is the call it
 * printed to run next; `checks` holds each shell command it ran, with its start, end, seconds, exit and
 * log, and what stays of that log, which goes at ship (run-journal-log.cjs): under `waited` the first and
 * the last two lines `verification.waited` matches, and under `said`, of a check that did not end 0, up
 * to three lines that say what failed. A red of `mutate`, `probes` or `review` is the answer they ask for
 * and keeps no `said`. `job` names the detached job the call ran as. A job killed outright leaves its
 * `started` line alone.
 *
 * It never costs a step: every read and write here is dropped in silence when it fails, a call
 * outside a repository has no cache folder and writes nothing, and SPECSMD_INFERNO_JOURNAL=off turns
 * it off. A line holds words a person typed and lines a check printed, so a day file is the user's
 * alone (0600) and no step prints it. A day file that reached 8 MB takes one `capped` line and no
 * more, and the first write of a day drops the files older than 14 days. Nothing reads a proof from it.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { RUNNER } = require('./run-call.cjs');
const { kept } = require('./run-journal-log.cjs');

const { RunError } = lib;

const CAP_BYTES = 8 * 1024 * 1024;
const KEPT_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;
const ARG_CHARS = 200;
const TEXT_CHARS = 300;
const DAY_FILE = /^\d{4}-\d{2}-\d{2}\.jsonl$/;
/** The steps a red is the wanted answer of, a caught mutant or a probe: what it said would only fill the day file. */
const RED_WANTED = ['mutate', 'probes', 'review'];

/** The detached job a process runs as, handed over by the call that started it. */
const JOB_ENV = 'SPECSMD_INFERNO_JOB';

/** This process's call from `begin` on, or null where nothing is journalled. */
let open = null;

const cut = (text, max = TEXT_CHARS) => String(text).slice(0, max);
const iso = (ms) => new Date(ms).toISOString();

/** Run `work` and drop whatever it throws: the journal never costs a step. */
function quiet(work) {
  try {
    return work();
  } catch (error) {
    return null;
  }
}

/** The journal's folder for the repository `tree` is in; throws outside a repository. */
const journalDir = (tree) => path.join(lib.cacheDir(tree), 'journal');

/** Append `entry` to the day file of `now` as one whole line; the first write of a day drops the old files. */
function append(dir, entry, now = Date.now()) {
  const day = iso(now).slice(0, 10);
  const file = path.join(dir, `${day}.jsonl`);
  fs.mkdirSync(dir, { recursive: true });
  const known = quiet(() => fs.statSync(file));
  if (!known) {
    const oldest = iso(now - KEPT_DAYS * DAY_MS).slice(0, 10);
    for (const name of fs.readdirSync(dir)) {
      if (DAY_FILE.test(name) && name.slice(0, 10) < oldest) fs.rmSync(path.join(dir, name), { force: true });
    }
  }
  const size = known ? known.size : 0;
  if (size >= CAP_BYTES) return;
  const line = `${JSON.stringify(entry)}\n`;
  const full = size + Buffer.byteLength(line) >= CAP_BYTES;
  fs.appendFileSync(file, full ? `${line}${JSON.stringify({ event: 'capped', t: iso(now) })}\n` : line, { mode: 0o600 });
}

/** The arguments after the step, each cut, the paths of --changed-paths as their count. */
function argvOf(argv) {
  return argv.map((arg, at) => {
    if (argv[at - 1] !== '--changed-paths') return cut(arg, ARG_CHARS);
    const paths = quiet(() => JSON.parse(arg));
    return Array.isArray(paths) ? `${paths.length} path(s)` : cut(arg, ARG_CHARS);
  });
}

/** The value `argv` gives `--tree`, resolved, or the current folder. */
function treeIn(argv) {
  const at = argv.indexOf('--tree');
  return at !== -1 && argv[at + 1] ? path.resolve(argv[at + 1]) : process.cwd();
}

/** The tree, branch and head at `dir`; a detached tree's branch reads HEAD. Throws outside a repository. */
function placeAt(dir) {
  const tree = lib.repoRoot(dir);
  const [head, branch] = lib.gitLines(tree, ['rev-parse', 'HEAD', '--abbrev-ref', 'HEAD'], { tolerate: true });
  return { dir: journalDir(tree), tree, branch: branch || null, head: head || null };
}

/**
 * Open this process's journal, once, before the step runs, since a ship removes the tree it names.
 * A job writes its `started` line here. A `--tree` that is no tree is journalled where the call was made.
 * A program other than run.cjs names itself as `script`, and `folderIn` gives the folder `argv` works in.
 */
function begin(argv, { script = null, folderIn = treeIn } = {}) {
  const handed = process.env[JOB_ENV];
  // Dropped at once, so nothing this process starts reads itself as the job.
  delete process.env[JOB_ENV];
  if (process.env.SPECSMD_INFERNO_JOURNAL === 'off') return;
  const place = quiet(() => placeAt(folderIn(argv))) || quiet(() => placeAt(process.cwd()));
  if (!place) return;
  const { dir, ...at } = place;
  const job = handed ? quiet(() => JSON.parse(handed)) : null;
  open = { dir, at, script, argv, job, began: Date.now(), clock: performance.now(), checks: [], options: {}, answer: {} };
  if (job) quiet(() => append(dir, { event: 'started', t: iso(open.began), job: job.name, pid: process.pid, ...at }));
}

/** The options the step runs with, for the config its checks read. */
function runsWith(options) {
  if (open) open.options = options;
}

/** The environment a job named after its job file is started with, so its own process journals it. */
function jobEnv(paths) {
  const name = path.basename(paths.job, '.json').replace(/-job$/, '');
  return { ...process.env, [JOB_ENV]: JSON.stringify({ name, result: paths.result }) };
}

/** The last call `lines` hand the caller to run next, one on a `then` line first, or null. */
function nextIn(lines) {
  const call = new RegExp(`(?:node \\S*)?${RUNNER.replace('.', '\\.')} .*`);
  const found = lines.flatMap((line) => String(line).split('\n')).filter((line) => call.test(line));
  const line = found.filter((text) => /^\s*then\b/.test(text)).pop() || found.pop();
  return line ? cut(call.exec(line)[0]) : null;
}

/**
 * Keep what the step answered. A record's job exits 0 with its answer inside its result, so it
 * hands that over as `record`: the exit it stands for, and its refusal when it was refused.
 */
function answered(result) {
  if (!open) return;
  const record = result.record || result;
  open.answer = {
    exit: record.exit, code: record.code || null, err: record.message ? cut(record.message) : null,
    next: quiet(() => nextIn(record.out || [record.message || ''])),
  };
}

/** Write this call's line, and a job's `ended` line, with the exit the process ends on; `error` is its refusal or crash. */
function end(exit, error = null) {
  if (!open) return;
  const { dir, at, script, argv, job, began, clock, checks, answer } = open;
  const said = error
    ? { code: error.code || null, err: cut(error.message), next: quiet(() => nextIn([error.message])) }
    : { code: answer.code || null, err: answer.err || null, next: answer.next || null };
  const ended = { exit: !error && answer.exit !== undefined ? answer.exit : exit, ms: Math.round(performance.now() - clock) };
  quiet(() => append(dir, {
    event: 'call', t: iso(began), step: argv.length > 0 ? cut(argv[0], ARG_CHARS) : null, argv: argvOf(argv.slice(1)), ...(script ? { script } : {}),
    ...at, ...ended, ...said, checks, job: job ? job.name : null,
  }));
  if (job) quiet(() => append(dir, { event: 'ended', t: iso(Date.now()), job: job.name, pid: process.pid, ...at, ...ended, result: job.result }));
}

/** The host's `verification.waited`, or null without the key, read once from the tree the call names. */
function waitedLine() {
  if (open.waited === undefined) {
    const { verification } = lib.readConfig(open.at.tree, open.options.config);
    open.waited = verification && verification.waited ? new RegExp(verification.waited) : null;
  }
  return open.waited;
}

/** Read `verification.waited` now, for a step that runs a command once that tree is gone. */
function holdWaited() {
  if (open) quiet(waitedLine);
}

/** What stays of the log of a check that ended with `code`: its wait lines and, of a red one, what it said, each line cut. */
function lastWords(log, from, code) {
  // A config that no longer reads costs the wait lines, and never what a red check said.
  const found = kept(log, from, { wait: quiet(waitedLine), red: code !== 0 && !RED_WANTED.includes(open.argv[0]) });
  return Object.fromEntries(Object.entries(found).map(([key, lines]) => [key, lines.map((line) => cut(line))]));
}

/**
 * Time one shell command whose output goes to `log`: `started` on the monotonic clock, and `done`,
 * which journals the finished run and returns it as it was given.
 */
function watch(command, log) {
  const from = open ? quiet(() => fs.statSync(log).size) || 0 : 0;
  const at = Date.now();
  const started = performance.now();
  return {
    started,
    done(run) {
      if (!open) return run;
      const { code, seconds } = run;
      const check = { command: cut(command), start: iso(at), end: iso(at + performance.now() - started), seconds, exit: code, log };
      open.checks.push({ ...check, ...quiet(() => lastWords(log, from, code)) });
      return run;
    },
  };
}

/**
 * Keep the checks of this process, a group of a step (run-check-group.cjs), in the list returned here:
 * it writes no line of its own, and the step takes them over with `adopt`, for the line of its call.
 */
function part(tree, options) {
  open = { at: { tree }, argv: [], options, checks: [] };
  return open.checks;
}

function adopt(checks) {
  if (open) open.checks.push(...checks);
}

/** Refuse a `verification.waited` this runner cannot use, naming the file. */
function validateWaited(verification, file) {
  const value = verification.waited;
  if (value === undefined) return;
  const bad = (what) => new RunError(`verification.waited in ${file} must be ${what}.`, 'BAD_CONFIG');
  if (typeof value !== 'string' || value.trim() === '') throw bad('a non-empty regex');
  let regex;
  try {
    regex = new RegExp(value);
  } catch (error) {
    throw bad(`a regex (${error.message})`);
  }
  if (regex.test('')) throw bad('a regex that an empty line does not match, or every line reads as a wait');
}

module.exports = { CAP_BYTES, adopt, answered, append, begin, end, holdWaited, jobEnv, part, runsWith, validateWaited, watch };
