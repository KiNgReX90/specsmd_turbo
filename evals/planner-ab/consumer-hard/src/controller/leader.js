'use strict';

/**
 * What a controller does while it leads, for one term. The order of a tick matters:
 *
 * 1. Keep the lease, or stop leading.
 * 2. Raise the fence. Before the drive holds this term, a pulse of the earlier leader may still
 *    arrive, so no intent is settled and no gate is moved.
 * 3. Settle the runs that ended, hold the ones that go on, and let the rules decide.
 * 4. Sync the journal, ship it, and only then send the pulses of the intents that are committed.
 *
 * A record is committed when both controllers have it on disk, or when this one does and the
 * lease record says `solo`.
 */

const { BusError } = require('../drive/bus-error');
const { SOLO_AFTER_MS } = require('../timing');
const { Commands } = require('./commands');
const { decide } = require('./decide');

class Leader {
  constructor({ term, node, replica, lease, shipper, bus, clock, program, report }) {
    Object.assign(this, { term, replica, lease, shipper, bus, clock, program, report });
    this.commands = new Commands({ term, replica, bus, lease, clock, report });
    /** The record the follower is waited for, and since when. */
    this.awaited = { seq: 0, since: 0 };
    replica.write(term, { type: 'lead', node, at: clock.now() });
    if (replica.state.rules !== program.hash) replica.write(term, { type: 'rules', hash: program.hash, at: clock.now() });
    replica.sync();
  }

  /** Does one round of work. Returns false once this controller leads no more. */
  tick() {
    if (!this.lease.keep()) return false;
    const plant = this.readPlant();
    if (plant && plant.status.fence > this.term) return false;
    if (plant && plant.status.fence < this.term) this.bus.send({ kind: 'fence', term: this.term });
    if (plant && plant.status.fence === this.term) this.work(plant);
    this.replica.sync();
    this.shipper.ship();
    this.watchFollower();
    const committed = this.committed();
    this.commands.release(committed);
    if (committed === this.replica.journal.lastSeq) this.replica.snapshotIfDue();
    return true;
  }

  committed() {
    return this.lease.solo ? this.replica.journal.syncedSeq : this.shipper.acked;
  }

  /** The sensors, or null when the bus does not answer. The next tick reads them again. */
  readPlant() {
    try {
      return { status: this.bus.status(), levels: this.bus.levels() };
    } catch (error) {
      if (error instanceof BusError) return null;
      throw error;
    }
  }

  work({ status, levels }) {
    this.commands.settle(status);
    this.commands.hold(status);
    this.survey(status);
    decide({ program: this.program, replica: this.replica, term: this.term, levels, now: this.clock.now(), report: this.report });
  }

  /** Journals the position of a gate that stands where no run of ours left it: at the first start, or moved by hand. */
  survey(status) {
    for (const { name } of this.program.gates) {
      const known = this.replica.state.gates[name];
      const { position, moving } = status.gates[name];
      if (moving || known?.pending || known?.position === position) continue;
      this.replica.write(this.term, { type: 'survey', gate: name, position, at: this.clock.now() });
      this.report('surveyed', { gate: name, position, before: known?.position ?? null });
    }
  }

  /** Goes on alone when the follower lags too long, and goes back once it has everything. */
  watchFollower() {
    const { journal } = this.replica;
    const now = this.clock.now();
    const { acked } = this.shipper;
    if (acked >= this.awaited.seq) this.awaited = { seq: journal.lastSeq, since: now };
    if (this.lease.held?.solo && acked === journal.lastSeq) {
      if (this.lease.setSolo(false)) this.report('solo', { solo: false });
    } else if (!this.lease.solo && now - this.awaited.since >= SOLO_AFTER_MS) {
      if (this.lease.setSolo(true)) this.report('solo', { solo: true });
    }
  }
}

module.exports = { Leader };
