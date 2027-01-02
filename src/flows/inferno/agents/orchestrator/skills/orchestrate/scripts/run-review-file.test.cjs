'use strict';

/**
 * What the record of an item asks of its lens files for an intent under the new rules: a ground under each heavy
 * finding (run-review-ground.cjs), and the notes beside them, which it moves out (run-review-notes.cjs). An intent
 * planned before the rules goes through the same calls as it did.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const lib = require('./run-lib.cjs');
const { RULED, formed, git, write } = require('./review-fixture.cjs');
const { BREAKER, breaking } = require('./run-review-breaker-fixture.cjs');
const { CLEAN, QCLEAN, QUALITY, REVIEW, block, firstRound, host, ledger, shown } = require('./run-review-quality-fixture.cjs');
const { parseItemReview, weightOf } = require('./run-review-file.cjs');
const { mergeReviews, parseQualityReview } = require('./run-review-quality.cjs');
const { deltas, dispatches, itemLines } = require('./run-review-items-fixture.cjs');
const { OLD } = require('./run-rules.cjs');

const NEW = '0.1.86';
const SPEC = '.specs-inferno/intents/alpha/work-items/a-one.md';
const NOTES = '.specs-inferno/intents/alpha/notes/a-one.yaml';
const CONTRACT_AGENT = 'specsmd-inferno-reviewer ';
const QUALITY_AGENT = 'specsmd-inferno-reviewer-quality';

const entry = (keys) => Object.entries(keys).filter(([, value]) => value !== undefined)
  .map(([key, value], index) => `  ${index === 0 ? '- ' : '  '}${key}: ${value}\n`).join('');
const found = (...findings) => `item: a-one\nverdict: fix\nfiles: [src/a.ts]\nfindings:\n${findings.join('')}`;
/** A finding of the contract lens, a major without a ground but for what `own` says, and one of the quality lens. */
const finding = (own = {}) => entry({ criterion: 'AC1 the value reads two', file: 'src/a.ts', line: 1, evidence: 'the card is spent twice', fix: 'spend it once', severity: 'major', ...own });
const quality = (own = {}) => entry({ id: 'Q1', check: 'correctness', file: 'src/a.ts', line: 1, evidence: 'the amount is never read', fix: 'read the amount', severity: 'major', ...own });
const note = (own = {}) => entry({ file: 'src/a.ts', line: 1, evidence: 'a card number of 99 digits passes', harm: 'low', ...own });
const SECRET = { ground: 'secret', where: 'name' };

const started = (options = {}) => host({ state: RULED, ...options });
const read = (tree, rel) => fs.readFileSync(path.join(tree, rel), 'utf8');
const refused = (result, why) => {
  assert.notEqual(result.code, 0, shown(result));
  assert.match(shown(result), why);
  assert.doesNotMatch(result.out, /, recorded at /);
};
/** What the record says of a file with `findings`, read as the record reads it. */
const held = (h, findings, { lens = 'contract', rules = NEW } = {}) => {
  const [rel, parse] = lens === 'quality' ? [QUALITY, parseQualityReview] : [REVIEW, parseItemReview];
  write(h.tree, rel, found(...findings));
  try {
    return parse(h.tree, rel, 'a-one', { recorded: false, rules }).findings.length;
  } catch (error) {
    assert.equal(error.code, 'BAD_REVIEW', error.stack);
    return error.message;
  }
};

test('the record refuses a major without a ground, or with one of no list, and takes one that names it', () => {
  const h = started();
  refused(firstRound(h, found(finding()), QCLEAN), /findings entry 1 has no ground, and a major names why it sends the item back: check, plan, maker/);
  write(h.tree, REVIEW, found(finding({ ground: 'taste' })));
  refused(h.review(), /findings entry 1 ground reads taste; it must be check, plan/);
  write(h.tree, REVIEW, found(finding({ ground: 'maker' })));
  const result = h.review();
  assert.equal(result.code, 2, shown(result));
  assert.match(ledger(h.tree), /review_misses: 1\n/);
  assert.match(read(h.tree, REVIEW), /severity: major\n {4}ground: maker\n/);
});

