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
 * A wait on an intent nobody will build never ends, and neither does one on an intent that waits for this one, so it is no
 * wait: `never` names those intents, no claim takes the intent, and each command says what the planner does about them (neverWords).
 *
 * An intent has shipped when the ledger holds it completed, or the archive beside that ledger holds it. In
 * an intent's own tree only a fold of the base changes that, and the fold brings the piece too. That
 * the piece's path stands there says nothing: it may stand half built, on a fold of something else.
 */

const { readItemSpec } = require('./run-item-spec.cjs');
const { archivePaths, archivedIds } = require('./state-archive.cjs');
const { isClosed, isComplete } = require('./state-ledger.cjs');

const filled = (value) => typeof value === 'string' && value.trim().length > 0;

/** Intents that stand in the ledger and that nobody will build, so their items create nothing. */
const NEVER_BUILT = new Set(['superseded', 'cancelled', 'abandoned']);

/** What an entry that names no intent waits for: no ledger holds it, so it never ships. */
const NO_INTENT = '(an entry of builds_on that names no intent)';

/** The entries of an item's `builds_on`, whatever the spec wrote, each with an `intent`; an item with no such key has none. */
const entriesOf = ({ builds_on: named }) => (named ? [].concat(named) : [])
  .map((entry) => ({ ...(entry && typeof entry === 'object' ? entry : {}), intent: entry && filled(entry.intent) ? entry.intent : NO_INTENT }));

/**
 * Another intent as a ledger's `file` and `intents` have it: `open`, `completed`, which an archived one is too, `never` for
 * one nobody will build, or null for an id neither holds. The archive is read beside `file`, unless the ledger brings its ids as
 * `archived`, as one read from another branch does (run-base.cjs).
 */
function intentStanding({ file, intents, archived: ids }) {
  const live = new Map(intents.map(({ id, status }) => [id, status]));
  let archived = ids || null;
  return (id) => {
    if (live.has(id)) return isComplete(live.get(id)) ? 'completed' : NEVER_BUILT.has(live.get(id)) ? 'never' : 'open';
    archived = archived || archivedIds(archivePaths(file).archiveFile);
    return archived.has(id) ? 'completed' : null;
  };
}

/** Whether an intent has shipped by `ledger`. One neither it nor its archive holds has not. */
function shippedIn(ledger) {
  const standing = intentStanding(ledger);
  return (id) => standing(id) === 'completed';
}

/**
 * The way from intent `from` to intent `target` over depends_on_intents, as the ids in order, or null when it
 * does not wait on it. It goes through `open` intents alone, since a completed one holds nobody.
 */
function wayBetween(ledger, open, from, target, seen = new Set()) {
  const entry = ledger.intents.find((one) => one.id === from);
  for (const next of (entry && entry.depends_on_intents) || []) {
    if (next === target) return [from, target];
    if (seen.has(next) || !open(next)) continue;
    seen.add(next);
    const rest = wayBetween(ledger, open, next, target, seen);
    if (rest) return [from, ...rest];
  }
  return null;
}

/** What a wait on each of `never` asks for, for the session that meets it: only a change of the plan of `intentId` ends it. */
const neverWords = (never, intentId) => never.map(({ id, status, way }) => (way
  ? `${way.join(' -> ')} wait on each other, so none of them ever ships: have the planner drop the edge whose items read nothing the other makes, ` +
    'or plan what both need in an intent ahead of them'
  : `${id} is ${status}, so nobody builds it: have the planner drop the edge to ${id} and each builds_on entry on it, ` +
    `or plan the piece in an item of ${intentId}`)).join('; ');

/**
 * Why a claimed intent with the `never` and `gone` of heldItems waits for good on the branch `base`, and what ends that, or an empty text when it
 * does not. A name that is gone there comes back under another by the fold of it, which `fold` says how to run.
 */
const endlessWords = ({ never, gone }, intentId, base, fold) => [...(never.length > 0 ? [neverWords(never, intentId)] : []),
  ...gone.map((id) => `${id} stands in neither the ledger nor the archive of ${base}, so its name is gone there and it never ships: ${fold}, then have the planner ` +
    `name the intent that makes the piece now, or drop the edge to ${id} and each builds_on entry on it`)].join('; ');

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
 * intent it waits for; `never`, those of them that never ship, each as the ledger has it with its status, or with the `way` round where it
 * waits for `intent` itself; `gone`, those of them neither the ledger nor its archive holds; and `whole`, whether all of it waits.
 */
function heldItems(root, ledger, intent) {
  const standing = intentStanding(ledger);
  const shipped = shippedIn(ledger);
  const unmet = intent.depends_on_intents.filter((id) => !shipped(id));
  const open = intent.items.filter((item) => !isClosed(item.status));
  const way = wayBetween({ intents: [intent, ...ledger.intents] }, (id) => standing(id) === 'open', intent.id, intent.id);
  const endless = (ids) => ({
    never: [...ledger.intents.filter(({ id }) => ids.includes(id) && standing(id) === 'never').map(({ id, status }) => ({ id, status })),
      ...(way ? [{ id: way[1], way }] : [])],
    gone: ids.filter((id) => standing(id) === null),
  });
  let items;
  try {
    items = open.map(({ id, depends_on }) => ({ id, depends_on, builds_on: (readItemSpec(root, intent.id, id).manifest || {}).builds_on }));
  } catch (error) {
    return { whole: unmet.length > 0, on: unmet, ...endless(unmet), waits: [], free: open.map(({ id }) => id) };
  }
  const held = heldBy(items, shipped);
  const named = new Set([...held.values()].flat());
  const unclear = unmet.some((id) => !named.has(id)) || [...named].some((id) => standing(id) === null);
  const free = items.map(({ id }) => id).filter((id) => !held.has(id));
  const on = [...new Set([...unmet, ...named])];
  const { never, gone } = endless(on);
  return {
    whole: never.length > 0 || (unmet.length > 0 && unclear) || (held.size > 0 && free.length === 0),
    on,
    never,
    gone,
    waits: items.filter(({ id }) => held.has(id)).map((item) => ({ item: item.id, on: held.get(item.id), builds: waitsOn(item, shipped) })),
    free,
  };
}

module.exports = { NEVER_BUILT, endlessWords, entriesOf, heldBy, heldItems, intentStanding, neverWords, shippedIn, waitsOn, wayBetween };
