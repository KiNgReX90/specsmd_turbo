'use strict';

/**
 * The real-app prove an item owes before it lands, owed where it is used and not before each review.
 *
 * On a host that sets `real_app.prove`, an item owes the prove when it owns or was granted a path
 * under `real_app.paths` the tree holds, or when its proof's diff changed one (`provesItem` in
 * run-real-app-prove.cjs). Its reviews go out on the checks before the prove, so a first review that
 * says fix voids no walk. Three readers hold the item to it, each before it writes anything:
 *
 *   the record of a clean verdict   (`recordRefusal`, before a mutant runs)
 *   the settle of a minor-only fix  (`proofProblem` in run-review.cjs, by proofAtHead's `prove`)
 *   `integrate --item`              (`refuseUnproven`, before its fold and once more after one)
 *
 * What the record and the landing ask is one thing (`proveOwed`): a proof that stands (`stands`), holds
 * the run of the journeys its diff changed, and is of the item as HEAD holds it. A proof stands when it
 * passed, or when all that is red in it is a red no builder has to clear first: a path no dispatch claims.
 * Such an item goes on, and its dispatch, its record and its landing each name that red (`redPast`). A proof
 * of the runner that told no guard from a switched-off test has its answer in `void` as that runner gave it.
 * The settle asks for a proof that passed.
 *
 * A fold since the prove leaves it standing when the bytes of the proof's diff are the ones it walked
 * and each other path of the item moved only as the base's or a sibling's (`foreignSince` in
 * run-review-hash.cjs). A case registry in that diff may move the same way, as long as every case that is
 * the item's own reads as it did (`ownCasesHold`). A fix verdict lands nothing and owes no prove, and an item that owes none passes
 * as before.
 */

const lib = require('./run-lib.cjs');
const busy = require('./run-busy.cjs');
const { owedProof, provesItem } = require('./run-real-app-prove.cjs');
const { foreignSince, ownCasesHold } = require('./run-review-hash.cjs');
const { integrateAgainCall, itemReviewCall, recordStartCall, recordWaitCall, verifyItemCall, verifyItemCheapCall } = require('./run-call.cjs');
const { isComplete } = require('./state-transition.cjs');

const { RunError } = lib;

// Required at the call, not at the top: run-item-proof loads run-intents, which loads run-frontier, which loads run-review and so this file.
const itemProofs = () => require('./run-item-proof.cjs');

/** Whether the item owes a prove before it lands, its proof on record or not. */
function proves(tree, intentId, itemId, config) {
  const { itemOwns, readItemProof } = itemProofs();
  return provesItem(tree, config, readItemProof(tree, intentId, itemId), () => itemOwns(tree, intentId, itemId));
}

/**
 * Whether a proof stands: it passed, or its `void` says that no builder has to clear a red in it
 * (`voidedBy` in run-real-app-prove.cjs) and it holds no red real-app run. A proof without the field, as
 * the runner before it wrote one, has to have passed.
 */
const stands = (proof) => proof.passed === true || (proof.void === null && !(proof.real_app && proof.real_app.exit !== 0));

/** What is red in a proof that failed: `why`, every red it names, and `what`, the prove or the checks before it. */
function redOf(tree, proof, file) {
  const at = lib.git(tree, ['rev-parse', '--short', proof.head], { tolerate: true }) || proof.head;
  const run = proof.real_app && proof.real_app.exit !== 0 ? proof.real_app : null;
  const reds = [
    ...(run ? [`real_app.prove exited ${run.exit} -> ${run.log}`] : []),
    ...(proof.commands || []).filter((entry) => entry.exit !== 0).map((entry) => (entry.lost ? `${entry.command} was not run, since git reads no file on ${entry.lost.join(', ')}` : `${entry.command} exited ${entry.exit} -> ${entry.log}`)),
    ...((proof.outside || []).length > 0 ? [`${proof.outside.slice(0, 5).join(', ')} changed outside its ownership`] : []),
    ...((proof.tests_changed && proof.tests_changed.switched_off) || []).map((off) => `it switched off a test at ${off.file}:${off.line}`),
  ];
  return { what: run ? 'prove' : 'verify-item', why: `${reds.length > 0 ? reds.join('; ') : `its proof ${file} failed`}, at ${at}` };
}

