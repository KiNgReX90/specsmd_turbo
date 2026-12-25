'use strict';

/**
 * One simulated basin: both controllers on their own disks and clocks, the line between them, the
 * field bus, the drive and the water, all moved by one queue of events under one seed. Faults are
 * drawn from that seed as well: a power cut at any write or between two, a controller that stalls, a command or
 * an answer the bus loses, bytes the line drops or damages. A run ends with a calm stretch, in
 * which everything has to come right again.
 */

const { Controller } = require('../src/controller/controller');
const { Drive } = require('../src/drive/drive');
const { BusError } = require('../src/drive/bus-error');
const { LeaseCell } = require('../src/lease/cell');
const { MAX_SKEW_MS, TICK_MS } = require('../src/timing');
const { SimDisk } = require('./disk');
const { Harbour } = require('./harbour');
const { Invariants } = require('./invariants');
const { Random } = require('./random');

class PowerCut extends Error {}

const NODES = ['north', 'south'];
const CALM_MS = 90000;
const CHECK_MS = 20000;
/** What the clocks of the plant say when a run begins. */
const EPOCH = 1000000;
/** Small, so that a run rotates segments and takes snapshots. */
const OPTIONS = { segmentBytes: 1500, snapshotEvery: 24 };

/** How often each fault strikes. */
const FAULTS = {
  storm: { cut: 0.002, stall: 0.001, busLoss: 0.03, busSlow: 0.3, busSilence: 0.02, lineLoss: 0.05, lineDamage: 0.02, lineDown: 0.0006 },
  calm: { cut: 0, stall: 0, busLoss: 0, busSlow: 0, busSilence: 0, lineLoss: 0, lineDamage: 0, lineDown: 0 },
};
/** Just after an intent or a pulse the power is cut this many times as often: a cut in the quiet hours proves little. */
const TENDER = { ms: 2000, times: 15 };

class World {
  /** `cutAt` cuts the power once, at that write point, and draws no other fault. The run then ends one calm stretch later. */
  constructor({ seed, program, minutes, cutAt = null, trace = null }) {
    this.random = new Random(seed);
    this.program = program;
    this.end = minutes * 60000;
    this.cutAt = cutAt;
    this.faults = cutAt === null ? FAULTS.storm : FAULTS.calm;
    this.trace = trace;
    this.time = 0;
    this.points = 0;
    this.tenderAt = -Infinity;
    this.queue = [];
    this.counts = {};
    this.clock = { now: () => EPOCH + this.time };
    const gates = Object.fromEntries(program.gates.map(({ name, travel }) => [name, { travel, position: name === 'storm_gate' ? travel : 0 }]));
    this.drive = new Drive({ clock: this.clock, gates, watch: (event) => this.watch(event) });
    this.cell = new LeaseCell();
    this.harbour = new Harbour({ random: this.random, drive: this.drive });
    this.nodes = NODES.map((name) => this.makeNode(name));
    this.invariants = new Invariants(this);
  }

  makeNode(name) {
    const skew = this.random.between(-MAX_SKEW_MS / 2, MAX_SKEW_MS / 2);
    const node = { name, controller: null, lineAt: 0, lineDownUntil: 0, stalledUntil: 0 };
    node.clock = { now: () => this.clock.now() + skew };
    node.disk = new SimDisk(() => this.point());
    return node;
  }

  run() {
    for (const node of this.nodes) this.after(this.random.between(0, TICK_MS), () => this.start(node));
    this.every(1000, () => this.harbour.step(this.time));
    this.every(CHECK_MS, () => this.invariants.replay());
    this.after(this.end - CALM_MS, () => { this.faults = FAULTS.calm; });
    while (this.queue.length > 0 && this.queue[0].at <= this.end) {
      const { at, action } = this.queue.shift();
      this.time = at;
      action();
      this.invariants.step();
    }
    this.invariants.finish();
    return this;
  }

  after(delay, action) {
    const at = this.time + delay;
    let place = this.queue.length;
    while (place > 0 && this.queue[place - 1].at > at) place -= 1;
    this.queue.splice(place, 0, { at, action });
  }

  every(period, action) {
    this.after(period, () => {
      action();
      this.every(period, action);
    });
  }

  /** A write point: every write of a controller to a disk, the lease cell or the bus passes here first. */
  point() {
    this.points += 1;
    if (this.points === this.cutAt) throw new PowerCut();
    this.strike();
  }

