'use strict';

/**
 * `run.cjs scan`: four cold scanners each ask one question of the intent's whole diff before
 * the intent review, because some leaks live between items and pass every item review.
 *
 * The call writes one brief per question under the run's cache dir and prints the dispatch
 * lines, grouped by what the host spawns in one message. `--collect` reads the four result
 * files, refuses a line without the command that proves it, and records and commits
 * scan.yaml, bound to the tree the scanners were sent. The intent review answers every line.
 *
 * At plan time, `--plan <intent>` is the cross-check of the captured plan before anything is
 * built (run-scan-plan.cjs): a pass over the whole plan, then at most two fix rounds, and its
 * collect hands every finding back to the planner instead of recording. A plan every open item of
 * which waits on an unmerged intent is checked after that merge, against the real tree. An intent
 * planned under the new rules (run-rules.cjs) has it read by the `cross-check` role, which runs on
 * another model than the planner; an older one, and a Codex host, by the scanner.
 *
 * Just before an item's dispatch, `--item <id>` is its slice check (run-scan-item.cjs): one
 * cross-checker over that item against the tree its predecessors left, once.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { planDir, stateDir } = require('./run-state-dir.cjs');
const gate = require('./run-gate.cjs');
const { resolveBase } = require('./run-intents.cjs');
const { hostActor } = require('./run-review.cjs');
const owed = require('./run-intent-owed.cjs');
const { dispatchHolds, dispatchedTree } = require('./run-intent-read.cjs');
const { foldedOn } = require('./run-base.cjs');
const { intentReviewCall, itemScanCall, scanCall } = require('./run-call.cjs');
const { IDS, PLAN_ID, QUESTIONS, SLICE_ID, SLICE_KINDS, readResult, renderScan } = require('./run-scan-file.cjs');
const { planItems } = require('./run-scan-slices.cjs');
const { planCollect, planDispatch, rulesIn } = require('./run-scan-plan.cjs');
const { itemCollect, itemDispatch } = require('./run-scan-item.cjs');
const { readerHandle, roleOf } = require('./run-describe.cjs');
const { isNew } = require('./run-rules.cjs');
const { heldItems, neverWords } = require('./state-holds.cjs');

const { RunError } = lib;

/** The lines run.cjs prints of an answer (lib.capLines); the plan collect fits its step inside them. */
const MAX_LINES = 30;

/** How many scanners a host spawns in one message: every one on Claude, three on Codex. */
const GROUP = { claude: Infinity, codex: 3 };

const short = (tree, ref) => lib.git(tree, ['rev-parse', '--short', ref]);

/** This call again, or its collect: the slice check of an item, the plan's cross-check, or the scan. */
const callFor = (tree, options, collect = false) =>
  (options.item ? itemScanCall(tree, options.item, collect) : scanCall(tree, options.plan, collect));

/**
 * The questions this call asks, and so the ones its collect reads: all four before the
 * review, the cross-check at plan time. The dispatch records them and the collect reads exactly
 * those. `--only` named the plan-time question once; a call that still names it is refused
 * with the call that works.
 */
function questions(tree, options) {
  if (options.only) {
    const call = options.plan ? scanCall(tree, options.plan, Boolean(options.collect)) : scanCall(tree, null, Boolean(options.collect));
    throw new RunError(`usage: the scan takes no --only: the scan before the review asks all four questions, and the plan-time cross-check is one call: run ${call}`, 'BAD_ARGS', 1);
  }
  if (options.item) return [SLICE_ID];
  return options.plan ? [PLAN_ID] : IDS;
}

/** The agent file the host dispatches the role from, relative to the project root. */
function roleFile(config, agent) {
  return config.host === 'codex' ? path.join('.codex', 'agents', `${agent}.toml`) : path.join('.claude', 'agents', `${agent}.md`);
}

/** The role's agent file on this host. A host without it is refused with the fix, never skipped. */
function installedRole(tree, context) {
  const rel = roleFile(context.config, context.agent);
  const file = [tree, lib.primaryRoot(tree)].map((root) => path.join(root, rel)).find((candidate) => fs.existsSync(candidate));
  if (file) return file;
  throw new RunError(
    `the ${roleOf(context.agent)} role is not installed on this host: ${rel} is missing. reinstall the flow on this host so the role lands, ` +
      `then run ${scanCall(tree, context.options.plan)} again.`,
    'NO_SCANNER'
  );
}

