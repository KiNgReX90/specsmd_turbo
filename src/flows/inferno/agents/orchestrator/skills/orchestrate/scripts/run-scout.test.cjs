'use strict';

/**
 * `run.cjs scout-plan`: a script counts the scouts that read the code before the planner writes, by the size of what the
 * statement reaches, and hands each its part, the rules on it and the open intents that touch it.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { CONFIG, STATE, asPrinted, git, repo, run, worktree, write } = require('./review-fixture.cjs');
const { holdSpec, intentEntry, ledgerOf } = require('./state-holds-fixture.cjs');

const ROLE = '.claude/agents/specsmd-inferno-scout.md';
const INSTALLED = { [ROLE]: '---\nname: specsmd-inferno-scout\n---\n' };
const lines = (count) => 'line\n'.repeat(count);

/** A host with the scout role, `files`, and a statement outside its tree. */
function host(files = {}, options = {}) {
  const fixture = repo({ files: { ...INSTALLED, ...files }, ...options });
  return { ...fixture, statement: path.join(path.dirname(fixture.root), 'statement.txt') };
}

/** Plan the scouts of `statement`, which the planner's `triage` calls an intent: the call's answer and its dispatch lines, each with its brief's text. */
function plan(fixture, statement, args = [], triage = 'intent (a)') {
  write(path.dirname(fixture.statement), path.basename(fixture.statement), statement);
  const result = run(fixture, ['scout-plan', '--statement', fixture.statement, ...(triage === null ? [] : ['--triage', triage]), ...args]);
  const sent = [...result.out.matchAll(/^dispatch (\S+)(?: model (\S+))? part (\d+) brief (\S+)$/gm)]
    .map(([, agent, model, part, brief]) => ({ agent, model, part: Number(part), brief, text: fs.readFileSync(brief, 'utf8') }));
  return { ...result, sent };
}

const filesOf = (text) => [...text.matchAll(/^ {2}- (\S+) (\d+)$/gm)].map(([, file, count]) => [file, Number(count)]);

test('two parts of 2,000 and 30,000 lines at 10,000 a scout get three scouts, the large part split in two', () => {
  const fixture = host({ 'src/small/one.ts': lines(2000), 'src/large/one.ts': lines(15000), 'src/large/two.ts': lines(15000) },
    { config: `${CONFIG}scout:\n  lines: 10000\n` });
  const { code, out, err, sent } = plan(fixture, 'Change src/small/ and src/large/');
  assert.equal(code, 3, out + err);
  assert.deepEqual(sent.map((one) => [one.agent, one.part, filesOf(one.text)]), [
    ['specsmd-inferno-scout', 1, [['src/large/one.ts', 15000]]],
    ['specsmd-inferno-scout', 2, [['src/large/two.ts', 15000]]],
    ['specsmd-inferno-scout', 3, [['src/small/one.ts', 2000]]],
  ]);
  assert.match(out, /^spawn these 3 in one message$/m);
  assert.deepEqual(sent.map((one) => /^- other scouts read (.*)$/m.exec(one.text)[1]), ['the rest of src/large, src/small', 'the rest of src/large, src/small', 'src/large']);
});

test('one part of 300 lines gets one scout', () => {
  const { code, out, sent } = plan(host({ 'src/small/one.ts': lines(300) }), 'Change src/small/');
  assert.equal(code, 3, out);
  assert.deepEqual(sent.map((one) => filesOf(one.text)), [[['src/small/one.ts', 300]]]);
  assert.match(out, /^spawn this one in one message$/m);
});

test('without the key a scout gets 10,000 lines, and the key moves that', () => {
  const files = Object.fromEntries(Array.from({ length: 12 }, (_, at) => [`src/large/f${10 + at}.ts`, lines(1000)]));
  const counts = (config) => plan(host(files, { config }), 'src/large/').sent.map((one) => filesOf(one.text).length);
  assert.deepEqual(counts(CONFIG), [10, 2]);
  assert.deepEqual(counts(`${CONFIG}scout:\n  lines: 4000\n`), [4, 4, 4]);
});

