'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { TYPES, encodeRecord } = require('../src/journal/records');
const { MESSAGES } = require('../src/wire/messages');

const read = (name) => fs.readFileSync(path.join(__dirname, '..', 'docs', name), 'utf8');

test('the journal format document names every record type the code writes, and no other', () => {
  const found = [...read('journal-format.md').matchAll(/^\| (\d+) \| `([\w-]+)` \| (\d+) \|/gm)];
  const rows = found.map(([, id, name, version]) => [name, Number(id), Number(version)]);
  assert.deepEqual(rows, Object.entries(TYPES).map(([name, { id, version }]) => [name, id, version]));
  assert.equal(encodeRecord({ type: 'lead', node: 'north', at: 1 }).id, rows[0][1]);
});

test('the wire protocol document names every message type, and no other', () => {
  const rows = [...read('wire-protocol.md').matchAll(/^\| (\d+) \| `([\w-]+)` \| (?:leader|follower) \|/gm)].map(([, id, name]) => [name, Number(id)]);
  assert.deepEqual(rows, Object.entries(MESSAGES).map(([name, { id }]) => [name, id]));
});
