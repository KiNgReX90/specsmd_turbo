'use strict';

/**
 * Whether an item's recorded review still binds the files it lists.
 *
 * A review is recorded under the hash of every file it lists, whole, the rule the released flow
 * recorded by, so a review on record reads the same after an upgrade. While that hash holds, the
 * review is current. When it does not, the review stays current only when every commit since
 * the review commit that changed a listed file did so in one of three ways:
 * - a fold of the base or of a landing (run-landing.cjs), whose merge holds that file exactly as the
 *   clean merge of both sides, so every hunk it changed came from there and none from a resolution;
 * - a change to a case registry (config `cases.files`) confined to case blocks a sibling item of
 *   the intent names in its spec and this item does not, or to blocks a fold brought in;
 * - a commit of items that depend on this one, on a file of theirs that is none of this one's
 *   (run-review-dependents.cjs): their builders go out while this review stands.
 * Every other change re-owes the review: the branch's own change to a listed file, a fold that
 * conflicted in it, a change to a case block the item's spec names, and a change to a registry
 * block or line no item names, since the item itself may have made it: a builder edits a case its
 * change made untrue whether or not the spec named that case.
 *
 * Measured 2026-11-10: a fold that only added another intent's reservation to the shared case
 * registry re-owed the review of every item that listed the registry.
 */

const fs = require('fs');
const path = require('path');
const { createHash } = require('crypto');
const { spawnSync } = require('child_process');

const lib = require('./run-lib.cjs');
const proofs = require('./run-proofs.cjs');
const { blobs } = require('./run-real-app.cjs');
const { casesConfig } = require('./run-cases.cjs');
const { caseBlocks, namesId } = require('./run-cases-blocks.cjs');
const { onLanding } = require('./run-landing.cjs');
const { autoMerge } = require('./run-fold.cjs');
const { itemFiles } = require('./run-review-span.cjs');
const { dependentsWork } = require('./run-review-dependents.cjs');

/** The largest text read from history. A larger registry reads as unreadable, which re-owes. */
const MAX_TEXT = 64 * 1024 * 1024;

/** The hash a review is recorded under: every file it lists, whole, as the tree holds it, or as commit `ref` holds it. */
const filesHash = (tree, files, ref) => proofs.scopeHash(tree, files, { exact: true, ref });

function gitOut(tree, args) {
  const result = spawnSync('git', args, { cwd: tree, encoding: 'utf8', maxBuffer: MAX_TEXT });
  return result.status === 0 ? result.stdout : null;
}

const commitOf = (tree, ref) => (ref ? lib.git(tree, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], { tolerate: true }) : null);
const isAncestor = (tree, older, newer) => lib.git(tree, ['merge-base', '--is-ancestor', older, newer], { tolerate: true }) !== null;

/** Each listed file's tree entry at `rev` (mode, type and object, as `ls-tree` prints them), or null when git cannot read it. */
function entriesAt(tree, rev, files) {
  const out = gitOut(tree, ['--literal-pathspecs', 'ls-tree', '-rz', rev, '--', ...files]);
  if (out === null) return null;
  const wanted = new Set(files);
  const entries = new Map();
  for (const row of out.split('\0').filter(Boolean)) {
    const tab = row.indexOf('\t');
    if (wanted.has(row.slice(tab + 1))) entries.set(row.slice(tab + 1), row.slice(0, tab));
  }
  return entries;
}

/** filesHash over the files as commit `rev` holds them, built the way proofs.scopeHash builds it. */
function filesHashAt(tree, rev, files) {
  const entries = entriesAt(tree, rev, files);
  if (entries === null) return null;
  const sorted = [...entries].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return createHash('sha256').update(JSON.stringify([[...files].sort(), sorted])).digest('hex');
}

/** The text of `file` at each rev, by rev, with null where it is missing or no text. */
function textsAt(tree, revs, file) {
  return revs.map((rev) => {
    const found = blobs(tree, [`${rev}:${file}`], MAX_TEXT);
    return found.length > 0 ? found[0].text : null;
  });
}