const LARGE = Object.fromEntries(Array.from({ length: 40 }, (_, at) => [`src/large/f${10 + at}.ts`, lines(1000)]));

test('every scout is printed, up to the most', () => {
  const { sent, out } = plan(host(LARGE, { config: `${CONFIG}scout:\n  lines: 1000\n  most: 40\n` }), 'src/large/');
  assert.equal(sent.length, 40);
  assert.doesNotMatch(out, /note: /);
});

test('past the most each scout gets more lines, nothing reached is dropped, and a note says so', () => {
  const wide = (config) => plan(host(LARGE, { config: `${CONFIG}${config}` }), 'src/large/');
  for (const [config, most, each] of [['scout:\n  lines: 1000\n', 12, 4000], ['scout:\n  lines: 1000\n  most: 5\n', 5, 8000], ['scout:\n  lines: 1000\n  most: 1\n', 1, 40000]]) {
    const { sent, out } = wide(config);
    assert.ok(sent.length <= most && sent.length > most - 3, `${sent.length} of ${most}`);
    assert.deepEqual(sent.flatMap((one) => filesOf(one.text).map(([file]) => file)).sort(), Object.keys(LARGE).sort());
    const note = new RegExp(`note: the statement reaches 40000 lines, more than ${most} scouts? of 1000 lines reads? \\(scout\\.most\\), so each got up to (\\d+)$`, 'm');
    const got = Number((note.exec(out) || [])[1]);
    assert.ok(got >= each && got < each * 1.2, `${got} for ${each}: ${out.slice(0, 400)}`);
    assert.match(out, new RegExp(`^the statement reaches 40000 lines in 1 part of the code, \\d+ scouts? at ${got} lines each$`, 'm'));
    for (const one of sent) {
      assert.match(one.text, note);
      assert.ok(filesOf(one.text).reduce((sum, [, count]) => sum + count, 0) <= got);
    }
  }
});

const OPEN = ledgerOf([
  intentEntry('cards', { status: 'in_progress', items: { 'card-store': { status: 'in_progress' }, 'card-page': {}, 'card-later': { status: 'deferred' } } }),
  intentEntry('stock', { items: { 'stock-count': {}, 'stock-lost': {} } }),
  intentEntry('shipped', { status: 'completed', items: { 'ship-it': { status: 'completed' } } }),
]);
const specAt = (intent, item, options) => ({ [`.specs-inferno/intents/${intent}/work-items/${item}.md`]: holdSpec(item, { intent, ...options }) });
const reading = (spec, file) => Object.fromEntries(Object.entries(spec).map(([rel, body]) => [rel, body.replace('path: src/a.ts', `path: ${file}`)]));

test('the open intents whose items own or read a file of a part stand in that part\'s dispatch, and in no other', () => {
  const fixture = host({
    'src/pay/form.ts': lines(900), 'src/stock/count.ts': lines(900),
    ...specAt('cards', 'card-store', { editable: 'src/pay/form.ts' }),
    ...reading(specAt('cards', 'card-page', { editable: 'src/page.ts' }), 'src/stock/count.ts'),
    ...specAt('cards', 'card-later', { editable: 'src/pay/**' }),
    ...specAt('stock', 'stock-count', { editable: 'src/stock/**' }),
    ...specAt('shipped', 'ship-it', { editable: 'src/pay/**' }),
  }, { state: OPEN, config: `${CONFIG}scout:\n  lines: 1000\n` });
  const { sent, out, err } = plan(fixture, 'src/pay/ and src/stock/');
  const open = (one) => one.text.split('\n').filter((line) => line.startsWith('- open intent '));
  assert.equal(sent.length, 2, out + err);
  assert.deepEqual(open(sent[0]), [
    '- open intent cards, item card-store (in_progress): owns src/pay/form.ts',
    '- open intent stock, item stock-lost (pending): its spec cannot be read, so whether it touches your part is open',
  ]);
  assert.deepEqual(open(sent[1]), [
    '- open intent cards, item card-page (pending): reads src/stock/count.ts',
    '- open intent stock, item stock-count (pending): owns src/stock/**',
    '- open intent stock, item stock-lost (pending): its spec cannot be read, so whether it touches your part is open',
  ]);
});

