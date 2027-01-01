'use strict';

/**
 * A large item gets more than one reader per lens, who write one file together (run-review-parts.cjs): the files of the change
 * are cut over them, each writes a part of its own, and the next review call joins the parts into the file of the lens.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const lib = require('./run-lib.cjs');
const { CART, CART_TEST, MAIL, MAIL_TEST, breaks, lensFile, odd, rows, shop, wrong } = require('./run-review-parts-fixture.cjs');
const { git } = require('./review-fixture.cjs');

const text = (one) => one.lines.join('\n');
const pending = (h, lens) => git(h.tree, ['status', '--porcelain', '--', lensFile(lens)]) !== '';
const doc = (h, lens) => lib.parseYaml(h.held(lens));
const findings = (entries) => `findings:\n${entries.join('')}`;
const mutants = (entries) => `mutants:\n${entries.join('')}`;

// --- the dispatches ----------------------------------------------------------------------------------

test('an item over the limit gets two readers per lens, no file with two of them and none with nobody', () => {
  const h = shop();
  const sent = h.print();
  for (const lens of ['contract', 'quality']) {
    const parts = sent[lens];
    assert.equal(parts.length, 2, sent.out);
    assert.deepEqual(parts.map(({ paths }) => paths), [[CART_TEST, CART], [MAIL_TEST, MAIL]].map((files, at) => parts[at].paths.filter((file) => files.includes(file) || file === 'src/a.ts')));
    const all = parts.flatMap(({ paths }) => paths);
    assert.deepEqual([...all].sort(), ['src/a.ts', CART, CART_TEST, MAIL, MAIL_TEST].sort());
    assert.equal(new Set(parts.map(({ range }) => range)).size, 1);
    parts.forEach((one, at) => {
      assert.match(text(one), new RegExp(`^ {2}part ${at + 1} of 2 of the ${lens} lens: `, 'm'));
      assert.match(text(one), /^ {2}spec \.specs-inferno\/intents\/alpha\/work-items\/a-one\.md$/m, 'each reads the whole spec');
      assert.ok(path.isAbsolute(one.file) && !one.file.startsWith(h.tree) && one.file.endsWith(`/a-one-${lens}-${at + 1}.yaml`), one.file);
      assert.ok(fs.existsSync(path.dirname(one.file)), 'a reader that writes it from a shell finds its folder');
    });
    const copies = parts.map((one) => /^ {2}copy (\S+):/m.exec(text(one))[1]);
    assert.equal(new Set(copies).size, 2, 'none breaks a line in the copy of another');
    for (const copy of copies) assert.ok(fs.existsSync(path.join(copy, CART)), copy);
  }
  assert.equal(sent.out.match(/^dispatch specsmd-inferno-breaker /gm).length, 1, 'the breaker attacks the whole item');
  assert.match(sent.out, /^send all 5 dispatches in one message: /m);
  assert.match(sent.out, /^then run\.cjs review --item a-one --reviewer <agent-id-1>,<agent-id-2> --quality-reviewer <quality-agent-id-1>,<quality-agent-id-2> --breaker <breaker-agent-id> --detach /m);
});

test('under the limit, and on the default of an item of that size, one reader per lens reads all of it', () => {
  for (const options of [{ limit: 2000 }, { limit: null, each: 60 }]) {
    const h = shop(options);
    const sent = h.print();
    for (const lens of ['contract', 'quality']) {
      assert.equal(sent[lens].length, 1, sent.out);
      assert.equal(sent[lens][0].file, path.join(h.tree, lensFile(lens)));
      assert.doesNotMatch(text(sent[lens][0]), /^ {2}(?:part|criteria \d|answers) /m);
    }
    assert.match(sent.out, /^send all three dispatches in one message: /m);
    assert.match(sent.out, / --reviewer <agent-id> --quality-reviewer <quality-agent-id> --breaker <breaker-agent-id> --detach /);
  }
});

test('an intent of before the rule keeps one reader per lens, whose record takes one id', () => {
  const h = shop({ old: true, limit: 200 });
  const sent = h.print();
  for (const lens of ['contract', 'quality']) {
    assert.equal(sent[lens].length, 1, sent.out);
    assert.equal(sent[lens][0].file, path.join(h.tree, lensFile(lens)));
  }
  assert.doesNotMatch(sent.out, /^ {2}part |agent-id-1/m);
  h.rest();
  const two = h.call('--reviewer', 'rev-a,rev-b', '--quality-reviewer', 'rev-q');
  assert.equal(two.code, 2, two.all);
  assert.match(two.err, /ERROR \[NO_REVIEWER\] refusing to record the review without the agent id of the reviewer that wrote it, and rev-a,rev-b is none: /);
  const done = h.record();
  assert.equal(done.code, 0, done.all);
  assert.match(h.held('contract'), /^reviewer: contract-1-1$/m);
});

test('a file whose name git writes in quotes has one reader of each lens, by the name it has', () => {
  const names = ['src/say"hi".ts', 'src/back\\slash.ts', 'src/tab\tbed.ts'];
  const sent = shop({ built: Object.fromEntries(names.map((name, at) => [name, rows(`odd${at}`, 200)])) }).print();
  for (const lens of ['contract', 'quality']) {
    assert.ok(sent[lens].length > 1, sent.out);
    for (const name of names) assert.equal(sent[lens].filter((one) => one.lines.find((line) => line.startsWith('  range ')).includes(name)).length, 1, `${lens} ${name}`);
  }
});

test('each criterion goes to the part that holds its test, and one that names none to the first', () => {
  const sent = shop().print();
  const [cart, mail] = sent.contract.map(text);
  assert.match(cart, /^ {2}criteria 1, 3: /m);
  assert.match(mail, /^ {2}criteria 2: /m);
  assert.deepEqual([cart, mail].map((lines) => [...lines.matchAll(/^ {2}criterion (\d) says /gm)].map(([, n]) => n)), [['1', '3'], ['2']]);
  for (const one of sent.quality) assert.doesNotMatch(text(one), /^ {2}criteria /m);
});

test('what is asked once of a lens is asked of its first reader alone, and each gets the rule files of its own paths', () => {
  const sent = shop({ built: { 'docs/shop.md': 'word\n'.repeat(400) }, editable: ['src/**', 'docs/**'], each: 100, limit: 500 }).print();
  const lints = sent.quality.map((one) => one.lines.filter((line) => line.startsWith('  lint ')).length);
  assert.deepEqual(lints, [2, 0]);
  assert.deepEqual(sent.contract.map((one) => one.lines.filter((line) => line.startsWith('  real-app ')).length), [1, 0]);
  for (const { lines, paths } of sent.quality) {
    const rules = lines.filter((line) => line.startsWith('  standards ')).map((line) => path.basename(line));
    assert.deepEqual(rules, paths.some((file) => file.startsWith('docs/')) ? ['docs.md'] : ['code.md'], lines.join('\n'));
  }
});

// --- the one file --------------------------------------------------------------------------------------

test('the parts become the one file of their lens, recorded under the id of each reader in the order of the parts', () => {
  const h = shop();
  const sent = h.print();
  h.say('contract', 1, mutants([breaks(1, CART)]));
  h.say('contract', 2, mutants([breaks(2, MAIL)]));
  h.rest();
  const done = h.record();
  assert.equal(done.code, 0, done.all);
  const contract = doc(h, 'contract');
  assert.equal(contract.verdict, 'clean');
  assert.deepEqual([...contract.files].sort(), ['src/a.ts', CART, CART_TEST, MAIL, MAIL_TEST].sort());
  assert.deepEqual(contract.mutants.map(({ criterion, caught }) => [criterion, caught]), [['1', 'yes'], ['2', 'yes']]);
  assert.equal(contract.reviewer, 'contract-1-1,contract-1-2');
  assert.equal(doc(h, 'quality').reviewer, 'quality-1-1,quality-1-2');
  assert.equal(git(h.tree, ['status', '--porcelain']), '');
  assert.ok(sent.contract.concat(sent.quality).every(({ file }) => !fs.existsSync(file)), 'the parts go with their record');
  assert.equal(git(h.tree, ['worktree', 'list']).split('\n').filter((line) => /-review-a-one-/.test(line)).length, 0, 'and so does each copy');
  assert.equal(h.call().code, 0);
});

test('a finding two parts give on one line stands once, at the higher severity', () => {
  const h = shop();
  h.print();
  h.say('contract', 1, findings([wrong(CART, 3, 'minor'), wrong(CART, 9)]));
  h.say('contract', 2, findings([wrong(MAIL, 4), wrong(CART, 3, 'major', 'the card of the cart is lost')]));
  h.rest();
  const done = h.record();
  assert.equal(done.code, 2, done.all);
  const held = doc(h, 'contract');
  assert.deepEqual(held.findings.map(({ file, line, severity }) => [file, line, severity]), [[CART, '3', 'major'], [CART, '9', 'major'], [MAIL, '4', 'major']]);
  assert.equal(held.findings[0].evidence, 'the card of the cart is lost');
});

test('one clean part beside one with a finding is a fix, and the finding goes to the builder', () => {
  const h = shop();
  h.print();
  h.say('contract', 2, findings([wrong(MAIL, 4)]));
  h.rest();
  const done = h.record();
  assert.equal(done.code, 2, done.all);
  assert.equal(doc(h, 'contract').verdict, 'fix');
  assert.equal(doc(h, 'quality').verdict, 'clean');
  assert.match(done.out, new RegExp(`^FINDING AC1 the cart ${MAIL}:4: `, 'm'));
});

test('the findings of the quality lens are numbered anew, and its lint and its notes stay with them', () => {
  const h = shop();
  h.print();
  h.say('quality', 1, `${findings([odd('Q1', CART, 2), odd('Q2', CART, 5)])}lint:\n  - command: npm run lint\n    exit: 1\n    taken: [Q2]\n`);
  h.say('quality', 2, `${findings([odd('Q1', MAIL, 2, 'major', `'it "says": nothing # of use'`)])}notes:\n  - file: ${MAIL}\n    line: 3\n    evidence: a mail without a name\n    harm: low\n`);
  h.rest();
  const done = h.record();
  assert.equal(done.code, 2, done.all);
  const held = doc(h, 'quality');
  assert.deepEqual(held.findings.map(({ id, file, line }) => [id, file, line]), [['Q1', CART, '2'], ['Q2', CART, '5'], ['Q3', MAIL, '2']]);
  assert.equal(held.findings[2].evidence, 'it "says": nothing # of use');
  assert.deepEqual(held.lint, [{ command: 'npm run lint', exit: '1', taken: ['Q2'] }]);
  const notes = lib.parseYaml(fs.readFileSync(path.join(h.tree, '.specs-inferno/intents/alpha/notes/a-one.yaml'), 'utf8')).notes;
  assert.deepEqual(notes.map(({ lens, file }) => [lens, file]), [['quality', MAIL]]);
});

// --- a part that is not there, or does not hold ------------------------------------------------------

test('while a part is missing nothing is joined, and its dispatch is printed again as it went out', () => {
  const h = shop();
  const sent = h.print();
  h.say('contract', 1);
  h.say('quality', 1);
  h.say('quality', 2);
  const waits = h.record();
  assert.equal(waits.code, 3, waits.all);
  assert.match(waits.out, /^waiting on part 2 of 2 of the contract lens of a-one$/m);
  assert.doesNotMatch(waits.out, /^waiting on part 1|of the quality lens/m);
  assert.deepEqual(h.sentIn(waits.out).contract.map(text), [text(sent.contract[1])]);
  assert.match(waits.out, / --reviewer <agent-id-1>,<agent-id-2> /);
  for (const lens of ['contract', 'quality']) assert.equal(pending(h, lens), false, lens);
  assert.ok(fs.existsSync(sent.contract[0].file), 'what was written stays');
  h.rest();
  assert.equal(h.record().code, 0);
});

test('with nothing written the call prints every part anew, which then names the range it read', () => {
  const h = shop();
  h.print();
  const again = h.print();
  assert.equal(again.contract.length, 2);
  for (const one of [...again.contract, ...again.quality]) assert.match(text(one), new RegExp(`^ {2}read ${one.range}: `, 'm'));
  const file = h.say('contract', 1);
  h.rest();
  // One without the line is of the first print, which asked for none, and that one went out over the same range.
  h.edit(file, (body) => body.replace(/^read: .*\n/m, ''));
  const done = h.record();
  assert.equal(done.code, 0, done.all);
  assert.match(h.held('contract'), new RegExp(`^read: ${again.contract[0].range}$`, 'm'));
});

test('a part that does not hold is refused by its own name and that of its reader, and the lens has no file yet', () => {
  const h = shop();
  h.print();
  const file = h.say('contract', 2, findings([wrong(MAIL, 4), wrong(MAIL, 6, 'grave')]));
  h.rest();
  const refused = h.record();
  assert.equal(refused.code, 2, refused.all);
  assert.ok(refused.err.includes(`${file}: part 2 of 2 of the contract lens, by contract-1-2: findings entry 2 severity reads grave`), refused.err);
  assert.ok(!refused.err.includes(lensFile('contract')), refused.err);
  assert.equal(pending(h, 'contract'), false);
  h.say('contract', 2, findings([wrong(MAIL, 4), wrong(MAIL, 6, 'blocker')]));
  const done = h.record();
  assert.equal(done.code, 2, done.all);
  assert.equal(doc(h, 'contract').findings[1].severity, 'blocker');
});

test('what the record finds wrong in the joined file is said of the part that wrote it, by its own entry', () => {
  const h = shop();
  h.print();
  h.say('contract', 1, mutants([breaks(1, CART), breaks(3, CART, { says: 'The shop has one' })]));
  const file = h.say('contract', 2, mutants([breaks(2, MAIL, { find: 'mail7 = 0' })]));
  h.rest();
  const refused = h.record();
  assert.equal(refused.code, 2, refused.all);
  assert.ok(refused.err.includes(`${file}: part 2 of 2 of the contract lens, by contract-1-2: mutants entry 1: find occurs 0 times `), refused.err);
  assert.ok(!refused.err.includes(lensFile('contract')), refused.err);
  h.say('contract', 2, mutants([breaks(2, MAIL)]));
  const done = h.record();
  assert.equal(done.code, 0, done.all);
  assert.deepEqual(doc(h, 'contract').mutants.map(({ criterion }) => criterion), ['1', '3', '2']);
});

test('a part written anew is joined anew whatever its time says, and one nobody wrote anew leaves the joined file as it stands', () => {
  const h = shop();
  h.print();
  const first = h.say('contract', 1, mutants([breaks(1, CART), breaks(3, CART, { says: 'The shop has one' })]));
  const file = h.say('contract', 2, mutants([breaks(2, MAIL, { find: 'mail7 = 0' })]));
  h.rest();
  assert.match(h.record().err, /part 2 of 2 of the contract lens, by contract-1-2: mutants entry 1: find occurs 0 times /);
  h.edit(path.join(h.tree, lensFile('contract')), (body) => body.replace('mail7 = 0', 'mail8 = 0'));
  const ahead = Date.now() / 1000 + 3600;
  for (const one of [first, file]) fs.utimesSync(one, ahead, ahead);
  assert.equal(h.record().code, 2);
  assert.match(h.held('contract'), /find: "mail8 = 0"/, 'the same parts are joined once');
  h.say('contract', 2, mutants([breaks(2, MAIL)]));
  fs.utimesSync(file, ahead - 7200, ahead - 7200);
  const done = h.record();
  assert.equal(done.code, 0, done.all);
  assert.match(h.held('contract'), /find: "mail0 = 0"/);
});

test('a part proposes for its own criteria alone, and names no rule file less than it was given', () => {
  const h = shop();
  h.print();
  h.say('contract', 1, mutants([breaks(1, CART), breaks(2, MAIL)]));
  h.rest();
  const refused = h.record();
  assert.equal(refused.code, 2, refused.all);
  assert.match(refused.err, /part 1 of 2 of the contract lens, by contract-1-1: mutants entry 2 is of criterion 2, which is part 2's: this part proposes for criteria 1, 3 alone/);
  h.say('contract', 1, mutants([breaks(1, CART)]));
  const file = h.say('quality', 2);
  h.edit(file, (body) => body.replace(/^standards: .*\n/m, ''));
  const bare = h.record();
  assert.equal(bare.code, 2, bare.all);
  assert.match(bare.err, /part 2 of 2 of the quality lens, by quality-1-2: standards leaves out \.specs-inferno\/standards\/code\.md/);
});

test('the record asks an id for each reader, each a token of its own and none twice', () => {
  const h = shop();
  h.print();
  h.rest();
  for (const ids of ['rev-a', 'rev-a,rev-b,rev-c', 'rev-a,rev-a', 'rev-a,', '<agent-id-1>,<agent-id-2>']) {
    const refused = h.call('--reviewer', ids, '--quality-reviewer', 'rev-q1,rev-q2');
    assert.equal(refused.code, 2, refused.all);
    assert.match(refused.err, /ERROR \[NO_REVIEWER\] .*2 readers wrote the contract lens, so name the id of each, in the order of their parts and with a comma between/, ids);
    assert.match(refused.err, /--reviewer <agent-id-1>,<agent-id-2> --quality-reviewer <quality-agent-id-1>,<quality-agent-id-2>/);
  }
  const refused = h.call('--reviewer', 'rev-a,rev-b', '--quality-reviewer', 'rev-q1');
  assert.equal(refused.code, 2, refused.all);
  assert.match(refused.err, /2 readers wrote the quality lens/);
});
