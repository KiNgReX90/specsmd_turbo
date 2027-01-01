'use strict';

// `page` of the release line reads what `cards` makes on main. Each command asked another ledger whether `cards` had shipped:
// `select` the one `cards` ships on, `claim` and `frontier` the one of `page`, which hears of it when main reaches release.
// So `select` called the intent free, or asked for a recovery, while the run could only wait, and no line said on what.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { CONFIG, git, repo, run, write } = require('./run-fixture.cjs');
const { CARDS, PAGE, buildsOn, cards, holdSpec, intentEntry, ledgerOf } = require('./state-holds-fixture.cjs');

const STATE = '.specs-inferno/state.yaml';
const ARCHIVE = '.specs-inferno/archive/state.yaml';
const ITEMS = { frame: {}, balance: { builds: [CARDS] } };
const shown = (result) => result.out + result.err;
const read = (root, rel) => fs.readFileSync(path.join(root, rel), 'utf8');

/** A host on main whose `page` is based on release, both planned on both; `config` is its config. */
function host(items = ITEMS, { config = CONFIG, base = 'release' } = {}) {
  const fixture = repo({
    config,
    state: ledgerOf([intentEntry('page', { after: ['cards'], base, items }), cards('in_progress')]),
    items: { ...Object.fromEntries(Object.entries(items).map(([id, item]) => [`page/${id}`, holdSpec(id, item)])),
      'cards/card-store': holdSpec('card-store', { intent: 'cards', editable: 'src/cards.ts' }) },
  });
  git(fixture.root, ['push', '-q', 'origin', 'main:refs/heads/release']);
  git(fixture.root, ['fetch', '-q', 'origin']);
  return fixture;
}

/** Change `rel` on origin's release from a clone of its own, and what `also` does there, as another machine lands it. */
function onRelease(fixture, rel, change, also = () => {}) {
  const clone = path.join(fixture.dir, 'other');
  if (!fs.existsSync(clone)) {
    git(fixture.dir, ['clone', '-q', '-b', 'release', fixture.remote, clone]);
    git(clone, ['config', 'user.email', 'other@example.com']);
    git(clone, ['config', 'user.name', 'Other']);
  }
  git(clone, ['pull', '-q']);
  write(clone, rel, change(read(clone, rel)));
  also(clone);
  git(clone, ['commit', '-qam', `another session changed ${rel}`]);
  git(clone, ['push', '-q']);
}

const ship = (ledger) => ledger.replace(cards('in_progress'), cards('completed'));
const onMain = (fixture) => {
  write(fixture.root, STATE, ship(read(fixture.root, STATE)));
  git(fixture.root, ['commit', '-qam', 'cards shipped on main']);
};
const pageLines = (fixture) => run(fixture, ['select']).out.split('\n').filter((line) => /^\S* {1,2}page /.test(line))
  .map((line) => line.trim().replace(/ {2}(?:ledger consistent|DRIFT|check failed).*/, ''));

test('an intent of another base waits until the other intent is on that base, and every line says which base that is', () => {
  const fixture = host();
  onMain(fixture);
  assert.deepEqual(pageLines(fixture), ['page  page  2 items: 2 low  holds balance for cards, to reach release  rules: old']);
  const claim = run(fixture, ['claim', 'page']);
  assert.match(claim.out, /^held balance on intent cards, to reach release$/m, shown(claim));

  const { path: tree, branch } = JSON.parse(run(fixture, ['worktree', 'page', '--json']).out);
  write(tree, STATE, read(tree, STATE).replace(/(- id: frame\n(?:.*\n){3} {8}status: )pending\n/,
    '$1completed\n        integrated_sha: abc1234\n        completed_at: 2026-12-01T00:00:00Z\n        review: clean\n'));
  const then = `@${Math.floor(Date.now() / 1000) - 3 * 3600} +0000`;
  git(tree, ['commit', '-qam', 'frame landed', '--date', then], { GIT_COMMITTER_DATE: then });
  const quiet = () => fs.rmSync(path.join(fixture.cache, 'specsmd-inferno', 'app', branch, 'owner.json'), { force: true });
  quiet();
  assert.deepEqual(pageLines(fixture), ['waiting page  on cards for balance, to reach release']);
  const frontier = () => run(fixture, ['frontier', 'page', '--tree', tree]).out.split('\n').filter((line) => /^(?:once|until|cards) /.test(line)).map((line) => line.replace(/run run.*tree \S+/, 'run it'));
  assert.deepEqual(frontier(), ['once cards has reached release, run it to fold the base in', 'until then nothing of page is left to do: end the run here']);
  assert.match(run(fixture, ['dispatch-log', 'page', '--item', 'balance', '--tier', 'cheap', '--agent', 'builder', '--tree', tree]).err,
    /it waits on intent cards, which has not reached release\. Once it has, run /);

  onRelease(fixture, STATE, ship);
  assert.deepEqual(frontier(), ['cards reached release: run it to fold the base in, then frontier'], 'with no fetch in between');
  quiet();
  assert.deepEqual(pageLines(fixture), ['recover page  cards reached release: a fold of the base lets balance go']);
});

