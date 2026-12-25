'use strict';

// `ready` means dispatch this. An item a builder took prints where it stands: `dispatched` until its
// dispatch is accepted, then `built` with what it owes. And dispatch-log keeps to what frontier says:
// the first dispatch of an item waits for the integrate of every item it depends on, so no builder
// starts in the one tree while the item before it owes its review record and its integrate.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { CONFIG, INTENT_TREE, STATE, git, repo, reviewed, run, worktree, write } = require('./review-fixture.cjs');
const { refuseWaiting } = require('./run-dispatch-round.cjs');
const outsideGit = require('./run-frontier-fixture.cjs');

const shown = (result) => result.out + result.err;
/** The ledger entry of an item that depends on nothing. */
const entry = (id) => `      - id: ${id}\n        title: "${id}"\n        kind: behavior\n        complexity: low\n        status: pending\n        depends_on: []\n`;
const spec = (id, editable, intent = 'alpha') => `---\nid: ${id}\ntitle: "${id}"\nintent: ${intent}\nstatus: pending\ndepends_on: []\n---\n\n# Work Item: ${id}\n\n` +
  '## Execution Manifest\n\ncontext:\n  required:\n    - path: src/b.ts\n      reason: why\n  patterns:\n    - path: src/b.ts\n      reason: why\n' +
  `  tests:\n    - path: src/a.test.ts\n      reason: why\nownership:\n  editable:\n    - ${editable}\n`;

/** The plan in an intent worktree: a-two waits on a-one, and each item of `first`, ahead of both, owns one file and waits on nothing. */
function plan({ first = {}, ...options } = {}) {
  const ids = Object.keys(first);
  const fixture = repo(ids.length > 0
    ? {
      state: STATE.replace('    work_items:\n', `    work_items:\n${ids.map(entry).join('')}`),
      files: Object.fromEntries(ids.map((id) => [`.specs-inferno/intents/alpha/work-items/${id}.md`, spec(id, first[id])])),
    }
    : options);
  const tree = worktree(fixture, INTENT_TREE);
  const at = (...args) => run(fixture, [...args, '--tree', tree]);
  const send = (items, ...extra) => at('dispatch-log', 'alpha', items.includes(',') ? '--items' : '--item', items, '--tier', 'strong', '--agent', 'builder', ...extra);
  const sent = (items) => {
    const result = send(items, '--json');
    assert.equal(result.code, 0, shown(result));
    return JSON.parse(result.out).dispatch_id;
  };
  const accept = (id, file) => assert.equal(at('accept-dispatch', id, '--changed-paths', JSON.stringify([file])).code, 0);
  /** What frontier prints of one item, and its payload. */
  const line = (id) => at('frontier', 'alpha').out.split('\n').filter((one) => one.split(' ').slice(0, 2).join(' ').replace(':', '').endsWith(` ${id}`)).join('\n');
  const payload = () => JSON.parse(at('frontier', 'alpha', '--json').out);
  return { fixture, tree, at, send, sent, accept, line, payload };
}

/** The end of a dispatched line: the way out of a dispatch whose builder is gone, for `items` and the tier it had. */
const sendAgain = (h, items) => `; when no builder runs on it, send it again: run.cjs dispatch-log alpha ${items} --agent builder --tree ${h.tree}`;
const commit = (h, message) => git(h.tree, ['commit', '-qam', message]);
/** The intent's dispatch log as one line, as another call or another run left it. */
const logLine = (h, item, tier, agent, id) => write(h.fixture.cache, 'specsmd-inferno/app/dispatch/alpha.log',
  `${[new Date().toISOString(), 'alpha', item, tier, agent, '', id].join('\t')}\n`);

