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
const NO_INTENT = '(an entry of builds_on that names no intent)';

/** The entries of an item's `builds_on`, whatever the spec wrote, each with an `intent`; an item with no such key has none. */
const entriesOf = ({ builds_on: named }) => (named ? [].concat(named) : [])
  .map((entry) => ({ ...(entry && typeof entry === 'object' ? entry : {}), intent: entry && filled(entry.intent) ? entry.intent : NO_INTENT }));

/** Another intent as a ledger's `file` and `intents` have it: `open`, `completed`, which an archived one is too, or null for an id neither holds. */
function intentStanding({ file, intents }) {
  const live = new Map(intents.map(({ id, status }) => [id, status]));
  let archived = null;
  return (id) => {
    if (live.has(id)) return isComplete(live.get(id)) ? 'completed' : 'open';
    archived = archived || archivedIds(archivePaths(file).archiveFile);
    return archived.has(id) ? 'completed' : null;
  };
}

/** Whether an intent has shipped by `ledger`. One neither it nor its archive holds has not. */
function shippedIn(ledger) {
  const standing = intentStanding(ledger);
  return (id) => standing(id) === 'completed';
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
  const standing = intentStanding(ledger);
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
  const unclear = unmet.some((id) => !named.has(id)) || [...named].some((id) => standing(id) === null);
  const free = items.map(({ id }) => id).filter((id) => !held.has(id));
  return {
    whole: (unmet.length > 0 && unclear) || (held.size > 0 && free.length === 0),
    on: [...new Set([...unmet, ...named])],
    waits: items.filter(({ id }) => held.has(id)).map((item) => ({ item: item.id, on: held.get(item.id), builds: waitsOn(item, shipped) })),
    free,
  };
}

module.exports = { entriesOf, heldBy, heldItems, intentStanding, shippedIn, waitsOn };