test('an item reads what its context names, as needed, as pattern or as test, and the data its reads name', () => {
  const spec = specAt('cards', 'card-page', { editable: 'src/page.ts' });
  for (const [from, to] of [['path: src/b.ts', 'path: src/pay/one.ts'], ['path: src/a.test.ts', 'path: src/pay/one.ts'],
    ['ownership:', 'reads:\n  - path: src/pay/one.ts\n    source: the row\n    when: on open\n    stale: the old one stays\nownership:']]) {
    const files = Object.fromEntries(Object.entries(spec).map(([rel, body]) => [rel, body.replace(from, to)]));
    const { sent } = plan(host({ 'src/pay/one.ts': lines(3), ...files }, { state: ledgerOf([intentEntry('cards', { items: { 'card-page': {} } })]) }), 'src/pay/');
    assert.match(sent[0].text, /^- open intent cards, item card-page \(pending\): reads src\/pay\/one\.ts$/m, from);
  }
});

test('each brief names the tree, the statement, the rule files on its own paths, its calls and where its dossier goes', () => {
  const fixture = host({
    'src/pay/form.ts': lines(900), 'src/stock/count.sql': lines(900), 'docs/plan.md': 'read me\n',
    '.specs-inferno/standards/ts.md': '# Rules\n', '.specs-inferno/standards/sql.md': '# Rules\n',
  }, { config: `${CONFIG}scout:\n  lines: 1000\nstandards:\n  - file: ts.md\n    paths: ["**/*.ts"]\n  - file: sql.md\n    paths: ["**/*.sql"]\n` });
  const { sent } = plan(fixture, 'src/pay/ and src/stock/, as docs/plan.md says');
  assert.deepEqual(sent.map((one) => /^- rules (.*)$/m.exec(one.text)[1]), ['.specs-inferno/standards/ts.md', '.specs-inferno/standards/sql.md']);
  for (const [at, one] of sent.entries()) {
    assert.match(one.text, new RegExp(`^- tree ${fixture.root}$`, 'm'));
    assert.match(one.text, /^- cited docs\/plan\.md$/m);
    assert.match(one.text, /^- budget: at most 13 tool calls/m);
    assert.match(one.text, at === 0 ? /^- other scouts read src\/stock$/m : /^- other scouts read src\/pay$/m);
    assert.equal(/^- result (.*)$/m.exec(one.text)[1], path.join(path.dirname(one.brief), `part-${at + 1}.yaml`));
    assert.equal(fs.readFileSync(/^- statement (\S+)/m.exec(one.text)[1], 'utf8'), 'src/pay/ and src/stock/, as docs/plan.md says');
  }
});

test('each scout hears where earlier reviews left what the next item on its facts owes, on a host that keeps the file', () => {
  const config = `${CONFIG}review:\n  follow_ups: docs/FOLLOW-UPS.md\n`;
  const heard = (files, options) => plan(host({ 'src/pay/form.ts': lines(30), ...files }, options), 'src/pay/').sent.flatMap(({ text }) => text.split('\n').filter((line) => line.startsWith('- follow-ups ')));
  const left = { 'docs/FOLLOW-UPS.md': '- alpha a-one:N1 src/pay/form.ts:3: the list misses a field. the form sends nothing but orders.total\n' };
  assert.deepEqual(heard(left, { config }), ['- follow-ups docs/FOLLOW-UPS.md: what reviews of earlier intents left for the next item on the same facts. Grep it for the files, columns and calls of your part, and write each line on one of them that the code of today does not answer as a fact, with its line there']);
  assert.deepEqual(heard({}, { config }), []);
  assert.deepEqual(heard(left), []);
});

