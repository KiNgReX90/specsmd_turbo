'use strict';

/**
 * The review file of the breaker (run-review-breaker.cjs): the closed list of what it attacks, how long it goes on, and what
 * a finding of it owes. The rounds it stands in are run-review-breaker-round.test.cjs.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { ATTACK, BREAKER, attack, attacksOn, breaking, broken } = require('./run-review-breaker-fixture.cjs');
const { BRIEF, LEDGER, SPEC, parcel } = require('./run-review-decided-fixture.cjs');
const { write } = require('./review-fixture.cjs');
const { readForm } = require('./run-closed-form.cjs');
const { BREAKER_FINDING_KEYS, BREAKER_KEYS, breakerPath, parseBreaker, targetsOf, untaken } = require('./run-review-breaker.cjs');

const RULES = '0.1.86';
/** An item that judges the list of a carrier: two criteria, one edge case, one input. */
const FORMED = { spec: { input: 'program', form: {} } };
const TARGETS = ['criterion 1', 'criterion 2', 'edge 1', 'input carrier list'];

/** What the parser makes of `body` as the breaker's file of a-one, while it is being recorded unless `options` says so. */
function parsed(h, body, options = {}) {
  write(h.tree, BREAKER, body);
  return parseBreaker(h.tree, BREAKER, 'a-one', { recorded: false, rules: RULES, ...options });
}
/** The refusal of `body`. */
function refused(h, body, options) {
  let said = null;
  assert.throws(() => parsed(h, body, options), (error) => {
    said = error;
    return error.code === 'BAD_REVIEW';
  }, body);
  return said.message;
}

test('the targets are each criterion, each edge case and each input the closed form names, and nothing else', (t) => {
  const { tree } = parcel(FORMED);
  const text = fs.readFileSync(path.join(tree, SPEC), 'utf8');
  const targets = targetsOf(text, readForm(text));
  assert.deepEqual(targets.map(({ target }) => target), TARGETS);
  assert.deepEqual(targets.map(({ says }) => says), ['The page shows the name on the parcel', 'A parcel without a name shows `unknown`', 'A name of two words', 'written by the program of the carrier, version 4']);
  const own = '# Work Item: x\n\n## Acceptance Criteria\n\n- [ ] One\n- [ ] ~~Two~~ (gate: npm test)\n- [ ] Three\n\n## Edge Cases\n\nNone.\n\n## Out of Scope\n\nNone.\n';
  assert.deepEqual(targetsOf(own, readForm(own)).map(({ target }) => target), ['criterion 1', 'criterion 3'], 'a struck one promises nothing');
  assert.deepEqual(targetsOf('', readForm('')), []);
});

test('a file with every target attacked and nothing broken is clean, and its keys are the ones it is taught', () => {
  const h = parcel(FORMED);
  assert.equal(breakerPath('alpha', 'a-one'), BREAKER);
  assert.deepEqual(BREAKER_KEYS, ['item', 'verdict', 'attacks', 'findings']);
  assert.deepEqual(BREAKER_FINDING_KEYS, ['id', 'target', 'severity', 'ground', 'file', 'line', 'test', 'shown', 'fix']);
  const clean = parsed(h, breaking({ targets: TARGETS }));
  assert.deepEqual([clean.verdict, clean.findings, clean.files, clean.notes, clean.reviewer], ['clean', [], [], [], null]);
});

test('a finding holds its test word for word and reads as the others do', () => {
  const h = parcel(FORMED);
  const { findings: [finding] } = parsed(h, breaking({ targets: TARGETS, findings: [broken()] }));
  assert.equal(finding.test, "test('a dash stays', () => {\n  assert.equal(nameOf('Van-Dam'), 'Van-Dam');\n});");
  assert.equal(finding.evidence, finding.shown, 'every reader of a finding reads what it showed');
  assert.deepEqual([finding.id, finding.target, finding.severity, finding.ground], ['B1', 'criterion 1', 'major', 'form']);
});

test('a finding without its test text is refused, and so is one that only says where the test stood', () => {
  const h = parcel(FORMED);
  const body = (finding) => breaking({ targets: TARGETS, findings: [finding] });
  assert.match(refused(h, body(broken({ test: null }))), /breaker\/a-one\.yaml: findings entry 1 has no test\b/);
  for (const where of ['src/a.test.ts', '"`src/a.test.ts` :: a dash stays"', 'src/a.test.ts :: a dash stays']) {
    assert.match(refused(h, body(broken({ test: where }))), /findings entry 1 test names where a test stood, and the copy it stood in is removed: write its whole text/, where);
  }
  const copy = `${h.tree}-review-a-one-breaker`;
  assert.match(refused(h, body(broken({ test: `|\n      const file = '${copy}/src/a.ts';\n      assert.ok(file);` }))), /findings entry 1 test names your copy of the tree by its path, which is removed at the record/);
});

