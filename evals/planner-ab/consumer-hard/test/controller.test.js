'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { NOTCH_MS, LEASE_MS, PULSE_TTL_MS, SOLO_AFTER_MS, TICK_MS } = require('../src/timing');
const { makePlant } = require('./plant');

/** A plant with both controllers up, north leading, and every motor rested. */
function running(options) {
  const plant = makePlant(options);
  plant.start('north');
  plant.start('south');
  plant.run(15000);
  assert.ok(plant.nodes.north.leader);
  return plant;
}

const gate = ({ nodes }, node, name = 'outer') => nodes[node].replica.state.gates[name];
const where = ({ drive }, name = 'outer') => drive.status().gates[name].position;
const results = (plant) => plant.heard('settled').map(({ node, result }) => [node, result]);

test('one controller leads, the other has its journal and its state', () => {
  const { nodes: { north, south } } = running();
  assert.equal(south.leader, null);
  assert.equal(south.replica.journal.lastCheck, north.replica.journal.lastCheck);
  assert.deepEqual(south.replica.digest(), north.replica.digest());
  assert.equal(north.replica.state.rules, north.program.hash);
});

test('a rule moves a gate with one intent, one pulse and one outcome', () => {
  const plant = running();
  plant.levels = { sea: 300 };
  plant.run(4 * NOTCH_MS + 3 * TICK_MS);
  assert.equal(where(plant), 4);
  assert.deepEqual(plant.pulses().map(({ gate: name, direction, notches }) => [name, direction, notches]), [['outer', 'open', 4]]);
  assert.deepEqual(results(plant), [['north', 'done']]);
  assert.deepEqual([gate(plant, 'south').position, gate(plant, 'south').runs], [4, 1]);
});

test('the intent is on both disks before the pulse goes out', () => {
  const plant = running();
  let seen = 0;
  plant.onCommand = ({ kind, tag }) => {
    if (kind !== 'pulse') return;
    seen += 1;
    const seq = Number(tag.split('.')[1]);
    for (const node of ['north', 'south']) assert.ok(plant.nodes[node].replica.journal.syncedSeq >= seq, node);
  };
  plant.levels = { sea: 300 };
  plant.run(2000);
  assert.equal(seen, 1);
});

test('without a follower the leader says solo in the lease before it moves a gate', () => {
  const plant = running();
  plant.stop('south');
  plant.levels = { sea: 300 };
  plant.run(SOLO_AFTER_MS - TICK_MS);
  assert.equal(plant.pulses().length, 0);
  plant.run(3 * TICK_MS);
  assert.equal(plant.pulses().length, 1);
  assert.equal(plant.nodes.north.lease.read().solo, true);
  plant.run(10000);
  plant.start('south');
  plant.run(3000);
  assert.deepEqual(plant.heard('solo').map(({ solo }) => solo), [true, false]);
  assert.equal(plant.nodes.north.lease.read().solo, false);
});

test('after a solo leader is gone the follower does not lead, and the leader can come back', () => {
  const plant = running();
  plant.lineUp = false;
  plant.levels = { sea: 300 };
  plant.run(SOLO_AFTER_MS + 2000);
  plant.stop('north');
  plant.run(3 * LEASE_MS);
  assert.equal(plant.nodes.south.leader, null);
  plant.lineUp = true;
  plant.start('north');
  plant.run(30000);
  assert.ok(plant.nodes.north.leader);
  assert.deepEqual(plant.nodes.south.replica.digest(), plant.nodes.north.replica.digest());
});

test('a new leader raises the fence, then settles the run it finds by the position of the gate', () => {
  const plant = running();
  plant.levels = { sea: 300 };
  plant.run(NOTCH_MS + 2 * TICK_MS);
  plant.stop('north');
  plant.run(LEASE_MS + 4 * TICK_MS);
  assert.ok(plant.nodes.south.leader);
  const kinds = plant.commands.filter(({ term }) => term === 2).map(({ kind }) => kind);
  assert.equal(kinds[0], 'fence');
  assert.deepEqual(results(plant), [['south', 'short']]);
  assert.equal(gate(plant, 'south').position, where(plant));
  plant.run(20000);
  assert.equal(where(plant), 4);
  assert.deepEqual(plant.pulses().map(({ tag }) => tag.split('.')[0]), ['1', '2']);
});

