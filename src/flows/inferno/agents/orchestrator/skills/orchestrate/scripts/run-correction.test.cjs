'use strict';

/**
 * A correction takes its rule files and its sweep from a command (run-correction.cjs): dispatch-log prints the rule files
 * of every file it may touch, and review sends no reader out while a file holds a line of the sweep that nobody named. What a
 * hand-back names, and where a sweep ends, is in run-correction-files.test.cjs.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const {
  A_FILE, BRIEF, CLAIM, DONE, OLD, OWNS, QUALITY, REVIEW, SPEC, commit, finding, goesOut, linesOf, onRecord, owed, rules, shop, stays, sweeps,
} = require('./run-correction-fixture.cjs');
const { git, write } = require('./review-fixture.cjs');
const { wrote } = require('./run-review-cause-fixture.cjs');
const { hash } = require('./run-snapshot.cjs');
const { ITEMS, NEW_ITEMS, lint, plan } = require('./run-plan-lint-fixture.cjs');

// --- rule files -------------------------------------------------------------------------------------------------

test('a correction prints the rule files of what its findings name and its sweep hits, and a first builder those of its own paths', () => {
  const h = shop({ files: CLAIM });
  assert.deepEqual(rules(h.correct({ 'src/a.ts': 'export const a = 3;\n' })), ['code.md'], 'the first builder');
  onRecord(h.tree, { findings: [finding({ file: 'docs/b.md' })] });
  assert.deepEqual(rules(h.correct({ 'src/a.ts': 'export const a = 4;\n' })), ['code.md', 'docs.md'], 'a finding outside the paths of the item');
  onRecord(h.tree, { findings: [finding()] });
  assert.deepEqual(rules(h.correct({ 'src/a.ts': 'export const a = 5;\n' })), ['code.md'], 'a finding inside them');
  assert.deepEqual(rules(h.correct({ 'src/a.ts': 'export const a = 6;\n' }, { send: ['--sweep', 'reported'] })), ['code.md', 'docs.md'], 'a hit of its sweep');
});

test('a correction after an accepted dispatch and no review yet is one too, and a dispatch sent again is not', () => {
  const h = shop({ files: CLAIM });
  sweeps(h.tree, 'exploit');
  assert.deepEqual(rules(h.passed(h.send())), ['code.md']);
  assert.deepEqual(rules(h.correct({ 'src/a.ts': 'export const a = 3;\n' })), ['code.md'], 'the builder before it handed nothing back');
  assert.deepEqual(rules(h.passed(h.send())), ['code.md', 'docs.md']);
});

test('a finding of the quality lens counts, one on the plan names no rule file, and a file granted before does', () => {
  const h = shop();
  const { id } = h.correct({ 'src/a.ts': 'export const a = 3;\n' });
  onRecord(h.tree, { findings: [finding({ file: SPEC })], quality: [{ ...finding({ file: 'docs/b.md' }), id: 'Q1', check: 'security', criterion: undefined }].map(({ criterion, ...one }) => one) });
  assert.deepEqual(rules(h.passed(h.send('--why', 'the plan is answered'))), ['code.md', 'docs.md']);
  assert.ok(id);
  const g = shop();
  const sent = g.passed(g.send());
  g.passed(g.at(['grant', /^dispatch (\S+)$/m.exec(sent.out)[1], '--path', 'docs/more.md']));
  write(g.tree, 'src/a.ts', 'export const a = 3;\n');
  g.passed(g.accept(/^dispatch (\S+)$/m.exec(sent.out)[1], ['src/a.ts']));
  commit(g.tree, 'built');
  assert.deepEqual(rules(g.passed(g.send())), ['code.md', 'docs.md'], 'granted');
});

// --- the sweep ---------------------------------------------------------------------------------------------------

test('a range whose spec names a sweep with two hits left is refused, and goes out once the hand-back names both', () => {
  const h = shop({ files: CLAIM });
  sweeps(h.tree, 'exploit');
  const { id } = h.correct({ 'src/a.ts': 'export const a = 3;\n' });
  const refused = h.review();
  owed(refused, `sweep owed for a-one: git grep -n -i 'exploit' still hits 2 lines at ${git(h.tree, ['rev-parse', '--short', 'HEAD'])} in 2 files that no hand-back names, so no reader goes out`);
  assert.deepEqual(refused.out.split('\n').filter((line) => line.startsWith('  ')), ['  docs/b.md: 1 line', '    2: A fault that is being exploited is reported.', '  src/b.ts: 1 line', '    1: export const b = "actively exploited in it";']);
  assert.match(refused.out, /its warm builder corrects what stands in the code: first, right before the cheap builder of a-one starts: run\.cjs dispatch-log alpha --item a-one --tier cheap /);
  assert.ok(refused.out.includes(`accept-dispatch ${id} --changed-paths '["src/a.ts"]' --stays '{${A_FILE}}'`), refused.out);
  assert.match(refused.out, /^then \S*run\.cjs review --item a-one /m);
  const { owed: what, files } = JSON.parse(h.review('--json').out);
  assert.deepEqual([what, files], ['sweep', { 'docs/b.md': 1, 'src/b.ts': 1 }]);

  h.passed(h.accept(id, ['src/a.ts'], ...stays({ 'docs/b.md': [1, 'a quote of the law'] })));
  owed(h.review(), 'still hits 1 line at');
  h.passed(h.accept(id, ['src/a.ts'], ...stays({ 'src/b.ts': [1, 'the name of a field'] })));
  const sent = goesOut(h.review());
  assert.deepEqual(linesOf(sent, 'stays'), [
    "stays docs/b.md: 1 line was left standing of what git grep -n -i 'exploit' hits there, since a quote of the law. Judge that reason",
    "stays src/b.ts: 1 line was left standing of what git grep -n -i 'exploit' hits there, since the name of a field. Judge that reason",
  ].flatMap((line, index, all) => (index === 0 ? [...all, ...all] : [])), 'both lenses get both');
});

test('a hit in the plan of the intent is refused too, its file named, and is the orchestrator\'s', () => {
  const h = shop(OWNS);
  sweeps(h.tree, 'exploit');
  write(h.tree, BRIEF, '# Intent: Alpha\n\nA fault that is exploited goes first.\n');
  commit(h.tree, 'the brief says the old rule');
  h.correct(DONE);
  const refused = h.review();
  owed(refused, `  ${BRIEF}: 1 line\n    3: A fault that is exploited goes first.\n`);
  assert.match(refused.out, new RegExp(`^no builder edits the plan, so commit ${BRIEF} yourself, in a commit that changes no code$`, 'm'));
  assert.doesNotMatch(refused.out, /its warm builder corrects/);
  write(h.tree, BRIEF, '# Intent: Alpha\n\nA fault goes first.\n');
  commit(h.tree, 'the brief says the new one');
  goesOut(h.review());
});

test('a hit in the plan of another open intent refuses nothing, and the readers get one line on it', () => {
  const [brief, spec] = ['.specs-inferno/intents/beta/brief.md', '.specs-inferno/intents/beta/work-items/b-one.md'];
  const h = shop({ ...OWNS, files: { ...CLAIM, [brief]: '# Intent: Beta\n\nA fault that is exploited goes first.\n', [spec]: 'The exploit.\nThe exploits.\n' } });
  sweeps(h.tree, 'exploit');
  write(h.tree, BRIEF, '# Intent: Alpha\n\nA fault that is exploited goes first.\n');
  commit(h.tree, 'the brief says it too');
  h.correct(DONE);
  const held = h.review();
  owed(held, `no builder edits the plan, so commit ${BRIEF} yourself, in a commit that changes no code`);
  assert.doesNotMatch(held.out, /beta/, 'nobody is sent into the plan of another session');
  const told = h.passed(h.send('--why', 'its own work'));
  assert.ok(told.out.includes(`the plan holds 1 more, which no builder edits: ${BRIEF}:3. Commit`), told.out);
  write(h.tree, BRIEF, '# Intent: Alpha\n\nA fault is reported first.\n');
  commit(h.tree, 'the brief is right');
  const sent = goesOut(h.review());
  assert.deepEqual([...new Set(linesOf(sent, 'elsewhere'))], [`elsewhere ${brief} and ${spec}: 3 lines of what git grep -n -i 'exploit' hits stand in the plan of another open intent, ` +
    'whose own session changes it. That is no finding of this item']);
  assert.equal(linesOf(sent, 'elsewhere').length, 2, 'one line for each reader');
  sweeps(h.tree, 'Beta');
  assert.match(h.review().all, /\[BAD_SWEEP\] .*'Beta' hits no line, and never did/, 'a stem that only another plan holds sweeps nothing');
});

test('the lines of another open intent\'s plan do not end a sweep', () => {
  const many = Array.from({ length: 60 }, (_, at) => `Rule ${at} on an exploit.\n`).join('');
  const h = shop({ ...OWNS, files: { ...CLAIM, '.specs-inferno/intents/beta/brief.md': many } });
  sweeps(h.tree, 'exploit');
  const told = h.passed(h.send());
  assert.match(told.out, /^sweep git grep -n -i 'exploit' hits 2 lines in docs\/b\.md and src\/b\.ts\. /m);
  assert.doesNotMatch(told.out, /closed-list test/);
  h.correct(DONE, { send: ['--why', 'its own work'] });
  assert.match(goesOut(h.review()).out, /^ {2}elsewhere \.specs-inferno\/intents\/beta\/brief\.md: 60 lines of what /m);
});

test('dispatch-log tells the builder what its sweep hits, which files it does not own and what the plan holds', () => {
  const h = shop({ files: CLAIM });
  const sent = h.passed(h.send());
  assert.deepEqual([linesOf(sent, 'sweep'), sent.out.includes('grant')], [[], false], 'an item without one');
  sweeps(h.tree, 'exploit');
  write(h.tree, BRIEF, '# Intent: Alpha\n\nA fault that is exploited goes first.\n');
  commit(h.tree, 'the brief says it too');
  const told = h.passed(h.send());
  const [, id] = /^dispatch (\S+)$/m.exec(told.out);
  assert.deepEqual(linesOf(told, 'sweep'), ["sweep git grep -n -i 'exploit' hits 2 lines in docs/b.md and src/b.ts. The builder runs it, corrects each line it owns, and names each file that keeps one " +
    'in the notes of its hand-back, as stays <file>: <how many lines>, <why>. No reader goes out while a file holds one that nobody named with the count it has then']);
  assert.ok(told.out.includes(`docs/b.md and src/b.ts are not its own: grant each that has to change, `), told.out);
  assert.match(told.out, new RegExp(`run\\.cjs grant ${id} --path '?<file>'? --tree `));
  assert.ok(told.out.includes(`the plan holds 1 more, which no builder edits: ${BRIEF}:3. Commit that yourself, in a commit that changes no code`), told.out);
  assert.ok(told.out.includes(`its accept takes what stays: `) && told.out.includes(`accept-dispatch ${id} --changed-paths '<changed_files as JSON>' --stays '{${A_FILE}}'`), told.out);
});

test('--sweep holds from its dispatch on, the newest in the place of the one before it, beside that of the spec', () => {
  const h = shop({ files: CLAIM });
  h.correct({ 'src/a.ts': 'export const a = 3;\n' }, { send: ['--sweep', 'actively'] });
  owed(h.review(), "git grep -n -i 'actively' still hits 1 line at");
  h.correct({ 'src/a.ts': 'export const a = 4;\n' });
  owed(h.review(), "git grep -n -i 'actively' still hits 1 line at");
  h.correct({ 'src/a.ts': 'export const a = 5;\n' }, { send: ['--sweep', 'being'] });
  owed(h.review(), "git grep -n -i 'being' still hits 1 line at");
  sweeps(h.tree, 'exploit');
  const both = h.review();
  owed(both, "git grep -n -i 'exploit' and git grep -n -i 'being' still hit 2 lines at");
  assert.equal(both.out.split('\n').filter((line) => line.startsWith('    ')).length, 2, 'a line both of them hit is one');
  const again = h.passed(h.send('--sweep', 'being', '--dispatch-id', 'd-again'));
  assert.ok(again);
  assert.equal(h.passed(h.send('--sweep', 'being', '--dispatch-id', 'd-again')).code, 0, 'the same call again');
  assert.match(h.send('--sweep', 'actively', '--dispatch-id', 'd-again').all, /dispatch d-again went out with another sweep: log a fresh one/);
});

test('a sentence, and a pattern no line ever matched, is refused with the words to take the stem', () => {
  const h = shop(OWNS);
  const refused = (result, text) => {
    assert.equal(result.code, 2, result.all);
    assert.match(result.all, /ERROR \[BAD_SWEEP\] /);
    assert.ok(result.all.includes(text), result.all);
  };
  refused(h.send('--sweep', 'is being exploited'), '"is being exploited" is a sentence, and the same claim stands in other forms: take the stem of the word that carries it');
  refused(h.send('--sweep', 'explot'), "git grep -n -i 'explot' hits no line, and never did since the intent began, the files of the flow, the plans of other intents and the reviews on record aside, so it would pass whatever stands: take the stem of the word that carries the claim");
  assert.equal(linesOf(h.passed(h.send()), 'sweep').length, 0, 'a refused one is on no record');
  sweeps(h.tree, 'is being exploited');
  refused(h.send(), `${SPEC}: sweep: "is being exploited" is a sentence`);
  sweeps(h.tree, 'explot');
  refused(h.send(), "'explot' hits no line, and never did");
  refused(h.review(), "'explot' hits no line, and never did");
  sweeps(h.tree, 'exploit');
  h.correct(DONE);
  goesOut(h.review());
});

test('a sentence in signs is refused by what it matches, where a correction took that out already too, and a stem ends it', () => {
  const h = shop(OWNS);
  const refused = (result, text) => {
    assert.equal(result.code, 2, result.all);
    assert.ok(result.all.includes(text), result.all);
  };
  const says = (pattern, where) => `"${pattern}" is a sentence, since it matches "being exploited" in ${where}, and the same claim stands in other forms: take the stem of the word that carries it`;
  refused(h.send('--sweep', 'being\\Wexploited'), `ERROR [BAD_SWEEP] --sweep ${says('being\\Wexploited', 'docs/b.md:2')}`);
  sweeps(h.tree, 'exploit');
  h.correct(DONE);
  sweeps(h.tree, 'being.exploited');
  for (const again of [h.review(), h.send('--why', 'its own work')]) refused(again, `ERROR [BAD_SWEEP] ${SPEC}: sweep: ${says('being.exploited', 'docs/b.md:2')}`);
  sweeps(h.tree, 'exploit');
  goesOut(h.review());
});

test('a stem that somebody took out before this item began is no wrong one, by the fork of the intent', () => {
  const h = shop(OWNS);
  sweeps(h.tree, 'exploit');
  for (const [file, body] of Object.entries(DONE)) write(h.tree, file, body);
  commit(h.tree, 'a sibling takes it out\n\nItem: a-two');
  goesOut(h.review());
  assert.match(h.passed(h.send('--why', 'its own work')).out, /^sweep git grep -n -i 'exploit' hits no line of the code that nobody named/m);
  sweeps(h.tree, 'explot');
  const refused = h.review();
  assert.match(refused.all, new RegExp(`\\[BAD_SWEEP\\] ${SPEC}: sweep: git grep -n -i 'explot' hits no line, and never did since the intent began, `));
});

test('plan lint refuses a sweep of a spec that is no stem, under the new rules alone', () => {
  const spec = (pattern) => ITEMS['card-store'].replace('complexity: low\n', `complexity: low\ninput: [own]\nsweep: ${pattern}\n`);
  const asked = (pattern, flow) => {
    const tree = plan({ items: { 'card-store': spec(pattern), 'show-balance': NEW_ITEMS['show-balance'] }, flow });
    git(tree.root, ['init', '-q']);
    return lint(tree);
  };
  const refused = asked('is being exploited', '0.1.86');
  assert.equal(refused.code, 2, refused.out);
  assert.match(refused.out, /^FINDING card-store: sweep: "is being exploited" is a sentence, and the same claim stands in other forms: take the stem/m);
  assert.match(asked('gift.card', '0.1.86').out, /^FINDING card-store: sweep: "gift\.card" is a sentence, since it matches "Gift card" in \.specs-inferno\/intents\/gift-cards\/brief\.md:3, and the same claim /m);
  assert.match(asked("'exploit\\('", '0.1.86').out, /^FINDING card-store: sweep: git grep does not read "exploit\\\("/m);
  for (const [pattern, flow] of [['exploit', '0.1.86'], ['is being exploited', '0.1.85'], ['gift.card', '0.1.85']]) assert.doesNotMatch(asked(pattern, flow).out, /sweep/);
});

test('an earlier dispatch that left the cache takes no review and no dispatch away', () => {
  const h = shop(OWNS);
  const { id } = h.correct({ 'src/a.ts': 'export const a = 3;\n' });
  h.correct(DONE, { send: ['--sweep', 'exploit'] });
  const [record] = fs.readdirSync(h.fixture.cache, { recursive: true }).filter((file) => path.basename(file) === `${hash(id)}.json`);
  fs.rmSync(path.join(h.fixture.cache, record));
  goesOut(h.review());
  assert.equal(linesOf(h.passed(h.send('--why', 'one more')), 'sweep').length, 1, 'its own sweep holds');
});

test('a minor-only fix does not settle over a hit nobody named', () => {
  const h = shop({ files: CLAIM });
  h.correct({ 'src/a.ts': 'export const a = 3;\n' });
  onRecord(h.tree, { weight: 'minor', misses: 0, findings: [finding({ severity: 'minor' })] });
  const { id } = h.correct({ 'src/a.ts': 'export const a = 4;\n' }, { send: ['--sweep', 'actively'] });
  owed(h.review(), '  src/b.ts: 1 line\n    1: ');
  h.passed(h.accept(id, ['src/a.ts'], ...stays({ 'src/b.ts': [1, 'the name of a field'] })));
  const settles = h.review();
  assert.doesNotMatch(settles.all, /sweep owed/);
  assert.match(settles.all, /^settle owed for a-one: |settled/m);
});

test('one reader over several items is refused while one of them has a hit, and the line names its own call', () => {
  const h = shop({ files: CLAIM });
  sweeps(h.tree, 'exploit');
  h.correct({ 'src/a.ts': 'export const a = 3;\n' });
  onRecord(h.tree, {});
  h.correct({ 'src/a.ts': 'export const a = 4;\n' });
  const refused = h.at(['review', '--items', 'a-one,a-two']);
  assert.match(refused.all, /\[NO_DELTA\] .*a-one holds 2 lines its sweep hits and no hand-back names: run \S*run\.cjs review --item a-one/);
});

test('a claim that stands in a file with the line ends of Windows alone holds the readers back', () => {
  const h = shop({ ...OWNS, files: { ...CLAIM, 'docs/b.md': CLAIM['docs/b.md'].replaceAll('\n', '\r\n') } });
  sweeps(h.tree, 'exploit');
  h.correct({ 'src/b.ts': DONE['src/b.ts'] });
  owed(h.review(), '    2: A fault that is being exploited is reported.\n');
  const { id } = h.correct({ 'src/a.ts': 'export const a = 3;\n' }, { accept: [...stays({ 'docs/b.md': [1, 'a quote of the law'] })] });
  assert.ok(id);
  goesOut(h.review());
});

test('an old intent runs as it did, whatever its spec and its flags say', () => {
  const h = shop({ state: OLD, files: CLAIM });
  sweeps(h.tree, 'is being exploited');
  onRecord(h.tree, { findings: [finding({ file: 'docs/b.md' })] });
  const sent = h.correct({ 'src/a.ts': 'export const a = 3;\n' }, { send: ['--sweep', 'no such word'], accept: ['--stays', 'no json'] });
  assert.deepEqual([rules(sent), linesOf(sent, 'sweep')], [['code.md'], []]);
  const printed = goesOut(h.review());
  assert.equal(linesOf(printed, 'stays').length, 0);
  assert.doesNotMatch(h.at(['frontier', 'alpha']).all, /--sweep|closed-list/);
});

// --- a second miss on the same words -----------------------------------------------------------------------------

const REPEAT = { misses: 2, findings: [finding({ file: 'docs/b.md', repeat: 'true' })] };
/** The record of a correction after which it came back once more. */
const third = (also) => ({ ...REPEAT, misses: 3, at: new Date().toISOString(), ...also });
const ASKS = new RegExp("the correction of a-one adds a closed-list test, in a test file of its own: a finding came back though the sweep for 'exploit' held that round\\. " +
  'The test takes every sentence that holds the stem, with a stem per language the app ships, out of every text that leaves the app and that no golden file and no other check holds: ');

