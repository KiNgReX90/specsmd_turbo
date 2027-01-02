'use strict';

/**
 * What answers a sweep (run-sweep-item.cjs): a hand-back names a file with how many of its lines stay and one reason, and past
 * fifty lines no file is named any more, since the item owes a closed-list test. The sweep itself is in run-correction.test.cjs.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const {
  A_FILE, BRIEF, CLAIM, DONE, OLD, OWNS, QUALITY, REVIEW, SPEC, commit, finding, goesOut, linesOf, onRecord, owed, shop, stays, sweeps,
} = require('./run-correction-fixture.cjs');
const { BREAKER, breaking } = require('./run-review-breaker-fixture.cjs');
const { git, write } = require('./review-fixture.cjs');

const LAW = 'docs/law.md';
const TEST = 'src/list.test.ts';
/** A test that holds the stem. What it has to do besides is the contract lens's to read. */
const NAMES_STEM = '// each sentence with exploit in it stands on the list\n';
const CHECKS = '<the golden files or the checks that hold every such text>';
const rules = (count) => Array.from({ length: count }, (_, at) => `Rule ${at + 1} on an exploit.\n`).join('');
/** An item whose sweep hits `count` lines, all of one file, and the host round it. */
function law(count, options = {}) {
  const h = shop({ files: { [LAW]: rules(count) }, editable: [...OWNS.editable, LAW], ...options });
  sweeps(h.tree, options.pattern || 'exploit');
  return h;
}
/** The spec of a-one holds its closed list from the next commit on. */
function lists(h, ...entries) {
  write(h.tree, SPEC, `${fs.readFileSync(path.join(h.tree, SPEC), 'utf8').trimEnd()}\n\n## Closed list\n\n${entries.join('\n')}\n`);
  return commit(h.tree, 'the closed list');
}
const idOf = (sent) => /^dispatch (\S+)$/m.exec(sent.out)[1];
const asksTest = (out, count) => assert.match(out, new RegExp(`the correction of a-one names no file and owes a closed-list test, in a test file of its own that holds the stem: git grep -n -i 'exploit' hits ${count} lines, past the 50 where a sweep ends\\. ` +
  'The test takes every sentence that holds the stem, with a stem per language the app ships, '));
/** Nothing of the sweep is asked any more, in no dispatch and in no review. The accept of a line that waits on a run (run-owed-say.cjs) is no ask of it. */
function asksNothing(h, why) {
  const sent = h.passed(h.send('--why', 'one more'));
  assert.doesNotMatch(sent.out.replace(/^its accept takes those: run\.cjs accept-dispatch \S+ --changed-paths '[^']*' --owed-runs '[^']*' --tree \S+$/m, ''), /sweep|closed-list|accept-dispatch/, why);
  goesOut(h.review());
}

// --- a file, its count and one reason --------------------------------------------------------------------------

test('a count that no longer holds names nothing: one line more, and one fewer, is refused with the count as it is now', () => {
  const h = shop(OWNS);
  const page = (...lines) => {
    write(h.tree, 'docs/b.md', `docs\n${lines.map((line) => `${line}\n`).join('')}`);
    commit(h.tree, 'the page');
  };
  sweeps(h.tree, 'exploit');
  page('Exploited once.', 'Exploited twice.');
  const { id } = h.correct({ 'src/b.ts': DONE['src/b.ts'] }, { accept: stays({ 'docs/b.md': [2, 'a quote of the law'] }) });
  assert.deepEqual(linesOf(goesOut(h.review()), 'stays'),
    Array(2).fill("stays docs/b.md: 2 lines were left standing of what git grep -n -i 'exploit' hits there, since a quote of the law. Judge that reason for each"), 'both lenses get the file, its count and the reason');
  page('One more.', '  Is it exploited?', 'They exploit it.');
  goesOut(h.review());
  page('Exploited once.', 'Exploited twice.', 'Exploited now.');
  owed(h.review(), '  docs/b.md: 3 lines, and its hand-back names 2\n    2: Exploited once.\n    3: Exploited twice.\n    4: Exploited now.\n');
  page('Exploited once.');
  owed(h.review(), '  docs/b.md: 1 line, and its hand-back names 2\n    2: Exploited once.\n');
  h.passed(h.accept(id, ['src/b.ts'], ...stays({ 'docs/b.md': [1, 'the last quote'] })));
  goesOut(h.review());
  page('Exploited once.', 'Exploited twice.');
  owed(h.review(), '  docs/b.md: 2 lines, and its hand-back names 1\n');
});

