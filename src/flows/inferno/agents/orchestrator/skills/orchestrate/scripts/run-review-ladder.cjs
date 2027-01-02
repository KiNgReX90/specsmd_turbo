'use strict';

/**
 * The review ladder: who acts on an item next, and the agent each actor is on this host.
 *
 * Split from run-review.cjs when the ladder got its end (P3 of the improvement plan): the step
 * that records a review and the rule that reads the record are two questions. run-review.cjs
 * re-exports every name here, so frontier, the oracle route and the review step read one ladder.
 *
 * A miss is a fix review that weighs serious (weightOf in run-review-file.cjs). The ledger counts
 * an item's misses once and never starts over (missCount in state-review.cjs):
 *
 *   miss 1   the warm builder, or a fresh strong one when the cheap tier built it
 *   miss 2   a fresh escalate builder, which finds the root cause before it fixes
 *   miss 3   the oracle; the escalate builder builds its decision
 *   miss 4   the user: the ladder ends, the item is held, every item not depending on it builds
 *
 * In an intent planned under the new rules (run-rules.cjs) miss 4 and every later one name the actor `cause` and not the
 * user: the oracle's agent, asked where the fault lies and not for a repair (run-review-cause.cjs). The item is held as it is
 * for the user, until the cause of that very count of misses is on record. Then the escalate builder takes what it says.
 *
 * A fix review whose findings are all minor is no miss: the warm builder corrects and the item
 * settles. A finding that repeats an earlier round goes to the oracle at once, below miss 4, and
 * the warm builder of its tier builds the decision; it counts as a miss when it weighs serious.
 *
 * A finding on the brief or an item spec goes to no builder, since a builder never edits the ledger:
 * the orchestrator commits its fix (nextStep). The oracle and the user keep their rungs over it. Under the new rules the
 * review of that fix counts no miss, and the oracle is asked where the second one leaves the plan open. Its decision may ask
 * something of the code, which no reading of the plan may name, so a builder takes it then, and the review where it asks nothing.
 *
 * In an intent under the new rules the lines also say what has to stand in the item before its next builder starts, once a
 * finding came back or says that the plan promises too much (run-review-decided.cjs).
 */

const path = require('path');

const { missCount, planReadings } = require('./state-review.cjs');
const { askedBefore } = require('./run-oracle-route.cjs');
const { causeAnswers, decisionOwed, decisionStep } = require('./run-review-decided.cjs');
const { causeAskCall, itemDispatchCall, itemReviewCall, recordCauseCall } = require('./run-call.cjs');
const { asksList, correctionLines } = require('./run-correction.cjs');
const { ownerLines } = require('./run-facts.cjs');
const { LAST_MISS, allStruck, causeAsk, struckLines } = require('./run-review-cause.cjs');
const { isNew } = require('./run-rules.cjs');
const { planFile } = require('./run-review-delta.cjs');
const { reviewPath } = require('./run-review-file.cjs');
const { readItemReview } = require('./run-review-quality.cjs');

/**
 * The key of each actor's `roles` entry on each host: the one the installer renders that
 * role's pins from. The host dispatches the agent the key names, `specsmd-inferno-<key>` on
 * Claude and `specsmd_inferno_<key>` on Codex, the agents the flow's own files define. The
 * reviewer's and the scanner's agents arrive with their roles, and so does `quality`, the
 * quality lens beside the contract review of an item (run-review-quality.cjs). `cause` is the
 * oracle, asked where the fault lies, and only an intent under the new rules (run-rules.cjs) reaches
 * it, `scout`, `cross-check` and `breaker`. Codex has no scout and no breaker, and its scanner reads the plan.
 */
const ROLES = {
  claude: {
    cheap: 'builder-cheap', strong: 'builder', escalate: 'builder-escalate', oracle: 'oracle', reviewer: 'reviewer', scanner: 'scanner',
    quality: 'reviewer-quality', cause: 'oracle', scout: 'scout', 'cross-check': 'cross-check', breaker: 'breaker',
  },
  codex: {
    cheap: 'builder_cheap', strong: 'builder_strong', escalate: 'builder_escalate', oracle: 'oracle', reviewer: 'reviewer', scanner: 'scanner',
    quality: 'reviewer_quality', cause: 'oracle', 'cross-check': 'scanner',
  },
};

/**
 * The config key that pins an actor's model on Claude ahead of its role entry. The quality lens
 * has none: `review.model` is the contract reviewer's, so its role entry or its own pin decides.
 * The scout, the cross-check and the breaker have none either, and the cause takes the oracle's.
 */
