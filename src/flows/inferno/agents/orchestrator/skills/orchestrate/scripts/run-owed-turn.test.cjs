'use strict';

/**
 * The call that runs the lines of a closed set that wait on a run (run-owed-turn.cjs): what each run says of its line, how long
 * that counts, and that it starts, waits and keeps out what a record does.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { BUILT, CUT, UPPER, expects, handedBack, lastOf, lines, owing, passed, recordOf, shop, status, within } = require('./run-owed-runs-fixture.cjs');
const { OLD, commit } = require('./run-correction-fixture.cjs');
const { READY, asPrintedByPath, git, printed, run, write } = require('./review-fixture.cjs');
const { QUALITY_CONFIG } = require('./run-review-quality-fixture.cjs');
const { batchTree, fakeTest, runs: builtRuns } = require('./run-mutate-fixture.cjs');
const lib = require('./run-lib.cjs');
const { keyOf } = require('./run-owed-list.cjs');
const { boundTo, owedLines } = require('./run-owed-runs.cjs');
const { mutantsDue, runsOne } = require('./run-review-due.cjs');

const BESIDE = `${QUALITY_CONFIG}${READY}`;
const runs = (record) => (record.owedRuns || []).filter((one) => one.run);
const states = (h) => within(h, (tree) => {
  const [intent] = lib.readLedger(tree).intents;
  return owedLines(tree, intent, intent.items[0]).map(({ state, words }) => (words ? `${state}: ${words}` : state));
});
const says = (result) => result.out.split('\n').filter((line) => line.startsWith('owed run ')).map((line) => line.replace(/ \(log \S+\)$/, ''));

// --- what a run says ---------------------------------------------------------------------------------------------

test('each open line runs in one call, green on the code and red on its break, and the record keeps what its run read', () => {
  const h = handedBack();
  const at = h.head();
  const ran = passed(h.review('--run-owed'));
  assert.deepEqual(says(ran), ['owed run 1 holds: a name of more than 30 letters is cut', 'owed run 2 holds: a name keeps its capitals']);
  assert.match(ran.out, /^then run\.cjs review --item a-one --tree \S+$/m);
  const [cut, upper] = runs(recordOf(h));
  const blobs = Object.fromEntries(['checks/cut.expect', 'checks/has.test.cjs', 'src/a.ts'].map((file) => [file, git(h.tree, ['rev-parse', `HEAD:${file}`])]));
  assert.deepEqual({ ...cut, log: undefined }, { run: keyOf(CUT), item: 'a-one', holds: 'yes', files: blobs, at, log: undefined });
  assert.equal(upper.run, keyOf(UPPER));
  assert.match(fs.readFileSync(cut.log, 'utf8'), /# fail 1/, 'the log is the one of the red run on the break');
  assert.deepEqual([h.head(), status(h), states(h)], [at, '', ['ran', 'ran']], 'it commits nothing and leaves nothing');
  const none = passed(h.review('--run-owed'));
  assert.equal(none.out, 'no run is owed for a-one\n');
});

test('a command that stays green on the break, or is red on the code, says the line does not hold, and its builder is next', () => {
  const h = handedBack({ owes: [{ ...CUT, test: expects('shown') }, { ...UPPER, test: expects('wrong') }, { ...CUT, says: 'a third line' }], built: { 'checks/wrong.expect': 'src/a.ts upper = never\n' } });
  const ran = passed(h.review('--run-owed'), 2);
  assert.deepEqual(says(ran), ['owed run 1 does not hold: a name of more than 30 letters is cut, its test stayed green on the break',
    'owed run 2 does not hold: a name keeps its capitals, it is red on the code as it stands', 'owed run 3 holds: a third line']);
  for (const line of lines(ran, 'owed run').slice(0, 2)) assert.ok(fs.existsSync(/ \(log (\S+)\)$/.exec(line)[1]), line);
  assert.match(ran.out, /^a line that does not hold is its builder's to correct, in the code or in the test\. first, right before the cheap builder of a-one starts: run\.cjs dispatch-log alpha --item a-one --tier cheap /m);
  assert.match(ran.out, /^once its correction is committed, run run\.cjs review --item a-one --run-owed --detach --tree \S+, then node \S+run\.cjs review --item a-one --wait --tree \S+$/m);
  assert.doesNotMatch(ran.out, /accept-dispatch/);
  const again = passed(h.review('--run-owed'), 2);
  assert.equal(says(again).length, 2, 'the one that holds does not run again');
});

test('a run without a verdict closes nothing, says why, and prints the accept that takes the line anew', () => {
  const plain = { ...UPPER, test: 'grep -q "upper = false" src/a.ts' };
  const h = handedBack({ owes: [{ ...CUT, test: 'no-such-command x' }, plain] });
  const ran = passed(h.review('--run-owed'), 3);
  const [first, second] = says(ran);
  assert.match(first, /^owed run 1 stays owed: a name of more than 30 letters is cut, the test's command was not found \(exit 127\)/);
  assert.match(second, /^owed run 2 stays owed: a name keeps its capitals, no test summary reports a failure \(exit 1\): .*check: true/);
  assert.match(states(h)[0], /^unread: its last run read nothing: the test's command was not found/);
  const [call] = lines(ran, 'owed run 1 and 2 need another break or another command: ').map((line) => line.replace(/^.*?: run\.cjs /, ''));
  const places = `[${[CUT, UPPER].map((one) => `{"item":"a-one","says":"${one.says}","file":"<path>","line":<n>,"find":"<text>","replace":"<the break>","test":"<command>"}`).join(',')}]`;
  assert.ok(call.includes(`accept-dispatch ${h.first.id} --changed-paths '${JSON.stringify(Object.keys(BUILT).sort())}' --owed-runs '${places}' --tree `), call);
  passed(h.accept(h.first.id, Object.keys(BUILT), ...owing(CUT, { ...plain, check: true })));
  assert.deepEqual(states(h), ['unrun: it never ran', 'unrun: it never ran'], 'what was said of the entry before it is gone');
  passed(h.review('--run-owed'));
});

test('a break whose text the code lost has no place, and the line beside it runs all the same', () => {
  const h = handedBack();
  h.correct({ 'src/a.ts': BUILT['src/a.ts'].replace('cut = 30', 'cut = 31') });
  const ran = passed(h.review('--run-owed'), 3);
  assert.match(says(ran)[0], /^owed run 1 stays owed: a name of more than 30 letters is cut, src\/a\.ts:3 changed, and find no longer marks one line of it$/);
  assert.match(says(ran)[1], /^owed run 2 holds: /);
  assert.equal(lines(ran, 'owed run 1 needs another break or another command: run.cjs accept-dispatch ').length, 1);
});

test('a command that is red on the code stops a shared build, and the lines beside it run again without it', (t) => {
  const f = batchTree(t, { 'src/lib.rs': 'fn x() {}\n' });
  process.env.FAKE_RUST_STATE = f.state;
  t.after(() => { delete process.env.FAKE_RUST_STATE; });
  const LIB = 'fn alpha() -> u8 { 1 }\nfn beta() -> u8 { 2 }\nfn gamma() -> u8 { 3 }\nfn delta() -> u8 { 4 }\n';
  const line = (name, n, expected = `{ ${n} }`) => ({ item: 'a-one', says: `${name} is ${n}`, file: 'src/lib.rs', line: n, find: `${n}`, replace: '9', test: fakeTest(f, name, expected) });
  const h = shop({ editable: ['src/**'] });
  h.correct({ 'src/lib.rs': LIB }, { accept: owing(line('alpha', 1), line('beta', 2, '{ 7 }'), line('gamma', 3), { ...line('delta', 4), test: `${fakeTest(f, 'delta', '{ 4 }')} > /dev/null; exit 3` }) });
  const ran = passed(h.review('--run-owed'), 2);
  assert.deepEqual(says(ran).slice(0, 3), ['owed run 1 holds: alpha is 1', 'owed run 2 does not hold: beta is 2, it is red on the code as it stands', 'owed run 3 holds: gamma is 3']);
  assert.match(ran.out, /^owed run 4 stays owed: delta is 4, no test summary reports a failure \(exit 3\)/m, 'nor does one without a verdict');
  assert.match(ran.out, /^owed run 4 needs another break or another command: /m);
  assert.deepEqual([...new Set(builtRuns(f).map(({ on }) => on))], [null, '1', '2'], 'each that is left on a switch of one build');
  assert.ok(fs.existsSync(/beta is 2, .* \(log (\S+)\)$/m.exec(ran.out)[1]));
});

// --- where it runs -----------------------------------------------------------------------------------------------

test('it runs in the tree beside, over the work of another builder, and never over uncommitted work of its own item', () => {
  const h = handedBack({ config: BESIDE, owes: [{ ...CUT, test: `pwd >> ../where; ${CUT.test}` }] });
  write(h.tree, 'docs/b.md', 'half made\n');
  write(h.tree, 'src/a.ts', `${BUILT['src/a.ts']}// half made\n`);
  const refused = passed(h.review('--run-owed'), 2);
  assert.match(refused.all, /\[DIRTY\] refusing to run what a-one owes over uncommitted work in src\/a\.ts: a run counts for the code of a commit/);
  git(h.tree, ['checkout', '-q', '--', 'src/a.ts']);
  passed(h.review('--run-owed'));
  assert.deepEqual([...new Set(fs.readFileSync(path.join(path.dirname(h.tree), 'where'), 'utf8').trim().split('\n'))], [`${fs.realpathSync(h.tree)}.proof`]);
  assert.equal(status(h), 'M docs/b.md');
});

test('without that tree the uncommitted work of another item leaves every line owed, and nothing is written down', () => {
  const h = handedBack();
  write(h.tree, 'docs/b.md', 'half made\n');
  const ran = passed(h.review('--run-owed'), 3);
  assert.deepEqual(says(ran), [CUT, UPPER].map((one, index) => `owed run ${index + 1} stays owed: ${one.says}, the tree holds uncommitted work in docs/b.md`));
  assert.deepEqual([runs(recordOf(h)), states(h)], [[], ['unrun: it never ran', 'unrun: it never ran']]);
  assert.doesNotMatch(ran.out, /accept-dispatch/);
});

// --- how long a run counts ---------------------------------------------------------------------------------------

test('a run counts while the bytes it read stand, over a rewrite of the history too, and no longer', () => {
  const h = handedBack();
  passed(h.review('--run-owed'));
  write(h.tree, 'docs/b.md', 'more docs\n');
  commit(h.tree, 'another item\n\nItem: a-two');
  git(h.tree, ['commit', '-q', '--amend', '-m', 'the same bytes under another commit']);
  assert.deepEqual(states(h), ['ran', 'ran']);
  write(h.tree, 'checks/cut.expect', `${BUILT['checks/cut.expect']}src/a.ts shown\n`);
  commit(h.tree, 'the check of one line');
  assert.deepEqual(states(h), ['stale: checks/cut.expect changed since it ran', 'ran']);
  write(h.tree, 'src/a.ts', `${BUILT['src/a.ts']}// more\n`);
  commit(h.tree, 'the file both break');
  assert.deepEqual(states(h), ['stale: checks/cut.expect and src/a.ts changed since it ran', 'stale: src/a.ts changed since it ran']);
  passed(h.review('--run-owed'));
  assert.deepEqual(states(h), ['ran', 'ran']);
});

test('a line that does not hold is open on its run until anything of the item changed, and then on that', () => {
  const h = handedBack({ owes: [{ ...CUT, test: expects('shown') }] });
  passed(h.review('--run-owed'), 2);
  git(h.tree, ['commit', '-q', '--allow-empty', '-m', 'a commit that changes nothing']);
  assert.match(states(h)[0], /^fails: its test stayed green on the break \(log \S+\)$/);
  h.correct({ 'src/a2.test.ts': '// a file no command names\n' });
  assert.deepEqual(states(h), ['stale: src/a2.test.ts changed since it ran']);
});

test('a command that names no test file is held to every test file of the item, and never to what the runner writes', () => {
  const h = handedBack({ owes: null, built: { 'src/a2.test.ts': '// its test\n', 'src/b.ts': 'export const b = 3;\n' } });
  const bound = (command) => within(h, (tree) => Object.keys(boundTo(tree, 'HEAD', { file: 'src/a.ts', test: command }, ['src/a.ts', 'src/a2.test.ts', 'src/b.ts'])));
  assert.deepEqual(bound('npm run one'), ['src/a.ts', 'src/a2.test.ts']);
  assert.deepEqual(bound('node checks/cut.expect src/b.ts'), ['checks/cut.expect', 'src/a.ts', 'src/a2.test.ts', 'src/b.ts']);
  assert.deepEqual(bound('node src/a.test.ts'), ['src/a.test.ts', 'src/a.ts'], 'one it names is enough');
  assert.deepEqual(bound('node src/a.test.ts .specs-inferno/state.yaml .specs-inferno/intents/alpha/work-items/a-one.md src nothere.ts ../x /etc/hosts'),
    ['.specs-inferno/intents/alpha/work-items/a-one.md', 'src/a.test.ts', 'src/a.ts']);
});

test('a verdict goes on the record that answers for the item, and turns no sibling back that went on by itself', () => {
  const h = shop({ editable: ['src/a.ts', 'checks/**'], files: { 'checks/has.test.cjs': require('./run-review-mutants-fixture.cjs').CHECK } });
  const log = (...items) => /^dispatch (\S+)$/m.exec(passed(h.at(['dispatch-log', 'alpha', ...items, '--tier', 'strong', '--agent', 'specsmd-inferno-builder'])).out)[1];
  const chain = log('--items', 'a-one,a-two');
  for (const [file, body] of Object.entries(BUILT)) write(h.tree, file, body);
  passed(h.accept(chain, Object.keys(BUILT), ...owing(CUT)));
  commit(h.tree, 'the chain\n\nItem: a-one\nItem: a-two');
  // A dispatch of the one the frontier had ready on its own, as it leaves the other behind.
  const alone = within(h, (tree) => require('./run-dispatch.cjs').recordDispatch(tree, { intent: 'alpha', items: ['a-two'], dispatch_id: 'alone', editable: ['docs/b.md'] })).dispatchId;
  passed(h.review('--run-owed'));
  assert.equal(runs(recordOf(h, chain)).length, 1);
  assert.deepEqual([lastOf(h).dispatchId, lastOf(h, 'a-two').dispatchId], [chain, alone]);
});

// --- as a job ----------------------------------------------------------------------------------------------------

test('started with --detach it runs as its own process, and the wait ends with what the call itself gives', () => {
  const h = handedBack({ config: BESIDE });
  const started = passed(h.review('--run-owed', '--detach'));
  assert.match(started.out, /^run of what a-one owes started pid \d+$/m);
  const waited = asPrintedByPath(h.fixture, lines(started, 'wait with:')[0]);
  assert.equal(waited.code, 0, waited.out + waited.err);
  assert.deepEqual(says(waited), ['owed run 1 holds: a name of more than 30 letters is cut', 'owed run 2 holds: a name keeps its capitals']);
  assert.deepEqual(states(h), ['ran', 'ran']);
  const none = passed(h.review('--run-owed', '--detach'));
  assert.equal(none.out, 'no run is owed for a-one\n', 'and with nothing open no process starts');
});

test('the calls a run prints go as printed, and a job that died prints the start of this one', () => {
  const h = handedBack({ owes: [{ ...CUT, test: 'no-such-command x' }], config: BESIDE });
  const job = within(h, (tree) => require('./run-review-job.cjs').recordPaths(tree, 'a-one'));
  passed(h.review('--run-owed', '--detach'));
  passed(h.review('--wait'), 3);
  // What a job killed outright leaves: its own file, and no result.
  fs.rmSync(job.result);
  const died = passed(h.review('--wait'), 2);
  assert.match(died.out, /^run of what a-one owes ended without a result, so it did not finish: pid \d+ -> /m);
  const [start] = printed(lines(died, 'start it again with:')[0], 'review --item');
  assert.deepEqual(start.slice(0, 5), ['review', '--item', 'a-one', '--run-owed', '--detach']);
  assert.equal(run(h.fixture, start).code, 0);
  passed(h.review('--wait'), 3);
});

test('misuse is refused before anything runs', () => {
  const h = handedBack();
  for (const [args, named] of [[['--reviewer', 'rev-1'], '--reviewer'], [['--quality-reviewer', 'rev-1'], '--quality-reviewer'], [['--breaker', 'rev-1'], '--breaker'], [['--wait'], '--wait'],
    [['--items', 'a-one,a-two'], '--items'], [['--green'], '--green'], [['--fold'], '--fold'], [['--clear-copies'], '--clear-copies']]) {
    const refused = passed(h.review('--run-owed', ...args), 1);
    assert.ok(refused.all.includes(`[BAD_ARGS] review takes --run-owed with --item and without ${named}: `), refused.all);
  }
  assert.match(passed(h.at(['review', '--run-owed']), 1).all, /\[BAD_ARGS\] review takes --run-owed with --item: /);
  assert.deepEqual(runs(recordOf(h)), []);
});

test('the start and the record before it know whether this one has a run', () => {
  const h = handedBack();
  const asks = (act) => within(h, (tree) => act(tree, lib.readLedger(tree).intents[0]));
  const due = () => asks((tree) => mutantsDue(tree, { item: 'a-one', run_owed: true }));
  const uses = (word) => asks((tree, intent) => runsOne(tree, intent, 'a-one', (entry) => entry.test.includes(word), true));
  assert.deepEqual([due(), uses('cut.expect'), uses('other')], [true, true, false]);
  passed(h.review('--run-owed'));
  assert.deepEqual([due(), uses('cut.expect')], [false, false]);
});

test('an old intent owes no run, whatever its record holds', () => {
  const h = handedBack({ state: OLD });
  for (const more of [[], ['--detach']]) assert.equal(passed(h.review('--run-owed', ...more)).out, 'no run is owed for a-one\n');
});
