'use strict';

/**
 * A snapshot holds the state after one record, so a start replays only what came later. It is a
 * shortcut and never the truth: it names the checksum of that record, and one whose record the
 * journal does not hold is passed over, as is one that does not read or is in another version.
 * The newest two are kept.
 */

const { FormatError, Reader, Writer } = require('../bytes');
const { crc32 } = require('../crc32');
const { decodeState, encodeState } = require('./state');

const MAGIC = Buffer.from('QHSN');
const FORMAT = 1;
const KEPT = 2;

const isSnapshot = (name) => /^snapshot-\d{10}\.bin$/.test(name);

function saveSnapshot(disk, state, check) {
  const bytes = new Writer().raw(MAGIC).u8(FORMAT).u32(state.seq).u32(check).blob(encodeState(state)).done();
  disk.replace(`snapshot-${String(state.seq).padStart(10, '0')}.bin`, new Writer().raw(bytes).u32(crc32(bytes)).done());
  for (const old of disk.list().filter(isSnapshot).slice(0, -KEPT)) disk.remove(old);
}

function readSnapshot(bytes) {
  const body = bytes.subarray(0, -4);
  if (bytes.length < 19 || !body.subarray(0, 4).equals(MAGIC) || bytes.readUInt32BE(body.length) !== crc32(body)) return null;
  try {
    const from = new Reader(body, 4);
    if (from.u8() !== FORMAT) return null;
    return from.end({ seq: from.u32(), check: from.u32(), state: decodeState(from.blob()) });
  } catch (error) {
    if (error instanceof FormatError) return null;
    throw error;
  }
}

/** The state in the newest snapshot of this very journal, or null. */
function loadSnapshot(disk, journal) {
  for (const name of disk.list().filter(isSnapshot).reverse()) {
    const snapshot = readSnapshot(disk.read(name));
    if (snapshot && snapshot.seq <= journal.lastSeq && journal.checkAt(snapshot.seq) === snapshot.check) return snapshot.state;
  }
  return null;
}

module.exports = { saveSnapshot, loadSnapshot };
