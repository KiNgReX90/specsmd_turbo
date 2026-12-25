'use strict';

// dispatch-log asks for what the orchestrator runs before a builder goes out. `probes` keeps the
// commit it measured and what it printed, `scan --item` keeps its lines or that the item gets no
// check, and a builder is refused until both stand: the probes for this tree, so again after a fold
// of the base, and the slice check once, before the first builder of the item. The refusal prints
// the calls that clear it, and the answer hands their lines on to the builder.

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { fixture, spec } = require('./run-attribution-fixture.cjs');

const RUN = path.join(__dirname, 'run.cjs');
const ROLE = '.claude/agents/specsmd-inferno-scanner.md';
const specFile = (id) => `.specs-inferno/intents/alpha/work-items/${id}.md`;

/** The spec of `id`, with the probes and the predecessors given. */
function planned(id, { probes = [], depends = [] } = {}) {
  const asked = probes.map(([run, shows]) => `  - run: "${run}"\n    shows: "${shows}"\n`).join('');
  return spec(id, [`${id}.cjs`]).replace('status: pending\n', `status: pending\ndepends_on: [${depends.join(', ')}]\n`)
    .replace('\n## Technical Notes', `${asked ? `probes:\n${asked}` : ''}\n## Technical Notes`);
}

/** Items a and b on a host with the scanner role, each spec as `plans` gives it. Calls of `bare` measure nothing by themselves. */
function host(t, plans = {}, config = '') {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs'] });
  f.write(ROLE, '---\nname: specsmd-inferno-scanner\n---\n');
  if (config) f.write('.specs-inferno/config.yaml', `delivery:\n  base_branch: main\n${config}`);
  for (const [id, plan] of Object.entries(plans)) f.write(specFile(id), planned(id, plan));
  f.git('add', '-A');
  f.git('commit', '-qm', 'the plan');
  const bare = (...args) => {
    const result = spawnSync(process.execPath, [RUN, ...args], { cwd: f.root, encoding: 'utf8', env: { ...process.env, CLAUDE_BUILD_WRAPPED: '1', XDG_CACHE_HOME: f.cache } });
    return { code: result.status, out: result.stdout + result.stderr };
  };
  const send = (item, ...extra) => bare('dispatch-log', 'alpha', '--item', item, '--tier', 'strong', '--agent', 'builder', '--tree', f.root, ...extra);
  /** Run every probes and scan call a refusal prints, exactly as printed. */
  const clear = (refusal) => {
    const calls = [...refusal.matchAll(/run\.cjs ((?:probes|scan) .+?)(?=; then |$)/gm)].map((match) => match[1].split(' '));
    return calls.map((argv) => ({ argv, ...bare(...argv) }));
  };
  const measure = (...items) => {
    for (const item of items) for (const argv of [['probes', item], ['scan', '--item', item]]) bare(...argv, '--tree', f.root, '--intent', 'alpha');
  };
  const cached = (match) => (fs.existsSync(f.cache) ? fs.readdirSync(f.cache, { recursive: true }) : []).filter((file) => match.test(file));
  return { ...f, bare, send, clear, measure, cached, nothing: () => assert.deepEqual(cached(/\/dispatch\/.*\.(?:json|log)$/), []) };
}

function refusedWith(result, code) {
  assert.equal(result.code, 2, result.out);
  assert.match(result.out, new RegExp(`^ERROR \\[${code}\\] refusing a builder for `, 'm'));
}

test('a builder is refused until the probes and the slice check of its item ran, and the calls printed clear it in one pass', (t) => {
  const h = host(t, { a: { probes: [['grep -c exports a.cjs', '9'], ['grep -c exports b.cjs', '1']] } }, 'real_app:\n  paths: ["e2e/**"]\n');
  const refused = h.send('a');
  refusedWith(refused, 'PROBES_OWED');
  h.nothing();

  const cleared = h.clear(refused.out);
  assert.deepEqual(cleared.map(({ argv, code }) => [argv.join(' '), code]), [
    [`probes a --tree ${h.root} --intent alpha`, 2],
    [`scan --item a --tree ${h.root} --intent alpha`, 0],
  ]);
  const sent = h.send('a');
  assert.equal(sent.code, 0, sent.out);
  const lines = sent.out.trimEnd().split('\n');
  const at = lines.findIndex((line) => /^dispatch [0-9a-f-]{36}$/.test(line));
  const paste = lines.indexOf('paste these into the dispatch, as measured for a:');
  assert.ok(at > 0 && paste > at, sent.out);
  assert.equal(lines[paste + 1], 'drift a grep -c exports a.cjs expected 9 got 1');
  assert.match(lines[paste + 2], /^real-app a: when this piece changes a screen, /);
  assert.doesNotMatch(sent.out, /probe ok|no predecessor/);
  const again = JSON.parse(h.send('a', '--json').out);
  assert.deepEqual(again.paste, lines.slice(paste, paste + 3));
});

