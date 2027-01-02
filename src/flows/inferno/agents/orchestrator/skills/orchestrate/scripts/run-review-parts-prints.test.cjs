'use strict';

/**
 * Which print the parts of a large item answer (run-review-join.cjs). A dispatch may go out twice while its readers are at work, and
 * another machine may record the round first: what each reader wrote counts for the range it read, and for no other review.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const lib = require('./run-lib.cjs');
const { CART, CART_TEST, MAIL, MAIL_TEST, breaks, lensFile, rows, shop, wrong } = require('./run-review-parts-fixture.cjs');
const { EDGES, finding, onRecord, sweeps } = require('./run-correction-fixture.cjs');
const { git, run, write } = require('./review-fixture.cjs');
const { dispatchedLenses, noteDispatched, notedRanges } = require('./run-review-quality.cjs');
const { dropEarlier } = require('./run-review-join.cjs');
const { writeFile } = require('./test-write.cjs');

const LENSES = ['contract', 'quality'];
/** A test of every text in docs/b.md that holds the stem. */
const LIST = `const ok = !/expl[o]it/.test(require('fs').readFileSync('docs/b.md', 'utf8'));
console.log(ok ? '# pass 1' : '# fail 1');
process.exit(ok ? 0 : 1);
`;
const findings = (...entries) => `findings:\n${entries.join('')}`;
const mutants = (...entries) => `mutants:\n${entries.join('')}`;
const doc = (h, lens) => lib.parseYaml(h.held(lens));
const head = (h) => git(h.tree, ['rev-parse', '--short', 'HEAD']);
const large = { [CART]: rows('cart', 300).replaceAll(' = ', ' = 1'), [MAIL]: rows('mail', 300).replaceAll(' = ', ' = 2') };
/** What the readers of the print `sent` write: a clean file each, over `read` where a line names a range. */
const wrote = (h, sent, read = null, lenses = LENSES) => lenses.forEach((lens) => sent[lens].forEach((one) =>
  writeFile(one.file, `${h.body(one).replace(/^read: .*\n/m, '')}${read === null ? '' : `read: ${read}\n`}`)));

/** A host whose first round ended in a finding of the cart and whose large correction is printed. */
function correcting() {
  const h = shop();
  h.print();
  h.say('contract', 1, findings(wrong(CART, 3)));
  h.rest();
  assert.match(h.record().out, /^review a-one fix, /m);
  h.change(large, 'corrected');
  return { h, sent: h.print() };
}

test('the readers of an earlier print are recorded at the end of the range they read, and what came after it is read next', () => {
  const { h, sent } = correcting();
  const read = head(h);
  h.change({ [CART]: large[CART].replace('cart5 = 15', 'cart5 = 99') }, 'one more');
  const later = h.print();
  assert.notEqual(later.contract[0].range, sent.contract[0].range);
  writeFile(sent.contract[0].file, h.body(sent.contract[0]));
  const waits = h.record(2);
  assert.match(waits.out, /^waiting on part 2 of 2 of the contract lens of a-one$/m, waits.all);
  assert.deepEqual(h.sentIn(waits.out).contract.map(({ range }) => range), later.contract.map(({ range }) => range), 'what goes out again is the newest print');
  wrote(h, sent, sent.contract[0].range);
  const done = h.record(2);
  assert.match(done.out, new RegExp(`^review a-one clean, recorded at ${read} `, 'm'), done.all);
  const next = h.print();
  assert.match(next.out, new RegExp(`^ {2}range ${read}\\.\\.${head(h)} `, 'm'), 'the change after it goes to a reader');
});

