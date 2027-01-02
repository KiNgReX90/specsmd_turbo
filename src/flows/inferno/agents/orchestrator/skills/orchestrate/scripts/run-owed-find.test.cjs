'use strict';

/**
 * A finding on a line that waits on a run (run-owed-find.cjs): which one is taken for the notes, what it leaves of its file, and
 * which goes back to its reader. That it is no miss of the item is in run-owed-runs.test.cjs.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { BREAKER, CUT, QUALITY, REVIEW, TARGETS, UPPER, breaking, handedBack, item, owing, passed, signed, within, wrote } = require('./run-owed-runs-fixture.cjs');
const { OLD, goesOut } = require('./run-correction-fixture.cjs');
const { broken } = require('./run-review-breaker-fixture.cjs');
const { RULES_READ } = require('./run-review-quality-fixture.cjs');
const { shop: cutShop, wrong } = require('./run-review-parts-fixture.cjs');
const { git } = require('./review-fixture.cjs');
const lib = require('./run-lib.cjs');
const { withoutOwed } = require('./run-owed-find.cjs');

const held = (h, rel) => fs.readFileSync(path.join(h.tree, rel), 'utf8');
/** A finding as YAML, its keys from `also` over those of one on the cut; a key set to null is left out. */
const finding = (also = {}) => `  - ${Object.entries({
  criterion: 1, file: 'src/a.ts', line: 3, evidence: 'no test holds the cut', fix: 'add one', severity: 'major', ground: 'check', owed_run: 1, ...also,
}).filter(([, value]) => value !== null).map(([key, value]) => `${key}: ${value}`).join('\n    ')}\n`;
const contract = (...findings) => `item: a-one\nverdict: fix\nfiles: [src/a.ts]\nfindings:\n${findings.join('')}`;
/** The host at its first review, its readers sent out. */
function printed(options) {
  const h = handedBack(options);
  goesOut(h.review());
  return h;
}

test('beside a real finding the one on an owed line goes to the notes, and the real one alone sends the item back', () => {
  const h = printed();
  wrote(h.tree, { contract: contract(finding(), finding({ line: 1, evidence: 'the page shows no name', fix: 'show it', owed_run: null })) });
  const fix = passed(h.review(...signed()), 2);
  assert.match(fix.out, /^FINDING 1 src\/a\.ts:1: the page shows no name/m);
  assert.doesNotMatch(fix.out, /no test holds the cut/);
  assert.equal(Number(item(h).review_misses), 1);
  const notes = lib.parseYaml(held(h, '.specs-inferno/intents/alpha/notes/a-one.yaml')).notes;
  assert.deepEqual(notes.map(({ lens, file, line, evidence, harm }) => ({ lens, file, line, evidence, harm })),
    [{ lens: 'contract', file: 'src/a.ts', line: '3', evidence: `owed run 1, ${CUT.says}: no test holds the cut. fix: add one`, harm: 'low' }]);
});

