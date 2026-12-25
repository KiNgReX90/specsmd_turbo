'use strict';

/**
 * The follower's end of the line. It says hello until the leader of the current term welcomes
 * it, drops a tail that leader never had, journals what comes and acknowledges a record only
 * once it is synced. It listens to the term in the lease record alone: what an earlier leader
 * still has on the line counts for nothing.
 *
 * It halts, and says why, on what it can never put right by waiting: a record of a type or a
 * version it cannot read, or a state that is not the leader's. A halted follower never leads.
 */

const { FormatError } = require('../bytes');
const { HELLO_MS } = require('../timing');
const { HIGHEST, LOWEST } = require('./messages');

/** The bytes of records the follower takes in between two ticks. */
const INBOX_BYTES = 1024;
/** The records it journals in one tick. */
const DRAIN = 8;

class Receiver {
  constructor({ replica, clock, send, report }) {
    this.replica = replica;
    this.clock = clock;
    this.send = send;
    this.report = report;
    /** Why this follower stopped, or null. */
    this.halted = null;
    this.follow(0);
  }

  /** Starts over for the leader of `term`. */
  follow(term) {
    this.term = term;
    this.open = false;
    this.helloAt = -HELLO_MS;
    this.inbox = [];
    this.inboxBytes = 0;
  }

  receive(message) {
    if (this.halted) return;
    if (message.type === 'refuse') this.report('refused', message);
    if (message.term !== this.term) return;
    if (message.type === 'welcome') this.welcome(message);
    if (message.type === 'rewind') this.rewind(message);
    if (message.type === 'records' && this.open) this.takeIn(message);
    if (message.type === 'mark' && this.open) this.compare(message);
  }

  tick() {
    if (this.halted) return;
    const now = this.clock.now();
    if (!this.open && now - this.helloAt >= HELLO_MS) {
      const { lastSeq, lastTerm, lastCheck } = this.replica.journal;
      this.helloAt = now;
      this.send({ type: 'hello', lowest: LOWEST, highest: HIGHEST, seq: lastSeq, term: lastTerm, check: lastCheck, window: INBOX_BYTES });
    }
    if (this.inbox.length > 0) this.drain();
  }

  welcome({ seq }) {
    if (seq === this.replica.journal.lastSeq) this.open = true;
  }

  /** The answer to a hello whose last record the leader does not have. It counts only while that is still the last record here. */
  rewind({ seq, check, end, endTerm }) {
    const { journal } = this.replica;
    if (this.open || seq !== journal.lastSeq || check !== journal.lastCheck) return;
    const cut = Math.min(end, journal.endOfTerm(endTerm).seq, seq - 1);
    this.report('rewound', { from: seq, to: cut });
    this.replica.cut(cut);
    this.helloAt = -HELLO_MS;
  }

  takeIn({ first, records }) {
    const expected = this.replica.journal.lastSeq + this.inbox.length + 1;
    if (first <= expected) {
      for (const bytes of records.slice(expected - first)) {
        if (this.inboxBytes + bytes.length > INBOX_BYTES) break;
        this.inbox.push(bytes);
        this.inboxBytes += bytes.length;
      }
    }
    if (this.inbox.length === 0) this.acknowledge();
  }

  drain() {
    try {
      for (const bytes of this.inbox.splice(0, DRAIN)) {
        this.inboxBytes -= bytes.length;
        this.replica.accept(bytes);
      }
    } catch (error) {
      if (!(error instanceof FormatError)) throw error;
      this.halt(error.code);
    }
    this.replica.sync();
    this.replica.snapshotIfDue();
    this.acknowledge();
  }

  compare({ seq, digest }) {
    const same = this.inbox.length > 0 || seq !== this.replica.journal.lastSeq || digest.equals(this.replica.digest());
    if (same) this.acknowledge();
    else this.halt('DIVERGED');
  }

  acknowledge() {
    this.send({ type: 'ack', term: this.term, seq: this.replica.journal.syncedSeq, window: INBOX_BYTES });
  }

  halt(reason) {
    this.halted = reason;
    this.report('halted', { reason });
  }
}

module.exports = { INBOX_BYTES, Receiver };
