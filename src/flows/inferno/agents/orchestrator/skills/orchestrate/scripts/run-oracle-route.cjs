'use strict';

/**
 * The oracle's route. The first ask of a question runs at the model and effort of the host's
 * `roles.oracle`. The same question asked again, because the oracle returned `blocked` or its
 * answer did not hold, names the earlier ask with `--again` and runs once more on the same agent
 * and model at effort `max`. A third ask of it is refused: it goes with both answers to the user.
 * On Codex the spawned agent's pin wins over what a dispatch passes, so there the second ask runs
 * on the pin.
 *
 * An item that has an ask on record gets no other one until the call says what it is: `--again
 * <dispatch id>` for the same question, `--new "<what differs>"` for another. Without that a
 * second ask went out, and was logged, as a first one. An ask at plan time names no item, so
 * there only `--again` tells the two apart.
 *
 * `run.cjs dispatch-log --tier oracle` routes and logs an ask. It takes no baseline: an oracle
 * edits nothing, and a record of its own would supersede the builder's. Its log line is the
 * builder's seven tab separated fields (time, intent, item, tier, agent, batch, dispatch id),
 * followed by `again=<dispatch id>` on a second ask and `new=<what differs>` on another question.
 * A line written before that reads on: its `retry` is the ask it repeated. The review-loop
 * readout counts first and second asks by these fields.
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { readerHandle } = require('./run-describe.cjs');

const { RunError } = lib;

/** The first ask's model where the config names none, per host, its effort, and the effort of the second ask on Claude. */
const DEFAULT_MODEL = { claude: 'claude-opus-5-6', codex: 'gpt-6-astra' };
const DEFAULT_EFFORT = 'xhigh';
const AGAIN_EFFORT = 'max';
const AGENT = { claude: 'specsmd-inferno-oracle', codex: 'specsmd_inferno_oracle' };

/** Where a question goes that was asked twice. */
const SPENT = 'goes with both answers to the user, or to the session the host puts above this one, ' +
  'and the item is held while the rest builds';

const text = (value) => (typeof value === 'string' && value.replace(/\s+/g, ' ').trim()) || null;
const mapOf = (value) => (value && typeof value === 'object' ? value : {});

/** The agent, model and effort of an ask on this host; `again` is whether the question was asked before. */
function oracleRoute(config = {}, again = false) {
  const role = mapOf(mapOf(config.roles).oracle);
  if (config.host === 'codex') {
    return { agent: AGENT.codex, model: text(role.model) || DEFAULT_MODEL.codex, effort: text(role.reasoning_effort) || DEFAULT_EFFORT };
  }
  const model = text(mapOf(config.models).oracle) || text(role.model) || DEFAULT_MODEL.claude;
  return { agent: AGENT.claude, model, effort: again ? AGAIN_EFFORT : text(role.effort) || DEFAULT_EFFORT };
}

/** An oracle dispatch, by its tier or by the agent it names. */
function isOracleDispatch(options) {
  return options.tier === 'oracle' || /oracle/i.test(String(options.agent || ''));
}

// The builder's log, the one run-intents.cjs dispatchLog appends to.
const logFile = (root, intent) => path.join(lib.cacheDir(root), 'dispatch', `${intent}.log`);

/**
 * The oracle asks of an intent's dispatch log, in order: the `time`, `id` and `item` of each one,
 * `again` with the ask it repeats, and `spent` once its question was asked twice. A tree outside
 * git keeps no dispatch log.
 */
function oracleAsks(root, intentId) {
  let log;
  try {
    log = logFile(root, intentId);
  } catch (error) {
    if (error.code !== 'NO_REPO') throw error;
    return [];
  }
  const lines = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split('\n').filter(Boolean) : [];
  const asks = lines.map((line) => line.split('\t')).filter(([, , , tier, agent]) => isOracleDispatch({ tier, agent })).map((fields) => {
    const repeated = fields.slice(7).map((field) => /^(?:again|retry)=(.+)$/.exec(field)).find(Boolean);
    return { time: fields[0], id: fields[6], item: fields[2], again: repeated ? repeated[1] : null };
  });
  return asks.map((ask) => ({ ...ask, spent: Boolean(ask.again) || asks.some((other) => other.again === ask.id) }));
}

