'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { SimDisk } = require('../sim/disk');
const { InvariantError } = require('../sim/invariants');
const { Random } = require('../sim/random');
const { World } = require('../sim/world');
const { compile } = require('../src/rules/compiler');

const program = compile(fs.readFileSync(path.join(__dirname, '..', 'rules', 'basin.rules'), 'utf8'));

function traceOf(seed) {
  const lines = [];
  new World({ seed, minutes: 4, program, trace: (line) => lines.push(line) }).run();
  return lines;
}

test('a seed gives the same run every time, and another seed another one', () => {
  const lines = traceOf(11);
  assert.ok(lines.length > 20);
  assert.deepEqual(traceOf(11), lines);
  assert.notDeepEqual(traceOf(12), lines);
});

test('a power cut keeps what was synced, and a random part of the rest', () => {
  const lengths = new Set();
  for (let seed = 1; seed <= 40; seed += 1) {
    const disk = new SimDisk();
    disk.append('file', Buffer.from('safe'));
    disk.sync('file');
    disk.append('file', Buffer.from('later'));
    disk.crash(new Random(seed));
    const left = disk.read('file').toString();
    assert.match(left, /^safe(l|la|lat|late|later)?\0*$/);
    lengths.add(left.length);
  }
  assert.ok(lengths.size > 3);
});

test('the simulator sees a gate that is moved behind the back of the controllers', () => {
  const world = new World({ seed: 5, minutes: 6, program, cutAt: 0 });
  world.after(120000, () => { world.drive.gates.sluice.position ^= 1; });
  assert.throws(() => world.run(), InvariantError);
});