test('an item prints its stage from its dispatch to its integrate, and the item that waits on it is refused until then', () => {
  const h = plan();
  assert.match(h.line('a-one'), /^ready a-one low behavior /);
  const refusedOverOne = (stage) => {
    const refused = h.send('a-two');
    assert.equal(refused.code, 2, `${stage}: ${shown(refused)}`);
    assert.match(refused.err, /^ERROR \[WAITING\] refusing to dispatch a-two: it waits on a-one, which is not integrated\. Integrate a-one, then run frontier\.$/m, stage);
  };
  refusedOverOne('nobody took it');
  const id = h.sent('a-one');
  assert.equal(h.line('a-one'), `dispatched a-one: its dispatch ${id} is not accepted${sendAgain(h, '--item a-one --tier strong')}`);
  refusedOverOne('dispatched');
  write(h.tree, 'src/a.ts', 'export const a = 2;\n');
  h.accept(id, 'src/a.ts');
  assert.equal(h.line('a-one'), 'built a-one owes its verify-item and commit');
  assert.equal(h.at('verify-item', 'a-one').code, 0);
  assert.equal(h.line('a-one'), 'built a-one owes its verify-item and commit', 'proved and not committed');
  commit(h, 'a-one built');
  assert.equal(h.line('a-one'), 'built a-one owes its review record');
  reviewed(run, h.fixture, h.tree, ['a-one']);
  assert.equal(h.line('a-one'), 'built a-one owes its integrate');
  refusedOverOne('reviewed clean');
  const again = h.sent('a-one');
  write(h.tree, 'src/a.ts', 'export const a = 3;\n');
  h.accept(again, 'src/a.ts');
  assert.equal(h.line('a-one'), 'built a-one owes its verify-item and commit', 'edited since its review');
  commit(h, 'a-one again');
  assert.equal(h.line('a-one'), 'built a-one owes its review record', 'the review read other bytes');
  reviewed(run, h.fixture, h.tree, ['a-one']);
  const landed = h.at('integrate', '--item', 'a-one');
  assert.equal(landed.code, 0, shown(landed));
  assert.match(h.line('a-two'), /^ready a-two medium docs-only /);
  assert.equal(h.send('a-two').code, 0, 'its dependency is integrated');
});

test('the call a dispatched line prints sends its item, or the whole chain, to its own builder again', () => {
  const chained = { first: { 'c-one': 'docs/three.md', 'c-two': 'docs/four.md' } };
  for (const recorded of [true, false]) {
    const h = plan(chained);
    h.sent('c-one,c-two');
    if (!recorded) {
      const folder = path.join(h.fixture.cache, 'specsmd-inferno/app/dispatch');
      for (const name of fs.readdirSync(folder)) if (!name.endsWith('.log')) fs.rmSync(path.join(folder, name), { recursive: true });
    }
    const line = h.line('c-two');
    assert.match(line, recorded ? / is not accepted; / : / this tree holds no record of it; /);
    assert.ok(line.endsWith(sendAgain(h, '--items c-one,c-two --tier strong')), line);
    write(h.tree, 'docs/three.md', 'half done\n');
    const again = run(h.fixture, line.split('send it again: run.cjs ')[1].split(' '));
    assert.equal(again.code, 0, shown(again));
    const id = /^dispatch (\S+)$/m.exec(again.out)[1];
    assert.match(h.line('c-one'), new RegExp(`^dispatched c-one: its dispatch ${id} is not accepted; `));
  }
});

test('a dispatched line sends a narrowed dispatch again with the files it had, the granted ones too, beside the one that holds the rest', () => {
  const h = plan({ first: { 'c-one': 'docs/one.md\n    - docs/shared.md', 'c-two': 'docs/two.md\n    - docs/shared.md' } });
  const narrowed = (item, owns) => {
    const result = h.send(item, '--owns', owns, '--json');
    assert.equal(result.code, 0, shown(result));
    return JSON.parse(result.out).dispatch_id;
  };
  const one = narrowed('c-one', 'docs/one.md');
  narrowed('c-two', 'docs/two.md,docs/shared.md');
  assert.equal(h.at('grant', one, '--path', 'docs/extra.md').code, 0);
  const [line] = h.line('c-one').split('\n');
  assert.equal(line, `dispatched c-one: its dispatch ${one} is not accepted${sendAgain(h, '--item c-one --tier strong')
    .replace(' --tree', ' --owns docs/one.md,docs/extra.md --tree')}`);
  const again = run(h.fixture, line.split('send it again: run.cjs ')[1].split(' '));
  assert.equal(again.code, 0, shown(again));
  assert.match(again.out, /^owns docs\/one\.md, docs\/extra\.md alone, and a grant adds a file$/m);
  assert.match(h.line('c-one'), / --owns docs\/one\.md,docs\/extra\.md --tree /, 'nor does the next one lose them');
});