test('an input the closed form does not name is no target, and neither is any other that the item does not hold', () => {
  const h = parcel(FORMED);
  for (const target of ['input fax of the carrier', 'criterion 3', 'edge 2', 'the whole page']) {
    const said = refused(h, breaking({ targets: TARGETS, findings: [broken({ target })] }));
    assert.match(said, /findings entry 1 names .* as its target, and the item's targets are criterion 1, criterion 2, edge 1, input carrier list/, target);
    assert.match(said, /an input its closed form does not name is no finding/);
  }
  assert.match(refused(h, breaking({ targets: [...TARGETS, 'input fax of the carrier'] })), /attacks entry 5 names input fax of the carrier as its target/);
  parsed(h, breaking({ targets: ['criterion 1', 'criterion 2', 'edge 1', 'input `Carrier  List`'], findings: [broken({ target: 'input `carrier list`' })] }));
});

test('two inputs whose names differ in their capitals alone are two targets', () => {
  const h = parcel({ spec: { input: 'program', form: { Input: '- Carrier list: written by the carrier, version 4\n- carrier list: written by the shop, version 2' } } });
  const both = [...TARGETS.slice(0, 3), 'input Carrier list', 'input carrier list'];
  const { findings: [finding] } = parsed(h, breaking({ targets: both, findings: [broken({ target: 'input Carrier list' })] }));
  assert.equal(finding.target, 'input Carrier list');
  assert.match(refused(h, breaking({ targets: both.slice(0, 4) })), /attacks has no entry for input carrier list: /);
});

test('a finding names the place in the code, and a file of the plan is none', () => {
  const h = parcel(FORMED);
  for (const file of [SPEC, BRIEF, LEDGER, `./${SPEC}`]) {
    const said = refused(h, breaking({ targets: TARGETS, findings: [broken({ file })] }));
    assert.match(said, /findings entry 1 names \S+, a file of the plan, which no test breaks: file and line name the place in the code that goes wrong\./, file);
  }
});

test('each target is attacked until its budget is spent, which grows with the grade of the item', () => {
  for (const [grade, budget] of [['low', 3], ['medium', 5], ['high', 8]]) {
    const h = parcel(FORMED);
    write(h.tree, LEDGER, fs.readFileSync(path.join(h.tree, LEDGER), 'utf8').replace('complexity: low', `complexity: ${grade}`));
    parsed(h, breaking({ attacks: attacksOn(TARGETS, budget) }));
    const short = refused(h, breaking({ attacks: [...attacksOn(TARGETS.slice(1), budget), attack('criterion 1', budget - 1)] }));
    assert.match(short, new RegExp(`attacks entry 4 \\(criterion 1\\) counts ${budget - 1} of the ${budget} attacks a ${grade} item gets per target: go on with it, or write under tried the forms of attack you know for it`));
    parsed(h, breaking({ attacks: [...attacksOn(TARGETS.slice(1), budget), attack('criterion 1', 1, 'the empty name, one of two words')] }));
    parsed(h, breaking({ attacks: [...attacksOn(TARGETS.slice(1), budget), attack('criterion 1', 0, '[the empty name, one of two words]')] }));
  }
});

test('a target without an entry, one counted twice and a count that is no number are refused', () => {
  const h = parcel(FORMED);
  assert.match(refused(h, breaking({ targets: ['criterion 1', 'edge 1'] })), /attacks has no entry for criterion 2, input carrier list: attack each target and count what you tried/);
  assert.match(refused(h, breaking({ attacks: [] })), /attacks has no entry for criterion 1, criterion 2, edge 1, input carrier list/);
  assert.match(refused(h, breaking({ targets: [...TARGETS, 'criterion 1'] })), /attacks entry 5 names criterion 1, which entry 1 counts already/);
  assert.match(refused(h, breaking({ attacks: [...attacksOn(TARGETS.slice(1)), attack('criterion 1', 'many')] })), /attacks entry 4 count must be the number of attacks made, not many/);
  assert.match(refused(h, breaking({ attacks: [...attacksOn(TARGETS.slice(1)), attack('criterion 1', 1, '[]')] })), /attacks entry 4 \(criterion 1\) counts 1 of the 3/);
});

test('each finding says by what ground it sends the item back, out of those a breaker may name', () => {
  const h = parcel(FORMED);
  const body = (also) => breaking({ targets: TARGETS, findings: [broken(also)] });
  for (const ground of ['check', 'form', 'maker', 'program', 'outsider']) parsed(h, body({ ground }));
  parsed(h, body({ ground: 'secret', where: 'name' }));
  for (const severity of ['major', 'minor']) {
    assert.match(refused(h, body({ severity, ground: null })), new RegExp(`findings entry 1 has no ground, and a ${severity} names why it sends the item back: check, form, maker, program, outsider or secret\\.`));
  }
  for (const ground of ['world', 'plan', 'taste']) {
    assert.match(refused(h, body({ ground })), new RegExp(`findings entry 1 ground reads ${ground}; it must be check, form, maker, program, outsider or secret\\.`));
  }
  assert.match(refused(h, body({ ground: 'secret' })), /ground reads secret and the finding has no where/);
  const own = parcel();
  const said = refused(own, breaking({ targets: TARGETS.slice(0, 3), findings: [broken()] }));
  assert.match(said, /ground reads form, and the item has no closed form that says what may come back; it must be check, maker, program, outsider or secret\./);
});

test('the file is held to its schema: its item, its verdict, its ids and no key of another lens', () => {
  const h = parcel(FORMED);
  const whole = breaking({ targets: TARGETS, findings: [broken()] });
  assert.match(refused(h, whole.replace('item: a-one', 'item: a-two')), /item reads a-two, and this is the review of a-one/);
  assert.match(refused(h, whole.replace('verdict: fix', 'verdict: broken')), /verdict must be clean or fix/);
  assert.match(refused(h, whole.replace('verdict: fix', 'verdict: clean')), /verdict clean with 1 finding/);
  assert.match(refused(h, whole.replace('id: B1', 'id: Q1')), /findings entry 1 id reads Q1; the breaker's finding ids run B1, B2 and on/);
  assert.match(refused(h, breaking({ targets: TARGETS, findings: [broken(), broken()] })), /findings entry 2 repeats the id B1/);
  assert.match(refused(h, `${whole}files: [src/a.ts]\n`), /unknown key files: the breaker's file holds item, verdict, attacks, findings only/);
  assert.match(refused(h, `${whole}commit: abc1234\n`), /commit is written when the review is recorded, so drop it/);
  assert.match(refused(h, breaking({ targets: TARGETS, findings: [broken({ mutant: '1' })] })), /findings entry 1 names a mutant; the contract lens proposes those/);
  assert.match(refused(h, breaking({ targets: TARGETS, findings: [broken({ file: '../other/a.ts' })] })), /findings entry 1 names \.\.\/other\/a\.ts, a path outside the tree/);
  assert.match(refused(h, '- nothing\n'), /the breaker's file is a map of item, verdict, attacks, findings/);
});

test('an attack nobody can say who makes goes under notes, as in any lens file', () => {
  const h = parcel(FORMED);
  const note = 'notes:\n  - file: src/a.ts\n    line: 1\n    evidence: a name of a thousand signs is cut\n    harm: low\n';
  assert.deepEqual(parsed(h, `${breaking({ targets: TARGETS })}${note}`).notes.map(({ harm }) => harm), ['low']);
});

test('a file on record reads as it was written, whatever the item says since', () => {
  const h = parcel(FORMED);
  const signed = `${breaking({ targets: ['criterion 9'], findings: [broken({ target: 'criterion 9', ground: 'world' })] })}tree: ${'0'.repeat(64)}\ncommit: abc1234\nreviewer: brk-1\n`;
  const read = parsed(h, signed, { recorded: true });
  assert.deepEqual([read.verdict, read.reviewer, read.findings.length], ['fix', 'brk-1', 1]);
  assert.equal(parsed(h, signed.replace('file: src/a.ts', `file: ${SPEC}`), { recorded: true }).findings[0].file, SPEC);
});

// --- its tests in the item ------------------------------------------------------------------------

test('a test stands in the item in one piece, or with the lines that import at their own place, and in no other way', () => {
  const h = parcel(FORMED);
  const file = 'src/a2.test.ts';
  const left = (test, body) => {
    write(h.tree, file, body);
    return untaken(h.tree, [{ id: 'B1', target: 'criterion 1', test }], [file, 'src/gone.test.ts']);
  };
  const [own, asked] = ["import { nameOf } from './a';", "const { nameOf } = require('./a');"];
  const head = "import test from 'node:test';\n";
  for (const [test, body] of [
    [ATTACK, `${head}\n${ATTACK.replace(/^/gm, '  ')}`],
    [`${own}\n\n${ATTACK}`, `${head}${own}\n\ntest('one', () => {});\n\n${ATTACK}`],
    [`${asked}\n${ATTACK}`, `${asked}\n${head}\n${ATTACK}`],
    ['from shop import name_of\n\ndef test_dash():\n    assert name_of("Van-Dam") == "Van-Dam"\n', 'import os\nfrom shop import name_of\n\nX = 1\n\ndef test_dash():\n    assert name_of("Van-Dam") == "Van-Dam"\n'],
    ['import shop\nimport parcels\n', 'import parcels\nX = 1\nimport shop\n'],
  ]) assert.deepEqual(left(test, body), [], body);
  for (const [test, body, why] of [
    [`${own}\n\n${ATTACK}`, `const nameOf = () => 'Van-Dam';\n\n${ATTACK}`, 'another part than the one it imports'],
    [`${own}\n\n${ATTACK}`, `// ${own}\nconst nameOf = () => 'Van-Dam';\n\n${ATTACK}`, 'its import is a remark'],
    [`${own}\n\n${ATTACK}`, `${own}\n\n${ATTACK.replace("'Van-Dam');", "'Van');")}`, 'another outcome'],
    [ATTACK, ATTACK.replace('=> {\n', `=> {\n  ${asked.replace('./a', './stand-in')}\n`), 'an import it does not hold'],
    ['import shop\n', 'X = 1\n', 'nothing of it'],
  ]) assert.deepEqual(left(test, body), ['B1'], why);
});
