'use strict';

/**
 * The item frontier of one claimed intent: which work items may be dispatched now.
 *
 * Split out of run-intents.cjs on 2026-09-10, when that file crossed the ceiling. The
 * boundary is the subject. What stayed there is the intent, its claim and its worktree. This
 * is the graph of items inside it: what each manifest promises, which items their dependencies
 * have released, who owns which path, and which tier builds them. `run-frontier.test.cjs` was
 * already named for it.
 */

const lib = require('./run-lib.cjs');
const scheduler = require('./team-scheduler.cjs');
const ownership = require('./run-ownership.cjs');
const writes = require('./run-writes.cjs');
const probes = require('./run-probes.cjs');
const { wiringErrors } = require('./run-wiring.cjs');
const { prerequisiteManifests } = require('./run-prerequisites.cjs');
const { isComplete, isDeferred } = require('./state-transition.cjs');
const { REINSTALL, completedBeforeReviewRule, reviewLands, reviewRuleSince } = require('./state-review.cjs');
// The tier and the ladder live with the review that moves an item up it, so frontier and
// `run.cjs review --item` print the same actor.
const { LAST_MISS, actorLabel, hostActor, isBlocked, nextActor, nextLines, tierOf } = require('./run-review.cjs');
const { integrateAgainCall, integrateCall, itemReviewCall } = require('./run-call.cjs');
const { waitFloorRefusal } = require('./run-codex-wait.cjs');
const { RunError } = require('./run-error.cjs');
const { frontierFindings } = require('./run-plan-lint.cjs');
const { pathCheck, startedItems } = require('./run-manifest-paths.cjs');
const { formErrors } = require('./run-plan-edges.cjs');
const { stages } = require('./run-frontier-stage.cjs');
const { deltas, releases } = require('./run-release.cjs');
const { heldBy, shippedIn } = require('./state-holds.cjs');

/**
 * The hour the proof rule landed. Every ledger written before it carries completed items and
 * no proof at all: the integrate of the day ran the same cheap checks and recorded nothing, so
 * those completions count as proved. An item completed after this hour was marked by something
 * that had the sha available and did not write it.
 */
const PROOF_RULE_LANDED = Date.parse('2026-09-09T18:00:00Z');

/**
 * A work item counts as proved when an integration recorded the sha it ran the checks on, or
 * when it was completed under the flow that predates that rule. A completed item with no proof
 * and a recent timestamp is a run interrupted between the mark and the checks, so its
 * successors stay held until an integration proves the tree it landed on.
 */
function itemProved(item) {
  if (item.integrated_sha) return true;
  const completed = Date.parse(item.completed_at || '');
  return Number.isNaN(completed) || completed < PROOF_RULE_LANDED;
}

/** The same for the item review, clean or settled: owed by every item completed after this host's cutover. */
function itemReviewed(item, since) {
  return reviewLands(item.review) || completedBeforeReviewRule(item.completed_at, since);
}

function itemIntegrated(item, since) {
  return isComplete(item.status) && itemProved(item) && itemReviewed(item, since);
}

/** `intentId` is the intent the frontier was named, so each printed call reaches this intent's item. */
function heldLine(item, tree, since, intentId) {
  const integrate = integrateCall(tree, item.id, intentId);
  if (!itemProved(item)) return `HELD ${item.id}: completed with no integration proof, run ${integrate} to prove it`;
  return `HELD ${item.id}: completed with no clean item review, run ${itemReviewCall(tree, item.id, intentId)}, ` +
    `then ${integrate}${since === null ? `. ${REINSTALL}` : ''}`;
}

/** The checkout whose .codex/config.toml Codex reads: the primary one, or the tree outside git. */
function codexProject(tree) {
  try {
    return lib.primaryRoot(tree);
  } catch (error) {
    if (error.code === 'NO_REPO') return tree;
    throw error;
  }
}

