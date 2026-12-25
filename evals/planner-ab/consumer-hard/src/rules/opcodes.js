'use strict';

/**
 * The instructions of the rule machine: a number, and how many bytes its operand takes. An
 * operand is unsigned; PUSH takes a value, a jump an address, the rest an index into a table of
 * the program.
 */
const OPCODES = {
  HALT: [0, 0],
  PUSH: [1, 4],
  SENSOR: [2, 1],
  LATCH: [3, 1],
  SET_LATCH: [4, 1],
  POSITION: [5, 1],
  MOVING: [6, 1],
  IDLE: [7, 1],
  CLOSED: [8, 1],
  OPENING: [9, 0],
  ADD: [10, 0],
  SUB: [11, 0],
  LT: [12, 0],
  LE: [13, 0],
  EQ: [14, 0],
  NOT: [15, 0],
  JUMP: [16, 2],
  JUMP_IF_FALSE: [17, 2],
  WANT_OPEN: [18, 1],
  WANT_CLOSE: [19, 1],
};

/** Name and operand size by number. */
const DECODE = Object.entries(OPCODES).map(([name, [, size]]) => ({ name, size }));

module.exports = { OPCODES, DECODE };
