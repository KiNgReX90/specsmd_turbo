'use strict';

/**
 * The bytes of one segment file: its header and the envelope around each record, as
 * docs/journal-format.md lays them down. The checksum of a record continues that of the record
 * before it, so one checksum stands for the whole journal up to there.
 */

const { Reader, Writer } = require('../bytes');
const { crc32 } = require('../crc32');
const { encodeRecord } = require('./records');

const MAGIC = Buffer.from('QHJL');
const FORMAT = 1;
const HEADER_BYTES = 17;
/** Length, type, version and term before a body, the checksum after it. */
const HEAD_BYTES = 10;
const CHECK_BYTES = 4;
const MAX_BODY = 512;

const segmentName = (first) => `journal-${String(first).padStart(10, '0')}.log`;
const isSegment = (name) => /^journal-\d{10}\.log$/.test(name);

function packHeader(first, check) {
  const head = new Writer().raw(MAGIC).u8(FORMAT).u32(first).u32(check).done();
  return new Writer().raw(head).u32(crc32(head)).done();
}

/** The header of a segment, or null when it was never written whole. */
function readHeader(bytes) {
  if (bytes.length < HEADER_BYTES || !bytes.subarray(0, 4).equals(MAGIC)) return null;
  const from = new Reader(bytes, 4);
  const header = { format: from.u8(), first: from.u32(), check: from.u32() };
  return from.u32() === crc32(bytes.subarray(0, HEADER_BYTES - 4)) ? header : null;
}

/** A record in its envelope, chained to `previous`, the checksum of the record before it. */
function packRecord(term, record, previous) {
  const { id, version, body } = encodeRecord(record);
  if (body.length > MAX_BODY) throw new RangeError(`a ${record.type} record of ${body.length} bytes is over ${MAX_BODY}`);
  const bytes = new Writer().u32(body.length).u8(id).u8(version).u32(term).raw(body).done();
  const check = crc32(bytes, previous);
  return { bytes: new Writer().raw(bytes).u32(check).done(), check };
}

/** The envelope at `at`, or null when no whole record chained to `previous` stands there. */
function scanRecord(bytes, at, previous) {
  if (at + HEAD_BYTES + CHECK_BYTES > bytes.length) return null;
  const from = new Reader(bytes, at);
  const length = from.u32();
  if (length > MAX_BODY || at + HEAD_BYTES + length + CHECK_BYTES > bytes.length) return null;
  const envelope = { id: from.u8(), version: from.u8(), term: from.u32(), body: from.take(length) };
  const check = from.u32();
  if (check !== crc32(bytes.subarray(at, from.at - CHECK_BYTES), previous)) return null;
  return { ...envelope, check, size: from.at - at };
}

module.exports = { FORMAT, HEADER_BYTES, segmentName, isSegment, packHeader, readHeader, packRecord, scanRecord };
