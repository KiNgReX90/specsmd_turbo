'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { BusError } = require('../src/drive/bus-error');
const { LeaseCell } = require('../src/lease/cell');
const { Lease, decodeLease } = require('../src/lease/lease');
const { LEASE_MS, MAX_SKEW_MS, RENEW_MS } = require('../src/timing');
const { makeClock } = require('./plant');

/** Two controllers at one cell. What `fail` holds is thrown away: the call, or the answer to a call that was done. */
function pair() {
  const clock = makeClock();
  const cell = new LeaseCell();
  const fail = { load: false, swapAnswer: false };
  const line = {
    load: () => {
      if (fail.load) throw new BusError();
      return cell.load();
    },
    swap: (expected, next) => {
      const done = cell.swap(expected, next);
      if (fail.swapAnswer) throw new BusError();
      return done;
    },
  };
  const make = (node) => new Lease({ cell: line, node, clock });
  return { clock, cell, fail, make, north: make('north'), south: make('south'), record: () => decodeLease(cell.load()) };
}

test('the lease has one holder, and every take starts a new term', () => {
  const { clock, north, south } = pair();
  assert.equal(north.take(), 1);
  assert.equal(south.take(), null);
  assert.deepEqual([north.holds(), south.holds()], [true, false]);
  clock.time += LEASE_MS;
  assert.equal(south.take(), 2);
});

test('a holder stops acting before any clock of the plant says the lease is over', () => {
  const { clock, north, south } = pair();
  north.take();
  clock.time += LEASE_MS - MAX_SKEW_MS - 1;
  assert.equal(north.holds(), true);
  clock.time += 1;
  assert.equal(north.holds(), false);
  assert.equal(south.take(), null);
});

test('a holder renews in time, and drops the lead when another has taken it', () => {
  const { clock, north, south, record } = pair();
  north.take();
  const { until } = record();
  clock.time += RENEW_MS - 1;
  assert.equal(north.keep(), true);
  assert.equal(record().until, until);
  clock.time += 1;
  assert.equal(north.keep(), true);
  assert.equal(record().until, until + RENEW_MS);
  clock.time += LEASE_MS;
  south.take();
  assert.equal(north.keep(), false);
  assert.equal(north.held, null);
});

test('a controller that starts again takes a new term at once, but never goes on in its old one', () => {
  const { make, north } = pair();
  north.take();
  const again = make('north');
  assert.equal(again.holds(), false);
  assert.equal(again.take(), 2);
  assert.equal(north.setSolo(true), false);
});

test('while the record says solo only its holder can lead, also after a new start', () => {
  const { clock, make, north, south, record } = pair();
  north.take();
  assert.equal(north.setSolo(true), true);
  clock.time += 10 * LEASE_MS;
  assert.equal(south.take(), null);
  const again = make('north');
  assert.equal(again.take(), 2);
  assert.deepEqual([record().solo, again.solo], [true, true]);
  assert.equal(again.setSolo(false), true);
  clock.time += LEASE_MS;
  assert.equal(south.take(), 3);
});

test('a take whose answer is lost is no take', () => {
  const { fail, north, record } = pair();
  fail.swapAnswer = true;
  assert.equal(north.take(), null);
  assert.equal(north.holds(), false);
  fail.swapAnswer = false;
  assert.equal(north.take(), 2);
  assert.equal(record().holder, 'north');
});

test('a holder that cannot tell whether solo was taken back acts as if it was', () => {
  const { fail, north, record } = pair();
  north.take();
  north.setSolo(true);
  Object.assign(fail, { load: true, swapAnswer: true });
  assert.equal(north.setSolo(false), false);
  assert.deepEqual([record().solo, north.solo], [false, false]);
  Object.assign(fail, { load: false, swapAnswer: false });
  assert.equal(north.setSolo(true), false, 'the first answer after it is that the record changed');
  assert.equal(north.setSolo(true), true);
  assert.deepEqual([record().solo, north.solo], [true, true]);
});
