'use strict';

/**
 * `run.cjs scout-plan --collect <id>`: what a scout's dossier owes before a planner may rest on it, and the split of a
 * statement whose dossiers are too much for one planner.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { CONFIG, asPrinted, repo, run, write } = require('./review-fixture.cjs');
const { holdSpec, intentEntry, ledgerOf } = require('./state-holds-fixture.cjs');

const ROLE = { '.claude/agents/specsmd-inferno-scout.md': '---\nname: specsmd-inferno-scout\n---\n' };
const lines = (count) => 'line\n'.repeat(count);

/** A host whose statement goes to one scout per name of `areas`, each `src/<name>/one.ts` of 900 lines. */
function scouts(areas = ['pay'], { files = {}, config = '', ...options } = {}) {
  const code = Object.fromEntries(areas.map((name) => [`src/${name}/one.ts`, lines(900)]));
  const fixture = repo({ files: { ...ROLE, ...code, ...files }, config: `${CONFIG}scout:\n  lines: 1000\n${config}`, ...options });
  const statement = path.join(path.dirname(fixture.root), 'statement.txt');
  write(path.dirname(statement), 'statement.txt', areas.map((name) => `src/${name}/`).join(' '));
  const sent = run(fixture, ['scout-plan', '--statement', statement, '--triage', 'intent (a)']);
  assert.equal(sent.code, 3, sent.out + sent.err);
  const results = [...sent.out.matchAll(/^dispatch .* part \d+ brief (\S+)$/gm)].map(([, brief]) => brief.replace(/\.md$/, '.yaml'));
  assert.equal(results.length, areas.length, sent.out);
  return { fixture, sent, results, collect: () => asPrinted(fixture, sent.out, 'collect')[0] };
}

const ENTRY = { file: 'src/pay/one.ts', line: 12, fact: 'the form posts here' };
const entry = (values) => Object.entries(values).map(([key, value], at) => `  ${at === 0 ? '- ' : '  '}${key}: ${value}\n`).join('');
const list = (key, entries) => `${key}:${entries.length === 0 ? ' []\n' : `\n${entries.map(entry).join('')}`}`;

/** A scout's dossier, whole unless a test takes something out or puts something in. */
const dossier = ({ part = 1, files = [ENTRY], points = [{ change: 'the pay form', where: 'Checkout, button Pay' }], reuse = [], rules = '[]', open = [], more = '' } = {}) =>
  `part: ${part}\n${list('files', files)}${list('entry_points', points)}${list('reuse', reuse)}rules: ${rules}\n${list('open_intents', open)}${more}`;
const give = (file, body) => write(path.dirname(file), path.basename(file), body);

/** What the collect says of one dossier. */
function told(body, options) {
  const { results, collect } = scouts(['pay'], options);
  give(results[0], body);
  return collect();
}

test('a dossier without a line on a key file is refused, and its scout is told which', () => {
  const answer = told(dossier({ files: [ENTRY, { file: 'src/a.ts', fact: 'the rate' }] }));
  assert.equal(answer.code, 2, answer.out + answer.err);
  assert.match(answer.out, /^REFUSED part 1: files entry 2 \(src\/a\.ts\) has no line$/m);
  assert.doesNotMatch(answer.out, /^dossier /m);
  assert.match(answer.out, /^then run\.cjs scout-plan --collect \S+ --tree \S+ again$/m);
});

test('a line no file holds is refused, and so are a file that is not there and one outside the tree', () => {
  const refused = (values, pattern) => {
    const answer = told(dossier({ files: [{ ...ENTRY, ...values }] }));
    assert.equal(answer.code, 2, answer.out);
    assert.match(answer.out, pattern);
  };
  refused({ line: 901 }, /\(src\/pay\/one\.ts\) names line 901, and the file has 900/);
  refused({ line: '880-901' }, /names line 880-901, and the file has 900/);
  refused({ line: 0 }, /names line 0, and the file has 900/);
  refused({ line: '20-10' }, /names line 20-10/);
  refused({ line: 'the top' }, /names line the top/);
  refused({ file: 'src/pay/two.ts' }, /\(src\/pay\/two\.ts\) names a file the tree does not hold/);
  refused({ file: 'src/pay' }, /names a file the tree does not hold/);
  refused({ file: '../statement.txt', line: 1 }, /names a file the tree does not hold/);
  refused({ fact: '""' }, /has no fact/);
  refused({ file: '[src/a.ts]' }, /files entry 1 has no file$/m);
});

