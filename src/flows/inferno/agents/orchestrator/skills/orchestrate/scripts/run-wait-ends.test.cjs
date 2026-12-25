'use strict';

// The frontier's last line ends a run, and its session often lives on: it goes on with the other intent, or stands open
// at its prompt. The record that session left kept the waiting intent on `running` for as long as the program was open,
// before the other intent shipped and after it, so nobody was ever offered it.

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { git, repo, run, write } = require('./run-fixture.cjs');
const { CARDS, cards, holdSpec, intentEntry, ledgerOf } = require('./state-holds-fixture.cjs');

const LINUX = process.platform === 'linux' && fs.existsSync('/proc/self/stat');
const RUN = path.join(__dirname, 'run.cjs');
const STATE = '.specs-inferno/state.yaml';
const DONE = '__done__';

/** An agent session as `run.cjs` finds one, a process named `claude` that stays open: `run` resolves with what its run.cjs call printed. */
function session(fixture) {
  const child = spawn('bash', ['--norc'], {
    argv0: 'claude', cwd: fixture.root, stdio: ['pipe', 'pipe', 'inherit'], env: { ...process.env, CLAUDE_BUILD_WRAPPED: '1', XDG_CACHE_HOME: fixture.cache },
  });
  let text = '';
  let answer = () => {};
  child.stdout.on('data', (chunk) => {
    text += chunk;
    if (text.includes(DONE)) answer(text.slice(0, text.indexOf(DONE)));
  });
  return {
    pid: child.pid,
    run: (...args) => new Promise((resolve) => {
      text = '';
      answer = resolve;
      child.stdin.write(`'${process.execPath}' '${RUN}' ${args.map((arg) => `'${arg}'`).join(' ')}; echo ${DONE}\n`);
    }),
    end: () => new Promise((resolve) => {
      child.on('close', resolve);
      child.stdin.end();
    }),
  };
}

test('a run that ended leaves its intent to every session, its own that lives on too, before the other intent ships and after', { skip: !LINUX }, async () => {
  const items = { frame: { status: 'completed', extra: '        integrated_sha: abc1234\n        completed_at: 2026-12-01T00:00:00Z\n        review: clean\n' }, balance: { builds: [CARDS] }, total: {} };
  const fixture = repo({
    state: ledgerOf([intentEntry('page', { after: ['cards'], items }), cards('in_progress')]),
    items: { ...Object.fromEntries(Object.entries(items).map(([id, item]) => [`page/${id}`, holdSpec(id, item)])), 'cards/card-store': holdSpec('card-store', { intent: 'cards' }) },
  });
  assert.equal(run(fixture, ['claim', 'page']).code, 0);
  const [one, other] = [session(fixture), session(fixture)];
  try {
    const { path: tree } = JSON.parse(await one.run('worktree', 'page', '--json'));
    const frontier = () => one.run('frontier', 'page', '--tree', tree);
    const lines = async (who) => (await who.run('select')).split('\n').filter((line) => /^\S+ page /.test(line)).map((line) => line.replace(/ {2}(?:ledger consistent|DRIFT|check failed).*/, ''));
    const running = [`running page  owned by live session pid ${one.pid}, last step frontier 0 min ago`];

    assert.match(await frontier(), /^ready total /m);
    assert.deepEqual(await lines(other), running, 'its run has an item to build');

    const ledger = fs.readFileSync(path.join(tree, STATE), 'utf8');
    write(tree, STATE, ledger.replace(/(- id: total\n(?:.*\n){3} {8}status: )pending\n/, `$1completed\n${items.frame.extra}`));
    git(tree, ['commit', '-qam', 'total landed']);
    assert.match(await frontier(), /^until then nothing of page is left to do: end the run here$/m);
    for (const who of [one, other]) assert.deepEqual(await lines(who), ['waiting page  on cards for balance']);

    // The other intent ships within the recovery window of the last commit here, and the ended run left nothing to wait out.
    write(fixture.root, STATE, fs.readFileSync(path.join(fixture.root, STATE), 'utf8').replace(cards('in_progress'), cards('completed')));
    for (const who of [one, other]) assert.deepEqual(await lines(who), ['recover page  cards shipped: a fold of the base lets balance go']);

    assert.match(await frontier(), /^cards shipped: run /m);
    assert.deepEqual(await lines(other), running, 'a later step of the session stamps the tree again');
  } finally {
    await Promise.all([one.end(), other.end()]);
  }
});
