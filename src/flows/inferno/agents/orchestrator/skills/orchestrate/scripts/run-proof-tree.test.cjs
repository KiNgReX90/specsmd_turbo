'use strict';

// Integrate proved the intent tree as it stood. A file the next builder had not committed yet refused it, and
// an edit that builder made while a check ran voided the check, so no item could start before the one before it
// had landed. Its checks run on the commit now, in a tree beside, and what they prove is what lands.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { spawn } = require('node:child_process');

const { CONFIG, INTENT_TREE, READY, STATE, git, repo, reviewed, run, worktree, write } = require('./review-fixture.cjs');
const { writeFile } = require('./test-write.cjs');
const jobs = require('./run-jobs.cjs');

const RUN = path.join(__dirname, 'run.cjs');
/** Two items that wait on nothing. */
const ITEMS = STATE.replace('depends_on: [a-one]', 'depends_on: []');
/** A check of the whole tree that writes down where it ran and the draft it saw there. */
const SEEN = 'echo "$(pwd) $(cat src/b.ts docs/draft.md 2>/dev/null | tr "\\n" " ")" >> ../seen';
/** The same check, held until the test lets it go or its fixture is gone. */
const HOLD = 'touch ../held; until [ -f ../go ] || [ ! -d ../app ] || [ $((n+=1)) -gt 600 ]; do sleep 0.05; done; echo "$(pwd)" >> ../seen';
const checks = (...commands) => CONFIG.replace('    - echo integrate ran\n', commands.map((command) => `    - ${JSON.stringify(command)}\n`).join(''));
const checking = (...commands) => `${checks(...commands)}${READY}`;

const shown = (result) => result.out + result.err;
/** The line a wait opens with when its run was of another commit. */
const OLDER = /^this run read \w+, and HEAD is \w+ now, with other code/m;
const quoted = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function until(done) {
  for (let i = 0; i < 400 && !done(); i += 1) jobs.sleepSync(25);
  assert.ok(done());
}

/** An intent's own worktree with a-one committed and reviewed clean; `config` is the host's, `files` what its base holds. */
function host(t, config = checking(SEEN), { state = ITEMS, files, review = true } = {}) {
  const fixture = repo({ config, state, files });
  const tree = worktree(fixture, INTENT_TREE);
  const beside = (name) => path.join(path.dirname(fixture.root), name);
  const pids = [];
  t.after(() => {
    writeFile(beside('go'), '');
    until(() => !pids.some((pid) => jobs.alive({ pid })));
  });
  const lines = (name) => (fs.existsSync(beside(name)) ? fs.readFileSync(beside(name), 'utf8').trim().split('\n') : []);
  const at = (...args) => run(fixture, [...args, '--tree', tree]);
  const commit = (rel, body) => {
    write(tree, rel, body);
    git(tree, ['add', '--', rel]);
    git(tree, ['commit', '-qm', `change ${rel}`, '--', rel]);
  };
  const landed = (id) => new RegExp(`id: ${id}\\n(?: {8}.*\\n)*? {8}integrated_sha: (\\w+)`).exec(fs.readFileSync(path.join(tree, '.specs-inferno/state.yaml'), 'utf8'));
  /** Start an integrate as a job and wait until its held check runs. */
  const start = (...args) => {
    const started = at('integrate', ...args, '--detach', '--json');
    assert.equal(started.code, 0, shown(started));
    const job = JSON.parse(started.out);
    pids.push(job.pid);
    until(() => fs.existsSync(beside('held')));
    return job;
  };
  const finish = (...args) => {
    writeFile(beside('go'), '');
    return at('integrate', '--wait', '--minutes', '2', ...args);
  };
  commit('src/a.ts', 'export const a = 4;\n');
  if (review) reviewed(run, fixture, tree, ['a-one']);
  return { fixture, tree, proof: `${fs.realpathSync(tree)}.proof`, beside, lines, at, commit, landed, start, finish, pids, head: () => git(tree, ['rev-parse', 'HEAD']) };
}

