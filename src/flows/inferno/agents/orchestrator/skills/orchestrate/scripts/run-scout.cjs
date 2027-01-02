'use strict';

/**
 * `run.cjs scout-plan`: the scouts that read the code before the planner writes, counted by this script and no model.
 *
 * The planner is a subagent and sends none of its own, so it read all code itself, and most runs of it passed the context
 * in which a model still reads well. Once its triage calls the statement an intent (run-scout-triage.cjs) the launcher runs
 * this call, with the statement in a file. It measures what the statement reaches (run-scout-parts.cjs), gives each scout
 * `scout.lines` of it, and prints one dispatch per scout, all for one message. It sends at most `scout.most`: a plain
 * sentence can reach a large part of a large tree, and then each scout gets more lines and is told so. Each brief holds
 * what a script can know: the files and their lines, the host's rule files on those paths, and the open intents that touch
 * them (run-scout-open.cjs).
 *
 * `--collect <id>` reads what the scouts wrote (run-scout-file.cjs). A dossier that cites no line goes back to its scout.
 * The ones that hold are named for the planner, and where they are too much for one, the groups of parts that fit one
 * planner each.
 *
 * All this runs before an intent exists, so it asks no rule and touches no ledger: an intent planned before the scouts
 * goes on without them. The dossiers lie under the run records of the tree, in a folder per call, since an intent has no
 * name yet and two launchers may plan in one checkout; the planner copies what it keeps into the intent.
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { pinnedModel } = require('./run-agent-pins.cjs');
const { heldFollowUps } = require('./run-config-gates.cjs');
const { stateDir } = require('./run-state-dir.cjs');
const { standardsFor } = require('./run-standards.cjs');
const { hostActor } = require('./run-review-ladder.cjs');
const { scoutCollectCall, scoutPlanCall } = require('./run-call.cjs');
const { cutWithin, partsOf } = require('./run-scout-parts.cjs');
const { openItems, touching } = require('./run-scout-open.cjs');
const { readDossier } = require('./run-scout-file.cjs');
const { withoutScouts } = require('./run-scout-triage.cjs');

const { RunError } = lib;

/** The keys of `scout`: what each holds without the key, and the least and the most it takes. */
const KEYS = { lines: [10000, 1000, 40000], most: [12, 1, 40], dossier_words: [12000, 2000, 40000] };

/** The tool calls a scout spends on the code: these, one more per thousand lines of its part, and never more than the last, which one without files gets, since it has to find the place first. */
const CALLS = { least: 12, perLines: 1000, most: 40 };

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
const isMap = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const refuse = (message) => new RunError(message, 'BAD_CONFIG');

/** The section `name` of the host's config as a map, empty where the config has none. */
function section(config, name, example) {
  const value = config[name];
  if (value === undefined || value === '') return {};
  if (!isMap(value)) throw refuse(`${name} in the host's config must be a map: "${example}" under ${name}:.`);
  return value;
}

/** What one scout and one planner take, each key a whole number in its bounds. */
function budgetsOf(config) {
  const held = section(config, 'scout', 'lines: 10000');
  return Object.fromEntries(Object.entries(KEYS).map(([key, [standard, least, most]]) => {
    if (held[key] === undefined) return [key, standard];
    const value = typeof held[key] === 'string' && /^\d+$/.test(held[key]) ? Number(held[key]) : NaN;
    if (!(value >= least && value <= most)) {
      throw refuse(`scout.${key} in the host's config must be a whole number from ${least} to ${most}: "${key}: ${standard}" under scout:.`);
    }
    return [key, value];
  }));
}

/** The host's code map is one path, or none. */
function checkIndex(config) {
  const { index } = section(config, 'knowledge', 'index: docs/knowledge/index.md');
  if (index !== undefined && typeof index !== 'string') {
    throw refuse('knowledge.index in the host\'s config must be one path: "index: docs/knowledge/index.md" under knowledge:.');
  }
}

/** The scout's agent on this host, the model its dispatch names and what it runs on. One that has no scout is told what to do instead. */
function scoutOn(tree, config) {
  const { agent, model } = hostActor('scout', config);
  if (!agent) throw new RunError('a Codex host has no scout: its planner reads the code itself, so send the planner the statement alone', 'NO_SCOUT');
  const rel = path.join('.claude', 'agents', `${agent}.md`);
  const file = [tree, lib.primaryRoot(tree)].map((root) => path.join(root, rel)).find((candidate) => fs.existsSync(candidate));
  if (!file) {
    throw new RunError(`the scout role is not installed on this host: ${rel} is missing. reinstall the flow on this host so the role lands, then run this call again`, 'NO_SCOUT');
  }
  return { agent, ...pinnedModel('scout', model, file) };
}

/** The statement's own words, from the file the launcher wrote them to. */
function statementIn(file) {
  const unfit = (why) => new RunError(`the statement ${file} ${why}: put the statement there word for word, then run this call again`, 'NO_STATEMENT');
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw unfit('is no file');
  const text = fs.readFileSync(file, 'utf8');
  if (text.includes('\0')) throw unfit('holds no text');
  if (text.trim() === '') throw unfit('is empty');
  return text;
}

