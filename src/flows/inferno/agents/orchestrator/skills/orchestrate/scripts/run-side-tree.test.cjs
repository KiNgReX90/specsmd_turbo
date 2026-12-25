'use strict';

// A side tree was checked out first and noted after, and marked as in use last. A step that came meanwhile was told
// to move away or remove the tree the first one worked in, and one that was killed meanwhile left a folder that every
// later step refused and no teardown removed. Now the note comes first, and a tree left half made is finished.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { spawn } = require('node:child_process');

const { CONFIG, INTENT_TREE, READY, STATE, git, repo, run, worktree, write } = require('./review-fixture.cjs');
const { writeFile } = require('./test-write.cjs');
const jobs = require('./run-jobs.cjs');

const RUN = path.join(__dirname, 'run.cjs');
const NOTE = 'inferno-side-tree.json';
const shown = (result) => result.out + result.err;
const quoted = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function until(done) {
  for (let i = 0; i < 400 && !done(); i += 1) jobs.sleepSync(25);
  assert.ok(done());
}

/** An intent's own worktree whose integrate shows the files it reads, on a host whose items are `status`. */
function host(status = 'pending') {
  const config = `${CONFIG.replace('echo integrate ran', 'cat src/a.ts src/b.ts >> ../seen')}${READY}`;
  const fixture = repo({ config, state: STATE.replaceAll(/status: (?:pending|in_progress)/g, `status: ${status}`) });
  const tree = worktree(fixture, INTENT_TREE);
  const proof = `${fs.realpathSync(tree)}.proof`;
  const beside = (name) => path.join(path.dirname(fixture.root), name);
  return {
    fixture, tree, proof, beside,
    at: (...args) => run(fixture, [...args, '--tree', tree]),
    gitDir: () => git(proof, ['rev-parse', '--absolute-git-dir']),
    seen: () => (fs.existsSync(beside('seen')) ? fs.readFileSync(beside('seen'), 'utf8') : ''),
    listed: () => git(fixture.root, ['worktree', 'list']).includes(proof),
    /** The proof tree as git makes it, with no note of whose it is. */
    unnoted: (...args) => git(tree, ['worktree', 'add', '-q', ...args, '--detach', proof, 'HEAD']),
  };
}

const WHOLE = 'export const a = 1;\nexport const b = 2;\n';

/** Have git run `command` after each checkout of the host. */
function hooked(h, command) {
  const hook = path.join(git(h.fixture.root, ['rev-parse', '--absolute-git-dir']), 'hooks/post-checkout');
  fs.mkdirSync(path.dirname(hook), { recursive: true });
  writeFile(hook, `#!/bin/sh\n${command}\n`, { mode: 0o755 });
}

/** An integrate whose first checkout is held, in a process group of its own. */
function held(t, h) {
  hooked(h, 'touch ../making; until [ -f ../go ] || [ ! -d ../app ] || [ $((n+=1)) -gt 600 ]; do sleep 0.05; done');
  const child = spawn(process.execPath, [RUN, 'integrate', '--tree', h.tree], {
    cwd: h.tree, stdio: ['ignore', 'pipe', 'ignore'], detached: true, env: { ...process.env, CLAUDE_BUILD_WRAPPED: '1', XDG_CACHE_HOME: h.fixture.cache },
  });
  let out = '';
  child.stdout.on('data', (data) => { out += data; });
  const done = new Promise((resolve) => child.on('close', (code) => resolve({ code, out })));
  const kill = () => {
    try {
      process.kill(-child.pid, 'SIGKILL');
    } catch (error) {
      assert.equal(error.code, 'ESRCH');
    }
    return done;
  };
  t.after(kill);
  until(() => fs.existsSync(h.beside('making')));
  return { pid: child.pid, done, kill, go: () => writeFile(h.beside('go'), '') };
}

test('a step that comes while another makes the tree waits for that one, and is told to remove nothing', async (t) => {
  const h = host();
  const first = held(t, h);
  const second = h.at('integrate');
  assert.equal(second.code, 2, shown(second));
  assert.match(second.err, new RegExp(`TREE_BUSY\\] an integrate \\(pid ${first.pid}, started \\S+\\) works in ${quoted(h.proof)} now`));
  first.go();
  const ended = await first.done;
  assert.equal(ended.code, 0, ended.out);
  assert.match(ended.out, new RegExp(`^made ${quoted(h.proof)}: `, 'm'));
  assert.equal(h.seen(), WHOLE);
});

