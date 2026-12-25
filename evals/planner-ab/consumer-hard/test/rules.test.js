'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { compile } = require('../src/rules/compiler');
const { OPCODES } = require('../src/rules/opcodes');
const { run } = require('../src/rules/vm');

const HEAD = 'sensor sea range 0cm to 1000cm; sensor basin range 0cm to 1000cm; gate sluice travel 4 rest 30s; gate flush travel 3 rest 10s;\n';
const REST = '\ncontrol flush { }';
const GATE = { position: 0, moving: false, idle: 60000, closed: true };

const inputs = (changes = {}) => ({ levels: [500, 500], latches: [], gates: [GATE, GATE], opening: false, ...changes });

/** What the sluice should do when its control has this one case. */
function wants(condition, changes) {
  const program = compile(`${HEAD}control sluice { when ${condition} then open; }${REST}`);
  return run(program, 0, inputs(changes)).wants.get(0) === 'open';
}

test('expressions mean what they say', () => {
  const truths = {
    'sea > 499cm': true, 'sea >= 500cm': true, 'sea < 500cm': false, 'sea <= 499cm': false, 'sea == 500cm': true, 'sea != 500cm': false,
    'sea - 100cm - 100cm == 300cm': true, 'sea - (100cm - 100cm) == 500cm': true, 'basin - sea - 5cm < 0cm': true,
    'true or false and false': true, '(true or false) and false': false, 'not false and false': false, 'not not true': true,
    'idle(sluice) == 1min': true, 'idle(sluice) < 59s': false, 'position(flush) == 0': true, 'moving(flush)': false,
  };
  for (const [condition, expected] of Object.entries(truths)) assert.equal(wants(condition), expected, condition);
});

test('and, or stop as soon as the answer is known, and leave one value each', () => {
  for (const left of [true, false]) {
    for (const right of [true, false]) {
      assert.equal(wants(`(${left} and ${right}) == ${left && right}`), true);
      assert.equal(wants(`(${left} or ${right}) == ${left || right}`), true);
    }
  }
});

test('the first case that holds decides, and hold leaves the gate alone', () => {
  const decide = (cases) => run(compile(`${HEAD}control sluice { ${cases} }${REST}`), 0, inputs()).wants.get(0);
  assert.equal(decide('when sea > 900cm then open; when sea > 400cm then close; when true then open;'), 'close');
  assert.equal(decide('when true then hold; when true then open;'), undefined);
  assert.equal(decide('when false then open;'), undefined);
});

test('a latch goes on and off at its own levels and keeps its value in between', () => {
  const program = compile(`${HEAD}latch high on sea >= 600cm off sea <= 500cm; control sluice { when high then close; }${REST}`);
  const next = (level, on) => run(program, 0, inputs({ levels: [level, 0], latches: [on] })).latches[0];
  assert.deepEqual([next(599, false), next(600, false), next(501, true), next(500, true)], [false, true, true, false]);
});

test('a guard lets a gate run once its motor has rested', () => {
  const program = compile(`${HEAD}control sluice { }${REST}`);
  const may = (idle) => run(program, program.gates[0].guard, inputs({ gates: [{ ...GATE, idle }, GATE] })).top;
  assert.deepEqual([may(29999), may(30000)], [0, 1]);
});

test('a guard holds an opening, and only an opening, while an interlocked gate is not closed', () => {
  const program = compile(`${HEAD}interlock sluice with flush; control sluice { }${REST}`);
  const may = (gate, other, opening) => {
    const gates = [GATE, GATE];
    gates[1 - gate] = { ...GATE, closed: other };
    return run(program, program.gates[gate].guard, inputs({ gates, opening })).top;
  };
  for (const gate of [0, 1]) assert.deepEqual([may(gate, true, true), may(gate, false, true), may(gate, false, false)], [1, 0, 1]);
});

test('mistakes are refused with their place', () => {
  const refused = (text, code, message) => assert.throws(() => compile(`${HEAD}${text}`), (error) => {
    assert.equal(error.code, code, `${text}: ${error.message}`);
    assert.match(error.message, message);
    return true;
  });
  refused('latch high on sea > 30s off true;', 'TYPE', /^2:19 > between a level and a duration/);
  refused('latch high on sea off true;', 'TYPE', /a flag expected, not a level/);
  refused('latch high on sea > 5 off true;', 'TYPE', /a level and a count/);
  refused('latch high on sea > 5km off true;', 'TYPE', /no unit km/);
  refused('latch high on true < false off true;', 'TYPE', /< between flags/);
  refused('latch high on high off true;', 'NAME', /high is no value declared above/);
  refused('let sea = 5cm;', 'NAME', /sea is declared twice/);
  refused('interlock sluice with sluice;', 'NAME', /interlocked with itself/);
  refused('interlock sluice with sea;', 'NAME', /sea is no gate/);
  refused('gate other travel 200 rest 1s;', 'RANGE', /1 to 100 notches/);
  refused('sensor other range 9cm to 9cm;', 'RANGE', /is empty/);
  refused('control sluice { } control sluice { }', 'NAME', /controlled twice/);
  refused('control sluice { }', 'NAME', /gate flush has no control/);
  refused('control sluice { when true then stop; }', 'SYNTAX', /open or close or hold expected, not stop/);
  refused('let when = 5cm;', 'SYNTAX', /a name expected, not when/);
  refused('let one = 5cm $ 2cm;', 'SYNTAX', /"\$" has no meaning/);
  refused('let one = (5cm', 'SYNTAX', /\) expected, not the end of the file/);
});

test('names that stand for names can grow without end, and the compiler stops them', () => {
  let text = `${HEAD}let a0 = sea + sea;`;
  for (let depth = 1; depth < 14; depth += 1) text += `let a${depth} = a${depth - 1} + a${depth - 1};`;
  assert.throws(() => compile(`${text}control sluice { when a13 > 0cm then open; }${REST}`), { code: 'TOO_LARGE' });
});

test('a damaged program ends in an error, never in a loop', () => {
  const program = (...bytes) => ({ code: Buffer.from(bytes) });
  const [jump] = OPCODES.JUMP;
  const [push] = OPCODES.PUSH;
  assert.throws(() => run(program(jump, 0, 0), 0, inputs()), { code: 'BUDGET' });
  assert.throws(() => run(program(push, 0, 0, 0, 1, jump, 0, 0), 0, inputs()), { code: 'STACK' });
  assert.throws(() => run(program(OPCODES.NOT[0]), 0, inputs()), { code: 'STACK' });
  assert.throws(() => run(program(99), 0, inputs()), { code: 'CODE' });
  assert.throws(() => run(program(push, 0), 0, inputs()), { code: 'CODE' });
});

test('the hash changes with the meaning of the rules and not with their looks', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'rules', 'basin.rules'), 'utf8');
  const { hash } = compile(source);
  assert.equal(compile(`# another day\n${source.replace(/ {2,}/g, ' ')}`).hash, hash);
  assert.notEqual(compile(source.replace('rest 40s', 'rest 41s')).hash, hash);
  assert.notEqual(compile(source.replace('640cm', '641cm')).hash, hash);
});
