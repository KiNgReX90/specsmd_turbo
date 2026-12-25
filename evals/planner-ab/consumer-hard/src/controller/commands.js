'use strict';

/**
 * Runs of a motor. A pulse is not idempotent: the drive moves the gate for every one it gets. So
 * a run is an intent in the journal first, then at most one pulse, then an outcome read from the
 * position sensor. A pulse whose fate is unknown is never sent again, only settled.
 *
 * An intent is settled once no pulse for it can still arrive. For one of an earlier term the
 * raised fence sees to that, for one of this term the moment after which the drive refuses it.
 */

const { MAX_SKEW_MS, PULSE_TTL_MS } = require('../timing');

class Commands {
  constructor({ term, replica, bus, lease, clock, report }) {
    Object.assign(this, { term, replica, bus, lease, clock, report });
    /** The intents of this term whose pulse went out, by number, with the moment the drive refuses it after. */
    this.sent = new Map();
  }

  /** The gates with an open intent. */
  open() {
    return Object.entries(this.replica.state.gates).filter(([, { pending }]) => pending).map(([gate, { pending }]) => ({ gate, ...pending }));
  }

  /** Journals the outcome of every open intent whose run is over for certain. */
  settle(status) {
    const now = this.clock.now();
    for (const { gate, seq, term, from, to } of this.open()) {
      const { position, moving } = status.gates[gate];
      if (moving || !this.isOver({ seq, term, arrived: position === to }, now)) continue;
      const result = position === to ? 'done' : position === from ? 'not-run' : 'short';
      this.replica.write(this.term, { type: 'outcome', gate, intent: seq, result, position, at: now });
      this.sent.delete(seq);
      this.report('settled', { gate, intent: seq, result, inherited: term !== this.term });
    }
  }

  /** The fence is raised to this term before settle is called, so an earlier term's pulse is refused by now. */
  isOver({ seq, term, arrived }, now) {
    if (term !== this.term) return true;
    if (!this.sent.has(seq)) return false;
    return arrived || now > this.sent.get(seq) + MAX_SKEW_MS;
  }

  /** Keeps the motors of this term running. */
  hold(status) {
    for (const { gate, seq } of this.open()) {
      if (this.sent.has(seq) && status.gates[gate].moving) this.bus.send({ kind: 'hold', term: this.term, gate });
    }
  }

  /** Sends the pulse of every intent that is committed and was not sent yet. */
  release(committed) {
    for (const { gate, seq, term, direction, from, to } of this.open()) {
      if (term !== this.term || seq > committed || this.sent.has(seq) || !this.lease.holds()) continue;
      const before = this.clock.now() + PULSE_TTL_MS;
      this.sent.set(seq, before);
      this.bus.send({ kind: 'pulse', term, gate, direction, notches: Math.abs(to - from), before, tag: `${term}.${seq}` });
    }
  }
}

module.exports = { Commands };