test('a large part gives its scout no more than 40 calls, and a note of the reading stands in the brief', () => {
  const many = Object.fromEntries(Array.from({ length: 31 }, (_, at) => [`src/pages/p${at}.ts`, 'use(AppFrame);\n']));
  const { sent, out } = plan(host({ ...many, 'src/large/one.ts': lines(40000) }), 'AppFrame in src/large/');
  assert.match(sent[0].text, /^- budget: at most 40 tool calls/m);
  for (const text of [sent[0].text.replace(/^- /gm, '  '), out]) assert.match(text, /^ {2}note: AppFrame stands in 31 files/m);
});

test('a statement that names nothing of the tree still gets one scout, who is told so', () => {
  const { code, sent, out } = plan(host(), 'Everything feels slow on Mondays');
  assert.equal(code, 3, out);
  assert.equal(sent.length, 1);
  assert.match(sent[0].text, /^- files: none found/m);
  assert.match(sent[0].text, /^- open intents: alpha\. Name under open_intents each/m);
  // The widest search of all: it has to find the place first.
  assert.match(sent[0].text, /^- budget: at most 40 tool calls/m);
  assert.match(sent[0].text, /^- rules none yet: name each rule file that `standards` in \.specs-inferno\/config\.yaml puts on a file you name$/m);
});

test('a scout without files is given every open intent, not the one alone whose spec cannot be read', () => {
  const fixture = host({ ...specAt('cards', 'card-store', { editable: 'src/pay/form.ts' }) }, {
    state: ledgerOf([intentEntry('cards', { items: { 'card-store': {} } }), intentEntry('stock', { items: { 'stock-lost': {} } })]),
  });
  const { sent } = plan(fixture, 'Everything feels slow on Mondays');
  assert.match(sent[0].text, /^- open intents: cards, stock\. Name under open_intents each/m);
  assert.doesNotMatch(sent[0].text, /^- open intent /m);
});

test('a spec that is no file is one that cannot be read, and stops no scout', () => {
  const fixture = host({ 'src/pay/form.ts': lines(9), '.specs-inferno/intents/cards/work-items/card-store.md/notes.txt': 'x\n' },
    { state: ledgerOf([intentEntry('cards', { items: { 'card-store': {} } })]) });
  const { code, sent, err } = plan(fixture, 'src/pay/');
  assert.equal(code, 3, err);
  assert.match(sent[0].text, /^- open intent cards, item card-store \(pending\): its spec cannot be read/m);
});

/** No scout goes out: the call says `why`, prints no dispatch and leaves no folder behind. */
function sendsNone(fixture, { code, sent, out, err }, exit, why) {
  assert.equal(code, exit, out + err);
  assert.equal(sent.length, 0, out);
  assert.match(out + err, why);
  const scouts = fs.readdirSync(path.dirname(fixture.cache), { recursive: true }).filter((file) => path.basename(String(file)) === 'dispatch.json');
  assert.deepEqual(scouts, []);
}

test('a statement the triage calls a direct build gets no scout, however much code it names', () => {
  const fixture = host(LARGE, { config: `${CONFIG}scout:\n  lines: 1000\n` });
  for (const triage of ['direct', 'Triage: direct', 'Triage: direct, the request asked for an intent', 'Triage: direct, because (a) does not hold']) {
    sendsNone(fixture, plan(fixture, 'The label on src/large/ reads Cards and has to read Gift cards', [], triage), 0, /^no scouts: the triage calls it a direct build/m);
  }
  const { code, out } = run(fixture, ['scout-plan', '--statement', fixture.statement, '--triage', 'direct', '--json']);
  assert.equal(code, 0);
  assert.deepEqual(JSON.parse(out).scouts, []);
});

