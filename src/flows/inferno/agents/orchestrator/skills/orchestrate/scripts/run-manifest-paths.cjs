'use strict';

/**
 * The paths an item's manifest makes its builder read, `context.required` and `reads`, exist on
 * disk before the item is dispatched, with one exception: a path that an item this one depends
 * on, directly or through others, lists under `ownership.editable` while that item is not
 * completed. That item creates it, so a plan may cite a module its first item writes. Once the
 * owner completed, or frontier takes it as committed (run-release.cjs), the check holds again, so a file it never created is caught before the later
 * item starts. An item's own editable path is no exception: it reads what exists, and names the
 * nearest real directory and its pattern file for the rest.
 *
 * A path an item of another intent creates is the second exception: the item's own `builds_on` names
 * it, with that intent and the item there. It may be missing while that intent is open in the tree's
 * ledger. Once the intent completed or was archived, every path and symbol `builds_on` names has to
 * stand, cited elsewhere or not, unless an item this one depends on owns the path: what becomes of it then is
 * this intent's own plan. An entry on an intent nobody will build is refused whatever stands. Whether an edge between two intents is worth its wait is no question
 * of this check: plan-lint asks it when the plan is written (run-plan-edges.cjs).
 *
 * A path into the folder of an intent that is archived since stands where the archive put it, so no
 * spec of an open intent has to change for it; movedPaths names each one for the builder.
 *
 * The check holds an item until a builder took it (startedItems). From its dispatch to its
 * integrate the item is pending and its tree is the tree after its own build: an item that empties
 * a file reads it first and owns it, so its plan names it, and once its commit deleted the file
 * that plan is still right. Checked then, it stopped every other ready item of the intent
 * (2026-11-18). Only the existence is lifted: the shape of the manifest is checked by its callers
 * for every open item, started or not.
 *
 * `run.cjs frontier` (run-frontier.cjs contractErrors) and plan-lint make the same check here, and
 * the frontier's probe replay asks the same startedItems.
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const { isComplete, isDeferred } = require('./state-transition.cjs');
const { intentStanding } = require('./state-holds.cjs');
const { standsAt } = require('./state-archive.cjs');
const { reviewPath } = require('./run-review-file.cjs');
const { readLines } = require('./run-dispatch-log.cjs');

/** Every ledger item `id` depends on through depends_on, directly or through others. */
function dependencies(id, items, seen = new Set()) {
  const entry = items.find((one) => one.id === id);
  for (const dependency of (entry && entry.depends_on) || []) {
    if (seen.has(dependency)) continue;
    seen.add(dependency);
    dependencies(dependency, items, seen);
  }
  return seen;
}

/**
 * An item's ownership.editable, read once from its spec as the tree holds it, and only when a
 * cited path is missing. A spec that is gone owns nothing.
 */
function editableReader(tree, intentId) {
  const read = new Map();
  return (id) => {
    if (!read.has(id)) {
      let editable = [];
      try {
        const manifest = lib.readItemSpec(tree, intentId, id).manifest || {};
        editable = (manifest.ownership && manifest.ownership.editable) || [];
      } catch (error) {
        if (error.code !== 'SPEC_MISSING') throw error;
      }
      read.set(id, Array.isArray(editable) ? editable.map(String) : []);
    }
    return read.get(id);
  };
}

/**
 * What an item reads that an item of another intent creates: its `builds_on` entries that are maps of
 * intent, item, path, symbol and keep. plan-lint and the frontier refuse any other form (run-plan-edges.cjs).
 */
const buildsOn = (manifest) =>
  (Array.isArray(manifest.builds_on) ? manifest.builds_on : []).filter((entry) => entry && typeof entry === 'object');

