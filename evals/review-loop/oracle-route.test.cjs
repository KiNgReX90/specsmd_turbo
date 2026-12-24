'use strict';

// The readout counts first and second oracle asks from the dispatch log lines run.cjs writes.
// These cases hold the two together: a line dispatch-log writes for a question, for the same
// question once more and for another one reads back as the ask it was. They live here, beside the
// readout, because a host installs the flow scripts and never this folder.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { oracleEntry } = require('./measure.cjs');

const S = path.join(__dirname, '..', '..', 'src', 'flows', 'inferno', 'agents', 'orchestrator', 'skills', 'orchestrate', 'scripts');
const { repo, run } = require(path.join(S, 'run-fixture.cjs'));

const ask = (fixture, extra = []) => {
  const result = run(fixture, ['dispatch-log', 'alpha', '--tier', 'oracle', '--item', 'a-one', ...extra, '--json']);
  assert.equal(result.code, 0, result.out + result.err);
  return JSON.parse(result.out);
};
const logLines = (file) => fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);

test('the readout reads the same question once more as a second ask, and another question as a first', () => {
  const fixture = repo();
  const first = ask(fixture);
  ask(fixture, ['--again', first.dispatch_id]);
  ask(fixture, ['--new', 'the rounding, not the label']);
  assert.deepEqual(logLines(first.log).map(oracleEntry), [{ ask: 'first' }, { ask: 'second' }, { ask: 'first' }]);
});

test('the readout counts no builder dispatch as an oracle ask', () => {
  const fixture = repo();
  const builder = run(fixture, ['dispatch-log', 'alpha', '--item', 'a-one', '--tier', 'cheap', '--agent', 'builder', '--json']);
  assert.equal(builder.code, 0, builder.out + builder.err);
  const [line] = logLines(JSON.parse(builder.out).log);
  assert.equal(oracleEntry(line), null);
});
