'use strict';

/**
 * One of the two controllers of the basin. It follows until the lease is free for it, leads until
 * it loses the lease, and starts from its own journal every time. The plant's wiring calls `tick`
 * every TICK_MS and hands every chunk of bytes from the line to `receive`.
 *
 * What it is given, so that a test and the simulator can stand in for each:
 *
 * - `node`: its name. `program`: the compiled rules. `clock.now()`: milliseconds.
 * - `disk`: the interface of src/disk/files.js. `cell`: that of src/lease/cell.js.
 * - `bus.send(command)` puts a command on the field bus and says nothing of its fate.
 *   `bus.status()` and `bus.levels()` read the sensors, or throw a BusError.
 * - `line.send(bytes)`: to the other controller, without a promise that it arrives.
 * - `report(event, detail)`: what the operators' log is told.
 */

const { FormatError } = require('../bytes');
const { Lease } = require('../lease/lease');
const { Replica } = require('../state/replica');
const { FrameReader } = require('../wire/frames');
const { decodeMessage, encodeMessage } = require('../wire/messages');
const { Receiver } = require('../wire/receiver');
const { Shipper } = require('../wire/shipper');
const { Leader } = require('./leader');

class Controller {
  constructor({ node, program, disk, clock, cell, bus, line, report = () => {}, options }) {
    Object.assign(this, { node, program, clock, bus, report });
    this.send = (message) => line.send(encodeMessage(message));
    this.replica = new Replica(disk, options);
    this.lease = new Lease({ cell, node, clock });
    this.frames = new FrameReader();
    this.receiver = new Receiver({ replica: this.replica, clock, send: this.send, report });
    this.leader = null;
  }

  tick() {
    if (this.leader) {
      if (this.leader.tick()) return;
      this.stepDown();
    }
    const term = this.receiver.halted ? null : this.lease.take();
    if (term === null) this.follow();
    else this.lead(term);
  }

  receive(chunk) {
    for (const frame of this.frames.push(chunk)) {
      try {
        (this.leader?.shipper ?? this.receiver).receive(decodeMessage(frame));
      } catch (error) {
        if (!(error instanceof FormatError)) throw error;
        this.report('unreadable', { code: error.code, message: error.message });
      }
    }
  }

  lead(term) {
    const { node, replica, lease, bus, clock, program, report, send } = this;
    const shipper = new Shipper({ term, replica, clock, send });
    this.leader = new Leader({ term, node, replica, lease, shipper, bus, clock, program, report });
    report('leads', { term });
  }

  stepDown() {
    this.report('follows', { term: this.leader.term });
    this.leader = null;
    this.lease.drop();
    this.receiver.follow(0);
  }

  follow() {
    const term = this.lease.read()?.term;
    if (term !== undefined && term !== this.receiver.term) this.receiver.follow(term);
    this.receiver.tick();
  }
}

module.exports = { Controller };