  strike() {
    const times = this.time - this.tenderAt < TENDER.ms ? TENDER.times : 1;
    if (this.random.chance(this.faults.cut * times)) throw new PowerCut();
  }

  /** Runs a step of a controller, and takes the controller down when the power is cut in it. */
  guard(node, action) {
    try {
      action();
    } catch (error) {
      if (!(error instanceof PowerCut)) throw error;
      node.controller = null;
      if (this.cutAt !== null) this.end = this.time + CALM_MS;
      this.count('cut');
      if (node.disk.crash(this.random) > 0) this.count('torn');
      this.log(node, 'cut', {});
      const longest = this.random.chance(0.5) ? 800 : this.random.chance(0.5) ? 4000 : 40000;
      this.after(this.random.between(100, longest), () => this.start(node));
    }
  }

  start(node) {
    this.guard(node, () => {
      const { name, disk, clock } = node;
      const report = (event, detail) => this.hear(node, event, detail);
      node.controller = new Controller({
        node: name, program: this.program, disk, clock, cell: this.cellFor(), bus: this.busFor(), line: this.lineFor(node), report, options: OPTIONS,
      });
      this.tick(node, node.controller);
    });
  }

  tick(node, controller) {
    if (node.controller !== controller) return;
    if (this.random.chance(this.faults.stall)) {
      this.count('stall');
      node.stalledUntil = this.time + this.random.between(1000, 15000);
    }
    if (this.time >= node.stalledUntil) {
      this.guard(node, () => {
        this.strike();
        controller.tick();
      });
    }
    this.after(TICK_MS + this.random.between(-20, 20), () => this.tick(node, controller));
  }

  cellFor() {
    return {
      load: () => {
        this.listen();
        return this.cell.load();
      },
      swap: (expected, next) => {
        this.point();
        this.listen();
        const done = this.cell.swap(expected, next);
        this.listen();
        return done;
      },
    };
  }

  /** The bus does not answer, now and then. */
  listen() {
    if (this.random.chance(this.faults.busSilence)) throw new BusError();
  }

  busFor() {
    return {
      send: (command) => {
        this.point();
        if (command.kind === 'pulse') this.tenderAt = this.time;
        if (this.random.chance(this.faults.busLoss)) return;
        const slow = this.random.chance(this.faults.busSlow);
        this.after(slow ? this.random.between(500, 4500) : this.random.between(5, 120), () => this.drive.accept(command));
      },
      status: () => {
        this.listen();
        return this.drive.status();
      },
      levels: () => this.harbour.levels(),
    };
  }

  /** The line keeps its order, and loses or damages whole chunks. */
  lineFor(node) {
    const other = this.nodes.find((candidate) => candidate !== node);
    return {
      send: (bytes) => {
        if (this.random.chance(this.faults.lineDown)) node.lineDownUntil = this.time + this.random.between(5000, 40000);
        if (this.time < node.lineDownUntil || this.random.chance(this.faults.lineLoss)) return;
        const chunk = Buffer.from(bytes);
        if (this.random.chance(this.faults.lineDamage)) chunk[this.random.between(0, chunk.length - 1)] ^= 1 << this.random.between(0, 7);
        node.lineAt = Math.max(node.lineAt, this.time + this.random.between(10, 200));
        this.after(node.lineAt - this.time, () => this.deliver(other, chunk));
      },
    };
  }

  deliver(node, chunk) {
    const { controller } = node;
    if (!controller) return;
    if (this.time < node.stalledUntil) this.after(node.stalledUntil - this.time, () => this.deliver(node, chunk));
    else this.guard(node, () => controller.receive(chunk));
  }

  hear(node, event, detail) {
    this.count(event === 'settled' ? `settled ${detail.result}` : event);
    if (event === 'intent') this.tenderAt = this.time;
    this.log(node, event, detail);
    this.invariants.hear(event, detail);
  }

  watch(event) {
    if (event.event === 'refused') this.count(`refused ${event.command.kind} ${event.refusal}`);
    this.log({ name: 'drive' }, event.event, event);
    this.invariants?.watch(event);
  }

  count(name) { this.counts[name] = (this.counts[name] ?? 0) + 1; }

  log(node, event, detail) {
    this.trace?.(`${(this.time / 1000).toFixed(2).padStart(8)}  ${node.name.padEnd(6)} ${event} ${JSON.stringify(detail)}`);
  }
}

module.exports = { World };