test('what there is to reuse owes a line as well, and a place in the code named for a screen', () => {
  assert.match(told(dossier({ reuse: [{ need: 'a rounded price', file: 'src/a.ts', fact: 'rounds' }] })).out, /reuse entry 1 \(src\/a\.ts\) has no line/);
  assert.match(told(dossier({ reuse: [{ file: 'src/a.ts', line: 1, fact: 'rounds' }] })).out, /reuse entry 1 \(src\/a\.ts\) has no need/);
  assert.match(told(dossier({ points: [{ change: 'the form' }] })).out, /entry_points entry 1 has no where/);
  assert.match(told(dossier({ points: [{ change: 'the form', where: 'Checkout', file: 'src/a.ts', line: 7 }] })).out, /entry_points entry 1 \(src\/a\.ts\) names line 7, and the file has 1/);
  const good = { reuse: [{ need: 'a rounded price', file: 'src/a.ts', line: 1, fact: 'rounds' }], points: [{ change: 'the form', where: 'Checkout', file: 'src/a.ts', line: 1 }] };
  assert.equal(told(dossier(good)).code, 0);
});

test('every fault of every dossier is told at once, and a dossier left out or of another part is one', () => {
  const { results, collect } = scouts(['pay', 'stock']);
  give(results[0], dossier({ part: 2, files: [{ file: 'src/a.ts' }] }).replace(/^rules: .*\n/m, ''));
  give(results[1], 'part: [\n  - no: yaml\n');
  const answer = collect();
  assert.equal(answer.code, 2, answer.out);
  for (const line of [/^REFUSED part 1: part is 2, and this is the dossier of part 1$/m, /^REFUSED part 1: files entry 1 \(src\/a\.ts\) has no line$/m,
    /^REFUSED part 1: files entry 1 \(src\/a\.ts\) has no fact$/m, /^REFUSED part 1: rules is missing/m, /^REFUSED part 2: /m]) assert.match(answer.out, line);
});

test('a dossier of another shape is refused with the shape it needs', () => {
  const refused = (body, pattern) => {
    const answer = told(body);
    assert.equal(answer.code, 2, answer.out + answer.err);
    assert.match(answer.out, pattern);
  };
  refused('- part: 1\n', /^REFUSED part 1: a dossier is a map of part, files, entry_points, reuse, rules, open_intents$/m);
  refused(dossier().replace(/^reuse: .*$/m, 'reuse: none'), /^REFUSED part 1: reuse is no list$/m);
  refused(dossier().replace(/^open_intents: .*$/m, 'open_intents:\n  - cards'), /^REFUSED part 1: open_intents entry 1 is no map of intent, fact: write each entry on lines of its own/m);
  refused(dossier({ files: [{ line: 1, fact: 'the rate' }] }), /^REFUSED part 1: files entry 1 has no file$/m);
  refused(dossier({ files: [{ ...ENTRY, file: '/etc/hostname', line: 1 }] }), /names a file the tree does not hold/);
});

test('a dossier without one key file is refused, unless it says what it could not answer', () => {
  assert.match(told(dossier({ files: [] })).out, /^REFUSED part 1: files is empty/m);
  for (const more of ['unanswered: []\n', 'unanswered:\n']) assert.match(told(dossier({ files: [], more })).out, /^REFUSED part 1: files is empty/m, more);
  assert.equal(told(dossier({ files: [], points: [], more: 'unanswered:\n  - nothing in this part bears on the statement\n' })).code, 0);
  assert.equal(told(dossier().replace(/^reuse: .*$/m, 'reuse:')).code, 0);
});

test('key files without the place a user sees the change are refused, since that none shows it is an answer too', () => {
  assert.match(told(dossier({ points: [] })).out, /^REFUSED part 1: entry_points is empty: .*`no screen, route or log shows it`/m);
  assert.equal(told(dossier({ points: [{ change: 'the nightly count', where: 'no screen, route or log shows it' }] })).code, 0);
});

