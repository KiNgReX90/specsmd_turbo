'use strict';

// How often a call reads a whole commit to say what is proven on it (run-green.cjs), as git's own trace counts it.

const fs = require('node:fs');
const path = require('node:path');

const { tempDir } = require('./test-temp.cjs');

/** How many times `ask`, and each process it starts, lists every path of one commit. */
function commitReads(ask) {
  const trace = path.join(tempDir('inferno-green-trace-'), 'trace.json');
  process.env.GIT_TRACE2_EVENT = trace;
  try { ask(); } finally { delete process.env.GIT_TRACE2_EVENT; }
  return fs.readFileSync(trace, 'utf8').split('\n').filter((line) => /"event":"start".*"argv":\["[^"]*","ls-tree","-rz","[0-9a-f]{40}"\]/.test(line)).length;
}

module.exports = { commitReads };
