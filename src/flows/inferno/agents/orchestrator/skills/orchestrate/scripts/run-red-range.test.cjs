'use strict';

/**
 * A red owed run stops the readers of the range it is red on (run-red-range.cjs): review --green names it, integrate says
 * whose readers stop, the dispatch of the correction lets their print go, and nothing they wrote counts.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { BRIEF, LEDGER, OLD, QUALITY, REVIEW, commit, finding, linesOf, onRecord, say, shop } = require('./run-correction-fixture.cjs');
const { BREAKER, breaking } = require('./run-review-breaker-fixture.cjs');
const { QUALITY_CONFIG } = require('./run-review-quality-fixture.cjs');
const { git, write } = require('./review-fixture.cjs');
const { writeFile } = require('./test-write.cjs');

/** Red while ../red stands beside the trees, so a run may turn green on the same code; the other one is red while docs/b.md says so. */
const [WHOLE, DOCS] = ['test ! -f ../red', '! grep -q broken docs/b.md'];
const CONFIG = QUALITY_CONFIG.replace('    - echo integrate ran\n', `    - ${WHOLE}\n    - "${DOCS}"\n  finalize_scopes:\n    "${DOCS}": ["docs/**"]\n`);
const CLEAN = 'item: a-one\nverdict: clean\nfiles: [src/a.ts]\n';
const [CONTRACT, LENS] = [`${CLEAN}`, `${CLEAN}standards: [.specs-inferno/standards/code.md, .specs-inferno/standards/docs.md]\n`];

/** The host with a-one built by a dispatch. `red` and `green` set what the outside of the trees says, and run integrate. */
function host(options = {}) {
  const h = shop({ config: CONFIG, editable: ['src/a.ts', 'src/a2.test.ts', 'docs/b.md'], ...options });
  h.correct({ 'src/a.ts': 'export const a = 3;\n' });
  const flag = path.join(path.dirname(h.fixture.root), 'red');
  const run = (code, ...extra) => {
    const result = h.at(['integrate', ...extra]);
    assert.equal(result.code, code, result.all);
    return result;
  };
  const red = (...extra) => {
    writeFile(flag, 'the machine is away\n');
    return run(2, ...extra);
  };
  const green = (...extra) => {
    fs.rmSync(flag, { force: true });
    return run(0, ...extra);
  };
  const printed = (...extra) => {
    const result = h.review(...extra);
    assert.equal(result.code, 3, result.all);
    assert.match(result.out, /^dispatch specsmd-inferno-reviewer /m, result.all);
    return { ...result, range: /^ {2}range (\S+)/m.exec(result.out)[1] };
  };
  const now = (...extra) => h.at(['review', '--item', 'a-one', '--green', ...extra]);
  const record = (round) => h.review('--reviewer', `rev-c${round}`, '--quality-reviewer', `rev-q${round}`, '--breaker', `rev-b${round}`);
  const wrote = (contract = CONTRACT, quality = LENS, attacks = breaking()) => {
    write(h.tree, REVIEW, contract);
    write(h.tree, QUALITY, quality);
    write(h.tree, BREAKER, attacks);
  };
  const noted = () => JSON.parse(fs.readFileSync(path.join(h.fixture.cache, 'specsmd-inferno', path.basename(h.fixture.root), 'review-lenses', 'alpha', 'a-one.json'), 'utf8')).ranges;
  return { ...h, red, green, run, printed, now, record, wrote, noted };
}
const STOP = /^stop the readers of a-one, unless this red is another item's: /m;
const exists = (h, rel) => fs.existsSync(path.join(h.tree, rel));

