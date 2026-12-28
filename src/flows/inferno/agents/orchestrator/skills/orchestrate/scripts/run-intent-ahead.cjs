'use strict';

/**
 * What asking for the intent review says of a base that moved (run-intent-review.cjs).
 *
 * The call that prints the reviewer's dispatch also says how the review stands, so it is asked at any
 * time, and it folded the base in before every answer: a merge commit nobody asked for, on a head whose
 * checks or walks then owed a run again. Asked, it changes nothing now. Where no reviewer goes out it
 * answers on the head as it stands and one line says how far the base moved (`aheadLine`). Where one
 * does, the caller says first which tree the reviewer reads (`foldOwed`): the base folded in, by
 * `--fold`, or the head as it stands, by the merge base as `--base`, whose read the gate's own fold
 * then meets. What decides is the number of files that fold changes and the review binds (`aheadBound`
 * in run-intent-fold.cjs): with none that read outlives it, with any it owes a delta.
 *
 * A `--base` a call names keeps its fold, since its caller said what to take in, and a stacked intent
 * needs it. The merge base is no such base past that print: a gate that is handed it folds nothing and
 * is green on a tree without the base's commits, so no printed call names it again (`ownNamed`).
 */

const lib = require('./run-lib.cjs');
const gate = require('./run-gate.cjs');
const { baseNow } = require('./run-base.cjs');
const { aheadBound, baseRefs } = require('./run-intent-fold.cjs');
const { shallowEnd } = require('./run-fold.cjs');
const { refuseOpenFold } = require('./run-prove-fold.cjs');
const { intentReviewAtCall, intentReviewCall, intentReviewFoldCall } = require('./run-call.cjs');

/** The files a line names before it leaves the rest to the count. */
const SHOWN = 10;

/** `count` of `word`, in the plural past one. */
const many = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

const movedBy = ({ base, commits }) => `${base} has moved by ${many(commits, 'commit')}`;

/**
 * What `base` holds that HEAD lacks, `{ base, refs, commits }`, or null when it holds nothing more. A base git
 * knows by no name is refused as its fold refuses it, which changes nothing either, and so is a merge that stands open.
 */
function baseAhead(tree, base) {
  refuseOpenFold(tree, intentReviewCall(tree));
  const { ahead } = baseNow(tree, base);
  if (ahead.length === 0) return null;
  const commits = lib.git(tree, ['rev-list', '--count', ...ahead, '--not', 'HEAD'], { tolerate: true });
  if (commits === null) gate.foldBase(tree, base);
  return { base, refs: ahead, commits: Number(commits) };
}

/** The line beside an answer that stands on the head as it is, while the base has moved. */
const aheadLine = (moved) => (moved ? [`${movedBy(moved)}; the gate folds it`] : []);

/**
 * The review owed for `reasons` while its base `moved`: no dispatch, and the two calls that print one, the second
 * for the head as it stands only where this clone holds the commit the branch starts from and the base is another branch.
 * On a branch that is its own base the gate takes in what origin's copy holds more, and one that is handed the head it
 * stands on takes in nothing. `restored` are the lines of what the call put back first.
 */
function foldOwed(tree, { intent, config }, reasons, moved, restored) {
  const { base, refs, commits } = moved;
  const fork = lib.git(tree, ['merge-base', 'HEAD', gate.mergeBase(tree, base)], { tolerate: true });
  const files = fork && aheadBound(tree, config, base, refs);
  const named = files && `${files.slice(0, SHOWN).join(', ')}${files.length > SHOWN ? ` and ${files.length - SHOWN} more` : ''}`;
  const change = commits === 1 ? 'which changes' : 'which change';
  const says = !fork ? `and this clone holds no commit the branch shares with it${shallowEnd(tree)}`
    : files.length === 0 ? `${change} no file the review binds` : `${change} ${many(files.length, 'file')} the review binds: ${named}`;
  return {
    exit: 3,
    payload: { ok: false, intent, owed: 'fold', reasons, base, commits, files },
    out: [
      ...restored,
      ...reasons.map((reason) => `intent review owed for ${intent}: ${reason}`),
      `${movedBy(moved)}, ${says}. No dispatch is printed until you choose the tree it is of:`,
      `${intentReviewFoldCall(tree)} folds ${base} in first, then prints it`,
      ...(fork && base !== lib.currentBranch(tree) ? [`${intentReviewAtCall(tree, fork)} prints it for the head as it stands, and ${files.length === 0
        ? 'that read outlives the gate\'s fold of these commits' : 'the gate\'s fold then owes a delta review'}`] : []),
    ],
  };
}

/**
 * Whether `own`, the intent's own base, holds `commit`. A branch that is its own base, as where nothing names one, holds every
 * commit it stands on, a stacked intent's fork too, so there it says nothing and the answer is no (as in `ownFiles`).
 */
const ownHolds = (tree, own, commit) => own !== lib.currentBranch(tree) &&
  baseRefs(tree, own).some((ref) => lib.git(tree, ['merge-base', '--is-ancestor', commit, ref], { tolerate: true }) !== null);

/**
 * Whether `named`, the `--base` a call gave, is a commit by its id that `own`, the intent's own base, holds: the merge base above
 * all. A review read on it counts for that base, so it stays out of the next calls. A name of a branch stays in them, also one
 * the base holds, such as an older release line: its caller means that branch, and a gate without it would fold the other.
 */
const ownNamed = (tree, own, named) => lib.git(tree, ['rev-parse', '--verify', '--quiet', '--symbolic-full-name', named], { tolerate: true }) === '' && ownHolds(tree, own, named);

module.exports = { aheadLine, baseAhead, foldOwed, ownHolds, ownNamed };
