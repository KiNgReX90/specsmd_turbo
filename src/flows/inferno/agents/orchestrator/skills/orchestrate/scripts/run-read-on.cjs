'use strict';

/**
 * Reading a file another process still writes, over the passes of a wait: each read takes only what
 * the file gained since the last one, so a log that grew for hours costs a pass next to nothing.
 */

const fs = require('fs');

const NEWLINE = 0x0a;

/** The bytes of `file` from `offset` to its end, `cut` when it is shorter than that, null when it cannot be read. */
function bytesFrom(file, offset) {
  let handle;
  try {
    handle = fs.openSync(file, 'r');
    const { size } = fs.fstatSync(handle);
    if (size < offset) return { cut: true };
    const bytes = Buffer.alloc(size - offset);
    let filled = 0;
    while (filled < bytes.length) {
      const took = fs.readSync(handle, bytes, filled, bytes.length - filled, offset + filled);
      if (took === 0) break;
      filled += took;
    }
    return { bytes: bytes.subarray(0, filled) };
  } catch (error) {
    return null;
  } finally {
    if (handle !== undefined) fs.closeSync(handle);
  }
}

/**
 * A reader of one file at a time: `(file)` gives `lines`, the whole lines it gained since the last
 * read, `open`, the line still being written as it stands, which the next read gives again whole, and
 * `anew`, whether it read from the start: a first read, another file, or one that was cut shorter.
 * Null when the file cannot be read.
 */
function lineReader() {
  let at = { file: null, offset: 0, open: Buffer.alloc(0) };
  return function read(file) {
    const anew = at.file !== file;
    if (anew) at = { file, offset: 0, open: Buffer.alloc(0) };
    const gained = bytesFrom(file, at.offset);
    if (gained && gained.cut) {
      at.file = null;
      return read(file);
    }
    if (!gained) {
      if (anew) at.file = null;
      return null;
    }
    // Split on the byte and not in the text, so a character two reads share is decoded whole.
    const bytes = Buffer.concat([at.open, gained.bytes]);
    const end = bytes.lastIndexOf(NEWLINE) + 1;
    at.offset += gained.bytes.length;
    at.open = bytes.subarray(end);
    return { lines: bytes.subarray(0, end).toString('utf8').split(/\r?\n/).slice(0, -1), open: at.open.toString('utf8'), anew };
  };
}

module.exports = { lineReader };
