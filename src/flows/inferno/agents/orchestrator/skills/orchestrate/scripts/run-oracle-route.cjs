'use strict';

/**
 * The oracle's route. The first ask of a question runs at the model and effort of the host's
 * `roles.oracle`. The same question asked again, because the oracle returned `blocked` or its
 * answer did not hold, names the earlier ask with `--again` and runs once more on the same agent
 * and model at effort `max`. A third ask of it is refused: it goes with both answers to the user.
 * The end of the review ladder goes before that: an item first asked about at its third missed review
 * goes to the user at its fourth, and who looks at it there may still order the second ask.
 * On Codex the spawned agent's pin wins over what a dispatch passes, so there the second ask runs
 * on the pin.
 *
 * An item that has an ask on record gets no other one until the call says what it is: `--again
 * <dispatch id>` for the same question, `--new "<what differs>"` for another. Without that a
 * second ask went out, and was logged, as a first one. An ask at plan time names no item, so
 * there only `--again` tells the two apart.
 *
 * An answer that lists nothing to commit into the item goes back to the same oracle as a message, which is no ask. So for
 * an item of an intent under the new rules whose decision is owed (run-review-decided.cjs), and which was asked about since
 * its review on record, `--new` is refused: it would spend another ask on the question that is open.
 *
 * `run.cjs dispatch-log --tier oracle` routes and logs an ask. It takes no baseline: an oracle
 * edits nothing, and a record of its own would supersede the builder's. Its log line is the
 * builder's seven tab separated fields (time, intent, item, tier, agent, batch, dispatch id),
 * followed by `again=<dispatch id>` on a second ask and `new=<what differs>` on another question, and
 * by the mark every line of the log ends on (run-dispatch-log.cjs).
 * A line written before that reads on: its `retry` is the ask it repeated. The review-loop
 * readout counts first and second asks by these fields.
 */

const crypto = require('crypto');

const lib = require('./run-lib.cjs');
const { appendLines, logFile, readLines } = require('./run-dispatch-log.cjs');
const { recordCauseCall } = require('./run-call.cjs');
const { readerHandle } = require('./run-describe.cjs');
const { missedOut } = require('./run-review-cause.cjs');
const { decisionOwed } = require('./run-review-decided.cjs');
const { refuseFlags } = require('./run-rules.cjs');
const { missCount } = require('./state-review.cjs');

const { RunError } = lib;

/** The first ask's model where the config names none, per host, its effort, and the effort of the second ask on Claude. */
const DEFAULT_MODEL = { claude: 'claude-opus-5-6', codex: 'gpt-6-astra' };
const DEFAULT_EFFORT = 'xhigh';
const AGAIN_EFFORT = 'max';
const AGENT = { claude: 'specsmd-inferno-oracle', codex: 'specsmd_inferno_oracle' };

/** The field of an ask for a cause, with the misses it is about. */
const CAUSE = 'cause=';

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

/**
 * The oracle asks of an intent's dispatch log, in order: the `time`, `id` and `item` of each one,
 * `again` with the ask it repeats, and `spent` once its question was asked twice.
 */
function oracleAsks(root, intentId) {
  // An ask for a cause is none of a question's two.
  const asks = readLines(root, intentId).filter(([, , , tier, agent, , , ...named]) => isOracleDispatch({ tier, agent }) && !named.some((field) => field.startsWith(CAUSE))).map((fields) => {
    const repeated = fields.slice(7).map((field) => /^(?:again|retry)=(.+)$/.exec(field)).find(Boolean);
    return { time: fields[0], id: fields[6], item: fields[2], again: repeated ? repeated[1] : null };
  });
  return asks.map((ask) => ({ ...ask, spent: Boolean(ask.again) || asks.some((other) => other.again === ask.id) }));
}

/** Whether the oracle was asked about `item` since `at`, the moment its review was recorded. */
const askedSince = (root, intentId, item, at) =>
  oracleAsks(root, intentId).some((ask) => ask.item === item && Date.parse(ask.time) > Date.parse(at));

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

