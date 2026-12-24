'use strict';

// A printed line may name the runner by its own path, and a host names a tree after its intent. A test that refuses a
// word anywhere in the output then reads the tree's name as something the runner said, and an intent with that word in
// its name has a red suite no change of its own can clear. The suites that refuse a word a path can hold run here from
// a folder whose name holds every one of them. A new suite of that kind joins WORDS and SUITES.

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { tempDir } = require('./test-temp.cjs');

const WORDS = ['real-app', 'windows', 'settled', 'resume', 'reviewer-quality', 'paths-file'];
const FLOW = path.resolve(__dirname, '../../../../..');
const SUITES = ['run-lanes-one', 'run-pipe', 'run-real-app-dispatch', 'run-review-quality', 'run-review-settle', 'run-review-warm'];

test('a suite that refuses a word in printed output passes in a tree whose path holds that word', () => {
  const home = path.join(tempDir('inferno-words-'), `host-${WORDS.join('-')}-tests`);
  fs.symlinkSync(FLOW, home);
  // Node resolves a link by default, and the runner would then print the folder behind it.
  const env = { ...process.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS || ''} --preserve-symlinks --preserve-symlinks-main`.trim() };
  // A runner that inherits this answers its parent in another format, and its exit says nothing.
  delete env.NODE_TEST_CONTEXT;
  const scripts = path.join(home, path.relative(FLOW, __dirname));
  const printed = spawnSync(process.execPath, ['-p', `require(${JSON.stringify(path.join(scripts, 'run-call.cjs'))}).gateWaitCall('/tree')`], { encoding: 'utf8', env });
  assert.ok(printed.stdout.startsWith(`node ${scripts}/run.cjs gate --wait `), `the runner names itself by the folder it runs from: ${printed.stdout}${printed.stderr}`);
  const suites = SUITES.map((name) => path.join(scripts, `${name}.test.cjs`));
  const result = spawnSync(process.execPath, ['--test', '--test-reporter=spec', ...suites], { encoding: 'utf8', env, maxBuffer: 64 * 1024 * 1024 });
  assert.equal(result.status, 0, result.stdout.slice(Math.max(0, result.stdout.indexOf('failing tests:'))) + result.stderr);
});