test('a dispatch no builder takes prints its accept, and never a builder to send', () => {
  const h = plan();
  const id = h.sent('a-one');
  write(h.tree, 'src/a.ts', 'export const a = 2;\n');
  h.accept(id, 'src/a.ts');
  const none = h.at('dispatch-log', 'alpha', '--item', 'a-one', '--no-builder', '--json');
  assert.equal(none.code, 0, shown(none));
  const { dispatch_id: open } = JSON.parse(none.out);
  const line = h.line('a-one');
  assert.equal(line, `dispatched a-one: its dispatch ${open} is not accepted; accept it, with the files the step that asked for it names or with none: ` +
    `run.cjs accept-dispatch ${open} --changed-paths '[]' --tree ${h.tree}`);
  const accepted = run(h.fixture, line.split('run.cjs ')[1].replace("'[]'", '[]').split(' '));
  assert.equal(accepted.code, 0, shown(accepted));
  assert.equal(h.line('a-one'), 'built a-one owes its verify-item and commit');
});

test('a dependency marked completed with no integration proof still holds the item that waits on it', () => {
  const h = plan();
  const file = '.specs-inferno/state.yaml';
  const marked = (proof) => write(h.tree, file, STATE.replace('        complexity: low\n        status: pending\n',
    `        complexity: low\n        status: completed\n        completed_at: 2026-10-01T00:00:00Z\n        review: clean\n${proof}`));
  marked('');
  assert.match(h.line('a-one'), /^HELD a-one: completed with no integration proof/);
  assert.match(h.send('a-two').err, /\[WAITING\] refusing to dispatch a-two: it waits on a-one, which is not integrated/);
  marked(`        integrated_sha: ${git(h.tree, ['rev-parse', 'HEAD'])}\n`);
  assert.equal(h.send('a-two').code, 0);
});

test('a proof counts for the review only while it passed on the bytes at HEAD', () => {
  const h = plan();
  const id = h.sent('a-one');
  write(h.tree, 'src/a.ts', 'export const a = 2;\n');
  h.accept(id, 'src/a.ts');
  assert.equal(h.at('verify-item', 'a-one').code, 0);
  commit(h, 'a-one built');
  assert.equal(h.line('a-one'), 'built a-one owes its review record');
  const proof = path.join(h.fixture.cache, 'specsmd-inferno/app/item-proofs/alpha/a-one.json');
  const passed = fs.readFileSync(proof, 'utf8');
  write(path.dirname(proof), 'a-one.json', JSON.stringify({ ...JSON.parse(passed), passed: false }));
  assert.equal(h.line('a-one'), 'built a-one owes its verify-item and commit', 'a red one is none');
  write(path.dirname(proof), 'a-one.json', passed);
  write(h.tree, 'src/a.ts', 'export const a = 3;\n');
  commit(h, 'a-one corrected with no proof');
  assert.equal(h.line('a-one'), 'built a-one owes its verify-item and commit', 'it proved other bytes');
});

test('committed with no proof of its own bytes an item owes its verify-item, and once a reviewer was sent its record', () => {
  const h = plan();
  const id = h.sent('a-one');
  write(h.tree, 'src/a.ts', 'export const a = 2;\n');
  h.accept(id, 'src/a.ts');
  commit(h, 'a-one built');
  assert.equal(h.line('a-one'), 'built a-one owes its verify-item and commit');
  assert.equal(h.at('review', '--item', 'a-one').code, 3);
  assert.equal(h.line('a-one'), 'built a-one owes its review record');
});

