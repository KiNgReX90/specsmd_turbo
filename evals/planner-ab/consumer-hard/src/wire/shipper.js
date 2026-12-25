'use strict';

/**
 * The leader's end of the line, for one term: it ships its journal to the follower and knows how
 * far the follower has it. Only synced records are shipped. A follower that held a record its
 * leader then lost would make the leader's own record of that number a second truth.
 */

const { MARK_MS, RESEND_MS } = require('../timing');
const { MAX_PAYLOAD } = require('./frames');
const { HIGHEST, LOWEST } = require('./messages');

const MAX_BATCH = 16;
/** The term, the first number and the count before the records of a message. */
const BATCH_BYTES = 9;

class Shipper {
  constructor({ term, replica, clock, send }) {
    this.term = term;
    this.replica = replica;
    this.clock = clock;
    this.send = send;
    /** Whether a follower was welcomed in this term. */
    this.open = false;
    /** The last record the follower has on its disk, as far as it said in this term. */
    this.acked = 0;
    this.shipped = 0;
    this.window = 0;
    this.movedAt = 0;
    this.markedAt = 0;
  }

  receive(message) {
    if (message.type === 'hello') this.greet(message);
    if (message.type === 'ack' && this.open && message.term === this.term) this.acknowledge(message);
  }

  greet({ lowest, highest, seq, term, check, window }) {
    const { journal } = this.replica;
    const version = Math.min(highest, HIGHEST);
    if (version < Math.max(lowest, LOWEST)) {
      this.send({ type: 'refuse', lowest: LOWEST, highest: HIGHEST });
      return;
    }
    if (seq > journal.syncedSeq || journal.checkAt(seq) !== check) {
      const { seq: end, term: endTerm } = journal.endOfTerm(term);
      this.open = false;
      this.send({ type: 'rewind', term: this.term, seq, check, end, endTerm });
      return;
    }
    this.open = true;
    this.acked = Math.max(this.acked, seq);
    this.shipped = this.acked;
    this.window = window;
    this.movedAt = this.clock.now();
    this.send({ type: 'welcome', term: this.term, version, seq });
  }

  acknowledge({ seq, window }) {
    if (seq > this.acked) {
      this.acked = seq;
      this.movedAt = this.clock.now();
    }
    this.shipped = Math.max(this.shipped, seq);
    this.window = window;
  }

  /** Ships what the follower lacks and its window has room for, and a mark when it lacks nothing. */
  ship() {
    if (!this.open) return;
    const now = this.clock.now();
    const { journal } = this.replica;
    if (this.shipped > this.acked && now - this.movedAt >= RESEND_MS) {
      this.shipped = this.acked;
      this.movedAt = now;
    }
    if (this.shipped === this.acked) this.movedAt = now;
    let room = this.window - this.bytesBetween(this.acked, this.shipped);
    for (let records = this.batch(room); records.length > 0; records = this.batch(room)) {
      const first = this.shipped + 1;
      this.shipped += records.length;
      room -= records.reduce((sum, bytes) => sum + bytes.length, 0);
      this.send({ type: 'records', term: this.term, first, records });
    }
    if (this.acked === journal.lastSeq && now - this.markedAt >= MARK_MS) {
      this.markedAt = now;
      this.send({ type: 'mark', term: this.term, seq: this.acked, digest: this.replica.digest() });
    }
  }

  /** The next synced records that fit in one message and in the window. */
  batch(room) {
    const { journal } = this.replica;
    const records = [];
    let size = BATCH_BYTES;
    let left = room;
    for (let seq = this.shipped + 1; seq <= journal.syncedSeq && records.length < MAX_BATCH; seq += 1) {
      const bytes = journal.raw(seq);
      size += bytes.length + 2;
      left -= bytes.length;
      if (left < 0 || size > MAX_PAYLOAD) break;
      records.push(bytes);
    }
    return records;
  }

  bytesBetween(after, upTo) {
    let sum = 0;
    for (let seq = after + 1; seq <= upTo; seq += 1) sum += this.replica.journal.raw(seq).length;
    return sum;
  }
}

module.exports = { Shipper };