/** A host whose round held a sweep and whose reader found the claim again. */
function again(options = {}) {
  const h = shop({ ...OWNS, ...options });
  sweeps(h.tree, 'exploit');
  h.correct({ 'docs/b.md': 'docs\nA fault in use by a thief is reported.\n', 'src/b.ts': DONE['src/b.ts'] });
  onRecord(h.tree, { ...REPEAT, ...options.review });
  return h;
}

test('a reading that finds the same claim after a sweep asks for a closed-list test in the ladder\'s line, and a correction without one is refused', () => {
  const h = again();
  const verdict = h.review();
  assert.equal(verdict.code, 2, verdict.all);
  const last = verdict.out.trimEnd().split('\n').at(-1);
  assert.match(last, ASKS);
  assert.ok(last.includes(`It is red unless that whole sentence stands on the list in ${SPEC} under ## Closed list, as - "<sentence>": <why>: a list of allowed forms or of parts of a sentence is none, and no more is a search for forbidden forms. ` +
    `${SPEC} names the checks that hold the rest. Its proof is a planted sentence`), last);
  assert.ok(last.endsWith('Review refuses the item without that test, also where the plan alone was corrected, unless the hand-back of its next builder names the checks that hold every such text'), last);
  const first = h.correct({ 'docs/b.md': DONE['docs/b.md'], 'src/a2.test.ts': '// a test\n' });
  assert.match(first.out, ASKS, 'the builder hears it under its dispatch');
  const gone = h.correct({ 'src/a2.test.ts': null });
  const refused = h.review();
  owed(refused, 'sweep owed for a-one: its correction adds no test file, and ');
  assert.match(refused.out, ASKS);
  assert.ok(refused.out.includes(`accept-dispatch ${gone.id} `) && refused.out.includes(`--stays '{"test":"<the golden files or the checks that hold every such text, or what else came back>"}'`), refused.out);
  h.correct({ 'src/list.test.ts': '// every text that holds the stem is one of these\n' });
  const sent = goesOut(h.review());
  const [told, ...more] = linesOf(sent, 'closed');
  assert.equal(more.length, 0, 'the contract lens alone');
  assert.ok(sent.out.indexOf('  closed list: ') < sent.out.indexOf('dispatch specsmd-inferno-reviewer-quality '), sent.out);
  assert.match(told, /^closed list: the new test has to take every sentence that holds the stem 'exploit', in each language the app ships, and be red unless it stands on the list in /);
  assert.match(told, /whole sentence .* A list of allowed forms or of parts of a sentence, and a search for forbidden forms, is a finding\. So is a text it leaves out that no check named in \S+a-one\.md holds\. Propose a mutant per language, .*: one new sentence that holds the stem and stands on no list, put into a catalogue/);
});

