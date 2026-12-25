'use strict';

// The prove an item owes its clean record walked the intent tree, with every half-made file of the next
// builder in the binary it built, and it waited hours for those to go. The prove of committed work walks
// the commit now, in the tree its commits are proven in; before the commit it walks here as it did.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { spawn } = require('node:child_process');

const { proofAtHead, readItemProof } = require('./run-item-proof.cjs');
const { writeFile } = require('./test-write.cjs');
const { HOST, ITEMS, JOURNEY, PATHS, lensFiles, owedReview, record, setup, work } = require('./run-real-app-prove-fixture.cjs');
const { READY } = require('./review-fixture.cjs');
const jobs = require('./run-jobs.cjs');
const { meetLines } = require('./run-busy.cjs');

const RUN = path.join(__dirname, 'run.cjs');
const TWO = { ...ITEMS, b: { editable: ['b.cjs'], check: 'node -e "0"' } };
const quoted = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Item a committed on an intent's own worktree, its journey changed, and the half-made file of item b beside it. */
function built(t, { extra = '', prove = (f) => f.prove(0), commit = true, files = {}, check = TWO.a.check } = {}) {
  const f = setup(t, HOST, { ...TWO, a: { ...TWO.a, check } }, { linked: true });
  f.write('.specs-inferno/config.yaml', `${HOST}${PATHS}  ${prove(f)}${extra}${extra.includes('worktree:') ? '' : READY}`);
  for (const [file, body] of Object.entries(files)) f.write(file, body);
  f.land('.specs-inferno/config.yaml', ...Object.keys(files));
  work(f, JOURNEY, { land: commit });
  f.start('--item', 'b');
  f.write('b.cjs', 'module.exports = 0; // half made\n');
  return { ...f, proof: `${fs.realpathSync(f.root)}.proof`, ran: () => readItemProof(f.root, 'alpha', 'a').real_app };
}

const verify = (f, ...args) => f.human('verify-item', 'a', '--tree', f.root, ...args);

test('the prove of a committed item walks HEAD in the tree beside, without a sibling\'s uncommitted file, and its proof is current there', (t) => {
  const f = built(t, { prove: (g) => g.prove(0).replace('node ', 'cat b.cjs && node ') });
  const walked = verify(f);
  assert.equal(walked.code, 0, walked.out);
  assert.match(walked.out, new RegExp(`^made ${quoted(f.proof)}: `, 'm'));
  assert.match(walked.out, /^PASS \d+s real_app\.prove .* over 1 journey file$/m);
  assert.deepEqual(f.ran().tail.slice(0, 2), ['module.exports = 1;', `tree ${f.proof}`]);
  assert.deepEqual(f.heads(), [f.git('rev-parse', 'HEAD')]);
  assert.deepEqual(fs.readdirSync(f.cache, { recursive: true }).filter((name) => /-run-\d+\.json/.test(name)), [], 'no step says it still works there');
  const proof = proofAtHead(f.root, 'alpha', 'a');
  assert.deepEqual([proof.state, proof.prove], ['current', null]);
  lensFiles(f, owedReview(f), 'clean');
  const recorded = record(f);
  assert.equal(recorded.code, 0, recorded.out);
});

test('before the commit the prove walks here, where the item\'s files are, and under --no-prove no tree is made', (t) => {
  const f = built(t, { commit: false });
  const walked = verify(f);
  assert.equal(walked.code, 0, walked.out);
  assert.equal(f.ran().tail[0], `tree ${f.root}`);
  f.git('add', '--', ...Object.keys(JOURNEY));
  f.git('commit', '-qm', 'item a');
  assert.equal(verify(f, '--no-prove').code, 0);
  assert.ok(!fs.existsSync(f.proof));
});

