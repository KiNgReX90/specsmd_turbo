'use strict';

/**
 * `run.cjs review --items a,b,c`: one fresh reader per lens over the reviews those items each owe.
 *
 * A correction that touches many items owes each of them a delta, and many small items built together each owe
 * their first review, which an intent planned under the new rules (run-rules.cjs) takes here too. `review --item` prints a reader and a copy of the tree per item and per lens for them,
 * however small the change. Here each lens gets one dispatch and one copy. The dispatch holds the lines
 * `review --item` prints for each item under an `item` line of its own, so its range, its spec and its rule
 * files are the item's, and it writes a file per item. The ranges are noted per item and each item is recorded
 * by its own call, as after `review --item`, under the id of that one reader, which the warm rule lets sign
 * them all (run-review-warm.cjs): each noted range says which items that reader got beside it.
 *
 * A first review reads a whole item, so one reader takes several only while it can carry them: what it has to read of all
 * the items of the call stays within `review.reader_lines`, counted as for the readers of one item (run-review-cut.cjs).
 * Past that the call is refused and names the calls that each fit (`callsFor`). Deltas alone have no such limit, and an
 * older intent keeps a reader per item for its first reviews.
 *
 * The breaker of a first review attacks one item and breaks what it likes, so it goes out per item, in a copy
 * of its own. An item whose change gets more than one reader per lens stays its own call's, and so do the
 * review of a whole item again and the first one of a lens beside a delta. An item that owes one of those, or
 * no review at all, is refused by name, before anything is printed, noted or copied. The joint copy lives
 * until the last of its items is recorded or printed anew (run-review-copy.cjs).
 */

const fs = require('fs');
const path = require('path');

const lib = require('./run-lib.cjs');
const lens = require('./run-review-quality.cjs');
const { itemOf, itemProof, lensDispatch, review, reviewerLines } = require('./run-review.cjs');
const { spanOf } = require('./run-review-dispatch.cjs');
const { sweepHeld } = require('./run-correction.cjs');
const { cutDelta, readingFor } = require('./run-review-parts.cjs');
const { isNew } = require('./run-rules.cjs');
const { beforeReview, proveLines } = require('./run-prove-owed.cjs');
const { besideReview } = require('./run-review-beside.cjs');
const { mixedLine } = require('./run-review-commits.cjs');
const { itemFiles, lostCommit } = require('./run-review-span.cjs');
const { explainLines } = require('./run-review-explain.cjs');
const { builderHandle } = require('./run-describe.cjs');
const { copyName, jointCopy, jointName, sweptLines } = require('./run-review-copy.cjs');
const { reviewReaderLines } = require('./run-config-gates.cjs');
const { roomOwed } = require('./run-review-room.cjs');
const { EVERY_ROUND, fileOf, filesOf } = require('./run-review-lenses.cjs');
const { readBy } = require('./run-review-sparse.cjs');
const { itemRecordCall, itemReviewCall, itemsReviewCall, recordStartCall, recordWaitCall } = require('./run-call.cjs');

const { RunError } = lib;

/** The flags of a call that records, waits or asks for one item, each of which takes `--item`. */
const ONE_ITEM = ['item', 'reviewer', 'quality_reviewer', 'breaker', 'detach', 'wait', 'job', 'green', 'rerun'];

const listed = (words) => (words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : words[0]);

/** Why item `id` has no review one reader could take beside others, or null when it owes one: a delta, or in a new intent its first. */
function notJoint(tree, { id, delta, pending, settles }) {
  const alone = itemReviewCall(tree, id);
  if (pending) return `${id} has a review file nobody recorded: run ${itemRecordCall(tree, id, null, pending.lenses)}`;
  if (settles) return `${id} owes no reader, since its correction may settle: run ${alone}`;
  if (!delta) return `${id} owes no review of a change: run ${alone} for what comes next`;
  const { context, lenses } = delta;
  const again = Boolean(context.item.review);
  if (!again && !isNew(context.intent)) return `${id} owes its first review, which stays its own: run ${alone}`;
  if (again && lostCommit(tree, context.item.review_commit)) return `${id} is owed whole again, which stays its own: run ${alone}`;
  const held = sweepHeld(tree, context);
  if (held) return `${id} ${held}: run ${alone}`;
  const first = again && lenses.find((one) => !fs.existsSync(path.join(tree, fileOf(context, one))));
  if (first) return `${id} was never read by the ${first} lens, whose first review stays its own: run ${alone}`;
  const cut = cutDelta(tree, delta, again ? undefined : itemProof(tree, context));
  return cut ? `${id} has a ${again ? 'fix' : 'change'} for more than one reader per lens, which stays its own: run ${alone}` : null;
}