test('no scout goes out before the planner triaged, and the call says which one does', () => {
  const fixture = host(LARGE);
  const early = plan(fixture, 'src/large/', [], null);
  sendsNone(fixture, early, 3, /^no scouts yet: the planner triages the statement first/m);
  assert.match(early.out, new RegExp(`^then, for an intent alone, run\\.cjs scout-plan --statement <file> --triage "intent \\(<letter>\\)" --tree ${fixture.root} `, 'm'));
});

test('an intent names the criterion that makes it one, and any of them sends the scouts', () => {
  const fixture = host({ 'src/pay/form.ts': lines(9) });
  for (const triage of ['intent', 'intent, because the owner asked for one', 'intent (b)', 'intent, because it is large', 'an intent (a)', 'large']) {
    sendsNone(fixture, plan(fixture, 'src/pay/', [], triage), 2, /\[NO_CRITERION\] .*\(a\) a batch .*\(c\) a dependency chain .*--triage "intent \(<letter>\)"/);
  }
  for (const triage of ['intent (a)', 'intent (c)', 'intent, because (d), disjoint trees', 'Triage: intent, because (a) and (e): nine findings']) {
    assert.equal(plan(fixture, 'src/pay/', [], triage).sent.length, 1, triage);
  }
});

test('a new item of a claimed intent gets no scout in its run tree, whatever the triage says', () => {
  const fixture = host(LARGE);
  const tree = worktree(fixture, 'alpha-20270101T120000Z');
  for (const triage of ['intent (a)', 'direct', null]) {
    sendsNone(fixture, plan(fixture, 'src/large/', ['--tree', tree], triage), 0, /^no scouts: this is the run tree of alpha, and the planner takes a new item of a claimed intent as it stands/m);
  }
  git(tree, ['checkout', '-q', '-b', 'inferno-item/alpha/a-one']);
  sendsNone(fixture, plan(fixture, 'src/large/', ['--tree', tree]), 0, /^no scouts: this is the run tree of alpha,/m);
  git(tree, ['checkout', '-q', '-b', 'some-work']);
  assert.ok(plan(fixture, 'src/large/', ['--tree', tree]).sent.length > 1);
});

test('two launchers in one checkout get a folder each, outside the tree, and the tree stays as it was', () => {
  const fixture = host({ 'src/pay/form.ts': lines(9) });
  const [one, two] = [plan(fixture, 'src/pay/'), plan(fixture, 'src/pay/form.ts')];
  const folder = (result) => path.dirname(result.sent[0].brief);
  // The time alone would give two calls of one second one folder.
  assert.notEqual(folder(one).split('-').pop(), folder(two).split('-').pop());
  for (const result of [one, two]) {
    assert.ok(folder(result).startsWith(`${fixture.cache}${path.sep}`), folder(result));
    assert.match(result.out, new RegExp(`^then run\\.cjs scout-plan --collect ${path.basename(folder(result))} --tree ${fixture.root} `, 'm'));
  }
  assert.equal(git(fixture.root, ['status', '--porcelain']), '');
});

test('a call on a config file prints a collect on it, and takes its budget', () => {
  const fixture = host({ 'src/pay/one.ts': lines(900), 'src/pay/two.ts': lines(900), '.specs-inferno/wide.yaml': `${CONFIG}scout:\n  lines: 1000\n` });
  assert.equal(plan(fixture, 'src/pay/').sent.length, 1);
  const { sent, out } = plan(fixture, 'src/pay/', ['--config', '.specs-inferno/wide.yaml']);
  assert.equal(sent.length, 2);
  assert.match(out, /^then run\.cjs scout-plan --collect \S+ --tree \S+ --config \.specs-inferno\/wide\.yaml collects them$/m);
});