/**
 * Whether the prove of a proof that is no longer current still covers HEAD: it stands and holds the run
 * the host proves now, the proof's own paths hold the bytes it walked, and `beyond`, the other paths of
 * the item that changed since, moved only as a fold of the base or a sibling's case block moves them. So
 * did `cases`, the case registries among its own paths, and the items' own cases in them read as they did.
 */
function proveStands(tree, intentId, proof, { beyond, cases }, config) {
  if (!beyond || !stands(proof) || owedProof(tree, config, proof, '', () => []) !== null) return false;
  const intent = lib.findIntent(lib.readLedger(tree), intentId);
  const items = proof.items.map((id) => intent.items.find((one) => one.id === id));
  // No path at all would read as every path.
  const foreign = (from, files) => files.length === 0 || items.every((item) => foreignSince(tree, { intent, item, config }, from, files));
  return foreign(proof.head, beyond) && (!cases || (foreign(cases.at, cases.files) &&
    cases.files.every((file) => ownCasesHold(tree, { intent, items, config }, file, proof.diff.from, cases.at))));
}

/**
 * Why HEAD holds no passed prove of the item, `{ why, items }` with `items` the unit its verify-item
 * call names, or null when it does or the item owes none. `red` and `what` say that the proof does not stand. `seen` is
 * proofAtHead's, for a caller that asks this of several items in one pass.
 */
function proveOwed(tree, intentId, itemId, config, seen = new Map()) {
  if (!proves(tree, intentId, itemId, config)) return null;
  const { onceFor, proofAtHead, readItemProof } = itemProofs();
  const { state, file, items, prove, beyond, cases } = proofAtHead(tree, intentId, itemId, config, seen);
  const proof = readItemProof(tree, intentId, itemId);
  if (state === 'stale') {
    // One answer for every item of the proof: each of them is asked in it.
    const holds = onceFor(seen, 'prove', intentId, proof, () => proveStands(tree, intentId, proof, { beyond, cases }, config));
    return holds ? null : { why: `its proof ${file} was taken over an older state of its paths`, items };
  }
  if (state === 'none') return { why: prove || `its proof ${file} holds no diff, since its baseline names no commit: name one with --since`, items };
  if (!stands(proof)) return { ...redOf(tree, proof, file), red: true, items };
  return prove ? { why: prove, items } : null;
}

/** The line that names what is red in the standing proof of an item that owes a prove, for its reviewer and for the session, or none. */
function redPast(tree, { intent, item, config }) {
  const { proofPath, readItemProof } = itemProofs();
  const proof = readItemProof(tree, intent.id, item.id);
  if (!proof || proof.passed === true || !stands(proof) || !proves(tree, intent.id, item.id, config)) return [];
  const { why } = redOf(tree, proof, proofPath(tree, intent.id, item.id));
  return [`red in the proof of ${item.id} that stops neither its prove nor its landing, for its contract reviewer to judge: ${why}`];
}

/** Refuse a call that asks for the item's prove while a verify-item of the item, which may be walking it, runs in the tree. */
function refuseWalking(tree, id, again) {
  const walking = busy.runningFor(tree).find((entry) => entry.step === 'verify-item' && entry.items.includes(id));
  if (!walking) return;
  throw new RunError(`${busy.say(walking)} runs in this tree now and writes the proof this call reads: ${walking.wait ? `wait for it with ${walking.wait}` : 'wait until that process has ended'}, then ${again}`, 'TREE_BUSY');
}

/**
 * The verify-item call a review of the item names, `verify`, and the result that refuses the dispatch
 * until it ran, `refused`, or null. A review waits while the proof is of an older state, which no
 * reviewer may read, and for an item that owes a prove also while there is none, since its reviews go out
 * before the prove and so on the checks that come before it. A first review names the call without the
 * prove, so none walks before a review that may say fix.
 */
