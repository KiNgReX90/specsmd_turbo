'use strict';

/**
 * Checks a parsed rule file and turns names into what they stand for. Every value has a type:
 * a `level` in centimetres, a `duration` in milliseconds, a `count` of notches or a `flag`. Two
 * types never mix, so a level is never compared with a time.
 */

const { RuleError } = require('./lexer');

const UNITS = {
  cm: { type: 'level', factor: 1 },
  s: { type: 'duration', factor: 1000 },
  min: { type: 'duration', factor: 60000 },
  '': { type: 'count', factor: 1 },
};
const QUERY_TYPES = { position: 'count', moving: 'flag', idle: 'duration' };
const MAX_TRAVEL = 100;
const MAX_NAMES = 32;

const fail = (code, message, at) => { throw new RuleError(code, message, at); };

function numberOf(node, type) {
  const unit = UNITS[node.unit] ?? fail('TYPE', `no unit ${node.unit}`, node.at);
  if (type && unit.type !== type) fail('TYPE', `a ${type} expected, not a ${unit.type}`, node.at);
  const value = node.value * unit.factor;
  if (value > 0x7fffffff) fail('RANGE', `${node.value}${node.unit} is too large`, node.at);
  return { kind: 'number', type: unit.type, value };
}

class Checker {
  constructor() {
    /** Every name in the file, in the order they are declared: a name is used only after it. */
    this.names = new Map();
    this.model = { sensors: [], gates: [], interlocks: [], latches: [], controls: [] };
  }

  declare(name, meaning, at) {
    if (this.names.has(name)) fail('NAME', `${name} is declared twice`, at);
    this.names.set(name, meaning);
  }

  add(list, entry, at) {
    if (list.length === MAX_NAMES) fail('RANGE', `more than ${MAX_NAMES} of a kind`, at);
    return list.push(entry) - 1;
  }

  gateIndex(name, at) {
    const meaning = this.names.get(name);
    if (meaning?.kind !== 'gate') fail('NAME', `${name} is no gate declared above`, at);
    return meaning.index;
  }

  sensor({ name, low, high, at }) {
    const entry = { name, low: numberOf(low, 'level').value, high: numberOf(high, 'level').value };
    if (entry.low >= entry.high) fail('RANGE', `the range of ${name} is empty`, at);
    this.declare(name, { kind: 'sensor', type: 'level', index: this.add(this.model.sensors, entry, at) }, at);
  }

  gate({ name, travel, rest, at }) {
    const entry = { name, travel: numberOf(travel, 'count').value, rest: numberOf(rest, 'duration').value };
    if (entry.travel < 1 || entry.travel > MAX_TRAVEL) fail('RANGE', `the travel of ${name} is 1 to ${MAX_TRAVEL} notches`, at);
    this.declare(name, { kind: 'gate', index: this.add(this.model.gates, entry, at) }, at);
  }

  interlock({ gates, at }) {
    const [one, other] = gates.map((name) => this.gateIndex(name, at));
    if (one === other) fail('NAME', `${gates[0]} is interlocked with itself`, at);
    this.model.interlocks.push([one, other]);
  }

  latch({ name, on, off, at }) {
    const entry = { name, on: this.typed(on, 'flag'), off: this.typed(off, 'flag') };
    this.declare(name, { kind: 'latch', type: 'flag', index: this.add(this.model.latches, entry, at) }, at);
  }

  let({ name, value, at }) {
    const expression = this.expression(value);
    this.declare(name, { kind: 'let', type: expression.type, expression }, at);
  }

  control({ gate, cases, at }) {
    const index = this.gateIndex(gate, at);
    if (this.model.controls.some((control) => control.gate === index)) fail('NAME', `${gate} is controlled twice`, at);
    this.model.controls.push({ gate: index, cases: cases.map(({ condition, action }) => ({ condition: this.typed(condition, 'flag'), action })) });
  }

  typed(node, type) {
    const expression = this.expression(node);
    if (expression.type !== type) fail('TYPE', `a ${type} expected, not a ${expression.type}`, node.at);
    return expression;
  }

  /** The expression with its type, its names replaced by what they stand for. */
  expression(node) {
    if (node.kind === 'number') return numberOf(node);
    if (node.kind === 'flag') return { ...node, type: 'flag' };
    if (node.kind === 'not') return { kind: 'not', of: this.typed(node.of, 'flag'), type: 'flag' };
    if (node.kind === 'query') return { kind: 'query', query: node.query, gate: this.gateIndex(node.gate, node.at), type: QUERY_TYPES[node.query] };
    if (node.kind === 'name') {
      const meaning = this.names.get(node.name);
      if (!meaning?.type) fail('NAME', `${node.name} is no value declared above`, node.at);
      return meaning.expression ?? { kind: meaning.kind, index: meaning.index, type: meaning.type };
    }
    return this.binary(node);
  }

  binary({ operator, left, right, at }) {
    if (operator === 'and' || operator === 'or') {
      return { kind: operator, left: this.typed(left, 'flag'), right: this.typed(right, 'flag'), type: 'flag' };
    }
    const one = this.expression(left);
    const other = this.expression(right);
    const equality = operator === '==' || operator === '!=';
    if (one.type !== other.type) fail('TYPE', `${operator} between a ${one.type} and a ${other.type}`, at);
    if (one.type === 'flag' && !equality) fail('TYPE', `${operator} between flags`, at);
    const sum = operator === '+' || operator === '-';
    return { kind: 'binary', operator, left: one, right: other, type: sum ? one.type : 'flag' };
  }
}

/** The checked model of a rule file: what the compiler needs, with every name resolved. */
function check(declarations) {
  const checker = new Checker();
  for (const declaration of declarations) checker[declaration.kind](declaration);
  const { gates, controls } = checker.model;
  gates.forEach(({ name }, index) => {
    if (!controls.some((control) => control.gate === index)) fail('NAME', `gate ${name} has no control`);
  });
  return checker.model;
}

module.exports = { check };