test('the quality file is held to the same, and its correctness findings to a ground other than check', () => {
  const h = started();
  refused(firstRound(h, CLEAN, found(quality({ ground: 'check' }))), /quality\/a-one\.yaml.*findings entry 1 ground reads check, and a finding of correctness names who or what/);
  assert.match(held(h, [quality({ severity: 'minor' })], { lens: 'quality' }), /findings entry 1 has no ground, and a finding of correctness/);
  assert.equal(held(h, [quality({ check: 'cost', ground: 'check' })], { lens: 'quality' }), 1);
  write(h.tree, REVIEW, CLEAN);
  write(h.tree, QUALITY, found(quality({ ground: 'program' })));
  assert.equal(h.review().code, 2);
});

test('a heavy finding on the strength of a guard is refused without a run, recorded with one, and recorded as a note', () => {
  const h = started();
  const guard = { ground: 'program', guard: 'true', evidence: 'the list of what the page may read misses the courier' };
  refused(firstRound(h, found(finding(guard)), QCLEAN), /findings entry 1 asks for a stronger guard and has no run: run names the command you ran on this commit .*: write it under notes, with guard: true and harm: low/);
  write(h.tree, REVIEW, CLEAN);
  write(h.tree, QUALITY, found(quality({ ...guard, check: 'cost' })));
  refused(h.review(), /quality\/a-one\.yaml.*findings entry 1 asks for a stronger guard and has no run/);
  write(h.tree, QUALITY, QCLEAN);
  write(h.tree, REVIEW, found(finding({ ...guard, run: '"node --test src stays green while the page prints the note of a courier"' })));
  const result = h.review();
  assert.equal(result.code, 2, shown(result));
  assert.match(read(h.tree, REVIEW), /^ {4}guard: "?true"?\n {4}run: "?node --test src stays green/m);
  assert.match(ledger(h.tree), /review_misses: 1\n/, 'on record, and not one more refusal');

  const other = started();
  assert.equal(firstRound(other, `${CLEAN}notes:\n${note({ guard: 'true', evidence: guard.evidence })}`, QCLEAN).code, 0);
  assert.match(read(other.tree, NOTES), /harm: low\n {4}guard: "?true"?/);
  assert.doesNotMatch(ledger(other.tree), /review_misses: [1-9]/, 'it sent nothing back');
  assert.equal(held(started(), [finding({ guard: 'true' })], { rules: OLD }), 1, 'an older intent is read past the key, as past ground and where');
});

test('a secret without where, or below major, is refused, and one at a new place belongs under notes', () => {
  const h = started();
  assert.match(held(h, [finding({ ground: 'secret' })]), /findings entry 1 ground reads secret and the finding has no where/);
  assert.match(held(h, [finding({ ...SECRET, severity: 'minor' })]), /findings entry 1 ground reads secret and its severity minor/);
  assert.match(held(h, [finding({ ground: 'secret', where: 'new-place' })]), /findings entry 1 is a secret at a new place.*under notes/);
  assert.match(held(h, [finding({ ground: 'secret', where: '' })]), /the finding has no where/);
});

test('form asks the closed form of the item, and plan its spec or the brief', () => {
  const h = started();
  const [brief, other] = ['.specs-inferno/intents/alpha/brief.md', '.specs-inferno/intents/alpha/work-items/a-two.md'];
  for (const file of [SPEC, brief, `./${SPEC}`]) assert.equal(held(h, [finding({ ground: 'plan', file })]), 1, file);
  for (const file of ['src/a.ts', other]) assert.match(held(h, [finding({ ground: 'plan', file })]), /ground reads plan and names /, file);
  assert.match(held(h, [finding({ ground: 'form' })]), /ground reads form, and the item has no closed form/);
  write(h.tree, SPEC, formed(read(h.tree, SPEC)));
  assert.equal(held(h, [finding({ ground: 'form' })]), 1);
  assert.match(held(h, [finding({ ground: 'plan', file: SPEC })]), /ground reads plan, and the item has a closed form/);
});

test('beside a closed form plan is taken for a criterion without its Kept: line, by its own line and a fix that gives it', () => {
  const h = started();
  write(h.tree, SPEC, formed(read(h.tree, SPEC)).replace('## Execution Manifest', '## Acceptance Criteria\n\n- [ ] A card says its balance again after a restart\n\n## Execution Manifest'));
  const lines = read(h.tree, SPEC).split('\n');
  const line = lines.findIndex((one) => one.startsWith('- [ ] ')) + 1;
  const asks = (own) => held(h, [finding({ ground: 'plan', file: SPEC, line, fix: '"Kept: cards.balance"', ...own })]);
  const wrong = /ground reads plan and its fix gives a Kept: line, which goes under a criterion: file and line name that criterion in the spec of the item/;
  assert.equal(asks({}), 1);
  assert.match(asks({ fix: 'say less' }), /ground reads plan, and the item has a closed form/);
  // No commit ever changes a file by another name than git's, so a finding that names one could never be answered.
  const elsewhere = [{ line: 1 }, { file: '.specs-inferno/intents/alpha/brief.md' }, { file: 'work-items/a-one.md' }, { file: 'a-one.md' }, { file: path.join(h.tree, SPEC) }];
  for (const own of elsewhere) assert.match(asks(own), wrong, JSON.stringify(own));
  write(h.tree, SPEC, [...lines.slice(0, line), '  Kept: cards.balance', ...lines.slice(line)].join('\n'));
  assert.match(asks({}), wrong, 'the criterion has its line');
  write(h.tree, SPEC, [...lines.slice(0, line), '  Kept: cards.spent', ...lines.slice(line)].join('\n'));
  assert.equal(asks({}), 1, 'the criterion has another line');
  write(h.tree, SPEC, lines.join('\n').replace(/\n## Closed form[\s\S]*$/, '\n'));
  assert.equal(asks({}), 1, 'an item without a closed form');
  for (const own of elsewhere) assert.match(asks(own), wrong, `without a closed form: ${JSON.stringify(own)}`);
});

test('what only a document has wrong is a minor without a ground: recorded, and no miss', () => {
  const h = started();
  const result = firstRound(h, found(finding({ file: 'docs/b.md', severity: 'minor' })), QCLEAN);
  assert.equal(result.code, 2, shown(result));
  assert.match(ledger(h.tree), /review_misses: 0\n {8}review_weight: minor\n|review_weight: minor\n/);
  assert.doesNotMatch(ledger(h.tree), /review_misses: [1-9]/);
});

test('a secret in a name weighs minor whatever it reads, also as a repeat, and one at an address counts', () => {
  const h = started();
  const result = firstRound(h, found(finding({ ...SECRET, severity: 'blocker' })), QCLEAN);
  assert.equal(result.code, 2, shown(result));
  assert.match(ledger(h.tree), /review_weight: minor/);
  assert.doesNotMatch(ledger(h.tree), /review_misses: [1-9]/);
  const one = (own) => ({ survivors: [], findings: [{ severity: 'major', ...own }] });
  for (const own of [SECRET, { ground: 'secret', where: 'release' }, { ...SECRET, repeat: 'true' }]) {
    assert.deepEqual(weightOf(one(own), NEW), { serious: false, weight: 'minor' });
    assert.equal(weightOf(one(own)).serious, true, 'an intent before the rules counts it as it reads');
  }
  assert.equal(weightOf(one({ ground: 'secret', where: 'address' }), NEW).weight, 'serious');
  assert.equal(weightOf({ survivors: [{}], findings: [SECRET] }, NEW).weight, 'serious');
});

test('two lenses on one line give one finding, and a secret that weighs minor never takes the place of one that counts', () => {
  const lens = (...findings) => ({ verdict: 'fix', files: [], survivors: [], findings: findings.map((own) => ({ file: 'src/a.ts', line: '1', ...own })) });
  const [light, heavy] = [{ severity: 'blocker', ...SECRET, repeat: 'true' }, { severity: 'major', ground: 'maker' }];
  const both = mergeReviews(lens(light), lens(heavy), NEW);
  assert.deepEqual(both.findings.map(({ ground }) => ground), ['secret', 'maker']);
  assert.equal(weightOf(both, NEW).weight, 'serious');
  assert.equal(mergeReviews(lens(light), lens({ severity: 'major', ...SECRET }), NEW).findings.length, 1);
  assert.equal(mergeReviews(lens(light), lens(heavy)).findings.length, 1, 'before the rules one line is one finding');
  const [contract, higher] = [{ severity: 'major', ground: 'check' }, { severity: 'blocker', ground: 'world' }];
  assert.equal(mergeReviews(lens(contract), lens(higher), NEW).findings[0].ground, 'world');
  assert.equal(mergeReviews(lens(contract), lens({ severity: 'major', ground: 'world' }), NEW).findings[0].ground, 'check');
});

test('the record moves the notes of both lenses into one file, in its own commit, and says what to build now', () => {
  const h = started();
  const result = firstRound(h, `${found(finding({ ground: 'check' }))}notes:\n${note()}`, `${QCLEAN}notes:\n${note({ line: 2, evidence: 'two buyers can spend one card', harm: 'high' })}`);
  assert.equal(result.code, 2, shown(result));
  assert.match(result.out, /^DIRECT a-one:N2: two buyers can spend one card, built in this run before the intent review$/m);
  assert.doesNotMatch(result.out, /DIRECT a-one:N1/);
  assert.deepEqual(lib.parseYaml(read(h.tree, NOTES)).notes.map(({ id, lens, harm }) => [id, lens, harm]), [['a-one:N1', 'contract', 'low'], ['a-one:N2', 'quality', 'high']]);
  for (const rel of [REVIEW, QUALITY]) assert.doesNotMatch(read(h.tree, rel), /notes/);
  assert.equal(git(h.tree, ['status', '--porcelain']), '');
  assert.match(git(h.tree, ['show', '--name-only', '--format=%s', 'HEAD']), /^specsmd\(alpha\): review a-one fix\n[^]*notes\/a-one\.yaml/);
});

test('a file of notes that does not read refuses the record before it counts anything, and the named copy lets it through', () => {
  for (const committed of [false, true]) {
    const h = started();
    const body = (evidence, more = '') => `${found(finding({ ground: 'check', evidence }))}${more}`;
    assert.equal(firstRound(h, body('the card is spent twice', `notes:\n${note({ harm: 'high' })}`), QCLEAN).code, 2);
    const first = git(h.tree, ['rev-parse', 'HEAD']);
    const broken = `${read(h.tree, NOTES)}built in this run\n`;
    if (committed) write(h.tree, NOTES, broken);
    write(h.tree, 'src/a.ts', 'export const a = 3;\n');
    git(h.tree, ['commit', '-qam', 'corrected\n\nItem: a-one']);
    write(h.tree, NOTES, broken);
    assert.equal(h.review().code, 3);
    write(h.tree, REVIEW, body('still spent twice', `notes:\n${note({ evidence: 'a card of no shop passes' })}`));
    write(h.tree, QUALITY, `${QCLEAN}# round two\n`);
    const ledgerBefore = ledger(h.tree);
    for (const time of ['once', 'again']) {
      refused(h.review(), committed ? new RegExp(`git checkout ${first.slice(0, 12)} -- ${NOTES}`) : new RegExp(`git checkout HEAD -- ${NOTES}`));
      assert.equal(ledger(h.tree), ledgerBefore, `refused ${time}, and nothing counted`);
    }
    git(h.tree, ['checkout', committed ? first : 'HEAD', '--', NOTES]);
    const result = h.review();
    assert.match(result.out, /^review a-one fix, recorded at \S+ \(\w+, 2 misses\)$/m, shown(result));
    assert.doesNotMatch(result.out, /DIRECT/);
    assert.deepEqual(lib.parseYaml(read(h.tree, NOTES)).notes.map(({ id }) => id), ['a-one:N1', 'a-one:N2']);
    assert.equal(git(h.tree, ['status', '--porcelain']), '');
  }
});

test('a note goes along with a mutant the record runs, and a malformed one is refused before anything runs', () => {
  const h = started();
  const mutant = entry({ criterion: 1, says: 'the value reads two', file: 'src/a.ts', line: 1, find: 'a = 2', replace: 'a = 3', test: '"! grep -q \'a = 3\' src/a.ts"' });
  write(h.tree, SPEC, `${read(h.tree, SPEC)}\n## Acceptance Criteria\n\n- [ ] the value reads two\n`);
  git(h.tree, ['commit', '-qam', 'the criterion']);
  const body = (one) => `${CLEAN}mutants:\n${mutant}notes:\n${one}`;
  // The criterion gives a breaker something to attack, so its file is one of the round.
  write(h.tree, BREAKER, breaking({ targets: ['criterion 1'] }));
  const signed = () => h.review(['--breaker', 'rev-b']);
  write(h.tree, QUALITY, QCLEAN);
  write(h.tree, REVIEW, body(note({ harm: 'medium' })));
  refused(signed(), /notes entry 1 harm reads medium/);
  write(h.tree, REVIEW, body(note()));
  const result = signed();
  assert.equal(result.code, 0, shown(result));
  assert.match(read(h.tree, REVIEW), /^ {4}caught: /m, 'the record wrote the file anew');
  assert.doesNotMatch(read(h.tree, REVIEW), /notes/);
  assert.match(read(h.tree, NOTES), /id: "?a-one:N1"?/);
});

test('a delta review writes a new small fault under notes, and its refusal says so', () => {
  const h = started();
  assert.equal(firstRound(h, found(finding({ ground: 'check' })), QCLEAN).code, 2);
  write(h.tree, 'src/a.ts', 'export const a = 3;\n');
  git(h.tree, ['commit', '-qam', 'the card is spent once']);
  refused(firstRound(h, found(finding({ severity: 'minor', evidence: 'the name is long' })), QCLEAN), /is new and minor: a delta review adds no minor\..*or write it under notes, with its harm/);
  write(h.tree, REVIEW, `${CLEAN}# round two\nnotes:\n${note({ evidence: 'the name is long' })}`);
  write(h.tree, QUALITY, `${QCLEAN}# round two\n`);
  const result = h.review();
  assert.equal(result.code, 0, shown(result));
  assert.match(read(h.tree, NOTES), /the name is long/);
});

test('a review on record keeps the ground it was given, also once the plan it found open has its closed form', () => {
  const h = started();
  assert.equal(firstRound(h, found(finding({ ground: 'plan', file: SPEC })), QCLEAN).code, 2);
  write(h.tree, SPEC, formed(read(h.tree, SPEC)));
  write(h.tree, 'src/a.ts', 'export const a = 3;\n');
  git(h.tree, ['commit', '-qam', 'the closed form, and the code to it']);
  const again = h.review();
  assert.equal(again.code, 3, shown(again));
  assert.match(block(again.out, CONTRACT_AGENT).join('\n'), /^ {2}previous .*reviews\/a-one\.yaml$/m);
});

test('both dispatches say what a finding has to rest on, by the closed form of the item', () => {
  const h = started();
  const grounds = (agent) => block(h.review().out, agent).filter((line) => line.startsWith('  ground '));
  const contract = grounds(CONTRACT_AGENT);
  assert.match(contract[0], /check, plan, maker/);
  assert.equal(contract.some((line) => /^ {2}ground form/.test(line)), false);
  assert.ok(grounds(QUALITY_AGENT).some((line) => /^ {2}ground at every severity/.test(line)));
  write(h.tree, SPEC, formed(read(h.tree, SPEC)));
  git(h.tree, ['commit', '-qam', 'the closed form']);
  assert.ok(grounds(CONTRACT_AGENT).some((line) => /^ {2}ground form: /.test(line)));
});

test('one reader over several items is told what they share once, and under an item what is its own', () => {
  const h = deltas({ reviewed: ['a-one', 'a-two'], state: (text) => text.replace('    base_branch: main\n', `    flow: ${NEW}\n    base_branch: main\n`) });
  const spec = SPEC.replace('a-one', 'a-two');
  h.commit({ [spec]: formed(read(h.tree, spec)) }, 'the closed form of a-two');
  const [contract] = dispatches(h.call('--items', 'a-one,a-two').out);
  const grounds = (lines) => lines.filter((line) => line.startsWith('  ground ')).map((line) => /^ {2}ground ([\w-]+)/.exec(line)[1]);
  assert.deepEqual(grounds(contract.slice(0, contract.indexOf('  item a-one'))), ['check', 'plan', 'maker', 'world', 'secret', 'none', 'guard']);
  assert.deepEqual(grounds(itemLines(contract, 'a-one')), ['of', 'plan', 'address']);
  assert.deepEqual(grounds(itemLines(contract, 'a-two')), ['of', 'form', 'address']);
});

test('an intent planned before the rules is reviewed as it was', () => {
  const h = host();
  const sent = h.review();
  assert.doesNotMatch(sent.out, /^ {2}ground /m);
  refused(firstRound(h, `${CLEAN}notes:\n${note()}`, QCLEAN), /unknown key notes: an item review holds item, verdict, files, findings, mutants, pins, withdrawn only/);
  write(h.tree, REVIEW, CLEAN);
  write(h.tree, QUALITY, `${QCLEAN}notes:\n${note()}`);
  refused(h.review(), /unknown key notes: a quality review holds /);
  write(h.tree, REVIEW, found(finding(SECRET)));
  write(h.tree, QUALITY, found(quality()));
  const result = h.review();
  assert.equal(result.code, 2, shown(result));
  assert.match(ledger(h.tree), /review_misses: 1\n/);
  assert.equal(fs.existsSync(path.join(h.tree, NOTES)), false);
  write(h.tree, 'src/a.ts', 'export const a = 3;\n');
  git(h.tree, ['commit', '-qam', 'the card is spent once']);
  refused(firstRound(h, found(finding({ severity: 'minor', evidence: 'the name is long' })), QCLEAN), /as the previous review wrote them, or drop it/);
});