/** The model and effort an agent file pins in its front matter, '' for one it does not. */
function pinsOf(file) {
  const [, front] = /^---\n([\s\S]*?)\n---/.exec(fs.readFileSync(file, 'utf8')) || ['', ''];
  const [model, effort] = ['model', 'effort'].map((key) => (new RegExp(`^${key}:[ \\t]*(\\S+)`, 'm').exec(front) || ['', ''])[1]);
  return { model, effort };
}

/**
 * The `model` a dispatch of the role names, and the line that says what its agent `runs` on. The cross-check is there to
 * read on another model than the planner. A host's agent call takes the name of a model family alone, so a launcher that
 * passed the pinned model on would get the newest of that family, and so the line says to name none. Only a config that
 * names another model than the agent is pinned to puts that one on the dispatch, and the line says how the pin follows.
 */
function modelOf(context, file) {
  const { model } = context;
  if (!context.crossCheck) return { model, runs: null };
  const pins = pinsOf(file);
  if (!pins.model) return { model, runs: null };
  if (model && model !== pins.model) {
    return { model, runs: `roles.${PLAN_ID} names ${model}, and the agent installed here is pinned to ${pins.model}: reinstall the flow on this host to pin it` };
  }
  return { model: null, runs: `runs on ${pins.model}${pins.effort ? ` effort ${pins.effort}` : ''}, the pins of its agent (${PLAN_ID}): name no model in the call` };
}

function briefText(tree, context, entry, range) {
  const { question } = entry;
  return [
    `# INFERNO scan: ${question}`,
    '',
    `Answer this one question about intent ${context.intent} and write only the result file. ` +
      'Be exhaustive within the range: ask the question of every identifier, op, field, question id, file contract and ' +
      'behaviour it adds, changes or removes, across the whole tree, and report every gap you find, however many, never a sample. ' +
      'Every line carries the command that proves it.',
    '',
    `- tree ${tree}`,
    `- range ${range}`,
    `- question ${question}: ${QUESTIONS[question]}`,
    `- result ${entry.result}`,
    '',
  ].join('\n');
}

function groupLine(index, size) {
  const what = size === 1 ? 'this one' : `these ${size}`;
  return index === 0 ? `spawn ${what} in one message` : `once they return, spawn ${what} in one message`;
}

function dispatch(tree, context) {
  const { intent, config, options, ids, dir, agent } = context;
  const { model, runs } = modelOf(context, installedRole(tree, context));
  let range = null;
  let entries;
  let lead;
  let round = null;
  if (options.item) {
    const checked = itemDispatch(tree, context);
    if (checked.done) return checked.done;
    ({ entries, lead } = checked);
    fs.rmSync(dir, { recursive: true, force: true });
  } else if (options.plan) {
    const planned = planDispatch(tree, context);
    if (planned.spent) return planned.spent;
    ({ entries, lead, round } = planned);
    // A fresh plan-time dispatch drops the last one's briefs and results, whatever its cuts were.
    fs.rmSync(dir, { recursive: true, force: true });
  } else {
    const base = options.base || resolveBase(config, intent, tree);
    range = `${short(tree, gate.mergeBase(tree, base))}..${short(tree, 'HEAD')}`;
    lead = `scan of ${intent} over ${range}`;
    entries = ids.map((id) => ({ id, question: id, items: null, brief: path.join(dir, `${id}.md`), result: path.join(dir, `${id}.yaml`) }));
    for (const entry of entries) entry.text = briefText(tree, context, entry, range);
  }
  fs.mkdirSync(dir, { recursive: true });
  for (const entry of entries) {
    fs.rmSync(entry.result, { force: true });
    fs.writeFileSync(entry.brief, entry.text);
  }
  // A plan's cross-check and a slice check are held to no tree at their collect, so neither notes what review.outside leaves out.
  const at = {
    intent, plan: Boolean(options.plan), ids, range, round, ...dispatchedTree(tree, options.plan || options.item ? {} : config, options.base),
    slices: entries.map(({ id, question, items }) => ({ id, question, items })),
  };
  fs.writeFileSync(path.join(dir, 'dispatch.json'), `${JSON.stringify(at)}\n`);
  const size = GROUP[config.host === 'codex' ? 'codex' : 'claude'];
  const groups = [];
  for (let i = 0; i < entries.length; i += size) groups.push(entries.slice(i, i + size).map(({ text, ...entry }) => entry));
  const describe = readerHandle(tree, intent, options.item, agent);
  const out = [lead];
  groups.forEach((group, index) => {
    out.push(groupLine(index, group.length));
    for (const entry of group) out.push(`dispatch ${agent}${model ? ` model ${model}` : ''} scan ${entry.question} brief ${entry.brief}`, `  describe ${describe}`, ...(runs ? [`  ${runs}`] : []));
  });
  out.push(`then ${callFor(tree, options, true)} collects ${options.item ? 'it' : 'them'}`);
  return { exit: 3, whole: true, payload: { ok: false, intent, owed: 'scan', agent, model, describe, range, round, groups }, out };
}

