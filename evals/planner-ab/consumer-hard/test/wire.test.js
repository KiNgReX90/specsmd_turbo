'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { SimDisk } = require('../sim/disk');
const { Random } = require('../sim/random');
const { Replica } = require('../src/state/replica');
const { HELLO_MS, MARK_MS, RESEND_MS } = require('../src/timing');
const { FrameReader, packFrame } = require('../src/wire/frames');
const { MESSAGES, decodeMessage, encodeMessage } = require('../src/wire/messages');
const { INBOX_BYTES, Receiver } = require('../src/wire/receiver');
const { Shipper } = require('../src/wire/shipper');
const { makeClock } = require('./plant');

const EXAMPLES = [
  { type: 'hello', lowest: 1, highest: 1, seq: 7, term: 2, check: 99, window: 1024 },
  { type: 'refuse', lowest: 1, highest: 1 },
  { type: 'welcome', term: 3, version: 1, seq: 7 },
  { type: 'rewind', term: 3, seq: 7, check: 99, end: 5, endTerm: 1 },
  { type: 'records', term: 3, first: 8, records: [Buffer.from('one'), Buffer.from('two')] },
  { type: 'ack', term: 3, seq: 9, window: 1024 },
  { type: 'mark', term: 3, seq: 9, digest: Buffer.from('12345678') },
];

/** Journals `count` latch records in `term`. */
function write(replica, term, count, name = 'surge') {
  for (let left = count; left > 0; left -= 1) replica.write(term, { type: 'latch', name, on: replica.state.seq % 2 === 0, at: replica.state.seq });
  replica.sync();
}

/** Both ends of a line that a test empties by hand, so that it can lose what it likes. */
function pair({ term = 5 } = {}) {
  const clock = makeClock();
  const [mine, theirs] = [new Replica(new SimDisk()), new Replica(new SimDisk())];
  const events = [];
  const toFollower = [];
  const toLeader = [];
  const shipper = new Shipper({ term, replica: mine, clock, send: (message) => toFollower.push(message) });
  const report = (event, detail) => events.push({ event, ...detail });
  const receiver = new Receiver({ replica: theirs, clock, send: (message) => toLeader.push(message), report });
  receiver.follow(term);
  const carry = () => {
    for (const message of toLeader.splice(0)) shipper.receive(message);
    for (const message of toFollower.splice(0)) receiver.receive(message);
  };
  const round = (ms = 500) => {
    clock.time += ms;
    receiver.tick();
    carry();
    shipper.ship();
    carry();
  };
  return { clock, mine, theirs, events, toFollower, toLeader, shipper, receiver, round };
}

function sameJournal({ mine, theirs }) {
  assert.equal(theirs.journal.lastSeq, mine.journal.lastSeq);
  assert.equal(theirs.journal.lastCheck, mine.journal.lastCheck);
}

test('every message reads back as it was written', () => {
  assert.deepEqual(EXAMPLES.map(({ type }) => type), Object.keys(MESSAGES));
  for (const message of EXAMPLES) assert.deepEqual(decodeMessage(new FrameReader().push(encodeMessage(message))[0]), message);
  assert.throws(() => decodeMessage({ type: 99, payload: Buffer.alloc(0) }), { code: 'UNKNOWN_MESSAGE' });
  assert.throws(() => decodeMessage({ type: 6, payload: Buffer.alloc(11) }), { code: 'LONG' });
});

test('the bytes of a hello are those of the protocol document', () => {
  assert.equal(encodeMessage(EXAMPLES[0]).toString('hex'), 'a55a01001001010000000700000002000000630400ac0eb653');
});

test('frames are found in chunks of any size, between noise and after a damaged one', () => {
  const frame = packFrame(6, Buffer.from('payload with \xa5\x5a in it', 'latin1'));
  const damaged = Buffer.from(frame);
  damaged[9] ^= 4;
  const stream = Buffer.concat([Buffer.from([0xa5, 1, 2]), frame, damaged, frame, frame.subarray(0, 11), frame, Buffer.from([0xa5]), frame]);
  for (const size of [1, 2, 7, 1000]) {
    const reader = new FrameReader();
    let found = 0;
    for (let at = 0; at < stream.length; at += size) found += reader.push(stream.subarray(at, at + size)).length;
    assert.equal(found, 4, `in chunks of ${size}`);
  }
});

test('a frame whose length is damaged does not hold up the ones behind it for long', () => {
  const long = packFrame(6, Buffer.alloc(4));
  long[3] = 0xff;
  assert.equal(new FrameReader().push(Buffer.concat([long, packFrame(6, Buffer.alloc(4))])).length, 1);
});

test('a follower gets the whole journal in the order it was written', () => {
  const line = pair();
  write(line.mine, 1, 60);
  for (let at = 0; at < 15; at += 1) line.round();
  sameJournal(line);
  assert.equal(line.shipper.acked, 60);
  assert.deepEqual(line.theirs.digest(), line.mine.digest());
});