test('each item of a chain owes its own, and the refusal names the calls of all of them', (t) => {
  const h = host(t);
  h.measure('a');
  const send = () => h.bare('dispatch-log', 'alpha', '--items', 'a,b', '--tier', 'strong', '--agent', 'builder', '--tree', h.root);
  const refused = send();
  refusedWith(refused, 'PROBES_OWED');
  assert.deepEqual(h.clear(refused.out).map(({ argv }) => argv.slice(0, 3).join(' ')), ['probes b --tree', 'scan --item b']);
  const sent = send();
  assert.equal(sent.code, 0, sent.out);
  assert.doesNotMatch(sent.out, /paste these/, 'nothing moved, so there is nothing to paste');
});

test('with the probes on record alone the slice check is owed, and an item with no predecessor clears it by its receipt', (t) => {
  const h = host(t);
  h.bare('probes', 'a', '--tree', h.root);
  const refused = h.send('a');
  refusedWith(refused, 'SCAN_OWED');
  h.nothing();
  const [scan] = h.clear(refused.out);
  assert.match(scan.out, /^a has no predecessor in alpha/);
  assert.equal(h.bare('scan', '--item', 'a', '--tree', h.root, '--intent', 'alpha').out, scan.out, 'asked again it says the same');
  assert.equal(h.send('a').code, 0);
});

test('the lines of a collected slice check reach the builder, and a receipt of no predecessor counts no longer once the item has one', (t) => {
  const h = host(t, { b: {} });
  h.measure('a', 'b');
  h.write(specFile('b'), planned('b', { depends: ['a'] }));
  h.git('commit', '-qam', 'b builds on a now');
  const refused = h.send('b');
  refusedWith(refused, 'SCAN_OWED');
  const [asked] = h.clear(refused.out);
  assert.equal(asked.code, 3, asked.out);
  refusedWith(h.send('b'), 'SCAN_OWED');

  const brief = / brief (\S+)$/m.exec(asked.out)[1];
  const file = path.relative(h.root, brief.replace(/\.md$/, '.yaml'));
  h.write(file, 'question: slice\nlines:\n  - file: a.cjs\n    line: 1\n    kind: rebuilt\n    claim: b adds what a built\n    proof: "cat a.cjs"\n');
  const collected = h.bare('scan', '--collect', '--item', 'b', '--tree', h.root, '--intent', 'alpha');
  assert.equal(collected.code, 0, collected.out);
  const sent = h.send('b');
  assert.equal(sent.code, 0, sent.out);
  assert.match(sent.out, /^paste these into the dispatch, as measured for b:\nSLICE s-1 rebuilt a\.cjs:1: b adds what a built \(proof: cat a\.cjs\)$/m);
});

test('a fold of the base after the probes owes them again, for a correction too, whose slice check is not asked', (t) => {
  const h = host(t);
  h.measure('a');
  const sent = JSON.parse(h.send('a', '--json').out);
  h.write('a.cjs', 'module.exports = 2;\n');
  h.accepted(sent.dispatch_id, ['a.cjs']);
  h.land('a.cjs');
  assert.equal(h.send('a').code, 0, 'a commit of the intent itself moves no base');
  h.moveBase('other.cjs', 'the base moved\n');
  h.git('merge', '-q', '--no-edit', 'main');
  for (const file of h.cached(/scan\/item-a-done\.txt$/)) fs.rmSync(path.join(h.cache, file));
  const refused = h.send('a');
  refusedWith(refused, 'PROBES_OWED');
  assert.match(refused.out, /main folded in since the probes of a measured [0-9a-f]{7}/);
  assert.deepEqual(h.clear(refused.out).map(({ argv }) => argv[0]), ['probes'], 'an item a builder took gets no second slice check');
  assert.equal(h.send('a').code, 0);
});