/** Refuse an ask for a cause of an item that waits for none. */
function refuseCause(tree, intentId, item) {
  if (!missedOut(item) || item.cause) throw new RunError(`${item.id} waits for no cause: ${item.cause ? 'the one of this miss is on record' : 'run frontier for what it owes'}`, 'ORACLE_ROUTE');
  if (item.cause_written) throw new RunError(`the cause of ${item.id} is written: run ${recordCauseCall(tree, item.id, intentId)}`, 'ORACLE_ROUTE');
}

/** `run.cjs dispatch-log --tier oracle`: route and log one ask. */
function dispatchOracle(intentId, options) {
  const [again, differs, cause] = [text(options.again), text(options.new), Boolean(options.cause)];
  if (options.again !== undefined && !again) throw new RunError('--again names the dispatch id of the earlier ask of the same question', 'BAD_ARGS', 1);
  if (cause && (!options.item || again || differs)) {
    throw new RunError('--cause goes with --item and with neither --again nor --new: it asks where the fault lies, and is none of a question\'s two asks', 'BAD_ARGS', 1);
  }
  if (again && differs) throw new RunError('an ask is the same question once more, --again, or another one, --new, never both', 'BAD_ARGS', 1);
  const root = lib.primaryRoot(options.cwd);
  const tree = options.tree || lib.repoRoot(options.cwd);
  if (options.sweep !== undefined) refuseFlags(lib.findIntent(lib.readLedger(tree), intentId), `dispatch-log ${intentId} --tier oracle`, ['--sweep']);
  const asks = oracleAsks(root, intentId);
  const prior = again ? repeatedAsk(asks, again, logFile(root, intentId)) : null;
  // A second ask that names no item is about the item of the first, so the ladder and the readers of the log find it there.
  const id = options.item ? String(options.item) : (prior && prior.item) || '';
  const item = id ? lib.findIntent(lib.readLedger(tree), intentId).items.find((one) => one.id === id) : null;
  if (id && !item) throw new RunError(`work item not found in the live ledger: ${intentId}/${id}`, 'ITEM_NOT_FOUND');
  if (cause) refuseCause(tree, intentId, item);
  const last = !cause && id && asks.filter((ask) => ask.item === id).pop();
  const open = last && !again && askedSince(root, intentId, id, item.reviewed_at) ? decisionOwed(tree, intentId, item) : null;
  if (open) {
    throw new RunError('this is the same ask: send the answer back to the same oracle as a message' +
      `${last.spent ? '' : `, or pass --again ${last.id} when it gave none`}. Since the review of ${id} it was asked, and ${open}`, 'ORACLE_ROUTE');
  }
  if (last && !again && !differs) {
    throw new RunError(`the oracle was asked about ${id} already, so say what this ask is: pass ${askForms(last)}`, 'ORACLE_ROUTE');
  }
  const chosen = oracleRoute(lib.readConfig(tree, options.config), Boolean(again));
  const dispatchId = options.dispatch_id || crypto.randomUUID();
  const describe = readerHandle(tree, intentId, id, chosen.agent);
  const { log, lines: [line] } = appendLines(root, intentId, [[
    new Date().toISOString(), intentId, id, 'oracle', chosen.agent, '', dispatchId,
    ...(again ? [`again=${again}`] : []), ...(differs ? [`new=${differs}`] : []), ...(cause ? [`${CAUSE}${missCount(item)}`] : []),
  ]]);
  return {
    exit: 0,
    payload: { log, line, dispatch_id: dispatchId, tree, ...chosen, again, describe },
    out: [
      `oracle ${cause ? 'cause' : again ? 'second' : 'first'} ask: dispatch ${chosen.agent} model ${chosen.model} effort ${chosen.effort}`,
      `dispatch ${dispatchId}`,
      `describe ${describe}`,
      `logged ${id || intentId} -> ${log}`,
    ],
  };
}

module.exports = { askedBefore, askedSince, dispatchOracle, isOracleDispatch, oracleAsks, oracleRoute };