/** The work items added to or dropped from the plan since its cross-check was dispatched, or null. */
function planChange(tree, intent, entries) {
  const sent = new Set(entries.flatMap((entry) => entry.items || []));
  const now = new Set(planItems(tree, intent).map((item) => item.id));
  const added = [...now].filter((id) => !sent.has(id));
  const dropped = [...sent].filter((id) => !now.has(id));
  if (added.length === 0 && dropped.length === 0) return null;
  return [added.length > 0 ? `added ${added.join(', ')}` : '', dropped.length > 0 ? `dropped ${dropped.join(', ')}` : '']
    .filter(Boolean).join('; ');
}

function readDispatch(dir, intent, plan) {
  try {
    const entry = JSON.parse(fs.readFileSync(path.join(dir, 'dispatch.json'), 'utf8'));
    return entry && entry.intent === intent && entry.plan === plan ? entry : null;
  } catch (error) {
    return null;
  }
}

function record(tree, context, sent, results) {
  const { intent } = context;
  const rel = owed.scanPath(tree, intent);
  const { text, lines } = renderScan({ intent, range: sent.range, results, tree: sent.hash, commit: sent.head });
  fs.mkdirSync(path.dirname(path.join(tree, rel)), { recursive: true });
  fs.writeFileSync(path.join(tree, rel), text);
  lib.git(tree, ['add', '--', rel]);
  lib.git(tree, ['commit', '-q', '-m', `specsmd(${intent}): scan, ${lines.length} lines`, '--', rel]);
  return {
    exit: 0,
    payload: { ok: true, intent, scan: rel, lines },
    out: [
      `scan of ${intent} collected: ${lines.length} line${lines.length === 1 ? '' : 's'}, recorded in ${rel} at ${short(tree, 'HEAD')}`,
      ...lines.map((line) => `SCAN ${line.id} ${line.file}:${line.line}: ${line.claim}`),
      `then ${intentReviewCall(tree)}`,
    ],
  };
}

function collect(tree, context) {
  const { intent, options, ids, dir } = context;
  const again = callFor(tree, options);
  const fix = callFor(tree, options, true);
  const sent = readDispatch(dir, intent, Boolean(options.plan));
  const owing = (out) => ({ exit: 3, payload: { ok: false, intent, owed: 'scan' }, out });
  if (!sent) return owing([`no scan of ${intent} is on record: run ${again}, spawn the dispatch lines it prints, then collect`]);
  // A slice check reads one item's claims, so a sibling landing meanwhile does not void it.
  if (!options.plan && !options.item && !dispatchHolds(tree, context.config, sent)) {
    return owing([
      `the code moved since the scan dispatch at ${sent.head.slice(0, 7)}, so the results read another tree; nothing recorded`,
      `run ${again} for a fresh dispatch, spawn the lines it prints, then collect`,
    ]);
  }
  if (!Array.isArray(sent.ids) || sent.ids.join(',') !== ids.join(',')) {
    return owing([
      `the scan on record asked ${(Array.isArray(sent.ids) && sent.ids.join(', ')) || 'no question'}, and this collect reads ` +
        `${ids.join(', ')}; nothing recorded`,
      `run ${again} for a fresh dispatch, spawn the lines it prints, then collect`,
    ]);
  }
  const entries = Array.isArray(sent.slices) ? sent.slices : ids.map((id) => ({ id, question: id, items: null }));
  const changed = options.plan ? planChange(tree, intent, entries) : null;
  if (changed) {
    return owing([
      `the plan of ${intent} changed since the scan dispatch (${changed}), so an item went unchecked; nothing collected`,
      `run ${again} for a fresh dispatch, spawn the lines it prints, then collect`,
    ]);
  }
  const resultOf = (entry) => path.join(dir, `${entry.id}.yaml`);
  const missing = entries.filter((entry) => !fs.existsSync(resultOf(entry)));
  if (missing.length > 0) {
    return owing([
      `waiting on the ${missing.map((entry) => entry.id).join(', ')} scanner${missing.length === 1 ? '' : 's'}: ` +
        `${missing.map(resultOf).join(' ')} not written yet`,
      `spawn the dispatch lines ${again} printed for ${missing.length === 1 ? 'it' : 'them'}, then run ${fix} again`,
    ]);
  }
  const kinds = options.item ? SLICE_KINDS : Boolean(options.plan);
  const results = entries.map((entry) => ({ question: entry.question, lines: readResult(resultOf(entry), entry.question, fix, entry.id, kinds) }));
  if (options.item) return itemCollect(tree, context, results);
  return options.plan ? planCollect(tree, context, sent, results) : record(tree, context, sent, results);
}