test('an item lands beside a next builder\'s uncommitted file in its checks\' scope: they run on the commit, in the tree beside, and a landing on the same commit runs none again', (t) => {
  const h = host(t);
  write(h.tree, 'src/b.ts', 'export const b = 0; // half made\n');
  write(h.tree, 'docs/draft.md', 'a draft\n');
  const head = h.head();

  const checked = h.at('integrate');
  assert.equal(checked.code, 0, shown(checked));
  assert.match(checked.out, new RegExp(`^made ${quoted(h.proof)}: from now on what proves a commit of this tree runs there, beside any edit here; worktree\\.bootstrap is empty, so nothing is installed there$`, 'm'));
  assert.deepEqual(h.lines('seen'), [`${h.proof} export const b = 2;`], 'neither edit is in what the check read');

  const landed = h.at('integrate', '--item', 'a-one');
  assert.equal(landed.code, 0, shown(landed));
  assert.match(landed.out, /^GREEN \d+s echo /m);
  assert.doesNotMatch(landed.out, /^made /m, 'said once');
  assert.equal(h.lines('seen').length, 1);
  assert.deepEqual(fs.readdirSync(h.fixture.cache, { recursive: true }).filter((name) => /-run-\d+\.json/.test(name)), [], 'no step says it still works there');
  assert.ok(head.startsWith(h.landed('a-one')[1]));
  assert.deepEqual(git(h.tree, ['status', '--porcelain']).split('\n').sort(), ['?? docs/draft.md', 'M src/b.ts']);
});

test('an edit and a commit made here while a check runs leave its green and the landing what they were', (t) => {
  const h = host(t, checking(HOLD));
  const head = h.head();
  h.start('--item', 'a-one');
  write(h.tree, 'docs/draft.md', 'a draft\n');
  h.commit('src/b.ts', 'export const b = 3;\n');
  assert.notEqual(h.head(), head);

  const ended = h.finish('--item', 'a-one');
  assert.equal(ended.code, 0, shown(ended));
  assert.match(ended.out, /^PASS \d+s touch /m);
  assert.doesNotMatch(ended.out, OLDER, 'the next item\'s commit is no reason to land this one again');
  assert.ok(head.startsWith(h.landed('a-one')[1]), 'the item is integrated at the commit its checks ran on, not at the one beside it');
});

test('a red whose checks ran beside the next item\'s commit is of the code HEAD holds, until a commit comes after it', (t) => {
  const h = host(t, checking(`${HOLD}; grep -q "a = 9" src/a.ts`));
  const job = h.start('--item', 'a-one');
  h.commit('src/b.ts', 'export const b = 3;\n');
  const red = h.finish('--item', 'a-one');
  assert.equal(red.code, 2, shown(red));
  assert.doesNotMatch(red.out, OLDER);
  const wait = () => h.at('integrate', '--item', 'a-one', '--wait').out;
  const result = fs.readFileSync(job.result, 'utf8');
  h.commit('src/b.ts', 'export const b = 5;\n');
  assert.match(wait(), OLDER);
  git(h.tree, ['reset', '-q', '--hard', 'HEAD~1']);
  assert.doesNotMatch(wait(), OLDER);
  // A result written before the runner kept its end counts from the commit it read.
  writeFile(job.result, JSON.stringify({ ...JSON.parse(result), end: undefined }));
  assert.match(wait(), OLDER);
});

test('a run that lands no item says when a commit came beside it', (t) => {
  const h = host(t, checking(HOLD));
  h.start();
  h.commit('src/b.ts', 'export const b = 3;\n');
  const ended = h.finish();
  assert.equal(ended.code, 0, shown(ended));
  assert.match(ended.out, OLDER);
});

