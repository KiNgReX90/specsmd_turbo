'use strict';

/**
 * Who leads. The lease record names the holder, the term it leads in and the moment the lease
 * ends. Every take starts a new term, one higher, so a term has one leader for all time, and a
 * controller that restarts never goes on in the term it had.
 *
 * `solo` says that the holder journals records its follower does not have. While it stands, only
 * the holder may take the lease again: the other controller would lead without those records.
 *
 * A swap whose answer is lost counts as failed. The record is read again before the next one.
 */

const { Reader, Writer } = require('../bytes');
const { BusError } = require('../drive/bus-error');
const { LEASE_MS, MAX_SKEW_MS, RENEW_MS } = require('../timing');

const FORMAT = 1;

function encodeLease({ term, holder, until, solo }) {
  return new Writer().u8(FORMAT).u32(term).text(holder).u48(until).flag(solo).done();
}

function decodeLease(bytes) {
  if (bytes.length === 0) return null;
  const from = new Reader(bytes);
  if (from.u8() !== FORMAT) throw new Error('the lease record is in another format');
  return from.end({ term: from.u32(), holder: from.text(), until: from.u48(), solo: from.flag() });
}

class Lease {
  constructor({ cell, node, clock }) {
    this.cell = cell;
    this.node = node;
    this.clock = clock;
    /** The record this controller leads by, or null while it does not lead. */
    this.held = null;
    /** Whether the record is known to say `solo`. In doubt it is false: the other controller may lead. */
    this.solo = false;
  }

  /** The record as the cell holds it, or null when there is none or the cell does not answer. */
  read() { return this.attempt(() => decodeLease(this.cell.load())); }

  /** Takes the lease when it is free for this controller. Returns the new term, or null. */
  take() {
    const now = this.clock.now();
    const current = this.read();
    if (current && current.holder !== this.node && (current.solo || now < current.until)) return null;
    const next = { term: (current?.term ?? 0) + 1, holder: this.node, until: now + LEASE_MS, solo: current?.solo ?? false };
    return this.swap(current, next) ? next.term : null;
  }

  /** Renews the lease when that is due, and says whether this controller may act now. */
  keep() {
    if (this.held && this.clock.now() >= this.held.until - LEASE_MS + RENEW_MS) {
      if (!this.swap(this.held, { ...this.held, until: this.clock.now() + LEASE_MS })) this.refresh();
    }
    return this.holds();
  }

  /** Says in the record whether the follower lacks records. Returns whether the record is known to say so now. */
  setSolo(solo) {
    if (!this.holds()) return false;
    this.solo = false;
    return this.swap(this.held, { ...this.held, solo }) || (this.refresh() && this.held.solo === solo);
  }

  holds() { return this.held !== null && this.clock.now() < this.held.until - MAX_SKEW_MS; }

  drop() { this.leadBy(null); }

  /** After a failed swap: goes on with the record of this very term, or drops the lead. Returns whether it leads by a record it read. */
  refresh() {
    const current = this.read();
    if (!current) return false;
    this.leadBy(current.term === this.held.term && current.holder === this.node ? current : null);
    return this.held !== null;
  }

  leadBy(record) {
    this.held = record;
    this.solo = record?.solo ?? false;
  }

  swap(current, next) {
    const done = this.attempt(() => this.cell.swap(current ? encodeLease(current) : Buffer.alloc(0), encodeLease(next)));
    if (done) this.leadBy(next);
    return done === true;
  }

  attempt(action) {
    try {
      return action();
    } catch (error) {
      if (error instanceof BusError) return null;
      throw error;
    }
  }
}

module.exports = { Lease, encodeLease, decodeLease };