function loadItems(tree, intent) {
  // A deferred item is out of this intent (state-defer.cjs): never validated, never offered.
  return intent.items
    .filter((item) => !isComplete(item.status) && !isDeferred(item.status))
    .map((item) => {
      const spec = lib.readItemSpec(tree, intent.id, item.id);
      const manifest = spec.manifest || {};
      return {
        id: item.id,
        title: spec.frontmatter.title || item.title,
        kind: item.kind || String(spec.frontmatter.kind || '').toLowerCase(),
        complexity: item.complexity || String(spec.frontmatter.complexity || '').toLowerCase(),
        depends_on: item.depends_on,
        review: item.review,
        review_tier: item.review_tier,
        review_misses: item.review_misses,
        review_rejections: item.review_rejections,
        review_weight: item.review_weight,
        context: manifest.context || {},
        ownership: manifest.ownership || {},
        reads: manifest.reads,
        builds_on: manifest.builds_on || [],
        writes: manifest.writes,
        design_contract: manifest.design_contract,
        provides: manifest.provides,
        consumes: manifest.consumes,
        probes: manifest.probes,
        description: spec.description,
        diagnosis: manifest.diagnosis,
        file: spec.file,
      };
    });
}

/**
 * What the completed items of the intent provide. A provider that already landed still wires
 * its consumers. A completed spec that is gone provides nothing rather than failing the run.
 */
function completedManifests(tree, intent) {
  return intent.items.filter((item) => isComplete(item.status)).map((item) => {
    try {
      return lib.readItemSpec(tree, intent.id, item.id).manifest || {};
    } catch (error) {
      return {};
    }
  });
}

/**
 * The contract check, plus the one team-scheduler cannot make: the paths of an item no builder
 * took yet have to exist, or be owned by an item this one depends on that has not completed yet,
 * nor is committed by `built`, or be named by its `builds_on` in an intent that is still open
 * (run-manifest-paths.cjs).
 */
function contractErrors(tree, intent, items, built) {
  const errors = [];
  const pathErrors = pathCheck(tree, intent, built);
  for (const item of items) {
    errors.push(...scheduler.validateWorkItem(item).errors);
    errors.push(...probes.shapeErrors(item.id, item.probes));
    errors.push(...probes.diagnosisErrors(item));
    errors.push(...writes.writesErrors(item.id, item.writes));
    errors.push(...formErrors(item, intent.id));
    errors.push(...pathErrors(item));
  }
  return errors;
}

/**
 * The wiring of the open items. What a prerequisite that has not shipped provides counts for the items that wait
 * on it alone, so the items are checked per set of intents they wait on, the free ones as one.
 */
function wiring(tree, ledger, intent, items, config) {
  const held = heldBy(items, shippedIn(ledger));
  const waitsFor = (item) => [...(held.get(item.id) || [])].sort().join(' ');
  const own = [...items, ...completedManifests(tree, intent)];
  const errors = [...new Set(items.map(waitsFor))].flatMap((on) => {
    const { landed, later } = prerequisiteManifests(tree, ledger, intent, on.split(' ').filter(Boolean));
    return wiringErrors(tree, intent.id, items.filter((item) => waitsFor(item) === on), [...own, ...landed], config, later);
  });
  return [...new Set(errors)];
}

/**
 * How the run goes on once only items that wait on another intent are left: one line for each set of intents that lets an
 * item go, with the fold that brings them into this tree, and, where a claimed intent owes no other step, that its run ends here.
 */
function foldLines(tree, intent, waiting, owes) {
  const sets = waiting.filter((holds) => holds.every((hold) => hold.intent)).map((holds) => [...new Set(holds.map((hold) => hold.intent))].join(' and '));
  const lines = [...new Set(sets)].map((names) =>
    `once ${names} ${names.includes(' and ') ? 'have' : 'has'} shipped, run ${integrateAgainCall(tree, [])} to fold the base in`);
  return lines.length > 0 && !owes && intent.status === 'in_progress' ? [...lines, `until then nothing of ${intent.id} is left to do: end the run here`] : lines;
}

