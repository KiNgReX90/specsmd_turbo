'use strict';

/**
 * Runs the rules on the sensor levels and the state, and journals what they change: the latches,
 * and an intent for each gate that should be elsewhere and may run now.
 */

const { run } = require('../rules/vm');

/** The gates as the rules see them. A gate with an open intent counts as moving, and never as closed. */
function gatesOf(program, state, now) {
  return program.gates.map(({ name }) => {
    const { position, stoppedAt, pending } = state.gates[name];
    return { position, moving: pending !== null, idle: pending ? 0 : Math.max(0, now - stoppedAt), closed: position === 0 && !pending };
  });
}

function inputsOf(program, state, levels, now) {
  return {
    levels: program.sensors.map(({ name }) => levels[name]),
    latches: program.latches.map(({ name }) => state.latches[name] ?? false),
    gates: gatesOf(program, state, now),
    opening: false,
  };
}

/** The first sensor whose level is missing or out of its range, or undefined. */
function brokenSensor(program, levels) {
  return program.sensors.find(({ name, low, high }) => !(levels[name] >= low && levels[name] <= high));
}

function decide({ program, replica, term, levels, now, report }) {
  const broken = brokenSensor(program, levels);
  if (broken) {
    report('sensor', { name: broken.name, level: levels[broken.name] });
    return;
  }
  const { latches, wants } = run(program, 0, inputsOf(program, replica.state, levels, now));
  program.latches.forEach(({ name }, index) => {
    if (latches[index] !== (replica.state.latches[name] ?? false)) replica.write(term, { type: 'latch', name, on: latches[index], at: now });
  });
  for (const [index, direction] of wants) {
    const { name, travel, guard } = program.gates[index];
    const { position, pending } = replica.state.gates[name];
    const to = direction === 'open' ? travel : 0;
    if (pending || position === to) continue;
    // The inputs are made again for each gate: the intent just written for another one counts.
    const inputs = { ...inputsOf(program, replica.state, levels, now), opening: direction === 'open' };
    if (run(program, guard, inputs).top === 0) continue;
    replica.write(term, { type: 'intent', gate: name, direction, from: position, to, at: now });
    report('intent', { gate: name, direction });
  }
}

module.exports = { decide };
