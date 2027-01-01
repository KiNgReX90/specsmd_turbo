'use strict';

/** Test fixtures for the breaker: the file it writes for a-one of run-review-decided-fixture.cjs, and its findings. */

const BREAKER = '.specs-inferno/intents/alpha/reviews/breaker/a-one.yaml';

/** The test of an attack that broke a-one, as it stands under `test` and as the builder takes it into the item. */
const ATTACK = "test('a dash stays', () => {\n  assert.equal(nameOf('Van-Dam'), 'Van-Dam');\n});\n";
const asBlock = (text) => `|\n${text.trimEnd().split('\n').map((line) => `      ${line}`).join('\n')}`;

/** A finding of the breaker; a key set to null is left out. */
const broken = (also = {}) => ({
  id: 'B1', target: 'criterion 1', severity: 'major', ground: 'form', file: 'src/a.ts', line: 1, test: asBlock(ATTACK),
  shown: 'the name Van-Dam comes out as Van', fix: 'keep the whole name of the row', ...also,
});

/** One entry of `attacks`: how often a target was attacked, and what was tried where that is less than its budget. */
const attack = (target, count, tried = null) => ({ target, count, ...(tried === null ? {} : { tried }) });
const attacksOn = (targets, count = 3) => targets.map((target) => attack(target, count));

const asList = (key, entries) => (entries.length === 0 ? `${key}: []\n` : `${key}:\n${entries.map((entry) =>
  `  - ${Object.entries(entry).filter(([, value]) => value !== null).map(([name, value]) => `${name}: ${value}`).join('\n    ')}\n`).join('')}`);

/** The breaker's file for a-one: every target of `targets` attacked as often as a low item asks, unless `attacks` says so itself. */
const breaking = ({ targets = ['criterion 1', 'criterion 2', 'edge 1'], attacks = attacksOn(targets), findings = [] } = {}) =>
  `item: a-one\nverdict: ${findings.length > 0 ? 'fix' : 'clean'}\n${asList('attacks', attacks)}${asList('findings', findings)}`;

module.exports = { ATTACK, BREAKER, asBlock, attack, attacksOn, breaking, broken };
