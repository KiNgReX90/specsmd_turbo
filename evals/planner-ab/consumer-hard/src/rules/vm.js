'use strict';

/**
 * The stack machine that runs compiled rules. It has no loop instruction, but a jump may point
 * back in a damaged program, so every run has a budget of steps and a depth of stack it cannot
 * pass. A run changes nothing outside itself: it returns the latches as they should be and what
 * each gate should do, and the caller journals the difference.
 */

const { DECODE } = require('./opcodes');

const STEP_BUDGET = 4096;
const STACK_DEPTH = 64;

class MachineError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/**
 * Runs `program` from `entry`. `inputs` holds the sensor levels, the latches and the gates by
 * index, each gate with its position, whether it is moving, how long it is idle and whether it
 * is closed for its interlocks; `opening` is the direction a guard is asked about.
 */
function run(program, entry, inputs) {
  const { code } = program;
  const latches = [...inputs.latches];
  const wants = new Map();
  const stack = [];
  let at = entry;

  const push = (value) => {
    if (stack.length === STACK_DEPTH) throw new MachineError('STACK', 'the stack is full');
    stack.push(Number(value));
  };
  const pop = () => {
    if (stack.length === 0) throw new MachineError('STACK', 'the stack is empty');
    return stack.pop();
  };
  const two = (combine) => {
    const right = pop();
    push(combine(pop(), right));
  };

  for (let steps = 0; steps < STEP_BUDGET; steps += 1) {
    const instruction = DECODE[code[at]];
    if (!instruction || at + 1 + instruction.size > code.length) throw new MachineError('CODE', `no instruction at ${at}`);
    const operand = instruction.size === 0 ? 0 : code.readUIntBE(at + 1, instruction.size);
    at += 1 + instruction.size;
    switch (instruction.name) {
      case 'HALT': return { latches, wants, top: stack.at(-1) ?? 0 };
      case 'PUSH': push(operand); break;
      case 'SENSOR': push(inputs.levels[operand]); break;
      case 'LATCH': push(latches[operand]); break;
      case 'SET_LATCH': latches[operand] = pop() !== 0; break;
      case 'POSITION': push(inputs.gates[operand].position); break;
      case 'MOVING': push(inputs.gates[operand].moving); break;
      case 'IDLE': push(inputs.gates[operand].idle); break;
      case 'CLOSED': push(inputs.gates[operand].closed); break;
      case 'OPENING': push(inputs.opening); break;
      case 'ADD': two((left, right) => left + right); break;
      case 'SUB': two((left, right) => left - right); break;
      case 'LT': two((left, right) => left < right); break;
      case 'LE': two((left, right) => left <= right); break;
      case 'EQ': two((left, right) => left === right); break;
      case 'NOT': push(pop() === 0); break;
      case 'JUMP': at = operand; break;
      case 'JUMP_IF_FALSE': if (pop() === 0) at = operand; break;
      case 'WANT_OPEN': wants.set(operand, 'open'); break;
      case 'WANT_CLOSE': wants.set(operand, 'close'); break;
      default: throw new MachineError('CODE', `${instruction.name} is not built`);
    }
  }
  throw new MachineError('BUDGET', `the rules did not end in ${STEP_BUDGET} steps`);
}

module.exports = { STEP_BUDGET, MachineError, run };