/**
 * The calls that send the reviews of `items` out, each a list of them, and where they are several, the `lines` the reader of a lens
 * would have to read of them all, the most of any lens, and the `most` one takes. One call where a reader carries them or none owes its first review; else one for the deltas and each first review in the
 * first call it still fits. An item that is more than that by itself goes alone.
 */
function callsFor(tree, items) {
  const isFirst = ({ delta }) => !delta.context.item.review;
  const firsts = items.filter(isFirst);
  if (items.length < 2 || firsts.length === 0) return { calls: items.length > 0 ? [items] : [] };
  const most = reviewReaderLines(items[0].delta.context.config);
  const sizes = new Map(items.map((one) => [one, new Map(EVERY_ROUND.filter((which) => one.delta.lenses.includes(which))
    .map((which) => [which, readingFor(tree, one.delta, which, isFirst(one) ? itemProof(tree, one.delta.context) : undefined)]))]));
  const together = (some) => Math.max(...EVERY_ROUND.map((which) => some.reduce((sum, one) => sum + (sizes.get(one).get(which) || 0), 0)));
  const lines = together(items);
  if (lines <= most) return { calls: [items] };
  const calls = [];
  for (const one of firsts) {
    const fits = calls.find((some) => together([...some, one]) <= most);
    if (fits) fits.push(one);
    else calls.push([one]);
  }
  return { calls: [items.filter((one) => !isFirst(one)), ...calls].filter((some) => some.length > 0), lines, most };
}

/** What the items of one reader each owe, as its `items` line says it. */
function eachOwes(items) {
  const first = items.filter(({ delta }) => !delta.context.item.review).map(({ id }) => id);
  if (first.length === 0) return 'a delta review each';
  if (first.length === items.length) return 'a first review each';
  return `a first review of ${listed(first)} and a delta review of the other${items.length - first.length > 1 ? 's' : ''}`;
}

/** The dispatch of one lens over `items`, each `{ id, delta, proof }`: its lines and its payload, with what each item was sent. `proven` holds the green lines of the whole print (run-green.cjs). */
function jointDispatch(tree, which, items, proven) {
  const { config, intent } = items[0].delta.context;
  const ids = items.map(({ id }) => id);
  const read = items.flatMap(({ delta, proof }) => {
    const { start, paths } = spanOf(tree, delta.context, which, delta, proof);
    return readBy(tree, config, start, paths);
  });
  // Made at the first item's lines and not before: they refuse a host whose writing rules are not there.
  let copy = null;
  const copyOf = () => {
    copy = copy || jointCopy(tree, config, intent.id, [...ids].sort(), which, read);
    return copy;
  };
  const sent = items.map(({ id, delta, proof }) => ({ id, ...lensDispatch(tree, Object.assign(delta.context, { copyOf, proven }), which, delta, proof) }));
  const { agent, model } = sent[0].payload;
  const explain = explainLines(tree, config);
  // Said once for all of them, above the first item: also what a finding has to rest on, as far as it is the same for each.
  const same = sent[0].lines.filter((line) => line.startsWith('  ground ') && sent.every(({ lines }) => lines.includes(line)));
  const shared = [...same, copy.line, ...explain];
  const own = ({ id, lines, payload }) => [`  item ${id}`,
    ...lines.slice(1).filter((line) => !shared.includes(line) && line !== `  describe ${payload.describe}`)];
  const handles = new Set(sent.map(({ payload }) => payload.describe.split(' ')[1]));
  const describe = builderHandle(ids, handles.size === 1 ? [...handles][0] : '-', agent);
  const beside = (id) => ids.filter((other) => other !== id);
  return {
    sent: sent.map(({ id, note: [lensName, range, standards, told, bare, attacks] }) => ({ id, note: [lensName, range, standards, told, bare, attacks, undefined, beside(id)] })),
    left: copy.left,
    payload: { lens: which, agent, model, describe, copy: copy.dir, items: sent.map(({ id, payload }) => ({ item: id, ...payload })) },
    lines: reviewerLines(config, `items ${ids.join(',')}`, null, [
      `  items ${ids.length}, ${eachOwes(items)}: the lines under an item line below are that item's alone, up to the next one. Review each by its own ` +
        'range, spec and brief, and write a file for each at its own write line, with its id under item and its own verdict, files and read line. ' +
        `A finding goes, once, into the file of the item whose paths it is about. Hand back once all ${ids.length} files are written`,
      `  describe ${describe}`,
      ...shared,
      ...sent.flatMap(own),
    ], which === 'quality' ? 'quality' : 'reviewer'),
  };
}