test('the parts of an earlier print count beside a newest one of one reader, once each of them is written and that reader wrote nothing', () => {
  for (const one of ['parts', 'reader']) {
    const { h, sent } = correcting();
    const read = head(h);
    h.change({ [CART]: rows('cart', 300).replace('cart5 = 5', 'cart5 = 55'), [MAIL]: rows('mail', 300) }, 'smaller');
    assert.equal(h.print().contract.length, 1);
    writeFile(sent.contract[0].file, h.body(sent.contract[0]));
    h.say('quality', 1);
    const waits = h.record(2);
    assert.equal(waits.code, 3, waits.all);
    assert.doesNotMatch(waits.out, /^waiting on part /m);
    wrote(h, sent, sent.contract[0].range, ['contract']);
    if (one === 'reader') h.say('contract', 1);
    const now = head(h);
    const done = h.call('--reviewer', one === 'parts' ? 'c-1,c-2' : 'c-1', '--quality-reviewer', 'q-1');
    assert.match(done.out, new RegExp(`^review a-one clean, recorded at ${one === 'parts' ? read : now} `, 'm'), done.all);
  }
});

test('files without a read line are of the first print, which asked for none', () => {
  const h = shop();
  const sent = h.print();
  const read = head(h);
  h.change({ [CART]: rows('cart', 300).replace('cart5 = 5', 'cart5 = 55') }, 'moved');
  h.print();
  wrote(h, sent);
  h.rest();
  const done = h.record();
  assert.match(done.out, new RegExp(`^review a-one clean, recorded at ${read} `, 'm'), done.all);
  assert.equal(done.code, 3, 'the change after it is owed');
});

test('parts of two prints make no file: the older one is still to come over the newer range, and no reader is told to claim that', () => {
  const { h, sent } = correcting();
  h.change({ [CART]: large[CART].replace('cart5 = 15', 'cart5 = 99') }, 'one more');
  const later = h.print();
  const [older, newer] = [sent.contract[0].range, later.contract[0].range];
  h.rest();
  writeFile(later.contract[0].file, h.body(sent.contract[0]));
  const waits = h.record(2);
  assert.equal(waits.code, 3, waits.all);
  assert.match(waits.out, new RegExp(`^waiting on part 1 of 2 of the contract lens of a-one: what lies there is of an earlier print, over ${older}$`, 'm'));
  assert.deepEqual(h.sentIn(waits.out).contract.map((one) => one.range), [newer]);
  writeFile(later.contract[0].file, h.body(sent.contract[0]).replace(/^read: .*\n/m, ''));
  const unsaid = h.record(2);
  assert.equal(unsaid.code, 2, unsaid.all);
  assert.ok(unsaid.err.includes(`it has no read line, and nobody can tell which print it answers: write under read the range its own dispatch printed, ${older} or ${newer}`), unsaid.err);
  h.say('contract', 1);
  const done = h.record(2);
  assert.equal(done.code, 0, done.all);
});

test('a part that names a range no dispatch printed is refused, whether or not the others name it too', () => {
  const { h, sent } = correcting();
  const off = `${head(h)}..${head(h)}`;
  const said = `read names "${off}", and its dispatch printed ${sent.contract[0].range}: write the range its own dispatch printed`;
  wrote(h, sent, off);
  const all = h.record(2);
  assert.equal(all.code, 2, all.all);
  assert.ok(all.err.includes(said), all.err);
  h.say('contract', 1);
  const one = h.record(2);
  assert.equal(one.code, 2, one.all);
  assert.ok(one.err.includes(`part 2 of 2 of the contract lens, by contract-2-2: ${said}`), one.err);
});

test('a copy that is gone is not made anew once HEAD moved on: the round is printed anew over what stands now', () => {
  const h = shop();
  const sent = h.print();
  h.say('contract', 1);
  git(h.tree, ['worktree', 'remove', '--force', /^ {2}copy (\S+):/m.exec(sent.contract[1].lines.join('\n'))[1]]);
  h.change({ [CART]: rows('cart', 300).replace('cart5 = 5', 'cart5 = 55') }, 'moved');
  const again = h.print();
  assert.doesNotMatch(again.out, /^waiting on part /m);
  assert.deepEqual(again.contract.map(({ range }) => range.split('..')[1]), [head(h), head(h)]);
});

// --- a file of the lens that no join made --------------------------------------------------------------