/** The sentences of both catalogues that hold a stem and stand on no list, each a failure in the summary a test runner prints. */
const LIST = `const fs = require('node:fs');
const listed = [];
const loose = ['src/en.txt', 'src/de.txt'].flatMap((file) => fs.readFileSync(file, 'utf8').split('\\n')).filter((line) => /exploit|missbrauch/i.test(line) && !listed.includes(line));
console.log(\`# tests 1\\n# pass \${loose.length > 0 ? 0 : 1}\\n# fail \${loose.length > 0 ? 1 : 0}\`);
process.exitCode = loose.length > 0 ? 1 : 0;
`;

test('a clean verdict over the closed-list test is recorded with a planted sentence per language, on any line of a catalogue, and not without one', () => {
  const h = shop({ files: { ...CLAIM, 'src/en.txt': 'A fault is reported.\n', 'src/de.txt': 'Ein Fehler ist gemeldet.\n' }, editable: [...OWNS.editable, 'src/list.test.cjs'] });
  sweeps(h.tree, 'exploit\\|missbrauch');
  h.correct({ 'docs/b.md': 'docs\nA fault in use by a thief is reported.\n', 'src/b.ts': DONE['src/b.ts'] });
  onRecord(h.tree, REPEAT);
  h.correct({ 'docs/b.md': DONE['docs/b.md'], 'src/list.test.cjs': LIST }, { accept: [...stays({ 'src/list.test.cjs': [1, 'the stems the test looks for'] })] });
  const [range, whole] = [...goesOut(h.review()).out.matchAll(/^ {2}range (\S+)/gm)].map((match) => match[1]);
  write(h.tree, QUALITY, `item: a-one\nverdict: clean\nfiles: [docs/b.md]\nstandards: [.specs-inferno/standards/code.md, .specs-inferno/standards/docs.md]\nread: ${whole}\n`);
  const mutant = (file, find, replace) => `  - criterion: 1\n    says: The page shows the name on\n    file: ${file}\n    line: 1\n    find: ${find}\n    replace: ${replace}\n    test: node src/list.test.cjs\n`;
  const record = (...mutants) => {
    write(h.tree, REVIEW, `item: a-one\nverdict: clean\nfiles: [docs/b.md]\n${mutants.length > 0 ? `mutants:\n${mutants.join('')}` : ''}read: ${range}\n`);
    return h.review('--reviewer', 'rev-9', '--quality-reviewer', 'rev-8');
  };
  const english = mutant('src/en.txt', 'A fault', 'An exploited fault');
  const german = mutant('src/de.txt', 'Ein Fehler', 'Ein missbrauchter Fehler');
  const plain = mutant('src/de.txt', 'Ein Fehler', 'Ein Mangel');
  const unproven = record();
  assert.match(unproven.all, /\[BAD_REVIEW\] \S+reviews\/a-one\.yaml: verdict clean, and no mutant proves the closed-list test of this correction: propose one per language, one new sentence/);
  const inTest = mutant('src/list.test.cjs', 'const listed = [];', 'const listed = []; // exploit');
  assert.match(record(inTest.replace('line: 1', 'line: 2')).all, /\[BAD_REVIEW\] .*verdict clean, and no mutant proves the closed-list test/, 'a stem put into the test is no sentence of the app');
  assert.match(record(english, plain).all, /\[BAD_REVIEW\] .*mutants entry 2 is new: a delta review proposes no mutant but on a line its correction changed/);
  const held = record(english, german);
  assert.equal(held.code, 0, held.all);
  assert.equal((fs.readFileSync(path.join(h.tree, REVIEW), 'utf8').match(/caught: yes/g) || []).length, 2, held.all);
});

