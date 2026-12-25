'use strict';

// A check that a sibling's half-made edit turned red reads as the item's own red, and its builder
// gets a correction for work that is not its own. A red stays a red, and names whose work was
// written under it: the open dispatch of another item that owns the path, or a step that runs in the
// tree. The checks below write the tree themselves, as a sibling's builder does beside one.

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { fixture } = require('./run-attribution-fixture.cjs');
const { INTENT_TREE, intentReviewed } = require('./review-fixture.cjs');
const { writeFile } = require('./test-write.cjs');
const lib = require('./run-lib.cjs');
const proofs = require('./run-proofs.cjs');
const { owner } = require('./run-mutate-journal.cjs');
const { aliveLine, besides } = require('./run-moved-by.cjs');
const { readTree } = require('./run-tree-read.cjs');

const HALF = "echo half > a.cjs; exit 1";
const RED = 'exit 1';
const literal = (text) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/** Items a and b on an intent branch of alpha whose integrate and finalize lists are `commands`; `a` has an open dispatch unless told not to. */
function host(t, commands, { open = true } = {}) {
  const f = fixture(t, { a: ['a.cjs'], b: ['b.cjs'] });
  const list = commands.map((command) => `    - ${JSON.stringify(command)}\n`).join('');
  f.git('checkout', '-qb', `inferno-intent/${INTENT_TREE}`);
  f.write('.gitignore', 'ignored/\n');
  f.write('.specs-inferno/config.yaml', `delivery:\n  base_branch: main\nverification:\n  integrate:\n${list}  finalize:\n${list}`);
  f.write('b.cjs', 'module.exports = 2;\n');
  f.git('add', '-A');
  f.git('commit', '-qm', 'the landing');
  const cache = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  t.after(() => {
    if (cache === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = cache;
  });
  return { ...f, dispatch: open ? f.start('--item', 'a') : null, folder: path.join(f.cache, 'specsmd-inferno', 'repo', 'inferno-intent', INTENT_TREE) };
}

const integrate = (f) => f.human('integrate', '--tree', f.root);
const FAILED = (n, m) => `${n} of ${m} integrate command\\(s\\) failed; `;

test('a red under a file another item\'s open dispatch owns names both, and integrate runs again before it is sent; the other failures are sent', (t) => {
  const f = host(t, [HALF, RED]);
  const shown = integrate(f);
  assert.equal(shown.code, 2, shown.out);
  assert.match(shown.out, new RegExp(`^FAIL \\d+s ${literal(HALF)} -> \\S+0\\.log \\(written while it ran: a\\.cjs by dispatch ${f.dispatch} for a\\)$`, 'm'));
  assert.match(shown.out, new RegExp(`^FAIL \\d+s ${literal(RED)} -> \\S+1\\.log$`, 'm'));
  assert.match(shown.out, new RegExp(`^${FAILED(2, 2)}send every other failure above to the builder in one correction, and run integrate again before you send ` +
    `${literal(HALF)}, whose inputs were written while it ran: run\\.cjs integrate --detach --tree ${literal(f.root)}, ` +
    `then node \\S+/run\\.cjs integrate --wait --tree ${literal(f.root)}$`, 'm'));
  f.git('checkout', '--', 'a.cjs');
  const { data } = f.call('integrate', '--tree', f.root);
  assert.deepEqual(data.results.map(({ log, seconds, hash, ...entry }) => entry), [
    { command: HALF, result: 'fail', beside: [{ path: 'a.cjs', by: `dispatch ${f.dispatch} for a` }] }, { command: RED, result: 'fail' },
  ], 'a red carries no moved');
  assert.equal(data.moved, undefined, 'a red to send among them keeps the run red');
});

test('the same edit of a path nobody else owns, or whose dispatch is accepted, is the builder\'s as before', (t) => {
  for (const open of [false, true]) {
    const f = host(t, [HALF], { open });
    if (open) {
      f.write('a.cjs', 'module.exports = 2;\n');
      f.accepted(f.dispatch, ['a.cjs']);
      f.land('a.cjs');
    }
    const shown = integrate(f);
    assert.equal(shown.code, 2, shown.out);
    assert.match(shown.out, new RegExp(`^FAIL \\d+s ${literal(HALF)} -> \\S+0\\.log$`, 'm'));
    assert.match(shown.out, new RegExp(`^${FAILED(1, 1)}send every failure above to the builder in one correction\\.$`, 'm'));
  }
});

test('a dispatch of an item the step lands is no other\'s, and a red over still files asks nobody', (t) => {
  const f = host(t, [RED]);
  assert.deepEqual(besides(f.root, ['a.cjs', 'b.cjs']), [{ path: 'a.cjs', by: `dispatch ${f.dispatch} for a` }]);
  assert.deepEqual(besides(f.root, ['a.cjs'], ['a']), []);
  assert.match(integrate(f).out, /send every failure above to the builder in one correction\./);
});

test('a gate\'s red under another\'s file is in the verdict file all the same, so its rerun takes a cause', (t) => {
  const f = host(t, [HALF]);
  intentReviewed(f.root);
  const first = f.human('gate', '--tree', f.root);
  assert.equal(first.code, 2, first.out);
  assert.match(first.out, new RegExp(`\\(written while it ran: a\\.cjs by dispatch ${f.dispatch} for a\\)$`, 'm'));
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(f.folder, 'gate-verdict.json'), 'utf8')).reds.map((red) => red.command), [HALF]);
  f.git('checkout', '--', 'a.cjs');
  const again = f.human('gate', '--tree', f.root, '--cause', 'the builder of a wrote under it', '--by', 'orchestrator');
  assert.match(again.out, /^rerun of the red .* on unchanged code, cause by orchestrator/m);
});