/**
 * A registry text as its case blocks under `openers`, by id, and the lines outside every block. Trailing blank
 * lines of a block and blank lines outside the blocks are layout: a block a fold adds after
 * another moves the blank line between them, and the case it follows reads the same.
 */
function registryView(text, ...openers) {
  const lines = text.split('\n');
  const inside = new Array(lines.length).fill(false);
  const blocks = new Map();
  for (const block of openers.flatMap((opener) => caseBlocks(text, opener))) {
    for (let index = block.start - 1; index < block.end; index += 1) inside[index] = true;
    const body = block.text.replace(/(\n[ \t\r]*)+$/, '');
    blocks.set(block.id, blocks.has(block.id) ? `${blocks.get(block.id)}\n${body}` : body);
  }
  const outside = lines.filter((line, index) => !inside[index] && line.trim() !== '').join('\n');
  return { blocks, outside };
}

/**
 * Who names a case id: the item itself, or a sibling item of its intent, in its spec as the
 * tree holds it now or as any of `revs` held it. A spec renamed by the commit itself, such as a
 * case a fold renumbered, is read on both sides of it.
 */
function namers(scope, revs) {
  const { intent, item, tree } = scope;
  const rel = (id) => path.posix.join(lib.SPECS_DIR, 'intents', intent.id, 'work-items', `${id}.md`);
  const texts = new Map(intent.items.map((entry) => [entry.id, [nowSpec(tree, intent.id, entry.id)]]));
  for (const rev of revs) {
    for (const { file, text } of blobs(tree, intent.items.map((entry) => `${rev}:${rel(entry.id)}`), MAX_TEXT)) {
      texts.get(path.posix.basename(file, '.md')).push(text);
    }
  }
  const names = (ids, id) => ids.some((entry) => texts.get(entry).some((text) => namesId(text, id)));
  const siblings = intent.items.map((entry) => entry.id).filter((id) => id !== item.id);
  return { own: (id) => names([item.id], id), sibling: (id) => names(siblings, id) };
}

function nowSpec(tree, intentId, itemId) {
  try {
    return fs.readFileSync(lib.readItemSpec(tree, intentId, itemId).file, 'utf8');
  } catch (error) {
    if (error instanceof lib.RunError) return '';
    throw error;
  }
}

/**
 * Whether a commit's change to one registry leaves the item's cases alone: every case block it
 * changed is named by a sibling and not by the item, or took the base's side where only the base
 * had changed it. `base` is the merge base of a fold's two sides, null for any other commit.
 */
function registryForeign(scope, registry, commit, [ours, theirs], base) {
  const revs = base ? [ours, commit, theirs, base] : [ours, commit];
  const texts = textsAt(scope.tree, revs, registry.path);
  if (texts.some((text) => text === null)) return false;
  const [before, after, side, common] = texts.map((text) => registryView(text, registry.opener));
  const brought = (part) => base !== null && part(before) === part(common) && part(after) === part(side);
  if (after.outside !== before.outside && !brought((view) => view.outside)) return false;
  let names = null;
  for (const id of new Set([...before.blocks.keys(), ...after.blocks.keys()])) {
    const part = (view) => (view.blocks.has(id) ? view.blocks.get(id) : null);
    if (part(after) === part(before) || brought(part)) continue;
    names = names || namers(scope, [ours, commit]);
    if (names.own(id) || !names.sibling(id)) return false;
  }
  return true;
}

/**
 * Whether `commit` is a commit of the base's own line: a fold merges in the base's tip as it
 * stood, while an item branch a merge request lands never sits on the base's first-parent line,
 * not even once the base itself merged it.
 */
function onBaseLine(scope, commit) {
  return scope.lines.some((ref) => isAncestor(scope.tree, commit, ref) &&
    lib.gitLines(scope.tree, ['rev-list', '--first-parent', ref, '--not', `${commit}^@`], { tolerate: true }).includes(commit));
}