test('what the item lands on is asked again once its checks end: an edit of its own file, a commit that changed it, a branch that dropped the commit and a merge left open stop the landing', (t) => {
  const conflict = (h) => {
    write(h.fixture.root, 'src/a.ts', 'export const a = 9;\n');
    git(h.fixture.root, ['commit', '-qam', 'the base moved']);
    assert.throws(() => git(h.tree, ['merge', '-q', git(h.fixture.root, ['rev-parse', '--abbrev-ref', 'HEAD'])]));
  };
  const cases = [
    // The next item's commit beside it says nothing of this refusal.
    [(h) => { write(h.tree, 'src/a.ts', 'export const a = 5;\n'); h.commit('src/b.ts', 'export const b = 3;\n'); }, 2, /DIRTY\].*this landing owns or commits: src\/a\.ts/],
    [(h) => h.commit('src/a.ts', 'export const a = 5;\n'), 3, /ITEM_REVIEW_OWED\] this run read \w+, and HEAD is \w+ now, .*\nitem review owed, nothing integrated: /],
    [(h) => git(h.tree, ['commit', '-q', '--amend', '-m', 'another commit']), 2, /the code changed while integrate ran/],
    [conflict, 2, /TREE_BUSY\] the fold of \w+ is open in this tree, unmerged in src\/a\.ts, so nothing was completed, and each check that passed keeps its proof: /],
  ];
  for (const [act, code, said] of cases) {
    const h = host(t, checking(HOLD));
    h.start('--item', 'a-one');
    act(h);
    const ended = h.finish('--item', 'a-one');
    assert.equal(ended.code, code, shown(ended));
    assert.match(shown(ended), said);
    assert.equal(h.landed('a-one'), null);
  }
});

test('a config git ignores goes along, and its green in the tree beside is the one the landing reads', (t) => {
  const h = host(t, `${CONFIG}${READY}`, { files: { '.gitignore': '.cache/\n' } });
  write(h.tree, '.cache/host.yaml', checking(SEEN));
  const checked = h.at('integrate', '--config', '.cache/host.yaml');
  assert.equal(checked.code, 0, shown(checked));
  const landed = h.at('integrate', '--item', 'a-one', '--config', '.cache/host.yaml');
  assert.equal(landed.code, 0, shown(landed));
  assert.match(landed.out, /^GREEN /m);
  assert.deepEqual(h.lines('seen').map((line) => line.split(' ')[0]), [h.proof]);
});

test('the checks are the ones the commit names: a config a builder is changing here decides nothing', (t) => {
  const h = host(t);
  write(h.tree, '.specs-inferno/config.yaml', checking('exit 9'));
  const checked = h.at('integrate');
  assert.equal(checked.code, 0, shown(checked));
  assert.equal(h.lines('seen').length, 1);
});

test('a command that spells this tree\'s path is refused at the call, before any command runs', (t) => {
  const h = host(t);
  h.commit('.specs-inferno/config.yaml', checking(SEEN, `cd ${h.tree} && ls`));
  for (const args of [[], ['--detach']]) {
    const refused = h.at('integrate', ...args);
    assert.equal(refused.code, 2, shown(refused));
    assert.ok(refused.err.includes(`ERROR [TREE_PATH] this step runs in ${h.proof}, and "cd ${h.tree} && ls" names ${h.tree} by its path`), refused.err);
  }
  assert.deepEqual(h.lines('seen'), []);
});

test('an untracked file an earlier run left beside is in no later proof, and a tracked one a check changed there is refused by name', (t) => {
  const h = host(t);
  assert.equal(h.at('integrate').code, 0);
  write(h.proof, 'src/left.ts', 'left by a check\n');
  const again = h.at('integrate');
  assert.equal(again.code, 0, shown(again));
  assert.match(again.out, /^GREEN /m);
  assert.ok(!fs.existsSync(path.join(h.proof, 'src/left.ts')));

  write(h.proof, 'src/b.ts', 'a check wrote here\n');
  const refused = h.at('integrate');
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, /SIDE_CHANGED\].* changed src\/b\.ts there/);
});

const installing = (command, ...list) => `${checks(...list)}worktree:\n  bootstrap:\n    - ${command}\n`;

