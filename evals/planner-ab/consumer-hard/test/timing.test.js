'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const t = require('../src/timing');

test('the durations leave each other the room they need', () => {
  assert.ok(t.WATCHDOG_MS > 2 * t.TICK_MS + t.MAX_SKEW_MS, 'a motor survives one lost hold');
  assert.ok(t.LEASE_MS - t.MAX_SKEW_MS > 2 * t.RENEW_MS, 'a lease survives one lost renewal');
  assert.ok(t.SOLO_AFTER_MS > t.RESEND_MS + 2 * t.TICK_MS, 'one lost message makes no leader solo');
  assert.ok(t.PULSE_TTL_MS > 2 * t.TICK_MS, 'a slow bus still delivers a pulse in time');
});
