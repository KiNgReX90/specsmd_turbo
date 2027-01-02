'use strict';

/**
 * What the runner says of a fold of the base, or of a landing, a person had to resolve (`handFolds` in run-fold.cjs).
 *
 * The range a review reads runs from its last commit to HEAD, so it shows what the resolution kept of the
 * base and never what it dropped. `resolvedLines` gives the reviewer the call that shows both.
 *
 * The resolved bytes are no builder's correction and no clean fold, so verify-item refuses them until a
 * dispatch of the item holds them. That dispatch takes no builder: its accept carries the paths. integrate's
 * refusal over the conflict (`namingWayOn`) and verify-item's own (`resolvedByHand`) both name those calls.
 */

const lib = require('./run-lib.cjs');
const dispatch = require('./run-dispatch.cjs');
const writer = require('./state-transition.cjs');
const { foldReader, handFolds, resolvedIn } = require('./run-fold.cjs');
const { alongWords, lastBefore, putBack } = require('./run-outside.cjs');
const { acceptDispatchCall, chainDispatchCall, itemReviewCall, shellPath, verifyItemCall } = require('./run-call.cjs');

const short = (tree, ref) => lib.git(tree, ['rev-parse', '--short', ref]);

/**
 * The lines that show a reviewer each fold of `base` since `from` that a person resolved, over the paths
 * among `files` it conflicted in, those a function `files` takes, or over all of them without `files`.
 */
function resolvedLines(tree, from, base, files = null) {
  const takes = typeof files === 'function' ? files : (file) => files === null || lib.ownedBy(file, files, tree);
  return handFolds(tree, from, base).flatMap(({ fold, files: conflicted }) => {
    const read = conflicted.filter(takes);
    if (read.length === 0) return [];
    const sha = short(tree, fold);
    return [`  fold ${sha} resolved ${read.join(' ')} by hand: read it as part of the change, and judge whether both sides' goals survive: ` +
      `git show --remerge-diff ${sha} -- ${read.map(shellPath).join(' ')}`];
  });
}

/**
 * Whether item `id` of an intent still has to land, by the ledger HEAD holds: in an open fold the tree's own may
 * hold conflict marks. An item that ledger does not know, or any without one, still has to.
 */
function landsStill(tree) {
  const text = lib.git(tree, ['show', `HEAD:${lib.SPECS_DIR}/state.yaml`], { tolerate: true });
  const intents = text ? lib.readLedger(tree, text).intents : [];
  const done = new Set(intents.flatMap((intent) => intent.items
    .filter(({ status }) => writer.isComplete(status) || writer.isDeferred(status)).map(({ id }) => `${intent.id} ${id}`)));
  return (intent, id) => !done.has(`${intent} ${id}`);
}

/**
 * The calls that carry the resolved `files` into the items of `record`, in their order: a dispatch no builder
 * takes, with what to do `between` it and its accept, the accept, verify-item, and the review of each item still
 * to land.
 */
function carryCalls(tree, record, files, lands, between = '') {
  const { intent } = record.assignment;
  const ids = dispatch.itemsOf(record);
  return [`${chainDispatchCall(tree, intent, ids, false)}${between}`, acceptDispatchCall(tree, '<dispatch_id>', JSON.stringify(files)), verifyItemCall(tree, ids),
    ...ids.filter((id) => lands(intent, id)).map((id) => itemReviewCall(tree, id, intent))].join('; then ');
}

/** One line for each item still to land, or chain of them, whose accepted dispatches claim a path of `conflicts`: the calls that follow the commit. */
function wayOn(tree, conflicts) {
  const lands = landsStill(tree);
  const lines = [];
  for (const record of dispatch.currentRecords(tree).filter((entry) => entry.phase === 'accepted')) {
    const ids = dispatch.itemsOf(record);
    if (!ids.some((id) => lands(record.assignment.intent, id))) continue;
    const { claimed } = dispatch.effective(tree, record);
    const files = conflicts.filter((file) => claimed.includes(file));
    if (files.length > 0) lines.push(`${ids.join(', ')} claims ${files.join(', ')}: once the resolution is committed, run ${carryCalls(tree, record, files, lands)}`);
  }
  return lines;
}

/** Run integrate's `fold`, its refusal over a conflict followed by the way on (`wayOn`). A path no item claims owes no dispatch, so it gets no line. */
function namingWayOn(tree, fold) {
  try {
    return fold();
  } catch (error) {
    if (!(error instanceof lib.RunError) || error.code !== 'FOLD_CONFLICT') throw error;
    try {
      error.message = [error.message, ...wayOn(tree, error.conflicts)].join('\n');
    } catch (unread) {
      // The conflict stays the refusal, whatever is wrong with a record: verify-item says that.
      if (!(unread instanceof lib.RunError)) throw unread;
    }
    throw error;
  }
}

/**
 * The accepted paths among `moved` that a fold of `base` since the accept of `own`'s record left to a person:
 * `files`, and `text`, the refusal that names the fold and the calls. A path changed once more after its fold goes back
 * first, to what the last dispatch of the tree left there, or no dispatch could claim that later change. A change that dispatch
 * left in, before the fold or after it, stays, since dispatch-log refuses to have it back (`changedSinceAccept` in run-outside.cjs).
 * A line edited in what git had merged itself is no resolution: verify-item refuses that change as any other. Where these are
 * all of `moved`, `beside` (`besides` there) tells what their calls meet and take along.
 */
function resolvedByHand(tree, own, base, moved, now, beside) {
  const accepted = dispatch.listed(tree, own.record.acceptedSnapshot);
  const at = new Map();
  for (const { fold, files } of handFolds(tree, accepted.head_sha, base, resolvedIn)) for (const file of files) at.set(file, fold);
  const files = moved.filter((file) => at.has(file));
  if (files.length === 0) return { files, text: '' };
  const folded = foldReader(tree, base);
  const last = lastBefore(tree, own);
  const later = files.filter((file) => !dispatch.same(last, now, file) && !folded(last, now, file));
  const stays = files.filter((file) => !later.includes(file) && !folded(accepted, now, file));
  const { along, lines } = files.length === moved.length ? beside(files) : { along: [], lines: [] };
  const back = [...later, ...along.filter((file) => !dispatch.same(last, now, file) && !folded(last, now, file))];
  const them = (some) => (some.length > 1 ? 'them' : 'it');
  const left = stays.length === 0 ? '' : `${stays.join(', ')} changed outside that fold too, and the last dispatch of this tree (seq ${last.seq}) left that change in. `;
  const aside = back.length === 0 ? '' : `${back.join(', ')} changed ${back.length > later.length ? `since the last dispatch of this tree (seq ${last.seq})` : 'again after that'}: ` +
    `keep a copy and set ${them(back)} aside first, ${putBack(tree, last, back, now, folded)}. `;
  const all = [...files, ...along];
  return {
    files,
    text: [`accepted dispatch bytes changed at ${files.join(', ')}: ` +
      `${files.map((file) => `${file} was resolved by hand in the fold ${short(tree, at.get(file))}`).join(', ')}, and no accepted dispatch of ` +
      `${dispatch.itemsOf(own.record).join(', ')} holds that. ${left}${along.length > 0 ? `${alongWords(own, along)}. ` : ''}${aside}A dispatch no builder takes carries ${them(all)}: run ` +
      carryCalls(tree, own.record, all, landsStill(tree), back.length === 0 ? '' : `; then put your copy of ${back.join(', ')} back`), ...lines].join('\n'),
  };
}

module.exports = { namingWayOn, resolvedByHand, resolvedLines };