/** What the reader of the print `one` says, in the file of its lens in the tree and not in the one its dispatch named. */
const astray = (h, lens, one, by = (body) => body) => write(h.tree, lensFile(lens), by(h.body(one)));
const pending = (h, lens) => git(h.tree, ['status', '--porcelain', '--', lensFile(lens)]) !== '';
const same = (before, h) => assert.equal(git(h.tree, ['rev-parse', 'HEAD']), before, 'nothing is recorded');

test('a file of a lens in parts that no join made is recorded by nobody: it is set aside, and each part is still to come', () => {
  for (const lens of LENSES) {
    const h = shop();
    const sent = h.print();
    h.rest();
    for (const { file } of sent[lens]) fs.rmSync(file);
    astray(h, lens, sent[lens][0]);
    const before = git(h.tree, ['rev-parse', 'HEAD']);
    const refused = h.record();
    assert.equal(refused.code, 3, refused.all);
    same(before, h);
    for (const n of [1, 2]) assert.match(refused.out, new RegExp(`^waiting on part ${n} of 2 of the ${lens} lens of a-one$`, 'm'));
    const [, kept] = new RegExp(`^set aside ${lensFile(lens)}: the ${lens} lens of a-one went out in parts, and no join wrote this file, .* It is kept at (\\S+)$`, 'm').exec(refused.out) || [];
    assert.ok(kept, refused.out);
    assert.equal(fs.readFileSync(kept, 'utf8'), h.body(sent[lens][0]), 'what somebody wrote is not lost');
    assert.equal(pending(h, lens), false);
    h.rest();
    assert.equal(h.record().code, 0);
  }
});

test('such a file records nothing where no dispatch can go out again either, and beside one part that is written', () => {
  const h = shop();
  const sent = h.print();
  h.rest();
  fs.rmSync(sent.contract[1].file);
  git(h.tree, ['worktree', 'remove', '--force', /^ {2}copy (\S+):/m.exec(sent.contract[1].lines.join('\n'))[1]]);
  h.change({ [CART]: rows('cart', 300).replace('cart5 = 5', 'cart5 = 55') }, 'moved');
  astray(h, 'contract', sent.contract[0]);
  const before = git(h.tree, ['rev-parse', 'HEAD']);
  const anew = h.record();
  assert.equal(anew.code, 3, anew.all);
  same(before, h);
  assert.match(anew.out, /^set aside /m);
});

test('a refusal of the same call says where the file it set aside is kept', () => {
  const h = shop();
  const sent = h.print();
  astray(h, 'contract', sent.contract[0]);
  write(h.tree, CART, 'not committed\n');
  const refused = h.call();
  assert.equal(refused.code, 2, refused.all);
  assert.match(refused.err, /ERROR \[DIRTY\] refusing to review a-one over uncommitted work in src\/cart\.ts/);
  assert.match(refused.err, /^set aside \S+a-one\.yaml: .* It is kept at \S+$/m);
});

test('the reader of a print that had the whole lens is recorded at the range it read, also once a later print is in parts', () => {
  for (const line of ['named', 'first']) {
    const h = shop();
    if (line === 'named') {
      h.print();
      h.say('contract', 1, findings(wrong(CART, 3)));
      h.rest();
      assert.match(h.record().out, /^review a-one fix, /m);
      h.change({ [CART]: rows('cart', 300).replace('cart5 = 5', 'cart5 = 55') }, 'small');
    } else {
      h.change({ [CART]: rows('cart', 3), [MAIL]: rows('mail', 3) }, 'small');
    }
    const whole = h.print();
    assert.equal(whole.contract.length, 1, whole.out);
    const read = head(h);
    h.change(large, 'grown');
    assert.equal(h.print().contract.length, 2);
    for (const lens of LENSES) astray(h, lens, whole[lens][0]);
    const done = h.call('--reviewer', 'whole-c', '--quality-reviewer', 'whole-q', ...(line === 'named' ? [] : ['--breaker', 'whole-b']));
    assert.doesNotMatch(done.out, /^set aside /m);
    assert.match(done.all, line === 'named' ? new RegExp(`^review a-one clean, recorded at ${read} `, 'm') : /breaker/, done.all);
  }
});