test('a whole intent that waits for another base is blocked by the ledger claim reads, and both name that base', () => {
  const fixture = host({ balance: { builds: [CARDS] } });
  onMain(fixture);
  assert.deepEqual(pageLines(fixture), ['blocked page  waiting on cards (1 of 1 items open) for src/cards.ts, to reach release']);
  assert.match(run(fixture, ['claim', 'page']).err, /\[DEPENDS_UNMET\] refusing to claim page: prerequisite intent\(s\) not completed on release: cards\. Build those first, and bring them into release\./);

  // Shipped and archived there, and still open in the primary's ledger.
  onRelease(fixture, STATE, (ledger) => ledger.replace(cards('in_progress'), ''));
  onRelease(fixture, ARCHIVE, (archive) => `${archive}${cards('completed')}`);
  assert.deepEqual(pageLines(fixture), ['page  page  1 items: 1 low  rules: old']);
});

test('select reads the specs claim reads, those of the intent\'s base', () => {
  const fixture = host({ frame: {}, balance: {} });
  assert.deepEqual(pageLines(fixture), ['blocked page  waiting on cards, to reach release']);
  onRelease(fixture, `${PAGE}/balance.md`, (spec) => `${spec}${buildsOn([CARDS])}`);
  assert.deepEqual(pageLines(fixture), ['page  page  2 items: 2 low  holds balance for cards, to reach release  rules: old']);
  assert.match(run(fixture, ['claim', 'page']).out, /^held balance on intent cards/m);
  const again = host({ frame: {}, balance: {} });
  onRelease(again, `${PAGE}/balance.md`, (spec) => `${spec}${buildsOn([CARDS])}`);
  onRelease(again, `${PAGE}/frame.md`, (spec) => spec.replace('- src/frame.ts', '- ""'));
  assert.deepEqual(pageLines(again), ['blocked page  waiting on cards (1 of 1 items open) for src/cards.ts, to reach release'], 'a spec nobody can read there');
});

test('the base the config names goes without a name, and an intent its base does not know yet is read where it was planned', () => {
  const pinned = host({ balance: { builds: [CARDS] } }, { config: CONFIG.replace('base_branch: main', 'base_branch: release'), base: null });
  onMain(pinned);
  assert.deepEqual(pageLines(pinned), ['blocked page  waiting on cards (1 of 1 items open) for src/cards.ts']);
  assert.match(run(pinned, ['claim', 'page']).err, /not completed: cards\. Build those first\.$/m);

  for (const [when, before] of Object.entries({
    'its ledger holds another plan': (clone) => write(clone, STATE, ledgerOf([intentEntry('older', { items: { 'old-item': {} } })])),
    'it holds no ledger': (clone) => git(clone, ['rm', '-rq', '.specs-inferno']),
  })) {
    const fixture = host();
    onRelease(fixture, 'docs/b.md', () => 'older\n', before);
    assert.deepEqual(pageLines(fixture), ['page  page  2 items: 2 low  holds balance for cards, to reach release  rules: old'], when);
  }
  const bare = host();
  onRelease(bare, 'docs/b.md', () => 'no archive yet\n', (clone) => git(clone, ['rm', '-rq', ARCHIVE]));
  write(bare.root, ARCHIVE, `intents:\n${cards('completed')}`);
  assert.deepEqual(pageLines(bare), ['page  page  2 items: 2 low  holds balance for cards, to reach release  rules: old'], 'the archive of the primary is no archive of release');
});

test('select fetches another base once and reads its specs in one call, whatever stands on it', () => {
  const fixture = repo({
    state: ledgerOf([...['page', 'menu'].map((id) => intentEntry(id, { after: ['cards'], base: 'release', items: { [`${id}-one`]: {}, [`${id}-two`]: { builds: [CARDS] } } })), cards('in_progress')]),
    items: Object.fromEntries(['page', 'menu'].flatMap((intent) => [[`${intent}/${intent}-one`, holdSpec(`${intent}-one`, { intent })], [`${intent}/${intent}-two`, holdSpec(`${intent}-two`, { intent, builds: [CARDS] })]])),
  });
  git(fixture.root, ['push', '-q', 'origin', 'main:refs/heads/release']);
  const trace = path.join(fixture.dir, 'trace');
  const listed = run(fixture, ['select'], { env: { GIT_TRACE: trace } });
  assert.equal(listed.out.match(/holds \S+-two for cards, to reach release/g).length, 2, shown(listed));
  const calls = (name) => fs.readFileSync(trace, 'utf8').split('\n').filter((line) => line.includes(`built-in: git ${name}`)).length;
  assert.deepEqual([calls('fetch --quiet origin release'), calls('cat-file --batch')], [1, 1]);
});