const rootOf = (tree) => path.join(stateDir(tree), 'scout');

const openLine = ({ intent, item, status, unread, owns, reads }) => `- open intent ${intent}, item ${item} (${status || 'unset'}): ${unread
  ? 'its spec cannot be read, so whether it touches your part is open'
  : [owns.length > 0 ? `owns ${owns.join(', ')}` : '', reads.length > 0 ? `reads ${reads.join(', ')}` : ''].filter(Boolean).join('; ')}`;

function briefText(tree, sent, scout) {
  const { files, lines } = scout;
  const others = [...new Set(sent.scouts.filter((other) => other !== scout).flatMap((other) => other.parts))]
    .map((name) => (scout.parts.includes(name) ? `the rest of ${name}` : name));
  const calls = files.length > 0 ? Math.min(CALLS.most, CALLS.least + Math.ceil(lines / CALLS.perLines)) : CALLS.most;
  return [
    `# INFERNO scout: part ${scout.n} of ${sent.scouts.length}`,
    '',
    'Read your part of the code for the plan of the statement below, and write only the dossier. Nothing is planned yet.',
    '',
    `- tree ${tree}`,
    `- statement ${sent.statement} (read it whole, first)`,
    ...sent.cited.map((file) => `- cited ${file}`),
    ...(files.length > 0
      ? [`- files: ${plural(files.length, 'file')} of ${plural(lines, 'line')} in ${scout.parts.join(', ')}, each with its lines:`, ...files.map((one) => `  - ${one.file} ${one.lines}`)]
      : ['- files: none found, since no path, name or word of the statement is in the tree. Find by grep where the work would land, and read there.']),
    ...(others.length > 0 ? [`- other scouts read ${others.join(', ')}`] : []),
    ...sent.notes.map((note) => `- note: ${note}`),
    ...(sent.followUps ? [`- follow-ups ${sent.followUps}: what reviews of earlier intents left for the next item on the same facts. Grep it for the files, columns and calls of your part, and write each line on one of them that the code of today does not answer as a fact, with its line there`] : []),
    `- rules ${scout.rules.length > 0 ? scout.rules.join(', ') : files.length > 0 ? 'none' : 'none yet: name each rule file that `standards` in .specs-inferno/config.yaml puts on a file you name'}`,
    ...(scout.touching.length > 0 ? scout.touching.map(openLine) : [`- open intents: ${files.length > 0 || sent.open.length === 0
      ? 'none owns or reads a file of your part'
      : `${sent.open.join(', ')}. Name under open_intents each whose items own or read a file you find`}`]),
    `- budget: at most ${calls} tool calls on the code. Grep before you read, line ranges only, never a whole file over 200 lines, no directory walk, never a file read twice`,
    `- result ${scout.result}`,
    '',
  ].join('\n');
}

const dispatchLines = ({ agent, model, runs }, { n, brief }) => [`dispatch ${agent}${model ? ` model ${model}` : ''} part ${n} brief ${brief}`, ...(runs ? [`  ${runs}`] : [])];

/** Count the scouts of a statement and print their dispatches, or say why it gets none. */
function scoutPlan(options) {
  const tree = options.tree || lib.repoRoot(options.cwd);
  const nobody = withoutScouts(tree, options.triage);
  if (nobody) return nobody;
  const config = lib.readConfig(tree, options.config);
  const { lines: budget, most } = budgetsOf(config);
  checkIndex(config);
  const actor = scoutOn(tree, config);
  const statement = statementIn(path.resolve(options.cwd, options.statement));

  const { parts, cited, notes } = partsOf(tree, statement, config);
  const total = parts.reduce((sum, part) => sum + part.lines, 0);
  const { scouts: cut, lines: each } = cutWithin(parts, budget, most);
  if (each > budget) {
    notes.push(`the statement reaches ${total} lines, more than ${plural(most, 'scout')} of ${budget} lines ${most === 1 ? 'reads' : 'read'} (scout.most), so each got up to ${each}`);
  }
  const id = `${lib.stamp()}-${crypto.randomBytes(3).toString('hex')}`;
  const dir = path.join(rootOf(tree), id);
  const open = openItems(tree);
  const scouts = (cut.length > 0 ? cut : [{ parts: [], files: [], lines: 0 }]).map((scout, index) => {
    const files = scout.files.map((one) => one.file);
    const at = path.join(dir, `part-${index + 1}`);
    return { ...scout, n: index + 1, brief: `${at}.md`, result: `${at}.yaml`, rules: standardsFor(tree, files, { config: options.config }), touching: files.length > 0 ? touching(open, files) : [] };
  });
  const sent = { statement: path.join(dir, 'statement.md'), cited, notes, scouts, followUps: heldFollowUps(tree, config), open: [...new Set(open.map((one) => one.intent))] };

  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(sent.statement, statement);
  for (const scout of scouts) fs.writeFileSync(scout.brief, briefText(tree, sent, scout));
  const asked = scouts.map(({ n, brief, result, rules, touching: held }) => ({ n, brief, result, rules, open: [...new Set(held.map((one) => one.intent))] }));
  fs.writeFileSync(path.join(dir, 'dispatch.json'), `${JSON.stringify({ id, ...actor, scouts: asked })}\n`);

  return {
    exit: 3,
    whole: true,
    payload: { ok: false, owed: 'scouts', id, ...actor, parts: parts.map(({ name, files, lines }) => ({ name, files: files.length, lines })), notes, scouts: asked },
    out: [
      `the statement reaches ${plural(total, 'line')} in ${plural(parts.length, 'part')} of the code, ${plural(scouts.length, 'scout')} at ${each} lines each`,
      ...parts.map((part) => `  ${part.name}: ${plural(part.lines, 'line')} in ${plural(part.files.length, 'file')}`),
      ...notes.map((note) => `  note: ${note}`),
      `spawn ${scouts.length === 1 ? 'this one' : `these ${scouts.length}`} in one message`,
      ...scouts.flatMap((scout) => dispatchLines(actor, scout)),
      `then ${scoutCollectCall(tree, id)} collects ${scouts.length === 1 ? 'it' : 'them'}`,
    ],
  };
}