/** What the next ask about an item says once `last` is on record: the flag that fits it, or where the question goes. */
function askForms(last) {
  const other = '--new "<what differs>" when it is another';
  return last.spent ? `${other}; the same question once more ${SPENT}` : `--again ${last.id} when the same question came back, ${other}`;
}

/** The words the review ladder's oracle line adds for an item the oracle was asked about already, or none. */
function askedBefore(tree, intentId, id) {
  const last = oracleAsks(tree, intentId).filter((ask) => ask.item === id).pop();
  return last ? `, with ${askForms(last)}` : '';
}

/** The earlier ask `--again` names, refused when there is none or when its question was asked twice. */
function repeatedAsk(asks, id, log) {
  const prior = asks.find((ask) => ask.id === id);
  if (!prior) {
    throw new RunError(`no oracle dispatch ${id} in ${log}: --again names the dispatch id of the earlier ask of the same question`, 'ORACLE_ROUTE');
  }
  if (prior.spent) throw new RunError(`the oracle was asked that question twice, so it ${SPENT}`, 'ORACLE_ROUTE');
  return prior;
}

/** `run.cjs dispatch-log --tier oracle`: route and log one ask. */
function dispatchOracle(intentId, options) {
  const [again, differs] = [text(options.again), text(options.new)];
  if (options.again !== undefined && !again) throw new RunError('--again names the dispatch id of the earlier ask of the same question', 'BAD_ARGS', 1);
  if (again && differs) throw new RunError('an ask is the same question once more, --again, or another one, --new, never both', 'BAD_ARGS', 1);
  const root = lib.primaryRoot(options.cwd);
  const tree = options.tree || lib.repoRoot(options.cwd);
  const log = logFile(root, intentId);
  const asks = oracleAsks(root, intentId);
  const prior = again ? repeatedAsk(asks, again, log) : null;
  // A second ask that names no item is about the item of the first, so the ladder and the readers of the log find it there.
  const id = options.item ? String(options.item) : (prior && prior.item) || '';
  if (id && !lib.findIntent(lib.readLedger(tree), intentId).items.some((item) => item.id === id)) {
    throw new RunError(`work item not found in the live ledger: ${intentId}/${id}`, 'ITEM_NOT_FOUND');
  }
  const last = id && asks.filter((ask) => ask.item === id).pop();
  if (last && !again && !differs) {
    throw new RunError(`the oracle was asked about ${id} already, so say what this ask is: pass ${askForms(last)}`, 'ORACLE_ROUTE');
  }
  const chosen = oracleRoute(lib.readConfig(tree, options.config), Boolean(again));
  const dispatchId = options.dispatch_id || crypto.randomUUID();
  const describe = readerHandle(tree, intentId, id, chosen.agent);
  const line = [
    new Date().toISOString(), intentId, id, 'oracle', chosen.agent, '', dispatchId,
    ...(again ? [`again=${again}`] : []), ...(differs ? [`new=${differs}`] : []),
  ].join('\t');
  fs.mkdirSync(path.dirname(log), { recursive: true });
  fs.appendFileSync(log, `${line}\n`, 'utf8');
  return {
    exit: 0,
    payload: { log, line, dispatch_id: dispatchId, tree, ...chosen, again, describe },
    out: [
      `oracle ${again ? 'second' : 'first'} ask: dispatch ${chosen.agent} model ${chosen.model} effort ${chosen.effort}`,
      `dispatch ${dispatchId}`,
      `describe ${describe}`,
      `logged ${id || intentId} -> ${log}`,
    ],
  };
}

module.exports = { askedBefore, dispatchOracle, isOracleDispatch, oracleAsks, oracleRoute };