/** Whether every change `commit` made to the listed files `changed` leaves the item's review standing. */
function foreign(scope, commit, parents, changed) {
  const fold = parents.length === 2 && (onBaseLine(scope, parents[1]) || onLanding(scope.tree, parents[1], commit));
  let rest = changed;
  const merge = fold ? autoMerge(scope.tree, parents[0], parents[1]) : null;
  if (merge) {
    const held = entriesAt(scope.tree, commit, changed);
    const clean = entriesAt(scope.tree, merge.merged, changed);
    rest = changed.filter((file) => !held || !clean || merge.conflicted.has(file) || held.get(file) !== clean.get(file));
  }
  const base = fold ? lib.git(scope.tree, ['merge-base', parents[0], parents[1]], { tolerate: true }) : null;
  return rest.every((file) => siblingCases(scope, commit, parents, base || null, file) || scope.theirs(commit, parents, file));
}

/** Whether `file` is a case registry in which `commit` changed a sibling's case blocks alone (`registryForeign`). */
function siblingCases(scope, commit, parents, base, file) {
  const registry = scope.registries.find((entry) => entry.path === file);
  return Boolean(registry) && registryForeign(scope, registry, commit, parents, base);
}

/** The files among `files` in which the merge `commit` of `parents` changed more than a sibling's case blocks. */
function beyondSiblings(tree, context, commit, parents, files) {
  if (files.length === 0) return [];
  const scope = scopeOf(tree, context);
  const base = lib.git(tree, ['merge-base', ...parents], { tolerate: true }) || null;
  return files.filter((file) => !siblingCases(scope, commit, parents, base, file));
}

/** The registries the host configures, none when it configures none or a cases section that does not parse. */
function registriesOf(config) {
  try {
    const cases = casesConfig(config, 'the host config');
    return cases ? cases.files : [];
  } catch (error) {
    if (error instanceof lib.RunError) return [];
    throw error;
  }
}

/** What the walk reads besides the commits: the registries, the base's refs, the intent and item, and, for a review, the work of the items after it. */
function scopeOf(tree, context) {
  const config = context.config || lib.readConfig(tree, context.configFile);
  // Required here, not at the top: run-intents loads run-frontier, which loads run-review and so this file.
  const { resolveBase } = require('./run-intents.cjs');
  const base = resolveBase(config, context.intent, tree);
  const lines = [base, `origin/${base}`].filter((ref) => commitOf(tree, ref));
  const theirs = context.review ? dependentsWork(tree, { ...context, config }) : () => false;
  return { tree, intent: context.intent, item: context.item, registries: registriesOf(config), lines, theirs };
}

/**
 * The walk behind a hash that no longer holds: from the review commit along HEAD's first-parent
 * line, every commit that changed a listed file must leave the review standing. The record must
 * bind the review commit's files.
 */
function standsSince(tree, context) {
  const { item, files } = context;
  const from = commitOf(tree, item.review_commit);
  if (!from || !isAncestor(tree, from, 'HEAD') || filesHashAt(tree, from, files) !== item.review_hash) return false;
  return foreignSince(tree, { ...context, review: true }, from, files);
}

/**
 * Each commit on HEAD's first-parent line since `from` that changed one of `files`, oldest first, as `{ commit, parents, changed }`,
 * and null in place of the rest once that line cannot be read, or starts elsewhere.
 */
function* changesSince(tree, from, files) {
  const chain = lib.gitLines(tree, ['rev-list', '--first-parent', '--parents', `${from}..HEAD`]).map((row) => row.split(' '));
  if (chain.length === 0 || chain[chain.length - 1][1] !== from) {
    yield null;
    return;
  }
  for (const [commit, ...parents] of chain.reverse()) {
    const named = gitOut(tree, ['--literal-pathspecs', 'diff', '-z', '--name-only', '--no-renames', parents[0], commit, '--', ...files]);
    if (named === null) {
      yield null;
      return;
    }
    const changed = named.split('\0').filter(Boolean);
    if (changed.length > 0) yield { commit, parents, changed };
  }
}