function frontier(intentId, options) {
  const tree = options.tree || lib.repoRoot(options.cwd);
  const ledger = lib.readLedger(tree);
  const intent = lib.findIntent(ledger, intentId);
  const items = loadItems(tree, intent);
  const config = lib.readConfig(tree, options.config);
  const refusal = config.host === 'codex' ? waitFloorRefusal(codexProject(tree)) : null;
  if (refusal) throw new RunError(refusal, 'NO_WAIT_FLOOR');
  const since = reviewRuleSince(tree);
  const integrated = (item) => itemIntegrated(item, since);

  // The plan's form comes first: a finding goes back to the planner before anything is ready.
  const planFindings = frontierFindings(tree, intent, config);
  if (planFindings.length > 0) return { exit: 2, payload: { ok: false, errors: planFindings }, out: planFindings };

  // Which items have let the ones after them go, and what still holds an item back (run-release.cjs).
  const release = releases(tree, intent, { integrated, config });
  const errors = contractErrors(tree, intent, items, release.released);
  if (errors.length === 0) errors.push(...wiring(tree, ledger, intent, items, config));
  if (errors.length > 0) {
    return { exit: 2, payload: { ok: false, errors }, out: errors.map((error) => `INVALID ${error}`) };
  }

  // A completed item is never re-validated and never re-dispatched, whatever its proof: its
  // manifest names the tree of the day it landed, and re-reading it fails on a file the item
  // itself deleted. Without a proof it holds its successors instead, until an integration
  // proves the tree it landed on (2026-09-09).
  const held = intent.items.filter((item) => isComplete(item.status) && !integrated(item));
  const holding = new Map(items.map((item) => [item.id, release.holds(item)]));
  // An item a builder took stands where it stands, also while a correction of one before it is not committed.
  const begun = startedItems(tree, intent.id, items);
  const unblocked = items.filter((item) => holding.get(item.id).length === 0 || begun.has(item.id));
  // An item whose review ladder ended waits for the user, and only it: every item that does not
  // depend on it is given out, and one that does waits, since it never completes meanwhile.
  const blocked = unblocked.filter(isBlocked);
  const open = unblocked.filter((item) => !blocked.includes(item));

  // The evidence a corrective item was planned on, replayed on the tree it is about to be
  // built in. Stale evidence is a cause nobody measured here, and dispatching on it is how a
  // plan asserted a pixel cause it had never seen (2026-09-09). Only an item nobody dispatched
  // or reviewed is about to be built on it. A stale probe holds its own item: on 2026-11-10 the
  // stale probes of three built items stopped the whole frontier and hid the two truly ready.
  // The existence check of an item's paths asks the same startedItems (run-manifest-paths.cjs).
  const started = new Set(open.map((item) => item.id).filter((id) => begun.has(id)));
  const stale = [];
  const notes = [];
  const given = open.filter((item) => {
    const errors = started.has(item.id) ? [] : probes.replayErrors(tree, [item], { config, notes });
    stale.push(...errors);
    return errors.length === 0;
  });
  if (stale.length > 0 && given.length === 0) {
    return { exit: 2, payload: { ok: false, errors: stale }, out: [...stale.map((error) => `INVALID ${error}`), ...notes] };
  }
  // `ready` means dispatch this. An item a builder took prints where it stands instead
  // (run-frontier-stage.cjs), and still counts wherever its files matter to another item: an
  // orchestrator read a built item's `ready` beside the `waiting` of the item that came next, and
  // sent that one's builder into the tree before the integrate it waited on (2026-11-17).
  const ready = given.filter((item) => !started.has(item.id));
  const taken = given.filter((item) => started.has(item.id));
  const stageOf = stages(tree, ledger, intent.id, taken, { config, configFile: options.config });

  const waiting = items.filter((item) => !unblocked.includes(item));
  const owns = (item) => item.ownership.editable || [];
  const shares = (entry, other) => owns(other).some((owned) => lib.overlaps(entry, owned, tree));

  const serialize = [];
  for (let i = 0; i < given.length; i += 1) {
    for (let j = i + 1; j < given.length; j += 1) {
      const shared = owns(given[i]).filter((entry) => shares(entry, given[j]));
      if (shared.length > 0) serialize.push({ items: [given[i].id, given[j].id], shared });
    }
  }

  // Each ready item was let go above, so the scheduler weighs their files alone.
  const letGo = new Set(intent.items.map((item) => item.id).filter((id) => !ready.some((item) => item.id === id)));
  const dispatch = scheduler
    .selectDispatchableItems(ready, { completedIds: letGo, tree, inFlightItems: taken })
    .map((item) => item.id);

  // A batch is only a saving when the items could not have run in parallel anyway: same
  // tier, low complexity, and ownership nothing else in the frontier touches.
  const alone = (item) =>
    owns(item).every((entry) => !given.some((other) => other !== item && shares(entry, other)));
  const batch = [];
  let group = [];
  for (const item of ready) {
    const eligible = item.complexity === 'low' && alone(item);
    if (eligible && (group.length === 0 || nextActor(group[0]).actor === nextActor(item).actor)) group.push(item);
    else {
      if (group.length > 1) batch.push(group.map((entry) => entry.id));
      group = eligible ? [item] : [];
    }
  }
  if (group.length > 1) batch.push(group.map((entry) => entry.id));

  const shape = (item) => {
    const { actor } = nextActor(item);
    return { id: item.id, complexity: item.complexity, kind: item.kind, tier: actor, model: hostActor(actor, config).model };
  };
  const at = (state) => taken.filter((item) => stageOf.get(item.id).state === state).map((item) => ({ ...shape(item), ...stageOf.get(item.id).detail }));
  const out = held.map((item) => heldLine(item, tree, since, intent.id));
  for (const item of blocked) {
    out.push(`blocked ${item.id}: the ladder ended at miss ${LAST_MISS}, so no builder takes it until the user answers`);
    out.push(...nextLines(tree, intent.id, item, config));
  }
  for (const item of given) {
    const stage = stageOf.get(item.id);
    out.push(...(stage ? stage.lines : [`ready ${item.id} ${item.complexity} ${item.kind || 'unset'} ${actorLabel(item, config)}`]));
  }
  const deferred = intent.items.filter((item) => isDeferred(item.status));
  const dependency = ({ id, shares: file, intent: other }) => (other ? `intent ${other}` : file ? `${id} (shares ${file})` : deferred.some((item) => item.id === id) ? `${id} (deferred)` : id);
  if (given.length === 0) out.push(...foldLines(tree, intent, waiting.map((item) => holding.get(item.id)), out.length > 0));
  for (const item of waiting) out.push(`waiting ${item.id} on ${[...new Set(holding.get(item.id).map(dependency))].join(', ')}`);
  // What an item before it changed since its builder went out, for that builder's next correction.
  const changed = taken.flatMap((item) => deltas(tree, intent, item).map((file) => ({ item: item.id, path: file })));
  for (const { item, path: file } of changed) out.push(`delta ${item} ${file}`);
  for (const pair of serialize) out.push(`serialize ${pair.items.join(' + ')} (shares ${pair.shared.join(', ')})`);
  for (const group2 of batch) out.push(`batch ${group2.join(',')}`);
  // The ownership the planner missed: a file outside the item that names what the item owns,
  // and a caller the item does not cite of a function it writes through.
  const closure = writes.addCallers(tree, given, items, ownership.candidates(tree, given, items));
  out.push(...ownership.candidateLines(closure));
  out.push(...stale.map((error) => `INVALID ${error}`));
  if (out.length === 0) out.push('no item left in this intent');
  for (const item of deferred) out.push(`deferred ${item.id}: ${item.deferred_reason || 'no reason recorded'}`);
  out.push(...notes);
  return {
    exit: held.length > 0 ? 3 : 0,
    payload: {
      ready: ready.map(shape),
      dispatched: at('dispatched'),
      built: at('built'),
      waiting: waiting.map((item) => ({ ...shape(item), on: holding.get(item.id) })),
      delta: changed,
      held: held.map((item) => item.id),
      blocked: blocked.map((item) => item.id),
      deferred: deferred.map((item) => ({ id: item.id, reason: item.deferred_reason })),
      serialize,
      dispatch,
      batch,
      candidates: closure.found,
      skipped: closure.skipped,
      invalid: stale,
    },
    out,
  };
}

module.exports = { frontier, itemIntegrated, loadItems, tierOf };