function beforeReview(tree, { intent, item, config }, proof) {
  const call = !item.review && proves(tree, intent.id, item.id, config) ? verifyItemCheapCall : verifyItemCall;
  const verify = call(tree, proof.items);
  const stale = proof.state === 'stale';
  if (!stale && !(proof.state === 'none' && proof.prove)) return { verify, refused: null };
  const why = stale ? `its proof ${proof.file} was taken over an older state of its paths, so no reviewer may read it` : proof.prove;
  return {
    verify,
    refused: {
      exit: 3,
      payload: { ok: false, item: item.id, owed: 'verify-item', proof: null, stale: stale ? proof.file : null, verify },
      out: [`verify-item owed for ${item.id} before its review: ${why}`, `then ${verify}, then ${itemReviewCall(tree, item.id)}`],
    },
  };
}

/** The line under a dispatch whose item still owes its prove, or none. */
const proveLines = (tree, id, proof) => (proof.prove
  ? [`prove owed for ${id} before its clean record: ${proof.prove}; once no correction is owed, walk it with ${verifyItemCall(tree, proof.items)}`] : []);

/**
 * The refusal of a clean record without the prove its item owes, or null. `both` says that the quality
 * lens records beside the contract lens. A red exits 2, as the verify-item that found it did.
 */
function recordRefusal(tree, { intent, item, config }, both) {
  const owed = proveOwed(tree, intent.id, item.id, config);
  if (!owed) return null;
  const record = recordStartCall(tree, item.id, both);
  refuseWalking(tree, item.id, record);
  const verify = verifyItemCall(tree, owed.items);
  const again = `then ${record} records ${both ? 'both files' : 'it'} as its own process, and ${recordWaitCall(tree, item.id)} blocks on it`;
  return {
    exit: owed.red ? 2 : 3,
    payload: { ok: false, item: item.id, owed: 'prove', why: owed.why, red: Boolean(owed.red), verify },
    out: owed.red
      ? [`${owed.what} red for ${item.id}, so its clean review does not record: ${owed.why}`,
        `send the red to its builder, and once its correction is committed run ${verify}, ${again}`]
      : [`prove owed for ${item.id} before its clean record: ${owed.why}`, `then ${verify}, ${again}`],
  };
}

/**
 * Refuse, with exit 3 and ITEM_PROOF_OWED, a landing of `ids` that holds an item without the prove it
 * owes. `after` names the fold that moved HEAD when this runs after one. A completed item is no longer
 * this landing's to prove: a later correction of it was held to the prove at its record. Returns the
 * lines of what is red in the proofs that stand all the same.
 */
function refuseUnproven(tree, ids, options, config, after = null) {
  if (ids.length === 0) return [];
  const ledger = lib.readLedger(tree);
  const seen = new Map();
  const open = ids.map((id) => ({ id, intent: ledger.intents.find((entry) => (!options.intent || entry.id === options.intent) && entry.items.some((item) => item.id === id)) }))
    .filter(({ id, intent }) => !isComplete(intent.items.find((item) => item.id === id).status));
  const owedOf = (some) => some.flatMap(({ id, intent }) => {
    const owed = proveOwed(tree, intent.id, id, config, seen);
    return owed ? [`${id}: ${owed.why}${owed.red ? ', so send the red to its builder, then run' : ', run'} ${verifyItemCall(tree, owed.items)}`] : [];
  });
  // Who owns what changed is asked over the whole diff, so an item whose proof is gone by its bytes alone is told before that.
  const stale = open.filter(({ id, intent }) => !itemProofs().provenBytes(tree, intent.id, id, seen));
  const first = owedOf(stale);
  const rest = open.filter((one) => !stale.includes(one));
  const lines = first.length > 0 ? first : owedOf(rest);
  if (lines.length === 0) return open.flatMap(({ id, intent }) => redPast(tree, { intent, item: { id }, config }));
  const unasked = first.length > 0 && rest.length > 0 ? `; not asked yet: ${rest.map(({ id }) => id).join(', ')}` : '';
  throw new RunError(`${after ? `${after}, so ` : ''}item prove owed, nothing integrated: ${lines.join('; ')}${unasked}; then ${integrateAgainCall(tree, ids, options.since)}`,
    'ITEM_PROOF_OWED', 3);
}

module.exports = { beforeReview, proveLines, proveOwed, recordRefusal, redPast, refuseUnproven, refuseWalking };
