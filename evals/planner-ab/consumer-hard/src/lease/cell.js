'use strict';

/**
 * The lease cell of the drive cabinet: a few durable bytes that both controllers reach over the
 * field bus and that change only by compare-and-swap. The cell gives its bytes no meaning.
 */
class LeaseCell {
  constructor() {
    this.bytes = Buffer.alloc(0);
  }

  load() { return Buffer.from(this.bytes); }

  /** Puts `next` in place when the cell still holds `expected`, and says whether it did. */
  swap(expected, next) {
    if (!this.bytes.equals(expected)) return false;
    this.bytes = Buffer.from(next);
    return true;
  }
}

module.exports = { LeaseCell };
