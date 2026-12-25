'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { SimDisk } = require('../sim/disk');
const { Replica, replay } = require('../src/state/replica');
const { apply, decodeState, emptyState, encodeState } = require('../src/state/state');

const RULES_HASH = 'cd'.repeat(32);

/** Folds records of term 1 from an empty state. */
const fold = (...records) => records.reduce((state, record) => apply(state, { seq: state.seq + 1, term: 1, record }), emptyState());

const SURVEY = { type: 'survey', gate: 'sluice', position: 0, at: 10 };
const INTENT = { type: 'intent', gate: 'sluice', direction: 'open', from: 0, to: 4, at: 20 };
const outcome = (result, position) => ({ type: 'outcome', gate: 'sluice', intent: 2, result, position, at: 30 });

/** Writes `count` latch records to a replica. */
function filled(count, options) {
  const disk = new SimDisk();
  const replica = new Replica(disk, options);
  for (let at = 1; at <= count; at += 1) {
    replica.write(1, { type: 'latch', name: `latch_${at % 5}`, on: at % 2 === 0, at });
    replica.sync();
    replica.snapshotIfDue();
  }
  return { disk, replica };
}

test('an intent stays open until its outcome says where the gate stands', () => {
  const open = fold(SURVEY, INTENT);
  assert.deepEqual(open.gates.sluice.pending, { seq: 2, term: 1, direction: 'open', from: 0, to: 4, at: 20 });
  const { sluice } = apply(open, { seq: 3, term: 1, record: outcome('short', 3) }).gates;
  assert.deepEqual(sluice, { position: 3, stoppedAt: 30, runs: 1, pending: null });
});

test('a run that never began leaves the rest of the motor as it was', () => {
  const { sluice } = fold(SURVEY, INTENT, outcome('not-run', 0)).gates;
  assert.deepEqual(sluice, { position: 0, stoppedAt: 10, runs: 0, pending: null });
});

test('a record that cannot follow is refused', () => {
  assert.throws(() => fold(INTENT), { code: 'STATE' });
  assert.throws(() => fold(SURVEY, INTENT, INTENT), { code: 'STATE' });
  assert.throws(() => fold(SURVEY, outcome('done', 4)), { code: 'STATE' });
  assert.throws(() => fold(SURVEY, INTENT, SURVEY), { code: 'STATE' });
  assert.throws(() => apply(emptyState(), { seq: 2, term: 1, record: SURVEY }), { code: 'STATE' });
});

test('other rules clear the latches, which belong to the rules before', () => {
  const state = fold({ type: 'latch', name: 'surge', on: true, at: 1 }, { type: 'rules', hash: RULES_HASH, at: 2 });
  assert.deepEqual([state.latches, state.rules], [{}, RULES_HASH]);
});

test('equal states have equal bytes, whatever order they came about in, and read back', () => {
  const one = fold(SURVEY, { ...SURVEY, gate: 'flush' }, { type: 'latch', name: 'b', on: true, at: 1 }, { type: 'latch', name: 'a', on: false, at: 1 });
  const other = fold({ ...SURVEY, gate: 'flush' }, SURVEY, { type: 'latch', name: 'a', on: false, at: 1 }, { type: 'latch', name: 'b', on: true, at: 1 });
  assert.deepEqual(encodeState(one), encodeState(other));
  const open = fold(SURVEY, INTENT, { type: 'lead', node: 'south', at: 3 });
  assert.deepEqual(decodeState(encodeState(open)), open);
});

test('a start from a snapshot gives the bytes of a full replay, and reads less', () => {
  const { disk, replica } = filled(50, { snapshotEvery: 20 });
  assert.deepEqual(disk.list().filter((name) => name.startsWith('snapshot')), ['snapshot-0000000020.bin', 'snapshot-0000000040.bin']);
  const again = new Replica(disk);
  assert.equal(again.snapshotSeq, 40);
  assert.deepEqual(encodeState(again.state), encodeState(replica.state));
  assert.deepEqual(encodeState(replay(again.journal)), encodeState(replica.state));
});

test('a snapshot that is damaged, of another version or of a record that was cut is passed over', () => {
  const { disk, replica } = filled(50, { snapshotEvery: 20 });
  const newest = 'snapshot-0000000040.bin';
  const bytes = disk.read(newest);
  bytes[20] ^= 1;
  disk.replace(newest, bytes);
  const again = new Replica(disk);
  assert.equal(again.snapshotSeq, 20);
  assert.deepEqual(encodeState(again.state), encodeState(replica.state));
  again.cut(19);
  assert.deepEqual([again.snapshotSeq, again.state.seq], [0, 19]);
  again.write(2, { type: 'lead', node: 'north', at: 1 });
  again.sync();
  assert.equal(new Replica(disk).state.leader, 'north');
});

test('a replica takes over a record only when it reads and folds', () => {
  const { replica: leader } = filled(3);
  const { replica: follower } = filled(2);
  leader.write(1, SURVEY);
  assert.throws(() => follower.accept(leader.journal.raw(4)), { code: 'CHAIN' });
  follower.accept(leader.journal.raw(3));
  follower.accept(leader.journal.raw(4));
  assert.deepEqual(follower.digest(), leader.digest());
});