test('a text without a letter says nothing, in an entry and under unanswered', () => {
  const refused = (given, pattern) => assert.match(told(dossier(given)).out, pattern);
  refused({ files: [{ ...ENTRY, fact: '"-"' }] }, /^REFUSED part 1: files entry 1 \(src\/pay\/one\.ts\) has no fact$/m);
  refused({ files: [{ ...ENTRY, fact: 404 }] }, /has no fact$/m);
  refused({ points: [{ change: 'the form', where: '"?"' }] }, /^REFUSED part 1: entry_points entry 1 has no where$/m);
  refused({ files: [], points: [], more: 'unanswered:\n  - "..."\n' }, /^REFUSED part 1: unanswered entry 1 says nothing: write the question$/m);
  refused({ more: 'unanswered:\n  - which job counts\n  - "-"\n' }, /^REFUSED part 1: unanswered entry 2 says nothing/m);
  refused({ more: 'unanswered: which job counts\n' }, /^REFUSED part 1: unanswered is no list$/m);
  assert.equal(told(dossier({ files: [{ ...ENTRY, fact: '"ÉÉN"' }], more: 'unanswered:\n  - which job counts\n' })).code, 0);
  assert.equal(told(dossier({ more: 'unanswered:\n' })).code, 0);
});

test('a fact that quotes an expression is read where its backslash is doubled, as the role is taught', () => {
  assert.match(told(dossier({ files: [{ ...ENTRY, fact: '"keeps /\\d+/ alone"' }] })).out, /^REFUSED part 1: it cannot be read: unsupported escape \\d/m);
  assert.equal(told(dossier({ files: [{ ...ENTRY, fact: '"keeps /\\\\d+/ alone"' }] })).code, 0);
  const role = fs.readFileSync(path.resolve(__dirname, '../../../../scout/agent.md'), 'utf8');
  assert.match(role, /escaping a double quote inside it as `\\"` and a backslash as `\\\\`/);
});

const RULES = { files: { '.specs-inferno/standards/ts.md': '# Rules\n' }, config: 'standards:\n  - file: ts.md\n    paths: ["**/*.ts"]\n' };

test('the rule files are the ones the dispatch named, never guessed and none left out', () => {
  assert.match(told(dossier({ rules: '[CONTRIBUTING.md]' })).out, /rules names CONTRIBUTING\.md, which the dispatch did not/);
  assert.match(told(dossier(), RULES).out, /rules leaves out \.specs-inferno\/standards\/ts\.md/);
  assert.equal(told(dossier({ rules: '[.specs-inferno/standards/ts.md]' }), RULES).code, 0);
});

test('a rule file the host puts on a file the dossier names is accepted, and any other is not', () => {
  const config = 'standards:\n  - file: sql.md\n    paths: ["**/*.sql"]\n';
  const options = { files: { 'src/stock/count.sql': lines(9), '.specs-inferno/standards/sql.md': '# Rules\n' }, config };
  const rules = '[.specs-inferno/standards/sql.md]';
  assert.match(told(dossier({ rules }), options).out, /rules names \.specs-inferno\/standards\/sql\.md, which the dispatch did not/);
  const sql = { file: 'src/stock/count.sql', line: 2 };
  for (const given of [{ files: [ENTRY, { ...sql, fact: 'counts' }] }, { reuse: [{ ...sql, need: 'a count', fact: 'counts' }] }, { points: [{ ...sql, change: 'the count', where: 'the nightly log' }] }]) {
    assert.equal(told(dossier({ ...given, rules }), options).code, 0, JSON.stringify(given));
    assert.equal(told(dossier(given), options).code, 0, 'it owes none the dispatch did not name');
  }
  // What the dispatch named stays owed, also where the key files turned out to lie elsewhere.
  const both = { files: { ...options.files, ...RULES.files }, config: `${RULES.config}${config.replace('standards:\n', '')}` };
  assert.equal(told(dossier({ files: [{ ...sql, fact: 'counts' }], rules: '[.specs-inferno/standards/ts.md]' }), both).code, 0);
  assert.match(told(dossier({ files: [{ ...sql, file: '../count.sql', fact: 'counts' }], rules }), options).out, /names a file the tree does not hold/);
});

test('the collect reads the rule files of the config its own call names', () => {
  const standards = (file) => `standards:\n  - file: ${file}\n    paths: ["**/*.sql"]\n`;
  const { fixture, sent, results } = scouts(['pay'], {
    files: {
      'src/stock/count.sql': lines(9), '.specs-inferno/wide.yaml': `${CONFIG}${standards('wide.md')}`,
      '.specs-inferno/standards/own.md': '# Rules\n', '.specs-inferno/standards/wide.md': '# Rules\n',
    },
    config: standards('own.md'),
  });
  give(results[0], dossier({ files: [{ file: 'src/stock/count.sql', line: 2, fact: 'counts' }], rules: '[.specs-inferno/standards/wide.md]' }));
  const id = /--collect (\S+)/.exec(sent.out)[1];
  assert.equal(run(fixture, ['scout-plan', '--collect', id, '--tree', fixture.root, '--config', '.specs-inferno/wide.yaml']).code, 0);
  assert.equal(run(fixture, ['scout-plan', '--collect', id, '--tree', fixture.root]).code, 2);
});

