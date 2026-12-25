'use strict';

/**
 * Frames on the line between the two controllers, as docs/wire-protocol.md lays them down. The
 * line is a stream of bytes that may lose or damage any part of it, so the reader takes chunks
 * of any size, drops what does not check out and finds the next frame by its mark.
 */

const { Writer } = require('../bytes');
const { crc32 } = require('../crc32');

const MARK = Buffer.from([0xa5, 0x5a]);
/** The mark, the type and the length of the payload. */
const HEAD_BYTES = 5;
const CHECK_BYTES = 4;
const MAX_PAYLOAD = 2048;

function packFrame(type, payload) {
  if (payload.length > MAX_PAYLOAD) throw new RangeError(`a payload of ${payload.length} bytes is over ${MAX_PAYLOAD}`);
  const bytes = new Writer().raw(MARK).u8(type).blob(payload).done();
  return new Writer().raw(bytes).u32(crc32(bytes)).done();
}

class FrameReader {
  constructor() {
    this.left = Buffer.alloc(0);
  }

  /** The whole frames that `chunk` completes, each with its type and payload. */
  push(chunk) {
    let bytes = Buffer.concat([this.left, chunk]);
    const frames = [];
    for (;;) {
      const at = bytes.indexOf(MARK);
      if (at < 0) {
        // The last byte may be the first half of a mark.
        this.left = bytes.subarray(-1);
        return frames;
      }
      bytes = bytes.subarray(at);
      const size = bytes.length < HEAD_BYTES ? Infinity : HEAD_BYTES + bytes.readUInt16BE(3) + CHECK_BYTES;
      const sane = size === Infinity || size <= HEAD_BYTES + MAX_PAYLOAD + CHECK_BYTES;
      if (sane && size > bytes.length) {
        this.left = bytes;
        return frames;
      }
      const end = size - CHECK_BYTES;
      if (sane && crc32(bytes.subarray(0, end)) === bytes.readUInt32BE(end)) {
        frames.push({ type: bytes[2], payload: Buffer.from(bytes.subarray(HEAD_BYTES, end)) });
        bytes = bytes.subarray(size);
      } else {
        bytes = bytes.subarray(1);
      }
    }
  }
}

module.exports = { MAX_PAYLOAD, packFrame, FrameReader };
