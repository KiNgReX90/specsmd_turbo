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
 * change made untrue whether or not the spec named that case. What of it is read again, `leftSince` tells run-review-fold.cjs.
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
/** The most text read at once of a line, or of a fold of it, for a case that may have stood in another file. More owes the walk. */
const MAX_LINE = 256 * 1024 * 1024;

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

/** The text of each blob of `ids`, by id, without those that are no text. Null when git lacks one of them, or they are more than MAX_LINE. */
function textsOf(tree, ids) {
  const wanted = [...new Set(ids)].filter(Boolean);
  const sizes = spawnSync('git', ['cat-file', '--batch-check=%(objectsize)'], { cwd: tree, encoding: 'utf8', input: wanted.map((id) => `${id}\n`).join(''), maxBuffer: MAX_TEXT });
  // The row of a missing blob is no number, and so neither is the sum.
  const sum = sizes.status === 0 ? sizes.stdout.split('\n').reduce((so, row) => so + Number(row), 0) : NaN;
  return sum <= MAX_LINE ? new Map(blobs(tree, wanted, MAX_TEXT).map(({ file, text }) => [file, text])) : null;
}

/**
 * A registry text as its case blocks under `openers`, by id, and the lines outside every block. Trailing blank
 * lines of a block and blank lines outside the blocks are layout: a block a fold adds after
 * another moves the blank line between them, and the case it follows reads the same. An opener reads its
 * line without a carriage return, or one that ends at the line's end would find no case in a file of CRLF line ends.
 */
