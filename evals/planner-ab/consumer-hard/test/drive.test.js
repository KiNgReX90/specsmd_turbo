'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { Drive } = require('../src/drive/drive');
const { NOTCH_MS, WATCHDOG_MS } = require('../src/timing');
const { makeClock } = require('./plant');

function made() {
  const clock = makeClock(0);
  const drive = new Drive({ clock, gates: { sluice: { travel: 4 } } });
  const PULSE = { kind: 'pulse', term: 3, gate: 'sluice', direction: 'open', notches: 4, before: 1000, tag: '3.1' };
  const pulse = (changes = {}) => drive.accept({ ...PULSE, ...changes });
  /** Lets time pass, holding the motor for `term` twice a second. */
  const pass = (ms, term = 3) => {
    for (const end = clock.time + ms; clock.time < end;) {
      clock.time += 500;
      if (term) drive.accept({ kind: 'hold', term, gate: 'sluice' });
    }
    return drive.status().gates.sluice;
  };
  drive.accept({ kind: 'fence', term: 3 });
  return { clock, drive, pulse, pass };
}

test('a pulse moves the gate notch by notch, and the same pulse again moves it again', () => {
  const { pulse, pass } = made();
  assert.equal(pulse({ notches: 2 }), null);
  assert.deepEqual(pass(NOTCH_MS), { position: 1, moving: true });
  assert.deepEqual(pass(NOTCH_MS), { position: 2, moving: false });
  assert.equal(pulse({ notches: 2, before: 9999 }), null);
  assert.deepEqual(pass(2 * NOTCH_MS), { position: 4, moving: false });
});

test('a command of another term than the fence is refused', () => {
  const { drive, pulse } = made();
  assert.equal(pulse({ term: 2 }), 'OLD_TERM');
  assert.equal(pulse({ term: 4 }), 'NOT_FENCED');
  assert.equal(drive.accept({ kind: 'fence', term: 2 }), 'OLD_TERM');
  assert.deepEqual(drive.status(), { fence: 3, gates: { sluice: { position: 0, moving: false } } });
});

test('a pulse is refused after its moment, and while the motor runs', () => {
  const { clock, pulse } = made();
  clock.time = 1001;
  assert.equal(pulse(), 'LATE');
  assert.equal(pulse({ before: 1001 }), null);
  assert.equal(pulse({ before: 1001 }), 'RUNNING');
});

test('a higher fence stops the motor at its next notch, the same fence does not', () => {
  const { drive, pulse, pass } = made();
  pulse();
  drive.accept({ kind: 'fence', term: 3 });
  assert.deepEqual(pass(NOTCH_MS), { position: 1, moving: true });
  drive.accept({ kind: 'fence', term: 4 });
  assert.deepEqual(pass(3 * NOTCH_MS, 4), { position: 2, moving: false });
});

test('a motor nobody holds stops, and an old term cannot hold it', () => {
  const { drive, pulse, pass } = made();
  pulse();
  assert.ok(WATCHDOG_MS < 2 * NOTCH_MS);
  assert.deepEqual(pass(2 * NOTCH_MS, null), { position: 2, moving: false });
  assert.equal(drive.accept({ kind: 'hold', term: 2, gate: 'sluice' }), 'OLD_TERM');
});

test('a gate stops at the end of its travel', () => {
  const { pulse, pass } = made();
  pulse({ notches: 6 });
  assert.equal(pass(6 * NOTCH_MS).position, 4);
});