/**
 * Whether every commit on HEAD's first-parent line since `from`, at least one, left `files` as a clean
 * fold of the base or a sibling's case block leaves them (`foreign`), so nothing in them is the item's
 * own. A review reads the files it lists this way, and a real-app prove those it did not cover
 * (run-prove-owed.cjs).
 */
function foreignSince(tree, context, from, files) {
  let scope = null;
  for (const change of changesSince(tree, from, files)) {
    if (!change) return false;
    scope = scope || scopeOf(tree, context);
    if (!foreign(scope, change.commit, change.parents, change.changed)) return false;
  }
  return true;
}

/**
 * `files`, which changed since `ref`, without those only the items after this one changed, as their own work: such a change
 * is no correction of this item's, and none its delta owes a reader. `context` is the review step's.
 */
function withoutDependents(tree, context, ref, files) {
  const from = commitOf(tree, ref);
  const others = files.filter((file) => !lib.ownedBy(file, itemFiles(context)));
  if (!from || others.length === 0) return files;
  const theirs = dependentsWork(tree, context);
  const stay = new Set();
  for (const change of changesSince(tree, from, others)) {
    if (!change) return files;
    change.changed.filter((file) => !theirs(change.commit, change.parents, file)).forEach((file) => stay.add(file));
  }
  return files.filter((file) => stay.has(file) || !others.includes(file));
}

/**
 * Whether the item's recorded review binds the files it lists as HEAD holds them: the commit is what lands,
 * and an edit nobody committed yet, as another builder's of a file it lists, is none of it. `context` holds
 * the intent and the item as the ledger reads them, the files the review lists, and the host
 * config, or `configFile` to read it from when the walk needs it.
 */
function itemReviewCurrent(tree, context) {
  const { item, files } = context;
  if (!item.review_hash) return false;
  if (filesHash(tree, files, 'HEAD') === item.review_hash || standsSince(tree, context)) return true;
  // The released flow hashed no rule file (lib.inLedger), so its review holds while the rule files it lists are as it read them.
  const rules = files.filter(lib.inStandards);
  const from = rules.length > 0 && commitOf(tree, item.review_commit);
  return Boolean(from) && filesHash(tree, rules, 'HEAD') === filesHashAt(tree, from, rules) &&
    itemReviewCurrent(tree, { ...context, files: files.filter((file) => !lib.inStandards(file)) });
}

/**
 * Whether what is the proven `items`' own in the registry `file` reads at HEAD as at `at`, the commit their prove walked: each
 * case block their diff since `from` changed or a spec of theirs names, and the lines outside every block once that diff changed
 * them. The rest is `foreignSince`'s to judge, which takes a clean fold whole and so reads no block of it. A path the config lists
 * more than once is read under each of its openers.
 */
function ownCasesHold(tree, { intent, items, config }, file, from, at) {
  const openers = registriesOf(config).filter((entry) => entry.path === file).map((entry) => entry.opener);
  const texts = textsAt(tree, [from, at, 'HEAD'], file);
  if (texts.slice(1).includes(null)) return false;
  const [before, walked, now] = texts.map((text) => registryView(text || '', ...openers));
  const holds = (part, own) => part(now) === part(walked) || (part(walked) === part(before) && !own());
  const named = items.map((item) => namers({ tree, intent, item }, [at, 'HEAD']));
  return holds((view) => view.outside, () => false) &&
    [...new Set([before, walked, now].flatMap((view) => [...view.blocks.keys()]))].every((id) =>
      holds((view) => (view.blocks.has(id) ? view.blocks.get(id) : null), () => named.some((one) => one.own(id))));
}

module.exports = { beyondSiblings, filesHash, foreignSince, itemReviewCurrent, ownCasesHold, registriesOf, withoutDependents };