test('a call on a config file takes the rule files that file names', () => {
  const standards = (file) => `standards:\n  - file: ${file}\n    paths: ["**/*.ts"]\n`;
  const fixture = host({
    'src/pay/one.ts': lines(9), '.specs-inferno/wide.yaml': `${CONFIG}${standards('wide.md')}`,
    '.specs-inferno/standards/own.md': '# Rules\n', '.specs-inferno/standards/wide.md': '# Rules\n',
  }, { config: `${CONFIG}${standards('own.md')}` });
  const rules = (args) => /^- rules (.*)$/m.exec(plan(fixture, 'src/pay/', args).sent[0].text)[1];
  assert.equal(rules([]), '.specs-inferno/standards/own.md');
  assert.equal(rules(['--config', '.specs-inferno/wide.yaml']), '.specs-inferno/standards/wide.md');
});

test('the dispatch of a scout names no model where its agent is pinned to one, and a line says what it runs on', () => {
  // The role as the installer puts it in a host, its pins included.
  const pinned = { [ROLE]: fs.readFileSync(path.resolve(__dirname, '../../../../scout/agent.md'), 'utf8') };
  const [, pin] = /^model: (\S+)$/m.exec(pinned[ROLE]);
  const roles = (model) => `${CONFIG}roles:\n  scout: {model: ${model}, effort: high}\n`;
  const runs = new RegExp(`^dispatch specsmd-inferno-scout part 1 brief \\S+\n {2}runs on ${pin} effort high, the pins of its agent \\(scout\\): name no model in the call$`, 'm');
  for (const config of [CONFIG, roles(pin)]) {
    const fixture = host(pinned, { config });
    const { sent, out } = plan(fixture, 'src/a.ts');
    assert.equal(sent[0].model, undefined, out);
    assert.match(out, runs);
    // A scout that never came is spawned by the same line.
    const waits = asPrinted(fixture, out, 'collect')[0];
    assert.equal(waits.code, 3, waits.out + waits.err);
    assert.match(waits.out, runs);
  }
  const moved = plan(host(pinned, { config: roles('model-scout') }), 'src/a.ts');
  assert.equal(moved.sent[0].model, 'model-scout');
  assert.match(moved.out, new RegExp(`^ {2}roles\\.scout names model-scout, and the agent installed here is pinned to ${pin}: reinstall the flow on this host to pin it$`, 'm'));
});

test('the model of a scout whose agent pins none is the one its role entry names', () => {
  for (const [entry, model] of [['roles:\n  scout: {model: model-scout, effort: high}\n', 'model-scout'], ['', undefined]]) {
    const { sent, out } = plan(host({}, { config: `${CONFIG}${entry}` }), 'src/a.ts');
    assert.equal(sent[0].model, model);
    assert.match(out, /^dispatch .*\nthen run\.cjs scout-plan --collect /m, 'no line says what it runs on, since nothing pins it');
  }
});

test('a key of another shape is refused with the shape it needs', () => {
  const refused = (config, pattern) => {
    const { code, out, err } = plan(host({}, { config: `${CONFIG}${config}` }), 'src/a.ts');
    assert.equal(code, 2, out);
    assert.match(err, pattern);
  };
  for (const lines of ['999', '40001', 'many', '[1000]', '1e4', '5000.5']) refused(`scout:\n  lines: ${lines}\n`, /\[BAD_CONFIG\] scout\.lines .*whole number from 1000 to 40000/);
  for (const words of ['1999', '40001', 'few']) refused(`scout:\n  dossier_words: ${words}\n`, /\[BAD_CONFIG\] scout\.dossier_words .*whole number from 2000 to 40000/);
  refused('scout: 9000\n', /\[BAD_CONFIG\] scout .*must be a map/);
  refused('knowledge: docs/index.md\n', /\[BAD_CONFIG\] knowledge .*must be a map/);
  refused('knowledge:\n  index: [docs/a.md, docs/b.md]\n', /\[BAD_CONFIG\] knowledge\.index .*one path/);
  for (const most of ['0', '41', 'all']) refused(`scout:\n  most: ${most}\n`, /\[BAD_CONFIG\] scout\.most .*whole number from 1 to 40/);
  for (const good of ['1000', '40000']) assert.equal(plan(host({}, { config: `${CONFIG}scout:\n  lines: ${good}\n` }), 'src/a.ts').code, 3);
});

