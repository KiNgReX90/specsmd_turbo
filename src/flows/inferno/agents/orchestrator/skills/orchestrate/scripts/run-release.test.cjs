'use strict';

// An item waited for the integrate of the one before it, and so its builder stood still through that
// one's review, mutants, prove and checks. Where those read the commit in a tree beside, the next builder
// goes out at the commit; items still land in the order they depend on each other.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { CONFIG, INTENT_TREE, READY, STATE, git, repo, reviewed, run, worktree, write } = require('./review-fixture.cjs');
const { CARDS, buildsOn, cards } = require('./state-holds-fixture.cjs');

const shown = (result) => result.out + result.err;
const entry = (id, after) => `      - id: ${id}\n        title: "${id}"\n        kind: docs-only\n        complexity: medium\n        status: pending\n        depends_on: [${after}]\n`;
const spec = (id, after, editable, required = 'src/a.ts') => `---\nid: ${id}\ntitle: "${id}"\nintent: alpha\nstatus: pending\ndepends_on: [${after}]\n---\n\n# Work Item: ${id}\n\n` +
  `## Execution Manifest\n\ncontext:\n  required:\n    - path: ${required}\n      reason: why\nownership:\n  editable:\n    - ${editable}\n`;
const read = (tree, rel) => fs.readFileSync(path.join(tree, rel), 'utf8');
const SPEC = (id) => `.specs-inferno/intents/alpha/work-items/${id}.md`;

/**
 * The plan of a-one and a-two after it, with each item of `more` as `{ after, editable, required, builds }`, on a host whose fresh
 * worktree is ready. `beside` holds the ledger entries of other intents.
 */
function plan({ more = {}, config = `${CONFIG}${READY}`, beside = '' } = {}) {
  const ids = Object.keys(more);
  const fixture = repo({
    config, state: `${STATE}${ids.map((id) => entry(id, more[id].after)).join('')}${beside}`,
    files: Object.fromEntries(ids.map((id) => [SPEC(id), `${spec(id, more[id].after, more[id].editable, more[id].required)}${buildsOn(more[id].builds)}`])),
  });
  const tree = worktree(fixture, INTENT_TREE);
  const at = (...args) => run(fixture, [...args, '--tree', tree]);
  const send = (id, ...extra) => at('dispatch-log', 'alpha', '--item', id, '--tier', 'strong', '--agent', 'builder', ...extra);
  const sent = (id, ...extra) => {
    const result = send(id, '--json', ...extra);
    assert.equal(result.code, 0, shown(result));
    return JSON.parse(result.out).dispatch_id;
  };
  /** One build of `id` over `file`: dispatched, accepted, its check and proof, and committed unless told not to. */
  const build = (id, file, body, { grant = null, proof = true, landed = true } = {}) => {
    const dispatch = sent(id);
    if (grant) assert.equal(at('grant', dispatch, '--path', grant).code, 0);
    write(tree, file, body);
    assert.equal(at('accept-dispatch', dispatch, '--changed-paths', JSON.stringify([file])).code, 0);
    if (proof) assert.equal(at('verify-item', id).code, 0);
    if (landed) git(tree, ['commit', '-qam', `${id} built`]);
  };
  const lines = () => at('frontier', 'alpha').out.split('\n');
  const line = (id) => lines().filter((one) => new RegExp(`^(?:ready|waiting|dispatched|built|blocked) ${id}\\b`).test(one)).join('\n');
  return { fixture, tree, at, send, sent, build, lines, line, payload: () => JSON.parse(at('frontier', 'alpha', '--json').out) };
}