test('a file that names the range of a print in parts is none of the reader a later print has for the whole lens', () => {
  const { h, sent } = correcting();
  const before = head(h);
  h.change({ [CART]: rows('cart', 300).replace('cart5 = 5', 'cart5 = 55'), [MAIL]: rows('mail', 300) }, 'smaller');
  assert.equal(h.print().contract.length, 1);
  h.rest();
  astray(h, 'contract', sent.contract[0]);
  const refused = h.record(2);
  assert.equal(refused.code, 3, refused.all);
  assert.doesNotMatch(refused.out, new RegExp(`recorded at ${before}`));
  assert.match(refused.out, /^set aside /m);
  h.rest();
  assert.equal(h.record(2).code, 0);
});

test('a file without a read line whose first print was in parts is asked for its range where a later one had one reader', () => {
  const h = shop();
  h.print();
  h.change({ [CART]: rows('cart', 30), [MAIL]: rows('mail', 30) }, 'smaller');
  const one = h.print();
  assert.equal(one.contract.length, 1, one.out);
  h.rest();
  astray(h, 'contract', one.contract[0], (body) => body.replace(/^read: .*\n/m, ''));
  const before = git(h.tree, ['rev-parse', 'HEAD']);
  const refused = h.record();
  assert.equal(refused.code, 2, refused.all);
  same(before, h);
  assert.ok(refused.err.includes(`${lensFile('contract')}: it has no read line`) && refused.err.includes(one.contract[0].range), refused.err);
  astray(h, 'contract', one.contract[0]);
  assert.equal(h.record().code, 0);
});

test('a file the join made stays the one that is recorded: after a red mutant, a fold and a killed record, and with its parts gone', () => {
  const h = shop();
  const sent = h.print();
  h.say('contract', 1, mutants(breaks(1, CART)));
  h.say('contract', 2, mutants(breaks(2, MAIL, { find: 'mail7 = 0' })));
  h.rest();
  assert.match(h.record().err, /mutants entry 1: find occurs 0 times /);
  const file = path.join(h.tree, lensFile('contract'));
  h.edit(file, (body) => body.replace('find: "mail7 = 0"', 'find: "mail0 = 0"').replace('find: mail7 = 0', 'find: mail0 = 0'));
  const made = h.held('contract');
  // The base moves, and the intent takes it in while the file waits for its record.
  const root = h.fixture.root;
  writeFile(path.join(root, 'docs/other.md'), 'another intent\n');
  git(root, ['add', '-A']);
  git(root, ['commit', '-q', '-m', 'another intent landed']);
  git(h.tree, ['merge', '-q', '--no-edit', git(root, ['rev-parse', 'HEAD'])]);
  for (const { file: part } of [...sent.contract, ...sent.quality]) fs.rmSync(part);
  const asked = h.call();
  assert.doesNotMatch(asked.all, /^(?:set aside|waiting on part) /m);
  assert.equal(h.held('contract'), made);
  const started = h.record(1, '--detach');
  assert.equal(started.code, 0, started.all);
  const done = h.call('--wait');
  assert.equal(done.code, 0, done.all);
  assert.match(done.out, /^review a-one clean, /m);
});

/** A host whose two contract parts are joined, in a file that waits since a mutant of it was refused and is mended there. */
function waiting() {
  const h = shop();
  const sent = h.print();
  const read = head(h);
  h.rest();
  h.say('contract', 1, mutants(breaks(1, CART, { find: 'cart7 = 0' })));
  assert.match(h.record().err, /mutants entry 1: find occurs 0 times /);
  h.edit(path.join(h.tree, lensFile('contract')), (body) => body.replace(/find: "?cart7 = 0"?/, 'find: "cart0 = 0"'));
  return { h, sent, read, all: [...sent.contract, ...sent.quality] };
}