test('--json lists the built and the dispatched item apart, and neither is ready, dispatched again nor batched', () => {
  const h = plan({ first: { 'a-three': 'docs/three.md' } });
  const before = h.payload();
  assert.deepEqual([before.batch, before.dispatch], [[['a-three', 'a-one']], ['a-three', 'a-one']]);
  const id = h.sent('a-one');
  const running = h.payload();
  assert.deepEqual(running.dispatched, [{ id: 'a-one', complexity: 'low', kind: 'behavior', tier: 'cheap', model: 'model-cheap', dispatch_id: id }]);
  assert.deepEqual([running.ready.map((item) => item.id), running.built, running.dispatch, running.batch], [['a-three'], [], ['a-three'], []]);
  write(h.tree, 'src/a.ts', 'export const a = 2;\n');
  h.accept(id, 'src/a.ts');
  const built = h.payload();
  assert.deepEqual(built.built, [{ id: 'a-one', complexity: 'low', kind: 'behavior', tier: 'cheap', model: 'model-cheap', owes: 'verify-item and commit' }]);
  assert.deepEqual([built.ready.map((item) => item.id), built.dispatched, built.dispatch, built.batch], [['a-three'], [], ['a-three'], []]);
});

test('whether a review still stands is asked with the config the frontier was given', () => {
  const [registry, config] = ['integration/TEST-CASES.md', '.specs-inferno/config.cases.yaml'];
  const cases = (step) => `### TC-001 The balance shows\n1. Open a gift card.\n### TC-002 A refund returns it\n1. ${step}\n`;
  const h = plan({
    editable: ['src/a.ts', registry],
    files: { [registry]: cases('Refund a gift card.'), [config]: `${CONFIG}cases:\n  files:\n    - path: ${registry}\n      case: '^### (TC-\\d+)'\n` },
  });
  const spec = path.join(h.tree, '.specs-inferno/intents/alpha/work-items/a-two.md');
  write(path.dirname(spec), 'a-two.md', fs.readFileSync(spec, 'utf8').replace('## Execution Manifest', '## Description\n\nThe tester proves TC-002.\n\n## Execution Manifest'));
  commit(h, 'a-two names its case');
  const id = h.sent('a-one');
  write(h.tree, 'src/a.ts', 'export const a = 2;\n');
  h.accept(id, 'src/a.ts');
  commit(h, 'a-one built');
  reviewed(run, h.fixture, h.tree, ['a-one'], ['src/a.ts', registry]);
  write(h.tree, registry, cases('Refund half a gift card.'));
  commit(h, 'the case a-two names');
  assert.equal(h.line('a-one'), 'built a-one owes its review record', 'no config names the registry');
  assert.match(h.at('frontier', 'alpha', '--config', config).out, /^built a-one owes its integrate$/m);
});

/** a-one built, committed and reviewed clean over src/a.ts, in a plan whose base is `release`. */
function reviewedOnRelease() {
  const h = plan({ state: STATE.replace('base_branch: main', 'base_branch: release') });
  git(h.fixture.root, ['branch', 'release', 'main']);
  const id = h.sent('a-one');
  write(h.tree, 'src/a.ts', 'export const a = 2;\n');
  h.accept(id, 'src/a.ts');
  commit(h, 'a-one built');
  reviewed(run, h.fixture, h.tree, ['a-one']);
  assert.equal(h.line('a-one'), 'built a-one owes its integrate');
  return h;
}

/** A commit of a-one after its review, on the file a-two owns. */
function late(h) {
  write(h.tree, 'docs/b.md', 'a late change of a-one\n');
  git(h.tree, ['commit', '-qam', 'late', '-m', 'Item: a-one']);
}

test('a late commit of the item in a sibling\'s file owes its review record again', () => {
  const h = reviewedOnRelease();
  late(h);
  assert.equal(h.line('a-one'), 'built a-one owes its review record');
});