test('an item is ready at the commit of the one before it, once that commit is what its proof read, and its builder goes out beside the review', () => {
  const h = plan();
  const refused = (stage) => {
    assert.equal(h.line('a-two'), 'waiting a-two on a-one', stage);
    assert.match(h.send('a-two').err, /\[WAITING\] refusing to dispatch a-two: it waits on a-one, which is neither integrated nor committed with a verify-item proof of what HEAD holds\. Verify and commit a-one, then run frontier\.$/m, stage);
  };
  refused('nobody took it');
  h.build('a-one', 'src/a.ts', 'export const a = 2;\n', { landed: false });
  refused('proved and not committed');
  git(h.tree, ['commit', '-qam', 'a-one built']);
  assert.equal(h.line('a-one'), 'built a-one owes its review record');
  assert.match(h.line('a-two'), /^ready a-two medium docs-only /);
  assert.deepEqual(h.payload().dispatch, ['a-two']);

  h.build('a-one', 'src/a.ts', 'export const a = 3;\n', { proof: false, landed: false });
  refused('edited after its commit');
  git(h.tree, ['commit', '-qam', 'a-one corrected']);
  refused('committed as no proof read it');
  assert.equal(h.at('verify-item', 'a-one').code, 0);
  h.sent('a-two');
  assert.match(h.line('a-two'), /^dispatched a-two: /);
  write(h.tree, 'src/a.ts', 'export const a = 4;\n');
  assert.match(h.line('a-two'), /^dispatched a-two: /, 'an item with a builder stands where it stands while the one before it is corrected');
});

test('a red proof and a ladder that ended at the user release nothing, and neither does a commit on a host whose steps read the tree itself', () => {
  const red = plan();
  red.build('a-one', 'src/a.ts', 'export const a = 2;\n');
  assert.match(red.line('a-two'), /^ready /);
  const state = '.specs-inferno/state.yaml';
  write(red.tree, state, read(red.tree, state).replace('- id: a-one\n', '- id: a-one\n        review: fix\n        review_misses: 9\n'));
  assert.match(red.line('a-one'), /^blocked a-one/);
  assert.equal(red.line('a-two'), 'waiting a-two on a-one');

  const failing = plan();
  write(failing.tree, SPEC('a-one'), read(failing.tree, SPEC('a-one')).replace('ownership:', 'finalize_check: "false"\nownership:'));
  git(failing.tree, ['commit', '-qam', 'a check that fails']);
  failing.build('a-one', 'src/a.ts', 'export const a = 2;\n', { proof: false });
  assert.equal(failing.at('verify-item', 'a-one').code, 2);
  assert.equal(failing.line('a-two'), 'waiting a-two on a-one');

  const inPlace = plan({ config: CONFIG });
  inPlace.build('a-one', 'src/a.ts', 'export const a = 2;\n');
  assert.equal(inPlace.line('a-two'), 'waiting a-two on a-one');
  assert.match(inPlace.send('a-two').err, /it waits on a-one, which is not integrated\. Integrate a-one, then run frontier\.$/m);
});

test('an item that owns a file a correction of one before it may need waits for that integrate, by the spec, by a grant and through another item', () => {
  const h = plan({ more: { 'a-three': { after: 'a-one', editable: 'docs/guides/' }, 'a-four': { after: 'a-two', editable: 'src/a.ts' } } });
  h.build('a-one', 'src/a.ts', 'export const a = 2;\n', { grant: 'docs/guides/cards.md' });
  assert.match(h.line('a-two'), /^ready /);
  assert.equal(h.line('a-three'), 'waiting a-three on a-one (shares docs/guides/cards.md)');
  assert.match(h.send('a-three').err, /\[WAITING\] refusing to dispatch a-three: it waits on a-one \(shares docs\/guides\/cards\.md\), whose correction may need that file\. Integrate a-one, then run frontier\.$/m);
  assert.equal(h.line('a-four'), 'waiting a-four on a-two, a-one (shares src/a.ts)');
  h.build('a-two', 'src/b.ts', 'export const b = 3;\n');
  assert.equal(h.line('a-four'), 'waiting a-four on a-one (shares src/a.ts)', 'the item two before it');
  assert.deepEqual(h.payload().waiting.map(({ id, on }) => [id, on]), [
    ['a-three', [{ id: 'a-one', shares: 'docs/guides/cards.md' }]], ['a-four', [{ id: 'a-one', shares: 'src/a.ts' }]]]);

  reviewed(run, h.fixture, h.tree, ['a-one']);
  const landed = h.at('integrate', '--item', 'a-one');
  assert.equal(landed.code, 0, shown(landed));
  assert.match(h.line('a-three'), /^ready /);
  assert.match(h.line('a-four'), /^ready /);
});