/** A call that began before the last part was written: it prints anew over what a call beside it joined, one reader per lens or its `parts`. Returns the range. */
function overJoined({ h, all }, inParts) {
  write(h.tree, CART, rows('cart', 300).replace('cart5 = 5', 'cart5 = 55'));
  git(h.tree, ['commit', '-q', '-m', 'moved\n\nItem: a-one', '--', CART]);
  process.env.XDG_CACHE_HOME = h.fixture.cache;
  const printed = notedRanges(h.tree, 'alpha', 'a-one');
  const range = `${printed[0].printed.split('..')[0]}..${head(h)}`;
  dropEarlier(h.tree, { intent: { id: 'alpha' }, item: { id: 'a-one' }, rel: lensFile('contract'), qualityRel: lensFile('quality') });
  noteDispatched(h.tree, 'alpha', 'a-one', dispatchedLenses(h.tree, 'alpha', 'a-one'),
    printed.map(({ lens, standards, attacks, parts }) => [lens, range, standards, [], false, attacks, inParts ? parts : null]));
  assert.ok(all.every(({ file }) => !fs.existsSync(file)), 'what the readers of the earlier print wrote goes');
  return range;
}

test('a file the join made waits for its record also where a new print goes out beside it: it is taken, and no part is sent again', () => {
  for (const inParts of [true, false]) {
    const at = waiting();
    const { h, read } = at;
    const [made] = h.held('contract').split('mutants:');
    overJoined(at, inParts);
    const alone = h.call('--reviewer', 'contract-1-1', '--quality-reviewer', 'quality-1-1', '--breaker', 'breaker-1');
    assert.match(alone.err, /ERROR \[NO_REVIEWER\] .*2 readers wrote the contract lens/, alone.all);
    const done = h.record();
    assert.doesNotMatch(done.all, /^(?:set aside|waiting on part) /m, inParts ? 'parts' : 'one reader');
    assert.match(done.out, new RegExp(`^review a-one clean, recorded at ${read} `, 'm'), done.all);
    assert.ok(h.held('contract').startsWith(made));
  }
});

test('a file the join made stays so once its reader takes off it what a later commit deleted', () => {
  const { h, all } = waiting();
  all.forEach(({ file }) => fs.rmSync(file));
  fs.rmSync(path.join(h.tree, MAIL_TEST));
  git(h.tree, ['commit', '-q', '-m', 'dropped\n\nItem: a-one', '--', MAIL_TEST]);
  assert.match(h.record().err, new RegExp(`files lists ${MAIL_TEST}, which is not in the tree`));
  for (const lens of LENSES) h.edit(path.join(h.tree, lensFile(lens)), (body) => body.split('\n').filter((line) => !/^\s*- "?src\/mail\.test\.ts"?$/.test(line)).join('\n'));
  assert.ok(!doc(h, 'contract').files.includes(MAIL_TEST));
  const done = h.record();
  assert.match(done.out, /^review a-one clean, recorded at /m, done.all);
});

test('a file the one reader of a new print writes over the one the join made is recorded as its own, over the range it read', () => {
  const at = waiting();
  const { h, sent } = at;
  const range = overJoined(at, false);
  write(h.tree, lensFile('contract'), `${h.body({ ...sent.contract[0], paths: sent.contract.flatMap(({ paths }) => paths) })}read: ${range}\n`);
  const done = h.call('--reviewer', 'whole', '--quality-reviewer', 'quality-1-1,quality-1-2', '--breaker', 'breaker-1');
  assert.doesNotMatch(done.all, /NO_REVIEWER|^set aside /m);
  assert.match(h.held('contract'), /^reviewer: whole$/m, done.all);
});

