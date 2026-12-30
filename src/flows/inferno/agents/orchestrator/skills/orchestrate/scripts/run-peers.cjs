'use strict';

/**
 * Who made each change since an item's baseline, for verify-item.
 *
 * Every snapshot a dispatch record stores carries the number the tree's sequence gave it, so
 * the records of one tree line up on one timeline: the item's first baseline, every later
 * snapshot of the item and of its peers, then the tree now. Between two neighbouring snapshots a
 * changed path is a peer's when one of the peer's attempts ran across that stretch and claims the
 * path. It is the item's when the item claims it, and nobody's otherwise. A run of nobody's
 * changes that leaves a path on other bytes than it found is flagged. The run is bounded by
 * claimed changes, changes a fold of the base made (run-fold.cjs) or the ends of the timeline.
 *
 * A peer's change to a path the item owns is an overlap only when the peer ran beside the item.
 * A peer whose whole window lies between two of the item's own attempts, after one was accepted
 * and before the next began, ran after the item: its change is its own. A dispatch over several
 * completed items keeps their histories apart: a peer beside one of them overlaps only at a path
 * that one claims or owns, and beside the batch's own attempt at every path the batch claims or owns.
 *
 * A path of the ledger is no item's: whoever reported one answers for nothing with it here.
 */

const lib = require('./run-lib.cjs');
const dispatch = require('./run-dispatch.cjs');
const { overlapRefusal, strayRefusal } = require('./run-peer-refusals.cjs');

function seqOf(snapshot) {
  if (!snapshot || !Number.isInteger(snapshot.seq)) {
    throw dispatch.refuse('a dispatch snapshot carries no sequence number: run dispatch-log for its item again, ' +
      'then accept-dispatch the result');
  }
  return snapshot.seq;
}

/** The first entry of `left` that can name a file an entry of `right` names, with that entry, as `[left's, right's]`; null when none can. */
function firstShared(left, right, tree) {
  for (const entry of left) {
    const other = right.find((candidate) => lib.overlaps(entry, candidate, tree));
    if (other) return [entry, other];
  }
  return null;
}

/** Whether any entry of one frozen ownership list can name a file an entry of the other names. */
function ownershipOverlaps(left, right, tree) {
  return firstShared(left, right, tree) !== null;
}

/** Each attempt of a lineage by the id of the attempt it superseded. */
function successors(members) {
  const next = new Map();
  for (const member of members) for (const id of member.previous || []) next.set(id, member);
  return next;
}

/** Whether an attempt's frozen ownership covers a path, each attempt's entries read from the disk once: made anew for each reading of the records. */
function covering(tree) {
  const owners = new Map();
  return (member, file) => {
    if (!owners.has(member)) owners.set(member, lib.owner(member.assignment.ownership.editable, tree));
    return owners.get(member)(file);
  };
}

/**
 * Whether `file` is owned by the attempt `member` or by one after it in its lineage. A claim is read
 * against the attempt that made it, since a later one may be narrowed (run-grant.cjs), and a grant on
 * a later one moves in a path an earlier one took.
 */
function answersFor(covers, member, next, file) {
  for (let entry = member; entry; entry = next.get(entry.dispatchId)) {
    if (covers(entry, file)) return true;
  }
  return false;
}

/** The paths `own`'s accepted attempts claim or carry and that none of `answersFor` covers. */
function claimedBeyond(tree, own) {
  const next = successors(own.members);
  const covers = covering(tree);
  return own.claimed.filter((file) => own.members.some((member) => claimsOf([member]).has(file) && !answersFor(covers, member, next, file)));
}

/**
 * The stretch of the timeline one attempt ran in, with that attempt: from its baseline to its
 * acceptance, or, never accepted, to the baseline of the attempt after it, or to the end while it
 * still runs.
 */
function span(member, next) {
  const end = member.phase === 'accepted' ? member.acceptedSnapshot : (next.get(member.dispatchId) || {}).beforeSnapshot;
  return { member, start: seqOf(member.beforeSnapshot), end: end ? seqOf(end) : Infinity };
}