test('a path the plan let an item cite because the one before it makes it has to be there at that one\'s commit', () => {
  const h = plan({ more: { 'a-three': { after: 'a-one', editable: 'src/c.ts', required: 'src/a2.test.ts' } } });
  assert.equal(h.line('a-three'), 'waiting a-three on a-one');
  h.build('a-one', 'src/a.ts', 'export const a = 2;\n');
  assert.match(h.at('frontier', 'alpha').out, /^INVALID a-three: context\.required path does not exist: src\/a2\.test\.ts, and a-one, which owns it, was committed without creating it$/m);
});

test('items land in the order they depend on each other, alone or in one landing', () => {
  const h = plan();
  h.build('a-one', 'src/a.ts', 'export const a = 2;\n');
  h.build('a-two', 'src/b.ts', 'export const b = 3;\n');
  reviewed(run, h.fixture, h.tree, ['a-one', 'a-two']);
  for (const extra of [[], ['--detach']]) {
    const refused = h.at('integrate', '--item', 'a-two', ...extra);
    assert.equal(refused.code, 2, shown(refused));
    assert.match(refused.err, /\[WAITING\] refusing to integrate a-two: it depends on a-one, which is not integrated, and items land in that order\. Run run\.cjs integrate --item a-one --detach .* then integrate a-two$/m);
  }
  const both = h.at('integrate', '--items', 'a-one,a-two');
  assert.equal(both.code, 0, shown(both));
});

test('a correction that changes a file a later item\'s builder was told to read prints it until that builder is sent again', () => {
  // a-three waits on a-one too, and its builder reads another file.
  const h = plan({ more: { 'a-three': { after: 'a-one', editable: 'src/c.ts', required: 'src/b.ts' } } });
  h.build('a-one', 'src/a.ts', 'export const a = 2;\n');
  h.sent('a-three');
  h.build('a-two', 'src/b.ts', 'export const b = 3;\n');
  const deltas = () => h.lines().filter((one) => one.startsWith('delta '));
  assert.deepEqual(deltas(), [], 'the commit its builder started from holds no change since');
  h.build('a-one', 'src/a.ts', 'export const a = 5;\n');
  assert.deepEqual(deltas(), ['delta a-two src/a.ts']);
  assert.deepEqual(h.payload().delta, [{ item: 'a-two', path: 'src/a.ts' }]);

  // A dispatch no builder takes hands nobody the line.
  assert.equal(h.at('dispatch-log', 'alpha', '--item', 'a-two', '--no-builder').code, 0);
  assert.deepEqual(deltas(), ['delta a-two src/a.ts']);
  h.sent('a-two');
  assert.deepEqual(deltas(), []);
});

test('a correction is granted no file of the next item while that one\'s dispatch is open', () => {
  const h = plan();
  h.build('a-one', 'src/a.ts', 'export const a = 2;\n');
  h.sent('a-two');
  const again = h.sent('a-one');
  const refused = h.at('grant', again, '--path', 'src/b.ts');
  assert.notEqual(refused.code, 0, shown(refused));
  assert.match(shown(refused), /a-two/);
});

// --- an item that reads what an item of another intent makes ----------------------------------

/** The plan above with a-three, which reads what `cards` makes, and a-four after it, while `cards` is `status` on the base. */
const across = (options = {}) => plan({
  more: { 'a-three': { after: '', editable: 'src/c.ts', builds: [CARDS] }, 'a-four': { after: 'a-three', editable: 'src/d.ts' } },
  beside: cards('in_progress'), ...options,
});