test('a landing merged after the probes owes them again under its own name, and the base beside it under both', (t) => {
  const h = host(t, {}, '  landings: ["direct/**"]\n');
  h.measure('a');
  h.git('checkout', '-qb', 'direct/x');
  h.write('other.cjs', 'the landing\n');
  h.git('commit', '-qam', 'the landing');
  h.git('checkout', '-q', '-');
  h.git('merge', '-q', '--no-ff', '-m', 'the landing rides', 'direct/x');
  const tip = h.git('rev-parse', '--short', 'direct/x');
  const refused = h.send('a');
  refusedWith(refused, 'PROBES_OWED');
  assert.match(refused.out, new RegExp(`the landing ${tip} folded in since the probes of a measured [0-9a-f]{7}`));
  h.moveBase('main.cjs', 'the base moved\n');
  h.git('merge', '-q', '--no-edit', 'main');
  assert.match(h.send('a').out, new RegExp(`main and the landing ${tip} folded in since the probes of a measured`));
});

test('probes of a commit HEAD no longer holds are owed again', (t) => {
  const h = host(t);
  h.write('other.cjs', 'a try\n');
  h.git('commit', '-qam', 'a try');
  h.measure('a');
  h.git('reset', '-q', '--hard', 'HEAD~1');
  const refused = h.send('a');
  refusedWith(refused, 'PROBES_OWED');
  assert.match(refused.out, /the probes of a measured [0-9a-f]{7}, which HEAD does not hold/);
});

test('an item whose record stands without a log line is one a builder took: it owes no slice check', (t) => {
  const h = host(t);
  h.startOverlapping('a');
  h.bare('probes', 'a', '--tree', h.root);
  const sent = h.send('a');
  assert.equal(sent.code, 0, sent.out);
});

test('an item reviewed on another machine, whose dispatches this cache does not hold, owes the probes alone', (t) => {
  const h = host(t);
  h.write('.specs-inferno/intents/alpha/reviews/a.yaml', 'item: a\nverdict: clean\nfiles: [a.cjs]\n');
  h.git('add', '-A');
  h.git('commit', '-qm', 'the review of a');
  const refused = h.send('a');
  refusedWith(refused, 'PROBES_OWED');
  assert.deepEqual(h.clear(refused.out).map(({ argv }) => argv[0]), ['probes']);
  const sent = h.send('a');
  assert.equal(sent.code, 0, sent.out);
});

test('an oracle ask, and a dispatch no builder takes, owe neither', (t) => {
  const h = host(t);
  const asked = h.bare('dispatch-log', 'alpha', '--item', 'a', '--tier', 'oracle', '--tree', h.root);
  assert.equal(asked.code, 0, asked.out);
  h.measure('a');
  const sent = JSON.parse(h.send('a', '--json').out);
  h.write('a.cjs', 'module.exports = 2;\n');
  h.accepted(sent.dispatch_id, ['a.cjs']);
  for (const file of h.cached(/probes\/a\.txt$/)) fs.rmSync(path.join(h.cache, file));
  const joined = h.bare('dispatch-log', 'alpha', '--item', 'a', '--no-builder', '--tree', h.root);
  assert.equal(joined.code, 0, joined.out);
  refusedWith(h.send('a'), 'PROBES_OWED');
});

test('probes a spec states wrongly measured nothing, so they leave no receipt', (t) => {
  const h = host(t, { a: { probes: [['', '4']] } });
  const measured = h.bare('probes', 'a', '--tree', h.root);
  assert.match(measured.out, /^INVALID a: probes\[0\]\.run /);
  h.bare('scan', '--item', 'a', '--tree', h.root, '--intent', 'alpha');
  refusedWith(h.send('a'), 'PROBES_OWED');
});

test('what the probes printed reaches the builder whole, past thirty lines and with a line break kept on its line', (t) => {
  const probes = Array.from({ length: 31 }, (_, at) => [`echo gift ${at + 1}`, 'card']);
  const h = host(t, { a: { probes: [...probes, ["printf 'one\\\\ntwo'", 'three']] } });
  h.measure('a');
  const sent = h.send('a');
  assert.equal(sent.code, 0, sent.out);
  assert.equal(sent.out.split('\n').filter((line) => line.startsWith('drift a echo gift ')).length, 31);
  assert.match(sent.out, /^drift a printf .* expected three got one\\ntwo$/m);
  assert.doesNotMatch(sent.out, /more lines/);
});