const PINS = {
  reviewer: (config) => config.review && config.review.model, scanner: (config) => config.scan && config.scan.model, quality: () => null,
  cause: (config) => config.models && config.models.oracle, scout: () => null, 'cross-check': () => null, breaker: () => null,
};

/** The tier that builds an item first. Complexity alone decides it. */
function tierOf(item) {
  return item.complexity === 'low' ? 'cheap' : 'strong';
}

/**
 * The agent and model this host dispatches for an actor. The agent is always the host's own
 * for that role, since the installer pins the role's model on exactly that agent. On Codex the
 * model is the role entry's alone, because the spawned agent's pin wins. On Claude it is
 * `models.<tier>`, `review.model` for the reviewer or `scan.model` for the scanner, before the
 * role entry's; the quality lens's is its role entry's. The user is no agent: both are null.
 */
function hostActor(actor, config = {}) {
  const host = config.host === 'codex' ? 'codex' : 'claude';
  const key = ROLES[host][actor];
  if (!key) return { agent: null, model: null };
  const roles = config.roles && typeof config.roles === 'object' ? config.roles : {};
  const role = roles[key] && typeof roles[key] === 'object' ? roles[key] : {};
  const roleModel = (typeof role.model === 'string' && role.model) || null;
  if (host === 'codex') return { agent: `specsmd_inferno_${key}`, model: roleModel };
  const pinned = PINS[actor] ? PINS[actor](config) : config.models && config.models[actor];
  return { agent: `specsmd-inferno-${key}`, model: pinned || roleModel };
}

/**
 * Whether the last review sent the item back: a fix that weighs serious or repeat, or one of a
 * ledger written before the weight. A clean or settled review, or a minor-only fix, sends nobody up.
 */
const sentBack = (item) => item.review === 'fix' && item.review_weight !== 'minor';

/**
 * Who acts on the item next: `actor` (a builder tier, `oracle`, `user` or `cause`), its `agent` on this
 * host, `builder`, the tier that builds what comes next (the oracle's decision, the user's
 * answer), `fresh` when that builder never held the item, and `misses`, the count on record.
 */
function nextActor(item, config = {}) {
  const tier = item.review_tier || tierOf(item);
  const misses = missCount(item);
  let [actor, builder] = [tier, tier];
  if (sentBack(item)) {
    if (misses >= LAST_MISS) [actor, builder] = [!isNew(item) ? 'user' : item.cause ? 'escalate' : 'cause', 'escalate'];
    else if (misses === LAST_MISS - 1) [actor, builder] = ['oracle', 'escalate'];
    else if (item.review_weight === 'repeat' || planReadings(item) > 1) actor = 'oracle';
    else if (misses === 2) [actor, builder] = ['escalate', 'escalate'];
    else if (misses === 1 && tier === 'cheap') [actor, builder] = ['strong', 'strong'];
  }
  return { actor, agent: hostActor(actor, config).agent, builder, fresh: builder !== tier, misses };
}

/** Whether the ladder ended: no builder takes the item until the user answers, or until its cause is on record. */
const isBlocked = (item) => ['user', 'cause'].includes(nextActor(item).actor);

/** The tier that builds the version the next review reads: the warm builder, or the one the oracle or the user answers. */
const builtBy = (item) => nextActor(item).builder;

/** The actor with the model the host names for it, as frontier and review print it. */
function actorLabel(item, config) {
  const { actor } = nextActor(item);
  const { model } = hostActor(actor, config);
  return model ? `${actor} ${model}` : actor;
}

/**
 * The one line frontier and review both print for a rejected item. `at` holds the `tree` and the
 * `intent`, so the oracle's line says how to ask again about an item its log holds an ask for.
 */
