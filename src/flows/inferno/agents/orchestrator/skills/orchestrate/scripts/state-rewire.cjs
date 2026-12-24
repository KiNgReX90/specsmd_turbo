'use strict';

/**
 * Giving one waiting item of an intent other edges: the `rewire-item` transition.
 *
 * A repair of a claimed intent can take away the reason one of its items waits on another: the base
 * landed what it waited for, or the item no longer reads what the other creates. The planner may not
 * edit the ledger of a claimed intent by hand and defer-item rewires only around an item it defers,
 * so such an edge stood until the other item was reviewed and integrated. This writes the whole list
 * of an item's `depends_on`, in the ledger the frontier reads and in the spec front matter the
 * plan-time scan reads, and keeps the moment and the reason on the ledger item.
 *
 * Every refusal comes before any write: an item that is closed or in hand, or that work has started on
 * (state-defer-work.cjs draws that line), since its builder has the tree its old edges gave it; an id
 * that is no item of the intent; a deferred one, which would hold the item for good; and a cycle. The
 * spec's prose is the planner's, and the plan lint names a Test Plan line that still integrates with
 * an item it no longer depends on.
 */

const fs = require('fs');
const path = require('path');
const {
  TransitionError, loadState, locateWorkItems, getIntent, statusOf, isComplete, isDeferred, nowIso,
} = require('./state-ledger.cjs');
const { listValues, setListValues } = require('./state-lists.cjs');
const { quotedScalar } = require('./state-block.cjs');
const { DEFERRABLE, NONE, field, frontMatter, pathTo, setFields, writeTogether } = require('./state-defer.cjs');
const { workOn } = require('./state-defer-work.cjs');

const DEFAULT_STATE_PATH = '.specs-inferno/state.yaml';

const refuse = (item, why, code) => {
  throw new TransitionError(`refusing to rewire ${item}: ${why}`, code);
};

/** `--depends-on b,c`, or `none` for no edge at all, as the ids the item waits on from now. */
function parseEdges(item, raw) {
  const ids = [...new Set(String(raw || '').split(',').map((id) => id.trim()).filter(Boolean))];
  if (ids.length === 0) refuse(item, `--depends-on names no item. Write every id it waits on, as <b>,<c>, or ${NONE}.`, 'REWIRE_FORM');
  return ids.length === 1 && ids[0] === NONE ? [] : ids;
}

/** Refuse an edge that names no item of the intent, holds the item for good, or closes a cycle. */
function refuseEdges(intent, item, items, edges) {
  const byId = new Map(items.map((entry) => [entry.id, entry]));
  for (const id of edges) {
    if (!byId.has(id)) refuse(item.id, `${id} is no item of ${intent}.`, 'REWIRE_UNKNOWN');
    if (isDeferred(byId.get(id).status)) refuse(item.id, `${id} is deferred, so it would hold ${item.id} for good.`, 'REWIRE_DEFERRED');
  }
  // A path back to the item ends there, so the edges it has now never count.
  const graph = new Map(items.map((entry) => [entry.id, entry.depends]));
  for (const id of edges) {
    const loop = pathTo(graph, id, item.id);
    if (loop) refuse(item.id, `an edge on ${id} closes the cycle ${[item.id, ...loop].join(' -> ')}.`, 'REWIRE_CYCLE');
  }
}

/** The item's spec with the new edges, by path as writeTogether takes it; empty when nothing in it changes. */
function specEdit(specsDir, intent, item, edges) {
  const file = path.join(specsDir, 'intents', intent, 'work-items', `${item}.md`);
  if (!fs.existsSync(file)) return new Map();
  const before = fs.readFileSync(file, 'utf8');
  const lines = before.split('\n');
  const head = frontMatter(lines, item);
  return head && setListValues(lines, head, 'depends_on', edges) ? new Map([[file, { before, after: lines.join('\n') }]]) : new Map();
}

function rewireItem(options) {
  const file = options.file || DEFAULT_STATE_PATH;
  // Free text a person types, folded to one line, as defer-item folds its reason.
  const reason = String(options.reason || '').replace(/\s+/g, ' ').trim();
  if (!reason) refuse(options.item, 'it has no reason. Say what it no longer reads, or reads now, of the items its edges name.', 'NO_REASON');
  const edges = parseEdges(options.item, options.depends_on);
  const lines = loadState(file);
  const intent = getIntent(lines, options.intent);
  const items = locateWorkItems(lines, intent).map((entry) => ({
    ...entry, status: statusOf(lines, entry), depends: listValues(lines, entry, 'depends_on'),
  }));
  const item = items.find((entry) => entry.id === options.item);
  if (!item) {
    const known = items.map((entry) => entry.id).join(', ') || '(none)';
    throw new TransitionError(`work item not found: ${options.item} in intent ${options.intent}. Known items: ${known}`, 'ITEM_NOT_FOUND');
  }
  if (isComplete(item.status)) refuse(item.id, `it is ${item.status}, so no edge of it holds anything.`, 'ITEM_COMPLETE');
  if (!DEFERRABLE.has(item.status)) refuse(item.id, `status is ${item.status}, not pending.`, 'NOT_PENDING');
  const work = workOn({
    file, intent: intent.id, item: item.id, review: field(lines, item, 'review'),
    siblings: items.filter((entry) => entry !== item).map((entry) => entry.id),
    baseBranch: field(lines, intent, 'base_branch'), config: options.config,
  });
  if (work.length > 0) refuse(item.id, `work on it has started, ${work.join('; ')}. It was built on its edges as they stand: land it with them.`, 'ITEM_IN_FLIGHT');
  refuseEdges(intent.id, item, items, edges);

  const specsDir = path.dirname(path.resolve(file));
  const specs = specEdit(specsDir, intent.id, item.id, edges);
  const before = lines.length;
  const moved = setListValues(lines, item, 'depends_on', edges);
  if (!moved && specs.size === 0) return { changed: false, item: item.id, depends_on: item.depends, note: 'already waits on exactly those' };
  item.end += lines.length - before;
  const rewiredAt = nowIso(options.now);
  // Each insert lands directly under `status:`, so write back to front to leave rewired_at before its reason.
  setFields(lines, item, [['rewired_reason', quotedScalar(reason)], ['rewired_at', rewiredAt]]);
  const written = writeTogether(file, lines, specs);
  return {
    changed: true, item: item.id, from: item.depends, depends_on: edges, rewired_at: rewiredAt, reason,
    markdown: written.map((spec) => path.relative(path.dirname(specsDir), spec)),
  };
}

module.exports = { rewireItem };
