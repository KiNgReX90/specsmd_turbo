'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const { reviewBefore } = require('./review-fixture.cjs');
const { branchFile, commit, git, host, run, started, step, until, write } = require('./run-check-groups-fixture.cjs');

// A gate folds the base before it checks. Beside a running integrate that put the base's commits under
// the integrate's checks: they read half of one tree and half of the other, and each ended red on
// "verification inputs changed while the command ran", the whole suite lost. So a fold that would move
// the tree waits for the steps whose checks read it, and one that moves nothing goes on.

const HOLD = step('one', 'hold');
const LEDGER = 'project:\n  name: demo\nintents:\n  - id: demo\n    title: "Demo"\n    status: in_progress\n    base_branch: main\n    depends_on_intents: []\n' +
  '    work_items:\n      - id: gift-card\n        title: "Gift card"\n        kind: behavior\n        complexity: low\n        status: completed\n        depends_on: []\n';
const shown = (result) => result.out + result.err;

/** A host whose one item has landed and is reviewed, with an integrate check that holds and a finalize command that does not. */
function landed(t) {
  const f = host(t, { integrate: [HOLD], finalize: [step('two')] });
  write(f.tree, '.specs-inferno/state.yaml', LEDGER);
  commit(f.tree, 'the ledger');
  reviewBefore(['gate'], f.tree);
  return f;
}

/** A commit on main that the branch lacks, made in a tree of its own; with `origin` only the remote holds it. */
function baseMoves(f, origin = false) {
  const base = path.join(f.dir, 'base');
  git(f.tree, 'worktree', 'add', '-q', ...(origin ? ['-b', 'elsewhere'] : []), base, 'main');
  write(base, 'docs/base.txt', 'the base moved\n');
  commit(base, 'the base moved');
  if (!origin) return;
  git(f.dir, 'clone', '-q', '--bare', f.tree, 'origin.git');
  git(path.join(f.dir, 'origin.git'), 'branch', '-qf', 'main', 'elsewhere');
  git(f.tree, 'remote', 'add', 'origin', path.join(f.dir, 'origin.git'));
}

/** Start the integrate of the tree as a job, and wait until its check runs; returns the job. */
async function integrating(f) {
  const result = run(f, 'integrate', '--detach', '--json', '--tree', f.tree);
  assert.equal(result.code, 0, shown(result));
  assert.ok(await until(() => started(f).includes('one')));
  return JSON.parse(result.out);
}

/** Let the integrate's check end, and return what its wait answers. */
function ended(f) {
  fs.appendFileSync(path.join(f.dir, 'go'), '');
  return run(f, 'integrate', '--wait', '--minutes', '2', '--tree', f.tree);
}

const head = (f) => git(f.tree, 'rev-parse', 'HEAD');

for (const [args, origin] of [[['gate', '--detach']], [['gate', '--detach', '--early'], true], [['gate']], [['review', '--fold']]]) {
  test(`${args.join(' ')} beside a running integrate puts no base that moved${origin ? ' on origin' : ''} under its checks, and folds it once they ended`, async (t) => {
    const f = landed(t);
    const job = await integrating(f);
    baseMoves(f, origin);
    const before = head(f);
    const refused = run(f, ...args, '--tree', f.tree);
    const after = head(f);
    const integrated = ended(f);
    assert.equal(integrated.code, 0, `the integrate ends on what its checks found\n${shown(integrated)}\n${shown(refused)}`);
    assert.equal(after, before);
    assert.equal(refused.code, 2, shown(refused));
    assert.match(refused.err, new RegExp(`^ERROR \\[TREE_BUSY\\] main moved, and an integrate \\(pid ${job.pid}, started \\S+\\) reads this tree now, ` +
      `so nothing was folded under it: wait for it with node \\S+run\\.cjs integrate --wait --tree ${f.tree}, then run this again$`, 'm'));
    assert.match(shown(run(f, ...args, '--tree', f.tree)), /folded main into /);
    // The others owe a review of what the fold brought first.
    if (args.includes('--early')) assert.equal(run(f, 'gate', '--wait', '--minutes', '2', '--tree', f.tree).code, 0);
  });
}

test('a gate whose base has not moved runs beside an integrate, which ends green', async (t) => {
  const f = landed(t);
  await integrating(f);
  const gate = run(f, 'gate', '--detach', '--tree', f.tree);
  assert.equal(gate.code, 0, shown(gate));
  const waited = run(f, 'gate', '--wait', '--minutes', '2', '--tree', f.tree);
  assert.equal(waited.code, 0, shown(waited));
  const integrated = ended(f);
  assert.equal(integrated.code, 0, shown(integrated));
});

test('an integrate that has only just started holds the fold off before it marks the tree, and a mutate is told its wait too', async (t) => {
  const f = landed(t);
  const job = await integrating(f);
  baseMoves(f);
  const mutate = run(f, 'mutate', '--tree', f.tree, '--file', 'src/a.txt', '--line', '1', '--replace', 'three', '--test', 'true');
  assert.match(mutate.err, new RegExp(`TREE_BUSY\\] an integrate \\(pid ${job.pid}, .*: wait for it with node \\S+run\\.cjs integrate --wait --tree ${f.tree}, then run this again$`, 'm'));
  // The mark stands from the end of its own fold; its job file from its start.
  fs.rmSync(branchFile(f, `integrate-run-${job.pid}.json`));
  const refused = run(f, 'gate', '--detach', '--tree', f.tree);
  assert.match(refused.err, /^ERROR \[TREE_BUSY\] main moved, and an integrate \(pid /m, shown(refused));
  assert.equal(ended(f).code, 0);
});

test('a running verify-item holds a gate\'s fold off as an integrate does, and never the fold of an integrate', async (t) => {
  const f = landed(t);
  fs.appendFileSync(path.join(f.dir, 'go'), '');
  const marked = `const busy = require(${JSON.stringify(path.join(__dirname, 'run-busy.cjs'))});` +
    `busy.begin(${JSON.stringify(f.tree)}, 'verify-item', { items: ['gift-card'] }); console.log('marked'); process.stdin.resume();`;
  const child = spawn(process.execPath, ['-e', marked], { cwd: f.tree, env: { ...process.env, XDG_CACHE_HOME: f.cache }, stdio: ['pipe', 'pipe', 'inherit'] });
  const gone = new Promise((resolve) => child.on('exit', resolve));
  t.after(() => child.stdin.end());
  await new Promise((resolve) => child.stdout.once('data', resolve));
  baseMoves(f);
  const refused = run(f, 'gate', '--detach', '--tree', f.tree);
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, new RegExp(`TREE_BUSY\\] main moved, and a verify-item of gift-card \\(pid ${child.pid}, .*: wait until that process has ended, then run this again$`, 'm'));
  // Siblings land beside a builder's own check by design, or a base that moves would put them all in one row.
  const integrated = run(f, 'integrate', '--tree', f.tree);
  assert.equal(integrated.code, 0, shown(integrated));
  assert.match(integrated.out, /^folded main into /m);
  child.stdin.end();
  await gone;
});