test('nothing is shipped before it is synced, and nothing acknowledged before it is synced there', () => {
  const line = pair();
  line.round();
  line.toLeader.length = 0;
  line.mine.write(5, { type: 'latch', name: 'surge', on: true, at: 1 });
  line.shipper.ship();
  assert.equal(line.toFollower.some(({ type }) => type === 'records'), false);
  line.mine.sync();
  line.shipper.ship();
  line.receiver.receive(line.toFollower.find(({ type }) => type === 'records'));
  assert.equal(line.toLeader.length, 0);
  const { journal } = line.theirs;
  line.receiver.send = ({ seq }) => assert.deepEqual([seq, journal.syncedSeq], [1, 1]);
  line.receiver.tick();
  assert.equal(journal.syncedSeq, 1);
});

test('the bytes on their way stay within the window, and what comes over it is dropped', () => {
  const line = pair();
  write(line.mine, 1, 80);
  line.receiver.tick();
  line.shipper.receive(line.toLeader.pop());
  line.shipper.ship();
  const sent = line.toFollower.filter(({ type }) => type === 'records').flatMap(({ records }) => records);
  const size = sent.reduce((sum, bytes) => sum + bytes.length, 0);
  assert.ok(size <= INBOX_BYTES && size > INBOX_BYTES - 50, `${size} bytes`);
  line.shipper.ship();
  assert.equal(line.toFollower.filter(({ type }) => type === 'records').flatMap(({ records }) => records).length, sent.length);
  line.receiver.receive({ type: 'welcome', term: 5, seq: 0 });
  line.receiver.receive({ type: 'records', term: 5, first: 1, records: Array.from({ length: 80 }, (_, index) => line.mine.journal.raw(index + 1)) });
  assert.equal(line.receiver.inbox.length, sent.length);
});

test('a lost message costs time and nothing else', () => {
  const random = new Random(3);
  const line = pair();
  write(line.mine, 1, 30);
  for (const queue of [line.toFollower, line.toLeader]) {
    const push = queue.push.bind(queue);
    queue.push = (message) => (random.chance(0.4) ? 0 : push(message));
  }
  for (let at = 0; at < 120; at += 1) line.round(RESEND_MS / 2);
  sameJournal(line);
});

test('a follower drops the tail its leader never had, term by term', () => {
  const line = pair();
  write(line.mine, 1, 4);
  write(line.theirs, 1, 3);
  write(line.theirs, 2, 5, 'full');
  write(line.mine, 3, 2);
  for (let at = 0; at < 8; at += 1) line.round();
  sameJournal(line);
  assert.deepEqual(line.events, [{ event: 'rewound', from: 8, to: 3 }]);
});

test('an answer to an older hello rewinds nothing', () => {
  const line = pair();
  write(line.mine, 1, 4);
  write(line.theirs, 1, 6);
  line.receiver.tick();
  line.shipper.receive(line.toLeader.pop());
  const rewind = line.toFollower.pop();
  write(line.theirs, 1, 2);
  line.receiver.receive(rewind);
  assert.equal(line.theirs.journal.lastSeq, 8);
  const { lastSeq: seq, lastCheck: check } = line.theirs.journal;
  line.receiver.receive({ ...rewind, term: 4, seq, check });
  assert.equal(line.theirs.journal.lastSeq, 8, 'a leader of another term is not listened to');
  line.receiver.receive({ ...rewind, seq, check });
  assert.equal(line.theirs.journal.lastSeq, 4);
});

test('an acknowledgement for the leader of another term commits nothing', () => {
  const line = pair();
  write(line.mine, 1, 4);
  line.round();
  line.shipper.receive({ type: 'ack', term: 4, seq: 4, window: 1024 });
  assert.equal(line.shipper.acked, 0);
  line.shipper.receive({ type: 'ack', term: 5, seq: 4, window: 1024 });
  assert.equal(line.shipper.acked, 4);
});

test('controllers without a version in common stay apart', () => {
  const line = pair();
  line.shipper.receive({ ...EXAMPLES[0], lowest: 2, highest: 3 });
  assert.deepEqual(line.toFollower, [{ type: 'refuse', lowest: 1, highest: 1 }]);
  assert.equal(line.shipper.open, false);
  line.receiver.receive(line.toFollower[0]);
  assert.equal(line.events[0].event, 'refused');
});

test('a follower halts on a record it cannot read, and journals nothing of it', () => {
  const line = pair();
  write(line.mine, 1, 2);
  for (let at = 0; at < 3; at += 1) line.round();
  const { crc32 } = require('../src/crc32');
  const strange = Buffer.from('00000001630100000005ff', 'hex');
  const check = Buffer.alloc(4);
  check.writeUInt32BE(crc32(strange, line.theirs.journal.lastCheck));
  line.receiver.receive({ type: 'records', term: 5, first: 3, records: [Buffer.concat([strange, check])] });
  line.receiver.tick();
  assert.equal(line.receiver.halted, 'UNKNOWN_RECORD');
  assert.equal(line.theirs.journal.lastSeq, 2);
});

test('a follower whose state is not the leader\'s halts at the next mark', () => {
  const line = pair();
  write(line.mine, 1, 2);
  for (let at = 0; at < 3; at += 1) line.round();
  line.theirs.state = { ...line.theirs.state, latches: { surge: true } };
  line.round(MARK_MS);
  assert.deepEqual(line.events, [{ event: 'halted', reason: 'DIVERGED' }]);
  line.toLeader.length = 0;
  line.round(HELLO_MS);
  assert.equal(line.toLeader.length, 0);
});
