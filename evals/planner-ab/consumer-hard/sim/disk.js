'use strict';

/**
 * A disk in memory with the interface of src/disk/files.js, and with what a power cut does to
 * one: of the bytes that were not synced a random part is there afterwards, and the rest is
 * gone or reads as zeros. `point` is called before every write, and may throw to cut the power.
 */
class SimDisk {
  constructor(point = () => {}) {
    this.point = point;
    /** Per file what a reader sees now, and what is safe. */
    this.files = new Map();
  }

  list() { return [...this.files.keys()].sort(); }

  read(name, at = 0, size = this.files.get(name).now.length - at) { return Buffer.from(this.files.get(name).now.subarray(at, at + size)); }

  append(name, bytes) {
    this.point('append');
    const file = this.files.get(name) ?? { now: Buffer.alloc(0), safe: Buffer.alloc(0) };
    this.files.set(name, { ...file, now: Buffer.concat([file.now, bytes]) });
  }

  truncate(name, size) {
    this.point('truncate');
    const file = this.files.get(name);
    this.files.set(name, { ...file, now: file.now.subarray(0, size) });
  }

  sync(name) {
    this.point('sync');
    this.files.get(name).safe = this.files.get(name).now;
  }

  replace(name, bytes) {
    this.point('replace');
    this.files.set(name, { now: bytes, safe: bytes });
  }

  remove(name) {
    this.point('remove');
    this.files.delete(name);
  }

  /** Cuts the power. Returns how many files were left torn. */
  crash(random) {
    let torn = 0;
    for (const [name, { now, safe }] of this.files) {
      let left = safe;
      if (now.length > safe.length) {
        const kept = random.between(safe.length, now.length);
        const zeros = random.chance(0.3) ? now.length - kept : 0;
        left = Buffer.concat([now.subarray(0, kept), Buffer.alloc(zeros)]);
        if (left.length > safe.length && !left.equals(now)) torn += 1;
      } else if (now.length < safe.length && random.chance(0.5)) {
        left = now;
      }
      this.files.set(name, { now: left, safe: left });
    }
    return torn;
  }

  /** What a power cut that loses every unsynced byte would leave, as a disk of its own. */
  safeCopy() { return this.copy('safe'); }

  copy(side = 'now') {
    const disk = new SimDisk();
    for (const [name, file] of this.files) disk.files.set(name, { now: file[side], safe: file[side] });
    return disk;
  }
}

module.exports = { SimDisk };
