'use strict';

/**
 * The water of a small basin, once a second and in whole centimetres: a tide that turns every
 * four minutes, waves, a river that never stops, and what the gates let through.
 */

const TIDE_MS = 480000;
const LOW = 300;
const HIGH = 700;

class Harbour {
  constructor({ random, drive }) {
    this.random = random;
    this.drive = drive;
    this.phase = random.between(0, TIDE_MS);
    this.basin = random.between(420, 540);
    this.sea = 0;
    this.step(0);
  }

  /** The tide as a triangle: straight up, straight down. */
  step(now) {
    const at = ((now + this.phase) % TIDE_MS) / TIDE_MS;
    const height = at < 0.5 ? at * 2 : 2 - at * 2;
    this.sea = Math.round(LOW + (HIGH - LOW) * height) + this.random.between(-4, 4);
    const { gates } = this.drive.status();
    const difference = this.sea - this.basin;
    this.basin += Math.round((difference * gates.storm_gate.position) / 160 + (difference * gates.sluice.position) / 120);
    this.basin += gates.flush.position + (this.random.chance(0.4) ? 1 : 0);
  }

  levels() { return { sea_level: this.sea, basin_level: this.basin }; }
}

module.exports = { Harbour };