/**
 * Whether a peer's run lay beside the item: it shares a stretch with one of the item's own
 * attempts, or it ran after the last of them. A run wholly between two of the item's attempts,
 * after one was accepted and before the next began, ran after the item and not beside it.
 */
function ranBeside(run, own) {
  const apart = own.every((attempt) => run.end < attempt.start || attempt.end < run.start);
  return !apart || !own.some((attempt) => run.end < attempt.start);
}

/**
 * `ranBeside` at one path. An attempt narrowed to other files than `file` holds it against nobody, so
 * a run beside such attempts alone, and after each that held the path, ran after the item there.
 */
function ranBesideAt(covers, run, own, file) {
  const leaves = ({ member }) => member.assignment.ownership.withheld && !claimsOf([member]).has(file) && !covers(member, file);
  const holding = own.filter((attempt) => !leaves(attempt));
  if (holding.length === own.length) return ranBeside(run, own);
  const shares = (attempt) => run.end >= attempt.start && attempt.end >= run.start;
  return holding.some(shares) || !own.some((attempt) => run.end < attempt.start || shares(attempt));
}

/**
 * The windows the attempts of a peer lineage ran in. An accepted attempt runs from its baseline
 * to its acceptance and claims what it changed. An attempt nobody accepted runs until the next
 * attempt started, and claims what the attempts after it claim, back to the nearest accepted
 * one. A path an attempt carried is claimed by every attempt before it in the lineage, and is `lent` to an
 * accepted one that neither reported nor owned it: such a claim yields where the reviewed item changed the path itself
 * (`changedItself`). The tail of an `open` lineage, still running, runs to the end of the timeline, and it and every attempt
 * nobody accepted before it, back to the nearest accepted one, claim every path the tail's frozen
 * ownership covers. Such a claim is `frozen`: it yields to a path the reviewed item claims.
 */
function windows(tree, peer, open = false) {
  const covers = covering(tree);
  const members = dispatch.lineage(tree, peer);
  const byId = new Map(members.map((member) => [member.dispatchId, member]));
  const next = successors(members);
  const claims = new Map(members.map((member) => [member, new Set(member.phase === 'accepted' ? dispatch.claimedPaths(member) : [])]));
  for (const member of members.filter((entry) => entry.phase === 'accepted')) {
    const reported = [...dispatch.claimedPaths(member), ...(member.completion.carried || [])];
    const queue = [...(member.previous || [])];
    while (queue.length > 0) {
      const prior = byId.get(queue.shift());
      if (!prior || prior.phase === 'accepted') continue;
      for (const file of reported) claims.get(prior).add(file);
      queue.push(...(prior.previous || []));
    }
  }
  for (const member of members.filter((entry) => entry.phase === 'accepted' && (entry.completion.carried || []).length)) {
    const queue = [...(member.previous || [])];
    const seen = new Set();
    while (queue.length > 0) {
      const prior = byId.get(queue.shift());
      if (!prior || seen.has(prior)) continue;
      seen.add(prior);
      for (const file of member.completion.carried) claims.get(prior).add(file);
      queue.push(...(prior.previous || []));
    }
  }
  const frozen = { frozen: true, has: (file) => covers(peer, file) };
  const unaccepted = open ? [members[0]] : [];
  while (unaccepted.length > 0) {
    const member = unaccepted.shift();
    if (!member || member.phase === 'accepted' || claims.get(member) === frozen) continue;
    claims.set(member, frozen);
    unaccepted.push(...(member.previous || []).map((id) => byId.get(id)));
  }
  return members.map((member) => {
    const told = claimsOf([member]);
    const lent = (file) => member.phase === 'accepted' && !told.has(file) && !covers(member, file);
    return { peer, ...span(member, next), claims: claims.get(member), lent, owned: (file) => answersFor(covers, member, next, file) };
  });
}

/** The paths the accepted attempts among `members` changed or carried. */
function claimsOf(members) {
  const claims = new Set();
  for (const member of members.filter((entry) => entry.phase === 'accepted')) {
    for (const file of [...dispatch.claimedPaths(member), ...(member.completion.carried || [])]) claims.add(file);
  }
  return claims;
}