test('a file the reader of one part writes over the one the join made counts for no other part, whatever note lies there', () => {
  for (const how of ['a new print', 'the parts gone', 'the parts there']) {
    const at = waiting();
    const { h, sent, all } = at;
    const before = h.held('contract');
    const range = how === 'a new print' ? overJoined(at, true) : null;
    if (how === 'the parts gone') all.forEach(({ file }) => fs.rmSync(file));
    write(h.tree, lensFile('contract'), `${h.body(sent.contract[0])}${range ? `read: ${range}\n` : ''}`);
    const refused = h.record();
    assert.doesNotMatch(refused.out, /^review a-one /m, how);
    if (how === 'the parts there') {
      assert.match(refused.err, /part 1 of 2 of the contract lens, by contract-1-1: mutants entry 1: find occurs 0 times /);
      assert.equal(h.held('contract').split('mutants:')[0], before.split('mutants:')[0], 'its parts are joined anew');
      continue;
    }
    assert.equal(refused.code, 3, refused.all);
    assert.match(refused.out, /^set aside \S+: the contract lens of a-one went out in parts, and no join wrote this file/m);
    for (const n of [1, 2]) assert.match(refused.out, new RegExp(`^waiting on part ${n} of 2 of the contract lens of a-one$`, 'm'));
  }
});

// --- a review another machine recorded --------------------------------------------------------------

/** Another machine on the branch of `h`, with a cache of its own, whose readers find `found` and whose record this one pulls. */
function overtaken(h, round, found) {
  const home = path.dirname(h.fixture.root);
  const [other, cache] = [path.join(home, 'other'), path.join(home, 'other-cache')];
  git(home, ['clone', '-q', '-b', git(h.tree, ['rev-parse', '--abbrev-ref', 'HEAD']), h.fixture.root, other]);
  git(other, ['config', 'user.email', 'test@example.com']);
  git(other, ['config', 'user.name', 'Test']);
  const call = (...args) => run({ ...h.fixture, cache }, ['review', '--item', 'a-one', ...args, '--tree', other], other);
  const sent = h.sentIn(call().out);
  wrote(h, sent, sent.contract[0].range);
  writeFile(sent.contract[0].file, h.body(sent.contract[0], findings(found)));
  const done = call('--reviewer', `o-${round}-1,o-${round}-2`, '--quality-reviewer', `p-${round}-1,p-${round}-2`);
  assert.match(done.out, /^review a-one fix, /m, done.out + done.err);
  git(h.tree, ['pull', '-q', '--ff-only', other, 'HEAD']);
}

test('parts of a round another machine recorded first are passed over, and its blocker stands', () => {
  const { h, sent } = correcting();
  h.rest();
  overtaken(h, 2, wrong(CART, 7, 'blocker', 'the card pays twice'));
  const at = git(h.tree, ['rev-parse', 'HEAD']);
  const late = h.record(2);
  assert.equal(late.code, 2, late.all);
  assert.match(late.out, /^FINDING .*the card pays twice/m);
  assert.match(late.out, new RegExp(`^passed over ${sent.contract[0].file} and ${sent.contract[1].file}: .* before the review on record`, 'm'));
  assert.equal(git(h.tree, ['rev-parse', 'HEAD']), at, 'nothing is recorded');
  assert.equal(doc(h, 'contract').findings[0].severity, 'blocker');
  h.change({ [CART]: large[CART].replaceAll(' = 1', ' = 3'), [MAIL]: large[MAIL].replaceAll(' = 2', ' = 4') }, 'corrected again');
  const next = h.print();
  assert.ok(sent.contract.every(({ file }) => !fs.existsSync(file)), 'the next print starts with none');
  assert.equal(next.contract.length, 2, next.out);
  h.rest();
  const done = h.record(3);
  assert.equal(done.code, 0, done.all);
  assert.doesNotMatch(done.out, /^passed over /m);
});

// --- what one part may say beside another ------------------------------------------------------------

test('one line two parts give keeps the mark of a kind that came back, whichever of them gives it', () => {
  const { h } = correcting();
  const marked = `${wrong(CART, 9)}    repeat: true\n`;
  h.say('contract', 1, findings(wrong(CART, 3), marked));
  h.say('contract', 2, findings(wrong(CART, 9, 'blocker', 'the mail shows it too')));
  h.rest();
  assert.match(h.record(2).out, /^review a-one fix, /m);
  const [, joined] = doc(h, 'contract').findings;
  assert.deepEqual([joined.line, joined.severity, joined.evidence, joined.repeat], ['9', 'blocker', 'the mail shows it too', 'true']);
});

