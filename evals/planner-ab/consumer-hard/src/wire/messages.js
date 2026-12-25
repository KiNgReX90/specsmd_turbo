'use strict';

/** What the two controllers say to each other, as docs/wire-protocol.md lays it down. */

const { FormatError, Reader, Writer } = require('../bytes');
const { packFrame } = require('./frames');

/** The protocol versions this controller speaks. */
const LOWEST = 1;
const HIGHEST = 1;

const DIGEST_BYTES = 8;

const MESSAGES = {
  // Follower to leader: the versions I speak, where my synced journal ends and how much I take in. This body never changes.
  hello: {
    id: 1,
    write: (to, { lowest, highest, seq, term, check, window }) => to.u8(lowest).u8(highest).u32(seq).u32(term).u32(check).u16(window),
    read: (from) => ({ lowest: from.u8(), highest: from.u8(), seq: from.u32(), term: from.u32(), check: from.u32(), window: from.u16() }),
  },
  // Leader to follower: we share no version. This body never changes.
  refuse: {
    id: 2,
    write: (to, { lowest, highest }) => to.u8(lowest).u8(highest),
    read: (from) => ({ lowest: from.u8(), highest: from.u8() }),
  },
  // Leader to follower: your journal is a prefix of mine, and records follow in this version.
  welcome: {
    id: 3,
    write: (to, { term, version, seq }) => to.u32(term).u8(version).u32(seq),
    read: (from) => ({ term: from.u32(), version: from.u8(), seq: from.u32() }),
  },
  // Leader to follower: your record `seq` is not mine. My last record of `endTerm` or before is `end`.
  rewind: {
    id: 4,
    write: (to, { term, seq, check, end, endTerm }) => to.u32(term).u32(seq).u32(check).u32(end).u32(endTerm),
    read: (from) => ({ term: from.u32(), seq: from.u32(), check: from.u32(), end: from.u32(), endTerm: from.u32() }),
  },
  // Leader to follower: records as my journal holds them, from `first` on.
  records: {
    id: 5,
    write: (to, { term, first, records }) => records.reduce((all, bytes) => all.blob(bytes), to.u32(term).u32(first).u8(records.length)),
    read: (from) => ({ term: from.u32(), first: from.u32(), records: Array.from({ length: from.u8() }, () => from.blob()) }),
  },
  // Follower to leader: every record up to `seq` is on my disk, and `window` bytes more may be on their way.
  ack: {
    id: 6,
    write: (to, { term, seq, window }) => to.u32(term).u32(seq).u16(window),
    read: (from) => ({ term: from.u32(), seq: from.u32(), window: from.u16() }),
  },
  // Leader to follower: the digest of my state after record `seq`.
  mark: {
    id: 7,
    write: (to, { term, seq, digest }) => to.u32(term).u32(seq).raw(digest),
    read: (from) => ({ term: from.u32(), seq: from.u32(), digest: Buffer.from(from.take(DIGEST_BYTES)) }),
  },
};

const BY_ID = new Map(Object.entries(MESSAGES).map(([type, codec]) => [codec.id, type]));

/** A message as the bytes of its frame. */
function encodeMessage(message) {
  const codec = MESSAGES[message.type];
  return packFrame(codec.id, codec.write(new Writer(), message).done());
}

/** The message in a frame. A type or a body this version does not know is refused. */
function decodeMessage({ type: id, payload }) {
  const type = BY_ID.get(id);
  if (!type) throw new FormatError('UNKNOWN_MESSAGE', `no message type ${id}`);
  const from = new Reader(payload);
  return from.end({ type, ...MESSAGES[type].read(from) });
}

module.exports = { LOWEST, HIGHEST, MESSAGES, encodeMessage, decodeMessage };