/** A live process in the tree that reads as the runner's, with the job file `name` of a detached step; stopped with the test. */
function liveJob(t, f, name, fields) {
  const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)', 'run.cjs'], { stdio: 'ignore' });
  t.after(() => child.kill('SIGKILL'));
  fs.mkdirSync(f.folder, { recursive: true });
  writeFile(path.join(f.folder, `${name}.json`), JSON.stringify({ pid: child.pid, started: new Date().toISOString(), tree: f.root, ...fields }));
  return child.pid;
}

test('a green over a file a lane\'s walk left in the tree is moved, and names the path and the lane; a write into an ignored folder moves nothing', (t) => {
  const made = 'touch made.txt';
  const f = host(t, ['mkdir -p ignored; touch ignored/x', made]);
  const pid = liveJob(t, f, 'lane-smoke-job', { lane: 'smoke' });
  const shown = integrate(f);
  assert.equal(shown.code, 2, shown.out);
  assert.match(shown.out, /^PASS \d+s mkdir -p ignored; touch ignored\/x$/m);
  assert.match(shown.out, new RegExp(`^FAIL \\d+s ${made} -> \\S+1\\.log \\(written while it ran: made\\.txt by the smoke lane \\(pid ${pid}, started \\S+\\)\\)$`, 'm'));
  assert.match(shown.out, /^written while the command ran: made\.txt$/m);
  assert.match(shown.out, new RegExp(`^running in the tree then: the smoke lane \\(pid ${pid}, started \\S+\\)$`, 'm'));
  assert.match(shown.out, new RegExp(`^${FAILED(1, 2)}run integrate again before you send ${made}, whose inputs were written while it ran: `, 'm'));
});

test('of a file no dispatch owns, a committed one is a running record\'s, and a new one a lane\'s', (t) => {
  const f = host(t, [RED], { open: false });
  const lane = liveJob(t, f, 'lane-smoke-job', { lane: 'smoke' });
  assert.deepEqual(besides(f.root, ['a.cjs', 'made.txt']).map((entry) => [entry.path, entry.by.split(',')[0]]), [['made.txt', `the smoke lane (pid ${lane}`]]);
  const rec = liveJob(t, f, 'review-item-b-job', { item: 'b' });
  assert.deepEqual(besides(f.root, ['a.cjs', 'made.txt']).map((entry) => [entry.path, entry.by.split(',')[0]]),
    [['a.cjs', `a record of b (pid ${rec}`], ['made.txt', `the smoke lane (pid ${lane}`]]);
});

test('a mutate that holds the tree\'s journal is named as a record is, and this process\'s own is not', (t) => {
  const f = host(t, [RED], { open: false });
  fs.mkdirSync(f.folder, { recursive: true });
  const journal = path.join(f.folder, 'mutate-journal.json');
  writeFile(journal, JSON.stringify({ files: [], ...owner() }));
  assert.deepEqual([besides(f.root, ['a.cjs']), aliveLine(f.root)], [[], null]);
  const stat = fs.readFileSync(`/proc/${process.ppid}/stat`, 'utf8');
  writeFile(journal, JSON.stringify({ files: [], pid: process.ppid, start: stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19] }));
  assert.deepEqual(besides(f.root, ['a.cjs', 'made.txt']), [{ path: 'a.cjs', by: `a mutate (pid ${process.ppid})` }]);
  assert.equal(aliveLine(f.root), `running in the tree then: a mutate (pid ${process.ppid})`);
});

test('a red of a host session\'s check read the copy, so a file another dispatch wrote in the live tree is none of its business', (t) => {
  const f = host(t, [HALF]);
  const config = lib.readConfig(f.root);
  const reading = readTree(f.root, config);
  const shell = (session) => Object.assign((command, cwd, log) => lib.runShell(command, cwd, log), session ? { copyOf: () => ({ before: reading, after: reading }) } : {});
  const ran = (session) => proofs.runCommand(f.root, config, undefined, HALF, path.join(f.folder, 'x.log'), false, shell(session));
  assert.deepEqual([ran(true).result, ran(true).beside], ['fail', undefined]);
  f.git('checkout', '--', 'a.cjs');
  assert.equal(ran(false).beside.length, 1, 'here it read the live tree');
});

test('integrate names no dispatch of the item it lands: that builder\'s red is its own', (t) => {
  const f = host(t, [HALF]);
  f.write('a.cjs', 'module.exports = 2;\n');
  f.accepted(f.dispatch, ['a.cjs']);
  f.land('a.cjs');
  f.write('.specs-inferno/intents/alpha/reviews/a.yaml', 'item: a\nverdict: clean\nfiles: [a.cjs]\n');
  const review = f.human('review', '--item', 'a', '--tree', f.root, '--reviewer', 'rev-1');
  assert.equal(review.code, 0, review.out);
  f.start('--item', 'a');
  const shown = f.human('integrate', '--item', 'a', '--tree', f.root);
  assert.equal(shown.code, 2, shown.out);
  assert.match(shown.out, /send every failure above to the builder in one correction\.$/m);
  assert.doesNotMatch(shown.out, /written while it ran/);
});

test('a red that leaves the tree unreadable is told as a red all the same', (t) => {
  const f = host(t, ['git init -q left; exit 1']);
  const shown = integrate(f);
  assert.equal(shown.code, 2, shown.out);
  assert.match(shown.out, /^FAIL \d+s git init -q left; exit 1 -> \S+0\.log$/m);
  assert.match(shown.out, /send every failure above to the builder in one correction\.$/m);
});
