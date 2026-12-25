'use strict';

/**
 * Compiles a rule file to a program for the machine in vm.js: tables of names and one block of
 * bytecode. The block starts with the main part, which sets the latches and says what each gate
 * should do. After it stands one guard per gate, which says whether a run may start now: the
 * motor has rested and, for an opening, every interlocked gate is closed.
 *
 * The hash of a program is taken over all of it, so two controllers with one hash decide alike.
 */

const crypto = require('node:crypto');

const { Writer } = require('../bytes');
const { RuleError } = require('./lexer');
const { parse } = require('./parser');
const { check } = require('./checker');
const { OPCODES } = require('./opcodes');

const MAGIC = Buffer.from('QHRP');
const FORMAT = 1;
const MAX_CODE = 4096;

class Assembler {
  constructor() {
    this.bytes = [];
    this.jumps = [];
  }

  get here() { return this.bytes.length; }

  emit(name, operand = 0) {
    const [code, size] = OPCODES[name];
    this.bytes.push(code);
    for (let shift = size - 1; shift >= 0; shift -= 1) this.bytes.push((operand >>> (8 * shift)) & 0xff);
    if (this.here > MAX_CODE) throw new RuleError('TOO_LARGE', `the rules compile to more than ${MAX_CODE} bytes`);
  }

  /** A jump to a label, an object whose address is known once it is marked. */
  jump(name, label) {
    this.emit(name);
    this.jumps.push({ at: this.here - 2, label });
  }

  mark(label) { label.address = this.here; }

  done() {
    const code = Buffer.from(this.bytes);
    for (const { at, label } of this.jumps) code.writeUInt16BE(label.address, at);
    return code;
  }
}

/** `>`, `>=` and `!=` are `<`, `<=` with the sides swapped, and `not ==`. */
const BINARY = {
  '+': ['ADD'], '-': ['SUB'], '<': ['LT'], '<=': ['LE'], '==': ['EQ'], '!=': ['EQ', 'NOT'], '>': ['LT'], '>=': ['LE'],
};
const SWAPPED = new Set(['>', '>=']);
const QUERIES = { position: 'POSITION', moving: 'MOVING', idle: 'IDLE' };

function expression(code, node) {
  if (node.kind === 'number') return code.emit('PUSH', node.value);
  if (node.kind === 'flag') return code.emit('PUSH', node.value ? 1 : 0);
  if (node.kind === 'sensor') return code.emit('SENSOR', node.index);
  if (node.kind === 'latch') return code.emit('LATCH', node.index);
  if (node.kind === 'query') return code.emit(QUERIES[node.query], node.gate);
  if (node.kind === 'not') {
    expression(code, node.of);
    return code.emit('NOT');
  }
  if (node.kind === 'and' || node.kind === 'or') return shortCircuit(code, node);
  const [first, second] = SWAPPED.has(node.operator) ? [node.right, node.left] : [node.left, node.right];
  expression(code, first);
  expression(code, second);
  for (const name of BINARY[node.operator]) code.emit(name);
  return undefined;
}

/** `and` is `if left then right else false`, `or` is `if left then true else right`. */
function shortCircuit(code, { kind, left, right }) {
  const otherwise = {};
  const end = {};
  expression(code, left);
  code.jump('JUMP_IF_FALSE', otherwise);
  if (kind === 'and') expression(code, right);
  else code.emit('PUSH', 1);
  code.jump('JUMP', end);
  code.mark(otherwise);
  if (kind === 'and') code.emit('PUSH', 0);
  else expression(code, right);
  code.mark(end);
}

/** A latch that is on stays on until its `off` holds; one that is off waits for its `on`. */
function latch(code, { on, off }, index) {
  const isOff = {};
  const set = {};
  code.emit('LATCH', index);
  code.jump('JUMP_IF_FALSE', isOff);
  expression(code, off);
  code.emit('NOT');
  code.jump('JUMP', set);
  code.mark(isOff);
  expression(code, on);
  code.mark(set);
  code.emit('SET_LATCH', index);
}

/** The first case that holds decides; when none does, the gate stays as it is. */
function control(code, { gate, cases }) {
  const end = {};
  for (const { condition, action } of cases) {
    const next = {};
    expression(code, condition);
    code.jump('JUMP_IF_FALSE', next);
    if (action !== 'hold') code.emit(action === 'open' ? 'WANT_OPEN' : 'WANT_CLOSE', gate);
    code.jump('JUMP', end);
    code.mark(next);
  }
  code.mark(end);
}

function guard(code, gate, { gates, interlocks }) {
  const allow = {};
  const deny = {};
  code.emit('IDLE', gate);
  code.emit('PUSH', gates[gate].rest);
  code.emit('LT');
  code.emit('NOT');
  code.jump('JUMP_IF_FALSE', deny);
  code.emit('OPENING');
  code.jump('JUMP_IF_FALSE', allow);
  for (const pair of interlocks.filter((pair) => pair.includes(gate))) {
    code.emit('CLOSED', pair[0] === gate ? pair[1] : pair[0]);
    code.jump('JUMP_IF_FALSE', deny);
  }
  code.mark(allow);
  code.emit('PUSH', 1);
  code.emit('HALT');
  code.mark(deny);
  code.emit('PUSH', 0);
  code.emit('HALT');
}

function encodeProgram({ sensors, gates, latches, code }) {
  const to = new Writer().raw(MAGIC).u8(FORMAT).u8(sensors.length);
  for (const { name, low, high } of sensors) to.text(name).u32(low).u32(high);
  to.u8(gates.length);
  for (const gate of gates) to.text(gate.name).u8(gate.travel).u32(gate.rest).u16(gate.guard);
  to.u8(latches.length);
  for (const { name } of latches) to.text(name);
  return to.blob(code).done();
}

function compile(source) {
  const model = check(parse(source));
  const code = new Assembler();
  model.latches.forEach((entry, index) => latch(code, entry, index));
  for (const entry of model.controls) control(code, entry);
  code.emit('HALT');
  const gates = model.gates.map((gate, index) => {
    const at = code.here;
    guard(code, index, model);
    return { ...gate, guard: at };
  });
  const program = { sensors: model.sensors, gates, latches: model.latches.map(({ name }) => ({ name })), code: code.done() };
  return { ...program, hash: crypto.createHash('sha256').update(encodeProgram(program)).digest('hex') };
}

module.exports = { MAX_CODE, compile, encodeProgram };
