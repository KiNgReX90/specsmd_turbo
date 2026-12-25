'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const { INTENT_TREE, STATE, repo, run, worktree } = require('./review-fixture.cjs');
const { repoMark } = require('./run-state-dir.cjs');
const { writeFile } = require('./test-write.cjs');

// The cache folder is named by the primary checkout's folder name alone, so two checkouts called alike
// share it, and an intent named alike in both had one dispatch log: a builder of the one read as a
// builder of the other. A line names its repository, and a reader skips another one's.

const shown = (result) => result.out + result.err;
const FREE = { state: STATE.replace('        depends_on: [a-one]', '        depends_on: []') };
const logOf = (fixture) => path.join(fixture.cache, 'specsmd-inferno', path.basename(fixture.root), 'dispatch', 'alpha.log');
const lines = (fixture) => fs.readFileSync(logOf(fixture), 'utf8').trim().split('\n').map((line) => line.split('\t'));

/** An intent tree of its own repository; `beside` is one whose cache it shares, checked out under the same folder name. */
function checkout(beside, options = {}) {
  const fixture = repo({ ...FREE, ...options });
  if (beside) {
    assert.equal(path.basename(fixture.root), path.basename(beside.fixture.root));
    fixture.cache = beside.fixture.cache;
  }
  const tree = worktree(fixture, INTENT_TREE);
  const at = (...args) => run(fixture, [...args, '--tree', tree]);
  const sent = (item, ...extra) => {
    const result = at('dispatch-log', 'alpha', '--item', item, '--tier', 'strong', '--agent', 'builder', '--json', ...extra);
    assert.equal(result.code, 0, shown(result));
    return JSON.parse(result.out);
  };
  const defer = (item) => {
    const result = spawnSync(process.execPath, [path.join(__dirname, 'state-transition.cjs'), 'defer-item', '--intent', 'alpha', '--item', item, '--reason', 'later'], {
      cwd: tree, encoding: 'utf8', env: { ...process.env, XDG_CACHE_HOME: fixture.cache },
    });
    return { code: result.status, out: result.stdout, err: result.stderr };
  };
  return { fixture, tree, at, sent, defer };
}

test('a line ends on the mark of its repository, one for the primary checkout, its worktrees and a path through a symlink', () => {
  const h = checkout();
  const mark = `repo=${repoMark(h.fixture.root)}`;
  assert.match(mark, /^repo=[0-9a-f]{12}$/);
  const { line } = h.sent('a-one', '--why', 'a red beside it');
  assert.deepEqual(line.split('\t').slice(7), ['why=a red beside it', mark]);
  const asked = run(h.fixture, ['dispatch-log', 'alpha', '--item', 'a-two', '--tier', 'oracle']);
  assert.equal(asked.code, 0, shown(asked));
  const link = path.join(path.dirname(h.fixture.root), 'link');
  fs.symlinkSync(h.fixture.root, link);
  assert.equal(repoMark(link), repoMark(h.tree));
  assert.deepEqual(lines(h.fixture).map((fields) => fields.pop()), [mark, mark]);
  assert.notEqual(repoMark(checkout().tree), repoMark(h.tree));
});

test('a builder and an oracle ask of another repository that shares the log say nothing of this one', () => {
  const one = checkout();
  const two = checkout(one);
  const { dispatch_id: id } = one.sent('a-one');
  const ask = (h) => h.at('dispatch-log', 'alpha', '--item', 'a-one', '--tier', 'oracle');
  assert.equal(ask(one).code, 0);

  assert.match(one.at('frontier', 'alpha').out, new RegExp(`^dispatched a-one: its dispatch ${id} is not accepted`, 'm'));
  const frontier = two.at('frontier', 'alpha');
  assert.equal(frontier.code, 0, shown(frontier));
  assert.match(frontier.out, /^ready a-one /m);
  assert.match(two.at('verify-item', 'a-one').err, /no dispatch recorded/, 'nothing of its own was ever logged');
  const again = ask(one);
  assert.equal(again.code, 2, shown(again));
  assert.match(again.err, /the oracle was asked about a-one already/);
  const first = ask(two);
  assert.equal(first.code, 0, shown(first));
  assert.match(first.out, /^oracle first ask: /m);
  assert.match(one.defer('a-one').err, new RegExp(`a builder was dispatched on it \\(dispatch ${id}\\)`));
  const deferred = two.defer('a-one');
  assert.equal(deferred.code, 0, shown(deferred));
  assert.equal(new Set(lines(one.fixture).map((fields) => fields.pop())).size, 2, 'one log, two repositories');
});

test('the paths an item reads are still checked when only another repository dispatched it', () => {
  const reads = { editable: ['src/b.ts'] };
  const one = checkout(undefined, reads);
  const two = checkout(one, reads);
  one.sent('a-one');
  for (const h of [one, two]) fs.rmSync(path.join(h.tree, 'src/a.ts'));
  assert.doesNotMatch(one.at('frontier', 'alpha').out, /^INVALID a-one\b/m);
  assert.match(two.at('frontier', 'alpha').out, /^INVALID a-one\b.*src\/a\.ts/m);
});

test('a line that names no repository, as the runner before the mark wrote it, counts', () => {
  const h = checkout();
  const line = (...fields) => `${['2026-08-01T00:00:00.000Z', 'alpha', ...fields].join('\t')}\n`;
  fs.mkdirSync(path.dirname(logOf(h.fixture)), { recursive: true });
  writeFile(logOf(h.fixture), `${line('a-one', 'strong', 'builder', '', 'd-1')}${line('a-two', 'strong', 'builder', '')}${line('a-two', 'oracle', 'oracle', '', 'd-2', 'new=repo=x')}`);
  assert.match(h.at('frontier', 'alpha').out, /^dispatched a-one: its dispatch d-1 /m);
  assert.match(h.at('frontier', 'alpha').out, /^dispatched a-two: its dispatch 2026-08-01T00:00:00\.000Z /m);
  assert.match(h.at('dispatch-log', 'alpha', '--item', 'a-two', '--tier', 'oracle').err, /was asked about a-two already, .*--again d-2/);
});

// The next reader that joins the path itself would read every repository's lines again.
test('run-dispatch-log.cjs alone names a dispatch log', () => {
  const NAMES = /['"`]dispatch['"`]\s*,\s*`\$\{[^}]*\}\.log`|dispatch\/\$\{[^}]*\}\.log/;
  assert.match("path.join(cache, 'dispatch', `${intent}.log`)", NAMES);
  const named = fs.readdirSync(__dirname).filter((file) => file.endsWith('.cjs') && !file.endsWith('.test.cjs') && !file.endsWith('-fixture.cjs'))
    .filter((file) => NAMES.test(fs.readFileSync(path.join(__dirname, file), 'utf8')));
  assert.deepEqual(named, ['run-dispatch-log.cjs']);
});