test('a reviewed item whose base no ref holds owes its review record once a file changed since, and the review step names the base to fetch', () => {
  const h = reviewedOnRelease();
  git(h.fixture.root, ['branch', '-D', 'release']);
  assert.equal(h.line('a-one'), 'built a-one owes its integrate', 'nothing changed since the review');
  late(h);
  assert.equal(h.line('a-one'), 'built a-one owes its review record');
  const review = h.at('review', '--item', 'a-one');
  assert.equal(review.code, 2, shown(review));
  assert.match(review.err, /NO_MERGE_BASE.*fetch release/);
});

test('an item whose files a builder holds is serialized beside it and never in dispatch, wherever it stands in the plan', () => {
  const h = plan({ first: { 'a-three': 'src/a.ts' } });
  h.sent('a-one');
  const payload = h.payload();
  assert.deepEqual(payload.serialize.map((pair) => pair.items), [['a-three', 'a-one']]);
  assert.deepEqual([payload.ready.map((item) => item.id), payload.dispatch], [['a-three'], []]);
});

test('a batch never takes an item whose files a builder holds', () => {
  const h = plan({ first: { 'a-three': 'docs/three.md', 'a-four': 'docs/four.md', 'a-five': 'src/a.ts' } });
  h.sent('a-one');
  assert.deepEqual(h.payload().batch, [['a-three', 'a-four']]);
});

test('a chain dispatched as one and a correction of an item a builder took are logged as before', () => {
  const chain = plan();
  assert.equal(chain.send('a-one,a-two').code, 0);
  assert.equal(chain.send('a-two').code, 0, 'a correction covers the whole chain');
  const moved = plan();
  logLine(moved, 'a-two', 'strong', 'builder', 'd-9');
  assert.equal(moved.send('a-two').code, 0, 'a builder took it before');
});

test('two chains already dispatched are joined as before, and one a builder never took is not', () => {
  const h = plan({ first: { 'a-three': 'docs/three.md' } });
  const refused = h.send('a-three,a-two');
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, /\[WAITING\] refusing to dispatch a-two/);
  logLine(h, 'a-two', 'strong', 'builder', 'd-9');
  h.sent('a-three');
  assert.equal(h.send('a-three,a-two').code, 0, 'neither puts a new builder ahead of an integrate');
});

test('a builder line with no record in this tree prints dispatched, and a dispatch no builder took starts nothing', () => {
  const h = plan();
  logLine(h, 'a-one', 'cheap', 'builder', 'd-1');
  assert.equal(h.line('a-one'), `dispatched a-one: its dispatch d-1 is not accepted, and this tree holds no record of it${sendAgain(h, '--item a-one --tier cheap')}`);
  logLine(h, 'a-one', 'none', 'orchestrator', 'd-2');
  assert.match(h.line('a-one'), /^ready a-one /);
});

test('a builder line with no record reads by its item\'s last one, and by its moment where it names no dispatch', () => {
  const h = plan();
  const logged = (...lines) => write(h.fixture.cache, 'specsmd-inferno/app/dispatch/alpha.log', lines.map((fields) => `${fields.join('\t')}\n`).join(''));
  const [first, last] = ['2026-08-01T00:00:00.000Z', '2026-08-02T00:00:00.000Z'];
  logged(
    [first, 'alpha', 'a-one', 'cheap', 'builder', '', 'd-1'],
    [last, 'alpha', 'a-one', 'cheap', 'builder', '', 'd-2'],
    [last, 'alpha', 'a-two', 'strong', 'builder', '', 'd-3'],
  );
  assert.match(h.line('a-one'), /^dispatched a-one: its dispatch d-2 is not accepted/);
  logged([last, 'alpha', 'a-one', 'cheap', 'builder', '']);
  assert.match(h.line('a-one'), new RegExp(`^dispatched a-one: its dispatch ${last} is not accepted`));
});