test('each reader may name a line, the breaker with the test it wrote, and each file then reads clean', () => {
  const h = printed();
  const quality = `item: a-one\nverdict: fix\nfiles: [src/a.ts]\n${RULES_READ}findings:\n${finding({ criterion: null, id: 'Q1', check: 'correctness', ground: 'maker', line: 4, owed_run: 2 })}`;
  wrote(h.tree, { quality, breaker: breaking({ targets: TARGETS, findings: [broken({ line: 3, owed_run: 1 })] }) });
  passed(h.review(...signed()), 3);
  for (const rel of [QUALITY, BREAKER]) assert.match(held(h, rel), /^verdict: clean$/m);
  assert.match(held(h, QUALITY), new RegExp(`evidence: .*owed run 2, ${UPPER.says}: no test holds the cut\\. fix: add one`));
  assert.match(held(h, BREAKER), /evidence: .*owed run 1, .*: the name Van-Dam comes out as Van\. test: test\('a dash stays', \(\) => \{ assert.* fix: keep the whole name of the row/);
  passed(h.review('--run-owed'));
  passed(h.review(...signed()));
  assert.equal(item(h).review, 'clean');
});

test('a file whose owed finding needed no explanation is asked for none', () => {
  const h = printed();
  const { takeOwed } = require('./run-owed-find.cjs');
  wrote(h.tree, { contract: contract(finding()) });
  const before = held(h, QUALITY);
  within(h, (tree) => {
    const [intent] = lib.readLedger(tree).intents;
    takeOwed(tree, { intent, item: intent.items[0] }, [REVIEW, QUALITY]);
  });
  assert.doesNotMatch(held(h, REVIEW), /^findings|owed_run/m);
  assert.equal(held(h, QUALITY), before, 'a file without the key stays to the byte');
});

test('the key goes back to its reader where the line, the file or the finding is not one a run answers', () => {
  const h = printed();
  const refusals = [
    [{ owed_run: 7 }, 'findings entry 1 owed_run reads "7", and the owed runs of a-one are 1, 2: drop owed_run'],
    [{ file: 'src/b.ts' }, 'findings entry 1 carries owed_run: 1 and names src/b.ts, which that run neither breaks nor names in its command: drop owed_run'],
    [{ ground: 'secret', where: 'name' }, 'findings entry 1 carries owed_run, and its ground is a secret, which no run ends: drop owed_run'],
    [{ evidence: null }, 'findings entry 1 has no evidence'],
  ];
  for (const [also, said] of refusals) {
    wrote(h.tree, { contract: contract(finding(also)) });
    const refused = h.review(...signed());
    assert.ok(refused.all.includes(`[BAD_REVIEW] ${REVIEW}: ${said}`), refused.all);
    assert.match(held(h, REVIEW), /owed_run/, 'the file stays as its reader wrote it');
  }
  wrote(h.tree, { contract: contract(finding({ file: 'checks/cut.expect', line: 1 })) });
  passed(h.review(...signed()), 3);
});

test('a hit of lint is no owed run', () => {
  const h = printed();
  const lint = 'lint:\n  - command: npx eslint src\n    exit: 1\n    taken: [Q1]\n';
  wrote(h.tree, { quality: `item: a-one\nverdict: fix\nfiles: [src/a.ts]\n${RULES_READ}findings:\n${finding({ criterion: null, id: 'Q1', check: 'simplicity' })}${lint}` });
  assert.match(h.review(...signed()).all, /\[BAD_REVIEW\] \S+quality\/a-one\.yaml: findings entry 1 carries owed_run, and a lint entry names it under taken/);
});

test('a line that had run when the reader was sent out takes the key no more, and any line does where another machine printed', () => {
  const h = handedBack();
  passed(h.review('--run-owed'));
  goesOut(h.review());
  wrote(h.tree, { contract: contract(finding()) });
  const refused = h.review(...signed());
  assert.match(refused.all, /\[BAD_REVIEW\] \S+a-one\.yaml: findings entry 1 carries owed_run: 1, which its dispatch did not print as one that waits/);
  const left = within(h, (tree) => {
    const [intent] = lib.readLedger(tree).intents;
    fs.rmSync(path.join(lib.cacheDir(tree), 'review-lenses'), { recursive: true });
    return withoutOwed(tree, { intent, item: intent.items[0] }, 'contract', lib.parseYaml(held(h, REVIEW)), (problem) => new Error(problem));
  });
  assert.deepEqual([left.verdict, left.findings, left.notes.length], ['clean', undefined, 1]);
});

test('a file is held to the print of the range it names, and one that names none to any', () => {
  const h = printed();
  const range = (sent) => /^ {2}range (\S+)/m.exec(sent.out)[1];
  const before = range(h.review());
  h.correct({ 'src/a2.test.ts': '// more of it\n' }, { send: ['--why', 'one more'] });
  passed(h.review('--run-owed'));
  const after = range(goesOut(h.review()));
  assert.notEqual(after, before);
  const read = (names) => within(h, (tree) => {
    const [intent] = lib.readLedger(tree).intents;
    const doc = { verdict: 'fix', findings: [{ file: 'src/a.ts', line: '3', evidence: 'x', fix: 'y', owed_run: '1' }], ...names };
    return withoutOwed(tree, { intent, item: intent.items[0] }, 'contract', doc, (problem) => new Error(problem)).verdict;
  });
  assert.throws(() => read({ read: after }), /which its dispatch did not print as one that waits/, 'it had run by then');
  assert.deepEqual([read({ read: before }), read({})], ['clean', 'clean']);
});

test('a survivor the file still holds keeps its verdict, and so does one that says clean over a finding', () => {
  const h = printed();
  const left = (doc) => within(h, (tree) => {
    const [intent] = lib.readLedger(tree).intents;
    return withoutOwed(tree, { intent, item: intent.items[0] }, 'contract', doc, (problem) => new Error(problem));
  });
  const owed = { file: 'src/a.ts', line: '3', evidence: 'x', fix: 'y', owed_run: '1' };
  assert.equal(left({ verdict: 'fix', findings: [owed], mutants: [{ caught: 'no' }] }).verdict, 'fix');
  assert.equal(left({ verdict: 'fix', findings: [owed], mutants: [{ caught: 'yes' }] }).verdict, 'clean');
  assert.equal(left({ verdict: 'clean', findings: [owed, { file: 'src/b.ts' }] }).verdict, 'clean');
  const plain = { verdict: 'fix', findings: [{ file: 'src/a.ts' }] };
  assert.equal(left(plain), plain);
});

test('a part of a cut lens is held to the same, and a finding another part gives on that line stays', () => {
  const h = cutShop({ sent: true });
  const line = { item: 'a-one', says: 'a cart holds one card', file: 'src/cart.ts', line: 1, find: 'cart0 = 0', replace: 'cart0 = 9', test: 'node checks/holds.cjs src/cart.ts' };
  const [, id] = /^dispatch (\S+)$/m.exec(h.at(['dispatch-log', 'alpha', '--item', 'a-one', '--tier', 'strong', '--agent', 'specsmd-inferno-builder']).out);
  passed(h.accept(id, [], ...owing(line)));
  const sent = h.print();
  assert.equal(sent.contract.length, 2);
  for (const one of sent.contract) assert.ok(one.lines.some((text) => text.startsWith('  owed run 1: a cart holds one card | src/cart.ts:1 ')), one.lines.join('\n'));
  assert.deepEqual(sent.contract.map((one) => one.lines.some((text) => text.startsWith('  judge of each owed run '))), [true, false]);
  h.say('contract', 1, `findings:\n${wrong('src/cart.ts', 1)}    owed_run: 1\n`);
  h.say('contract', 2, `findings:\n${wrong('src/cart.ts', 1, 'major', 'the cart is empty')}`);
  h.rest();
  const fix = passed(h.record(), 2);
  assert.match(fix.out, /^FINDING AC1 the cart src\/cart\.ts:1: the cart is empty/m);
  assert.doesNotMatch(fix.out, /^FINDING .*added twice/m);
  assert.match(held(h, '.specs-inferno/intents/alpha/notes/a-one.yaml'), /evidence: .*owed run 1, a cart holds one card: the gift card is added twice/);
});

test('an old intent does not know the key', () => {
  const h = printed({ state: OLD, owes: null });
  wrote(h.tree, { contract: contract(finding({ ground: null })), breaker: null });
  const before = held(h, REVIEW);
  const refused = h.review(...signed(1, ['reviewer', 'quality-reviewer']));
  assert.match(refused.all, /\[BAD_REVIEW\] \S+a-one\.yaml: unknown key owed_run in findings entry 1: /);
  assert.equal(held(h, REVIEW), before);
  assert.notEqual(git(h.tree, ['status', '--porcelain']), '');
});