test('the bootstrap runs in the tree beside before its first check, once, and the wait says so while it runs', (t) => {
  const h = host(t, installing('echo install >> ../seen; touch ../held; until [ -f ../go ] || [ ! -d ../app ] || [ $((n+=1)) -gt 600 ]; do sleep 0.05; done', SEEN));
  const started = h.start();
  const waiting = h.at('integrate', '--wait', '--minutes', '0');
  assert.equal(waiting.code, 4, shown(waiting));
  assert.match(waiting.out, new RegExp(`^worktree\\.bootstrap runs in ${quoted(h.proof)} since \\S+Z: echo install .* -> \\S+\\.log$`, 'm'));
  const ended = h.finish();
  assert.equal(ended.code, 0, shown(ended));
  assert.deepEqual(h.lines('seen').map((line) => line.split(' ')[0]), ['install', h.proof]);
  assert.match(fs.readFileSync(started.log, 'utf8'), /^worktree\.bootstrap runs in /);

  h.commit('src/b.ts', 'export const b = 3;\n');
  assert.equal(h.at('integrate').code, 0);
  assert.deepEqual(h.lines('seen').map((line) => line.split(' ')[0]), ['install', h.proof, h.proof]);
});

test('a landing whose every check is green already installs nothing, and a bootstrap that fails checks nothing', (t) => {
  const h = host(t);
  assert.equal(h.at('integrate').code, 0);
  fs.rmSync(h.proof, { recursive: true });
  h.commit('.specs-inferno/config.yaml', installing('exit 7', SEEN));
  const landed = h.at('integrate', '--item', 'a-one');
  assert.equal(landed.code, 0, shown(landed));
  assert.match(landed.out, /; worktree\.bootstrap installs it before the first check$/m);

  h.commit('src/b.ts', 'export const b = 3;\n');
  const failed = h.at('integrate');
  assert.equal(failed.code, 2, shown(failed));
  assert.match(failed.err, new RegExp(`BOOTSTRAP_FAILED\\] worktree\\.bootstrap failed in ${quoted(h.proof)} -> \\S+\\.log`));
  assert.equal(h.lines('seen').length, 1);
});

test('a second integrate waits for the one that works beside, and one that was killed there leaves its mark and its session to nobody', async (t) => {
  const session = "  session:\n    match: '^env '\n    open: echo open >> ../sessions\n    run: bash -c \"$INFERNO_TEST\"\n    close: echo close $INFERNO_TREE >> ../sessions\n";
  const h = host(t, checking(`env sh -c '${HOLD}'`).replace('delivery:', `${session}delivery:`));
  const first = spawn(process.execPath, [RUN, 'integrate', '--tree', h.tree], {
    cwd: h.tree, stdio: 'ignore', detached: true, env: { ...process.env, CLAUDE_BUILD_WRAPPED: '1', XDG_CACHE_HOME: h.fixture.cache },
  });
  h.pids.push(first.pid);
  const done = new Promise((resolve) => first.on('close', resolve));
  until(() => fs.existsSync(h.beside('held')));
  const second = h.at('integrate');
  assert.equal(second.code, 2, shown(second));
  assert.match(second.err, new RegExp(`TREE_BUSY\\] an integrate \\(pid ${first.pid}, started \\S+\\) works in ${quoted(h.proof)} now, and it stands at one commit at a time, so nothing was started there: wait until that process has ended`));

  try {
    process.kill(-first.pid, 'SIGKILL');
  } catch (error) {
    if (error.code !== 'ESRCH') throw error;
  }
  await done;
  writeFile(h.beside('go'), '');
  const next = h.at('integrate');
  assert.equal(next.code, 0, shown(next));
  assert.match(next.out, /^closed the host session an interrupted check run left open$/m);
  assert.deepEqual(h.lines('sessions'), ['open', `close ${h.proof}`, 'open', `close ${h.proof}`]);
});