test('a builder line with no record owes the review record once a review of either lens is written or on the ledger', () => {
  const h = plan();
  logLine(h, 'a-one', 'cheap', 'builder', 'd-1');
  for (const file of ['a-one.yaml', 'quality/a-one.yaml']) {
    const written = path.join(h.tree, '.specs-inferno/intents/alpha/reviews', file);
    write(h.tree, path.relative(h.tree, written), 'verdict: clean\n');
    assert.equal(h.line('a-one'), 'built a-one owes its review record', file);
    fs.rmSync(written);
  }
  assert.match(h.line('a-one'), /^dispatched a-one/);
  const pending = '        complexity: low\n        status: pending\n';
  write(h.tree, '.specs-inferno/state.yaml', STATE.replace(pending, `${pending}        review: clean\n`));
  assert.equal(h.line('a-one'), 'built a-one owes its review record', 'a clean review whose file is gone');
});

test('a dispatch of another intent\'s item of the same name says nothing of this one', () => {
  const beta = '  - id: beta\n    title: "Beta"\n    status: pending\n    base_branch: main\n    depends_on_intents: []\n    work_items:\n';
  const h = plan({ state: `${STATE}${beta}${entry('a-one')}`, files: { '.specs-inferno/intents/beta/work-items/a-one.md': spec('a-one', 'docs/three.md', 'beta') } });
  logLine(h, 'a-one', 'cheap', 'builder', 'd-1');
  const other = h.at('dispatch-log', 'beta', '--item', 'a-one', '--tier', 'cheap', '--agent', 'builder');
  assert.equal(other.code, 0, shown(other));
  assert.match(h.line('a-one'), /^dispatched a-one: its dispatch d-1 is not accepted, and this tree holds no record of it; /);
});

test('a file the dispatch was granted beyond the item counts as the item\'s own', () => {
  const h = plan();
  const id = h.sent('a-one');
  const granted = h.at('grant', id, '--path', 'src/b.ts');
  assert.equal(granted.code, 0, shown(granted));
  write(h.tree, 'src/a.ts', 'export const a = 2;\n');
  h.accept(id, 'src/a.ts');
  commit(h, 'a-one built');
  assert.equal(h.at('review', '--item', 'a-one').code, 3);
  assert.equal(h.line('a-one'), 'built a-one owes its review record');
  write(h.tree, 'src/b.ts', 'export const b = 9;\n');
  assert.equal(h.line('a-one'), 'built a-one owes its verify-item and commit');
});

test('a dispatch no builder takes waits on nothing', () => {
  const h = plan();
  const old = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = h.fixture.cache;
  try {
    assert.throws(() => refuseWaiting(h.tree, 'alpha', ['a-two'], {}), /refusing to dispatch a-two/);
    refuseWaiting(h.tree, 'alpha', ['a-two'], { no_builder: true });
  } finally {
    if (old === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = old;
  }
});

for (const [where, start] of [['outside git', () => {}], ['before the first commit', (root) => git(root, ['init', '-q', '-b', 'main', '.'])]]) {
  test(`${where} the ledger alone says where a reviewed item stands`, () => {
    const tree = outsideGit.fixture({ git: false });
    start(tree.root);
    const state = fs.readFileSync(path.join(tree.root, '.specs-inferno/state.yaml'), 'utf8');
    const at = (review) => {
      write(tree.root, '.specs-inferno/state.yaml', state.replace(/^ +review: fix\n/m, review));
      const result = run({ root: tree.root, cache: path.join(tree.dir, 'cache') }, ['frontier', 'kappa', '--tree', tree.root]);
      assert.equal(result.code, 0, shown(result));
      return result.out;
    };
    assert.match(at('        review: fix\n'), /^next \S+ .*k-reviewed/m);
    assert.match(at('        review: clean\n'), /^built k-reviewed owes its integrate$/m);
    write(tree.root, '.specs-inferno/intents/kappa/reviews/k-reviewed.yaml', 'written and not recorded');
    assert.match(at(''), /^built k-reviewed owes its review record$/m);
  });
}
