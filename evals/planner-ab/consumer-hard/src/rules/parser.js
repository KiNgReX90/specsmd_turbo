'use strict';

/** Reads the tokens of a rule file into its declarations, by the grammar of docs/rule-language.md. */

const { RuleError, tokenize } = require('./lexer');

const COMPARISONS = ['<', '<=', '>', '>=', '==', '!='];
const ACTIONS = ['open', 'close', 'hold'];
/** What a rule may ask about a gate. */
const QUERIES = ['position', 'moving', 'idle'];
const RESERVED = new Set(['sensor', 'range', 'to', 'gate', 'travel', 'rest', 'interlock', 'with', 'latch', 'on', 'off', 'let',
  'control', 'when', 'then', 'and', 'or', 'not', 'true', 'false', ...ACTIONS, ...QUERIES]);

class Parser {
  constructor(source) {
    this.tokens = tokenize(source);
    this.next = 0;
  }

  get token() { return this.tokens[this.next]; }

  is(text) { return this.token.kind !== 'number' && this.token.text === text; }

  /** Takes the next token when it is one of `texts`. */
  accept(...texts) {
    if (!texts.some((text) => this.is(text))) return null;
    this.next += 1;
    return this.tokens[this.next - 1];
  }

  expect(...texts) {
    const token = this.accept(...texts);
    if (!token) throw new RuleError('SYNTAX', `${texts.join(' or ')} expected, not ${this.token.text}`, this.token.at);
    return token;
  }

  name() {
    const token = this.token;
    if (token.kind !== 'name' || RESERVED.has(token.text)) throw new RuleError('SYNTAX', `a name expected, not ${token.text}`, token.at);
    this.next += 1;
    return token.text;
  }

  number() {
    const token = this.token;
    if (token.kind !== 'number') throw new RuleError('SYNTAX', `a number expected, not ${token.text}`, token.at);
    this.next += 1;
    return { kind: 'number', value: token.value, unit: token.unit, at: token.at };
  }

  file() {
    const declarations = [];
    while (this.token.kind !== 'end') {
      const { text: kind, at } = this.expect('sensor', 'gate', 'interlock', 'latch', 'let', 'control');
      declarations.push({ kind, at, ...this[kind]() });
      if (kind !== 'control') this.expect(';');
    }
    return declarations;
  }

  sensor() {
    const name = this.name();
    this.expect('range');
    const low = this.number();
    this.expect('to');
    return { name, low, high: this.number() };
  }

  gate() {
    const name = this.name();
    this.expect('travel');
    const travel = this.number();
    this.expect('rest');
    return { name, travel, rest: this.number() };
  }

  interlock() {
    const first = this.name();
    this.expect('with');
    return { gates: [first, this.name()] };
  }

  latch() {
    const name = this.name();
    this.expect('on');
    const on = this.expression();
    this.expect('off');
    return { name, on, off: this.expression() };
  }

  let() {
    const name = this.name();
    this.expect('=');
    return { name, value: this.expression() };
  }

  control() {
    const gate = this.name();
    const cases = [];
    this.expect('{');
    while (!this.accept('}')) {
      this.expect('when');
      const condition = this.expression();
      this.expect('then');
      cases.push({ condition, action: this.expect(...ACTIONS).text });
      this.expect(';');
    }
    return { gate, cases };
  }

  expression() { return this.chain(['or'], () => this.chain(['and'], () => this.negation())); }

  chain(operators, operand) {
    let left = operand();
    for (let token = this.accept(...operators); token; token = this.accept(...operators)) {
      left = { kind: 'binary', operator: token.text, left, right: operand(), at: token.at };
    }
    return left;
  }

  negation() {
    const token = this.accept('not');
    return token ? { kind: 'not', of: this.negation(), at: token.at } : this.comparison();
  }

  comparison() {
    const left = this.sum();
    const token = this.accept(...COMPARISONS);
    return token ? { kind: 'binary', operator: token.text, left, right: this.sum(), at: token.at } : left;
  }

  sum() { return this.chain(['+', '-'], () => this.unit()); }

  unit() {
    const { kind, at } = this.token;
    if (kind === 'number') return this.number();
    if (this.accept('(')) {
      const inner = this.expression();
      this.expect(')');
      return inner;
    }
    const flag = this.accept('true', 'false');
    if (flag) return { kind: 'flag', value: flag.text === 'true', at };
    const query = this.accept(...QUERIES);
    if (!query) return { kind: 'name', name: this.name(), at };
    this.expect('(');
    const gate = this.name();
    this.expect(')');
    return { kind: 'query', query: query.text, gate, at };
  }
}

const parse = (source) => new Parser(source).file();

module.exports = { parse };