/** The attempt `head` and the attempts it continues one by one, down to the first that supersedes none or more than one. */
function segment(byId, head) {
  const found = [];
  for (let entry = head; entry && !found.includes(entry); entry = byId.get(entry.previous[0])) {
    found.push(entry);
    if ((entry.previous || []).length !== 1) break;
  }
  return found;
}

/**
 * The histories a dispatch over several completed items joins, kept apart at every join. The
 * trunk is the record's segment: every path it claims and every path the items own (`owned`) are its own.
 * Each record a join superseded heads a branch, its segment, which holds what its attempts claim
 * and what its items own, and runs across its own attempts and every attempt after it up to the
 * record, since a batch's attempt counts for every item it covers. A branch that ends in a join
 * is split there the same way. A peer overlaps at a path only beside the attempts of a history
 * that holds it. Null for one history, which is read whole as before.
 */
function histories(own, owned, covers) {
  const byId = new Map(own.members.map((member) => [member.dispatchId, member]));
  const next = successors(own.members);
  const trunk = segment(byId, own.record);
  const split = trunk[trunk.length - 1];
  if (!split || (split.previous || []).length < 2) return null;
  const along = trunk.map((member) => span(member, next));
  const claimed = claimsOf(trunk);
  const lines = [{ attempts: along, holds: (file) => claimed.has(file) || owned(file) }];
  const joins = [[split, along]];
  while (joins.length > 0) {
    const [join, after] = joins.shift();
    for (const id of join.previous) {
      const branch = segment(byId, byId.get(id));
      const claims = claimsOf(branch);
      const ownedHere = (file) => owned(file) && branch.some((member) => covers(member, file));
      const attempts = [...after, ...branch.map((member) => span(member, next))];
      lines.push({ attempts, holds: (file) => claims.has(file) || ownedHere(file) });
      const end = branch[branch.length - 1];
      if (end && (end.previous || []).length > 1) joins.push([end, attempts]);
    }
  }
  return lines;
}

/**
 * A peer's change must lie inside the ownership of the attempt that made it or of one after it, and
 * outside this item's when it ran beside the item, but where `excused` reads it as a sibling's run
 * after the item or one integrated before the item took the path (run-attribute.cjs). `own` is the
 * item's history. One outside the peer's own ownership joins `strays`, refused once the whole timeline
 * is read, so that refusal names them all.
 */
function checkPeerChange(tree, own, run, file, excused, strays) {
  if (!run.owned(file)) strays.push({ run, file });
  else if (run.overlaps(file) && !excused(run, file)) throw overlapRefusal(tree, own, run, file);
}

/**
 * The item's timeline from its first baseline to `now`, and the runs of its peers on it, each
 * marked `beside` when it ran beside one of the item's own attempts, and able to tell whether its
 * change to a path `overlaps` the item: beside a history of the item that claims the path or owns
 * it by `editable`. `peers` are accepted records, `open` the records still running beside the item.
 */
function layout(tree, own, peers, open, now, editable = []) {
  const first = dispatch.listed(tree, own.before);
  const root = seqOf(first);
  const next = successors(own.members);
  const attempts = own.members.map((member) => span(member, next));
  const [owned, covers] = [lib.owner(editable, tree), covering(tree)];
  const lines = histories(own, owned, covers);
  const overlapping = (run) => (lines
    ? (file) => lines.some((line) => line.holds(file) && ranBesideAt(covers, run, line.attempts, file))
    : (file) => (own.claimed.includes(file) || owned(file)) && ranBesideAt(covers, run, attempts, file));
  const runs = [];
  for (const [records, accepted] of [[peers, true], [open, false]]) {
    for (const peer of records) {
      dispatch.validateDispatch(tree, peer, {}, accepted);
      if (own.ids.has(peer.dispatchId)) continue;
      for (const run of windows(tree, peer, !accepted).filter((entry) => entry.end > root)) {
        const entry = { ...run, beside: ranBeside(run, attempts) };
        runs.push({ ...entry, overlaps: overlapping(entry) });
      }
    }
  }
  const snapshots = new Map([[root, first]]);
  for (const member of [...own.members, ...runs.map((run) => run.member)]) {
    for (const snapshot of [member.beforeSnapshot, member.acceptedSnapshot]) {
      if (snapshot && seqOf(snapshot) > root) snapshots.set(snapshot.seq, dispatch.listed(tree, snapshot));
    }
  }
  return { runs, attempts, timeline: [...[...snapshots.keys()].sort((left, right) => left - right).map((seq) => snapshots.get(seq)), now] };
}

