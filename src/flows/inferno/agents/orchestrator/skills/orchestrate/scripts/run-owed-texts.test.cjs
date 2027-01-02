'use strict';

/**
 * A line of a closed set is closed by a run and never by reading (run-owed-runs.cjs). A text that ships and names a closed set, form or
 * list says so itself, since each role reads its own file and no other.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

/** The flow as it ships or as a host holds it: agents/orchestrator/skills/orchestrate/scripts lies five folders under it. */
const FLOW = path.resolve(__dirname, '..', '..', '..', '..', '..');
const CLOSED = /\bclosed[ -](?:sets?|forms?|lists?)\b/i;
const CLOSES = 'Close a line of a closed set by a run, red on a planted break and green on the code, never by reading; one that cannot run now is an owed run, no finding.';
/** What the readers hear of the same line: a dispatch of an intent that was planned before the rule lists none. */
const READS = CLOSES.replace('one that cannot run now is an owed run, no finding.', 'one that cannot run now is an owed run, no finding, where its dispatch lists one.');

const textsUnder = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const at = path.join(dir, entry.name);
  if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : textsUnder(at);
  return /\.(?:md|hbs)$/.test(entry.name) ? [at] : [];
});

test('every text of the flow that names a closed set, form or list says that a run closes its lines', () => {
  const naming = textsUnder(FLOW).map((file) => [path.relative(FLOW, file).split(path.sep).join('/'), fs.readFileSync(file, 'utf8')]).filter(([, text]) => CLOSED.test(text));
  const files = naming.map(([file]) => file);
  for (const one of ['agents/planner/agent.md', 'agents/planner/templates/work-item.md.hbs', 'agents/oracle/agent.md', 'agents/cross-check/agent.md']) assert.ok(files.includes(one), `${one}: ${files}`);
  assert.deepEqual(naming.filter(([, text]) => !/\bby a run\b/.test(text)).map(([file]) => file), []);
});

test('those who build, read and attack such a line are told so in one sentence, the readers of what their dispatch lists', () => {
  for (const [role, said] of [['builder', CLOSES], ['builder-cheap', CLOSES], ['builder-escalate', CLOSES], ['reviewer', READS], ['breaker', READS]]) {
    for (const file of [`agents/${role}/agent.md`, `commands/inferno-${role}.md`]) {
      assert.equal(fs.readFileSync(path.join(FLOW, file), 'utf8').split(said).length - 1, 1, file);
    }
  }
});