test('a tree a killed step left half made is finished by the next one', async (t) => {
  const h = host();
  await held(t, h).kill();
  writeFile(h.beside('go'), '');
  const next = h.at('integrate');
  assert.equal(next.code, 0, shown(next));
  assert.doesNotMatch(next.out, /^made /m);
  assert.equal(h.seen(), WHOLE);

  // One killed on its way to a later commit is finished too: what lies there half written, no check wrote.
  for (const file of ['making', 'go', 'seen']) fs.rmSync(h.beside(file));
  write(h.tree, 'src/b.ts', 'export const b = 3;\n');
  git(h.tree, ['commit', '-qam', 'a later commit']);
  await held(t, h).kill();
  writeFile(h.beside('go'), '');
  write(h.proof, 'src/a.ts', 'export const');
  const last = h.at('integrate');
  assert.equal(last.code, 0, shown(last));
  assert.equal(h.seen(), WHOLE.replace('b = 2', 'b = 3'));
});

test('one cut off in its checkout is checked out over, with the lock its git left, and what a check changed later is still refused', () => {
  const h = host();
  h.unnoted('--no-checkout');
  writeFile(path.join(h.gitDir(), NOTE), JSON.stringify({ tree: fs.realpathSync(h.tree) }));
  writeFile(path.join(h.gitDir(), 'index.lock'), '');
  fs.utimesSync(path.join(h.gitDir(), 'index.lock'), new Date(0), new Date(0));
  write(h.proof, 'src/a.ts', 'export const');
  write(h.proof, 'src/stray.ts', 'of the commit before\n');
  const next = h.at('integrate');
  assert.equal(next.code, 0, shown(next));
  assert.equal(h.seen(), WHOLE);
  assert.ok(!fs.existsSync(path.join(h.proof, 'src/stray.ts')));

  write(h.proof, 'src/a.ts', 'a check wrote here\n');
  assert.match(h.at('integrate').err, /SIDE_CHANGED\].* changed src\/a\.ts there/);
  // Cut off again, on its way to another commit: nothing says any more that a check wrote there.
  writeFile(path.join(h.gitDir(), NOTE), JSON.stringify({ tree: fs.realpathSync(h.tree) }));
  const moved = h.at('integrate');
  assert.equal(moved.code, 0, shown(moved));
  assert.equal(git(h.proof, ['status', '--porcelain']), '');
});

test('a teardown removes the tree a killed step never noted, and says so of one that holds work', () => {
  const down = (h) => run(h.fixture, ['teardown', '--tree', h.tree]);
  const cut = host('completed');
  cut.unnoted();
  fs.rmSync(path.join(cut.proof, 'src/b.ts'));
  fs.rmSync(path.join(cut.gitDir(), 'index'));
  writeFile(path.join(cut.gitDir(), 'index.lock'), '');
  writeFile(path.join(cut.gitDir(), 'locked'), 'initializing\n');
  const gone = down(cut);
  assert.equal(gone.code, 0, shown(gone));
  assert.doesNotMatch(gone.out, /^left /m);
  assert.ok(!fs.existsSync(cut.proof) && !cut.listed());

  for (const work of [
    (h) => write(h.proof, 'src/a.ts', 'somebody works here\n'),
    (h) => write(h.proof, 'src/new.ts', 'somebody works here\n'),
    (h) => {
      write(h.proof, 'src/a.ts', 'somebody works here\n');
      git(h.proof, ['commit', '-qam', 'on no branch']);
    },
  ]) {
    const h = host('completed');
    h.unnoted();
    work(h);
    const left = down(h);
    assert.equal(left.code, 0, shown(left));
    assert.match(left.out, new RegExp(`^left ${quoted(h.proof)}: nothing in it says a step of ${quoted(h.tree)} made it, and it holds work this branch does not\\. `, 'm'));
    assert.ok(fs.existsSync(h.proof) && h.listed());
  }

  // Another folder that is detached is nobody's business here.
  const other = host('completed');
  git(other.tree, ['worktree', 'add', '-q', '--detach', other.beside('aside'), 'HEAD']);
  assert.doesNotMatch(shown(down(other)), /aside/);
  assert.ok(fs.existsSync(other.beside('aside')));
});

test('a repository a check left there is cleared before the next one, and a file that comes back is refused by its folder', () => {
  const h = host();
  assert.equal(h.at('integrate').code, 0);
  write(h.proof, 'src/fixture/a.ts', 'left by a test\n');
  git(path.join(h.proof, 'src/fixture'), ['init', '-q']);
  const next = h.at('integrate');
  assert.equal(next.code, 0, shown(next));
  assert.ok(!fs.existsSync(path.join(h.proof, 'src/fixture')));

  hooked(h, 'echo made > src/made.ts');
  const refused = h.at('integrate');
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, new RegExp(`DIRTY\\] refusing to integrate over uncommitted files a check this landing runs reads, in ${quoted(h.proof)}, where it runs them: src/made\\.ts\\. No builder writes there: `));
});