test('review --green on a range whose owed run ended red prints a red line with its log, until the same code is green', () => {
  const h = host();
  h.printed();
  assert.equal(h.now().out, '', 'nothing ran yet');
  h.red();
  const told = h.now();
  const [, log] = /^ {2}red test ! -f \.\.\/red (\/\S+\.log)$/m.exec(told.out) || [];
  assert.ok(log && fs.existsSync(log), told.all);
  assert.equal(told.out.trimEnd().split('\n').length, 1, 'the command of docs/ is not reached by this range');
  assert.deepEqual(JSON.parse(h.now('--json').out), { green: [], red: [{ command: WHOLE, log }] });
  h.green('--cause', 'the machine was away', '--by', 'lead');
  const after = h.now();
  assert.deepEqual([linesOf(after, 'red').length, linesOf(after, 'green').length], [0, 1], after.out);
});

test('a red counts for the commit it ran on and those under it, and for no range that came after it', () => {
  const h = host();
  h.printed();
  write(h.fixture.root, 'src/b.ts', 'export const b = 9;\n');
  commit(h.fixture.root, 'main moves');
  h.red();
  assert.notEqual(git(h.tree, ['rev-parse', 'HEAD^2']), '', 'the base was folded in first');
  assert.equal(linesOf(h.now(), 'red').length, 1, 'red on the fold of the commit under review');
  write(h.tree, 'src/a.ts', 'export const a = 4;\n');
  commit(h.tree, 'corrected');
  h.printed();
  assert.equal(linesOf(h.now(), 'red').length, 0, 'nobody ran it on the newer one');
});

test('a red from before the print counts on the same code, one green on the commit itself does not, and no more does one another wrote into', () => {
  const h = host();
  h.red();
  write(h.tree, BRIEF, '# Intent: Alpha\n\nThe plan moves on.\n');
  commit(h.tree, 'the plan alone');
  h.printed();
  assert.equal(linesOf(h.now(), 'red').length, 1, 'by what the command reads');
  const file = path.join(h.fixture.cache, fs.readdirSync(h.fixture.cache, { recursive: true }).find((one) => one.endsWith('gate-verdict.json')));
  const held = JSON.parse(fs.readFileSync(file, 'utf8'));
  writeFile(file, JSON.stringify({ ...held, reds: held.reds.map((red) => ({ ...red, beside: true })) }));
  assert.equal(linesOf(h.now(), 'red').length, 0, 'a file of another moved under it');

  const g = host();
  g.printed();
  g.green();
  write(g.fixture.root, 'src/b.ts', 'export const b = 9;\n');
  commit(g.fixture.root, 'main moves');
  assert.doesNotMatch(g.red().out, STOP);
  assert.deepEqual(linesOf(g.now(), 'red'), [], 'the fold broke it, and no line these readers have');
});

test('a red landing names no reader: the item it lands is the first to look at', () => {
  const h = host();
  h.printed();
  h.wrote();
  assert.equal(h.record(1).code, 0);
  write(h.tree, 'src/b.ts', 'export const b = 3;\n');
  commit(h.tree, 'b built\n\nItem: a-two');
  const printed = h.at(['review', '--item', 'a-two']);
  assert.match(printed.out, /^dispatch specsmd-inferno-reviewer /m, printed.all);
  assert.doesNotMatch(h.red('--item', 'a-one').out, /^stop the readers/m);
  assert.match(h.red().out, /^stop the readers of a-two, /m);
});

test('a red of a command the range does not reach, and of one the gate alone runs, is none of it', () => {
  const h = host();
  h.printed();
  write(h.tree, 'docs/b.md', 'broken\n');
  commit(h.tree, 'the sibling of a-one');
  assert.doesNotMatch(h.run(2).out, STOP, 'the red of a sibling');
  assert.deepEqual(linesOf(h.now(), 'red'), [], h.now().out);
  const g = host({ config: `${CONFIG.replace('  finalize_scopes:', `  finalize:\n    - test ! -f ../red && true\n  finalize_scopes:`).replace(`    - ${WHOLE}\n`, '')}` });
  g.printed();
  writeFile(path.join(path.dirname(g.fixture.root), 'red'), 'x\n');
  assert.equal(g.at(['gate']).code === 0, false);
  assert.deepEqual(linesOf(g.now(), 'red'), []);
});