/** The dispatch of the breaker of one item, in a copy of its own, in the shape of a joint one. */
function breakerDispatch(tree, { id, delta, proof }, proven) {
  const { note, payload, lines } = lensDispatch(tree, Object.assign(delta.context, { copyOf: null, proven }), 'breaker', delta, proof);
  const { agent, model, describe, copy } = payload;
  return { sent: [{ id, note }], left: [], lines, payload: { lens: 'breaker', agent, model, describe, copy, items: [{ item: id, ...payload }] } };
}

/** The refusal of the whole print while a proof one of the items is read by is of an older state, or null. */
function proofsOwed(tree, ids, items) {
  const refused = items.map(({ before }) => before.refused).filter(Boolean);
  if (refused.length === 0) return null;
  const calls = [...new Set(refused.map(({ payload }) => payload.verify))];
  return {
    exit: 3,
    payload: { ok: false, items: ids, owed: 'verify-item', stale: refused.map(({ payload }) => payload.stale).filter(Boolean), verify: calls },
    out: [...refused.map(({ out }) => out[0]), ...calls.map((call) => `then ${call}`), `then ${itemsReviewCall(tree, ids)}`],
  };
}

/** `run.cjs review --items <a,b>`: print one reader per lens for the reviews these items owe, or say who owes none. */
function reviewItems({ items: named, ...options }) {
  const ids = [...new Set(String(named).split(',').map((id) => id.trim()).filter(Boolean))];
  const flag = ONE_ITEM.find((name) => options[name] !== undefined);
  if (ids.length === 0 || flag) {
    throw new RunError('usage: node run.cjs review --items <a,b> --tree <dir> [--intent <id>]: it prints one reader per lens over the reviews these items owe' +
      `${flag ? `, and --${flag.replace(/_/g, '-')} belongs to a call for one item, with --item <id>` : ''}`, 'BAD_ARGS', 1);
  }
  if (ids.length === 1) return review({ ...options, item: ids[0] });
  const tree = options.tree || lib.repoRoot(options.cwd);
  const ledger = lib.readLedger(tree);
  const intents = [...new Set(ids.map((id) => itemOf(ledger, id, options).intent.id))];
  if (intents.length > 1) throw new RunError(`refusing one reader over items of ${listed(intents)}: name items of one intent`, 'BAD_ARGS', 1);
  const gathered = ids.map((id) => ({ id, ...review({ ...options, item: id, gather: true }) }));
  for (const { delta } of gathered.filter((one) => one.delta)) delta.lenses = lens.lensesOwed(tree, delta.context, delta.start);
  const why = new Map(gathered.map((one) => [one, notJoint(tree, one)]));
  const none = [...why.values()].filter(Boolean);
  const { calls, lines, most } = callsFor(tree, gathered.filter((one) => !why.get(one)));
  if (none.length > 0 || calls.length > 1) {
    const over = `together they are ${Math.ceil(lines)} lines of change and spec for one reader, and review.reader_lines is ${most}: run `;
    const runs = calls.map((some) => some.map(({ id }) => id))
      .map((some) => `${some.length > 1 ? itemsReviewCall(tree, some) : itemReviewCall(tree, some[0])} for ${listed(some)}`).join('; then ');
    throw new RunError(`refusing one reader over ${ids.join(', ')}, and nothing is printed: ` +
      `${none.length > 0 ? `${none.join('; ')}${runs && `; then ${runs}`}` : `${over}${runs}`}`, 'NO_DELTA');
  }
  const items = gathered.map((one) => {
    const proof = itemProof(tree, one.delta.context);
    return { ...one, proof, before: beforeReview(tree, one.delta.context, proof) };
  });
  const refused = proofsOwed(tree, ids, items);
  if (refused) return { ...refused, out: [...gathered.flatMap(({ out }) => out), ...refused.out] };

  const { config, intent } = items[0].delta.context;
  const owing = (which) => items.filter(({ delta }) => delta.lenses.includes(which));
  const joint = EVERY_ROUND.map((which) => [which, owing(which)]).filter(([, read]) => read.length > 0);
  const breakers = owing('breaker');
  const room = roomOwed(tree, config, [...joint.map(([which, read]) => jointName(intent.id, read.map(({ id }) => id).sort(), which)),
    ...breakers.map(({ id }) => copyName(id, 'breaker'))], itemsReviewCall(tree, ids));
  if (room) return { ...room, out: [...gathered.flatMap(({ out }) => out), ...room.out] };
  const proven = new Map();
  const dispatches = [...joint.map(([which, read]) => jointDispatch(tree, which, read, proven)), ...breakers.map((one) => breakerDispatch(tree, one, proven))];
  for (const { id, delta: { context, lenses } } of items) {
    const sent = dispatches.flatMap(({ sent: all }) => all.filter((one) => one.id === id).map(({ note }) => note));
    lens.noteDispatched(tree, context.intent.id, id, lenses, sent);
  }
  const beside = besideReview(tree, config, isNew(intent));
  const readers = `${joint.length > 1 ? 'the same two ids, those of these readers' : 'the same id, that of this reader'}${breakers.length > 0 ? ', and each breaker\'s file under its own id' : ''}`;
  return {
    exit: 3,
    whole: true,
    payload: { ok: false, items: ids, owed: Object.fromEntries(items.map(({ id, delta }) => [id, delta.reason])), dispatches: dispatches.map(({ payload }) => payload) },
    out: [
      ...gathered.flatMap(({ out }) => out),
      ...items.map(({ id, delta }) => `review owed for ${id}: ${delta.reason}`),
      ...sweptLines(tree, [...dispatches, ...breakers.map(({ delta }) => delta.context)].flatMap(({ left }) => left)),
      ...beside.start,
      ...dispatches.flatMap(({ lines }) => lines),
      ...(breakers.length > 0 ? [`send all ${dispatches.length} dispatches in one message: these readers and each item's breaker run beside each other, and each writes its own file per item`]
        : dispatches.length > 1 ? [lens.ONE_MESSAGE] : []),
      ...items.flatMap(({ id, delta }) => mixedLine(tree, id, delta.from, itemFiles(delta.context))),
      ...beside.record,
      `then record each item by its own call, one after another, all under ${readers}:`,
      ...items.map((one) => `then ${recordStartCall(tree, one.id, one.delta.lenses)} records ${one.delta.lenses.length > 1 ? filesOf(one.delta.lenses) : 'the file'} of ${one.id}, and ${recordWaitCall(tree, one.id)} blocks on it`),
      ...items.filter(({ proof }) => proof.state !== 'current')
        .map(({ id, before }) => `no proof for ${id}, so its reviewer runs the item's tests itself: ${before.verify} writes one, and the same call again names it`),
      ...items.flatMap(({ id, proof }) => proveLines(tree, id, proof)),
    ],
  };
}

module.exports = { reviewItems };