/** `cards` ships: its piece and its completion reach the base in one commit, and the tree folds the base in. */
function shipCards(h) {
  const state = '.specs-inferno/state.yaml';
  write(h.fixture.root, 'src/cards.ts', 'export const balanceOf = () => 25;\n');
  write(h.fixture.root, state, read(h.fixture.root, state).replace(cards('in_progress'), cards('completed')));
  git(h.fixture.root, ['add', '-A']);
  git(h.fixture.root, ['commit', '-qm', 'cards shipped']);
}

test('an item that reads what another intent makes waits for that intent, the items behind it wait with it, and its siblings are built meanwhile', () => {
  const h = across();
  assert.match(h.line('a-one'), /^ready a-one /);
  assert.equal(h.line('a-three'), 'waiting a-three on intent cards');
  assert.equal(h.line('a-four'), 'waiting a-four on a-three');
  const { waiting, dispatch } = h.payload();
  assert.deepEqual(waiting.find((one) => one.id === 'a-three').on, [{ intent: 'cards', path: 'src/cards.ts' }]);
  assert.deepEqual(dispatch, ['a-one']);
  assert.doesNotMatch(h.lines().join('\n'), /once cards has shipped/, 'the fold is not the next step while an item is ready');

  for (const [id, why] of [['a-three', 'intent cards, which has not shipped'], ['a-four', 'a-three, which is neither integrated']]) {
    const refused = h.send(id);
    assert.equal(refused.code, 2, shown(refused));
    assert.match(refused.err, new RegExp(`\\[WAITING\\] refusing to dispatch ${id}: it waits on ${why}`));
  }
  const chain = h.at('dispatch-log', 'alpha', '--items', 'a-three,a-four', '--tier', 'strong', '--agent', 'builder');
  assert.equal(chain.code, 2, shown(chain));
  assert.match(chain.err, /\[WAITING\] refusing to dispatch a-three: it waits on intent cards, which has not shipped/);

  // The piece alone releases nothing: it may stand half built, on a fold of something else.
  write(h.tree, 'src/cards.ts', 'export const balanceOf = null;\n');
  assert.equal(h.line('a-three'), 'waiting a-three on intent cards');
});

test('with only such items left the frontier prints the fold to run once that intent has shipped, and the fold lets the item go', () => {
  const h = across();
  h.build('a-one', 'src/a.ts', 'export const a = 2;\n');
  h.build('a-two', 'src/b.ts', 'export const b = 3;\n');
  const fold = () => h.lines().filter((one) => one.startsWith('once '));
  assert.deepEqual(fold(), [], 'an item is built and not landed');
  reviewed(run, h.fixture, h.tree, ['a-one', 'a-two']);
  const landed = h.at('integrate', '--items', 'a-one,a-two');
  assert.equal(landed.code, 0, shown(landed));
  const state = '.specs-inferno/state.yaml';
  const whole = read(h.tree, state);
  write(h.tree, state, whole.replace(/\n +integrated_sha: \S+/, ''));
  assert.match(h.lines()[0], /^HELD a-one: /);
  assert.equal(fold().length, 1);
  assert.doesNotMatch(h.lines().join('\n'), /^until then /m, 'the run still owes the proof of a-one');
  write(h.tree, state, whole);
  assert.equal(fold().length, 1, h.lines().join('\n'));
  assert.equal(h.lines().filter((one) => one === 'until then nothing of alpha is left to do: end the run here').length, 1);
  assert.match(fold()[0], /^once cards has shipped, run run\.cjs integrate --detach --tree \S+, then node \S+run\.cjs integrate --wait --tree \S+ to fold the base in$/);

  shipCards(h);
  assert.equal(h.line('a-three'), 'waiting a-three on intent cards', 'the tree holds neither the piece nor the completion yet');
  assert.match(h.send('a-three').err, /\[WAITING\]/);
  const folded = h.at('integrate');
  assert.equal(folded.code, 0, shown(folded));
  assert.match(h.line('a-three'), /^ready a-three /);
  assert.equal(h.line('a-four'), 'waiting a-four on a-three');
  assert.deepEqual(fold(), []);
  h.sent('a-three');
  assert.match(h.line('a-three'), /^dispatched a-three: /);
});

