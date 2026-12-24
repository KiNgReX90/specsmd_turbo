'use strict';

/**
 * What the intents one intent depends on provide, for the frontier's wiring check: a consumer may name
 * a command, table or event that a prerequisite builds, since the claim refuses the consumer's intent
 * until each prerequisite is complete, so the provider is on the base before any builder starts.
 *
 * An edge stands under `depends_on_intents` while the prerequisite is live and under
 * `shipped_prerequisites` once the archive freed it (state-archive.cjs). A prerequisite's own
 * prerequisites count too, each complete before the one after it can be claimed. An intent no edge
 * reaches never counts, since nothing orders its landing first, and neither does a deferred item,
 * which lands nothing.
 */

const lib = require('./run-lib.cjs');
const { archivePaths } = require('./state-archive.cjs');
const { listValues } = require('./state-lists.cjs');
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

/** The manifests of every item, deferred ones aside, of each intent `intent` depends on, directly or through others. */
function prerequisiteManifests(tree, ledger, intent) {
  const { archiveFile } = archivePaths(ledger.file);
  const seen = new Set([intent.id]);
  const manifests = [];
  const queue = edgesOf(intent);
  while (queue.length > 0) {
    const id = queue.shift();
    if (seen.has(id)) continue;
    seen.add(id);
    const found = ledger.intents.find((entry) => entry.id === id) || archivedIntent(archiveFile, id);
    if (!found) continue;
    queue.push(...edgesOf(found));
    for (const item of found.items.filter((entry) => !isDeferred(entry.status))) {
      try {
        manifests.push(lib.readItemSpec(tree, id, item.id).manifest || {});
      } catch (error) {
        // A spec that is gone or cannot be read provides nothing, as a completed one of this intent does.
      }
    }
  }
  return manifests;
}

module.exports = { prerequisiteManifests };
