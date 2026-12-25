'use strict';

/**
 * The disk as the journal sees it, on a real folder. The simulator has the same interface in
 * sim/disk.js, with crashes. What the callers rely on:
 *
 * - `append` and `truncate` are on the disk only after `sync` of that file.
 * - `replace` puts a whole file in place at once: after a crash the old or the new one is there.
 * - `remove` is on the disk when it returns.
 *
 * An error of the disk is not handled anywhere: it ends the process, and the next start recovers.
 */

const fs = require('node:fs');
const path = require('node:path');

class FileDisk {
  constructor(folder) {
    this.folder = folder;
    fs.mkdirSync(folder, { recursive: true });
  }

  path(name) { return path.join(this.folder, name); }

  list() { return fs.readdirSync(this.folder).filter((name) => !name.endsWith('.new')).sort(); }

  read(name, at = 0, size = fs.statSync(this.path(name)).size - at) {
    return this.using(name, 'r', (handle) => {
      const bytes = Buffer.alloc(size);
      return bytes.subarray(0, fs.readSync(handle, bytes, 0, size, at));
    });
  }

  append(name, bytes) {
    const fresh = !fs.existsSync(this.path(name));
    this.using(name, 'a', (handle) => fs.writeFileSync(handle, bytes));
    if (fresh) this.syncFolder();
  }

  truncate(name, size) { fs.truncateSync(this.path(name), size); }

  sync(name) { this.using(name, 'r+', (handle) => fs.fsyncSync(handle)); }

  replace(name, bytes) {
    this.using(`${name}.new`, 'w', (handle) => {
      fs.writeFileSync(handle, bytes);
      fs.fsyncSync(handle);
    });
    fs.renameSync(this.path(`${name}.new`), this.path(name));
    this.syncFolder();
  }

  remove(name) {
    fs.rmSync(this.path(name));
    this.syncFolder();
  }

  syncFolder() { this.using('.', 'r', (handle) => fs.fsyncSync(handle)); }

  using(name, flags, action) {
    const handle = fs.openSync(this.path(name), flags);
    try {
      return action(handle);
    } finally {
      fs.closeSync(handle);
    }
  }
}

module.exports = { FileDisk };
