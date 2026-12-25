'use strict';

/** Stand-ins the tests share: a clock to turn by hand, a plant without faults, and a pair of controllers in it. */

const { Controller } = require('../src/controller/controller');
const { BusError } = require('../src/drive/bus-error');
const { Drive } = require('../src/drive/drive');
const { LeaseCell } = require('../src/lease/cell');
const { compile } = require('../src/rules/compiler');
const { TICK_MS } = require('../src/timing');
const { SimDisk } = require('../sim/disk');

const RULES = `
sensor sea range 0cm to 1000cm;
gate outer travel 4 rest 10s;
gate inner travel 2 rest 10s;
interlock outer with inner;
latch high on sea >= 600cm off sea <= 500cm;
control outer { when high then close; when sea < 400cm then open; }
control inner { when high then open; when not high then close; }
`;

function makeClock(at = 1000000) {
  const clock = { time: at, now: () => clock.time };
  return clock;
}

/** Two controllers on one drive. The bus and the line deliver at once, unless a test takes them down. */
function makePlant({ rules = RULES, gates = { outer: { travel: 4 }, inner: { travel: 2 } } } = {}) {
  const clock = makeClock();
  const plant = {
    clock,
    program: compile(rules),
    drive: new Drive({ clock, gates }),
    cell: new LeaseCell(),
    levels: { sea: 450 },
    commands: [],
    events: [],
    busUp: true,
    lineUp: true,
    /** Sees every command first, and keeps it from the drive when it returns false. */
    onCommand: () => true,
    nodes: { north: null, south: null },
    disks: { north: new SimDisk(), south: new SimDisk() },
  };
  plant.bus = {
    send: (command) => {
      plant.commands.push(command);
      if (plant.onCommand(command) !== false) plant.drive.accept(command);
    },
    status: () => {
      if (!plant.busUp) throw new BusError();
      return plant.drive.status();
    },
    levels: () => plant.levels,
  };
  plant.start = (node, options = {}) => {
    const other = node === 'north' ? 'south' : 'north';
    plant.nodes[node] = new Controller({
      node,
      program: plant.program,
      disk: plant.disks[node],
      clock,
      cell: plant.cell,
      bus: plant.bus,
      line: { send: (bytes) => { if (plant.lineUp) plant.nodes[other]?.receive(bytes); } },
      report: (event, detail) => plant.events.push({ node, event, ...detail }),
      ...options,
    });
    return plant.nodes[node];
  };
  plant.stop = (node) => { plant.nodes[node] = null; };
  plant.run = (ms) => {
    for (const end = clock.time + ms; clock.time < end;) {
      clock.time += TICK_MS;
      for (const node of Object.values(plant.nodes)) node?.tick();
    }
  };
  plant.pulses = () => plant.commands.filter(({ kind }) => kind === 'pulse');
  plant.heard = (event) => plant.events.filter((entry) => entry.event === event);
  return plant;
}

module.exports = { RULES, makeClock, makePlant };
