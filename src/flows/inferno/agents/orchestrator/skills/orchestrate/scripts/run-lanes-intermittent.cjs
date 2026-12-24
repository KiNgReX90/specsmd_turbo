'use strict';

/**
 * A lane's product red the lane itself proved intermittent: every test it found red on the branch
 * was green on the base and green again on a second walk on the branch. The lane says so in the
 * file its `verdicts` key names, written during the run:
 *
 *   {"red": [{"name": "<test>", "base": "green", "again": "green"}]}
 *
 * one entry per test red on the branch, with its walk on the base and its second walk on the
 * branch. `run.cjs <lane> --accept-intermittent` names every red test of that file in one call,
 * one `--test` each, and records the accept beside the lane proof, bound like an instrument accept
 * to the proof's inputs and to the one run it accepted. A lane without the key has no such accept.
 *
 * The lasting record is the base branch: ship writes the accept into the ship commit as one
 * `exception: <lane> intermittent <json>` line, and every later accept and ship reads those lines
 * back from the base, so a later intent sees them however its cache and worktree were made. A
 * test accepted twice there is a race to fix on the host, so the next accept is refused until a
 * commit on the base carries `Fixes-intermittent: <test>`. A `Cases:` line is not that carrier: it
 * answers the tester case checks with ids split on spaces, so a test name would answer them.
 *
 * A finalize command a gate ran again on the code it was red on, with its cause, is one ledger with
 * these (run-gate-rerun.cjs): ship writes `exception: <name> rerun <json>`, the JSON naming it
 * again, and its tests count toward the same limit, since one flake is one flake wherever it was
 * seen. A command holds spaces and may hold ` rerun {` itself, so the record is the JSON whose
 * command is the text before it; the released flow's lane reader parses no such line.
 *
 * The name is the one `commandName` gives: a host's wrapper may take the tree as an argument, and
 * the command it spells per tree is one check. A line counts under a test as written or under its
 * name, so a lane's test is never renamed and a line written with the whole command before names
 * counts with them; a fix line too. A whole command holding another tree's path, on a host with no
 * session, cannot be named, since that tree is unknown here.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const jobs = require('./run-jobs.cjs');
const slot = require('./run-slot.cjs');
const { atomicWrite } = require('./state-store.cjs');
const { mergeSlot } = require('./run-config-gates.cjs');
const { resolveBase } = require('./run-intents.cjs');
const { gateStartCall, gateWaitCall } = require('./run-call.cjs');
const { reach } = require('./run-host-session.cjs');

const { RunError } = lib;
const RECORD = '.intermittent';
/** The accepts of one test the base may already hold since its last fix; the next one is refused. */
const MAX_EARLIER = 2;
const EXCEPTION = /^exception: (\S+) intermittent (\{.*\})\s*$/;
const FIX = 'Fixes-intermittent:';
const PREFIX = 'exception: ';
const RERUN = ' rerun {';
/** The verdicts file's shape, in the one line a lane without the key and a body without a red test print. */
const SHAPE = '{"red": [{"name": "<test>", "base": "green", "again": "green"}]}';
/** A name's word for the gate tree, the placeholder `mutate.run` and `verification.run` hold. */
const TREE = '{tree}';
/** What may stand beside a path in a command: a space, a quote, or a shell or assignment sign. */
const EDGE = '[\\s\'"`=:;,&|()<>]';

const filled = (text) => typeof text === 'string' && text.trim().length > 0;

/** Refuse a call that names no test, no reason or no signer, or names --accept beside it. */
function usage(name, options) {
  if (!options.accept && (options.tests || []).length > 0 && filled(options.reason) && filled(options.by)) return;
  throw new RunError(`usage: node run.cjs ${name} --accept-intermittent --test "<name>" [--test "<name>" ...] --reason "<why>" --by <who> ` +
    '[--tree <dir>] [--config <file>]', 'BAD_ARGS', 1);
}

