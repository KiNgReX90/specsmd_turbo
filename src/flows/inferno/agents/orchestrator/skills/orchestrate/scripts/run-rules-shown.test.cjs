'use strict';

/**
 * Where a host sees which rules an intent runs under: `select` says it behind each intent it offers and `frontier`
 * once under its items. The dispatch of a builder hands the line on to it, for a new intent alone. And what those rules stand on beside the ledger: the item the ladder reads, the agents of the
 * new actors, and the config section of the scouts.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const lib = require('./run-lib.cjs');
const { loadItems } = require('./run-frontier.cjs');
const { hostActor } = require('./run-review.cjs');
const { CONFIG, STATE, git, repo, run, write } = require('./run-fixture.cjs');
const { DEPENDS, NEW_ITEMS, plan, run: runPlan } = require('./run-plan-lint-fixture.cjs');
const { fixture: hostOf } = require('./run-attribution-fixture.cjs');

const STAMPED = STATE.replace('    base_branch: main\n', '    base_branch: main\n    created: 2026-10-01\n    flow: 0.1.86\n');
const shown = (result) => result.out.trim().split('\n');
const offer = (rules) => `  alpha  Alpha  2 items: 1 low, 1 medium  rules: ${rules}`;

test('select names the rules behind each intent it offers, and frontier under the items', () => {
  for (const [state, rules] of [[STATE, 'old'], [STAMPED, '0.1.86']]) {
    const fixture = repo({ state });
    const select = run(fixture, ['select']);
    assert.equal(select.code, 0, select.err);
    assert.deepEqual(shown(select).filter((line) => /^ {2}|rules:/.test(line)), [offer(rules)]);
    const { claimable } = JSON.parse(run(fixture, ['select', '--json']).out);
    assert.deepEqual(claimable.map((intent) => [intent.id, intent.rules]), [['alpha', rules]]);
  }
  const given = (rules, lines, call) => {
    const frontier = call([]);
    assert.equal(frontier.code, 0, frontier.out + frontier.err);
    assert.deepEqual(shown(frontier), [...lines, `rules: ${rules}`]);
    assert.equal(JSON.parse(call(['--json']).out).rules, rules);
  };
  const old = repo({ state: STATE });
  given('old', ['ready a-one low behavior cheap model-cheap', 'waiting a-two on a-one'], (args) => run(old, ['frontier', 'alpha', ...args]));
  // frontier lints the plan first, and a new intent passes that only in the form of today.
  const now = plan({ items: NEW_ITEMS, flow: '0.1.86' });
  given('0.1.86', ['ready card-store low behavior cheap', 'waiting show-balance on card-store'], (args) => runPlan(now, ['frontier', 'gift-cards', ...args]));
});

test('frontier still says that no item is left, and then the rules', () => {
  const done = { status: 'completed', extra: '\n        completed_at: 2026-10-01T00:00:00Z\n        integrated_sha: abc1234\n        review: clean' };
  const state = Object.fromEntries(Object.entries(DEPENDS).map(([id, entry]) => [id, { ...entry, ...done }]));
  assert.deepEqual(shown(runPlan(plan({ items: NEW_ITEMS, state, flow: '0.1.86' }), ['frontier', 'gift-cards'])), ['no item left in this intent', 'rules: 0.1.86']);
});

/** Every way a dispatch-log goes out for alpha, planned under `flow` or before there was any, each item of it as the planner writes one today: what each call says. */
function dispatched(t, flow) {
  const f = hostOf(t, { a: ['a.cjs'], b: ['b.cjs'], c: ['c.cjs'] });
  const edit = (rel, from, to) => write(f.root, rel, fs.readFileSync(path.join(f.root, rel), 'utf8').replace(from, to));
  for (const id of ['a', 'b', 'c']) edit(`.specs-inferno/intents/alpha/work-items/${id}.md`, 'status: pending\n', 'status: pending\ninput: own\n');
  if (flow) edit('.specs-inferno/state.yaml', '    status: in_progress\n', `    status: in_progress\n    flow: ${flow}\n`);
  git(f.root, ['add', '-A']);
  git(f.root, ['commit', '-qm', 'the plan of alpha']);
  const log = (...selector) => {
    const told = f.human('dispatch-log', 'alpha', ...selector, '--tree', f.root);
    assert.equal(told.code, 0, told.out);
    return told.out.trim().split('\n');
  };
  const builder = ['--tier', 'strong', '--agent', 'specsmd-inferno-builder'];
  const accept = (lines, file) => {
    write(f.root, file, 'module.exports = 2;\n');
    f.accepted(/^dispatch (\S+)$/m.exec(lines.join('\n'))[1], [file]);
    return lines;
  };
  return {
    first: accept(log('--item', 'a', ...builder), 'a.cjs'),
    correction: accept(log('--item', 'a', ...builder), 'a.cjs'),
    nobody: log('--item', 'a', '--no-builder'),
    batch: log('--items', 'b,c', ...builder),
    json: f.call('dispatch-log', 'alpha', '--items', 'b,c', ...builder, '--tree', f.root).data.paste,
  };
}

