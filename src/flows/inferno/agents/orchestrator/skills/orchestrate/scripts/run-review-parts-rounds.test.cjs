'use strict';

/**
 * The readers of a large item over its rounds (run-review-parts.cjs): a delta is measured and cut by the fix it reads, a red that
 * stops a round drops the parts of it, and what a round asks once, of one reader or of one criterion, is asked of one part.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const lib = require('./run-lib.cjs');
const { CART, CART_TEST, MAIL, MAIL_TEST, breaks, lensFile, odd, rows, shop, wrong } = require('./run-review-parts-fixture.cjs');
const { EDGES, SPEC, commit, finding, onRecord, sweeps } = require('./run-correction-fixture.cjs');
const { broken } = require('./run-review-breaker-fixture.cjs');
const { QUALITY_CONFIG } = require('./run-review-quality-fixture.cjs');
const { git } = require('./review-fixture.cjs');
const { writeFile } = require('./test-write.cjs');

const text = (one) => one.lines.join('\n');
const pending = (h, lens) => git(h.tree, ['status', '--porcelain', '--', lensFile(lens)]) !== '';
const doc = (h, lens) => lib.parseYaml(h.held(lens));
const findings = (...entries) => `findings:\n${entries.join('')}`;
const mutants = (...entries) => `mutants:\n${entries.join('')}`;
const copies = (h) => git(h.tree, ['worktree', 'list']).split('\n').map((line) => /-review-(a-one-\S+)/.exec(line)).filter(Boolean).map(([, name]) => name).sort();

/** A first round over two parts that ends in a fix, with a finding of each contract reader and one of the second quality reader. */
function corrected(h, { more = '' } = {}) {
  h.print();
  h.say('contract', 1, findings(wrong(CART, 3)) + more);
  h.say('contract', 2, findings(wrong(MAIL, 4)));
  h.say('quality', 2, findings(odd('Q1', MAIL, 7)));
  h.rest();
  const fix = h.record();
  assert.equal(fix.code, 2, fix.all);
  return fix;
}

test('a small fix has one reader per lens again, over the files of both parts, and its record takes one id', () => {
  const h = shop();
  corrected(h);
  h.change({ [CART]: rows('cart', 300).replace('cart2 = 2', 'cart2 = 3'), [MAIL]: rows('mail', 300).replace('mail3 = 3', 'mail3 = 4') }, 'corrected');
  const sent = h.print();
  for (const lens of ['contract', 'quality']) {
    assert.equal(sent[lens].length, 1, sent.out);
    assert.equal(sent[lens][0].file, path.join(h.tree, lensFile(lens)));
    assert.match(text(sent[lens][0]), /^ {2}previous /m);
    assert.deepEqual([...sent[lens][0].paths].sort(), ['src/a.ts', CART, CART_TEST, MAIL, MAIL_TEST].sort());
  }
  h.rest();
  const warm = h.call('--reviewer', 'contract-1-2', '--quality-reviewer', 'quality-2-1');
  assert.equal(warm.code, 2, warm.all);
  assert.match(warm.err, /ERROR \[WARM_REVIEWER\] refusing to record \S+a-one\.yaml under contract-1-2, whose id record [0-9a-f]+ of \S+reviews\/a-one\.yaml carries/);
  const done = h.record(2);
  assert.equal(done.code, 0, done.all);
  assert.match(h.held('contract'), /^reviewer: contract-2-1$/m);
});

test('a large fix is cut again, and each part answers the earlier findings of its own files', () => {
  const h = shop();
  corrected(h);
  h.change({ [CART]: rows('cart', 300).replaceAll(' = ', ' = 1'), [MAIL]: rows('mail', 300).replaceAll(' = ', ' = 2') }, 'corrected');
  const sent = h.print();
  const [cart, mail] = sent.contract.map(text);
  assert.match(cart, new RegExp(`^ {2}answers the earlier findings at ${CART}:3; `, 'm'));
  assert.match(mail, new RegExp(`^ {2}answers the earlier findings at ${MAIL}:4; `, 'm'));
  assert.match(text(sent.quality[0]), /^ {2}answers no earlier finding: /m);
  assert.match(text(sent.quality[1]), new RegExp(`^ {2}answers the earlier findings at ${MAIL}:7; `, 'm'));
  for (const one of [...sent.contract, ...sent.quality]) assert.match(text(one), new RegExp(`^ {2}read ${one.range}: `, 'm'));
  const all = sent.contract.flatMap(({ paths }) => paths);
  assert.equal(new Set(all).size, all.length, 'a file nobody changed since has one reader too');
  // The quality finding stands as it was and keeps its id, and a new one of the other part counts past it.
  h.say('quality', 1, findings(odd('Q1', CART, 9)));
  h.say('quality', 2, findings(odd('Q1', MAIL, 7)));
  h.rest();
  const done = h.record(2);
  assert.equal(done.code, 2, done.all);
  assert.deepEqual(doc(h, 'quality').findings.map(({ id, file }) => [id, file]), [['Q2', CART], ['Q1', MAIL]]);
  assert.match(h.held('contract'), /^reviewer: contract-2-1,contract-2-2$/m);
});

