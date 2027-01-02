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
const { CARDS, buildsOn, cards, holdSpec, intentEntry, ledgerOf } = require('./state-holds-fixture.cjs');

const STATE = '.specs-inferno/state.yaml';
const shown = (result) => result.out + result.err;
const read = (root, rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const lineOf = (result, pattern) => result.out.split('\n').filter((line) => pattern.test(line)).map((line) => line.trim());

/** A host whose ledger holds `page` with `items`, after `cards`, whose status is `made`, and the entries `beside`. */
function host(items, { made = 'in_progress', after = ['cards'], config = CONFIG, beside = '' } = {}) {
  const live = Object.entries(items).filter(([, item]) => item.spec !== null);
  return repo({
    config,
    state: ledgerOf([intentEntry('page', { after, items }), cards(made), beside]),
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
  assert.match(select.out, /^ {2}page {2}page {2}3 items: 3 low {2}holds balance for cards; 1 more item waits behind {2}rules: old$/m);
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
  assert.match(shipped, /^ {2}page {2}page {2}3 items: 3 low {2}rules: old$/m);
  const PRICES = { intent: 'prices', item: 'price-list', path: 'src/prices.ts' };
  const fixture = host({ frame: {}, balance: { builds: [CARDS, PRICES] }, total: { builds: [PRICES] } });
  write(fixture.root, STATE, `${fs.readFileSync(path.join(fixture.root, STATE), 'utf8')}${intentEntry('prices', { items: { 'price-list': {} } })}`);
  assert.match(run(fixture, ['select']).out, /holds balance for cards; balance, total for prices {2}rules: old$/m);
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

/** The one line `select` gives of `page`, without what check says behind a recovery. */
const pageLine = (fixture) => lineOf(run(fixture, ['select']), /^(?:waiting|recover|busy|running|blocked|page) /).filter((line) => / page|^page/.test(line))
  .map((line) => line.replace(/ {2}(?:ledger consistent|DRIFT|check failed).*/, '')).join('\n');
const ledgerWith = (root, change) => write(root, STATE, change(fs.readFileSync(path.join(root, STATE), 'utf8')));
const PRICES = { intent: 'prices', item: 'price-list', path: 'src/prices.ts' };

/** `page` claimed on a host with `items`, its free item landed and committed, idle past the window. */
function waits(items = ITEMS, options = {}) {
  const fixture = host(items, options);
  const { tree, rest: idle } = claimed(fixture);
  landed(tree, 'frame');
  idle();
  return { fixture, tree, idle };
}

test('a waiting line names only what has not shipped on the base, and the recovery after it names what did', () => {
  const { fixture } = waits({ frame: {}, balance: { builds: [CARDS, PRICES] }, total: { builds: [PRICES] } },
    { after: ['cards', 'prices'], beside: intentEntry('prices', { items: { 'price-list': {} } }) });
  assert.equal(pageLine(fixture), 'waiting page  on cards for balance; prices for balance, total');
  ledgerWith(fixture.root, (ledger) => ledger.replace(cards('in_progress'), cards('completed')));
  assert.equal(pageLine(fixture), 'waiting page  on prices for balance, total');
  ledgerWith(fixture.root, (ledger) => ledger.replace(cards('completed'), cards('in_progress')).replace(/(- id: prices\n.*\n {4}status: )pending/, '$1completed'));
  assert.equal(pageLine(fixture), 'recover page  prices shipped: a fold of the base lets total go');
});

test('uncommitted work in a tree is a step its run owes, so its intent does not wait', () => {
  const { fixture, tree, idle } = waits();
  write(tree, 'src/history.ts', 'export const h = 1;\n');
  const then = Date.now() / 1000 - 2 * 3600;
  fs.utimesSync(path.join(tree, 'src/history.ts'), then, then);
  assert.equal(pageLine(fixture), 'recover page  uncommitted work in its tree: src/history.ts');
  git(tree, ['add', '-A']);
  idle();
  assert.equal(pageLine(fixture), 'waiting page  on cards for balance');
});

test('an intent the base no longer knows by its name keeps nobody waiting', () => {
  const { fixture } = waits();
  ledgerWith(fixture.root, (ledger) => ledger.replace('- id: cards\n', '- id: card-ledger\n'));
  assert.equal(pageLine(fixture).replace(/run run\.cjs integrate .* to fold the base in/, 'FOLD'), 'recover page  cards stands in neither the ledger nor the archive of main, so its name is gone there and it never ships: ' +
    'FOLD, then have the planner name the intent that makes the piece now, or drop the edge to cards and each builds_on entry on it');
  // Archived is shipped, never gone.
  write(fixture.root, '.specs-inferno/archive/state.yaml', 'intents:\n  - id: cards\n    status: completed\n');
  assert.equal(pageLine(fixture), 'recover page  cards shipped: a fold of the base lets balance, history go');
});

const ROUND = 'page -> cards -> page wait on each other, so none of them ever ships: have the planner drop the edge whose items read nothing the other makes, or plan what both need in an intent ahead of them';
const back = (ledger) => ledger.replace(cards('in_progress'), cards('in_progress').replace('depends_on_intents: []', 'depends_on_intents: [page]'));

test('two intents that wait on each other are offered to nobody, and one claimed before that is a recovery that says so', () => {
  const fixture = host(ITEMS);
  ledgerWith(fixture.root, back);
  assert.equal(pageLine(fixture), `blocked page  ${ROUND}`);
  assert.ok(run(fixture, ['claim', 'page']).err.includes(`[DEPENDS_NEVER] refusing to claim page: ${ROUND}.`));
  const begun = waits();
  ledgerWith(begun.fixture.root, back);
  assert.equal(pageLine(begun.fixture), `recover page  ${ROUND}`);
});

test('an intent whose held item had a builder out waits too, until that builder\'s work is accepted', () => {
  const { fixture, tree, idle } = waits({ frame: {}, balance: {} }, { after: [] });
  const at = (...args) => run(fixture, [...args, '--tree', tree]);
  const sent = at('dispatch-log', 'page', '--item', 'balance', '--tier', 'cheap', '--agent', 'builder', '--json');
  assert.equal(sent.code, 0, shown(sent));
  const spec = '.specs-inferno/intents/page/work-items/balance.md';
  write(tree, spec, `${fs.readFileSync(path.join(tree, spec), 'utf8')}${buildsOn([CARDS])}`);
  idle();
  assert.equal(pageLine(fixture), 'waiting page  on cards for balance');
  write(tree, 'src/balance.ts', 'export const b = 1;\n');
  const taken = at('accept-dispatch', JSON.parse(sent.out).dispatch_id, '--changed-paths', '["src/balance.ts"]');
  assert.equal(taken.code, 0, shown(taken));
  git(tree, ['add', '-A']);
  idle();
  assert.match(pageLine(fixture), /^recover page {2}no process in the worktree/);
});

test('a claimed intent waits on what a fold would bring: origin\'s copy where the primary is behind it, the primary\'s own where it is ahead', () => {
  const { fixture, tree, idle } = waits();
  const line = () => {
    idle(); // a frontier call puts this session on record
    return pageLine(fixture);
  };
  const ledger = () => read(fixture.root, STATE);
  const planned = ledger();
  git(fixture.root, ['push', '-q', 'origin', 'main']);
  // Another checkout renames cards on origin, and the run tree folds that in; the primary was never pulled.
  const renamed = (text) => text.replace('- id: cards\n', '- id: card-ledger\n').replace('depends_on_intents: [cards]', 'depends_on_intents: [card-ledger]');
  write(fixture.root, STATE, renamed(planned));
  git(fixture.root, ['commit', '-qam', 'cards is card-ledger now']);
  git(fixture.root, ['push', '-q', 'origin', 'main']);
  git(fixture.root, ['reset', '-q', '--hard', 'HEAD~1']);
  const spec = '.specs-inferno/intents/page/work-items/balance.md';
  write(tree, STATE, renamed(read(tree, STATE)));
  write(tree, spec, read(tree, spec).replace('intent: cards', 'intent: card-ledger'));
  const steps = () => run(fixture, ['frontier', 'page', '--tree', tree]).out.split('\n').filter((line) => /never comes|^once /.test(line)).map((line) => line.split(',')[0]);
  assert.deepEqual(steps(), ['once card-ledger has shipped']);
  assert.equal(line(), 'waiting page  on card-ledger for balance');

  // Ahead of origin: a completion this checkout committed and nobody pushed is what a fold brings.
  git(fixture.root, ['pull', '-q', '--ff-only', 'origin', 'main']);
  write(fixture.root, STATE, ledger().replace(cards('in_progress').replace('- id: cards\n', '- id: card-ledger\n'), cards('completed').replace('- id: cards\n', '- id: card-ledger\n')));
  git(fixture.root, ['commit', '-qam', 'card-ledger shipped']);
  assert.deepEqual(steps(), []);
  const shipped = 'recover page  card-ledger shipped: a fold of the base lets balance, history go';
  assert.equal(line(), shipped);
  git(fixture.root, ['remote', 'remove', 'origin']);
  assert.equal(line(), shipped, 'no remote');
});

test('two claimed intents that came to read each other\'s piece, each in its own tree, are recoveries that say so', () => {
  const { fixture, tree, idle } = waits({ frame: {}, balance: {} }, { after: [] });
  const spec = '.specs-inferno/intents/page/work-items/balance.md';
  const [plain, free] = [read(tree, spec), read(tree, STATE)];
  write(tree, spec, `${plain}${buildsOn([CARDS])}`);
  write(tree, STATE, free.replace('depends_on_intents: []', 'depends_on_intents: [cards]'));
  idle();
  assert.equal(pageLine(fixture), 'waiting page  on cards for balance');
  const made = JSON.parse(run(fixture, ['worktree', 'cards', '--json']).out);
  const own = '.specs-inferno/intents/cards/work-items/card-store.md';
  write(made.path, own, `${read(made.path, own)}${buildsOn([{ intent: 'page', item: 'frame', path: 'src/frame.ts' }])}`);
  write(made.path, STATE, back(read(made.path, STATE)));
  git(made.path, ['add', '-A']);
  rest(fixture, made.path, made.branch);
  const lines = () => lineOf(run(fixture, ['select']), /^(?:waiting|recover|busy) (?:page|cards) /).map((line) => line.replace(/ {2}(?:ledger consistent|DRIFT|check failed).*/, ''));
  const round = (one, other) => `recover ${one}  ${one} -> ${other} -> ${one} wait on each other, so none of them ever ships: have the planner drop the edge whose items read nothing the other makes, or plan what both need in an intent ahead of them`;
  assert.deepEqual(lines(), [round('page', 'cards'), round('cards', 'page')]);
  const { waiting, recovery } = JSON.parse(run(fixture, ['select', '--json']).out);
  assert.deepEqual([waiting, recovery.map((one) => [one.id, one.tree])], [[], [['page', tree], ['cards', made.path]]]);

  // The planner drops the one edge in its tree, and the other waits as any does.
  write(tree, STATE, free);
  write(tree, spec, plain);
  git(tree, ['commit', '-qam', 'balance reads nothing of cards']);
  assert.deepEqual(lines().filter((line) => / cards /.test(line)), ['waiting cards  on page for card-store']);
});

test('a ledger and an archive with CRLF line ends read as any other: an archived intent has shipped', () => {
  const crlf = (text) => text.replace(/\n/g, '\r\n');
  const fixture = host(ITEMS);
  ledgerWith(fixture.root, (ledger) => crlf(ledger.replace(cards('in_progress'), '')));
  write(fixture.root, '.specs-inferno/archive/state.yaml', crlf('intents:\n  - id: cards\n    status: completed\n'));
  write(fixture.root, 'src/cards.ts', 'export const balanceOf = () => 25;\n');
  git(fixture.root, ['add', '-A']);
  git(fixture.root, ['commit', '-qm', 'cards archived']);
  assert.match(run(fixture, ['select']).out, /^ {2}page {2}page {2}3 items: 3 low {2}rules: old$/m);
  const { tree } = claimed(fixture);
  assert.match(run(fixture, ['frontier', 'page', '--tree', tree]).out, /^ready balance /m);

  // Not in the archive, so it still holds, through a block list too.
  const waiting = host(ITEMS);
  ledgerWith(waiting.root, (ledger) => crlf(ledger.replace('depends_on_intents: [cards]', 'depends_on_intents:\n      - cards')));
  assert.match(run(waiting, ['select']).out, /^ {2}page {2}page {2}3 items: 3 low {2}holds balance for cards; 1 more item waits behind {2}rules: old$/m);
});

test('an intent nobody claimed yet waits on what its claim reads, the primary\'s own ledger, also behind origin', () => {
  const fixture = host(ITEMS);
  ledgerWith(fixture.root, (ledger) => ledger.replace(cards('in_progress'), cards('completed')));
  git(fixture.root, ['commit', '-qam', 'cards shipped']);
  git(fixture.root, ['push', '-q', 'origin', 'main']);
  git(fixture.root, ['reset', '-q', '--hard', 'HEAD~1']);
  assert.match(run(fixture, ['select']).out, /^ {2}page .* holds balance for cards; 1 more item waits behind {2}rules: old$/m);
});

test('a way back to a waiting intent through one that is completed is no round', () => {
  const old = intentEntry('old', { status: 'completed', after: ['page'], items: { 'old-one': { status: 'completed' } } });
  const { fixture } = waits(ITEMS, { beside: old });
  ledgerWith(fixture.root, (ledger) => ledger.replace(cards('in_progress'), cards('in_progress').replace('depends_on_intents: []', 'depends_on_intents: [old]')));
  assert.equal(pageLine(fixture), 'waiting page  on cards for balance');
});