test('an edit and a commit here while the prove walks void nothing, and its call says who walks', async (t) => {
  const f = built(t);
  assert.equal(verify(f, '--no-prove').code, 0);
  lensFiles(f, owedReview(f), 'clean');
  writeFile(path.join(f.outside, 'hold'), '');
  const head = f.git('rev-parse', 'HEAD');
  const started = verify(f, '--detach');
  assert.equal(started.code, 0, started.out);
  const pid = Number(/started pid (\d+)$/m.exec(started.out)[1]);
  t.after(() => {
    fs.rmSync(path.join(f.outside, 'hold'), { force: true });
    for (let i = 0; i < 400 && jobs.alive({ pid }); i += 1) jobs.sleepSync(25);
  });
  for (let i = 0; i < 1200 && !fs.existsSync(path.join(f.outside, 'held')); i += 1) jobs.sleepSync(25);
  const wait = `node \\S+/run\\.cjs verify-item a --wait --tree ${quoted(f.root)}`;
  const integrate = f.human('integrate', '--tree', f.root);
  assert.equal(integrate.code, 0, 'an integrate with no check to run needs no tree beside');
  const second = f.human('verify-item', 'a', '--tree', f.root);
  assert.match(second.out, new RegExp(`STEP_RUNNING\\].*${wait}`));
  const early = record(f);
  assert.match(early.out, new RegExp(`TREE_BUSY\\] a verify-item of a \\(pid ${pid}, started \\S+\\) runs in this tree now and writes the proof this call reads: wait for it with ${wait}, then `));

  // The item's own bytes stay as they are; a sibling commits, and the item's own file is written anew.
  f.git('commit', '-qm', 'item b', '--', 'b.cjs');
  f.write('a.cjs', JOURNEY['a.cjs']);
  fs.rmSync(path.join(f.outside, 'hold'));
  const ended = f.human('verify-item', 'a', '--wait', '--minutes', '2', '--tree', f.root);
  assert.equal(ended.code, 0, ended.out);
  assert.deepEqual(f.heads(), [head]);
  assert.equal(readItemProof(f.root, 'alpha', 'a').head, head);
  assert.equal(proofAtHead(f.root, 'alpha', 'a').state, 'current');
});

test('the proof names the commit the prove walked, not one made here while the item\'s checks ran', (t) => {
  const f = built(t, { check: 'git commit -qm "item b" -- b.cjs' });
  const head = f.git('rev-parse', 'HEAD');
  const walked = verify(f);
  assert.equal(walked.code, 0, walked.out);
  assert.notEqual(f.git('rev-parse', 'HEAD'), head);
  assert.deepEqual([f.heads(), readItemProof(f.root, 'alpha', 'a').head], [[head], head]);
});

test('a walk there is waited for by a record and by an integrate, as the job it is or until its process has ended', async (t) => {
  for (const detached of [true, false]) {
    const f = built(t, { extra: 'verification:\n  integrate:\n    - echo checked\n' });
    assert.equal(verify(f, '--no-prove').code, 0);
    lensFiles(f, owedReview(f), 'clean');
    writeFile(path.join(f.outside, 'hold'), '');
    const child = spawn(process.execPath, [RUN, 'verify-item', 'a', '--tree', f.root, ...(detached ? ['--detach'] : [])], {
      cwd: f.root, stdio: 'ignore', env: { ...process.env, CLAUDE_BUILD_WRAPPED: '1', XDG_CACHE_HOME: f.cache },
    });
    const done = new Promise((resolve) => child.on('close', resolve));
    t.after(() => fs.rmSync(path.join(f.outside, 'hold'), { force: true }));
    for (let i = 0; i < 1200 && !fs.existsSync(path.join(f.outside, 'held')); i += 1) await new Promise((resolve) => setTimeout(resolve, 25));
    const wait = detached ? `wait for it with node \\S+/run\\.cjs verify-item a --wait --tree ${quoted(f.root)}` : 'wait until that process has ended';
    assert.match(record(f).out, new RegExp(`TREE_BUSY\\] a verify-item of a \\(pid \\d+, started \\S+\\) runs in this tree now and writes the proof this call reads: ${wait}, then `));
    assert.deepEqual(meetLines(f.root, ['a.cjs', 'b.cjs']), [], 'no edit here can void it, of the item\'s own file either');
    const refused = f.human('integrate', '--tree', f.root);
    assert.equal(refused.code, 2, refused.out);
    assert.match(refused.out, new RegExp(`TREE_BUSY\\] a verify-item of a \\(pid \\d+, started \\S+\\) works in ${quoted(f.proof)} now, .*: ${wait}, then run this again`));
    fs.rmSync(path.join(f.outside, 'hold'));
    assert.equal(await done, 0);
    if (detached) assert.equal(f.human('verify-item', 'a', '--wait', '--minutes', '2', '--tree', f.root).code, 0);
  }
});