test('a sentence on the list of the own spec and in its closed-list test needs no name in those two files, and does anywhere else', () => {
  const h = again({ files: { ...CLAIM, 'src/other.test.ts': "const ours = ['Not exploited yet.'];\n" } });
  const listing = (...entries) => {
    const text = fs.readFileSync(path.join(h.tree, SPEC), 'utf8').replace(/\n## Closed list\n[^]*$/, '\n').trimEnd();
    write(h.tree, SPEC, `${text}\n\n## Closed list\n\n${entries.join('\n')}\n\n## Notes\n\n- "No exploit here.": not on the list\n`);
    commit(h.tree, 'the list');
  };
  const hits = () => JSON.parse(h.review('--json').out).hits.map(({ file, text }) => `${file} | ${text}`);
  listing('- "Not exploited yet.": the law says it', '- "It was exploited.": a date');
  const loose = ['const stem = /exploit/i;', "const part = 'Not exploited yet. Reported.';", "const more = 'Not exploited yet.' + ' It is exploited.';", "const notes = 'No exploit here.';"];
  h.correct({ 'docs/b.md': 'docs\n"Not exploited yet."\n', 'src/list.test.ts': `const LIST = ['Not exploited yet.'];\n${loose.join('\n')}\n` });
  assert.deepEqual(hits(), [`${SPEC} | - "It was exploited.": a date`, `${SPEC} | - "No exploit here.": not on the list`, 'docs/b.md | "Not exploited yet."',
    ...loose.map((line) => `src/list.test.ts | ${line}`), "src/other.test.ts | const ours = ['Not exploited yet.'];"]);
  listing('- "Not exploited yet.": nobody exploits it');
  assert.ok(hits().includes(`${SPEC} | - "Not exploited yet.": nobody exploits it`), 'a reason is no sentence of the list');
  h.correct({ 'src/list.test.ts': '// nothing\n' });
  listing('- "Not exploited yet.": the law says it');
  assert.ok(hits().includes(`${SPEC} | - "Not exploited yet.": the law says it`), 'on the list, and in no test');
});

test('a finding that came back on the test itself is answered in that file', () => {
  const h = again();
  h.correct({ 'docs/b.md': DONE['docs/b.md'], 'src/list.test.ts': '// the forbidden forms\n' });
  onRecord(h.tree, third({ findings: [finding({ file: 'src/list.test.ts', repeat: 'true' })] }));
  assert.match(h.review().out.trimEnd().split('\n').at(-1), /^the correction of a-one makes src\/list\.test\.ts a closed-list test, or adds one: a finding came back/);
  h.correct({ 'docs/b.md': 'docs\n' }, { send: ['--why', 'recorded by hand'] });
  owed(h.review(), 'its correction adds no test file and leaves src/list.test.ts as it was, and ');
  h.correct({ 'src/list.test.ts': '// every sentence with the stem\n' });
  assert.equal(linesOf(goesOut(h.review()), 'closed').length, 1);
});

test('a cause that lies in the plan is no way round the test: no accept from before that review is printed, and the next builder answers', () => {
  const h = again({ review: { misses: 4, tier: 'escalate' } });
  wrote(h.tree, { fault: 'plan', change: 'the page says in use', proof: [1, 2, 3, 4].map((round) => ({ round, finding: 'AC1 the page shows the name docs/b.md:1', commit: 'HEAD' })) });
  assert.doesNotMatch(h.passed(h.at(['cause', '--item', 'a-one'])).out, /review again at once/, 'that review would be refused');
  write(h.tree, SPEC, fs.readFileSync(path.join(h.tree, SPEC), 'utf8').replace('The page shows the name on the parcel', 'The page says in use on the parcel'));
  commit(h.tree, 'the plan anew');
  const refused = h.review();
  owed(refused, 'its correction adds no test file');
  assert.doesNotMatch(refused.out, /accept-dispatch/, 'an accept of the dispatch before that review ends nothing');
  assert.match(refused.out, /^no dispatch of a-one began since that review, so no hand-back answers it yet: the builder of the call above brings the test or names the checks, and its dispatch-log prints the accept that takes them$/m);
  const sent = h.passed(h.at(['dispatch-log', 'alpha', '--item', 'a-one', '--tier', 'escalate', '--agent', 'specsmd-inferno-builder-escalate']));
  const [, id] = /^dispatch (\S+)$/m.exec(sent.out);
  assert.ok(sent.out.includes(`accept-dispatch ${id} --changed-paths '<changed_files as JSON>' --stays '{${A_FILE},"test":"<the golden files or the checks that hold every such text, or what else came back>"}'`), sent.out);
  h.passed(h.accept(id, [], ...stays({ test: 'docs/b.md is pinned by golden/b.md' })));
  assert.equal(linesOf(goesOut(h.review()), 'stays').length, 2, 'both readers judge it');
});

test('a hit that a dispatch from before the review may still name keeps its accept, without the word on the test', () => {
  const h = again();
  write(h.tree, 'docs/b.md', CLAIM['docs/b.md']);
  commit(h.tree, 'the claim is back\n\nItem: a-one');
  const refused = h.review();
  owed(refused, '  docs/b.md: 1 line\n    2: ');
  assert.ok(refused.out.includes(`--stays '{${A_FILE}}'`), refused.out);
  assert.match(refused.out, /^no dispatch of a-one began since that review, /m);
  const bare = again();
  sweeps(bare.tree, null);
  bare.decide();
  assert.match(bare.passed(bare.send()).out, /^its accept takes what stays: .* --stays '\{"test":"<the golden files [^"]*"\}'/m, 'a sweep taken out of the spec leaves the test alone');
});

test('a test file of another item, and one the round before it added, is none of this correction', () => {
  const h = again();
  h.correct({ 'docs/b.md': DONE['docs/b.md'] });
  write(h.tree, 'src/other.test.ts', '// of a-two\n');
  commit(h.tree, 'a sibling');
  owed(h.review(), 'its correction adds no test file');
  const before = again();
  before.correct({ 'docs/b.md': DONE['docs/b.md'], 'src/list.test.ts': '// the list\n' });
  onRecord(before.tree, third());
  before.correct({ 'docs/b.md': 'docs\n' });
  owed(before.review(), 'its correction adds no test file');
});

test('a repeat on something else is answered with a reason, which both readers get, and by the correction alone', () => {
  const h = again();
  const { id } = h.correct({ 'docs/b.md': DONE['docs/b.md'] });
  h.passed(h.accept(id, ['docs/b.md'], ...stays({ test: 'the finding is a race' })));
  const sent = goesOut(h.review());
  assert.deepEqual(linesOf(sent, 'stays'), Array(2).fill('stays test: no closed-list test came with this correction, since the finding is a race. Judge that reason'));
  assert.equal(linesOf(sent, 'closed').length, 0);
  onRecord(h.tree, third());
  h.correct({ 'docs/b.md': 'docs\n' }, { send: ['--why', 'recorded by hand'] });
  owed(h.review(), 'its correction adds no test file');
});

test('a correction whose hand-back names the checks that hold every such text needs no test, and both readers judge them', () => {
  const h = again();
  const { id } = h.correct({ 'docs/b.md': DONE['docs/b.md'] });
  owed(h.review(), 'its correction adds no test file');
  h.passed(h.accept(id, ['docs/b.md'], ...stays({ test: 'docs/b.md is pinned by golden/b.md' })));
  const sent = goesOut(h.review());
  assert.deepEqual(linesOf(sent, 'stays'), Array(2).fill('stays test: no closed-list test came with this correction, since docs/b.md is pinned by golden/b.md. Judge that reason'));
  assert.equal(linesOf(sent, 'closed').length, 0, 'and no mutant is asked for');
});

test('a minor finding on the strength of the closed-list test is corrected and settles without a reader', () => {
  const h = again();
  h.correct({ 'docs/b.md': DONE['docs/b.md'], 'src/list.test.ts': '// every sentence with the stem\n' });
  onRecord(h.tree, { misses: 2, weight: 'minor', findings: [finding({ severity: 'minor', file: 'src/list.test.ts' })] });
  h.correct({ 'src/list.test.ts': '// every whole sentence with the stem\n' });
  const settles = h.review();
  assert.doesNotMatch(settles.all, /closed-list|sweep owed|^dispatch /m, settles.all);
  assert.match(settles.all, /^settle owed for a-one: |settled/m);
});

test('a reason beside a new test file is the answer, and the mutant is not asked for', () => {
  const h = again();
  h.correct({ 'docs/b.md': DONE['docs/b.md'], 'src/a2.test.ts': '// of something else\n' }, { accept: [...stays({ test: 'the finding is a race' })] });
  assert.deepEqual([linesOf(goesOut(h.review()), 'closed').length, linesOf(h.review(), 'stays').length], [0, 2]);
});

test('a finding that came back and that the cause on record strikes asks for no test', () => {
  const h = again();
  const second = finding({ file: 'src/a.ts' });
  onRecord(h.tree, { misses: 4, tier: 'escalate', findings: [finding({ file: 'docs/b.md', repeat: 'true' }), second] });
  assert.ok(!h.review().out.includes('closed-list test'), 'no cause is on record yet, so no builder and no test');
  const strikes = (file) => wrote(h.tree, { fault: 'reading', struck: [{ finding: `AC1 the page shows the name ${file}:1`, reason: 'no criterion asks it' }],
    proof: [1, 2, 3, 4].map((round) => ({ round, finding: 'AC1 the page shows the name docs/b.md:1', commit: 'HEAD' })) });
  strikes('src/a.ts');
  const kept = h.passed(h.at(['cause', '--item', 'a-one']));
  assert.match(kept.out, ASKS, 'another finding is struck');
  strikes('docs/b.md');
  commit(h.tree, 'the cause names the other one');
  const told = h.review().out;
  assert.match(told, /^struck AC1 the page shows the name docs\/b\.md:1: no criterion asks it$/m);
  assert.ok(!told.includes('closed-list test'), told);
});

test('no test is asked where no sweep held that round, no finding came back, or the sweep came after it', () => {
  const none = (h) => {
    assert.doesNotMatch(h.review().out, /closed-list/);
    h.correct({ 'docs/b.md': 'docs\n' });
    goesOut(h.review());
  };
  none(again({ review: { findings: [finding({ file: 'docs/b.md' })] } }));
  assert.doesNotMatch(again({ review: { findings: [finding({ file: BRIEF, repeat: 'true' })] } }).at(['frontier', 'alpha']).all, /closed-list/, 'one that came back in the plan');
  const h = shop(OWNS);
  h.correct(DONE);
  onRecord(h.tree, REPEAT);
  assert.match(h.review().out.trimEnd().split('\n').at(-1), /^when this correction changes a name, a phrase or a claim that may stand in more places, add --sweep <the stem of its word> to that dispatch-log: /);
  h.correct({ 'docs/b.md': 'docs\n' }, { send: ['--sweep', 'fault'] });
  goesOut(h.review());
});
