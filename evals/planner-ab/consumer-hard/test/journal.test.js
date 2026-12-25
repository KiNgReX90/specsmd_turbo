'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { SimDisk } = require('../sim/disk');
const { FileDisk } = require('../src/disk/files');
const { Journal } = require('../src/journal/journal');
const { TYPES, decodeRecord, encodeRecord } = require('../src/journal/records');
const { HEADER_BYTES, packRecord } = require('../src/journal/segment');

const latch = (at) => ({ type: 'latch', name: 'surge', on: at % 2 === 0, at });
const FIRST = 'journal-0000000001.log';

function filled(count, options, disk = new SimDisk()) {
  const journal = Journal.open(disk, options);
  for (let at = 1; at <= count; at += 1) journal.append(1, latch(at));
  journal.sync();
  return { disk, journal };
}

/** Puts `change` of the bytes of a file in their place. */
function rewrite(disk, name, change) {
  disk.replace(name, change(disk.read(name)));
}

const EXAMPLES = [
  { type: 'lead', node: 'north', at: 5 },
  { type: 'rules', hash: 'ab'.repeat(32), at: 5 },
  { type: 'survey', gate: 'sluice', position: 3, at: 5 },
  { type: 'latch', name: 'surge', on: true, at: 5 },
  { type: 'intent', gate: 'sluice', direction: 'open', from: 0, to: 4, at: 5 },
  { type: 'outcome', gate: 'sluice', intent: 12, result: 'short', position: 2, at: 5 },
];

test('every record type reads back as it was written', () => {
  assert.deepEqual(EXAMPLES.map(({ type }) => type), Object.keys(TYPES));
  for (const record of EXAMPLES) assert.deepEqual(decodeRecord(encodeRecord(record)), record);
});

test('a record type or version nobody knows is refused, never skipped', () => {
  const known = encodeRecord(EXAMPLES[0]);
  assert.throws(() => decodeRecord({ ...known, id: 99 }), { code: 'UNKNOWN_RECORD' });
  assert.throws(() => decodeRecord({ ...known, version: 9 }), { code: 'UNKNOWN_RECORD' });
});

test('the bytes of a segment are those of the format document', () => {
  const { disk } = filled(1);
  assert.equal(disk.read(FIRST).toString('hex'), [
    '51484a4c', '01', '00000001', '00000000', '777df2ce',
    '0000000d', '04', '01', '00000001', '057375726765', '00', '000000000001', 'bbf841bb',
  ].join(''));
});

test('a journal opens with the records it was closed with, over many segments', () => {
  const { disk, journal } = filled(40, { segmentBytes: 200 });
  assert.ok(disk.list().length > 5);
  const again = Journal.open(disk, { segmentBytes: 200 });
  assert.equal(again.lastSeq, 40);
  assert.equal(again.lastCheck, journal.lastCheck);
  assert.deepEqual(again.record(23), { seq: 23, term: 1, record: latch(23) });
  again.append(2, latch(41));
  assert.deepEqual([again.lastSeq, again.lastTerm], [41, 2]);
  assert.throws(() => again.append(1, latch(42)), { code: 'TERM' });
});

test('a torn tail is cut off at every byte it can be torn at', () => {
  const { disk, journal } = filled(3);
  const whole = disk.read(FIRST);
  const last = journal.raw(3).length;
  for (let lost = 1; lost <= last; lost += 1) {
    for (const zeros of [0, lost]) {
      const torn = new SimDisk();
      torn.replace(FIRST, Buffer.concat([whole.subarray(0, whole.length - lost), Buffer.alloc(zeros)]));
      const opened = Journal.open(torn);
      assert.equal(opened.lastSeq, 2, `${lost} bytes lost, ${zeros} zeros`);
      opened.append(1, latch(9));
      opened.sync();
      assert.deepEqual(Journal.open(torn).record(3).record, latch(9));
    }
  }
});

test('a last segment without a whole header is removed', () => {
  const { disk } = filled(3);
  disk.append('journal-0000000004.log', Buffer.from('QHJ'));
  assert.equal(Journal.open(disk).lastSeq, 3);
  assert.deepEqual(disk.list(), [FIRST]);
});

test('a segment is safe on the disk before the next one starts', () => {
  const disk = new SimDisk();
  const journal = Journal.open(disk, { segmentBytes: 200 });
  while (disk.list().length < 2) journal.append(1, latch(journal.lastSeq + 1));
  const safe = Journal.open(disk.safeCopy());
  assert.equal(safe.lastSeq, journal.lastSeq - 1);
});

test('damage before the last segment is no torn tail, and the journal does not open', () => {
  const { disk } = filled(40, { segmentBytes: 200 });
  const [, second] = disk.list();
  rewrite(disk, second, (bytes) => bytes.subarray(0, -1));
  assert.throws(() => Journal.open(disk), { code: 'CORRUPT' });
  disk.remove(second);
  assert.throws(() => Journal.open(disk), { code: 'CORRUPT' });
});

test('a record that does not follow the last one here is refused', () => {
  const { journal } = filled(3);
  const { journal: follower } = filled(1);
  assert.throws(() => follower.readNext(journal.raw(3)), { code: 'CHAIN' });
  assert.equal(follower.readNext(journal.raw(2)).seq, 2);
  const other = packRecord(1, latch(2), 12345);
  assert.throws(() => follower.readNext(other.bytes), { code: 'CHAIN' });
});

test('a cut drops the tail for good, also over segments and back to nothing', () => {
  for (const seq of [39, 23, 1, 0]) {
    const { disk, journal } = filled(40, { segmentBytes: 200 });
    const check = journal.checkAt(seq);
    journal.cut(seq);
    assert.deepEqual([journal.lastSeq, journal.lastCheck], [seq, check]);
    journal.append(3, latch(77));
    journal.sync();
    const again = Journal.open(disk, { segmentBytes: 200 });
    assert.deepEqual([again.lastSeq, again.record(seq + 1).record.at], [seq + 1, 77]);
  }
});

test('the last record of a term is found also when the term wrote none', () => {
  const { journal } = filled(3);
  journal.append(4, latch(4));
  assert.deepEqual([0, 1, 3, 4, 9].map((term) => journal.endOfTerm(term).seq), [0, 3, 3, 4, 4]);
});

test('a real folder keeps a journal as the simulated disk does', () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'quillhaven-journal-'));
  try {
    const disk = new FileDisk(folder);
    filled(40, { segmentBytes: 200 }, disk).journal.cut(30);
    disk.replace('snapshot-0000000030.bin', Buffer.from('state'));
    const again = new FileDisk(folder);
    assert.deepEqual(again.list(), [...filled(30, { segmentBytes: 200 }).disk.list(), 'snapshot-0000000030.bin']);
    assert.equal(Journal.open(again, { segmentBytes: 200 }).lastCheck, filled(30, { segmentBytes: 200 }).journal.lastCheck);
    assert.equal(again.read(FIRST, 0, HEADER_BYTES).subarray(0, 4).toString(), 'QHJL');
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});
