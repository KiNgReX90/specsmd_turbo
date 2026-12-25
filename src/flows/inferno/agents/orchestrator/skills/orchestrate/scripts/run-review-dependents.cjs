'use strict';

/**
 * The commits of the items after an item, on files its review lists.
 *
 * A reviewer lists what it read, and that may be a file an item that depends on this one owns. That item's
 * builder goes out at the commit of the one before it (run-release.cjs), so its work moves such a file while
 * the review of the first still stands. Nothing of the first changed: the next item's own review reads that
 * work, and the first lands before it. So a commit, no merge, whose `Item:` trailers name items that depend on
 * this one and no other, directly or through others, leaves the review standing over a listed file one of
 * them owns by its spec, a grant or a claim and this item does not. A file this item's own commits changed is
 * this item's too (run-review-commits.cjs), so its review reads what the next one did to it.
 *
 * `run-review-hash.cjs` reads this wherever it asks whether a review still binds, and the step leaves out of a
 * correction what only such commits changed (`withoutDependents` there). A real-app prove does not: it walked the app as it was.
 */

const lib = require('./run-lib.cjs');
const { trailerItems } = require('./run-sibling.cjs');

/** Whether an item owns a file, as `owns(id, file)`, each item's files read once. */
function owner(tree, { intent, item, config }) {
  // Required here, not at the top: run-item-proof loads run-intents, which loads run-review and so this file.
  const { itemOwns } = require('./run-item-proof.cjs');
  const { reviewClaims } = require('./run-review-commits.cjs');
  const { specOwned } = require('./run-review-span.cjs');
  const known = new Map();
  const files = (id) => known.get(id) || known.set(id, id === item.id
    ? [...specOwned(tree, intent.id, id), ...reviewClaims(tree, { intent, item, config }).claimed] : itemOwns(tree, intent.id, id)).get(id);
  return (id, file) => lib.ownedBy(file, files(id), tree);
}

/** Whether `commit`, one with `parents`, changed `file` as the own work of items that depend on the item of `context`: `(commit, parents, file)`. */
function dependentsWork(tree, context) {
  const { intent, item } = context;
  const { dependencies } = require('./run-manifest-paths.cjs');
  const owns = owner(tree, context);
  const after = (id) => dependencies(id, intent.items).has(item.id);
  return (commit, parents, file) => {
    const named = parents.length === 1 ? trailerItems(tree, commit) : [];
    return named.every(after) && named.some((id) => owns(id, file)) && !owns(item.id, file);
  };
}

module.exports = { dependentsWork };