function registryView(text, ...openers) {
  const lines = text.split('\n');
  const inside = new Array(lines.length).fill(false);
  const blocks = new Map();
  const read = openers.map((opener) => ({ exec: (line) => opener.exec(line.replace(/\r$/, '')) }));
  for (const block of read.flatMap((opener) => caseBlocks(text, opener))) {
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

/** The part `id` of a registry's `view`: the case block of that id, null where it holds none, or the lines outside every block for ''. */
const partOf = (view, id) => (id === '' ? view.outside : view.blocks.has(id) ? view.blocks.get(id) : null);
/** The parts two views of a registry hold otherwise than each other. */
const partsMoved = (one, other) => ['', ...new Set([...one.blocks.keys(), ...other.blocks.keys()])].filter((id) => partOf(one, id) !== partOf(other, id));

/**
 * The parts of the registry `file` that a commit changed itself: all but what took the base's side where only the base had changed
 * it. `base` is the merge base of a fold's two sides, null for any other commit. Null where one of them has no such text.
 */
function partsBy(tree, { path: file, opener }, commit, [ours, theirs], base) {
  const texts = textsAt(tree, base ? [ours, commit, theirs, base] : [ours, commit], file);
  if (texts.includes(null)) return null;
  const [before, after, side, common] = texts.map((text) => registryView(text, opener));
  const brought = (id) => base !== null && partOf(before, id) === partOf(common, id) && partOf(after, id) === partOf(side, id);
  return partsMoved(before, after).filter((id) => !brought(id));
}

/**
 * Whether a fold holds a part otherwise than the base gave it, so that it is the line's own: its text on the line's side, `ours`, on
 * the base's, `theirs`, in the `base` of the two and as the fold `left` it, '' where it is not there. What a hand had no part in is
 * `clean`: that is the base's too where it reads as the base's side whole, or holds each line as often as the changes of both sides
 * make it. A part the line had not changed that reads otherwise than the base's side is another one under its id: the base numbered
 * its cases anew, and the line had changed that one.
 */
function keptInFold({ ours, theirs, base, left }, clean) {
  if (left === theirs) return !clean && ours !== base && left !== ours;
  if (left === ours) return theirs !== base;
  const times = (text, line) => text.split('\n').filter((one) => one === line).length;
  return !clean || ours === base || [left, ours, theirs, base].flatMap((text) => text.split('\n'))
    .some((line) => times(left, line) - times(ours, line) !== times(theirs, line) - times(base, line));
}

/** Whether a commit's change to one registry leaves the item's cases alone: each part it changed itself is a case block that a sibling names and the item does not. */
function registryForeign(scope, registry, commit, parents, base) {
  const parts = partsBy(scope.tree, registry, commit, parents, base);
  if (parts === null || parts.includes('')) return false;
  if (parts.length === 0) return true;
  const names = namers(scope, [parents[0], commit]);
  return parts.every((id) => !names.own(id) && names.sibling(id));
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

/** A `commit` that folds the base or a landing in: git's own `merge` of its two sides, null with a git that writes none, and their merge `base`. Null for any other. Read once per scope. */
function foldOf(scope, commit, parents) {
  if (!scope.folds.has(commit)) {
    const fold = parents.length === 2 && (onBaseLine(scope, parents[1]) || onLanding(scope.tree, parents[1], commit));
    scope.folds.set(commit, fold ? { merge: autoMerge(scope.tree, ...parents), base: lib.git(scope.tree, ['merge-base', ...parents], { tolerate: true }) || null } : null);
  }
  return scope.folds.get(commit);
}

/** The files among `changed` that `commit` left otherwise than a clean merge of a fold's two sides, `rest`, and the merge base of those two, `base`. Any other commit has all of them in `rest`, and no base. */
function restOf(scope, commit, parents, changed) {
  const { merge, base } = foldOf(scope, commit, parents) || { merge: null, base: null };
  if (!merge) return { rest: changed, base };
  const held = entriesAt(scope.tree, commit, changed);
  const clean = entriesAt(scope.tree, merge.merged, changed);
  return { rest: changed.filter((file) => !held || !clean || merge.conflicted.has(file) || held.get(file) !== clean.get(file)), base };
}

/** The files among the listed `changed` in which what `commit` did takes the item's review away. */
function unclear(scope, commit, parents, changed) {
  const { rest, base } = restOf(scope, commit, parents, changed);
  return rest.filter((file) => !siblingCases(scope, commit, parents, base, file) && !scope.theirs(commit, parents, file));
}

/** Whether every change `commit` made to the listed files `changed` leaves the item's review standing. */
const foreign = (...change) => unclear(...change).length === 0;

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

/** The registries the host configures, none when it configures none or a cases section that does not parse. `config` may be the function that parses it. */
function registriesOf(config) {
  try {
    const cases = casesConfig(typeof config === 'function' ? config() : config, 'the host config');
    return cases ? cases.files : [];
  } catch (error) {
    if (error instanceof lib.RunError) return [];
    throw error;
  }
}

/** What the walk reads besides the commits: the registries, the base's refs, the intent and item, for a review the work of the items after it, and the folds as they are read. */
function scopeOf(tree, context) {
  const config = context.config || lib.readConfig(tree, context.configFile);
  // Required here, not at the top: run-intents loads run-frontier, which loads run-review and so this file.
  const { resolveBase } = require('./run-intents.cjs');
  const base = resolveBase(config, context.intent, tree);
  const lines = [base, `origin/${base}`].filter((ref) => commitOf(tree, ref));
  const theirs = context.review ? dependentsWork(tree, { ...context, config }) : () => false;
  return { tree, intent: context.intent, item: context.item, registries: registriesOf(config), lines, theirs, folds: new Map() };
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
 * What each commit of `chain`, `[commit, first parent, ...]`, changed of `files`, or of all with none, against that parent, by commit:
 * each `file` with the ids of its blobs, `was` and `is`, null where there is none. One read of git, whatever the length of the line.
 * Null when git cannot read one of them. `--always` has the answer name a commit that changed none of them too.
 */
function changedBy(tree, chain, files) {
  const input = chain.map(([commit, first]) => `${commit} ${first}\n`).join('');
  const result = spawnSync('git', ['--literal-pathspecs', 'diff-tree', '--stdin', '--always', '-r', '-z', '--raw', '--no-renames', '--', ...files],
    { cwd: tree, encoding: 'utf8', input, maxBuffer: 256 * 1024 * 1024 });
  if (result.status !== 0) return null;
  return entriesIn(result.stdout);
}

/** The changes `diff-tree --raw -z` prints, as `changedBy` answers them, by the commit they stand behind, or by null where git was asked of two trees. */
function entriesIn(raw) {
  const changed = new Map([[null, []]]);
  const fields = raw.split('\0').filter(Boolean).values();
  let commit = null;
  // A commit's own field is its id, and each change behind it is two: what moved, which starts with a colon, and the path.
  for (const field of fields) {
    if (field.startsWith(':')) {
      const [mode, next, was, is] = field.slice(1).split(' ');
      const blob = (kind, id) => (/^1[02]0/.test(kind) ? id : null);
      changed.get(commit).push({ file: fields.next().value, was: blob(mode, was), is: blob(next, is) });
      continue;
    }
    commit = field;
    changed.set(commit, []);
  }
  return changed;
}

/**
 * What the fold `commit` brought together: each of `files`, or of all with none, that both of its sides had a part in, as the blobs it
 * has in the two, in their merge base, in the commit, `left`, and in git's own merge of them, `merged`, which is missing where git
 * writes none. A file that only one side had changed and that reads as that side has it tells nothing of a part. Null when git
 * cannot read a side or tell the base.
 */
function sidesOf(tree, commit, [ours, theirs], { merge, base }, files) {
  const since = base && changedBy(tree, [ours, theirs, commit].map((side) => [side, base]), files);
  if (!since) return null;
  const held = new Map([...since.values()].flat().map(({ file, was }) => [file, { file, base: was, ours: was, theirs: was, left: was }]));
  for (const [name, side] of Object.entries({ ours, theirs, left: commit })) {
    for (const { file, is } of since.get(side)) held.get(file)[name] = is;
  }
  const both = [...held.values()].filter((one) => !(one.left === one.ours && one.theirs === one.base) && !(one.left === one.theirs && one.ours === one.base));
  const raw = both.length > 0 && merge ? gitOut(tree, ['diff-tree', '-r', '-z', '--raw', '--no-renames', commit, merge.merged]) : null;
  if (raw === null) return both;
  const merged = new Map(entriesIn(raw).get(null).map(({ file, is }) => [file, is]));
  return both.map((one) => ({ ...one, merged: merged.has(one.file) ? merged.get(one.file) : one.left }));
}

/**
 * Each commit on the first-parent line of `to` since `from` that changed one of `files`, oldest first, as `{ commit, parents, entries,
 * changed }`, what `changedBy` says of it and the paths alone, and with `merges` each of two parents too that left them as its first
 * parent held them. Null when that line cannot be read, or starts elsewhere.
 */
function changesSince(tree, from, files, { to = 'HEAD', merges = false } = {}) {
  const chain = lib.gitLines(tree, ['rev-list', '--first-parent', '--parents', `${from}..${to}`]).map((row) => row.split(' '));
  const changed = chain.length > 0 && chain[chain.length - 1][1] === from ? changedBy(tree, chain, files) : null;
  return changed && chain.reverse().map(([commit, ...parents]) => ({ commit, parents, entries: changed.get(commit), changed: changed.get(commit).map(({ file }) => file) }))
    .filter((one) => one.changed.length > 0 || (merges && one.parents.length === 2));
}

/**
 * Whether every commit on HEAD's first-parent line since `from`, at least one, left `files` as a clean
 * fold of the base or a sibling's case block leaves them (`foreign`), so nothing in them is the item's
 * own. A review reads the files it lists this way, and a real-app prove those it did not cover
 * (run-prove-owed.cjs).
 */
function foreignSince(tree, context, from, files) {
  const changes = changesSince(tree, from, files);
  if (!changes || changes.length === 0) return changes !== null;
  const scope = scopeOf(tree, context);
  return changes.every(({ commit, parents, changed }) => foreign(scope, commit, parents, changed));
}

/**
 * Each commit on HEAD's first-parent line since `from` that `foreign` does not clear over `files`, oldest first, as `{ commit,
 * parents, files }`, the files it is not cleared for. Null when that line cannot be read.
 */
function leftSince(tree, context, from, files) {
  const changes = changesSince(tree, from, files);
  if (!changes || changes.length === 0) return changes;
  const scope = scopeOf(tree, context);
  return changes.map(({ commit, parents, changed }) => ({ commit, parents, files: unclear(scope, commit, parents, changed) })).filter((one) => one.files.length > 0);
}

/**
 * `files`, which changed since `ref`, without those only the items after this one changed, as their own work: such a change
 * is no correction of this item's, and none its delta owes a reader. `context` is the review step's.
 */
function withoutDependents(tree, context, ref, files) {
  const from = commitOf(tree, ref);
  const others = files.filter((file) => !lib.ownedBy(file, itemFiles(context)));
  if (!from || others.length === 0) return files;
  const changes = changesSince(tree, from, others);
  if (!changes) return files;
  const theirs = dependentsWork(tree, context);
  const stay = new Set(changes.flatMap(({ commit, parents, changed }) => changed.filter((file) => !theirs(commit, parents, file))));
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
 * Whether a commit of `line`, `changesSince` over `files` or over every file with none, changed one of `parts` of a registry itself, in
 * whatever of those files it stood then, each read under the openers that one of `readings` has for it, and of every file only those
 * that hold a case. A commit that only moved a case holds the same text of it in the files it changed as before, and a case the line
 * itself made that is `gone` by its end is as it was. Of a fold it is what `keptInFold` says. What cannot be read says yes. `texts` are
 * those already read, by blob.
 */
function changedIn(scope, line, files, parts, readings, { gone = () => false, texts = new Map() } = {}) {
  const { tree } = scope;
  const read = (ids) => {
    const wanted = ids.filter((id) => id && !texts.has(id));
    const found = wanted.length > 0 ? textsOf(tree, wanted) : new Map();
    for (const [id, text] of found || []) texts.set(id, text);
    return found !== null;
  };
  const own = line && line.filter(({ commit, parents }) => !foldOf(scope, commit, parents));
  if (!own || !read(own.flatMap(({ entries }) => entries.flatMap(({ was, is }) => [was, is])))) return true;
  const holdsCase = (text, openers) => openers.some((opener) => new RegExp(opener.source, 'm').test(text));
  const views = new Map();
  const viewOf = (reading, file, id) => {
    const [key, text, openers] = [`${readings.indexOf(reading)} ${id} ${file}`, texts.get(id), reading(file)];
    if (!views.has(key)) views.set(key, text && (files.length > 0 || holdsCase(text, openers)) ? registryView(text, ...openers) : null);
    return views.get(key);
  };
  /** The text of a part in each of `entries` that holds it, their blobs named by `side`. */
  const held = (reading, entries, side, part) => entries.map((entry) => viewOf(reading, entry.file, entry[side])).filter(Boolean)
    .map((view) => partOf(view, part)).filter((text) => text !== null).join('\0');
  const byItself = (reading) => parts.some((part) => {
    const first = own.find(({ entries }) => held(reading, entries, 'was', part) !== held(reading, entries, 'is', part));
    return Boolean(first) && (held(reading, first.entries, 'was', part) !== '' || !gone(part));
  });
  return readings.some(byItself) || line.some(({ commit, parents }) => {
    const fold = foldOf(scope, commit, parents);
    const sides = fold ? sidesOf(tree, commit, parents, fold, files) : [];
    if (!sides || !read(sides.flatMap(({ file, ...blobsOf }) => Object.values(blobsOf)))) return true;
    return readings.some((reading) => parts.some((part) => {
      const text = Object.fromEntries(['ours', 'theirs', 'base', 'left', 'merged'].map((side) => [side, held(reading, sides, side, part)]));
      return keptInFold(text, text.left === text.merged);
    }));
  });
}

/**
 * Whether a commit of the first-parent line from `from` to `at` changed one of `parts` of a registry itself, whoever made it, or
 * kept one against the base, so that it is not what a fold brought in (`changedIn`). A part the registry did not hold all along may
 * have stood in another file, where the base renamed, split or merged it, and is asked of every file: under the openers of the registry,
 * and under those the config listed that file with at `from`, since a base that renames a registry may open its cases otherwise too.
 */
function changedOnLine(tree, context, registry, from, at, parts) {
  const span = { to: at, merges: true };
  const changes = changesSince(tree, from, [registry.path], span);
  const steps = changes && changes.flatMap(({ entries }) => entries);
  const ids = steps && [steps[0].was, ...steps.map(({ is }) => is)];
  const texts = ids && textsOf(tree, ids);
  if (!texts) return true;
  const views = ids.map((id) => id && registryView(texts.get(id) || '', ...registry.openers));
  const strayed = parts.filter((part) => views.some((view) => !view || partOf(view, part) === null));
  const stayed = parts.filter((part) => !strayed.includes(part));
  const scope = scopeOf(tree, context);
  const now = () => registry.openers;
  if (stayed.length > 0 && changedIn(scope, changes, [registry.path], stayed, [now], { texts })) return true;
  if (strayed.length === 0) return false;
  const listed = blobs(tree, [`${from}:${lib.SPECS_DIR}/config.yaml`]).flatMap(({ text }) => registriesOf(() => lib.parseYaml(text)));
  const then = (file) => listed.filter((entry) => entry.path === file).map(({ opener }) => opener);
  return changedIn(scope, changesSince(tree, from, [], span), [], strayed, [now, then], { gone: (part) => partOf(views[views.length - 1], part) === null, texts });
}

/**
 * Whether what is the proven `items`' own in the registry `file` reads at HEAD as at `at`, the commit their prove walked: each
 * case block a spec of theirs names, and each part, a case block or the lines outside every block, that a commit of the line
 * changed itself since `from` (`changedOnLine`). Their diff since `from` holds more, what folds brought in: that is the base's,
 * which may change it again. The rest is `foreignSince`'s to judge, which takes a clean fold whole and so reads no block of it. A
 * path the config lists more than once is read under each of its openers.
 */
function ownCasesHold(tree, { intent, items, config }, file, from, at) {
  const registry = { path: file, openers: registriesOf(config).filter((entry) => entry.path === file).map((entry) => entry.opener) };
  const texts = textsAt(tree, [from, at, 'HEAD'], file);
  if (texts.slice(1).includes(null)) return false;
  const [before, walked, now] = texts.map((text) => registryView(text || '', ...registry.openers));
  const moved = partsMoved(walked, now);
  const named = items.map((item) => namers({ tree, intent, item }, [at, 'HEAD']));
  if (moved.some((id) => id !== '' && named.some((one) => one.own(id)))) return false;
  // Where the item started under another name of the registry, nothing here tells what is as it was then.
  const theirs = texts[0] === null ? moved : partsMoved(before, walked).filter((id) => moved.includes(id));
  return theirs.length === 0 || !changedOnLine(tree, { intent, item: items[0], config }, registry, from, at, theirs);
}

module.exports = { beyondSiblings, filesHash, filesHashAt, foreignSince, itemReviewCurrent, leftSince, ownCasesHold, registriesOf, withoutDependents };
