'use strict';

/**
 * The controller state: a fold of the journal and nothing else. `apply` reads no clock, no sensor
 * and no rule, so both controllers and every replay come to the same state, byte for byte in
 * `encodeState`. What a decision needs and is not in here is lost at the next start.
 */

const crypto = require('node:crypto');

const { FormatError, Reader, Writer } = require('../bytes');

const VERSION = 1;

function emptyState() {
  return { seq: 0, term: 0, leader: '', rules: '', latches: {}, gates: {} };
}

const APPLY = {
  lead: (state, { node }) => ({ ...state, leader: node }),
  // A latch belongs to the rules that set it.
  rules: (state, { hash }) => ({ ...state, rules: hash, latches: {} }),
  latch: (state, { name, on }) => ({ ...state, latches: { ...state.latches, [name]: on } }),
  survey: (state, { gate, position, at }) => {
    if (state.gates[gate]?.pending) throw new FormatError('STATE', `a survey of ${gate} while its intent is open`);
    return withGate(state, gate, { position, stoppedAt: at, runs: state.gates[gate]?.runs ?? 0, pending: null });
  },
  intent: (state, { gate, direction, from, to, at }, { seq, term }) => {
    const known = gateOf(state, gate);
    if (known.pending) throw new FormatError('STATE', `a second intent for ${gate} while intent ${known.pending.seq} is open`);
    return withGate(state, gate, { ...known, pending: { seq, term, direction, from, to, at } });
  },
  outcome: (state, { gate, intent, result, position, at }) => {
    const known = gateOf(state, gate);
    if (known.pending?.seq !== intent) throw new FormatError('STATE', `an outcome of intent ${intent}, which is not open on ${gate}`);
    if (result === 'not-run') return withGate(state, gate, { ...known, pending: null });
    return withGate(state, gate, { position, stoppedAt: at, runs: known.runs + 1, pending: null });
  },
};

function gateOf(state, gate) {
  if (!state.gates[gate]) throw new FormatError('STATE', `${gate} was never surveyed`);
  return state.gates[gate];
}

function withGate(state, gate, next) {
  return { ...state, gates: { ...state.gates, [gate]: next } };
}

/** The state after one more record. The records come in order, none left out. */
function apply(state, { seq, term, record }) {
  if (seq !== state.seq + 1) throw new FormatError('STATE', `record ${seq} after record ${state.seq}`);
  return { ...APPLY[record.type](state, record, { seq, term }), seq, term };
}

const sorted = (object) => Object.keys(object).sort();

/** The one encoding of a state: names in order, so equal states have equal bytes. */
function encodeState(state) {
  const to = new Writer().u8(VERSION).u32(state.seq).u32(state.term).text(state.leader).text(state.rules);
  to.u8(sorted(state.latches).length);
  for (const name of sorted(state.latches)) to.text(name).flag(state.latches[name]);
  to.u8(sorted(state.gates).length);
  for (const name of sorted(state.gates)) {
    const { position, stoppedAt, runs, pending } = state.gates[name];
    to.text(name).u8(position).u48(stoppedAt).u32(runs).flag(pending);
    if (pending) to.u32(pending.seq).u32(pending.term).flag(pending.direction === 'open').u8(pending.from).u8(pending.to).u48(pending.at);
  }
  return to.done();
}

function decodeState(bytes) {
  const from = new Reader(bytes);
  if (from.u8() !== VERSION) throw new FormatError('UNKNOWN_FORMAT', 'a state in another version');
  const state = { seq: from.u32(), term: from.u32(), leader: from.text(), rules: from.text(), latches: {}, gates: {} };
  for (let left = from.u8(); left > 0; left -= 1) state.latches[from.text()] = from.flag();
  for (let left = from.u8(); left > 0; left -= 1) {
    const name = from.text();
    const gate = { position: from.u8(), stoppedAt: from.u48(), runs: from.u32(), pending: null };
    if (from.flag()) {
      gate.pending = { seq: from.u32(), term: from.u32(), direction: from.flag() ? 'open' : 'close', from: from.u8(), to: from.u8(), at: from.u48() };
    }
    state.gates[name] = gate;
  }
  return from.end(state);
}

/** Eight bytes that stand for a state, for the follower to compare its own with. */
function digestOf(state) {
  return crypto.createHash('sha256').update(encodeState(state)).digest().subarray(0, 8);
}

module.exports = { emptyState, apply, encodeState, decodeState, digestOf };
