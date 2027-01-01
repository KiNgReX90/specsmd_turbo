'use strict';

/**
 * The open intents whose items own or read a file of a part, from the ledger and the items' manifests: what a scout tells
 * the planner, so a new intent is not planned blind to one that is still under way. An intent is open while it is neither
 * completed nor archived nor one nobody will build, and a deferred item touches nothing.
 *
 * An item whose spec cannot be read is named with every part, since nobody can say that it does not touch it.
 */

const fs = require('fs');

const lib = require('./run-lib.cjs');
const { canonical } = require('./run-owned.cjs');
const { intentStanding } = require('./state-holds.cjs');
const { isDeferred } = require('./state-ledger.cjs');

const listed = (value) => (Array.isArray(value) ? value : []);

/** Whether one entry of a manifest covers a file, as a function of the file. The entry alone is read from the disk, since git tracks no file behind a link. */
const covers = (tree, entry) => lib.owner([canonical(entry, tree)], null);

/** What an item owns and reads by its manifest, each entry with its test. */
function holdsOf(tree, intentId, itemId) {
  const { manifest } = lib.readItemSpec(tree, intentId, itemId);
  const context = manifest.context || {};
  const reads = [context.required, context.patterns, context.tests, manifest.reads].flatMap(listed)
    .map((entry) => (entry && typeof entry === 'object' ? entry.path : entry)).filter((entry) => typeof entry === 'string' && entry.trim() !== '');
  const withTest = (entries) => [...new Set(entries)].map((entry) => ({ entry, covers: covers(tree, entry) }));
  return { owns: withTest(listed(manifest.ownership && manifest.ownership.editable)), reads: withTest(reads) };
}

/** Every item of an open intent, with what it owns and reads, or `unread` where its spec does not say. */
function openItems(tree) {
  if (!fs.existsSync(lib.statePath(tree))) return [];
  const ledger = lib.readLedger(tree);
  const standing = intentStanding(ledger);
  return ledger.intents.filter((intent) => standing(intent.id) === 'open').flatMap((intent) =>
    intent.items.filter((item) => !isDeferred(item.status)).map((item) => {
      const at = { intent: intent.id, item: item.id, status: item.status };
      try {
        return { ...at, ...holdsOf(tree, intent.id, item.id) };
      } catch (error) {
        if (!(error instanceof lib.RunError)) throw error;
        return { ...at, unread: true };
      }
    }));
}

/** The items of `open` that own or read one of `files`, each with the entries that say so. */
function touching(open, files) {
  const held = (entries) => (entries || []).filter((one) => files.some(one.covers)).map((one) => one.entry);
  return open.map(({ intent, item, status, unread, owns, reads }) => ({ intent, item, status, unread: Boolean(unread), owns: held(owns), reads: held(reads) }))
    .filter((one) => one.unread || one.owns.length > 0 || one.reads.length > 0);
}

module.exports = { openItems, touching };