test('each builder of a new intent is handed its rules once, in a first dispatch, a correction and a batch', (t) => {
  const HANDED = ['paste this into the dispatch, since its builder goes by it:', 'rules: 0.1.86'];
  const { nobody, json, ...builders } = dispatched(t, '0.1.86');
  for (const [which, lines] of Object.entries(builders)) {
    assert.deepEqual(lines.slice(lines.indexOf(HANDED[0])).slice(0, 2), HANDED, `${which}: ${lines.join('\n')}`);
    assert.equal(lines.filter((line) => line.startsWith('rules: ')).length, 1, which);
  }
  assert.deepEqual(json, HANDED);
  assert.deepEqual(nobody.filter((line) => /rules|paste/.test(line)), [], 'a dispatch no builder takes hands nothing on');
});

test('a builder of an old intent is handed what it always was, and nothing of its rules, also for an item appended after the install', (t) => {
  for (const flow of [null, '0.1.85']) {
    const { nobody, json, ...builders } = dispatched(t, flow);
    for (const [which, lines] of Object.entries(builders)) assert.deepEqual(lines.map((line) => line.split(' ')[0]), ['logged', 'dispatch', 'describe'], `${which}: ${lines.join('\n')}`);
    assert.deepEqual(nobody.map((line) => line.split(' ')[0]), ['logged', 'dispatch']);
    assert.deepEqual(json, []);
  }
});

test('select reads the rules of an intent of another base from the ledger of that base', () => {
  const fixture = repo({ state: STAMPED.replace('base_branch: main', 'base_branch: release') });
  git(fixture.root, ['push', '-q', 'origin', 'main:release']);
  write(fixture.root, '.specs-inferno/state.yaml', STATE.replace('base_branch: main', 'base_branch: release'));
  git(fixture.root, ['commit', '-qam', 'the primary stands on another ledger']);
  assert.deepEqual(JSON.parse(run(fixture, ['select', '--json']).out).claimable.map((intent) => intent.rules), ['0.1.86']);
});

test('the item frontier hands the ladder carries the rules of its intent', () => {
  for (const [state, rules] of [[STATE, 'old'], [STAMPED, '0.1.86']]) {
    const { root } = repo({ state });
    const items = loadItems(root, lib.findIntent(lib.readLedger(root), 'alpha'));
    assert.deepEqual(items.map((item) => [item.id, item.rules]), [['a-one', rules], ['a-two', rules]]);
  }
});

test('each new actor is the agent of its role, pinned by its own role entry, and the cause by the model of the oracle', () => {
  const config = { models: { oracle: 'model-oracle', scout: 'no', 'cross-check': 'no', breaker: 'no' }, scan: { model: 'no' }, review: { model: 'no' },
    roles: { oracle: { model: 'role-oracle' }, scout: { model: 'role-scout' }, 'cross-check': { model: 'role-cross' }, breaker: { model: 'role-breaker' } } };
  const named = (actor, given) => Object.values(hostActor(actor, given));
  assert.deepEqual(named('cause', config), ['specsmd-inferno-oracle', 'model-oracle']);
  assert.deepEqual(named('cause', { roles: config.roles }), ['specsmd-inferno-oracle', 'role-oracle']);
  assert.deepEqual(named('scout', config), ['specsmd-inferno-scout', 'role-scout']);
  assert.deepEqual(named('cross-check', config), ['specsmd-inferno-cross-check', 'role-cross']);
  assert.deepEqual(named('breaker', config), ['specsmd-inferno-breaker', 'role-breaker']);
  for (const actor of ['scout', 'cross-check', 'breaker']) assert.equal(hostActor(actor, { ...config, roles: {} }).model, null, actor);

  const codex = { ...config, host: 'codex', roles: { oracle: { model: 'role-oracle' }, scanner: { model: 'role-scanner' } } };
  assert.deepEqual(named('cause', codex), ['specsmd_inferno_oracle', 'role-oracle']);
  assert.deepEqual(named('cross-check', codex), ['specsmd_inferno_scanner', 'role-scanner']);
  for (const actor of ['scout', 'breaker']) assert.deepEqual(named(actor, codex), [null, null], actor);
});

test('a config file a call names takes the scout section of the project\'s own, and keeps one it holds itself', () => {
  const { root } = repo({ config: `${CONFIG}scout:\n  lines: 8000\n` });
  const read = (body) => {
    fs.mkdirSync(path.join(root, '.cache'), { recursive: true });
    write(root, '.cache/run.yaml', body);
    return lib.readConfig(root, '.cache/run.yaml').scout;
  };
  assert.deepEqual(read('host: claude\n'), { lines: '8000' });
  assert.deepEqual(read('host: claude\nscout:\n  lines: 9000\n'), { lines: '9000' });
});
