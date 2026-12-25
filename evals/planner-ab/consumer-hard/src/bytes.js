'use strict';

/**
 * The fields every binary format here is made of: the journal, the snapshot, the lease record,
 * the compiled rules and the line protocol. Numbers are big-endian and of a fixed width, a text
 * is one length byte and its UTF-8 bytes, a blob is two length bytes and its bytes. A field that
 * does not fit is refused, never cut.
 */

class FormatError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

class Writer {
  constructor() {
    this.parts = [];
  }

  int(value, size) {
    if (!Number.isInteger(value) || value < 0 || value >= 2 ** (8 * size)) throw new FormatError('FIELD', `${value} does not fit in ${size} bytes`);
    const part = Buffer.alloc(size);
    part.writeUIntBE(value, 0, size);
    return this.raw(part);
  }

  u8(value) { return this.int(value, 1); }
  u16(value) { return this.int(value, 2); }
  u32(value) { return this.int(value, 4); }
  /** A time in milliseconds. */
  u48(value) { return this.int(value, 6); }
  flag(value) { return this.u8(value ? 1 : 0); }
  text(value) {
    const bytes = Buffer.from(value, 'utf8');
    return this.u8(bytes.length).raw(bytes);
  }
  blob(bytes) { return this.u16(bytes.length).raw(bytes); }
  raw(part) {
    this.parts.push(part);
    return this;
  }

  done() { return Buffer.concat(this.parts); }
}

class Reader {
  constructor(bytes, at = 0) {
    this.bytes = bytes;
    this.at = at;
  }

  take(size) {
    if (this.at + size > this.bytes.length) throw new FormatError('SHORT', `${size} bytes wanted at ${this.at} of ${this.bytes.length}`);
    this.at += size;
    return this.bytes.subarray(this.at - size, this.at);
  }

  int(size) { return this.take(size).readUIntBE(0, size); }
  u8() { return this.int(1); }
  u16() { return this.int(2); }
  u32() { return this.int(4); }
  u48() { return this.int(6); }
  flag() {
    const value = this.u8();
    if (value > 1) throw new FormatError('FIELD', `${value} is no flag`);
    return value === 1;
  }
  text() { return this.take(this.u8()).toString('utf8'); }
  blob() { return Buffer.from(this.take(this.u16())); }

  /** The value read, once every byte is used: a longer body is another version, never padding. */
  end(value) {
    if (this.at !== this.bytes.length) throw new FormatError('LONG', `${this.bytes.length - this.at} bytes left over`);
    return value;
  }
}

module.exports = { FormatError, Writer, Reader };
