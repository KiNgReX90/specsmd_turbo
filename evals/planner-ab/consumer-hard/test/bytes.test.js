'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { Reader, Writer } = require('../src/bytes');
const { crc32 } = require('../src/crc32');

test('what a writer writes a reader reads back', () => {
  const bytes = new Writer().u8(7).u16(65535).u32(4294967295).u48(1767603600000).flag(true).text('storm gate').blob(Buffer.from([1, 2])).done();
  const from = new Reader(bytes);
  assert.deepEqual([from.u8(), from.u16(), from.u32(), from.u48(), from.flag(), from.text()], [7, 65535, 4294967295, 1767603600000, true, 'storm gate']);
  assert.deepEqual(from.end(from.blob()), Buffer.from([1, 2]));
});

test('a value that does not fit its field is refused, never cut', () => {
  assert.throws(() => new Writer().u8(256), { code: 'FIELD' });
  assert.throws(() => new Writer().u16(-1), { code: 'FIELD' });
  assert.throws(() => new Writer().u32(1.5), { code: 'FIELD' });
  assert.throws(() => new Writer().text('x'.repeat(256)), { code: 'FIELD' });
});

test('a reader refuses a body that is too short or too long', () => {
  assert.throws(() => new Reader(Buffer.from([1])).u16(), { code: 'SHORT' });
  assert.throws(() => new Reader(Buffer.from([1, 2])).end(), { code: 'LONG' });
  assert.throws(() => new Reader(Buffer.from([2])).flag(), { code: 'FIELD' });
});

test('the checksum is CRC-32 and goes on from an earlier one', () => {
  assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926);
  assert.equal(crc32(Buffer.from('6789'), crc32(Buffer.from('12345'))), 0xcbf43926);
});
