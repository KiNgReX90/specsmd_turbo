'use strict';

// One builder went out for a batch, and one item of it turned out to read what another intent makes. The accept of the
// other item's file counted for the whole batch, so the item nobody built read as built; and with no accept, the call that
// sends the free item again named the item that waits, and was refused. Now the free one goes out alone, and the other later.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { git, repo, run, write } = require('./run-fixture.cjs');
const { CARDS, PAGE, buildsOn, cards, holdSpec, intentEntry, ledgerOf } = require('./state-holds-fixture.cjs');

const STATE = '.specs-inferno/state.yaml';
const shown = (result) => result.out + result.err;
const read = (root, rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const ITEMS = { frame: {}, balance: { after: ['frame'] } };

/** `page` claimed, `sends` of its `items` sent out as one dispatch, and then the plan that names the piece `balance` reads of `cards`. */
function batch(items = ITEMS, { flags = [], sends = Object.keys(items).join(',') } = {}) {
  const fixture = repo({
    state: ledgerOf([intentEntry('page', { items }), cards('in_progress')]),
    items: { ...Object.fromEntries(Object.entries(items).map(([id, item]) => [`page/${id}`, holdSpec(id, item)])),
      'cards/card-store': holdSpec('card-store', { intent: 'cards', editable: 'src/cards.ts' }) },
  });
  assert.equal(run(fixture, ['claim', 'page']).code, 0);
  const { path: tree } = JSON.parse(run(fixture, ['worktree', 'page', '--json']).out);
  const at = (...args) => run(fixture, [...args, '--tree', tree]);
  const ok = (...args) => {
    const result = at(...args);
    assert.equal(result.code, 0, `${args.join(' ')}: ${shown(result)}`);
    return result.out;
  };
  const send = (names, ...more) => ['dispatch-log', 'page', names.includes(',') ? '--items' : '--item', names, '--tier', 'cheap', '--agent', 'builder', ...more];
  const sent = (names, ...more) => JSON.parse(ok(...send(names, ...more), '--json')).dispatch_id;
  const accept = (id, ...files) => at('accept-dispatch', id, '--changed-paths', JSON.stringify(files));
  const lines = () => at('frontier', 'page').out.split('\n');
  const h = {
    fixture, tree, at, ok, send, sent, accept, lines,
    line: (id) => lines().filter((one) => new RegExp(`^(?:ready|waiting|dispatched|built|blocked) ${id}\\b`).test(one)).join('\n'),
    wrote: (id) => write(tree, `src/${id}.ts`, `export const ${id} = 1;\n`),
    commit: (id) => {
      git(tree, ['add', `src/${id}.ts`]);
      git(tree, ['commit', '-qm', `${id}\n\nItem: ${id}`]);
    },
    /** `cards` ships on the base, and the tree folds it in. */
    fold: () => {
      write(fixture.root, 'src/cards.ts', 'export const balanceOf = () => 25;\n');
      write(fixture.root, STATE, read(fixture.root, STATE).replace(cards('in_progress'), cards('completed')));
      git(fixture.root, ['add', '-A']);
      git(fixture.root, ['commit', '-qm', 'cards shipped']);
      ok('integrate');
    },
  };
  h.first = h.sent(sends, ...flags);
  h.plan = () => {
    write(tree, `${PAGE}/balance.md`, `${read(tree, `${PAGE}/balance.md`)}${buildsOn([CARDS])}`);
    write(tree, STATE, read(tree, STATE).replace('depends_on_intents: []', 'depends_on_intents: [cards]'));
    git(tree, ['commit', '-qm', 'balance reads what cards makes', '--', '.specs-inferno']);
  };
  return h;
}

/** The record of dispatch `id`, as the cache holds it. */
function recordOf(h, id) {
  const dir = path.join(h.fixture.cache, 'specsmd-inferno', 'app', 'dispatch');
  return fs.readdirSync(dir, { withFileTypes: true }).filter((one) => one.isDirectory())
    .flatMap((one) => fs.readdirSync(path.join(dir, one.name)).filter((name) => /^[a-f0-9]{64}\.json$/.test(name))
      .map((name) => JSON.parse(read(path.join(dir, one.name), name))))
    .find((record) => record.dispatchId === id);
}

/** The words of the dispatch-log a frontier line prints. */
const printed = (line) => /send it again: run\.cjs (.*) --tree /.exec(line)[1].split(' ');

test('an accepted batch that claims no file of an item built nothing of it: the item waits, and goes out once the piece is there', () => {
  const h = batch();
  h.wrote('frame');
  assert.equal(h.accept(h.first, 'src/frame.ts').code, 0);
  h.plan();
  assert.equal(h.line('balance'), 'waiting balance on frame, intent cards', 'nothing is out for it and nothing to take back');
  assert.match(h.at(...h.send('balance')).err, /\[WAITING\] refusing to dispatch balance: it waits on frame, .* And it waits on intent cards, /);

  h.ok('verify-item', 'frame');
  h.commit('frame');
  h.fold();
  assert.match(h.line('balance'), /^ready balance low /);
  const next = h.sent('balance');
  assert.match(h.line('balance'), new RegExp(`^dispatched balance: its dispatch ${next} `));
  h.wrote('balance');
  assert.equal(h.accept(next, 'src/balance.ts').code, 0);
  h.ok('verify-item', 'balance');
  h.commit('balance');
  assert.equal(h.line('balance'), 'built balance owes its review record');
});

test('a batch that brought a file of the item built it, whatever the plan names later', () => {
  const h = batch();
  h.wrote('balance');
  assert.equal(h.accept(h.first, 'src/balance.ts').code, 0);
  h.plan();
  assert.match(h.line('balance'), /^built balance owes its verify-item and commit$/);
});

test('an item sent alone whose accept brings no file waits too, and any file it brings is work on it', () => {
  for (const [file, line] of [[null, /^waiting balance on intent cards$/], ['src/other.ts', /^built balance owes its verify-item/]]) {
    const h = batch({ frame: {}, balance: {} }, { sends: 'balance' });
    if (file) {
      write(h.tree, file, 'export const other = 1;\n');
      h.ok('grant', h.first, '--path', file);
    }
    const taken = h.accept(h.first, ...(file ? [file] : []));
    assert.equal(taken.code, 0, shown(taken));
    h.plan();
    assert.match(h.line('balance'), line);
  }
});

test('the call that sends the free item of a batch again names it alone, and its dispatch orders and owns nothing of the item that waits', () => {
  const h = batch();
  h.plan();
  assert.equal(h.line('balance'), `waiting balance on intent cards; its dispatch ${h.first} is not accepted: take what its builder hands back, and send no other`);
  assert.match(h.at(...h.send('frame,balance')).err, /\[WAITING\] refusing to dispatch balance: /, 'a call that names the item that waits');

  const call = printed(h.line('frame'));
  assert.deepEqual(call, h.send('frame'));
  const again = JSON.parse(h.ok(...call, '--json'));
  assert.deepEqual([again.taken_in, again.left_out], [[], ['balance']]);
  assert.match(again.describe, /^frame \w+ builder$/);
  const { items, ownership } = recordOf(h, again.dispatch_id).assignment;
  assert.deepEqual([items, ownership.editable], [['frame'], ['src/frame.ts']]);

  // The dispatch it came from answers for nothing any more, and the item left out owes nothing but its wait.
  assert.match(h.accept(h.first, 'src/frame.ts').err, /superseded by a newer item attempt/);
  assert.equal(h.line('balance'), 'waiting balance on frame, intent cards');
  assert.match(h.at(...h.send('balance')).err, /it waits on frame, which is neither /);
  h.wrote('frame');
  assert.equal(h.accept(again.dispatch_id, 'src/frame.ts').code, 0);
  h.ok('verify-item', 'frame');
  h.commit('frame');
  assert.equal(h.line('frame'), 'built frame owes its review record');

  h.fold();
  assert.match(h.line('balance'), /^ready balance low /);
  const later = h.sent('balance');
  h.wrote('balance');
  assert.equal(h.accept(later, 'src/balance.ts').code, 0);
  h.ok('verify-item', 'balance');
  h.commit('balance');
  assert.equal(h.line('balance'), 'built balance owes its review record');
  h.ok('verify-item', 'frame');
});

test('dispatch-log says which item of the batch it leaves out, and a correction of accepted work leaves it out too', () => {
  const h = batch();
  h.wrote('frame');
  assert.equal(h.accept(h.first, 'src/frame.ts').code, 0);
  h.plan();
  assert.match(h.ok(...h.send('frame')), /^left out balance: this builder makes nothing of it, and it goes out by a dispatch of its own once the frontier has it ready$/m);
  assert.match(h.line('frame'), /^dispatched frame: .* dispatch-log page --item frame --tier cheap /);
});

test('an item of the batch behind the one that waits waits with it, and is left out with it', () => {
  const h = batch({ ...ITEMS, history: { after: ['balance'] } });
  h.plan();
  assert.match(h.line('history'), /^waiting history on balance; its dispatch /);
  assert.deepEqual(printed(h.line('frame')), h.send('frame'));
  const { left_out: left, dispatch_id: id } = JSON.parse(h.ok(...h.send('frame', '--json')));
  assert.deepEqual(left, ['balance', 'history']);
  h.wrote('frame');
  assert.equal(h.accept(id, 'src/frame.ts').code, 0);
  h.ok('verify-item', 'frame');
  h.commit('frame');
  h.fold();
  assert.match(h.line('balance'), /^ready balance /);
  assert.equal(h.line('history'), 'waiting history on balance');
});

test('an item left out waits while a builder is out for one it was batched with, whose dispatch its own would take over', () => {
  const h = batch({ frame: {}, balance: {} });
  h.plan();
  const own = h.sent('frame');
  h.fold();
  assert.equal(h.line('balance'), 'waiting balance on frame');
  assert.match(h.at(...h.send('balance')).err, /\[WAITING\] refusing to dispatch balance: it waits on frame, /);
  h.wrote('frame');
  assert.equal(h.accept(own, 'src/frame.ts').code, 0);
  h.ok('verify-item', 'frame');
  h.commit('frame');
  assert.match(h.line('balance'), /^ready balance /);
  h.sent('balance');
});

test('a batch sent once the piece is there and accepted without a file of the item leaves it at its verify-item, as any other', () => {
  const h = batch({ frame: {}, balance: {} });
  h.plan();
  h.fold();
  const after = h.sent('frame,balance');
  h.wrote('frame');
  assert.equal(h.accept(after, 'src/frame.ts').code, 0);
  assert.equal(h.line('balance'), 'built balance owes its verify-item and commit');
  // Put back in the queue: the item waits again, and no builder is out for it.
  write(h.tree, STATE, read(h.tree, STATE).replace(cards('completed'), cards('pending')));
  assert.equal(h.line('balance'), 'waiting balance on intent cards');
});

test('a batch narrowed to files of both items is sent again with those of the free one', () => {
  const h = batch(ITEMS, { flags: ['--owns', 'src/frame.ts,src/balance.ts'] });
  h.plan();
  assert.deepEqual(printed(h.line('frame')), h.send('frame', '--owns', 'src/frame.ts'));
  // A file both own is the free one's too.
  const spec = `${PAGE}/balance.md`;
  write(h.tree, spec, read(h.tree, spec).replace('    - src/balance.ts\n', '    - src/balance.ts\n    - src/frame.ts\n'));
  assert.deepEqual(printed(h.line('frame')), h.send('frame', '--owns', 'src/frame.ts'));
});

test('a batch of two free items beside the one that waits goes out again as those two, whichever the call names', () => {
  const h = batch({ frame: {}, balance: {}, menu: {} });
  h.plan();
  assert.deepEqual(printed(h.line('menu')), h.send('frame,menu'));
  const { taken_in: taken, left_out: left } = JSON.parse(h.ok(...h.send('frame', '--json')));
  assert.deepEqual([taken.map(({ item }) => item), left], [['menu'], ['balance']]);
});

test('a correction sent once the piece is there leaves the item nobody built out too, and a dispatch no builder takes covers the batch', () => {
  const h = batch();
  h.wrote('frame');
  assert.equal(h.accept(h.first, 'src/frame.ts').code, 0);
  h.plan();
  h.ok('verify-item', 'frame');
  h.commit('frame');
  h.fold();
  const one = JSON.parse(h.ok('dispatch-log', 'page', '--item', 'frame', '--no-builder', '--json'));
  assert.deepEqual([one.taken_in.map(({ item }) => item), one.left_out], [['balance'], []]);
  assert.equal(h.accept(one.dispatch_id).code, 0);
  assert.match(h.line('balance'), /^ready balance /, 'no builder took it');

  const { left_out: left, dispatch_id: id } = JSON.parse(h.ok(...h.send('frame'), '--json'));
  assert.deepEqual(left, ['balance']);
  assert.equal(h.line('balance'), 'waiting balance on frame');
  write(h.tree, 'src/frame.ts', 'export const frame = 2;\n');
  assert.equal(h.accept(id, 'src/frame.ts').code, 0);
  h.ok('verify-item', 'frame');
  h.commit('frame');
  assert.match(h.line('balance'), /^ready balance /);
});

test('a batch in which nothing reads another intent is taken along whole, also once its log is gone', () => {
  const h = batch();
  h.wrote('frame');
  assert.equal(h.accept(h.first, 'src/frame.ts').code, 0);
  fs.rmSync(path.join(h.fixture.cache, 'specsmd-inferno', 'app', 'dispatch', 'page.log'));
  const { taken_in: taken, left_out: left } = JSON.parse(h.ok(...h.send('frame'), '--json'));
  assert.deepEqual([taken.map(({ item }) => item), left], [['balance'], []]);
});

test('what stands beside a batch item changes nothing for it: a finished item\'s late entry, a spec that is gone, records that were swept', () => {
  const done = '        integrated_sha: abc1234\n        completed_at: 2026-12-01T00:00:00Z\n        review: clean\n';
  const behind = batch({ frame: { status: 'completed', extra: done, builds: [CARDS] }, balance: { after: ['frame'] } }, { sends: 'balance' });
  assert.match(behind.line('balance'), /^dispatched balance: /, 'nobody builds a finished item again');
  write(behind.tree, STATE, read(behind.tree, STATE).replace('        review: clean\n', ''));
  assert.match(behind.line('balance'), /^dispatched balance: /, 'also with its review off the record');

  const gone = batch({ ...ITEMS, history: {} }, { sends: 'frame,balance' });
  fs.rmSync(path.join(gone.tree, PAGE, 'history.md'));
  gone.ok(...gone.send('frame'));

  const swept = batch();
  swept.plan();
  const records = path.join(swept.fixture.cache, 'specsmd-inferno', 'app', 'dispatch');
  for (const entry of fs.readdirSync(records, { withFileTypes: true }).filter((one) => one.isDirectory())) fs.rmSync(path.join(records, entry.name), { recursive: true });
  assert.equal(swept.line('balance'), 'waiting balance on intent cards', 'its builder may still be out');
  assert.match(swept.line('frame'), /this tree holds no record of it/);
  assert.deepEqual(printed(swept.line('frame')), swept.send('frame'));
});

test('what the first builder left of the item that waits stops neither the free item nor the later one', () => {
  const h = batch();
  h.plan();
  h.wrote('balance');
  const own = h.sent('frame');
  h.wrote('frame');
  const taken = h.accept(own, 'src/frame.ts');
  assert.equal(taken.code, 0, shown(taken));
  // What the builder of the free item itself wrote there is still outside it.
  const kept = read(h.tree, 'src/balance.ts');
  write(h.tree, 'src/balance.ts', 'export const balance = 3;\n');
  assert.match(h.at('verify-item', 'frame').out, /outside frame ownership\.editable: src\/balance\.ts/);
  write(h.tree, 'src/balance.ts', kept);
  const proof = h.at('verify-item', 'frame');
  assert.equal(proof.code, 0, shown(proof));
  h.commit('frame');
  h.fold();
  const later = h.sent('balance');
  write(h.tree, 'src/balance.ts', 'export const balance = 2;\n');
  assert.equal(h.accept(later, 'src/balance.ts').code, 0);
  h.ok('verify-item', 'balance');
  h.ok('verify-item', 'frame');
});

test('a path granted for the item that waits goes with that item, and once a builder brought it that item is built', () => {
  const h = batch(ITEMS, { flags: ['--owns', 'src/frame.ts,src/balance.ts'] });
  h.ok('grant', h.first, '--path', 'src/ledger.ts', '--item', 'balance');
  h.ok('grant', h.first, '--path', 'src/frame.ts', '--item', 'balance');
  h.ok('grant', h.first, '--path', 'src/menu.ts', '--item', 'frame');
  h.plan();
  assert.deepEqual(printed(h.line('frame')), h.send('frame', '--owns', 'src/frame.ts,src/menu.ts'));
  const own = h.sent('frame');
  assert.deepEqual(recordOf(h, own).assignment.ownership.editable, ['src/frame.ts', 'src/menu.ts']);
  h.wrote('frame');
  assert.equal(h.accept(own, 'src/frame.ts').code, 0);
  h.ok('verify-item', 'frame');
  h.commit('frame');
  h.fold();
  const later = recordOf(h, h.sent('balance')).assignment.ownership;
  // Its dispatch takes the free item in again, and each file is still the one's it was granted for.
  assert.deepEqual(later.granted.map(({ path: file, item }) => `${file} ${item}`).sort(), ['src/frame.ts balance', 'src/ledger.ts balance', 'src/menu.ts frame']);

  for (const [files, state] of [[['src/frame.ts'], /^waiting balance on /], [['src/frame.ts', 'src/ledger.ts'], /^built balance owes its verify-item and commit$/]]) {
    const taken = batch();
    taken.ok('grant', taken.first, '--path', 'src/ledger.ts', '--item', 'balance');
    for (const file of files) write(taken.tree, file, 'export const one = 1;\n');
    assert.equal(taken.accept(taken.first, ...files).code, 0);
    taken.plan();
    assert.match(taken.line('balance'), state);
  }
});

test('a file of neither item, or of an item that was never left out, stays outside the free one', () => {
  const h = batch();
  h.plan();
  h.wrote('stray');
  const own = h.sent('frame');
  h.wrote('frame');
  assert.equal(h.accept(own, 'src/frame.ts').code, 0);
  assert.match(h.at('verify-item', 'frame').out, /outside frame ownership\.editable: src\/stray\.ts$/m);

  const whole = batch();
  whole.wrote('frame');
  assert.equal(whole.accept(whole.first, 'src/frame.ts').code, 0);
  // The plan took the path away since, and its item is still one of the dispatch.
  write(whole.tree, `${PAGE}/balance.md`, read(whole.tree, `${PAGE}/balance.md`).replace('    - src/balance.ts\n', '    - src/total.ts\n'));
  whole.wrote('balance');
  assert.match(whole.at('verify-item', 'frame').out, /outside frame ownership\.editable: src\/balance\.ts$/m);
});
