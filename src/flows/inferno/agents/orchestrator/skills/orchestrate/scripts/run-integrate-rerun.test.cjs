'use strict';

// A command red at integrate on code that is not the branch's work, met again by the next integrate
// or gate of that code. Integrate keeps the verdict the gate keeps (run-gate-rerun.cjs): its red
// prints the call that runs it again with its cause, and the green of that rerun carries the cause
// into the gate and the ship. The commands read what they do from a file outside the tree, so the
// code stays the same between two steps.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { spawnSync } = require('node:child_process');

const { BRANCH, commit, hostTree, run, write } = require('./run-check-session-fixture.cjs');
const { exceptionRecord } = require('./run-lanes-intermittent.cjs');
const { writeFile } = require('./test-write.cjs');
const lib = require('./run-lib.cjs');
const { shipReruns } = require('./run-gate-rerun.cjs');

/** Listed by integrate and finalize, by integrate alone, and by finalize alone. */
const BOTH = 'node flaky.cjs both';
const ONLY = 'node flaky.cjs only';
const LAST = 'node flaky.cjs last';
const E2E = 'node flaky.cjs e2e e2e/a.spec.ts';
const CAUSE = 'the "shared" port {8080} was taken\nby another suite';
const SAID = JSON.stringify(CAUSE);
const SIGNED = ['--cause', CAUSE, '--by', 'lead'];
const CALL = 'run\\.cjs integrate --cause "<why>" --by <who> --detach --tree \\S+, then node \\S+/run\\.cjs integrate --wait --tree \\S+';
const RERUN_LINE = new RegExp(`^if this red is not this branch's work, integrate the same code again with its cause: ${CALL}$`, 'm');
const noCause = (...commands) => `no --cause on a rerun of the red ${commands.join(', ')} on unchanged code: its green records no cause, and ship writes no exception line`;
const rerunSaid = (command, cause = SAID) => `rerun of the red ${command} on unchanged code, cause by lead: ${cause}`;

/** Each word of ../mode names a command and what it does: `both` red, `both:refuse` the wrapper's refusal, `both:<file>` a write into the tree. */
const FLAKY_JS = `const fs = require('node:fs');
const name = process.argv[2];
fs.appendFileSync('../runs', name + '\\n');
for (const word of fs.existsSync('../mode') ? fs.readFileSync('../mode', 'utf8').split(' ') : []) {
  const [who, what] = word.split(':');
  if (who !== name) continue;
  if (!what) { console.log('  1 failed ' + name); process.exit(1); }
  if (what === 'refuse') { console.log('the wrapper refused'); process.exit(1); }
  fs.appendFileSync(what, 'moved\\n');
}
`;

