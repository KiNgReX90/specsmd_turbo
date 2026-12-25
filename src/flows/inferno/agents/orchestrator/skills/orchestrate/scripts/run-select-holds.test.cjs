'use strict';

// An edge held the whole later intent through the earlier one's run, so `select` printed it blocked and `claim`
// refused it for the one item that read the earlier one's piece. Now the claim takes it, both name the items
// that wait, and a claimed intent with only such items left is no recovery: no session has anything to do there
// until the other intent ships.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { CONFIG, git, repo, run, write } = require('./run-fixture.cjs');
const { CARDS, cards, holdSpec, intentEntry, ledgerOf } = require('./state-holds-fixture.cjs');

const STATE = '.specs-inferno/state.yaml';
const shown = (result) => result.out + result.err;
const lineOf = (result, pattern) => result.out.split('\n').filter((line) => pattern.test(line)).map((line) => line.trim());

/** A host whose ledger holds `page` with `items`, after `cards`, whose status is `made`. */
function host(items, { made = 'in_progress', after = ['cards'], config = CONFIG } = {}) {
  const live = Object.entries(items).filter(([, item]) => item.spec !== null);
  return repo({
    config,
    state: ledgerOf([intentEntry('page', { after, items }), cards(made)]),
    items: { ...Object.fromEntries(live.map(([id, item]) => [`page/${id}`, holdSpec(id, item)])),
      'cards/card-store': holdSpec('card-store', { intent: 'cards', editable: 'src/cards.ts' }) },
  });
}

const ITEMS = { frame: {}, balance: { builds: [CARDS] }, history: { after: ['balance'] } };

/** The ledger of `tree` with the item `id` of `page` marked as its integrate marks one. */
function landed(tree, id, marks = '        integrated_sha: abc1234\n        completed_at: 2026-12-01T00:00:00Z\n        review: clean\n') {
  const file = path.join(tree, STATE);
  const text = fs.readFileSync(file, 'utf8');
  write(tree, STATE, text.replace(new RegExp(`(- id: ${id}\\n(?:.*\\n){3}        status: )pending\\n`), `$1completed\n${marks}`));
  assert.notEqual(fs.readFileSync(file, 'utf8'), text);
}

/** `page` claimed, its worktree idle past the window with no session on record. */
function claimed(fixture) {
  const claim = run(fixture, ['claim', 'page']);
  assert.equal(claim.code, 0, shown(claim));
  const { path: tree, branch } = JSON.parse(run(fixture, ['worktree', 'page', '--json']).out);
  return { tree, claim, rest: () => rest(fixture, tree, branch) };
}

/** Commit what `tree` holds three hours ago, and drop the record of this test's own session. */
function rest(fixture, tree, branch) {
  const then = `@${Math.floor(Date.now() / 1000) - 3 * 3600} +0000`;
  git(tree, ['commit', '-qa', '--amend', '--no-edit', '--date', then], { GIT_COMMITTER_DATE: then });
  fs.rmSync(path.join(fixture.cache, 'specsmd-inferno', 'app', branch, 'owner.json'), { force: true });
}

test('select offers an intent with a free item beside the items that wait on another intent, and claim names each of those', () => {
  const fixture = host(ITEMS);
  const select = run(fixture, ['select']);
  assert.match(select.out, /^ {2}page {2}page {2}3 items: 3 low {2}holds balance for cards; 1 more item waits behind$/m);
  assert.deepEqual(lineOf(select, /^blocked /), []);
  const { claimable } = JSON.parse(run(fixture, ['select', '--json']).out);
  const named = (holds) => holds.map(({ item, on }) => [item, on]);
  assert.deepEqual(named(claimable[0].holds), [['balance', ['cards']], ['history', ['cards']]]);

  const claim = run(fixture, ['claim', 'page', '--json']);
  assert.deepEqual(named(JSON.parse(claim.out).held), named(claimable[0].holds));
  const again = host(ITEMS);
  assert.deepEqual(lineOf(run(again, ['claim', 'page']), /^held /), ['held balance on intent cards', 'held history on intent cards']);
});

test('select prints nothing of a hold once the other intent shipped, and names every intent an item reads', () => {
  const shipped = run(host(ITEMS, { made: 'completed' }), ['select']).out;
  assert.match(shipped, /^ {2}page {2}page {2}3 items: 3 low$/m);
  const PRICES = { intent: 'prices', item: 'price-list', path: 'src/prices.ts' };
  const fixture = host({ frame: {}, balance: { builds: [CARDS, PRICES] }, total: { builds: [PRICES] } });
  write(fixture.root, STATE, `${fs.readFileSync(path.join(fixture.root, STATE), 'utf8')}${intentEntry('prices', { items: { 'price-list': {} } })}`);
  assert.match(run(fixture, ['select']).out, /holds balance for cards; balance, total for prices$/m);
});

test('select keeps an intent blocked, and claim refuses it, while no item names the edge, a spec is gone or none is free', () => {
  for (const [when, items] of Object.entries({
    'no item names it': { frame: {}, balance: {} },
    'a spec is gone': { frame: { spec: null }, balance: { builds: [CARDS] } },
    'none is free': { balance: { builds: [CARDS] }, history: { after: ['balance'] } },
  })) {
    const fixture = host(items);
    const result = JSON.parse(run(fixture, ['select', '--json']).out);
    assert.deepEqual([result.claimable, result.blocked.map(({ id, unmet }) => [id, unmet])], [[], [['page', ['cards']]]], when);
    assert.match(run(fixture, ['claim', 'page']).err, /\[DEPENDS_UNMET\]/, when);
  }
});