/** The red tests a verdicts body lists when each was green on the base and on a second walk, else why it proves nothing. */
function intermittentTests(body) {
  const red = body && Array.isArray(body.red) ? body.red : [];
  if (red.length === 0) return { refusal: `no red test listed as ${SHAPE}` };
  if (red.some((entry) => !entry || !filled(entry.name))) return { refusal: 'a red test without a name' };
  const real = red.filter((entry) => entry.base !== 'green' || entry.again !== 'green');
  if (real.length > 0) {
    return { refusal: `not proven intermittent: ${real.map((entry) => `${entry.name} (base ${entry.base}, again ${entry.again})`).join('; ')}` };
  }
  return { tests: [...new Set(red.map((entry) => entry.name))], entries: red };
}

/**
 * What the lane's verdicts file proves for its last result `last` on the tree `proof` keys: the
 * red tests, or why it proves nothing. Only a product red of this tree counts, and only a file
 * written since that run started.
 */
function proven(tree, lane, last, proof) {
  if (!last || last.result !== 'product-red' || last.hash !== proof.hash) {
    return {
      code: 'NOTHING_TO_ACCEPT',
      refusal: `no product red of the ${lane.name} lane on this tree to accept: run ${gateStartCall(tree)}, then ${gateWaitCall(tree)}.`,
    };
  }
  if (!lane.verdicts) {
    return { code: 'NO_VERDICTS', refusal: `the ${lane.name} lane names no verdicts file, so its product red has no accept: set verification.${lane.name}.verdicts` };
  }
  // An early lane wrote it beside the tree it walked, which its result names (run-gate-early.cjs).
  const file = path.resolve(last.tree || tree, lane.verdicts);
  let stat;
  let body;
  try {
    stat = fs.statSync(file);
    body = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    return { code: 'NOT_PROVEN', refusal: `no verdicts file the ${lane.name} lane wrote at ${file}: ${error.message}` };
  }
  if (!(stat.mtimeMs >= Date.parse(last.started))) {
    return { code: 'NOT_PROVEN', refusal: `the verdicts file ${file} is older than the lane's last run, started ${last.started}` };
  }
  const read = intermittentTests(body);
  return read.refusal ? { code: 'NOT_PROVEN', refusal: `${read.refusal} in ${file}` } : { ...read, file };
}

/**
 * The line a product red not proven intermittent ends on: for a lane without the key, how it gets
 * an accept; for one whose verdicts were refused, why.
 */
function unproven(lane, read) {
  if (!lane.verdicts) {
    return `an intermittent red can be accepted once the lane writes its red tests to the file verification.${lane.name}.verdicts names, ` +
      `as ${SHAPE}, one entry per red test with its walk on the base and its second walk on the branch`;
  }
  return `no intermittent accept: ${read.refusal}`;
}

/** The intermittent accept for exactly this proof's inputs and the run it accepted, or null. */
function readAccepted(tree, name, proof) {
  const record = jobs.readJson(`${proof.file}${RECORD}`);
  const latest = jobs.readJson(jobs.jobPaths(tree, name).result);
  // The record's file is keyed by the proof's inputs, so only the run it accepted is left to match.
  return record && latest && latest.run === record.run ? record : null;
}

function parsed(json) {
  try {
    const record = JSON.parse(json);
    return record && Array.isArray(record.tests) ? record : null;
  } catch (error) {
    return null;
  }
}

/** Every whole spelling of the path `dir` in a command: never part of a longer name, nor the end of one. */
const spelled = (dir) => new RegExp(`(?<=^|${EDGE})${dir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|/|${EDGE})`, 'g');

/**
 * The name a finalize command's rerun is counted and written under, by the config and tree of the
 * gate that ran it: the rest after `verification.session.match` where the match reaches the
 * command, as a gate mark names it (run-criterion-marks.cjs), else the command as written, which
 * also stands when the match leaves nothing. The tree's path, as the gate names it or resolved, is
 * written `{tree}` wherever it stands whole, so the base holds no path of the machine.
 */