/** `across` with its own two items out of the way, so only a-three and a-four, which wait, are left; `more` and `beside` as in plan. */
function idle(options) {
  const h = across(options);
  const state = '.specs-inferno/state.yaml';
  write(h.tree, state, read(h.tree, state).replace(/(- id: a-(?:one|two)\n[\s\S]*?status: )pending/g, '$1deferred'));
  git(h.tree, ['commit', '-qam', 'its own two items deferred']);
  const steps = () => h.lines().filter((one) => /^(?:once|until then|\S.* shipped: |alpha waits )/.test(one));
  /** The base's ledger after `change`, committed there. */
  const base = (change) => {
    write(h.fixture.root, state, change(read(h.fixture.root, state)));
    git(h.fixture.root, ['commit', '-qam', 'the base moved on']);
  };
  return { ...h, steps, base };
}
const FOLD = 'run run\\.cjs integrate --detach --tree \\S+, then node \\S+run\\.cjs integrate --wait --tree \\S+ to fold the base in';
const END = 'until then nothing of alpha is left to do: end the run here';

test('once the base holds the other intent as shipped, the frontier of a tree without it prints the fold as the next step and ends no run', () => {
  const state = '.specs-inferno/state.yaml';
  const h = idle();
  assert.equal(h.steps()[1], END);
  shipCards(h);
  const [line, ...rest] = h.steps();
  assert.match(line, new RegExp(`^cards shipped: ${FOLD}, then frontier$`));
  assert.deepEqual(h.payload().fold, [line]);
  assert.deepEqual(rest, []);
  assert.equal(h.line('a-three'), 'waiting a-three on intent cards', 'the tree itself lacks the piece until that fold');

  // An item whose ladder ended waits for the user, not for an intent: it adds no fold of its own, and its run is not over.
  const asks = across();
  write(asks.tree, state, read(asks.tree, state).replace('- id: a-one\n', '- id: a-one\n        review: fix\n        review_misses: 9\n'));
  assert.match(asks.line('a-one'), /^blocked a-one/);
  assert.deepEqual(asks.lines().filter((one) => /to fold the base in|end the run here/.test(one)).map((one) => one.split(',')[0]), ['once cards has shipped']);
});

test('of the intents an item waits for the frontier names the ones the base still lacks, and ends the run while no item is let go', () => {
  const PRICES = { intent: 'prices', item: 'price-list', path: 'src/prices.ts' };
  const prices = (status) => cards(status).replace(/cards/g, 'prices').replace(/card-store/g, 'price-list');
  const more = { 'a-three': { after: '', editable: 'src/c.ts', builds: [CARDS, PRICES] }, 'a-four': { after: '', editable: 'src/d.ts', builds: [PRICES] } };
  const h = idle({ more, beside: `${cards('in_progress')}${prices('in_progress')}` });
  h.base((ledger) => ledger.replace(cards('in_progress'), cards('completed')));
  assert.deepEqual(h.steps().map((one) => one.split(', ')[0]), ['once prices has shipped', END]);
  h.base((ledger) => ledger.replace(prices('in_progress'), prices('completed')));
  assert.deepEqual(h.steps().map((one) => one.split(': ')[0]), ['cards and prices shipped', 'prices shipped']);
  h.base((ledger) => ledger.replace(cards('completed'), cards('in_progress')));
  assert.deepEqual(h.steps().map((one) => one.split(/: |, /)[0]), ['once cards has shipped', 'prices shipped'], 'an item is let go, so the run goes on');
});