function nextLine(id, item, config, at) {
  const next = nextActor(item, config);
  const label = next.agent ? `${actorLabel(item, config)} ${next.agent}` : next.actor;
  const loop = 'then commit and run review again';
  if (next.actor === 'cause') return causeLine(id, item, label, next.misses, at);
  if (item.cause && next.misses >= LAST_MISS) return faultLine(id, item, label, next.misses, at);
  if (next.actor === 'user') {
    return `next user: ${id} missed ${next.misses} reviews, so the ladder ends and no builder takes it: put it before the user in ` +
      'two sentences, what still fails and why the fixes missed, with your recommendation, and keep building every item that ' +
      `does not depend on it. The user's answer goes to the escalate builder as one correction, ${loop}`;
  }
  if (next.actor === 'oracle') {
    const why = next.misses === LAST_MISS - 1 ? `${id} missed ${next.misses} reviews, so `
      : item.review_weight === 'repeat' ? 'a finding repeats an earlier round, so '
        : `${planReadings(item)} readings left the plan of ${id} open, so `;
    const to = next.fresh ? `a fresh ${next.builder} builder with every finding so far` : `the warm ${next.builder} builder as a correction`;
    // A kind that came back ends with a rule, and only a set built from that rule shows that it does (agents/oracle/agent.md).
    // An item asked about for its misses alone owes the same: the next miss ends the ladder at the user, so this is its one ask.
    const kind = item.review_weight === 'repeat' ? 'the repeated kind' : 'the kind behind those findings';
    const step = at ? decisionStep(at.tree, at.intent, item) : null;
    const atOnce = at && planAlone(item, planAsked(at.tree, at.intent, item)) ? '; where the code does what that decision says already, no builder goes: run review again at once' : '';
    const then = step ? `, and so does an answer that leaves out what to commit next: ${step}. Then` : ', then';
    return `next ${label}: ${why}ask it about ${id} with every finding so far, for the rule that ends ${kind} and the set that proves it` +
      `${at ? askedBefore(at.tree, at.intent, id) : ''}; a clause of that rule with no row in the set or resting on a value from outside ` +
      'that was not read there, a source or a way into the rule that the set does not name, or a reason to leave something as it is that ' +
      `no row tried to break, goes back to the same oracle as a message, which is no new ask${then} its decision goes to ${to}, ${loop}${atOnce}`;
  }
  if (next.fresh && next.actor === 'escalate') {
    return `next ${label}: a fresh builder takes ${id} over with every finding so far, reproduces what still fails, names its root ` +
      `cause and why both fixes missed, then fixes, ${loop}`;
  }
  if (next.fresh) return `next ${label}: a fresh builder takes ${id} over with every finding so far, ${loop}`;
  if (item.review_weight === 'minor') {
    return `next ${label}: every finding is minor, so send them to the warm builder of ${id} as one correction, run verify-item on it, ` +
      'commit and run review again: a correction inside the files the review lists or its findings name settles with no second review';
  }
  return `next ${label}: send every finding to the warm builder of ${id} as one correction, ${loop}`;
}

/** The line of an item that waits for its cause: who is asked, or what is wrong with the file it wrote, or that nobody recorded it. */
function causeLine(id, item, label, misses, at) {
  if (item.cause_problem) return `next cause: no builder takes ${id}, since ${item.cause_problem}`;
  if (item.cause_written) return `next cause: no builder takes ${id} before its cause is on record: run ${recordCauseCall(at.tree, id, at.intent)}`;
  return `next ${label}: ${id} missed ${misses} reviews, so no builder takes it: ask where the fault lies, and not for a repair. ` +
    `Log the ask by ${at ? causeAskCall(at.tree, at.intent, id) : 'dispatch-log'} and give the oracle the lines below as its question. Keep building every item that does not depend on it`;
}

/** The line of an item whose cause is on record: what its next builder, or the planner before it, does by the fault it names. */
function faultLine(id, item, label, misses, at) {
  const { fault, change } = item.cause;
  const loop = 'then commit and run review again';
  const does = change.replace(/\s+/g, ' ').trim();
  if (fault === 'plan') {
    const open = at ? decisionStep(at.tree, at.intent, item) : null;
    // A review at once has nothing to read where the rewrite has had its reader, and is refused while a closed-list test is owed.
    const atOnce = at && (open || causeAnswers(at.tree, at.intent, item)) && !asksList(at.tree, at.intent, item);
    const code = `a fresh builder takes ${id} over with the new text, ${loop}${atOnce ? '; where the code does what it says already, run review again at once' : ''}`;
    return open ? `next planner: the cause of miss ${misses} is the plan, so ${open}. Then next ${label}: ${code}` : `next ${label}: the plan was the fault and the spec says it anew: ${code}`;
  }
  const why = {
    approach: `the way ${id} is solved can not hold its criterion, so a fresh builder builds the other one, with every finding so far: ${does}`,
    reading: `the findings struck here ask what no criterion asks, so a fresh builder takes the rest as one correction: ${does}`,
    flow: `the flow itself sent ${id} back, so a fresh builder takes every finding the way round it: ${does}`,
  };
  return `next ${label}: ${why[fault]}, ${loop}`;
}

