'use strict';

/**
 * The append-only journal over its segment files. Sequence numbers start at 1 and have no gaps.
 * Opening it recovers it: the last segment ends at its first record that does not read, because
 * a crash tears only what was not synced yet. Damage anywhere else is no torn tail, and the
 * journal refuses to open with CORRUPT.
 *
 * Nothing removes a record except `cut`, by which a follower drops a tail its leader never had.
 */

const { FormatError } = require('../bytes');
const { decodeRecord } = require('./records');
const { FORMAT, HEADER_BYTES, segmentName, isSegment, packHeader, readHeader, packRecord, scanRecord } = require('./segment');

const SEGMENT_BYTES = 65536;

class Journal {
  constructor(disk, { segmentBytes = SEGMENT_BYTES } = {}) {
    this.disk = disk;
    this.segmentBytes = segmentBytes;
    /** One entry per segment file: its name, first sequence number and size. */
    this.segments = [];
    /** One entry per record, at its sequence number less one. */
    this.index = [];
    this.syncedSeq = 0;
    this.torn = 0;
  }

  static open(disk, options) {
    const journal = new Journal(disk, options);
    const names = disk.list().filter(isSegment);
    names.forEach((name, position) => journal.load(name, position === names.length - 1));
    journal.sync();
    return journal;
  }

  get lastSeq() { return this.index.length; }
  get lastTerm() { return this.termAt(this.lastSeq); }
  get lastCheck() { return this.checkAt(this.lastSeq); }

  termAt(seq) { return seq === 0 ? 0 : this.index[seq - 1].term; }
  /** The checksum of record `seq`, which stands for every record up to it. */
  checkAt(seq) { return seq === 0 ? 0 : this.index[seq - 1].check; }

  /** The last record written in `term` or an earlier one. */
  endOfTerm(term) {
    let seq = this.lastSeq;
    while (seq > 0 && this.termAt(seq) > term) seq -= 1;
    return { seq, term: this.termAt(seq) };
  }

  append(term, record) {
    if (term < this.lastTerm) throw new FormatError('TERM', `term ${term} after term ${this.lastTerm}`);
    const { bytes, check } = packRecord(term, record, this.lastCheck);
    return this.put(bytes, term, check);
  }

  /** Reads the next record as another journal holds it. One that does not chain on, or that this version cannot read, is refused. */
  readNext(bytes) {
    const envelope = scanRecord(bytes, 0, this.lastCheck);
    if (!envelope || envelope.size !== bytes.length) throw new FormatError('CHAIN', `the record does not follow record ${this.lastSeq}`);
    return { seq: this.lastSeq + 1, term: envelope.term, record: decodeRecord(envelope), check: envelope.check };
  }

  sync() {
    if (this.syncedSeq === this.lastSeq && this.torn === 0) return;
    if (this.segments.length > 0) this.disk.sync(this.segments.at(-1).name);
    this.syncedSeq = this.lastSeq;
    this.torn = 0;
  }

  /** The bytes of record `seq` as they stand on the disk. */
  raw(seq) {
    const { name, at, size } = this.index[seq - 1];
    return this.disk.read(name, at, size);
  }

  record(seq) {
    return { seq, term: this.termAt(seq), record: decodeRecord(scanRecord(this.raw(seq), 0, this.checkAt(seq - 1))) };
  }

  /** Drops every record after `seq`, the last segment first, so a crash halfway leaves no hole. */
  cut(seq) {
    while (this.segments.length > 0 && this.segments.at(-1).first > seq) this.disk.remove(this.segments.pop().name);
    if (seq < this.lastSeq && this.segments.length > 0) {
      const last = this.segments.at(-1);
      const end = this.index[seq - 1];
      last.size = end.at + end.size;
      this.disk.truncate(last.name, last.size);
      this.disk.sync(last.name);
    }
    this.index.length = seq;
    this.syncedSeq = Math.min(this.syncedSeq, seq);
  }

  /** Appends the bytes of a record as they are. */
  put(bytes, term, check) {
    let segment = this.segments.at(-1);
    if (!segment || (segment.size > HEADER_BYTES && segment.size + bytes.length > this.segmentBytes)) segment = this.rotate();
    this.disk.append(segment.name, bytes);
    this.index.push({ name: segment.name, at: segment.size, size: bytes.length, term, check });
    segment.size += bytes.length;
    return this.lastSeq;
  }

  /** Starts a segment. The one before it is synced first: only the last segment may be torn. */
  rotate() {
    if (this.segments.length > 0) this.disk.sync(this.segments.at(-1).name);
    this.syncedSeq = this.lastSeq;
    const first = this.lastSeq + 1;
    const segment = { name: segmentName(first), first, size: HEADER_BYTES };
    this.disk.append(segment.name, packHeader(first, this.lastCheck));
    this.segments.push(segment);
    return segment;
  }

  load(name, isLast) {
    const bytes = this.disk.read(name);
    const header = readHeader(bytes);
    if (!header) {
      if (!isLast) throw new FormatError('CORRUPT', `${name} has no readable header`);
      this.disk.remove(name);
      return;
    }
    if (header.format !== FORMAT) throw new FormatError('UNKNOWN_FORMAT', `${name} is in format ${header.format}`);
    if (header.first !== this.lastSeq + 1 || header.check !== this.lastCheck) {
      throw new FormatError('CORRUPT', `${name} does not follow record ${this.lastSeq}`);
    }
    let at = HEADER_BYTES;
    for (let envelope = scanRecord(bytes, at, this.lastCheck); envelope; envelope = scanRecord(bytes, at, this.lastCheck)) {
      this.index.push({ name, at, size: envelope.size, term: envelope.term, check: envelope.check });
      at += envelope.size;
    }
    if (at < bytes.length) {
      if (!isLast) throw new FormatError('CORRUPT', `${name} is damaged at byte ${at}, and it is not the last segment`);
      this.torn = bytes.length - at;
      this.disk.truncate(name, at);
    }
    this.segments.push({ name, first: header.first, size: at });
  }
}

module.exports = { Journal, SEGMENT_BYTES };