test('a secret one row ends stays a finding beside another one on its line', () => {
  const h = shop();
  h.print();
  h.say('contract', 1, findings(wrong(CART, 3, 'major', 'a customer name stands in the card').replace('ground: check', 'ground: secret\n    where: name')));
  h.say('contract', 2, findings(wrong(CART, 3, 'blocker')));
  h.rest();
  assert.match(h.record().out, /^review a-one fix, /m);
  assert.deepEqual(doc(h, 'contract').findings.map(({ ground, severity }) => [ground, severity]), [['secret', 'major'], ['check', 'blocker']]);
});

test('the first reader plants its sentence under the criterion that came back, also where that one is of another part', () => {
  const h = shop({ sent: true, limit: 200, spec: { edges: EDGES }, editable: ['src/**', 'docs/b.md'], files: { 'docs/b.md': 'docs\nA fault is open to exploitation.\n', 'checks/list.cjs': LIST } });
  sweeps(h.tree, 'exploit');
  h.correct({ 'docs/b.md': 'docs\nA fault in use by a thief is reported.\n' });
  onRecord(h.tree, { misses: 2, findings: [finding({ file: 'docs/b.md', repeat: 'true' })] });
  h.correct({ 'docs/b.md': 'docs\nA fault is reported.\n', 'src/list.test.ts': `${rows('of', 20)}// every text that holds it\n`, ...large,
    [CART_TEST]: `import { cart0 } from './cart';\n${rows('of', 21)}`, [MAIL_TEST]: `import { mail0 } from './mail';\n${rows('of', 21)}` });
  const sent = h.print();
  const plant = (at) => `  - criterion: "${at}"\n    file: docs/b.md\n    line: 2\n    find: A fault is reported.\n    replace: A fault is reported. Nobody will exploit it.\n    test: node checks/list.cjs\n`;
  const own = sent.contract.map((one) => /^ {2}criteria (\d)/m.exec(one.lines.join('\n'))?.[1]);
  const theirs = own.find((number, index) => index > 0 && number);
  assert.ok(theirs, sent.out);
  h.say('contract', 1, mutants(plant(theirs)));
  h.rest();
  const done = h.record(2);
  assert.doesNotMatch(done.err, /is of criterion/, done.all);
  assert.match(h.held('contract'), /Nobody will exploit it/);
});

test('an answer to a file more readers wrote is recorded under all of them, and never under one alone', () => {
  const h = shop();
  h.print();
  h.say('contract', 1, mutants(breaks(1, CART, { test: 'node checks/none.cjs' })));
  h.say('contract', 2, mutants(breaks(2, MAIL, { test: 'node checks/none.cjs' })));
  h.rest();
  const asked = h.record();
  assert.match(asked.out, /^have each of them answer in that file first, then record once under every reader that wrote it, --reviewer contract-1-1,contract-1-2: /m, asked.all);
  const file = path.join(h.tree, lensFile('contract'));
  h.edit(file, (body) => body.replace('mutants:\n', `mutants:\n${breaks(1, CART)}`));
  for (const ids of ['contract-1-1', 'contract-1-2', 'contract-1-1,fresh', 'contract-1-2,contract-1-1']) {
    const refused = h.call('--reviewer', ids);
    assert.equal(refused.code, 2, refused.all);
    assert.ok(refused.err.includes('ERROR [NO_REVIEWER] ') && refused.err.includes('name --reviewer contract-1-1,contract-1-2'), refused.err);
  }
  const first = h.call('--reviewer', 'contract-1-1,contract-1-2');
  assert.equal(first.code, 0, first.all);
  h.edit(file, (body) => body.replace('mutants:\n', `mutants:\n${breaks(2, MAIL)}`));
  const second = h.call('--reviewer', 'contract-1-1,contract-1-2');
  assert.equal(second.code, 0, second.all);
  assert.match(h.held('contract'), /^reviewer: contract-1-1,contract-1-2$/m);
  assert.deepEqual(doc(h, 'contract').mutants.filter(({ caught }) => caught === 'yes').map(({ criterion }) => criterion).sort(), ['1', '2']);
});
