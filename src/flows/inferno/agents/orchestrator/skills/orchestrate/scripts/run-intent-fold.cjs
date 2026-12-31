'use strict';

/**
 * What of a fold the intent review binds under `review.outside`. The key's globs name the paths
 * whose base-side changes keep the review current while the intent never touched them, and
 * `["**"]` names every path, which binds the review to the files the intent changed. Here are the
 * files the intent changed (`ownFiles`, which outsideHash hashes in) and, for a fold since a
 * commit, the folded files the review still binds (`foldBound`): the delta dispatch names them,
 * with the base's change to read, so a reviewer is never handed the whole base delta.
 */

const lib = require('./run-lib.cjs');
const { reviewOutside } = require('./run-config-gates.cjs');
const { foldRanges } = require('./run-fold.cjs');

const isLedger = lib.inLedger;

/**
 * The base refs the intent's files are read against: of the local base and origin's, the one that
 * holds the other, as the older one's merge base predates what the newer synced; both when they
 * diverged; the base itself, which no diff reads, when neither resolves.
 */
function baseRefs(tree, base) {
  const refs = [base, `origin/${base}`].filter((ref) => lib.git(tree, ['rev-parse', '--verify', '--quiet', ref], { tolerate: true }));
  const holds = (older, newer) => lib.git(tree, ['merge-base', '--is-ancestor', older, newer], { tolerate: true }) !== null;
  if (refs.length === 0) return [base];
  const newer = refs.find((ref) => refs.every((other) => holds(other, ref)));
  return newer ? [newer] : refs;
}

/**
 * The one base ref a branch is measured from: the newest the tree knows, and origin's when the two
 * diverged, since a push sends `origin/<base>..HEAD`. A local base that lags origin's leaves every
 * landing since in a range that starts at it, so another landing's `Cases:` line would answer for the
 * branch, and its files would read as the branch's.
 */
const newestBase = (tree, base) => baseRefs(tree, base).pop();

/** The diffs that name a file as the intent's own at `at`: against the base refs, then the dirty tree for HEAD. */
function ownReads(refs, at) {
  const dirty = at === 'HEAD'
    ? [['diff', '--name-only', '--no-renames', '-z', 'HEAD'], ['ls-files', '--others', '--exclude-standard', '-z']]
    : [];
  return [refs.map((ref) => ['diff', '--name-only', '--no-renames', '-z', `${ref}...${at}`]), dirty];
}

const names = (tree, from, to) => lib.git(tree, ['diff', '--name-only', '--no-renames', '-z', from, to]).split('\0').filter(Boolean);

/**
 * The files the intent changed at `at` (HEAD with its dirty files, or a commit), its ledger
 * files included, or null when a base cannot be diffed or is the tree's own branch: then no diff
 * tells the intent's edits from a sync. A fold of a base rewritten since holds old copies of base
 * commits no base ref holds (run-fold.cjs): a file they changed that `at` holds as they left it
 * is the base's.
 */
function ownFiles(tree, base, at = 'HEAD') {
  if (!base || base === lib.currentBranch(tree)) return null;
  const refs = baseRefs(tree, base);
  const [against, dirty] = ownReads(refs, at);
  const own = new Set();
  const add = (reads) => reads.every((args) => {
    const out = lib.git(tree, args, { tolerate: true });
    for (const file of (out || '').split('\0').filter(Boolean)) own.add(file);
    return out !== null;
  });
  if (!add(against)) return null;
  for (const { held, tip } of foldRanges(tree, refs[0], base, at).filter((range) => range.merge)) {
    const since = new Set(names(tree, tip, at));
    for (const file of names(tree, held, tip)) if (!since.has(file)) own.delete(file);
  }
  add(dirty);
  return own;
}

/** Whether the review binds `file` of a fold, under the key's `globs`: one the intent changed in any of `own`, or outside the globs. */
const binds = (file, globs, own) => !isLedger(file) && (own.some((files) => files.has(file)) || !lib.matchesAny(file, globs));

/**
 * The files the review binds that a fold of `refs`, those of `base` HEAD does not hold yet, would change, read as `foldBound`
 * reads a fold that came in. Without the key, or where the intent's files cannot be told, the review binds every file but the ledger.
 */
function aheadBound(tree, config, base, refs) {
  const globs = reviewOutside(config || {});
  const own = globs.length > 0 ? ownFiles(tree, base) : null;
  const changed = refs.flatMap((ref) => names(tree, lib.git(tree, ['merge-base', 'HEAD', ref], { tolerate: true }) || 'HEAD', ref));
  return [...new Set(changed)].filter((file) => binds(file, own ? globs : [], own ? [own] : [])).sort();
}

/**
 * The files a fold of the base since `from` changed that the review binds: each the intent
 * changed then or now, or outside the key's globs. Null when the key is unset, no fold of the base
 * came in since `from`, or the intent's files cannot be told: the review then reads the range whole.
 * No base holds a landing yet (run-landing.cjs), so its files are the intent's own and one beside
 * the base's fold is bound with them.
 */
function foldBound(tree, config, from, base) {
  const globs = reviewOutside(config || {});
  if (globs.length === 0 || !from) return null;
  const ranges = foldRanges(tree, from, base);
  const now = ranges.some((range) => !range.landing) && ownFiles(tree, base);
  const then = now && ownFiles(tree, base, from);
  if (!then) return null;
  const folded = new Map();
  for (const range of ranges) {
    const files = lib.git(tree, ['diff', '--name-only', '--no-renames', '-z', range.held, range.tip], { tolerate: true });
    if (files === null) return null;
    for (const file of files.split('\0').filter(Boolean)) {
      if (!binds(file, globs, [now, then])) continue;
      if (!folded.has(file)) folded.set(file, []);
      folded.get(file).push(range);
    }
  }
  const bound = [...folded.keys()].sort();
  return { bound, ranges: ranges.filter((range) => bound.some((file) => folded.get(file).includes(range))) };
}

/** The delta dispatch's line on a fold since `from`: what of the base, and of a landing beside it, to read, or nothing when the range is read whole. */
function foldLines(tree, config, from, base) {
  const fold = foldBound(tree, config, from, base);
  if (!fold) return [];
  const short = (ref) => lib.git(tree, ['rev-parse', '--short', ref]);
  const own = `read the intent's own commits (git log -p --first-parent --no-merges ${short(from)}..HEAD)`;
  const rides = fold.ranges.some((range) => range.landing);
  const what = !rides ? 'the base' : fold.ranges.every((range) => range.landing) ? 'the landing' : 'the base and the landing';
  const head = `  ${what} folded in since ${short(from)} changed`;
  if (fold.bound.length === 0) return [`${head} no file the review binds: ${own} and none of the base delta`];
  const files = fold.bound.join(' ');
  const diffs = fold.ranges.map((range) => `git diff ${short(range.held)} ${short(range.tip)} -- ${files}`).join('; ');
  return [`${head} ${files}, which the review binds: ${own} and, of ${what}, only ${what.includes(' and ') ? 'their' : 'its'} change to them (${diffs}) ` +
    'and what calls them, not the rest of the base delta'];
}

module.exports = {
  aheadBound,
  baseRefs,
  foldBound, foldLines, isLedger, newestBase, ownFiles,
};