test('--stays takes a file with its count and a reason, and refuses anything else at once', () => {
  const h = shop({ files: { ...CLAIM, 'docs/b.md': `${CLAIM['docs/b.md']}An exploit.\n` } });
  const sent = h.passed(h.send('--sweep', 'exploit'));
  const say = (named) => h.accept(idOf(sent), [], '--stays', typeof named === 'string' ? named : JSON.stringify(named));
  const usage = `--stays is a JSON object of a file, how many of its lines stay and one reason for them: '{${A_FILE}}'`;
  for (const [named, text] of [
    ['docs/b.md', usage], [[], usage], [{}, usage], ['null', usage],
    [{ 'docs/b.md:2': 'why' }, `no sweep of a-one hits docs/b.md:2. ${usage}`], [{ 'docs/a.md': { lines: 1, why: 'why' } }, 'no sweep of a-one hits docs/a.md'],
    [{ 'docs/b.md': { lines: 1, why: 'why' } }, 'docs/b.md holds 2 lines of the sweep, not 1'], [{ 'docs/b.md': { lines: 3, why: 'why' } }, 'docs/b.md holds 2 lines of the sweep, not 3'],
    [{ 'docs/b.md': 'why' }, 'docs/b.md holds 2 lines of the sweep, and its entry gives no count'], [{ 'docs/b.md': { lines: '2', why: 'why' } }, 'and its entry gives no count'],
    [{ 'docs/b.md': { lines: 2 } }, 'docs/b.md has no reason'], [{ 'docs/b.md': { lines: 2, why: ' ' } }, 'docs/b.md has no reason'],
    [{ 'docs/b.md': { lines: 2, why: '<why they stay>' } }, 'docs/b.md has no reason'], [{ test: CHECKS }, 'test has no reason'], [{ test: '' }, 'test has no reason'],
  ]) {
    const refused = say(named);
    assert.equal(refused.code, 1, JSON.stringify(named));
    assert.ok(refused.all.includes(text), refused.all);
  }
  // Counted as the builder left it, in a file git does not know yet too, and not as HEAD has it.
  write(h.tree, 'docs/b.md', 'docs\nAn exploit.\n');
  write(h.tree, 'src/a2.test.ts', '// what is exploited\n');
  assert.match(say({ 'docs/b.md': { lines: 2, why: 'why' } }).all, /docs\/b\.md holds 1 line of the sweep, not 2/);
  const loose = h.accept(idOf(sent), ['src/a2.test.ts'], ...stays({ './docs/b.md': [1, 'a quote\nof the law'], 'src/b.ts': [1, 'the name of a field'], 'src/a2.test.ts': [1, 'its value'] }));
  assert.match(loose.all, /accepted dispatch/);
  commit(h.tree, 'built');
  const reasons = linesOf(goesOut(h.review()), 'stays').slice(0, 3);
  assert.deepEqual(reasons.map((line) => /since (.*)\. Judge/.exec(line)[1]), ['a quote of the law', 'its value', 'the name of a field']);
});

test('one hand-back of a chain counts a file once for all its items, and each of them goes out by it', () => {
  const h = shop({ files: CLAIM });
  sweeps(h.tree, 'exploit');
  const two = SPEC.replace('a-one', 'a-two');
  write(h.tree, two, fs.readFileSync(path.join(h.tree, two), 'utf8').replace('status: pending\n', 'status: pending\nsweep: docs\n'));
  write(h.tree, 'docs/b.md', 'docs\nAn exploit.\n');
  commit(h.tree, 'a-two sweeps too');
  const sent = h.passed(h.at(['dispatch-log', 'alpha', '--items', 'a-one,a-two', '--tier', 'strong', '--agent', 'specsmd-inferno-builder']));
  write(h.tree, 'src/b.ts', DONE['src/b.ts']);
  h.passed(h.accept(idOf(sent), ['src/b.ts']));
  commit(h.tree, 'the chain\n\nItem: a-one\nItem: a-two');
  owed(h.review(), '  docs/b.md: 2 lines\n    1: docs\n    2: An exploit.\n');
  h.passed(h.accept(idOf(sent), ['src/b.ts'], ...stays({ 'docs/b.md': [2, 'a title and a quote'] })));
  goesOut(h.review());
  const other = h.at(['review', '--item', 'a-two']);
  assert.doesNotMatch(other.all, /docs\/b\.md: /, other.all);
});