test('a red integrate says first whose readers stop, what is not recorded, and the call for the warm builder', () => {
  const h = host();
  assert.doesNotMatch(h.red().out, STOP, 'no review is printed');
  h.correct({ 'src/a.ts': 'export const a = 4;\n' });
  h.printed();
  const told = h.red();
  const [first] = told.out.split('\n');
  assert.match(first, STOP, told.out);
  assert.ok(first.includes(`${WHOLE} is red on the commit they read. Record nothing they wrote, and it is no miss. Send this red to its warm builder first, right before `), first);
  assert.match(first, /run\.cjs dispatch-log alpha --item a-one --tier cheap --agent specsmd-inferno-builder-cheap --tree \S+, and review it again once the correction is committed$/);
  h.passed(h.send());
  assert.doesNotMatch(h.run(2).out, STOP, 'the print is let go');
});

test('a run as its own process says the same where it is waited for, and a green one and a recorded review say nothing', () => {
  const h = host();
  h.printed();
  writeFile(path.join(path.dirname(h.fixture.root), 'red'), 'x\n');
  h.run(0, '--detach');
  assert.match(h.run(2, '--wait').out, STOP);
  h.wrote();
  const held = h.record(1);
  assert.equal(held.code, 0, held.all);
  assert.doesNotMatch(h.red().out, STOP);
  h.correct({ 'src/a.ts': 'export const a = 4;\n' });
  h.printed();
  assert.doesNotMatch(h.green().out, STOP);
});

test('the dispatch for a red goes out without --why, lets the print go and counts no miss, and one without a red waits as it did', () => {
  const h = host();
  h.printed();
  const refused = h.send();
  assert.match(refused.all, /\[REVIEW_UNRECORDED\] refusing a builder for a-one: its review was printed over/);
  assert.equal(h.noted().length, 3);
  h.red();
  assert.equal(h.noted().length, 3, 'a rerun may still turn it green');
  const sent = h.correct({ 'src/a.ts': 'export const a = 4;\n' });
  assert.match(sent.out, /^the open review of a-one is let go: a red stopped its readers, nothing they write is recorded, and it is no miss$/m);
  assert.deepEqual(h.noted(), []);
  assert.doesNotMatch(fs.readFileSync(path.join(h.tree, LEDGER), 'utf8'), /review_misses/);
  h.printed();
  assert.match(h.send().all, /\[REVIEW_UNRECORDED\]/, 'the next print waits again');
});

test('a red lifts the open round and the ask of the ladder, and no decision the plan owes', () => {
  const h = host({ spec: { input: 'own' } });
  const [, id] = /^dispatch (\S+)$/m.exec(h.passed(h.send()).out);
  onRecord(h.tree, { misses: 2, weight: 'repeat', findings: [finding({ repeat: 'true' })] });
  assert.match(h.send().all, /\[LADDER\]/);
  write(h.tree, 'src/a.ts', 'export const a = 5;\n');
  h.passed(h.accept(id, ['src/a.ts']));
  commit(h.tree, 'corrected');
  h.printed();
  assert.match(h.send().all, /\[REVIEW_UNRECORDED\]/);
  h.red();
  assert.match(h.send().all, /\[UNDECIDED\]/);
  say(h.tree, { criteria: ['The page shows the name on the parcel, a dash too'] });
  commit(h.tree, 'the decision stands in the item');
  assert.match(h.send().all, /^logged a-one /m);
});