const NEVER = (status) => `cards is ${status}, so nobody builds it: have the planner drop the edge to cards and each builds_on entry on it, or plan the piece in an item of page`;

test('a wait on an intent nobody will build is no wait: select, claim and frontier each say what ends it', () => {
  for (const [when, status, items, after] of [
    ['an item is free', 'superseded', ITEMS, ['cards']],
    ['none is free', 'cancelled', { balance: { builds: [CARDS] } }, ['cards']],
    ['no item names the edge', 'abandoned', { frame: {} }, ['cards']],
    ['the edge is gone', 'superseded', ITEMS, []],
    ['a spec is gone', 'superseded', { frame: { spec: null } }, ['cards']],
  ]) {
    const fixture = host(items, { made: status, after });
    assert.deepEqual(lineOf(run(fixture, ['select']), /^(?:blocked| {2}page) /), [`blocked page  ${NEVER(status)}`], when);
    const { claimable, blocked } = JSON.parse(run(fixture, ['select', '--json']).out);
    assert.deepEqual([claimable, blocked.map(({ never }) => never)], [[], [[{ id: 'cards', status }]]], when);
    const refused = run(fixture, ['claim', 'page']);
    assert.equal(refused.code, 2, when);
    assert.ok(refused.err.includes(`[DEPENDS_NEVER] refusing to claim page: ${NEVER(status)}.`), `${when}: ${shown(refused)}`);
  }
  const frontier = run(host(ITEMS, { made: 'superseded' }), ['frontier', 'page']);
  assert.equal(frontier.code, 2, shown(frontier));
  assert.deepEqual(lineOf(frontier, /./), ['INVALID balance: builds_on names cards, which is superseded, so nothing creates src/cards.ts; drop the entry, or plan the piece in an item of this intent']);
});

test('select names an intent that is still to come beside one that never does', () => {
  const PRICES = { intent: 'prices', item: 'price-list', path: 'src/prices.ts' };
  const fixture = host({ balance: { builds: [CARDS, PRICES] } }, { made: 'superseded', after: ['cards', 'prices'] });
  write(fixture.root, STATE, `${fs.readFileSync(path.join(fixture.root, STATE), 'utf8')}${intentEntry('prices', { items: { 'price-list': {} } })}`);
  assert.deepEqual(lineOf(run(fixture, ['select']), /^blocked /), [`blocked page  waiting on prices (1 of 1 items open) for src/prices.ts; ${NEVER('superseded')}`]);
});

test('a claimed intent whose last items wait on an intent nobody will build any more is a recovery that says so', () => {
  for (const where of ['base', 'tree']) {
    const fixture = host(ITEMS);
    const { tree, rest: idle } = claimed(fixture);
    landed(tree, 'frame');
    const root = where === 'base' ? fixture.root : tree;
    write(root, STATE, fs.readFileSync(path.join(root, STATE), 'utf8').replace(cards('in_progress'), cards('superseded')));
    idle();
    const result = run(fixture, ['select']);
    const [line, ...rest] = lineOf(result, /^(?:waiting|recover|busy) page /);
    assert.ok(line && line.startsWith(`recover page  ${NEVER('superseded')}  `), `${where}: ${shown(result)}`);
    assert.deepEqual(rest, []);
  }
});

test('a claimed intent with only such items left waits, and is a recovery again once the other intent shipped', () => {
  const fixture = host(ITEMS);
  const { tree, rest: idle } = claimed(fixture);
  idle();
  assert.equal(lineOf(run(fixture, ['select']), /^recover page {2}/).length, 1, 'its free item is still to build');

  landed(tree, 'frame');
  idle();
  const waits = run(fixture, ['select']);
  assert.deepEqual(lineOf(waits, /^(?:waiting|recover|busy|blocked) page /), ['waiting page  on cards for balance'], shown(waits));
  const { waiting } = JSON.parse(run(fixture, ['select', '--json']).out);
  assert.deepEqual(waiting.map((one) => [one.id, one.tree, one.holds.map(({ item }) => item)]), [['page', tree, ['balance', 'history']]]);

  // The other intent ships on the base; this tree has not folded it in, so its own ledger still says it waits.
  write(fixture.root, STATE, fs.readFileSync(path.join(fixture.root, STATE), 'utf8').replace(cards('in_progress'), cards('completed')));
  assert.equal(lineOf(run(fixture, ['select']), /^recover page {2}/).length, 1, 'a session has to fold it in');
  assert.deepEqual(lineOf(run(fixture, ['select']), /^waiting /), []);
});

test('a claimed intent whose tree owes a step beside such items is a recovery, never a wait', () => {
  for (const [when, owe] of Object.entries({
    'a completed item has no proof': (tree) => landed(tree, 'frame', '        completed_at: 2026-12-01T00:00:00Z\n        review: clean\n'),
    'a builder took the item before it waited': (tree) => {
      landed(tree, 'frame');
      write(tree, '.specs-inferno/intents/page/reviews/balance.yaml', 'item: balance\nverdict: fix\n');
    },
    'the tree already holds the other intent as shipped': (tree) => {
      landed(tree, 'frame');
      write(tree, STATE, fs.readFileSync(path.join(tree, STATE), 'utf8').replace(cards('in_progress'), cards('completed')));
    },
    'its ledger cannot be read': (tree) => write(tree, STATE, 'nothing\n'),
  })) {
    const fixture = host(ITEMS);
    const { tree, rest: idle } = claimed(fixture);
    owe(tree);
    git(tree, ['add', '-A']);
    idle();
    const result = run(fixture, ['select']);
    assert.equal(lineOf(result, /^recover page {2}/).length, 1, `${when}: ${shown(result)}`);
    assert.deepEqual(lineOf(result, /^waiting /), [], when);
  }
});