test('the frontier ends no run on uncommitted work', () => {
  const h = idle();
  write(h.tree, 'src/d.ts', 'export const d = 1;\n');
  assert.deepEqual(h.steps().slice(1), ['until then alpha has only uncommitted work left: src/d.ts. Commit it or restore it, then run frontier again']);
  git(h.tree, ['add', '-A']);
  git(h.tree, ['commit', '-qm', 'committed']);
  assert.deepEqual(h.steps().slice(1), [END]);

  // What lies there may be the work of a builder still out, so nobody commits or restores it under that one.
  const out = plan({ more: { 'a-three': { after: '', editable: 'src/c.ts' } }, beside: cards('in_progress') });
  const state = '.specs-inferno/state.yaml';
  write(out.tree, state, read(out.tree, state).replace(/(- id: a-(?:one|two)\n[\s\S]*?status: )pending/g, '$1deferred'));
  git(out.tree, ['commit', '-qam', 'its own two items deferred']);
  const sent = out.sent('a-three');
  write(out.tree, SPEC('a-three'), `${read(out.tree, SPEC('a-three'))}${buildsOn([CARDS])}`);
  git(out.tree, ['commit', '-qam', 'the piece named']);
  write(out.tree, 'src/c.ts', 'export const c = 1;\n');
  assert.ok(sent);
  assert.ok(out.lines().includes('until then alpha has only uncommitted work left: src/c.ts. Commit it or restore it once no builder runs on a-three, then run frontier again'), out.lines().join('\n'));
});

test('a wait that never ends by the base sends the frontier\'s reader to the planner, and ends no run', () => {
  const words = {
    'cards is superseded, so nobody builds it: have the planner drop ': (ledger) => ledger.replace(cards('in_progress'), cards('superseded')),
    'cards stands in neither the ledger nor the archive of main, so its name is gone there and it never ships: run run.cjs integrate --detach ': (ledger) => ledger.replace(/- id: cards\n/, '- id: card-ledger\n'),
    'alpha -> cards -> alpha wait on each other, so none of them ever ships: have the planner drop ': (ledger) => ledger.replace(cards('in_progress'), cards('in_progress').replace('depends_on_intents: []', 'depends_on_intents: [alpha]')),
  };
  for (const [why, change] of Object.entries(words)) {
    const h = idle();
    write(h.tree, '.specs-inferno/state.yaml', read(h.tree, '.specs-inferno/state.yaml').replace(/(- id: alpha\n[\s\S]*?depends_on_intents: )\[[^\]]*\]/, '$1[cards]'));
    git(h.tree, ['commit', '-qam', 'the edge']);
    h.base(change);
    const [line, ...rest] = h.steps();
    assert.ok(line.startsWith(`alpha waits for what never comes: ${why}`), line);
    assert.match(line, /; then run frontier again$/);
    // The name that makes the piece now stands on the base alone, so the tree takes that in before the planner writes it.
    if (/ is gone there /.test(line)) assert.match(line, new RegExp(`never ships: ${FOLD}, then have the planner name the intent that makes the piece now, or drop the edge to cards `));
    assert.deepEqual(rest, [], why);
  }
});

