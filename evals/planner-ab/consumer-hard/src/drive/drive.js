'use strict';

/**
 * The drive cabinet: the motors of the gates and their position sensors. It is simple on
 * purpose. It knows terms, motors and notches, and nothing of intents: a pulse it accepts moves
 * the gate, and the same pulse accepted again moves it again.
 *
 * - Its fence is the highest term it was told. A command of another term is refused.
 * - Raising the fence stops every motor, at its next notch: whoever ran it does not lead any more.
 * - A pulse carries the moment after which it is refused, so none is carried out late.
 * - A motor stops at its next notch when nobody has held it for WATCHDOG_MS.
 */

const { NOTCH_MS, WATCHDOG_MS } = require('../timing');

class Drive {
  /** `gates` gives each gate its travel and position in notches; `watch` is told every start and stop. */
  constructor({ clock, gates, watch = () => {} }) {
    this.clock = clock;
    this.watch = watch;
    this.fence = 0;
    this.gates = Object.fromEntries(Object.entries(gates).map(([name, { travel, position = 0 }]) => [name, { travel, position, motor: null }]));
  }

  /** Carries out one command and returns null, or the reason it was refused. */
  accept(command) {
    this.advance();
    const refusal = this.refusalOf(command);
    if (refusal) {
      this.watch({ event: 'refused', refusal, command });
      return refusal;
    }
    if (command.kind === 'fence') this.raise(command.term);
    if (command.kind === 'hold') this.hold(command.gate);
    if (command.kind === 'pulse') this.start(command);
    return null;
  }

  refusalOf({ kind, term, gate, before }) {
    if (term < this.fence) return 'OLD_TERM';
    if (kind === 'fence') return null;
    if (term > this.fence) return 'NOT_FENCED';
    if (!this.gates[gate]) return 'NO_GATE';
    if (kind === 'pulse' && this.clock.now() > before) return 'LATE';
    if (kind === 'pulse' && this.gates[gate].motor) return 'RUNNING';
    return null;
  }

  /** What the sensors say. */
  status() {
    this.advance();
    const gates = Object.entries(this.gates).map(([name, { position, motor }]) => [name, { position, moving: motor !== null }]);
    return { fence: this.fence, gates: Object.fromEntries(gates) };
  }

  raise(term) {
    if (term === this.fence) return;
    this.fence = term;
    for (const { motor } of Object.values(this.gates)) if (motor) motor.stopping = true;
  }

  hold(gate) {
    if (this.gates[gate].motor) this.gates[gate].motor.heldAt = this.clock.now();
  }

  start(command) {
    const now = this.clock.now();
    this.gates[command.gate].motor = {
      step: command.direction === 'open' ? 1 : -1, left: command.notches, nextAt: now + NOTCH_MS, heldAt: now, stopping: false,
    };
    this.watch({ event: 'start', command });
  }

  /** Brings every motor up to now, notch by notch. */
  advance() {
    const now = this.clock.now();
    for (const [name, gate] of Object.entries(this.gates)) {
      while (gate.motor && gate.motor.nextAt <= now) this.notch(name, gate);
    }
  }

  notch(name, gate) {
    const { motor } = gate;
    const position = gate.position + motor.step;
    if (position >= 0 && position <= gate.travel) gate.position = position;
    motor.left -= 1;
    const unheld = motor.nextAt - motor.heldAt > WATCHDOG_MS;
    if (motor.left > 0 && !motor.stopping && !unheld) {
      motor.nextAt += NOTCH_MS;
      return;
    }
    gate.motor = null;
    this.watch({ event: 'stop', gate: name, at: motor.nextAt, position: gate.position, left: motor.left });
  }
}

module.exports = { Drive };