test('an open intent the dispatch named may not fall out of the dossier', () => {
  const options = {
    state: ledgerOf([intentEntry('cards', { items: { 'card-store': {} } })]),
    files: { '.specs-inferno/intents/cards/work-items/card-store.md': holdSpec('card-store', { intent: 'cards', editable: 'src/pay/one.ts' }) },
  };
  assert.match(told(dossier(), options).out, /^REFUSED part 1: open_intents leaves out cards$/m);
  assert.match(told(dossier({ open: [{ intent: 'cards' }] }), options).out, /open_intents entry 1 has no fact/);
  assert.equal(told(dossier({ open: [{ intent: 'cards', item: 'card-store', fact: 'moves the form to a page of its own' }] }), options).code, 0);
  const numbered = { state: ledgerOf([intentEntry('404', { items: { lost: {} } })]) };
  assert.equal(told(dossier({ open: [{ intent: '404', fact: 'its spec cannot be read' }] }), numbered).code, 0);
});

test('dossiers that hold are named for the planner, and the ones not written yet are waited for', () => {
  const { results, collect } = scouts(['pay', 'stock']);
  give(results[0], dossier());
  const waiting = collect();
  assert.equal(waiting.code, 3, waiting.out);
  assert.match(waiting.out, /^waiting on part 2: /m);
  assert.match(waiting.out, new RegExp(`^dispatch specsmd-inferno-scout part 2 brief ${results[1].replace(/yaml$/, 'md')}$`, 'm'));
  assert.doesNotMatch(waiting.out, /^dispatch .* part 1 /m);
  give(results[1], dossier({ part: 2 }));
  const done = collect();
  assert.equal(done.code, 0, done.out + done.err);
  assert.deepEqual([...done.out.matchAll(/^dossier (\S+)$/gm)].map(([, file]) => file), results);
  assert.doesNotMatch(done.out, /^split:/m);
});

test('dossiers past what one planner takes split the statement, one intent per group of parts that fits', () => {
  const { results, collect } = scouts(['one', 'pay', 'stock'], { config: '  dossier_words: 2000\n' });
  results.forEach((file, at) => give(file, dossier({ part: at + 1, files: [{ ...ENTRY, fact: Array(900).fill('word').join(' ') }] })));
  const answer = collect();
  assert.equal(answer.code, 0, answer.out + answer.err);
  const [, words] = /^split: the dossiers hold (\d+) words, past 2000: plan this statement as more than one intent, one per group of parts: 1, 2 \| 3$/m.exec(answer.out) || [];
  assert.equal(Number(words), results.reduce((sum, file) => sum + fs.readFileSync(file, 'utf8').split(/\s+/).filter(Boolean).length, 0), answer.out);
  assert.equal([...answer.out.matchAll(/^dossier /gm)].length, 3);
});

test('one dossier past what a planner takes goes back to its scout, since no split helps it', () => {
  const answer = told(dossier({ files: [{ ...ENTRY, fact: Array(2000).fill('word').join(' ') }] }), { config: '  dossier_words: 2000\n' });
  assert.equal(answer.code, 2, answer.out);
  assert.match(answer.out, /^REFUSED part 1: it holds 20\d\d words, past the 2000 of scout\.dossier_words/m);
});

test('a collect of scouts this tree never sent is refused, whatever its id spells', () => {
  const { fixture, results } = scouts();
  for (const id of ['20260101T000000Z-abcdef', '../scout', '..', `../scout/${path.basename(path.dirname(results[0]))}`]) {
    const answer = run(fixture, ['scout-plan', '--collect', id]);
    assert.equal(answer.code, 2, answer.out);
    assert.match(answer.err, /\[NO_SCOUTS\] .*run\.cjs scout-plan --statement <file>/);
  }
  assert.match(run(fixture, ['scout-plan', '--collect']).err, /usage: node run\.cjs scout-plan .*--collect <id>/);
});
