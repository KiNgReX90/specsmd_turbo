'use strict';

/**
 * verify-item with its baseline named by hand (`--since`, run-item-proof.cjs): which of the paths changed
 * since that commit are outside the reviewed items, and what explains the others. No signed dispatch
 * answers for the item here, so each path its specs do not own takes evidence of its own, read in this order:
 *
 *   granted    a current dispatch of a reviewed item, its signature checked, was granted the path
 *              (run-grant.cjs), started or accepted, a grant a narrowed one held back included. The
 *              item claims it as well (`dispatchClaims`), so it stands in the diff the reviewer reads.
 *   folded     a fold of the base made the whole change (`foldReader` in run-fold.cjs), and the tree
 *              holds the bytes the fold left
 *   siblings   siblings' commits made it, clean folds of the base among them (`siblingCommits` in
 *              run-sibling.cjs), and the tree holds the path as HEAD does. The items verified together
 *              are no siblings of each other, and a batch over two intents has none.
 *
 * Any other path is outside: an edit on top of a fold, an uncommitted edit of a sibling's file, a commit
 * with no trailer or a false one, a grant nobody signed. An excused path is named, and the payload and the
 * proof hold every one as `explained: { granted: [path], siblings: [{ commit, items, paths }], folded: [path] }`,
 * which the contract dispatch says in short (`excusedLine` in run-review-span.cjs).
 */

const { createHash } = require('crypto');
const { spawnSync } = require('child_process');

const lib = require('./run-lib.cjs');
const dispatch = require('./run-dispatch.cjs');
const { foldReader, heldAt } = require('./run-fold.cjs');
const { changedPaths } = require('./run-gate.cjs');
const { inherited } = require('./run-grant.cjs');
const { counted, dispatchClaims, specOwned } = require('./run-review-span.cjs');
const { siblingCommits } = require('./run-sibling.cjs');
const { sinceCommit } = require('./run-since.cjs');
const { namePaths } = require('./run-tree-read.cjs');

const { RunError } = lib;

/** The most commits of siblings that get a line of their own, so the lines after them stay inside the cap run.cjs prints (lib.capLines). */
const SHOWN_COMMITS = 10;

/** Whether `record` answers for its items: signed here, for this tree, and superseded nowhere. */
function stands(tree, record) {
  try {
    return Boolean(dispatch.validateDispatch(tree, record, {}, false));
  } catch (error) {
    if (error instanceof RunError) return false;
    throw error;
  }
}

/** `commit` as a snapshot that lists `file` alone, the form a fold and a sibling's commits are read from (run-snapshot.cjs). */
function snapshotAt(tree, commit, file) {
  const [mode, type, id] = lib.git(tree, ['ls-tree', commit, '--', file]).split(/\s/);
  const files = {};
  if (type === 'commit') files[file] = { kind: 'commit', hash: id, executable: false };
  if (type === 'blob') {
    const bytes = spawnSync('git', ['cat-file', 'blob', id], { cwd: tree, maxBuffer: 256 * 1024 * 1024 }).stdout;
    files[file] = { kind: mode === '120000' ? 'symlink' : 'file', hash: createHash('sha256').update(bytes).digest('hex'), executable: mode === '100755' };
  }
  const snapshot = { version: 2, head_sha: commit, files, hidden: {} };
  return { ...snapshot, digest: dispatch.digestOf(snapshot) };
}

/** What the signed records of the tree grant: `to`, every path granted to an item, and `inDiff`, those of the reviewed `items` that their proof holds. */
function grantReader(tree, items) {
  const standing = dispatch.currentRecords(tree).filter((record) => stands(tree, record));
  const to = (intent, id) => inherited(standing.filter((record) => record.assignment.intent === intent && dispatch.itemsOf(record).includes(id)), [id])
    .map((entry) => entry.path);
  const inDiff = new Set(items.flatMap(({ intent, id }) => {
    const claimed = dispatchClaims(tree, intent, id);
    return to(intent, id).filter((file) => claimed.includes(file));
  }));
  return { to, inDiff };
}

/**
 * The siblings' commits that explain `file` moving from the snapshot `before` to the tree `now`, or null.
 * run-sibling.cjs reads the ownership of a sibling off its current records as they stand, so one it owns by
 * a grant alone is asked for that grant again here, on a record whose signature holds.
 */
function siblingsAt(tree, items, file, before, now, base, granted) {
  const { intent } = items[0];
  if (items.some((entry) => entry.intent !== intent)) return null;
  const found = siblingCommits(tree, { assignment: { intent, items: items.map(({ id }) => id) }, acceptedSnapshot: before }, file, base);
  const owns = (id) => lib.ownedBy(file, [...specOwned(tree, intent, id), ...granted.to(intent, id)], tree);
  if (!found || !found.every((commit) => commit.items.every(owns))) return null;
  // `git status` does not see an edit of a path it was told to skip, and the snapshot does.
  return heldAt(tree, 'HEAD', file, dispatch.identity(now, file)) ? found : null;
}

/**
 * The paths changed since `since` that neither the `editable` of the reviewed `items` owns nor anything
 * explains, as `outside`, with the others `explained` and named in `lines`. `base` is the branch whose fold
 * is excused. A `since` that names no commit is refused (run-since.cjs): it would read as nothing changed.
 */
function outsideSince(tree, items, { since, base, editable }) {
  const from = sinceCommit(tree, since);
  const beyond = changedPaths(tree, from).filter((file) => !lib.inLedger(file) && !lib.ownedBy(file, editable, tree));
  const granted = grantReader(tree, items);
  const explained = { granted: beyond.filter((file) => granted.inDiff.has(file)), siblings: [], folded: [] };
  const left = beyond.filter((file) => !granted.inDiff.has(file));
  const now = left.length > 0 ? dispatch.captureSnapshot(tree) : null;
  const folded = foldReader(tree, base);
  const outside = left.filter((file) => {
    const before = snapshotAt(tree, from, file);
    if (folded(before, now, file)) {
      explained.folded.push(file);
      return false;
    }
    const commits = siblingsAt(tree, items, file, before, now, base, granted);
    for (const { commit, items: theirs } of commits || []) {
      const known = explained.siblings.find((entry) => entry.commit === commit);
      if (known) known.paths.push(file);
      else explained.siblings.push({ commit, items: theirs, paths: [file] });
    }
    return !commits;
  });
  return { outside, explained, lines: explainedLines(tree, explained) };
}

const short = (tree, sha) => lib.git(tree, ['rev-parse', '--short', sha]);

/** What verify-item says of the paths it excused, each line naming at most ten of them. */
function explainedLines(tree, { granted, siblings, folded }) {
  const more = siblings.length - SHOWN_COMMITS;
  return [
    ...(granted.length > 0 ? [`GRANTED ${namePaths(granted)}`] : []),
    ...siblings.slice(0, SHOWN_COMMITS).map(({ commit, items, paths }) => `SIBLING ${short(tree, commit)} of ${items.join(' and ')}: ${namePaths(paths)}`),
    ...(more > 0 ? [`SIBLING ${more} more commit${more === 1 ? '' : 's'}, named in the proof under explained`] : []),
    ...(folded.length > 0 ? [`FOLD ${counted(folded)} of the base: ${namePaths(folded)}`] : []),
  ];
}

module.exports = { outsideSince };
