'use strict';

// The integrate checks run beside an item's reviewers. Started only after a clean review, a red that no
// other check finds sent an item that two reviewers had read back for one more correction and one more
// review. So the dispatch starts them on the commit it reads, the record waits for them, and the
// verdict names a red run, so one correction holds every finding and every red.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { CONFIG, INTENT_TREE, STATE, git, nextReviewer, repo, run, worktree, write } = require('./review-fixture.cjs');
const { writeFile } = require('./test-write.cjs');
const jobs = require('./run-jobs.cjs');

const REVIEW = '.specs-inferno/intents/alpha/reviews/a-one.yaml';
/** Two items that wait on nothing, whose kind owes one lens. */
const ITEMS = STATE.replace('kind: behavior', 'kind: test').replace('depends_on: [a-one]', 'depends_on: []');
/** A check that says it runs and ends with the code `go` holds once the test wrote it, or once its fixture is gone. */
const HOLD = 'touch ../held; until [ -f ../go ] || [ ! -d ../app ]; do sleep 0.05; done; exit $(cat ../go)';
const HELD = CONFIG.replace('echo integrate ran', HOLD);
const VERDICTS = {
  clean: 'item: a-one\nverdict: clean\nfiles: [src/a.ts]\n',
  fix: 'item: a-one\nverdict: fix\nfiles: [src/a.ts]\nfindings:\n  - criterion: AC1 the value reads two\n    file: src/a.ts\n    line: 1\n' +
    '    evidence: the name a reads as nothing\n    fix: name it count\n    severity: major\n',
};

const shown = (result) => result.out + result.err;
const quoted = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function until(done) {
  for (let i = 0; i < 400 && !done(); i += 1) jobs.sleepSync(25);
  assert.ok(done());
}

/** An intent tree with a-one committed, whose integrate check holds until `go`. */
function host(t, config = HELD) {
  const fixture = repo({ config, state: ITEMS });
  const tree = worktree(fixture, INTENT_TREE);
  const beside = (name) => path.join(path.dirname(fixture.root), name);
  const pids = [];
  const go = (code) => writeFile(beside('go'), String(code));
  t.after(() => {
    if (!pids.some((pid) => jobs.alive({ pid }))) return;
    go(1);
    until(() => !pids.some((pid) => jobs.alive({ pid })));
  });
  const at = (...args) => run(fixture, [...args, '--tree', tree]);
  const commit = (rel, body) => {
    write(tree, rel, body);
    git(tree, ['add', '--', rel]);
    git(tree, ['commit', '-qm', `change ${rel}`, '--', rel]);
  };
  /** Start the checks and wait until their command runs. */
  const start = (...args) => {
    for (const name of ['held', 'go']) fs.rmSync(beside(name), { force: true });
    const started = at('integrate', ...args, '--detach', '--json');
    assert.equal(started.code, 0, shown(started));
    pids.push(JSON.parse(started.out).pid);
    until(() => fs.existsSync(beside('held')));
    return JSON.parse(started.out);
  };
  /** Let the checks go with `code` and take their end, `ends` as the step's own exit. */
  const finish = (code, ends = code === 0 ? 0 : 2) => {
    go(code);
    const ended = at('integrate', '--wait', '--minutes', '2');
    assert.equal(ended.code, ends, shown(ended));
    return ended.out;
  };
  const record = (verdict) => {
    write(tree, REVIEW, VERDICTS[verdict]);
    const recorded = at('review', '--item', 'a-one', '--reviewer', nextReviewer(tree));
    assert.equal(recorded.code, verdict === 'clean' ? 0 : 2, shown(recorded));
    return recorded.out.split('\n');
  };
  const dispatch = (item = 'a-one') => {
    const printed = at('review', '--item', item);
    assert.equal(printed.code, 3, shown(printed));
    return printed.out.split('\n');
  };
  commit('src/a.ts', 'export const a = 4;\n');
  return { fixture, tree, at, commit, start, finish, record, dispatch, pids, WAIT: `node \\S+run\\.cjs integrate --wait --tree ${quoted(tree)}` };
}

const START = (h) => `run\\.cjs integrate --detach --tree ${quoted(h.tree)} folds the base, runs them and lands nothing`;
const starts = (lines) => lines.filter((line) => line.includes('integrate checks of this commit'));
const verdictLines = (lines) => lines.filter((line) => line.startsWith('the integrate checks '));

test('the dispatch of a first review and of a delta starts the integrate checks before its reviewers and records after them', (t) => {
  const h = host(t);
  const ordered = (lines) => {
    const at = [new RegExp(`^start the integrate checks of this commit in the same message as its reviewers: ${START(h)}$`), /^dispatch \S+ .*item a-one$/,
      new RegExp(`^record only once ${h.WAIT} exits other than 4: `), /^then run\.cjs review --item a-one --reviewer <agent-id> --detach /]
      .map((pattern) => lines.findIndex((line) => pattern.test(line)));
    assert.ok(at.every((place, i) => place >= 0 && (i === 0 || place > at[i - 1])), `${at}\n${lines.join('\n')}`);
  };
  ordered(h.dispatch());
  h.start();
  h.finish(1);
  h.record('fix');
  h.commit('src/a.ts', 'export const count = 4;\n');
  ordered(h.dispatch());
});

test('a review printed again names the run of its commit, running or ended, and starts no second one', (t) => {
  const h = host(t);
  h.start();
  assert.deepEqual(starts(h.dispatch()), ['the integrate checks of this commit run already']);
  // The ledger is no code: a commit in it leaves the run what it was.
  h.commit('.specs-inferno/note.md', 'a note\n');
  assert.deepEqual(starts(h.dispatch()), ['the integrate checks of this commit run already']);
  h.finish(1);
  assert.deepEqual(starts(h.dispatch()), ['the integrate checks of this commit ran already and were red']);
  h.start();
  h.finish(0);
  assert.deepEqual(starts(h.dispatch()), ['the integrate checks of this commit ran already and were green']);
});