test('an item whose builder went out before the plan named the piece waits for it like any other, until that builder\'s work is accepted or reviewed', () => {
  const late = (more = {}) => {
    const h = plan({ more: { 'a-three': { after: '', editable: 'src/c.ts' }, ...more }, beside: cards('in_progress') });
    const out = h.sent('a-three');
    write(h.tree, SPEC('a-three'), `${read(h.tree, SPEC('a-three'))}${buildsOn([CARDS])}`);
    git(h.tree, ['commit', '-qam', 'a-three reads what cards makes']);
    return { ...h, out };
  };
  const h = late();
  const waits = `waiting a-three on intent cards; its dispatch ${h.out} is not accepted: take what its builder hands back, and send no other`;
  assert.equal(h.line('a-three'), waits);
  assert.deepEqual(h.payload().dispatched, []);
  for (const items of [['--item', 'a-three'], ['--items', 'a-one,a-three']]) {
    const refused = h.at('dispatch-log', 'alpha', ...items, '--tier', 'strong', '--agent', 'builder');
    assert.equal(refused.code, 2, shown(refused));
    assert.match(refused.err, /\[WAITING\] refusing to dispatch a-three: it waits on intent cards, which has not shipped/);
  }
  const state = '.specs-inferno/state.yaml';
  write(h.tree, state, read(h.tree, state).replace(/(- id: a-(?:one|two)\n[\s\S]*?status: )pending/g, '$1deferred'));
  git(h.tree, ['commit', '-qam', 'its other items deferred']);
  assert.ok(h.lines().includes('until then nothing of alpha is left to do once no builder runs on a-three: end the run here'), h.lines().join('\n'));

  // The builder that was out hands back, and that is taken as ever.
  write(h.tree, 'src/c.ts', 'export const c = 1;\n');
  assert.notEqual(h.at('accept-dispatch', h.out, '--changed-paths', '["src/d.ts"]').code, 0);
  assert.equal(h.line('a-three'), waits);
  const taken = h.at('accept-dispatch', h.out, '--changed-paths', '["src/c.ts"]');
  assert.equal(taken.code, 0, shown(taken));
  assert.match(h.line('a-three'), /^built a-three /);
  h.sent('a-three');
  assert.match(h.line('a-three'), /^dispatched a-three: /, 'a correction of work that was accepted waits for nothing');

  const seen = late();
  write(seen.tree, '.specs-inferno/intents/alpha/reviews/a-three.yaml', 'item: a-three\nverdict: fix\n');
  assert.match(seen.line('a-three'), /^(?:built|dispatched) a-three\b/);
  const recorded = late();
  write(recorded.tree, state, read(recorded.tree, state).replace(/(- id: a-three\n[\s\S]*?status: pending\n)/, '$1        review: fix\n'));
  assert.match(recorded.line('a-three'), /^(?:built|dispatched) a-three\b/);

  // The log still names a dispatch whose records were swept: nothing is left to take back.
  const swept = late();
  const records = path.join(swept.fixture.cache, 'specsmd-inferno', 'app', 'dispatch');
  for (const entry of fs.readdirSync(records, { withFileTypes: true }).filter((one) => one.isDirectory())) fs.rmSync(path.join(records, entry.name), { recursive: true });
  assert.equal(swept.line('a-three'), 'waiting a-three on intent cards');

  // Work accepted for another item of its chain is none of its own.
  const chain = plan({ more: { 'a-three': { after: 'a-one', editable: 'src/c.ts' } }, beside: cards('in_progress') });
  chain.build('a-one', 'src/a.ts', 'export const a = 2;\n');
  const joined = chain.at('dispatch-log', 'alpha', '--items', 'a-one,a-three', '--tier', 'strong', '--agent', 'builder');
  assert.equal(joined.code, 0, shown(joined));
  write(chain.tree, SPEC('a-three'), `${read(chain.tree, SPEC('a-three'))}${buildsOn([CARDS])}`);
  assert.match(chain.line('a-three'), /^waiting a-three on intent cards; its dispatch /);
  assert.match(chain.line('a-one'), /^dispatched a-one: /);

  // The hold is the other intent's alone: a correction of an item before it holds a builder that went out no more than it did.
  const behind = late({ 'a-four': { after: 'a-one', editable: 'src/d.ts' } });
  behind.build('a-one', 'src/a.ts', 'export const a = 2;\n');
  behind.sent('a-four');
  write(behind.tree, 'src/a.ts', 'export const a = 3;\n');
  assert.match(behind.line('a-four'), /^dispatched a-four: /);
});

