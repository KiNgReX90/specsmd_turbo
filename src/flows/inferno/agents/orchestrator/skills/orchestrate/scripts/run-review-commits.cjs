'use strict';

/**
 * What an item's own commits add to the files its review reads.
 *
 * Items sent out as one batch are held to the union of their specs, so verify-item passes work for one
 * of them in a file only another one owns, and the signed claims give that file to its owner alone
 * (dispatchClaims in run-review-span.cjs). The commit still says whose work it is: one whose `Item:`
 * trailers name this item alone claims every file it changed for this item, a sibling's own file
 * included, so its reviewers are sent that file too. The proof stays what the signed records claim.
 *
 * A commit that names this item beside another hides whose work a file of it holds. It claims
 * nothing more, and the print says which files it left out.
 *
 * The review step and the landing read one set, `reviewClaims`: a landing that read the signed claims
 * alone would pass an item whose review step owes the delta over its late commit in a sibling's file.
 */

const lib = require('./run-lib.cjs');
const { resolveBase } = require('./run-base.cjs');
const { newestBase } = require('./run-intent-fold.cjs');
const { landedCommits } = require('./run-landing.cjs');
const { dispatchClaims } = require('./run-review-span.cjs');

/**
 * Where the intent forked: the merge base with the newest base the tree knows (run-intent-fold.cjs). With none it
 * refuses: a range from HEAD holds nothing, so the quality lens would never be owed and nobody would hear why.
 */
function forkPoint(tree, config, intent) {
  const base = resolveBase(config, intent, tree);
  const fork = lib.git(tree, ['merge-base', 'HEAD', newestBase(tree, base)], { tolerate: true });
  if (fork) return fork;
  throw new lib.RunError(`no merge base between HEAD and ${base}, here or on origin, so the review has no range to read: fetch ${base}, then run the step again.`, 'NO_MERGE_BASE');
}

/** The commits from `from` to HEAD, the newest first, with the `items` their `Item:` trailers name, as git reads trailers, and the `files` each changed. git names no file of a merge. */
function commitsSince(tree, from) {
  const text = lib.git(tree, ['log', '--no-renames', '--name-only', '-z',
    '--format=%x01%H%x02%h%x02%(trailers:key=Item,valueonly,separator=%x02)%x03', `${from}..HEAD`], { tolerate: true }) || '';
  return text.split('\x01').slice(1).map((entry) => {
    const [head, names] = entry.split('\x03');
    const [commit, sha, ...items] = head.split('\x02').map((part) => part.trim());
    return { commit, sha, items: items.filter(Boolean), files: names.split('\0').map((name) => name.replace(/^\n/, '')).filter(Boolean) };
  });
}

/** Those of them that name `id`. One a landing brought in speaks of the landing's own items (run-landing.cjs). */
function commitsNaming(tree, id, from) {
  const naming = commitsSince(tree, from).filter(({ items }) => items.includes(id));
  const landed = landedCommits(tree, from);
  return naming.filter(({ commit }) => !landed.has(commit));
}

/** The files outside the ledger that commits of `id` alone changed since `from` and the range from it to HEAD still holds. */
function committedFiles(tree, id, from) {
  const files = new Set(commitsNaming(tree, id, from).filter(({ items }) => items.every((one) => one === id)).flatMap((commit) => commit.files));
  if (files.size === 0) return [];
  return lib.gitLines(tree, ['-c', 'core.quotePath=off', 'diff', '--name-only', '--no-renames', `${from}..HEAD`], { tolerate: true })
    .filter((file) => files.has(file) && !lib.inLedger(file));
}

/** The files the review of an item reads beside its spec's: `committed`, those its own commits changed, and `claimed`, with what its signed dispatches claim. */
function reviewClaims(tree, { intent, item, config }) {
  const committed = committedFiles(tree, item.id, forkPoint(tree, config, intent));
  return { committed, claimed: [...dispatchClaims(tree, intent.id, item.id), ...committed] };
}

/**
 * The line that names the commits since `from` that name `id` beside another item and changed a
 * file its reviewers are not sent, one not among `owned`, the item's files. None when there is none.
 */
function mixedLine(tree, id, from, owned) {
  const left = (commit) => commit.files.filter((file) => !lib.inLedger(file) && !lib.ownedBy(file, owned, tree));
  const mixed = commitsNaming(tree, id, from).filter((commit) => commit.items.some((one) => one !== id) && left(commit).length > 0);
  if (mixed.length === 0) return [];
  const files = [...new Set(mixed.flatMap(left))].sort();
  const several = mixed.length > 1;
  return [`commit${several ? 's' : ''} ${mixed.map((commit) => commit.sha).join(', ')} name${several ? '' : 's'} another item beside ${id}, so nobody can tell whose work ${several ? 'they hold' : 'it holds'}: ` +
    `the reviewers of ${id} are not sent ${files.slice(0, 10).join(', ')}${files.length > 10 ? ` and ${files.length - 10} more` : ''}, ` +
    `which ${id} does not own. A commit under \`Item: ${id}\` alone sends them`];
}

module.exports = { commitsSince, committedFiles, forkPoint, mixedLine, reviewClaims };
