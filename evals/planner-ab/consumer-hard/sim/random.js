'use strict';

/** A small seeded generator (mulberry32), so that a seed gives the same run on every machine. */
class Random {
  constructor(seed) {
    this.state = seed >>> 0;
  }

  /** A number from 0 up to 1. */
  next() {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(this.state ^ (this.state >>> 15), this.state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  }

  /** A whole number from `low` up to and including `high`. */
  between(low, high) { return low + Math.floor(this.next() * (high - low + 1)); }

  chance(part) { return this.next() < part; }
}

module.exports = { Random };