test('an id one of several readers of a round signed under is warm in the next one, whatever its place', () => {
  const h = shop();
  corrected(h);
  h.change({ [CART]: rows('cart', 300).replaceAll(' = ', ' = 1'), [MAIL]: rows('mail', 300).replaceAll(' = ', ' = 2') }, 'corrected');
  const sent = h.print();
  h.rest();
  const warm = h.call('--reviewer', 'contract-2-1,quality-1-2', '--quality-reviewer', 'quality-2-1,quality-2-2');
  assert.equal(warm.code, 2, warm.all);
  assert.match(warm.err, /ERROR \[WARM_REVIEWER\] refusing to record \S+a-one\.yaml under quality-1-2, /);
  assert.ok(sent.contract.every(({ file }) => warm.err.includes(file)), `the parts go too, or the next call joins them again\n${warm.err}`);
});

test('a file the change dropped has one reader of its lens too, and no reader lists it', () => {
  const h = shop({ files: { 'src/old.ts': rows('old', 30) } });
  h.change({ 'src/old.ts': null }, 'a-one drops it');
  const sent = h.print();
  for (const lens of ['contract', 'quality']) {
    assert.equal(sent[lens].length, 2, sent.out);
    assert.equal(sent[lens].filter((one) => one.lines.some((line) => /^ {2}gone .*src\/old\.ts/.test(line))).length, 1, sent.out);
    assert.ok(sent[lens].every(({ paths }) => !paths.includes('src/old.ts')));
  }
});

test('a fix on the plan of a split item goes to one reader per lens, counts no miss, and the item goes on to clean', () => {
  const h = shop();
  h.print();
  const planned = (why) => findings(wrong(SPEC, 8, 'major', why).replace('ground: check', 'ground: plan'));
  h.say('contract', 1, planned('the plan promises one name for every shop there is'));
  h.rest();
  const fix = h.record();
  assert.match(fix.out, /^review a-one fix, recorded at \S+ \(\S+, 1 miss\)$/m, fix.all);
  const plan = (to) => h.change({ [SPEC]: fs.readFileSync(path.join(h.tree, SPEC), 'utf8').replace(/The shop has one name.*/, to) }, 'the plan of a-one');
  plan('The shop has one name on each page');
  const sent = h.print();
  assert.deepEqual([sent.contract.length, sent.quality.length], [1, 1], sent.out);
  h.say('contract', 1, planned('a page is still no set with an end'));
  h.rest();
  const still = h.record(2);
  assert.match(still.out, /^review a-one fix, recorded at \S+ \(\S+, 1 miss\), plan reading, no miss$/m, still.all);
  plan('The shop has one name in the cart and in the mail');
  h.print();
  h.rest();
  const done = h.record(3);
  assert.equal(done.code, 0, done.all);
  assert.match(done.out, /^review a-one clean, /m);
});