/**
 * What holds the whole plan (heldItems), so `claim` would refuse it, or null when a part of it can be built. Until those
 * intents merge it pins detail of a tree that does not exist, so its cross-check waits and then runs against the real
 * tree. A plan with a free item is built before that merge, so it is checked now, and its brief names what the others wait for.
 */
function unmergedBase(tree, intent) {
  if (!fs.existsSync(lib.statePath(tree))) return null;
  const ledger = lib.readLedger(tree);
  const entry = ledger.intents.find((candidate) => candidate.id === intent);
  const held = entry && heldItems(tree, ledger, entry);
  return held && held.whole ? held : null;
}

/** The folder of the tree's scan briefs and results. */
const scanRoot = (tree) => path.join(stateDir(tree), 'scan');

/** The folder of the slice check of item `id`. */
const itemDir = (tree, id) => path.join(scanRoot(tree), `item-${id}`);

function scan(options) {
  const tree = options.tree || lib.repoRoot(options.cwd);
  const read = lib.readConfig(tree, options.config);
  const ids = questions(tree, options);
  const intent = options.plan || owed.intentFor(tree, options);
  // The intent's own base, also on a branch that does not name the intent; a plan is read against none.
  const config = options.plan ? read : foldedOn(read, resolveBase(read, intent, tree));
  if (options.plan && !fs.existsSync(path.join(tree, lib.SPECS_DIR, 'intents', intent))) {
    throw new RunError(`no plan of ${intent} in ${path.join(tree, lib.SPECS_DIR, 'intents')}: capture the intent first, then run this again`, 'NO_PLAN');
  }
  const held = options.plan ? unmergedBase(tree, intent) : null;
  if (held && held.never.length > 0) {
    return {
      exit: 2,
      payload: { ok: false, intent, owed: 'plan', never: held.never },
      out: [`the plan of ${intent} waits for what never comes: ${neverWords(held.never, intent)}`, `then run ${scanCall(tree, options.plan)}`],
    };
  }
  if (held) {
    const unmerged = held.on;
    return {
      exit: 3,
      payload: { ok: false, intent, owed: 'merge', unmerged },
      out: [
        `the plan of ${intent} builds on ${unmerged.join(', ')}, not merged yet: its cross-check waits for that merge`,
        `once ${unmerged.join(', ')} ${unmerged.length === 1 ? 'has' : 'have'} merged into the base, run ${scanCall(tree, options.plan)}`,
      ],
    };
  }
  const root = scanRoot(tree);
  const dir = options.item ? itemDir(tree, options.item) : options.plan ? planDir(tree, intent) : root;
  const crossCheck = Boolean(options.plan) && isNew({ rules: rulesIn(tree, intent) });
  const { agent, model } = hostActor(crossCheck ? 'cross-check' : 'scanner', config);
  const context = { intent, config, options, ids, dir, agent, model, crossCheck, maxLines: MAX_LINES };
  if (!options.plan && !options.item && !owed.scanOwed(tree, intent)) {
    const rel = owed.scanPath(tree, intent);
    return { exit: 0, payload: { ok: true, intent, scan: rel }, out: [`the scan of ${intent} is collected in ${rel}`, `then ${intentReviewCall(tree)}`] };
  }
  return options.collect ? collect(tree, context) : dispatch(tree, context);
}

module.exports = { itemDir, scan, scanRoot };