test('checks of an older commit are waited for before the ones of this commit start, and a run that died counts for nothing', (t) => {
  const h = host(t);
  const { pid } = h.start();
  h.commit('src/b.ts', 'export const b = 9;\n');
  const [line] = starts(h.dispatch('a-two'));
  assert.match(line, new RegExp(`^start the integrate checks of this commit in the same message as its reviewers, once an integrate \\(pid ${pid}, started \\S+\\) has ended ` +
    `\\(${h.WAIT} blocks on it\\): ${START(h)}$`));
  h.finish(0, 2);
  h.start();
  h.finish(0);
  assert.deepEqual(starts(h.dispatch('a-two')), ['the integrate checks of this commit ran already and were green']);
  h.commit('src/b.ts', 'export const b = 10;\n');
  assert.match(starts(h.dispatch('a-two'))[0], new RegExp(`reviewers: ${START(h)}$`), 'its green is of the older commit');

  const again = h.start();
  assert.deepEqual(starts(h.dispatch('a-two')), ['the integrate checks of this commit run already']);
  try {
    process.kill(-again.pid, 'SIGKILL');
  } catch (error) {
    if (error.code !== 'ESRCH') throw error;
  }
  until(() => !jobs.alive(again));
  assert.match(starts(h.dispatch('a-two'))[0], new RegExp(`reviewers: ${START(h)}$`));
});

for (const [verdict, when] of [['fix', 'in the same correction'], ['clean', 'to its builder before the item lands']]) {
  test(`a ${verdict} verdict names the red run of what its review read, above the line that says what comes next`, (t) => {
    const h = host(t);
    h.dispatch();
    const { head } = h.start();
    h.finish(1);
    // A sibling's commit since the run takes nothing away from its red.
    h.commit('src/b.ts', 'export const b = 9;\n');
    const lines = h.record(verdict);
    const said = new RegExp(`^the integrate checks were red at ${head.slice(0, 7)}: send each red ${h.WAIT} names ${when}$`);
    const at = lines.findIndex((line) => said.test(line));
    assert.ok(at > 0, lines.join('\n'));
    assert.match(lines[at + 1], verdict === 'clean' ? /^then run\.cjs integrate --item a-one --detach / : /^first, right before the strong builder of a-one starts: /);
    // The verdict read again, with nothing changed since, says the same.
    assert.ok(h.at('review', '--item', 'a-one').out.split('\n').some((line) => said.test(line)));
  });
}

test('a verdict beside checks that still run sends their reds once they ended, and green checks add no line', (t) => {
  const h = host(t);
  h.dispatch();
  h.start();
  const [line, ...more] = verdictLines(h.record('fix'));
  assert.match(line, new RegExp(`^the integrate checks still run: once ${h.WAIT} exits other than 4, send each red it names in the same correction$`));
  assert.deepEqual(more, []);
  h.finish(0);
  assert.deepEqual(verdictLines(h.at('review', '--item', 'a-one').out.split('\n')), []);
});

const BROWSER = CONFIG.replace('  integrate:', `  integrate_e2e:\n    command: echo ran\n    full: ${HOLD}\n    full_when: ["src/**"]\n  integrate:`);
for (const [what, config, rel, said] of [
  ['a command', HELD, 'src/b.ts', /run integrate again before you send touch /],
  ['the browser step', BROWSER, 'src/b.ts', /^written while the command ran: src\/b\.ts$/m],
  ['the config', HELD, '.specs-inferno/config.yaml', /^the code changed while integrate ran\. Re-run integrate\.$/m],
]) {
  test(`checks whose inputs were written while they ran are started again and send no red: ${what}`, (t) => {
    const h = host(t, config);
    h.dispatch();
    h.start();
    const body = fs.readFileSync(path.join(h.tree, rel), 'utf8');
    write(h.tree, rel, rel.startsWith('src/') ? 'half of a sibling\'s work\n' : body.replace('  integrate:\n', '  integrate:\n    - echo more\n'));
    assert.match(h.finish(0, 2), said);
    git(h.tree, ['checkout', '--', rel]);
    assert.match(starts(h.dispatch())[0], new RegExp(`reviewers: ${START(h)}$`));
    assert.deepEqual(verdictLines(h.record('fix')), []);
  });
}

test('a red run of before the correction is not named at the next verdict, nor is anything where no run was started', (t) => {
  const h = host(t);
  h.dispatch();
  assert.deepEqual(verdictLines(h.record('fix')), []);
  h.start();
  h.finish(1);
  assert.equal(verdictLines(h.at('review', '--item', 'a-one').out.split('\n')).length, 1);
  h.commit('src/a.ts', 'export const count = 4;\n');
  h.dispatch();
  assert.deepEqual(verdictLines(h.record('clean')), []);
});

test('only a host whose integrate checks something is told to start it', (t) => {
  const bare = CONFIG.replace('  integrate:\n    - echo integrate ran\n', '  finalize:\n    - echo gated\n');
  const lines = (config) => host(t, config).dispatch().filter((line) => /integrate/.test(line));
  assert.deepEqual(lines(bare), []);
  for (const extra of [
    "doubles:\n  pattern: 'FAKE'\n  paths: ['src/**']\n",
    "cases:\n  files:\n    - path: docs/CASES.md\n      case: '^### (TC-\\d+)'\n",
  ]) assert.equal(lines(bare + extra).length, 2, extra);
  assert.equal(lines(bare.replace('  finalize:', '  integrate_e2e:\n    command: echo ran\n  finalize:')).length, 2, 'a browser step');
});