test('a criterion whose mutant read no verdict is answered by the reader it went to, whose copy stays, and recorded under the same ids', () => {
  const h = shop();
  h.print();
  h.say('contract', 1, mutants(breaks(1, CART)));
  h.say('contract', 2, mutants(breaks(2, MAIL, { test: 'node checks/none.cjs' })));
  h.rest();
  const asked = h.record();
  assert.equal(asked.code, 0, asked.all);
  assert.match(asked.out, /^criterion 2 was part 2's of 2, whose reader is contract-1-2, and its copy \S+-review-a-one-contract-2 stays for the answer$/m);
  assert.deepEqual(copies(h), ['a-one-contract', 'a-one-contract-2']);
  const file = path.join(h.tree, lensFile('contract'));
  h.edit(file, (body) => body.replace('mutants:\n', `mutants:\n${breaks(2, MAIL)}`));
  const one = h.call('--reviewer', 'contract-1-1,contract-1-2');
  assert.equal(one.code, 0, one.all);
  assert.match(one.out, /mutants: 1 ran, 1 caught/);
  assert.deepEqual(copies(h), []);
});

// --- a round that stops -----------------------------------------------------------------------------

const RED = 'test ! -f ../red';

/** A host whose integrate is red while ../red stands, with a large item printed in parts. */
function stopped() {
  const h = shop({ sent: true, config: QUALITY_CONFIG.replace('    - echo integrate ran\n', `    - ${RED}\n`) });
  const first = h.print();
  const flag = path.join(path.dirname(h.fixture.root), 'red');
  writeFile(flag, 'the machine is away\n');
  return { h, first, flag };
}

test('a red that stops the readers drops what they wrote, and what one of them writes after it is nobody\'s', () => {
  const { h, first, flag } = stopped();
  const early = h.say('contract', 1, findings(wrong(CART, 3)));
  const red = h.at(['integrate']);
  assert.match(red.out, /^stop the readers of a-one, /m, red.all);
  h.correct({ [CART]: rows('cart', 300).replace('cart2 = 2', 'cart2 = 3') });
  fs.rmSync(flag);
  assert.equal(fs.existsSync(early), false, 'the dispatch of the correction lets them go');
  h.say('contract', 2, findings(wrong(MAIL, 4)));
  const late = h.say('quality', 2);
  const second = h.print();
  assert.equal(fs.existsSync(late), false, 'the next print starts with none');
  assert.equal(second.contract.length, 2);
  for (const one of second.contract) assert.match(text(one), new RegExp(`^ {2}read ${one.range}: `, 'm'));
  // One that says it read the stopped range is kept for who wants it, and its part is still to come.
  const body = h.body(first.contract[1], `read: ${first.contract[1].range}\n${findings(wrong(MAIL, 4))}`);
  writeFile(second.contract[1].file, body);
  h.say('contract', 1);
  const waits = h.record(2);
  assert.equal(waits.code, 3, waits.all);
  assert.match(waits.out, /^set aside \S+a-one-contract-2\.yaml: a reader that a red stopped wrote it/m);
  assert.match(waits.out, /^waiting on part 2 of 2 of the contract lens of a-one$/m);
  h.rest();
  const done = h.record(2);
  assert.equal(done.code, 0, done.all);
});

// --- what goes to one part ----------------------------------------------------------------------------

test('the closed-list line goes to the first contract reader alone, and a line a sweep left standing to the reader of its file', () => {
  const h = shop({ sent: true, limit: 200, spec: { edges: EDGES }, editable: ['src/**', 'docs/b.md'], files: { 'docs/b.md': 'docs\nA fault is open to exploitation.\n' } });
  sweeps(h.tree, 'exploit');
  h.correct({ 'docs/b.md': 'docs\nA fault in use by a thief is reported.\n' });
  onRecord(h.tree, { misses: 2, findings: [finding({ file: 'docs/b.md', repeat: 'true' })] });
  h.correct({
    'docs/b.md': 'docs\nA fault is reported.\n', 'src/list.test.ts': `${rows('of', 20)}// every text that holds it\n`,
    [CART]: rows('cart', 300).replaceAll(' = ', ' = 1'), [MAIL]: `${rows('mail', 300).replaceAll(' = ', ' = 2')}// no exploit\n`,
  }, { accept: ['--stays', JSON.stringify({ [MAIL]: { lines: 1, why: 'a comment of the code' } })] });
  const sent = h.print();
  assert.ok(sent.contract.length > 1, sent.out);
  assert.deepEqual(sent.contract.map((one) => one.lines.filter((line) => line.startsWith('  closed list: ')).length), sent.contract.map((_, at) => (at === 0 ? 1 : 0)));
  for (const lens of ['contract', 'quality']) {
    for (const one of sent[lens]) assert.equal(one.lines.some((line) => line.startsWith(`  stays ${MAIL}: `)), one.paths.includes(MAIL), text(one));
  }
});

test('the first contract reader plants the sentence for a closed-list test in a first round too, on a criterion of another part, which plants none', () => {
  const law = Array.from({ length: 51 }, (_, at) => `Rule ${at} on an exploit.\n`).join('');
  const h = shop({ files: { 'docs/law.md': law }, built: { 'src/list.test.ts': '// every text with exploit in it\n' } });
  sweeps(h.tree, 'exploit');
  writeFile(path.join(h.tree, SPEC), `${fs.readFileSync(path.join(h.tree, SPEC), 'utf8')}\n## Closed list\n\n- "Rule 1 on an exploit.": the law\n`);
  commit(h.tree, 'the closed list');
  const sent = h.print();
  assert.deepEqual(sent.contract.map((one) => one.lines.filter((line) => line.startsWith('  closed list: ')).length), [1, 0], sent.out);
  const planted = (n, file) => breaks(n, file).replace(/replace: (\w+) = 9/, "replace: '$1 = \"an exploit\"'");
  h.say('contract', 1, mutants(breaks(1, CART), planted(2, MAIL)));
  h.say('contract', 2, mutants(planted(1, CART)));
  h.rest();
  assert.match(h.record().err, /a-one-contract-2\.yaml: .*mutants entry 1 is of criterion 1, which is part 1's/);
  h.say('contract', 2, mutants(breaks(2, MAIL)));
  const done = h.record();
  assert.equal(done.code, 0, done.all);
  assert.equal(doc(h, 'contract').mutants.length, 3);
});

test('what the breaker broke is told to the first contract reader of a large fix alone, and the record takes that as told', () => {
  const h = shop();
  h.print();
  h.rest([broken({ file: CART, ground: 'check' })]);
  const broke = h.record();
  assert.match(broke.out, new RegExp(`^FINDING .*${CART}:1`, 'm'), broke.all);
  h.change({ [CART]: rows('cart', 300).replaceAll(' = ', ' = 1'), [MAIL]: rows('mail', 300).replaceAll(' = ', ' = 2') }, 'corrected');
  const sent = h.print();
  assert.deepEqual(sent.contract.map((one) => one.lines.some((line) => line.startsWith('  breaker .specs-inferno/'))), [true, false], sent.out);
  assert.doesNotMatch(sent.out, /^dispatch specsmd-inferno-breaker /m, 'it reads no later round');
  h.rest();
  const done = h.record(2);
  assert.equal(done.code, 0, done.all);
  assert.doesNotMatch(done.out, /^FINDING /m);
});

test('the texts for the owner leave each part\'s findings as they do with one reader, and a missing one is asked of its part', () => {
  const told = '    explain:\n      kind: app\n      title: The card is added twice\n      wrong: It should be added once. It is added twice.\n      effect: The customer pays twice\n      solution: Add it once\n';
  const h = shop({ config: QUALITY_CONFIG.replace('review:\n', 'review:\n  explain:\n    language: English\n') });
  h.print();
  h.say('contract', 1, findings(wrong(CART, 3) + told));
  const file = h.say('contract', 2, findings(wrong(MAIL, 4)));
  h.rest();
  const refused = h.record();
  assert.equal(refused.code, 2, refused.all);
  assert.ok(refused.err.includes(`${file}: part 2 of 2 of the contract lens, by contract-1-2: findings entry 1 explain reads nothing`), refused.err);
  h.say('contract', 2, findings(wrong(MAIL, 4) + told));
  const done = h.record();
  assert.equal(done.code, 2, done.all);
  assert.doesNotMatch(h.held('contract'), /explain/);
  const found = lib.parseYaml(fs.readFileSync(path.join(h.tree, '.specs-inferno/intents/alpha/found/a-one.yaml'), 'utf8')).found;
  assert.deepEqual(found.map((one) => [one.file, one.title]), [[CART, 'The card is added twice'], [MAIL, 'The card is added twice']]);
});

test('a copy somebody took away is put back before the dispatch of its part is printed again', () => {
  const h = shop();
  const sent = h.print();
  h.say('contract', 1);
  const copy = /^ {2}copy (\S+):/m.exec(text(sent.contract[1]))[1];
  git(h.tree, ['worktree', 'remove', '--force', copy]);
  const waits = h.call();
  assert.equal(waits.code, 3, waits.all);
  assert.match(waits.out, /^waiting on part 2 of 2 of the contract lens of a-one$/m);
  assert.ok(fs.existsSync(path.join(copy, MAIL)));
});

test('one reader over several items takes none whose fix is cut, which goes to its own call', () => {
  const h = shop();
  corrected(h);
  h.change({ [CART]: rows('cart', 300).replaceAll(' = ', ' = 1'), [MAIL]: rows('mail', 300).replaceAll(' = ', ' = 2') }, 'corrected');
  const refused = h.at(['review', '--items', 'a-one,a-two']);
  assert.equal(refused.code, 2, refused.all);
  assert.match(refused.err, /a-one has a fix for more than one reader per lens, which stays its own: run run\.cjs review --item a-one /);
  h.change({ [CART]: rows('cart', 300).replace('cart2 = 2', 'cart2 = 3'), [MAIL]: rows('mail', 300) }, 'corrected anew');
  assert.doesNotMatch(h.at(['review', '--items', 'a-one,a-two']).err, /a-one has a fix for more/);
});