const plain = (rel) => path.posix.normalize(String(rel)).replace(/\/+$/, '');
/** Whether two cited paths are one, or one lies in the folder the other names. */
const meets = (left, right) => {
  const [a, b] = [plain(left), plain(right)];
  return a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`);
};

/**
 * Whether a file of the tree holds `symbol` as a whole word. A hyphen between two word characters is part of
 * the word, so `.card-wide` does not hold `.card`; a folder and a missing file hold nothing.
 */
function holdsSymbol(tree, rel, symbol) {
  const at = standsAt(tree, rel);
  if (!at || !fs.statSync(path.join(tree, at)).isFile()) return false;
  const text = String(symbol);
  const before = /^\w/.test(text) ? '(?<!\\w)(?<!\\w-)' : '';
  const after = /\w$/.test(text) ? '(?!\\w)(?!-\\w)' : '';
  return new RegExp(`${before}${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}${after}`).test(fs.readFileSync(path.join(tree, at), 'utf8'));
}

/**
 * The errors of one item's `builds_on` pieces whose intent is no longer open: the name, the path and the symbol each hold now.
 * `inHand` says of a path whether an item before this one owns it.
 */
function pieceErrors(tree, id, pieces, standing, inHand) {
  const errors = [];
  const instead = 'or plan the piece in an item of this intent';
  for (const { intent, path: target, symbol } of pieces) {
    const state = standing(intent);
    if (state === 'open') continue;
    if (!state) errors.push(`${id}: builds_on names ${intent}, which neither the ledger nor the archive holds; fix the name, or drop the entry`);
    else if (state === 'never') {
      const { status } = lib.findIntent(lib.readLedger(tree), intent);
      errors.push(`${id}: builds_on names ${intent}, which is ${status}, so nothing creates ${target}; drop the entry, ${instead}`);
    } else {
      const lack = !standsAt(tree, target)
        ? `builds_on path does not exist: ${target}, and ${intent}, which was to create it, completed without it; name the path it landed at, ${instead}`
        : symbol && !holdsSymbol(tree, target, symbol)
          ? `builds_on ${target} lacks ${symbol}, and ${intent}, which was to add it, completed without it; name the symbol it landed as, ${instead}`
          : null;
      if (lack && !inHand(target)) errors.push(`${id}: ${lack}`);
    }
  }
  return errors;
}

/**
 * The existence errors of one open item. `item` carries its id, `context`, `reads` and `builds_on`;
 * `ledgerItems` are the intent's ledger items with their status and depends_on; `editableOf`
 * gives any item's ownership.editable (editableReader); `built` says of an open item whether its work is there;
 * `standing` says of another intent whether it is open, shipped or never built (intentStanding).
 */
function pathErrors(tree, item, ledgerItems, editableOf, built, standing) {
  const errors = [];
  const pieces = buildsOn(item).filter((piece) => [piece.intent, piece.path].every((value) => value && typeof value === 'string'));
  const upstream = [...dependencies(item.id, ledgerItems)]
    .map((id) => ledgerItems.find((entry) => entry.id === id))
    .filter(Boolean);
  const ownersOf = (target) => upstream.filter((entry) => lib.ownedBy(target, editableOf(entry.id), tree));
  const anyBuilds = (owners) => owners.some((entry) => !isDeferred(entry.status));
  const check = (target, label) => {
    if (!target || standsAt(tree, target)) return;
    const owners = ownersOf(target);
    if (owners.some((entry) => !isComplete(entry.status) && !isDeferred(entry.status) && !built(entry.id))) return;
    if (pieces.some((piece) => meets(piece.path, target) && standing(piece.intent) === 'open')) return;
    // pieceErrors says it of the piece itself, once, and leaves one an earlier item has in hand to this check.
    if (pieces.some((piece) => plain(piece.path) === plain(target)) && !anyBuilds(owners)) return;
    const [first] = owners;
    const why = !first
      ? `no item ${item.id} depends on owns it`
      : `${first.id}, which owns it, ${isDeferred(first.status) ? 'is deferred, so nothing creates it' : `${isComplete(first.status) ? 'completed' : 'was committed'} without creating it`}`;
    errors.push(`${item.id}: ${label} path does not exist: ${target}, and ${why}`);
  };
  for (const entry of (item.context && item.context.required) || []) check(entry && entry.path, 'context.required');
  // A declared read names the module holding it, so the same existence check applies.
  for (const entry of Array.isArray(item.reads) ? item.reads : []) check(entry && entry.path, 'reads');
  errors.push(...pieceErrors(tree, item.id, pieces, standing, (target) => anyBuilds(ownersOf(target))));
  return errors;
}

/** Each path the item's builder reads that only the archive holds now, as `{ from, to }`. */
function movedPaths(tree, item) {
  const entries = [...((item.context && item.context.required) || []), ...(Array.isArray(item.reads) ? item.reads : [])];
  return [...new Set(entries.map((entry) => entry && entry.path).filter(Boolean))]
    .map((from) => ({ from, to: standsAt(tree, from) }))
    .filter(({ from, to }) => to !== null && to !== from);
}

/**
 * The builder lines of the intent's dispatch log, each as its fields. An oracle ask is no dispatch,
 * as for defer-item (state-defer-work.cjs): an oracle edits nothing. Neither is a line of tier
 * `none`, a dispatch no builder takes.
 */
const builderLines = (tree, intentId) => readLines(tree, intentId).filter((fields) => fields[3] !== 'oracle' && fields[3] !== 'none');

/** The items a builder already took: a builder line in the intent's dispatch log, or a review, recorded or only written. */
function startedItems(tree, intentId, items) {
  const logged = builderLines(tree, intentId).map((fields) => fields[2]);
  const started = (item) => Boolean(item.review) || logged.includes(item.id) ||
    fs.existsSync(path.join(tree, reviewPath(intentId, item.id)));
  return new Set(items.filter(started).map((item) => item.id));
}

/**
 * The existence check of one intent's open items, as plan-lint and the frontier make it: the
 * returned function gives one item's errors, none for an item a builder already took. The frontier says
 * with `built` which open items are committed; the plan has none.
 */
function pathCheck(tree, intent, built = () => false) {
  const editableOf = editableReader(tree, intent.id);
  const started = startedItems(tree, intent.id, intent.items);
  let known = null;
  const standing = (id) => {
    if (!known) known = intentStanding(lib.readLedger(tree));
    return known(id);
  };
  return (item) => (started.has(item.id) ? [] : pathErrors(tree, item, intent.items, editableOf, built, standing));
}

module.exports = {
  builderLines, buildsOn, dependencies, editableReader, holdsSymbol, meets, movedPaths, pathCheck, startedItems,
};
