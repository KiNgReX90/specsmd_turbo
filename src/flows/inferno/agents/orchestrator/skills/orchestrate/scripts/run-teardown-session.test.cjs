'use strict';

// A record or mutate killed while the host's mutate session was open leaves its close in the journal, for the next
// step in that tree. A teardown is the last one: it dropped the journal, and the session stayed open on the host.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { spawn } = require('node:child_process');

const { INTENT_TREE, READY, STATE, git, run, worktree, write } = require('./review-fixture.cjs');
const { CAUGHT_ONE, CONFIG, REVIEW, STRONG_TWO, mutantRepo, withMutants } = require('./run-review-mutants-fixture.cjs');
const { REMOTE, sessionBlock } = require('./run-mutate-session-fixture.cjs');
const { writeFile } = require('./test-write.cjs');
const jobs = require('./run-jobs.cjs');

const shown = (result) => result.out + result.err;
const through = (entry) => entry.replace('test: node checks', 'test: node remote.cjs direct node checks');

test('a teardown closes the mutate session a killed record left open, in the tree beside and in the intent tree', async (t) => {
  for (const ready of [READY, '']) {
    const fixture = mutantRepo({ config: `${CONFIG}${ready}mutate:\n${sessionBlock()}`, files: { 'remote.cjs': REMOTE } });
    const tree = worktree(fixture, INTENT_TREE);
    const beside = (name) => path.join(path.dirname(fixture.root), name);
    const calls = () => (fs.existsSync(beside('calls.log')) ? fs.readFileSync(beside('calls.log'), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line).call) : []);
    write(tree, REVIEW, withMutants(through(CAUGHT_ONE), through(STRONG_TWO)));
    const child = spawn(process.execPath, [path.join(__dirname, 'run.cjs'), 'review', '--item', 'a-one', '--reviewer', 'rev-1', '--tree', tree], {
      cwd: tree, stdio: 'ignore', detached: true, env: { ...process.env, CLAUDE_BUILD_WRAPPED: '1', XDG_CACHE_HOME: fixture.cache, FAKE_ACT: 'run@1=hold' },
    });
    const done = new Promise((resolve) => child.on('close', resolve));
    const kill = () => {
      try {
        process.kill(-child.pid, 'SIGKILL');
      } catch (error) {
        assert.equal(error.code, 'ESRCH');
      }
      return done;
    };
    t.after(kill);
    for (let i = 0; i < 800 && !calls().includes('run'); i += 1) jobs.sleepSync(25);
    assert.deepEqual(calls(), ['open', 'run']);
    await kill();
    writeFile(beside('release'), '');

    git(tree, ['checkout', '-q', '--', '.']);
    git(tree, ['clean', '-fdq']);
    write(fixture.root, '.specs-inferno/state.yaml', STATE.replaceAll(/status: (?:pending|in_progress)/g, 'status: completed'));
    git(fixture.root, ['commit', '-qam', 'the intent is closed']);
    const down = run(fixture, ['teardown', '--tree', tree]);
    assert.equal(down.code, 0, shown(down));
    assert.match(down.out, /^closed the host session an interrupted mutate left open$/m);
    assert.deepEqual(calls(), ['open', 'run', 'close']);
    assert.ok(!fs.existsSync(tree) && !fs.existsSync(`${tree}.proof`));
  }
});

test('it closes a session once, and never that of a run that still lives', () => {
  const { closeInterrupted, journalPath, ownerOf } = require('./run-mutate-journal.cjs');
  const fixture = mutantRepo();
  const cache = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = fixture.cache;
  try {
    const tree = fixture.root;
    const closed = path.join(path.dirname(tree), 'closed');
    const journal = journalPath(tree);
    fs.mkdirSync(path.dirname(journal), { recursive: true });
    const left = (who) => writeFile(journal, JSON.stringify({ ...who, files: [], session: { close: `echo closed >> '${closed}'`, dir: tree } }));
    const other = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
    try {
      left(ownerOf(other.pid));
      assert.deepEqual(closeInterrupted(tree), []);
      assert.ok(!fs.existsSync(closed));
    } finally {
      other.kill('SIGKILL');
    }
    left({ pid: 2 ** 22 + 1, start: '1' });
    assert.deepEqual(closeInterrupted(tree), ['closed the host session an interrupted mutate left open']);
    assert.deepEqual(closeInterrupted(tree), []);
    assert.equal(fs.readFileSync(closed, 'utf8'), 'closed\n');
  } finally {
    if (cache === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = cache;
  }
});
