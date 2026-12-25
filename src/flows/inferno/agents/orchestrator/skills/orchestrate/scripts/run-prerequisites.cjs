'use strict';

/**
 * What the intents one intent depends on provide, for the frontier's wiring check: a consumer may name
 * a command, table or event that a prerequisite builds, when the provider is on the base before the
 * consumer's builder starts. That holds for a prerequisite that has shipped, and for one that has not
 * only where the consumer waits for it (state-holds.cjs): the claim takes an intent some of whose items are free.
 *
 * An edge stands under `depends_on_intents` while the prerequisite is live and under
 * `shipped_prerequisites` once the archive freed it (state-archive.cjs). A prerequisite's own
 * prerequisites count with it, as each is complete before it is. An intent no edge
 * reaches never counts, since nothing orders its landing first, nor does one nobody will build, and neither does a deferred item,
 * which lands nothing.
 */

const lib = require('./run-lib.cjs');
const { archivePaths } = require('./state-archive.cjs');
const { listValues } = require('./state-lists.cjs');
const { NEVER_BUILT, shippedIn } = require('./state-holds.cjs');
const { isDeferred, loadState, locateIntents, locateWorkItems, statusOf } = require('./state-transition.cjs');

const edgesOf = (intent) => [...intent.depends_on_intents, ...intent.shipped_prerequisites];

/**
 * An archived intent's edges and items, in the shape readLedger gives a live one, or null. An archived
 * entry this script cannot read provides nothing, and so does a completed spec that is gone.
 */
function archivedIntent(file, id) {
  try {
    const lines = loadState(file);
    const entry = locateIntents(lines).find((candidate) => candidate.id === id);
    return {
      id,
      depends_on_intents: listValues(lines, entry, 'depends_on_intents'),
      shipped_prerequisites: listValues(lines, entry, 'shipped_prerequisites'),
      items: locateWorkItems(lines, entry).map((item) => ({ id: item.id, status: statusOf(lines, item) })),
    };
  } catch (error) {
    return null;
  }
}

/**
 * The manifests of every item, deferred ones aside, of each intent `intent` depends on, directly or through others, for
 * those of its items that wait on the intents `on`: `landed` holds the ones there before such an item is built, and
 * `later` the rest, of an intent that has not shipped and holds none of them, each as `{ intent, manifest }`.
 */
function prerequisiteManifests(tree, ledger, intent, on = []) {
  const { archiveFile } = archivePaths(ledger.file);
  const seen = new Set([intent.id]);
  const landed = [];
  const later = [];
  const visit = (from, lands) => {
    const queue = [...from];
    while (queue.length > 0) {
      const id = queue.shift();
      if (seen.has(id)) continue;
      seen.add(id);
      const found = ledger.intents.find((entry) => entry.id === id) || archivedIntent(archiveFile, id);
      if (!found || NEVER_BUILT.has(found.status)) continue;
      queue.push(...edgesOf(found));
      for (const item of found.items.filter((entry) => !isDeferred(entry.status))) {
        try {
          const manifest = lib.readItemSpec(tree, id, item.id).manifest || {};
          if (lands(id)) landed.push(manifest);
          else later.push({ intent: id, manifest });
        } catch (error) {
          // A spec that is gone or cannot be read provides nothing, as a completed one of this intent does.
        }
      }
    }
  };
  visit(on, () => true);
  visit(edgesOf(intent), shippedIn(ledger));
  return { landed, later };
}

module.exports = { prerequisiteManifests };