/** Whether a run lay across the stretch between two neighbouring snapshots. */
const across = (run, before, after) => run.start <= before.seq && after.seq <= run.end;

/** Whether one of the item's accepted `attempts` ran across that stretch and lists `file` as changed. */
const changedItself = (attempts, before, after, file) => attempts.some((attempt) => across(attempt, before, after) &&
  attempt.member.phase === 'accepted' && dispatch.claimedPaths(attempt.member).includes(file));

/**
 * The peer runs across the stretch between two neighbouring snapshots that claim `file`, a lent claim after any other, since
 * that other run reported the change. A frozen claim yields to a path the item claims, and a lent one to a path the item
 * changed itself there, by its `attempts`.
 */
function runsAcross(runs, attempts, before, after, file, claimed) {
  const found = runs.filter((entry) => across(entry, before, after) && entry.claims.has(file) && !(claimed && entry.claims.frozen));
  const lent = found.filter((entry) => entry.lent(file));
  if (lent.length === 0) return found;
  return [...found.filter((entry) => !lent.includes(entry)), ...(changedItself(attempts, before, after, file) ? [] : lent)];
}

/**
 * The peer run a change of `file` between two neighbouring snapshots is read as: one that ran
 * across that stretch and claims the path, an overlap that `excused` does not explain before a run
 * beside the item, and that before one after it.
 */
function runAt(runs, attempts, before, after, file, claimed, excused) {
  const found = runsAcross(runs, attempts, before, after, file, claimed);
  return found.find((entry) => entry.overlaps(file) && !excused(entry, file)) || found.find((entry) => entry.beside) || found[0];
}

/**
 * Whether the stretch from `before` to `after` lies between two of the item's own `attempts`: no attempt
 * ran across it and one began after it. One was accepted before it, since the timeline starts with the first.
 */
function betweenAttempts(attempts, before, after) {
  return attempts.every((run) => run.end <= before.seq || after.seq <= run.start) && attempts.some((run) => after.seq <= run.start);
}

/**
 * The paths that nobody's changes since the item's first baseline leave on other bytes, as
 * `{ flagged, between }`. `now` is the tree as verify-item reads it, and `folded` tells whether a
 * fold of the base made a change. `peers` are accepted records, `open` the records still running
 * beside the item, and `excused` the overlaps a sibling's commit explains (run-attribute.cjs). A path
 * of the ledger is skipped.
 *
 * A run of nobody's changes that a peer's run writes back to the bytes it found is no change. One
 * made between two of the item's attempts is no work of the item, so a path the item neither owns
 * nor claims goes to `between`: a dispatch over several items joins an older baseline to its own and
 * then spans such changes, which no later record can claim. `flagged` maps each other path to the
 * stretches that changed it, as `{ from, to, during, ran }` on the tree's sequence, `during` true when
 * one of the item's attempts ran across it and `ran` the dispatch ids of the peers that did.
 */