test('a prove waits at the call for what works in that tree, before a check of the item runs', async (t) => {
  const f = built(t, { extra: 'verification:\n  integrate:\n    - "touch ../held; until [ -f ../go ] || [ ! -d ../repo ] || [ $((n+=1)) -gt 600 ]; do sleep 0.05; done"\n' });
  const child = spawn(process.execPath, [RUN, 'integrate', '--tree', f.root], {
    cwd: f.root, stdio: 'ignore', env: { ...process.env, CLAUDE_BUILD_WRAPPED: '1', XDG_CACHE_HOME: f.cache },
  });
  const done = new Promise((resolve) => child.on('close', resolve));
  t.after(() => fs.existsSync(f.outside) && writeFile(path.join(f.outside, 'go'), ''));
  for (let i = 0; i < 1200 && !fs.existsSync(path.join(f.outside, 'held')); i += 1) await new Promise((resolve) => setTimeout(resolve, 25));
  for (const args of [[], ['--detach']]) {
    const refused = verify(f, ...args);
    assert.equal(refused.code, 2, refused.out);
    assert.match(refused.out, new RegExp(`TREE_BUSY\\] an integrate \\(pid ${child.pid}, started \\S+\\) works in ${quoted(f.proof)} now`));
    assert.equal(readItemProof(f.root, 'alpha', 'a'), null);
  }
  assert.equal(verify(f, '--no-prove').code, 0, 'its checks alone run here');
  writeFile(path.join(f.outside, 'go'), '');
  assert.equal(await done, 0);
  assert.equal(verify(f).code, 0);
});

test('the prove finds the tree beside installed, a command that spells this tree\'s path walks nothing, and one that writes the item\'s file there proves nothing', (t) => {
  const f = built(t, { extra: 'worktree:\n  bootstrap:\n    - echo installed > installed.txt\n', prove: (g) => g.prove(0).replace('node ', 'cat installed.txt && node '), files: { '.gitignore': 'installed.txt\n' } });
  const walked = verify(f);
  assert.equal(walked.code, 0, walked.out);
  assert.match(walked.out, new RegExp(`^worktree\\.bootstrap runs in ${quoted(f.proof)} since `, 'm'));
  assert.equal(f.ran().tail[0], 'installed');

  const spelled = built(t, { prove: (g) => g.prove(0).replace('node ', `cd ${g.root} && node `) });
  const refused = verify(spelled);
  assert.equal(refused.code, 2, refused.out);
  assert.match(refused.out, new RegExp(`TREE_PATH\\] this step runs in ${quoted(spelled.proof)}`));
  assert.deepEqual(spelled.heads(), []);

  const writing = built(t, { prove: (g) => g.prove(0).replace('node ', 'echo >> a.cjs && node ') });
  const none = verify(writing);
  assert.equal(none.code, 2, none.out);
  assert.match(none.out, /^no proof: a\.cjs written while the checks of a ran/m);
  assert.equal(readItemProof(writing.root, 'alpha', 'a'), null);
});
