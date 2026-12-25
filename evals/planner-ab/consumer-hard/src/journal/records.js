'use strict';

/**
 * What a journal record says, per type: its number, its version and its body, as
 * docs/journal-format.md lays them down. A type or version this table does not hold is refused
 * with UNKNOWN_RECORD, never skipped: a state that misses a record is not the state.
 */

const { FormatError, Reader, Writer } = require('../bytes');

const DIRECTIONS = ['close', 'open'];
/** How a run of a motor ended: at its target, short of it, or never begun. */
const RESULTS = ['done', 'short', 'not-run'];

const TYPES = {
  lead: {
    id: 1,
    version: 1,
    write: (to, { node, at }) => to.text(node).u48(at),
    read: (from) => ({ node: from.text(), at: from.u48() }),
  },
  rules: {
    id: 2,
    version: 1,
    write: (to, { hash, at }) => to.raw(Buffer.from(hash, 'hex')).u48(at),
    read: (from) => ({ hash: from.take(32).toString('hex'), at: from.u48() }),
  },
  survey: {
    id: 3,
    version: 1,
    write: (to, { gate, position, at }) => to.text(gate).u8(position).u48(at),
    read: (from) => ({ gate: from.text(), position: from.u8(), at: from.u48() }),
  },
  latch: {
    id: 4,
    version: 1,
    write: (to, { name, on, at }) => to.text(name).flag(on).u48(at),
    read: (from) => ({ name: from.text(), on: from.flag(), at: from.u48() }),
  },
  intent: {
    id: 5,
    version: 1,
    write: (to, { gate, direction, from, to: target, at }) => to.text(gate).u8(indexOf(DIRECTIONS, direction)).u8(from).u8(target).u48(at),
    read: (from) => ({ gate: from.text(), direction: nameOf(DIRECTIONS, from.u8()), from: from.u8(), to: from.u8(), at: from.u48() }),
  },
  outcome: {
    id: 6,
    version: 1,
    write: (to, { gate, intent, result, position, at }) => to.text(gate).u32(intent).u8(indexOf(RESULTS, result)).u8(position).u48(at),
    read: (from) => ({ gate: from.text(), intent: from.u32(), result: nameOf(RESULTS, from.u8()), position: from.u8(), at: from.u48() }),
  },
};

const BY_ID = new Map(Object.entries(TYPES).map(([type, codec]) => [codec.id, type]));

function indexOf(names, name) {
  const index = names.indexOf(name);
  if (index < 0) throw new FormatError('FIELD', `${name} is none of ${names.join(', ')}`);
  return index;
}

function nameOf(names, index) {
  if (index >= names.length) throw new FormatError('FIELD', `${index} stands for none of ${names.join(', ')}`);
  return names[index];
}

function encodeRecord(record) {
  const codec = TYPES[record.type];
  if (!codec) throw new FormatError('UNKNOWN_RECORD', `no record type ${record.type}`);
  return { id: codec.id, version: codec.version, body: codec.write(new Writer(), record).done() };
}

function decodeRecord({ id, version, body }) {
  const type = BY_ID.get(id);
  if (!type || TYPES[type].version !== version) throw new FormatError('UNKNOWN_RECORD', `no record type ${id} in version ${version}`);
  const from = new Reader(body);
  return from.end({ type, ...TYPES[type].read(from) });
}

module.exports = { TYPES, encodeRecord, decodeRecord };
