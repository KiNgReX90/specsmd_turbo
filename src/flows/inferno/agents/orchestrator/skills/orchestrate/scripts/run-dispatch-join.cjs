'use strict';

/**
 * The door of a dispatch-log that joins accepted records. No call undoes a join, and the joined
 * history starts at the oldest of their baselines, so it can take in a change none of the items
 * answered for on its own, which every verify-item from then on lists outside. The joined record is
 * therefore built in memory and read as verify-item would read it, before anything is written.
 *
 * Only what the join adds is refused. A path one of the items already reads outside is that item's
 * to clear, one an open dispatch may still explain is judged after its accept, and a joined history
 * verify-item refuses whole says so there. `--accept-outside` signs the join all the same.
 */

const crypto = require('crypto');
const fs = require('fs');

const lib = require('./run-lib.cjs');
const dispatch = require('./run-dispatch.cjs');
const { editableOf, mayExplain, openDispatches, readHistory, verifyDispatch } = require('./run-attribute.cjs');

/** What `read` returns, or null when verify-item refuses the whole history. */
function readable(read) {
  try {
    return read();
  } catch (error) {
    if (error instanceof lib.RunError) return null;
    throw error;
  }
}

/** The record a dispatch-log of `items` would sign now, accepted with no path, signed and never written. */
function joinedRecord(tree, intent, items, { previous, ownership }) {
  const now = { ...dispatch.captureSnapshot(tree), seq: Number.MAX_SAFE_INTEGER };
  return dispatch.signedCopy(tree, {
    version: 2, tree: fs.realpathSync(tree), dispatchId: crypto.randomUUID(), phase: 'accepted', assignment: { intent, items, ownership },
    previous: [...previous.keys()].sort(), beforeSnapshot: now, acceptedSnapshot: now, completion: { filesModified: [], carried: [], reported: [] },
  });
}

/** The records of `joins` that bring `file` into the joined history: each that claims it, or each whose first baseline lies before the first of its `changes`. */
function bringing(tree, joins, file, changes) {
  const histories = joins.map((record) => dispatch.effective(tree, record));
  const found = changes ? histories.filter((own) => own.before.seq <= changes[0].from) : histories.filter((own) => own.claimed.includes(file));
  return found.map((own) => `${dispatch.itemsOf(own.record).join(', ')} (seq ${own.before.seq})`).join(' and ');
}

/**
 * Refuse a dispatch-log of `items`, signed as `plan`, that joins two accepted records or more into a
 * history with a path outside it that none of them reads outside on its own. `editable` is what the
 * items' specs own and `base` the branch whose fold is the base's.
 */
function refuseBroughtOutside(tree, intent, items, plan, editable, base) {
  const joins = [...plan.previous.values()].filter((record) => record.phase === 'accepted');
  if (joins.length < 2) return;
  const record = joinedRecord(tree, intent, items, plan);
  const own = dispatch.effective(tree, record);
  const open = openDispatches(tree, own);
  const joined = readable(() => readHistory(tree, record, own, editable, { ...record.acceptedSnapshot, seq: Infinity }, { base, open }));
  if (!joined) return;
  const judged = joined.outside.filter((file) => !open.some((entry) => mayExplain(tree, entry, new Map([[file, joined.flagged.get(file) || []]]))));
  if (judged.length === 0) return;
  const alone = new Set(joins.flatMap((prior) => {
    const read = readable(() => verifyDispatch(tree, prior, editableOf(tree, intent, dispatch.itemsOf(prior)),
      { base, open: openDispatches(tree, dispatch.effective(tree, prior)) }));
    return read ? read.outside : [];
  }));
  const brought = judged.filter((file) => !alone.has(file));
  if (brought.length === 0) return;
  const through = new Map();
  for (const file of brought) {
    const from = bringing(tree, joins, file, joined.flagged.get(file));
    through.set(from, [...(through.get(from) || []), file]);
  }
  throw dispatch.refuse(`dispatch-log ${items.join(', ')}: as one dispatch these items read ${brought.join(', ')} outside, which none of them does ` +
    `on its own, and no call undoes a join. ${[...through].map(([from, files]) => `The first baseline of ${from} brings in ${files.join(', ')}`).join('. ')}. ` +
    'Keep the items apart, or sign the join all the same with --accept-outside on this dispatch-log');
}

module.exports = { refuseBroughtOutside };