function host(t, more = '') {
  const f = hostTree(t, `delivery:\n  base_branch: main\nverification:\n  integrate:\n    - ${BOTH}\n    - ${ONLY}\n  finalize:\n    - ${BOTH}\n    - ${LAST}\n` +
    `  refused: "^the wrapper refused$"\n${more}`);
  git(f, 'checkout', '-q', 'main');
  write(f.tree, 'flaky.cjs', FLAKY_JS);
  write(f.tree, 'docs/readme.md', 'docs\n');
  commit(f.tree, 'the commands');
  git(f, 'checkout', '-q', '-B', BRANCH);
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  t.after(() => {
    if (before === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = before;
  });
  return f;
}

function git(f, ...args) {
  const result = spawnSync('git', args, { cwd: f.tree, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

const mode = (f, ...words) => writeFile(path.join(f.dir, 'mode'), words.join(' '));
const lines = (result) => result.out.split('\n').filter(Boolean);
/** The commands that ran since the last call. */
function ran(f) {
  const file = path.join(f.dir, 'runs');
  const names = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim().split('\n') : [];
  fs.rmSync(file, { force: true });
  return names;
}
const cacheOf = (f) => path.join(f.cache, 'specsmd-inferno', 'app');
const verdictFile = (f) => path.join(cacheOf(f), BRANCH, 'gate-verdict.json');
const verdict = (f) => JSON.parse(fs.readFileSync(verdictFile(f), 'utf8'));
const reds = (f) => (verdict(f).reds || []).map((red) => red.command);
/** Drop every green, so the next step runs each command again on the code as it stands. */
function unproven(f) {
  const greens = path.join(cacheOf(f), 'green-commands');
  for (const name of fs.readdirSync(greens).filter((entry) => /^[0-9a-f]+$/.test(entry))) fs.rmSync(path.join(greens, name));
}
const ship = (f) => {
  const out = [];
  return { ...shipReruns(f.tree, 'main', f.tree, undefined, out), out };
};

function passed(result) {
  assert.equal(result.code, 0, result.out + result.err);
  return result;
}

/** Run `step` with the named commands red, then set every command green again. */
function red(f, step, ...names) {
  mode(f, ...names);
  const result = run(f, [step]);
  assert.equal(result.code, 2, result.out + result.err);
  mode(f);
  ran(f);
  return result;
}

function refused(result, code, text) {
  assert.equal(result.code, code === 'BAD_ARGS' ? 1 : 2, result.out + result.err);
  assert.match(result.err, new RegExp(`^ERROR \\[${code}\\] ${text}`, 'm'));
}

const NO_RERUN = `no integrate command was red on this code of ${BRANCH}, so there is no cause to record: run integrate without --cause, ` +
  'run\\.cjs integrate --detach --tree \\S+, then node \\S+/run\\.cjs integrate --wait --tree \\S+$';

test('a red integrate prints its cause call, and the green of the rerun carries the cause of each red to the gate and the ship', (t) => {
  const f = host(t);
  const first = red(f, 'integrate', 'both', 'only');
  const said = lines(first);
  const builder = said.indexOf('2 of 2 integrate command(s) failed; send every failure above to the builder in one correction.');
  assert.notEqual(builder, -1, first.out);
  assert.match(said[builder + 1], RERUN_LINE);
  const log = (name) => new RegExp(`^FAIL \\d+s node flaky\\.cjs ${name} -> (\\S+/(integrate-\\d{8}T\\d{6}Z)/\\d\\.log)$`, 'm').exec(first.out);

  const again = passed(run(f, ['integrate', ...SIGNED]));
  assert.deepEqual(ran(f), ['both', 'only']);
  assert.deepEqual(lines(again).filter((line) => line.startsWith('rerun of ')), [rerunSaid(BOTH), rerunSaid(ONLY)]);
  assert.doesNotMatch(again.out, /no --cause|if this red/);
  const held = [BOTH, ONLY].map((command) => `RERUN ${command}: red in ${log('both')[2]}, cause by lead: ${SAID}`);
  assert.deepEqual(lines(again).filter((line) => line.startsWith('RERUN ')), held);

  // The gate reads the command both lists hold as unchanged, and shows the causes its greens rode in on.
  const gate = passed(run(f, ['gate']));
  assert.deepEqual(ran(f), ['last']);
  assert.match(gate.out, /^GREEN \d+s node flaky\.cjs both \(unchanged since \S+\)$/m);
  assert.deepEqual(lines(gate).filter((line) => line.startsWith('RERUN ')), held);

  const shipped = ship(f);
  assert.deepEqual(shipped.lines.map((line) => exceptionRecord(line)).map(({ command, tests, cause, by, run: from }) => ({ command, tests, cause, by, from })),
    [BOTH, ONLY].map((command) => ({ command, tests: [command], cause: CAUSE, by: 'lead', from: log('both')[2] })));
  for (const [name, line] of [['both', shipped.lines[0]], ['only', shipped.lines[1]]]) {
    assert.equal(fs.readFileSync(path.join(cacheOf(f), exceptionRecord(line).log), 'utf8'), fs.readFileSync(log(name)[1], 'utf8'));
  }
  shipped.spend();
  assert.deepEqual(ship(f).lines, []);
});

test('a rerun of integrate without a cause says what its green loses, and the gate after it reads an ordinary green', (t) => {
  const f = host(t);
  red(f, 'integrate', 'both', 'only');
  const again = passed(run(f, ['integrate']));
  assert.ok(lines(again).includes(noCause(BOTH, ONLY)), again.out);
  assert.deepEqual(reds(f), []);
  const gate = passed(run(f, ['gate']));
  assert.doesNotMatch(gate.out, /rerun|RERUN/);
  assert.deepEqual(ship(f).lines, []);
});

test('the printed call keeps the items and the --since integrate was called with', (t) => {
  const f = host(t);
  mode(f, 'both');
  const since = run(f, ['integrate', '--since', 'HEAD']);
  assert.match(since.out, /with its cause: run\.cjs integrate --since HEAD --cause "<why>" --by <who> --detach --tree \S+, then node \S+\/run\.cjs integrate --wait --tree \S+$/m);
});

test('a rerun started with --detach runs with its cause and its signer, as given', (t) => {
  const f = host(t);
  red(f, 'integrate', 'both');
  passed(run(f, ['integrate', '--detach', ...SIGNED]));
  const again = passed(run(f, ['integrate', '--wait', '--minutes', '2']));
  assert.ok(lines(again).includes(rerunSaid(BOTH)), again.out);
  assert.match(again.out, /^RERUN node flaky\.cjs both: red in integrate-\S+, cause by lead: /m);
  refused(run(f, ['integrate', '--wait', ...SIGNED]), 'BAD_ARGS', 'usage: node run\\.cjs integrate \\[--detach\\] .*never with --wait or --test');
});

test('integrate --cause is refused before any command runs when no red of its commands stands on the code, or when it is given wrongly', (t) => {
  const f = host(t);
  refused(run(f, ['integrate', ...SIGNED]), 'NO_RERUN', NO_RERUN);
  red(f, 'integrate', 'both');
  for (const args of [['--cause', 'why'], ['--by', 'lead'], ['--cause', ' ', '--by', 'lead'], ['--cause', 'why', '--by', ' '], [...SIGNED, '--test', 'a.test.mjs']]) {
    refused(run(f, ['integrate', ...args]), 'BAD_ARGS', 'usage: node run\\.cjs integrate .*--cause "<why>" --by <who> ');
  }
  write(f.tree, 'src/input.txt', 'fixed\n');
  commit(f.tree, 'the fix');
  refused(run(f, ['integrate', ...SIGNED]), 'NO_RERUN', NO_RERUN);
  assert.deepEqual(ran(f), []);
  assert.doesNotMatch(passed(run(f, ['integrate'])).out, /rerun|RERUN/);
});

test('a gate on the code an integrate command was red on is that red\'s rerun, with a cause or without one', (t) => {
  const f = host(t);
  red(f, 'integrate', 'both', 'only');
  const plain = passed(run(f, ['gate']));
  assert.ok(lines(plain).includes(noCause(BOTH)), plain.out);
  assert.deepEqual(reds(f), [ONLY], 'the red of a command only integrate runs stands');

  const other = host(t);
  const first = red(other, 'integrate', 'both');
  const taken = passed(run(other, ['gate', ...SIGNED]));
  assert.ok(lines(taken).includes(rerunSaid(BOTH)), taken.out);
  const folder = /\/(integrate-\d{8}T\d{6}Z)\/0\.log$/m.exec(first.out)[1];
  assert.ok(lines(taken).includes(`RERUN ${BOTH}: red in ${folder}, cause by lead: ${SAID}`), taken.out);
  assert.equal(ship(other).lines.length, 1);
});

test('a green step clears the reds of its own commands and keeps every other one on that code', (t) => {
  const f = host(t);
  red(f, 'gate', 'last');
  const landed = passed(run(f, ['integrate']));
  assert.doesNotMatch(landed.out, /rerun|RERUN/);
  refused(run(f, ['integrate', ...SIGNED]), 'NO_RERUN', NO_RERUN);
  assert.deepEqual(reds(f), [LAST]);
  unproven(f);
  red(f, 'integrate', 'only');
  assert.deepEqual(reds(f), [LAST, ONLY]);

  const gate = passed(run(f, ['gate', ...SIGNED]));
  assert.deepEqual(lines(gate).filter((line) => line.startsWith('rerun of ')), [rerunSaid(LAST)]);
  assert.deepEqual(reds(f), [ONLY]);
  passed(run(f, ['integrate', ...SIGNED]));
  assert.deepEqual(reds(f), []);
  assert.deepEqual(ship(f).lines.map((line) => exceptionRecord(line).command), [LAST, ONLY]);
});

test('a command the landing skips keeps its red', (t) => {
  const f = host(t, `  finalize_scopes:\n    "${ONLY}": ["docs/**"]\n`);
  write(f.tree, 'docs/readme.md', 'more docs\n');
  commit(f.tree, 'docs');
  write(f.tree, 'src/input.txt', 'two\n');
  commit(f.tree, 'source');
  red(f, 'integrate', 'only');
  const skipped = passed(run(f, ['integrate', '--since', 'HEAD~1']));
  assert.match(skipped.out, /^SKIP node flaky\.cjs only /m);
  assert.doesNotMatch(skipped.out, /rerun/);
  assert.deepEqual(reds(f), [ONLY]);
  assert.ok(lines(passed(run(f, ['integrate', ...SIGNED]))).includes(rerunSaid(ONLY)));
});

test('a command whose inputs moved is no red, and an integrate with no verdict leaves the red before it standing', (t) => {
  const f = host(t);
  mode(f, 'both:src/input.txt');
  const moved = run(f, ['integrate']);
  assert.equal(moved.code, 2, moved.out + moved.err);
  assert.match(moved.out, /verification inputs changed while the command ran/);
  assert.doesNotMatch(moved.out, /if this red/);
  assert.equal(fs.existsSync(verdictFile(f)), false);
  git(f, 'checkout', '--', '.');

  // The red one read the clean bytes, whatever the one after it wrote: the rerun on those bytes is its rerun, and so is the gate's.
  red(f, 'gate', 'last');
  unproven(f);
  mode(f, 'both', 'only:src/input.txt');
  const mixed = run(f, ['integrate']);
  assert.match(mixed.out, RERUN_LINE);
  assert.deepEqual(reds(f), [LAST, BOTH]);
  git(f, 'checkout', '--', '.');

  mode(f, 'both:refuse');
  const none = run(f, ['integrate', ...SIGNED]);
  assert.equal(none.code, 5, none.out + none.err);
  assert.doesNotMatch(none.out, /if this red/);
  assert.deepEqual(reds(f), [LAST, BOTH]);
  mode(f);
  assert.ok(lines(passed(run(f, ['integrate', ...SIGNED]))).includes(rerunSaid(BOTH)));
});

test('an integrate whose tree moved under a green leaves the red before it standing', (t) => {
  const f = host(t, `  finalize_scopes:\n    "${ONLY}": ["docs/**"]\n`);
  red(f, 'integrate', 'both');
  // The scoped one writes outside its own scope, into what the one before it read.
  write(f.tree, 'docs/readme.md', 'more docs\n');
  commit(f.tree, 'docs');
  red(f, 'integrate', 'both');
  unproven(f);
  mode(f, 'only:src/input.txt');
  const moved = run(f, ['integrate', ...SIGNED]);
  assert.equal(moved.code, 2, moved.out + moved.err);
  assert.match(moved.out, /the code changed while integrate ran/);
  assert.doesNotMatch(moved.out, /^RERUN /m);
  assert.deepEqual(reds(f), [BOTH]);
  assert.deepEqual(ship(f).lines, []);
});

test('two causes of the command on the base, given at integrate or at the gate, refuse a third at integrate until a commit names its fix', (t) => {
  const f = host(t);
  const onMain = (body) => {
    git(f, 'checkout', '-q', 'main');
    git(f, 'commit', '-q', '--allow-empty', '-m', 'an earlier landing', '-m', body);
    git(f, 'checkout', '-q', BRANCH);
  };
  const line = (from) => `exception: ${ONLY} rerun ${JSON.stringify({ command: ONLY, tests: [ONLY], cause: 'an earlier race', by: 'lead', run: from, log: 'not kept: gone before ship' })}`;
  onMain(line('integrate-20260101T000000Z'));
  red(f, 'integrate', 'only');
  const second = passed(run(f, ['integrate', ...SIGNED]));
  assert.match(second.out, /^earlier intermittent accept of node flaky\.cjs only: \w+ \S+ by lead: an earlier race$/m);

  onMain(line('gate-20260102T000000Z'));
  write(f.tree, 'src/input.txt', 'two\n');
  commit(f.tree, 'source');
  red(f, 'integrate', 'only');
  const third = run(f, ['integrate', ...SIGNED]);
  refused(third, 'INTERMITTENT_LIMIT', 'refused: node flaky\\.cjs only was accepted as intermittent 2 times on main ');
  assert.ok(third.err.includes(`"Fixes-intermittent: ${ONLY}" in its message, then run integrate again with its cause.`), third.err);
  assert.deepEqual(ran(f), []);

  onMain(`Fixes-intermittent: ${ONLY}`);
  passed(run(f, ['integrate', ...SIGNED]));
});

test('a red browser step of integrate prints the call too, and its cause reaches the gate and the ship', (t) => {
  const f = host(t, '  integrate_e2e:\n    command: node flaky.cjs e2e\n    map:\n      "src/input.txt": ["e2e/a.spec.ts"]\n');
  write(f.tree, 'src/input.txt', 'two\n');
  commit(f.tree, 'source');
  const first = red(f, 'integrate', 'e2e');
  assert.match(first.out, RERUN_LINE);
  assert.deepEqual(reds(f), [E2E]);
  const again = passed(run(f, ['integrate', ...SIGNED]));
  assert.ok(lines(again).includes(rerunSaid(E2E)), again.out);
  assert.deepEqual(ran(f), ['e2e']);
  assert.match(passed(run(f, ['gate'])).out, /^RERUN node flaky\.cjs e2e e2e\/a\.spec\.ts: red in integrate-/m);
  assert.deepEqual(ship(f).lines.map((line) => exceptionRecord(line).command), [E2E]);
});

test('a red stands while its own command reads the same, and one written before reds held that is read by the code tree hash', (t) => {
  const f = host(t, `  finalize_scopes:\n    "${LAST}": ["docs/**"]\n`);
  red(f, 'gate', 'last');
  write(f.tree, 'src/input.txt', 'two\n');
  commit(f.tree, 'outside its scope');
  const still = passed(run(f, ['gate']));
  assert.ok(lines(still).includes(noCause(LAST)), still.out);

  write(f.tree, 'docs/readme.md', 'three\n');
  commit(f.tree, 'inside its scope');
  red(f, 'gate', 'last');
  write(f.tree, 'docs/readme.md', 'four\n');
  commit(f.tree, 'inside its scope again');
  assert.doesNotMatch(passed(run(f, ['gate'])).out, /rerun/);

  const dir = path.join(path.dirname(verdictFile(f)), 'gate-20260101T000000Z');
  const old = () => writeFile(verdictFile(f), `${JSON.stringify({ hash: lib.codeTreeHash(f.tree), reds: [{ command: LAST, dir, log: path.join(dir, '1.log') }] })}\n`);
  old();
  assert.ok(lines(passed(run(f, ['gate']))).includes(noCause(LAST)));
  old();
  write(f.tree, 'src/input.txt', 'five\n');
  commit(f.tree, 'outside its scope once more');
  assert.doesNotMatch(passed(run(f, ['gate'])).out, /rerun/);
});