function commandName(config, command, tree) {
  const session = (config.verification || {}).session;
  const rest = session ? reach(new RegExp(session.match), command) : null;
  const name = (rest || '').trim() || command;
  return [tree, fs.realpathSync(tree)].reduce((text, dir) => text.replace(spelled(dir), TREE), name);
}

/** A command as a rerun line shows it: one line, whatever line breaks it holds. */
const oneLine = (command) => command.replace(/[\r\n]+/g, ' ');

/** The ship commit's line for a red finalize command a gate ran again on unchanged code, with its cause. */
function rerunLine(record) {
  return `${PREFIX}${oneLine(record.command)} rerun ${JSON.stringify(record)}`;
}

/** The record a rerun line carries: the JSON after the one ` rerun ` whose command is the text before it, or null. */
function rerunRecord(line) {
  if (!line.startsWith(PREFIX)) return null;
  for (let at = line.indexOf(RERUN); at !== -1; at = line.indexOf(RERUN, at + 1)) {
    const record = parsed(line.slice(at + RERUN.length - 1));
    if (record && typeof record.command === 'string' && oneLine(record.command) === line.slice(PREFIX.length, at)) return record;
  }
  return null;
}

/** A lane's accept or a rerun's cause from one line of a commit message, or null; no rerun line parses as a lane's. */
function exceptionRecord(line) {
  const match = EXCEPTION.exec(line);
  return (match && parsed(match[2])) || rerunRecord(line);
}

/** Each commit on the base, newest first, whose message carries an exception or a fix line, with those lines read. */
function baseLedger(tree, base) {
  const refs = [base, `origin/${base}`].filter((ref) => lib.git(tree, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], { tolerate: true }));
  // A ledger that cannot be read refuses, so no earlier accept is ever skipped.
  if (refs.length === 0) throw new RunError(`no ${base} branch here to read the earlier intermittent accepts from`, 'NO_BASE');
  const raw = lib.git(tree, ['log', '--format=%H%x1f%h%x1f%cs%x1f%B%x1e', '-E', `--grep=^(exception: [^ ]+ intermittent |exception: .+ rerun [{]|${FIX})`, ...refs]);
  return raw.split('\x1e').map((chunk) => chunk.replace(/^\n+/, '')).filter(Boolean).map((chunk) => {
    const [sha, short, date, body = ''] = chunk.split('\x1f');
    const lines = body.split('\n');
    return {
      sha, short, date,
      exceptions: lines.map(exceptionRecord).filter(Boolean),
      fixes: lines.filter((line) => line.startsWith(FIX)).map((line) => line.slice(FIX.length).trim()),
    };
  });
}

/** The base's accepts of `test`, oldest first, in commits that no commit naming its fix comes after; `name` names a line's entry. */
function earlierAccepts(tree, ledger, test, name) {
  const counts = (entry) => entry === test || (typeof entry === 'string' && name(entry) === test);
  const fixes = ledger.filter((commit) => commit.fixes.some(counts)).map((commit) => commit.sha);
  const since = (commit) => fixes.every((fix) => lib.git(tree, ['merge-base', '--is-ancestor', commit.sha, fix], { tolerate: true }) === null);
  return ledger.filter(since).flatMap((commit) => commit.exceptions.filter((record) => record.tests.some(counts)).map((record) => ({ ...commit, record })))
    .reverse();
}

/**
 * The earlier accepts of `tests` on the base, as lines to print; refused when one of them reached
 * the limit, since two accepts of one test make its race a defect to fix on the host. `again` is
 * the step the refusal names once the fix landed; `name` reads a line's entry as `commandName` does.
 */
