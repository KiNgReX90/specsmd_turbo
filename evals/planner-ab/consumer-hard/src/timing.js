'use strict';

/**
 * Every duration two parts of the system must agree on, in milliseconds. They hang together, and
 * test/timing.test.js holds them to it:
 *
 * - A leader stops acting MAX_SKEW_MS before its lease ends on its own clock, so it has stopped
 *   when any other clock says the lease is over.
 * - A pulse is refused by the drive PULSE_TTL_MS after it was sent. Until that moment and the
 *   skew have passed, a gate that did not move may still do so.
 * - A motor stops when no hold came for WATCHDOG_MS, which leaves room for one lost hold.
 */
module.exports = {
  /** How often a controller's tick is called. */
  TICK_MS: 500,
  /** The largest difference between any two clocks of the plant: both controllers and the drive. */
  MAX_SKEW_MS: 200,
  LEASE_MS: 6000,
  RENEW_MS: 2000,
  /** How long a leader waits for its follower before it goes on alone. */
  SOLO_AFTER_MS: 3000,
  PULSE_TTL_MS: 3000,
  WATCHDOG_MS: 2500,
  /** How long a motor takes for one notch. */
  NOTCH_MS: 2000,
  HELLO_MS: 1000,
  RESEND_MS: 1500,
  MARK_MS: 2000,
};