// --- its end -----------------------------------------------------------------------------------------------------

test('fifty lines are a sweep, and one more ends it: the dispatch prints that the closed-list test is owed, and a correction without one is refused', () => {
  const held = law(50);
  const sweep = held.correct({ 'src/a.ts': 'export const a = 3;\n' });
  assert.match(sweep.out, /^sweep git grep -n -i 'exploit' hits 50 lines in docs\/law\.md\. /m);
  assert.doesNotMatch(sweep.out, /closed-list/);
  owed(held.review(), '  docs/law.md: 50 lines\n    1: Rule 1 on an exploit.\n');
  assert.match(held.review().out, /^ {4}20: Rule 20 on an exploit\.\n {2}and 30 lines more$/m);
  held.passed(held.accept(sweep.id, ['src/a.ts'], ...stays({ [LAW]: [50, 'the law itself'] })));
  goesOut(held.review());

  const h = law(51);
  const sent = h.correct({ 'src/a.ts': 'export const a = 3;\n' });
  asksTest(sent.out, 51);
  assert.doesNotMatch(sent.out, /^sweep |not its own|<file>":/m, 'no file is named');
  assert.ok(sent.out.includes(`accept-dispatch ${sent.id} --changed-paths '<changed_files as JSON>' --stays '{"test":"${CHECKS}"}'`), sent.out);
  const refused = h.review();
  owed(refused);
  asksTest(refused.out, 51);
  assert.match(refused.out, new RegExp(`^at ${git(h.tree, ['rev-parse', '--short', 'HEAD'])} ${SPEC} has no ## Closed list and no test file of a-one holds 'exploit'$`, 'm'));
  assert.match(refused.out, /^its warm builder corrects what stands in the code: /m);
  assert.ok(refused.out.includes(`accept-dispatch ${sent.id} --changed-paths '["src/a.ts"]' --stays '{"test":"${CHECKS}"}'`), refused.out);
  const { files, hits, test: asked } = JSON.parse(h.review('--json').out);
  assert.deepEqual([files, hits, asked], [{}, [], true]);
  assert.match(h.accept(sent.id, ['src/a.ts'], ...stays({ [LAW]: [51, 'the law itself'] })).all, /the sweep of a-one ended past 50 lines, so no file is named, docs\/law\.md neither: test says what holds them/);
  h.correct({ [TEST]: '// of something else\n' });
  lists(h, '- "Rule 1 on an exploit.": the law says it');
  owed(h.review(), " no test file of a-one holds 'exploit'\n");
  h.correct({ [TEST]: NAMES_STEM });
  assert.equal(linesOf(goesOut(h.review()), 'closed').length, 1);
  asksNothing(h, 'a later correction owes neither');
});

test('an item that starts at fifty-one and is brought to fifty is asked for its files or for its test, and never for both', () => {
  const swept = law(51);
  asksTest(swept.correct({ [LAW]: rules(50) }).out, 51);
  owed(swept.review(), '  docs/law.md: 50 lines\n');
  assert.doesNotMatch(swept.review().out, /closed-list/, 'it swept them, and brought no test');
  swept.correct({ [LAW]: 'nothing\n' });
  goesOut(swept.review());

  const tested = law(51);
  tested.correct({ [LAW]: rules(49), [TEST]: NAMES_STEM });
  lists(tested, '- "Rule 1 on an exploit.": the law says it');
  const sent = goesOut(tested.review());
  assert.deepEqual([linesOf(sent, 'closed').length, linesOf(sent, 'stays').length], [1, 0], 'the lens proves the test that stands in the place of the files');
  tested.correct({ [LAW]: rules(3) }, { send: ['--why', 'one more'] });
  asksNothing(tested, 'what the test gave holds, however few are left');
  const other = tested.passed(tested.send('--sweep', 'rule', '--why', 'another claim'));
  assert.match(other.out, /^sweep git grep -n -i 'rule' hits /m, 'another stem is another sweep');
});

test('a closed-list test that came while the sweep was no longer than fifty lines leaves the files to be named', () => {
  const h = law(40);
  h.correct({ [TEST]: NAMES_STEM });
  lists(h, '- "Rule 1 on an exploit.": the law says it');
  const refused = h.review();
  for (const count of [`${LAW}: 40 lines`, `${SPEC}: 1 line`, `${TEST}: 1 line`]) owed(refused, `  ${count}\n`);
});

test('a first review of an item past its end proves the test by a planted sentence, also two on one criterion, and a later round does not ask again', () => {
  const list = `const fs = require('node:fs');
const listed = ['An exploit is a program.'];
const loose = ['src/en.txt', 'src/de.txt'].flatMap((file) => fs.readFileSync(file, 'utf8').split('\\n')).filter((line) => /exploit|missbrauch/i.test(line) && !listed.includes(line));
console.log(\`# tests 1\\n# pass \${loose.length > 0 ? 0 : 1}\\n# fail \${loose.length > 0 ? 1 : 0}\`);
process.exitCode = loose.length > 0 ? 1 : 0;
`;
  const TESTS = 'src/list.test.cjs';
  const h = law(51, { files: { [LAW]: rules(51), 'src/en.txt': 'An exploit is a program.\nA fault is reported.\n', 'src/de.txt': 'Ein Fehler ist gemeldet.\n' }, editable: ['src/a.ts', TESTS, LAW], pattern: 'exploit\\|missbrauch' });
  h.correct({ [TESTS]: list });
  owed(h.review(), `${SPEC} has no ## Closed list\n`);
  assert.doesNotMatch(h.review().out, /its warm builder corrects/, 'the list is the plan, which no builder edits');
  lists(h, '- "An exploit is a program.": a term of the law');
  const sent = goesOut(h.review());
  const [told, ...more] = linesOf(sent, 'closed');
  assert.equal(more.length, 0, 'the contract lens alone');
  assert.match(told, /^closed list: the new test has to take every sentence that holds the stem 'exploit\\\|missbrauch', .* Propose a mutant per language, under the criterion the claim belongs to: /);
  const [range, whole] = [...sent.out.matchAll(/^ {2}range (\S+)/gm)].map((match) => match[1]);
  const mutant = (file, find, replace) => `  - criterion: 1\n    says: The page shows the name on\n    file: ${file}\n    line: 1\n    find: ${find}\n    replace: ${replace}\n    test: node ${TESTS}\n`;
  const record = (...mutants) => {
    write(h.tree, QUALITY, `item: a-one\nverdict: clean\nfiles: [src/a.ts]\nstandards: [.specs-inferno/standards/code.md, .specs-inferno/standards/docs.md]\nread: ${whole}\n`);
    write(h.tree, BREAKER, breaking());
    write(h.tree, REVIEW, `item: a-one\nverdict: clean\nfiles: [src/a.ts]\n${mutants.length > 0 ? `mutants:\n${mutants.join('')}` : ''}read: ${range}\n`);
    return h.review('--reviewer', 'rev-9', '--quality-reviewer', 'rev-8', '--breaker', 'rev-7');
  };
  assert.match(record().all, /\[BAD_REVIEW\] \S+reviews\/a-one\.yaml: verdict clean, and no mutant proves the closed-list test of this correction: /);
  const held = record(mutant('src/en.txt', 'A fault', 'An exploited fault').replace('line: 1', 'line: 2'), mutant('src/de.txt', 'Ein Fehler', 'Ein missbrauchter Fehler'));
  assert.equal(held.code, 0, held.all);
  assert.equal((fs.readFileSync(path.join(h.tree, REVIEW), 'utf8').match(/caught: yes/g) || []).length, 2, held.all);
  h.correct({ 'src/a.ts': 'export const a = 9;\n' }, { send: ['--why', 'one more'] });
  assert.equal(linesOf(goesOut(h.review()), 'closed').length, 0, 'the sentences on record prove it');
});

test('a hand-back that names the checks answers a sweep past its end, for both readers, and for every later correction', () => {
  const h = law(51);
  const { id } = h.correct({ 'src/a.ts': 'export const a = 3;\n' });
  h.passed(h.accept(id, ['src/a.ts'], ...stays({ test: 'golden/law.md pins every page' })));
  const said = "stays test: the sweep for 'exploit' ended past 50 lines and no closed-list test came, since golden/law.md pins every page. Judge that reason";
  const sent = goesOut(h.review());
  assert.deepEqual([linesOf(sent, 'stays'), linesOf(sent, 'closed').length], [[said, said], 0]);
  onRecord(h.tree, {});
  const later = h.correct({ [LAW]: rules(50) }, { send: ['--why', 'recorded by hand'] });
  assert.doesNotMatch(later.out, /sweep|closed-list/);
  assert.deepEqual(linesOf(goesOut(h.review()), 'stays'), [said, said], 'at fifty lines too');
  // The test may come all the same, and then the checks hold the rest.
  const both = law(51);
  both.correct({ [TEST]: NAMES_STEM });
  lists(both, '- "Rule 1 on an exploit.": the law says it');
  both.correct({ 'src/a.ts': 'export const a = 3;\n' }, { accept: stays({ test: 'golden/law.md pins every page' }) });
  const told = goesOut(both.review());
  assert.equal(linesOf(told, 'closed').length, 1);
  assert.equal(linesOf(told, 'stays')[0], "stays test: what the closed-list test for 'exploit' leaves out is held elsewhere, since golden/law.md pins every page. Judge that reason");
});

test('what a hand-back named before the sweep passed its end is not lost', () => {
  const h = law(50);
  h.correct({ 'src/a.ts': 'export const a = 3;\n' }, { accept: stays({ [LAW]: [50, 'the law itself'] }) });
  goesOut(h.review());
  write(h.tree, BRIEF, '# Intent: Alpha\n\nAn exploit goes first.\n');
  commit(h.tree, 'the brief says it too');
  owed(h.review());
  asksTest(h.review().out, 51);
  write(h.tree, BRIEF, '# Intent: Alpha\n');
  commit(h.tree, 'the brief no longer does');
  assert.equal(linesOf(goesOut(h.review()), 'stays').length, 2, 'named with the count it has again');
});

test('a claim that came back and a sweep past its end ask for one test, and a race that came back is no word on the sweep', () => {
  const h = law(51);
  h.correct({ [TEST]: NAMES_STEM });
  lists(h, '- "Rule 1 on an exploit.": the law says it');
  onRecord(h.tree, { misses: 2, findings: [finding({ file: LAW, repeat: 'true' })] });
  h.correct({ 'src/a.ts': 'export const a = 3;\n' });
  const refused = h.review();
  owed(refused, 'sweep owed for a-one: its correction adds no test file, and the correction of a-one adds a closed-list test');
  assert.doesNotMatch(refused.out, /names no file/);

  const race = law(50);
  race.correct({ 'src/a.ts': 'export const a = 3;\n' }, { accept: stays({ [LAW]: [50, 'the law itself'] }) });
  onRecord(race.tree, { misses: 2, findings: [finding({ file: LAW, repeat: 'true' })] });
  race.correct({ 'src/a.ts': 'export const a = 4;\n' }, { accept: stays({ test: 'the finding is a race' }) });
  goesOut(race.review());
  write(race.tree, LAW, rules(51));
  commit(race.tree, 'a rule more');
  owed(race.review());
  asksTest(race.review().out, 51);
});

test('one reader over several items hears that a test is owed, and an old intent nothing', () => {
  const h = law(51);
  h.correct({ 'src/a.ts': 'export const a = 3;\n' });
  onRecord(h.tree, {});
  h.correct({ 'src/a.ts': 'export const a = 4;\n' });
  assert.match(h.at(['review', '--items', 'a-one,a-two']).all, /\[NO_DELTA\] .*a-one owes a closed-list test: run \S*run\.cjs review --item a-one/);
  const old = law(51, { state: OLD });
  assert.doesNotMatch(old.correct({ 'src/a.ts': 'export const a = 3;\n' }, { accept: ['--stays', 'no json'] }).out, /sweep|closed-list/);
  assert.doesNotMatch(goesOut(old.review()).out, /^ {2}(?:stays|closed list)/m);
});

test('the lines of another open intent\'s plan do not end a sweep', () => {
  const h = shop({ ...OWNS, files: { ...CLAIM, '.specs-inferno/intents/beta/brief.md': rules(60) } });
  sweeps(h.tree, 'exploit');
  const told = h.passed(h.send());
  assert.match(told.out, /^sweep git grep -n -i 'exploit' hits 2 lines in docs\/b\.md and src\/b\.ts\. /m);
  const named = h.accept(idOf(told), [], '--stays', '{".specs-inferno/intents/beta/brief.md":{"lines":60,"why":"it names them"}}');
  assert.equal(named.code, 1);
  assert.match(named.all, /--stays: \.specs-inferno\/intents\/beta\/brief\.md is the plan of another open intent, whose own session changes it: leave it out\. /);
  assert.doesNotMatch(told.out, /closed-list test/);
  h.correct(DONE, { send: ['--why', 'its own work'] });
  assert.match(goesOut(h.review()).out, /^ {2}elsewhere \.specs-inferno\/intents\/beta\/brief\.md: 60 lines of what /m);
});