test('a worktree finds the role in the checkout it came from, where git ignores it', () => {
  const fixture = repo({ files: { '.gitignore': '.claude/\n' } });
  write(fixture.root, ROLE, INSTALLED[ROLE]);
  const side = path.join(path.dirname(fixture.root), 'side');
  git(fixture.root, ['worktree', 'add', '-q', '-b', 'side', side]);
  const { code, err } = plan({ ...fixture, statement: path.join(path.dirname(fixture.root), 'statement.txt') }, 'src/a.ts', ['--tree', side]);
  assert.equal(code, 3, err);
});

test('a host without the role, and a Codex host, get no dispatch', () => {
  const bare = { ...repo(), statement: path.join(require('./test-temp.cjs').tempDir('inferno-scout-'), 'statement.txt') };
  const missing = plan(bare, 'src/a.ts');
  assert.equal(missing.code, 2);
  assert.match(missing.err, /\[NO_SCOUT\] .*specsmd-inferno-scout\.md is missing.*reinstall the flow/);
  const codex = plan(host({ '.specs-inferno/config.codex.yaml': 'host: codex\n' }), 'src/a.ts', ['--config', '.specs-inferno/config.codex.yaml']);
  assert.equal(codex.code, 2);
  assert.match(codex.err, /\[NO_SCOUT\] a Codex host has no scout/);
});

test('a call without a statement, or with one that is gone, empty or no text, is refused', () => {
  const fixture = host();
  const none = run(fixture, ['scout-plan']);
  assert.equal(none.code, 1);
  assert.match(none.err, /usage: node run\.cjs scout-plan --statement <file>/);
  const named = (file) => run(fixture, ['scout-plan', '--statement', file, '--triage', 'intent (a)']);
  const gone = named(fixture.statement);
  assert.equal(gone.code, 2);
  assert.match(gone.err, /\[NO_STATEMENT\] .*statement\.txt is no file/);
  assert.match(named(fixture.root).err, /\[NO_STATEMENT\] .* is no file/);
  assert.match(plan(fixture, ' \n').err, /\[NO_STATEMENT\] .*is empty/);
  assert.match(plan(fixture, 'PK\0\0').err, /\[NO_STATEMENT\] .*holds no text/);
});

test('a host without a ledger plans its first scouts', () => {
  const fixture = host();
  fs.rmSync(path.join(fixture.root, '.specs-inferno'), { recursive: true });
  const { code, sent, err } = plan(fixture, 'src/a.ts');
  assert.equal(code, 3, err);
  assert.match(sent[0].text, /^- open intents: none/m);
});

test('an intent planned before goes through the plan\'s calls as it did: none asks for a scout', () => {
  const old = STATE.replace('status: in_progress', 'status: pending');
  const scanner = { '.claude/agents/specsmd-inferno-scanner.md': '---\nname: specsmd-inferno-scanner\n---\n' };
  for (const files of [scanner, { ...scanner, ...INSTALLED }]) {
    const fixture = repo({ state: old, files });
    const lint = run(fixture, ['plan-lint', 'alpha']);
    assert.equal(lint.code, 0, lint.out + lint.err);
    const scan = run(fixture, ['scan', '--plan', 'alpha']);
    assert.equal(scan.code, 3, scan.out + scan.err);
    assert.match(scan.out, /^dispatch specsmd-inferno-scanner scan cross-check brief /m);
    const frontier = run(fixture, ['frontier', 'alpha']);
    assert.match(frontier.out, /^ready a-one /m);
    assert.doesNotMatch(lint.out + scan.out + frontier.out, /scout|dossier/);
  }
});