/** The dispatch of the scouts `id` names, and nothing else a path in its place could reach. */
function sentAs(tree, id) {
  try {
    if (/^\d{8}T\d{6}Z-[0-9a-f]{6}$/.test(id)) return JSON.parse(fs.readFileSync(path.join(rootOf(tree), id, 'dispatch.json'), 'utf8'));
  } catch (error) {
    // No such folder, or one a full disk cut short: both are told below.
  }
  throw new RunError(`no scouts ${id} are on record for ${tree}: run ${scoutPlanCall(tree)}, spawn what it prints, then run the collect it prints`, 'NO_SCOUTS');
}

/** The dossiers in the order of their parts, in groups of at most `most` words, each for one planner. */
function groupsOf(dossiers, most) {
  const groups = [];
  for (const one of dossiers) {
    const last = groups[groups.length - 1];
    if (last && last.words + one.words <= most) {
      last.parts.push(one.n);
      last.words += one.words;
    } else groups.push({ parts: [one.n], words: one.words });
  }
  return groups;
}

/** Read the dossiers of the scouts `options.id` names: what each still owes, or where the planner finds them. */
function scoutCollect(options) {
  const tree = options.tree || lib.repoRoot(options.cwd);
  const { dossier_words: most } = budgetsOf(lib.readConfig(tree, options.config));
  const rulesOn = (files) => standardsFor(tree, files, { config: options.config });
  const sent = sentAs(tree, options.id);
  const again = scoutCollectCall(tree, sent.id);
  const missing = sent.scouts.filter((scout) => !fs.existsSync(scout.result));
  const read = sent.scouts.filter((scout) => !missing.includes(scout)).map((scout) => ({ ...scout, ...readDossier(tree, scout.result, scout, rulesOn) }));
  for (const one of read) {
    if (one.words > most) one.problems.push(`it holds ${one.words} words, past the ${most} of scout.dossier_words one planner takes: keep one fact per entry, and the entries the plan needs`);
  }
  const refused = read.flatMap(({ n, problems }) => problems.map((problem) => ({ part: n, problem })));
  if (refused.length > 0) {
    return {
      exit: 2,
      whole: true,
      payload: { ok: false, id: sent.id, refused },
      out: [...refused.map(({ part, problem }) => `REFUSED part ${part}: ${problem}`),
        'send the scout of each part every line of its own as one message: it mends its dossier', `then ${again} again`],
    };
  }
  if (missing.length > 0) {
    return {
      exit: 3,
      whole: true,
      payload: { ok: false, id: sent.id, owed: 'scouts', missing: missing.map((scout) => scout.n) },
      out: [`waiting on part ${missing.map((scout) => scout.n).join(', ')}: no dossier written yet. a scout that is not running is spawned by its line:`,
        ...missing.flatMap((scout) => dispatchLines(sent, scout)), `then ${again} again`],
    };
  }
  const total = read.reduce((sum, one) => sum + one.words, 0);
  const groups = total > most ? groupsOf(read, most) : [];
  return {
    exit: 0,
    whole: true,
    payload: { ok: true, id: sent.id, words: total, dossiers: read.map((one) => one.result), split: groups.map((group) => group.parts) },
    out: [
      ...read.map((one) => `dossier ${one.result}`),
      ...(groups.length > 0
        ? [`split: the dossiers hold ${total} words, past ${most}: plan this statement as more than one intent, one per group of parts: ${groups.map((group) => group.parts.join(', ')).join(' | ')}`]
        : []),
    ],
  };
}

module.exports = { scoutCollect, scoutPlan };
