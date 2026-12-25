'use strict';

/** CRC-32 (the IEEE polynomial). `seed` continues an earlier checksum, which is how the journal chains its records. */

const TABLE = new Uint32Array(256).map((_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
  return value >>> 0;
});

function crc32(bytes, seed = 0) {
  let crc = ~seed;
  for (const byte of bytes) crc = TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return ~crc >>> 0;
}

module.exports = { crc32 };