test('a pulse the bus lost is settled as not run, and only after the drive would refuse it', () => {
  const plant = running();
  plant.onCommand = ({ kind }) => kind !== 'pulse';
  plant.levels = { sea: 300 };
  plant.run(PULSE_TTL_MS + TICK_MS);
  assert.deepEqual([plant.pulses().length, results(plant).length], [1, 0]);
  plant.onCommand = () => true;
  plant.run(2 * TICK_MS);
  assert.deepEqual(results(plant), [['north', 'not-run']]);
  plant.run(10000);
  assert.equal(where(plant), 4);
  assert.equal(new Set(plant.pulses().map(({ tag }) => tag)).size, 2);
});

test('a pulse of the old leader that arrives after the new one settled moves nothing', () => {
  const plant = running();
  let late = null;
  plant.onCommand = (command) => {
    if (command.kind !== 'pulse' || late) return true;
    late = command;
    return false;
  };
  plant.levels = { sea: 300 };
  plant.run(TICK_MS * 2);
  plant.stop('north');
  plant.start('north');
  plant.run(TICK_MS * 3);
  assert.deepEqual(results(plant), [['north', 'not-run']]);
  assert.equal(plant.drive.accept({ ...late, before: Infinity }), 'OLD_TERM');
});

test('a leader that stalled past its lease finds out before it does anything', () => {
  const plant = running();
  const { north } = plant.nodes;
  plant.nodes.north = null;
  plant.run(LEASE_MS + TICK_MS);
  assert.ok(plant.nodes.south.leader);
  plant.commands.length = 0;
  north.tick();
  assert.equal(north.leader, null);
  assert.equal(plant.commands.length, 0);
});

test('two interlocked gates that should both open at once open one after the other', () => {
  const plant = running({
    rules: `sensor sea range 0cm to 1000cm; gate outer travel 4 rest 1s; gate inner travel 2 rest 1s; interlock outer with inner;
      control outer { when sea < 400cm then open; when sea > 600cm then close; } control inner { when sea < 400cm then open; when true then close; }`,
  });
  plant.levels = { sea: 300 };
  plant.run(20000);
  assert.deepEqual([where(plant), where(plant, 'inner')], [4, 0]);
  plant.levels = { sea: 700 };
  plant.run(TICK_MS);
  plant.levels = { sea: 300 };
  plant.run(4 * NOTCH_MS - TICK_MS);
  assert.equal(where(plant, 'inner'), 0, 'a gate that is closing is not closed yet');
  assert.equal(plant.pulses().filter(({ gate: name }) => name === 'inner').length, 0);
});

test('a silent bus or a sensor out of its range moves nothing', () => {
  const plant = running();
  plant.levels = { sea: 1001 };
  plant.run(5000);
  plant.levels = {};
  plant.run(5000);
  assert.equal(plant.heard('sensor').length, 20);
  plant.busUp = false;
  plant.levels = { sea: 300 };
  plant.run(5000);
  assert.equal(plant.pulses().length, 0);
  plant.busUp = true;
  plant.run(TICK_MS * 2);
  assert.equal(plant.pulses().length, 1);
});

test('a gate that was moved by hand is surveyed, and the rules go on from there', () => {
  const plant = running();
  plant.drive.gates.outer.position = 3;
  plant.run(TICK_MS);
  assert.deepEqual(plant.heard('surveyed').at(-1), { node: 'north', event: 'surveyed', gate: 'outer', position: 3, before: 0 });
  plant.levels = { sea: 300 };
  plant.run(20000);
  assert.deepEqual(plant.pulses().map(({ notches }) => notches), [1]);
});
