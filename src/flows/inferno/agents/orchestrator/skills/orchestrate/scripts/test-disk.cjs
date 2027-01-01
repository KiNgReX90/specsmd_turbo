'use strict';
// The disk every test host stands on. A review is printed only where the disk keeps its reserve free (run-review-room.cjs), and a
// machine or a CI runner that runs these suites may have less than that, which is no fault of what they test. So this file answers
// fs.statfsSync with room, for this process and, as a preload, for every node it starts. test-temp.cjs loads it, which every host is
// made through, and no script of the flow does. A test about a full disk says in FREE how many bytes are free.
const fs = require('node:fs');

const FREE = 'INFERNO_TEST_FREE';
const ROOM = 2 ** 42;
const { statfsSync } = fs;

fs.statfsSync = (...args) => {
  const read = statfsSync(...args);
  return { ...read, blocks: read.blocks || 1, bavail: Math.floor(Number(process.env[FREE] || ROOM) / read.bsize) };
};

const PRELOAD = `--require=${JSON.stringify(__filename)}`;
const given = process.env.NODE_OPTIONS || '';
if (!given.includes(PRELOAD)) process.env.NODE_OPTIONS = `${given} ${PRELOAD}`.trim();

module.exports = { FREE };
