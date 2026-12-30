'use strict';
// The journal of a fixture's cache folder, for the suites that read what a call left in it (run-journal.cjs).
const fs = require('node:fs');
const path = require('node:path');

const folderOf = (cache, name = 'app') => path.join(cache, 'specsmd-inferno', name, 'journal');

/** Every journalled line of a cache folder, in the order written. */
function entries(cache, name) {
  const dir = folderOf(cache, name);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).sort().flatMap((file) => fs.readFileSync(path.join(dir, file), 'utf8').trimEnd().split('\n').map((line) => JSON.parse(line)));
}

const callsOf = (cache, step) => entries(cache).filter((entry) => entry.event === 'call' && entry.step === step);

module.exports = { callsOf, entries, folderOf };