test('a red of the checks beside is run again with its cause while a builder edits here, and its green keeps the cause', (t) => {
  const h = host(t, checking('test -f ../go'));
  const red = h.at('integrate');
  assert.equal(red.code, 2, shown(red));
  assert.match(red.out, new RegExp(`integrate the same code again with its cause: run\\.cjs integrate --cause "<why>" --by <who> --detach --tree ${quoted(h.tree)}, then `));
  writeFile(h.beside('go'), '');
  write(h.tree, 'src/b.ts', 'export const b = 0; // half made\n');
  const green = h.at('integrate', '--cause', 'the machine was full', '--by', 'user');
  assert.equal(green.code, 0, shown(green));
  assert.match(green.out, /^RERUN test -f \.\.\/go: red in integrate-\S+, cause by user: "the machine was full"$/m);
});

test('teardown stops an integrate that runs beside, closes the session it had open and removes that tree with its records', (t) => {
  const session = "  session:\n    match: '^env '\n    open: echo open >> ../sessions\n    run: sh -c \"$INFERNO_TEST\"\n    close: echo close >> ../sessions\n";
  const h = host(t, checking(`env sh -c '${HOLD}'`).replace('delivery:', `${session}delivery:`), { state: ITEMS.replaceAll(/status: (?:pending|in_progress)/g, 'status: completed'), review: false });
  require('./run-processes.cjs').recordOwnership(h.tree, { intent: 'alpha', run_id: 'run-1' });
  const job = h.start();
  const records = path.join(h.fixture.cache, 'specsmd-inferno/app/.detached');
  assert.equal(fs.readdirSync(records).length, 1);
  git(h.fixture.root, ['merge', '-q', '--no-edit', `inferno-intent/${INTENT_TREE}`]);
  const down = run(h.fixture, ['teardown', '--tree', h.tree]);
  assert.equal(down.code, 0, shown(down));
  assert.ok(!jobs.alive(job));
  assert.ok(!fs.existsSync(h.proof) && !fs.existsSync(h.tree));
  assert.deepEqual(fs.readdirSync(records), []);
  assert.doesNotMatch(git(h.fixture.root, ['worktree', 'list']), /\.proof/);
  assert.deepEqual(h.lines('sessions'), ['open', 'close']);
});

test('the primary checkout has no tree beside, nor has a host that names no worktree.bootstrap, and their checks still read the tree as it stands', () => {
  for (const [config, linked] of [[checking(SEEN), false], [checks(SEEN), true]]) {
    const fixture = repo({ config, state: ITEMS });
    const tree = linked ? worktree(fixture, INTENT_TREE) : fixture.root;
    write(tree, 'docs/draft.md', 'a draft\n');
    const refused = run(fixture, ['integrate', '--tree', tree]);
    assert.match(refused.err, /DIRTY\] refusing to integrate over uncommitted files a check this landing runs reads: docs\/draft\.md/);
    assert.ok(!fs.existsSync(`${tree}.proof`));
  }
});

test('a check bound to the base is keyed beside as it is here, on the base branch too', (t) => {
  const { commandProof } = require('./run-proofs.cjs');
  const { sideTree } = require('./run-side-tree.cjs');
  const cache = process.env.XDG_CACHE_HOME;
  t.after(() => {
    if (cache === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = cache;
  });
  for (const on of ['main', `inferno-intent/${INTENT_TREE}`]) {
    const h = host(t, checking(SEEN).replace('verification:\n', `verification:\n  base_scoped: [${JSON.stringify(SEEN)}]\n`), { state: ITEMS.replace('base_branch: main', `base_branch: ${on}`), review: false });
    process.env.XDG_CACHE_HOME = h.fixture.cache;
    const { dir } = sideTree(h.tree, 'proof', undefined, []);
    const config = require('./run-lib.cjs').readConfig(h.tree);
    const [here, there] = [h.tree, dir].map((tree) => commandProof(tree, config, undefined, SEEN));
    assert.deepEqual([there.file, Boolean(there.rerun)], [here.file, on !== 'main']);
    assert.equal(Boolean(here.rerun), on !== 'main');
  }
});