function repeats(tree, base, tests, again = 'accept again', name = (test) => test) {
  const ledger = baseLedger(tree, base);
  const earlier = tests.map((test) => ({ test, accepts: earlierAccepts(tree, ledger, test, name) }));
  const over = earlier.filter((entry) => entry.accepts.length >= MAX_EARLIER);
  if (over.length > 0) {
    throw new RunError(over.map(({ test, accepts }) =>
      `refused: ${test} was accepted as intermittent ${accepts.length} times on ${base} since a commit there last named its fix: ` +
      `${accepts.map((entry) => `${entry.short} ${entry.date} by ${entry.record.by}`).join(', ')}. Its race is a defect to fix on the host: ` +
      `land the fix on ${base} with the line "${FIX} ${test}" in its message, then ${again}.`).join('\n'), 'INTERMITTENT_LIMIT');
  }
  return earlier.flatMap(({ test, accepts }) =>
    accepts.map((entry) => `earlier intermittent accept of ${test}: ${entry.short} ${entry.date} by ${entry.record.by}: ${entry.record.reason || entry.record.cause}`));
}

/** `run.cjs <lane> --accept-intermittent`: bound that lane's product red on this tree, once its verdicts file proves every red test intermittent. */
function accept(tree, config, lane, proof, options) {
  const tests = [...new Set(options.tests)];
  const last = jobs.readJson(jobs.jobPaths(tree, lane.name).result);
  const read = proven(tree, lane, last, proof);
  if (read.refusal) throw new RunError(read.refusal, read.code);
  const unknown = tests.filter((test) => !read.tests.includes(test));
  if (unknown.length > 0) throw new RunError(`the verdicts file holds no red test ${unknown.join('; ')}: name only the tests ${read.file} lists`, 'NOT_PROVEN');
  const unnamed = read.tests.filter((test) => !tests.includes(test));
  if (unnamed.length > 0) throw new RunError(`no --test names the red test ${unnamed.join('; ')}: one accept names every red test of the run`, 'NOT_PROVEN');
  // The configured base, as ship's merge lands there; no --base reads another branch's ledger.
  const earlier = repeats(tree, resolveBase(config, null, tree), tests, 'accept again', (test) => commandName(config, test, tree));
  const { file, ...identity } = proof;
  const record = {
    ...identity, tests, reason: options.reason.trim(), by: options.by.trim(), run: last.run, log: last.log, verdicts: read.file, named: lane.verdicts,
    entries: read.entries,
    stamp: new Date().toISOString(), branch: lib.currentBranch(tree),
  };
  atomicWrite(`${file}${RECORD}`, `${JSON.stringify(record)}\n`);
  if (mergeSlot(config)) slot.renew(tree);
  return {
    exit: 0,
    payload: { accepted: true, lane: lane.name, tests, hash: proof.hash, earlier },
    out: [...tests.map((test) => `accepted ${lane.name} product red as intermittent for this tree: ${test}`), ...earlier, `wait with: ${gateWaitCall(tree)}`],
  };
}

/**
 * The ship commit's line for one lane's intermittent accept. A repository may be public, so it
 * names no path of the machine that ran the lane: the log by its file name, the verdicts file as
 * the config names it relative to the tree, or by its file name when the config names it absolute.
 */
function exceptionLine(lane, record) {
  const { tests, reason, by, run, named } = record;
  const verdicts = path.isAbsolute(named) ? path.basename(named) : named;
  return `exception: ${lane} intermittent ${JSON.stringify({ tests, reason, by, run, log: path.basename(record.log), verdicts })}`;
}

/** The exception lines a ship commit carries for `held`, each lane's accept refused once the base holds its limit. */
function shipExceptions(primary, base, held) {
  return held.map(({ lane, record }) => {
    repeats(primary, base, record.tests);
    return exceptionLine(lane, record);
  });
}

module.exports = {
  SHAPE, accept, intermittentTests, proven, readAccepted, repeats, shipExceptions, unproven, usage,
  exceptionRecord,
  commandName,
  spelled,
  rerunLine,
  rerunRecord,
};