/**
 * The line before a correction's: the dispatch-log it starts with, for the builder that takes it. A
 * correction made before its dispatch-log lies in no dispatch, and no later one can claim it.
 * Past the end of the ladder that call takes the user's answer, without which it is refused (run-dispatch-round.cjs).
 */
function dispatchLine(tree, intent, item, config) {
  const { actor, builder } = nextActor(item, config);
  return `first, right before the ${builder} builder of ${item.id} starts: ` +
    itemDispatchCall(tree, intent, item.id, builder, hostActor(builder, config).agent) + (actor === 'user' ? ' --why "<the user\'s answer>"' : '');
}

/** The files of the plan the findings of the item's recorded review ask to change, and whether it asks for anything else. A review that does not read asks for no plan file. */
function planAsked(tree, intent, { id, rules }) {
  const rel = reviewPath(intent, id);
  let review;
  try {
    review = readItemReview(tree, intent, id, { recorded: true, rules });
  } catch (error) {
    if (error.code !== 'BAD_REVIEW' && error.code !== 'ENOENT') throw error;
    return { plan: [], code: true };
  }
  const named = review.findings.map((finding) => path.posix.normalize(finding.file));
  const plan = [...new Set(named.filter((file) => planFile(rel, file)))];
  return { plan, code: review.survivors.length > 0 || named.some((file) => !plan.includes(file)) };
}

/** Whether the review asks for a change of the plan and of nothing else, under the rules that read such a change as no miss. */
const planAlone = (item, { plan, code }) => isNew(item) && plan.length > 0 && !code;

/**
 * Who takes a rejected item of `intent` next, and the lines frontier and review print for it: the
 * dispatch-log its next builder starts with, then who that is, then the plan files whose finding the
 * orchestrator answers itself. With no finding on anything else no builder goes out below the oracle.
 */
function nextStep(tree, intent, item, config) {
  const next = nextActor(item, config);
  const line = nextLine(item.id, item, config, { tree, intent });
  if (next.actor === 'cause') return { next, lines: [line, ...(item.cause_problem || item.cause_written ? [] : causeAsk(tree, intent, item))] };
  // A minor review ends nothing, whatever the count: its finding on the plan goes to the orchestrator alone.
  const ended = sentBack(item) && next.misses >= LAST_MISS;
  if (item.cause && allStruck(tree, intent, item)) {
    return {
      next: { actor: 'reviewer', agent: null, builder: null, fresh: false, misses: next.misses },
      lines: [`next reviewer: the cause of miss ${next.misses} strikes every finding of ${item.id}, so no builder takes it: run ${itemReviewCall(tree, item.id, intent)}`, ...struckLines(item)],
    };
  }
  // The oracle's line says the same behind its ask. Below it a finding on the plan alone may hold the builder back (run-dispatch-round.cjs).
  const first = ended || next.actor === 'oracle' ? null : decisionOwed(tree, intent, item);
  const lines = [...(first ? [`next orchestrator: ${first}`] : []), dispatchLine(tree, intent, item, config), line, ...struckLines(item), ...correctionLines(tree, intent, item), ...ownerLines(tree, intent, item)];
  const { plan, code } = planAsked(tree, intent, item);
  if (plan.length === 0) return { next, lines };
  const rerun = itemReviewCall(tree, item.id, intent);
  const own = (then) => `next orchestrator: a finding asks to change ${plan.join(' and ')}, which no builder may edit: commit that fix yourself, ` +
    `in one commit that changes no code, ${then}`;
  // Under the new rules the plan is settled before the builder goes, and not after: a review in between would read code nobody corrected.
  if (code || ended || next.actor === 'oracle') return { next, lines: [...lines, own(!isNew(item) ? `then run ${rerun}` : `before that builder${code || ended ? '' : ', or that review,'} starts`)] };
  return {
    next: { actor: 'orchestrator', agent: null, builder: null, fresh: false, misses: next.misses },
    lines: [first ? `next orchestrator: ${first}. That commit is the whole correction: run ${rerun} after it` : own(`then run ${rerun}`)],
  };
}

const nextLines = (tree, intent, item, config) => nextStep(tree, intent, item, config).lines;

module.exports = {
  LAST_MISS, ROLES, actorLabel, builtBy, dispatchLine, hostActor, isBlocked, nextActor, nextLine, nextLines, tierOf,
  nextStep,
};