test('an intent gone to the archive lets the item go, and one put back in the queue holds it', () => {
  /** a-three's line with `beside` in the ledger and the piece in the tree. */
  const line = (beside, archive) => {
    const h = across({ beside });
    write(h.tree, 'src/cards.ts', 'export const balanceOf = () => 25;\n');
    if (archive) write(h.tree, '.specs-inferno/archive/state.yaml', archive);
    return h.line('a-three');
  };
  assert.match(line(cards('completed')), /^ready a-three /);
  for (const status of ['pending', 'blocked']) assert.equal(line(cards(status)), 'waiting a-three on intent cards', status);
  const inArchive = (beside) => line(beside, 'intents:\n  - id: cards\n    status: completed\n');
  assert.match(inArchive(''), /^ready a-three /);
  assert.equal(inArchive(cards('pending')), 'waiting a-three on intent cards', 'an id planned anew is the live one');
});

test('an item waits on each intent it reads, and the fold line names the ones that let an item go together', () => {
  const PRICES = { intent: 'prices', item: 'price-list', path: 'src/prices.ts' };
  const h = plan({
    config: CONFIG,
    more: {
      'a-three': { after: '', editable: 'src/c.ts', builds: [CARDS, { ...CARDS, path: 'src/ledger.ts' }, PRICES] },
      'a-four': { after: '', editable: 'src/d.ts', builds: [PRICES] },
      'a-five': { after: 'a-three', editable: 'src/e.ts', builds: [CARDS] },
      'a-six': { after: '', editable: 'src/f.ts', builds: [PRICES] },
    },
    beside: `${cards()}${cards().replace(/cards/g, 'prices').replace(/card-store/g, 'price-list')}`,
  });
  assert.equal(h.line('a-three'), 'waiting a-three on intent cards, intent prices');
  assert.equal(h.line('a-five'), 'waiting a-five on a-three, intent cards');
  assert.match(h.send('a-three').err, /it waits on intents cards and prices, which have not shipped\. Once they have, run /);
  const state = '.specs-inferno/state.yaml';
  write(h.tree, state, read(h.tree, state).replace(/(- id: a-(?:one|two)\n[\s\S]*?status: )pending/g, '$1deferred'));
  assert.deepEqual(h.lines().filter((one) => one.startsWith('once ')).map((one) => one.split(',')[0]),
    ['once cards and prices have shipped', 'once prices has shipped']);
});

test('a builds_on that names no intent, its own, or one nobody planned is INVALID, and no builder goes out on it', () => {
  /** The INVALID lines of the frontier with `builds` on a-three. */
  const invalid = (builds) => {
    const h = plan({ more: { 'a-three': { after: '', editable: 'src/c.ts', builds } }, beside: cards() });
    const result = h.at('frontier', 'alpha');
    assert.equal(result.code, 2, shown(result));
    assert.match(h.send('a-three').err, /\[WAITING\]/);
    return result.out.trim().split('\n');
  };
  const form = 'give it intent, item, path, and symbol where the base holds the file';
  assert.deepEqual(invalid([{ path: 'src/cards.ts' }]), [`INVALID a-three: builds_on entry 1 names no intent; ${form}`]);
  assert.deepEqual(invalid([CARDS, { ...CARDS, intent: 'alpha' }]), ['INVALID a-three: builds_on names alpha, its own intent; name the item under depends_on, and drop the entry']);
  assert.deepEqual(invalid([{ ...CARDS, intent: 'crads' }]), ['INVALID a-three: builds_on names crads, which neither the ledger nor the archive holds; fix the name, or drop the entry']);
  const flat = plan({ more: { 'a-three': { after: '', editable: 'src/c.ts' } }, beside: cards() });
  write(flat.tree, SPEC('a-three'), `${read(flat.tree, SPEC('a-three'))}builds_on: cards\n`);
  assert.match(flat.at('frontier', 'alpha').out, /^INVALID a-three: builds_on is no list; write it as reads: is, /);
  assert.match(flat.send('a-three').err, /\[WAITING\]/);
});