function unexplainedChanges(tree, own, editable, peers, now, folded, open, excused) {
  const { runs, attempts, timeline } = layout(tree, own, peers, open, now, editable);
  const owned = lib.owner(editable, tree);
  const [flagged, between] = [new Map(), new Set()];
  const strays = [];
  const stretches = new Map();
  // `by` is what the run that takes the path over leaves there.
  const close = (file, by = null) => {
    const stretch = stretches.get(file);
    stretches.delete(file);
    if (!stretch || stretch.found === stretch.left) return;
    const held = stretch.parts.filter((part) => !part.apart && part.found !== part.left && part.found !== by);
    if (held.length > 0) flagged.set(file, [...(flagged.get(file) || []), ...held.flatMap((part) => part.changes)]);
    else if (stretch.parts.some((part) => part.apart)) between.add(file);
  };
  for (let index = 1; index < timeline.length; index += 1) {
    const [before, after] = [timeline[index - 1], timeline[index]];
    for (const file of dispatch.snapshotDelta(before, after, true)) {
      if (lib.inLedger(file)) continue;
      const claimed = own.claimed.includes(file);
      if (!claimed && folded(before, after, file)) {
        close(file);
        continue;
      }
      const run = runAt(runs, attempts, before, after, file, claimed, excused);
      if (run) checkPeerChange(tree, own, run, file, excused, strays);
      if (run || claimed) {
        close(file, run ? dispatch.identity(after, file) : null);
        continue;
      }
      const [found, left] = [before, after].map((snapshot) => dispatch.identity(snapshot, file));
      const stretch = stretches.get(file) || { found, parts: [] };
      const apart = betweenAttempts(attempts, before, after) && !owned(file);
      const last = stretch.parts[stretch.parts.length - 1];
      const part = last && last.apart === apart ? last : { apart, found, changes: [] };
      if (part !== last) stretch.parts.push(part);
      // An open record's accepted attempts are no run of the builder it still waits for.
      const ran = runs.filter((run) => across(run, before, after) && (run.peer.phase === 'accepted' || run.claims.frozen)).map((run) => run.peer.dispatchId);
      part.changes.push({ from: before.seq, to: after.seq, during: attempts.some((run) => across(run, before, after)), ran });
      part.left = stretch.left = left;
      stretches.set(file, stretch);
    }
  }
  if (strays.length > 0) throw strayRefusal(tree, own, strays);
  for (const file of [...stretches.keys()]) close(file);
  return { flagged, between };
}

/** The current records of other lineages than `own`'s with an attempt that ran in a part of the stretch between `from` and `to`. */
function ranDuring(tree, own, from, to) {
  return dispatch.currentRecords(tree).filter((record) => !own.ids.has(record.dispatchId) &&
    windows(tree, record).some((run) => run.start < to && from < run.end));
}

/**
 * The record of the dispatch that stands in the way of the item owning a path, the check
 * verify-item runs once the item claims it: an open one whose frozen ownership covers the path,
 * or one whose change to it lies in a stretch it ran beside the item and that `excused` does not
 * explain, as `{ record, open, run }`, `open` telling the first from the second and `run` naming the
 * attempt that changed it. Null when no dispatch stands in the way. It is a function of the path and its
 * `excused`: the timeline and what changed in each stretch of it are read once, at the first path that needs them,
 * so a caller with many paths asks one reader of them all, while nothing writes a record or the tree.
 */
function besideReader(tree, own, peers, open, now) {
  const holders = open.filter((record) => !own.ids.has(record.dispatchId))
    .map((record) => ({ record, owns: lib.owner(record.assignment.ownership.editable, tree) }));
  let read = null;
  const deltas = [];
  return (file, excused) => {
    const holder = holders.find(({ owns }) => owns(file));
    if (holder) return { record: holder.record, open: true };
    read = read || layout(tree, own, peers, open, now);
    // A run may lie across several stretches that changed the path, and what explains it is one answer.
    const answers = new Map();
    const explained = (run) => {
      if (!answers.has(run)) answers.set(run, excused(run));
      return answers.get(run);
    };
    const { runs, attempts, timeline } = read;
    for (let index = 1; index < timeline.length; index += 1) {
      const [before, after] = [timeline[index - 1], timeline[index]];
      deltas[index] = deltas[index] || new Set(dispatch.snapshotDelta(before, after, true));
      if (!deltas[index].has(file)) continue;
      const run = runsAcross(runs, attempts, before, after, file, true).find((entry) => entry.beside && !explained(entry));
      if (run) return { record: run.peer, open: false, run };
    }
    return null;
  };
}

/** `besideReader` asked of one path. */
const besideAt = (tree, own, file, peers, open, now, excused) => besideReader(tree, own, peers, open, now)(file, excused);

module.exports = {
  besideAt, claimedBeyond, firstShared, ownershipOverlaps, ranDuring, unexplainedChanges,
  besideReader,
  claimsOf,
};
