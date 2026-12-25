'use strict';

/**
 * Which open items of an intent wait on another intent, and whether the whole intent does.
 *
 * An item's `builds_on:` names each piece it reads that an item of another intent makes and the base
 * lacks. Until that intent has shipped the item waits, and so does every item behind it through
 * `depends_on`; the others are built meanwhile. The claim, `select`, the plan's cross-check, `frontier` and
 * dispatch-log all ask here, so no two of them read an edge another way.
 *
 * The whole intent waits, as every one did before `builds_on` stood, while nothing says which item reads
 * the piece: no open item names the edge, or a spec or an entry cannot be read. It does too
 * when no open item is free, since its run would have nothing to build.
 *
 * An intent has shipped when the ledger holds it completed, or the archive beside that ledger holds it. In
 * an intent's own tree only a fold of the base changes that, and the fold brings the piece too. That
 * the piece's path stands there says nothing: it may stand half built, on a fold of something else.
 */

const { readItemSpec } = require('./run-item-spec.cjs');
const { archivePaths, archivedIds } = require('./state-archive.cjs');
const { isClosed, isComplete } = require('./state-ledger.cjs');

const filled = (value) => typeof value === 'string' && value.trim().length > 0;

/** What an entry that names no intent waits for: no ledger holds it, so it never ships. */
const NO_INTENT = '(none named)';

/** The entries of an item's `builds_on`, whatever the spec wrote, each with an `intent`; an item with no such key has none. */
const entriesOf = ({ builds_on: named }) => (named === undefined || named === null || named === '' ? [] : [].concat(named))
  .map((entry) => ({ ...(entry && typeof entry === 'object' ? entry : {}), intent: entry && filled(entry.intent) ? entry.intent : NO_INTENT }));

/** Whether an intent has shipped by `ledger`, its `file` and its `intents` with their status. One neither it nor its archive holds has not. */
function shippedIn({ file, intents }) {
  const live = new Map(intents.map(({ id, status }) => [id, status]));
  let archived = null;
  return (id) => {
    if (live.has(id)) return isComplete(live.get(id));
    archived = archived || archivedIds(archivePaths(file).archiveFile);
    return archived.has(id);
  };
}

/** The entries of the item's `builds_on` whose intent has not shipped. */
const waitsOn = (item, shipped) => entriesOf(item).filter(({ intent }) => !shipped(intent));

/** The open items of `items` that wait on another intent, themselves or behind one that does, each id with those intents. */
function heldBy(items, shipped) {
  const byId = new Map(items.map((item) => [item.id, item]));
  const known = new Map();
  const on = (id) => {
    if (!known.has(id)) {
      known.set(id, []); // where a loop of depends_on ends
      const item = byId.get(id);
      const behind = item.depends_on.filter((one) => byId.has(one)).flatMap(on);
      known.set(id, [...new Set([...waitsOn(item, shipped).map(({ intent }) => intent), ...behind])]);
    }
    return known.get(id);
  };
  return new Map(items.map(({ id }) => [id, on(id)]).filter(([, intents]) => intents.length > 0));
}

/**
 * What holds `intent` by `ledger`, its specs read from the project `root`: `waits`, each open item that waits, as
 * `{ item, on, builds }` with the intents and its own entries that name one; `free`, the open items that do not; `on`, every
 * intent it waits for; and `whole`, whether all of it does.
 */
function heldItems(root, ledger, intent) {
  const shipped = shippedIn(ledger);
  const unmet = intent.depends_on_intents.filter((id) => !shipped(id));
  const open = intent.items.filter((item) => !isClosed(item.status));
  let items;
  try {
    items = open.map(({ id, depends_on }) => ({ id, depends_on, builds_on: (readItemSpec(root, intent.id, id).manifest || {}).builds_on }));
  } catch (error) {
    return { whole: unmet.length > 0, on: unmet, waits: [], free: open.map(({ id }) => id) };
  }
  const held = heldBy(items, shipped);
  const named = new Set([...held.values()].flat());
  const planned = new Set(ledger.intents.map(({ id }) => id));
  const unclear = unmet.some((id) => !named.has(id)) || [...named].some((id) => !planned.has(id));
  const free = items.map(({ id }) => id).filter((id) => !held.has(id));
  return {
    whole: (unmet.length > 0 && unclear) || (held.size > 0 && free.length === 0),
    on: [...new Set([...unmet, ...named])],
    waits: items.filter(({ id }) => held.has(id)).map((item) => ({ item: item.id, on: held.get(item.id), builds: waitsOn(item, shipped) })),
    free,
  };
}

/** What is wrong with the form of an item's `builds_on`, one line each: an entry that names no intent to wait for holds its item for good. */
function buildsOnErrors(item, intentId, ledger) {
  if (entriesOf(item).length === 0) return [];
  if (!Array.isArray(item.builds_on)) return [`${item.id}: builds_on must be a list of entries of intent, item, path and symbol`];
  const live = new Set(ledger.intents.map(({ id }) => id));
  const shipped = shippedIn(ledger);
  return entriesOf(item).flatMap(({ intent: id }, index) => {
    const at = `${item.id}: builds_on[${index}]`;
    if (id === NO_INTENT) return [`${at}.intent must name the intent whose item makes what this item reads`];
    if (id === intentId) return [`${at} names its own intent ${id}; an item of the same intent goes under depends_on`];
    return live.has(id) || shipped(id) ? [] : [`${at} names intent ${id}, which neither the ledger nor the archive holds; fix the name`];
  });
}

module.exports = { buildsOnErrors, entriesOf, heldBy, heldItems, shippedIn, waitsOn };