test('a file a stopped reader still wrote is read by nobody, before the next print and after it', () => {
  const h = host();
  const { range } = h.printed();
  h.red();
  h.correct({ 'src/a.ts': 'export const a = 4;\n' });
  h.wrote();
  const next = h.printed();
  const aside = linesOf(next, 'set');
  assert.equal(aside.length, 3, next.out);
  const [, kept] = /^set aside \S+reviews\/a-one\.yaml: a reader that a red stopped wrote it, so nobody reads it\. It is kept at (\S+)$/.exec(aside[0]) || [];
  assert.equal(fs.readFileSync(kept, 'utf8'), CONTRACT);
  assert.equal(fs.readFileSync(/ It is kept at (\S+-breaker-\S+)$/.exec(aside[2])[1], 'utf8'), breaking());
  assert.deepEqual([REVIEW, QUALITY, BREAKER].map((rel) => exists(h, rel)), [false, false, false]);
  assert.notEqual(next.range, range);
  assert.equal(linesOf(next, 'read').filter((line) => line.startsWith(`read ${next.range}: `)).length, 3, 'the new readers name their range');

  const attacks = `${breaking()}read: ${next.range}\n`;
  h.wrote(`${CONTRACT}read: ${range}\n`, `${LENS}read: ${next.range}\n`, attacks);
  const waits = h.record(1);
  assert.match(waits.out, /^set aside \S+reviews\/a-one\.yaml: /m, waits.all);
  assert.deepEqual([exists(h, REVIEW), exists(h, QUALITY)], [false, true], 'the other one is of the new print');
  h.wrote(CONTRACT, `${LENS}read: ${next.range}\n`, attacks);
  const unsaid = h.record(1);
  assert.equal(unsaid.code, 2, unsaid.all);
  assert.match(unsaid.all, /\[BAD_REVIEW\] \S+reviews\/a-one\.yaml: it has no read line, and a reader that a red stopped may have written it: its dispatch printed /);
  h.wrote(`${CONTRACT}read: ${next.range}\n`, `${LENS}read: ${next.range}\n`, attacks);
  assert.equal(h.record(1).code, 0);
  write(h.tree, REVIEW, `${CONTRACT}read: ${range}\n`);
  assert.doesNotMatch(h.review().all, /set aside/, 'a record ends the stop');
});

test('a print of the range a red stopped counts anew, as where the correction had nothing to change', () => {
  const h = host();
  const { range } = h.printed();
  h.red();
  h.passed(h.send());
  h.green('--cause', 'the machine was away', '--by', 'lead');
  assert.equal(h.printed().range, range);
  h.wrote(`${CONTRACT}read: ${range}\n`, `${LENS}read: ${range}\n`, `${breaking()}read: ${range}\n`);
  const held = h.record(1);
  assert.equal(held.code, 0, held.all);
  assert.doesNotMatch(held.all, /set aside/);
});

test('the version on record comes back where a stopped reader wrote over it', () => {
  const h = host();
  onRecord(h.tree, {});
  const held = fs.readFileSync(path.join(h.tree, REVIEW), 'utf8');
  h.correct({ 'src/a.ts': 'export const a = 4;\n' });
  h.printed();
  h.red();
  h.correct({ 'src/a.ts': 'export const a = 5;\n' });
  write(h.tree, REVIEW, CONTRACT);
  const next = h.printed();
  assert.equal(linesOf(next, 'set').length, 1, next.out);
  assert.equal(fs.readFileSync(path.join(h.tree, REVIEW), 'utf8'), held);
  assert.equal(git(h.tree, ['status', '--porcelain']), '');
});

test('the dispatch of a review says that a red stops its readers, and an old intent runs as it did', () => {
  assert.match(host().printed().out, /^record only once \S.* exits other than 4: the record's mutants and those checks read one tree, and a red there stops these readers: do first what it prints$/m);
  const h = host({ state: OLD });
  const printed = h.printed();
  assert.match(printed.out, /exits other than 4: the record's mutants and those checks read one tree, and one correction holds every finding and every red$/m);
  assert.doesNotMatch(h.red().out, STOP);
  assert.equal(h.now().out, '');
  assert.deepEqual(JSON.parse(h.now('--json').out), { green: [] });
  assert.match(h.send().all, /\[REVIEW_UNRECORDED\]/);
  h.correct({ 'src/a.ts': 'export const a = 4;\n' }, { send: ['--why', 'integrate red'] });
  assert.equal(h.noted().length, 2, 'the print stands');
  h.wrote(`${CONTRACT}read: ${printed.range}\n`);
  assert.doesNotMatch(h.record(1).all, /set aside/);
});
