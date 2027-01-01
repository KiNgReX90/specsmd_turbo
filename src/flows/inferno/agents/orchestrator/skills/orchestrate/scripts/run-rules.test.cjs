'use strict';

/**
 * Which rules an intent runs under (run-rules.cjs): the planner stamps each new intent with the version of the
 * installed flow, `check` holds it to that, and everything planned before the install stays on the rules of its day.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { execFileSync, spawnSync } = require('node:child_process');

const lib = require('./run-lib.cjs');
const writer = require('./state-transition.cjs');
const { OLD, RULES_FROM, flowRuleSince, installedVersion, isNew, rulesOf } = require('./run-rules.cjs');
const { tempDir } = require('./test-temp.cjs');
const { writeFile } = require('./test-write.cjs');

const WRITER = path.join(__dirname, 'state-transition.cjs');
const CUTOVER = '2026-03-10T09:00:00.000Z';
const BEFORE = '2026-03-10T08:59:59Z';
const AFTER = '2026-03-10T09:30:00Z';
const ADD = (id, version = RULES_FROM) => `intent ${id} has no flow: add "flow: ${version}" under its created line`;

/** One intent as the planner writes it, with the lines of `fields` under its status and an item for each of `items`. */
const entry = (id, fields = [], { status = 'pending', items = ['shelf'] } = {}) => [
  `  - id: ${id}`,
  '    title: "Gift cards"',
  `    status: ${status}`,
  ...fields.map((field) => `    ${field}`),
  '    depends_on_intents: []',
  '    # INTENT. (c) the page cannot be tested before the store lands.',
  '    work_items:',
  ...items.flatMap((item) => [`      - id: ${item}`, '        title: "One piece"', '        status: pending', '        depends_on: []']),
  '',
].join('\n');

const put = (root, rel, body) => {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  writeFile(path.join(root, rel), body, 'utf8');
};
const LOCK = '.specsmd/inferno/flow.lock';
const lockOf = (rules, version) => `${JSON.stringify({ flow: 'inferno', version, rules, files: {} })}\n`;
const RECORDED = { review: CUTOVER, triage: CUTOVER, flow: CUTOVER };

/** A host with `entries` in its ledger, beside the install record `lock`, or without one for null. */
function host(entries, lock = lockOf(RECORDED, RULES_FROM)) {
  const root = tempDir('inferno-rules-');
  const file = path.join(root, '.specs-inferno', 'state.yaml');
  put(root, '.specs-inferno/state.yaml', `intents:\n${entries.join('')}`);
  if (lock !== null) put(root, LOCK, lock);
  return { root, file };
}

/** `check` as a program, as the planner runs it. */
function checked(file, args = []) {
  const result = spawnSync(process.execPath, [WRITER, 'check', '--file', file, ...args], { encoding: 'utf8', env: { ...process.env, SPECSMD_INFERNO_JOURNAL: 'off' } });
  return { code: result.status, out: result.stdout, err: result.stderr };
}
const stampDrift = (file) => writer.check({ file }).drift.filter((one) => one.kind === 'intent-without-flow');

// --- the one reader ----------------------------------------------------------------

test('rulesOf gives the version an intent was planned under, and old for none, a lower or an unreadable one', () => {
  assert.equal(RULES_FROM, '0.1.86');
  assert.equal(OLD, 'old');
  for (const flow of ['0.1.86', '0.1.87', '0.1.100', '0.2.0', '1.0.0']) assert.equal(rulesOf({ flow }), flow);
  for (const flow of [null, undefined, '', '0.1.85', '0.1.9', '0.0.99', '0.1', '0.1.86-dev.2', 'v0.1.86', '0.1.86.1', 'inferno']) {
    assert.equal(rulesOf({ flow }), 'old', String(flow));
  }
  assert.equal(rulesOf({}), 'old');
});

test('isNew takes an intent or an item, and is false for an entry no ledger reader made', () => {
  assert.equal(isNew({ rules: '0.1.86' }), true);
  assert.equal(isNew({ rules: 'old' }), false);
  for (const none of [{}, { flow: '0.1.86' }, null, undefined]) assert.equal(isNew(none), false);
});

test('the ledger gives each intent its stamp and its rules, and each item the rules of its intent', () => {
  const { root } = host([entry('cards', ['created: 2026-04-01', 'flow: 0.1.86'], { items: ['store', 'page'] }), entry('quoted', ['flow: "0.1.90" # as installed']),
    entry('before', ['created: 2026-01-01']), entry('lower', ['flow: 0.1.85'])]);
  const ledger = lib.readLedger(root);
  assert.deepEqual(ledger.intents.map(({ id, flow, rules }) => [id, flow, rules]),
    [['cards', '0.1.86', '0.1.86'], ['quoted', '0.1.90', '0.1.90'], ['before', null, 'old'], ['lower', '0.1.85', 'old']]);
  assert.deepEqual(ledger.intents.map((intent) => intent.items.map((item) => item.rules)), [['0.1.86', '0.1.86'], ['0.1.90'], ['old'], ['old']]);
  const shown = lib.readLedger(root, `intents:\n${entry('cards', ['flow: 0.1.86'])}`);
  assert.deepEqual(shown.intents.map(({ rules, items }) => [rules, items[0].rules]), [['0.1.86', '0.1.86']], 'a ledger as git shows one');
});

test('an item appended to an old intent reads old, whatever it says of itself', () => {
  const { root, file } = host([entry('cards', ['created: 2026-01-01'], { status: 'in_progress' })]);
  writeFile(file, `${fs.readFileSync(file, 'utf8').trimEnd()}
      - id: appended
        title: "One piece more"
        status: pending
        created: 2026-04-01
        flow: 0.1.86
        depends_on: [shelf]
`, 'utf8');
  const [intent] = lib.readLedger(root).intents;
  assert.deepEqual(intent.items.map(({ id, rules }) => [id, rules]), [['shelf', 'old'], ['appended', 'old']]);
  assert.deepEqual(intent.items.map(isNew), [false, false]);
  assert.deepEqual(stampDrift(file), []);
});

// --- the stamp ---------------------------------------------------------------------

test('check refuses a new entry without a stamp and prints the line that ends it', () => {
  const { file } = host([entry('cards', [`created: ${AFTER}`])]);
  const refused = checked(file, ['--intent', 'cards']);
  assert.equal(refused.code, 1, refused.err);
  assert.equal(refused.out, `DRIFT cards: ${ADD('cards')}\n`);
  assert.deepEqual(stampDrift(file), [{ intent: 'cards', kind: 'intent-without-flow', detail: ADD('cards') }]);

  const [, line] = /add "(.+)" under its created line/.exec(refused.out);
  writeFile(file, fs.readFileSync(file, 'utf8').replace(/^( *)created: .*$/m, `$&\n$1${line}`), 'utf8');
  const passed = checked(file, ['--intent', 'cards']);
  assert.deepEqual([passed.code, passed.out], [0, 'ledger consistent across 1 intent(s)\n']);
  assert.equal(lib.readLedger(path.dirname(path.dirname(file))).intents[0].rules, RULES_FROM);
});

test('the refusal is per entry, from the moment of the install on, and for one without items too', () => {
  const { file } = host([entry('before', [`created: ${BEFORE}`]), entry('at', [`created: ${CUTOVER}`]), entry('later', ['created: 2026-03-11']),
    entry('bare', [`created: ${AFTER}`], { items: [] })]);
  assert.deepEqual(stampDrift(file).map((one) => one.intent), ['at', 'later', 'bare']);
});

test('an old intent goes through check as it did: planned before the install, claimed, undated, or on the day without a time', () => {
  const old = {
    before: entry('cards', [`created: ${BEFORE}`]),
    claimed: entry('cards', [`created: ${AFTER}`], { status: 'in_progress' }),
    parked: entry('cards', [`created: ${AFTER}`], { status: 'blocked' }),
    'its day without a time': entry('cards', ['created: 2026-03-10']),
    'a flow of the host\'s own': entry('cards', [`created: ${BEFORE}`, 'flow: checkout']),
  };
  for (const [when, text] of Object.entries(old)) {
    const result = checked(host([text]).file, ['--intent', 'cards']);
    assert.deepEqual([result.code, result.out], [0, 'ledger consistent across 1 intent(s)\n'], when);
  }
  for (const fields of [[], ['created: soon']]) assert.deepEqual(stampDrift(host([entry('undated', fields)]).file), []);
});

test('a host whose lock holds no moment for the stamp refuses nothing and says why the intent reads old', () => {
  const NOTE = 'rules: old, since flow.lock records no flow cutover: reinstall the flow\n';
  for (const [when, lock] of Object.entries({ 'no lock': null, 'an older lock': lockOf({ triage: CUTOVER }, '0.1.85'), 'an empty lock': 'null', 'no JSON': '{' })) {
    const { root, file } = host([entry('cards', [`created: ${AFTER}`])], lock);
    const result = checked(file, ['--intent', 'cards']);
    assert.deepEqual([result.code, result.out], [0, `ledger consistent across 1 intent(s)\n${NOTE}`], when);
    assert.equal(lib.readLedger(root).intents[0].rules, 'old', when);
    assert.equal(JSON.parse(checked(file, ['--json']).out).rules, NOTE.slice('rules: '.length, -1), when);
  }
  const silent = host([entry('stamped', [`created: ${AFTER}`, 'flow: 0.1.86']), entry('claimed', [], { status: 'in_progress' })], null);
  assert.doesNotMatch(checked(silent.file).out, /^rules:/m, 'nothing here waits for a stamp');
});

test('a stamp that is no version, or one that would buy the old rules, is refused on a new entry', () => {
  const PUT = `put "flow: ${RULES_FROM}" in its place`;
  for (const [flow, why] of [['inferno', 'is no version of three numbers'], ['0.1.86-dev.2', 'is no version of three numbers'], ['', 'is no version of three numbers'],
    ['0.1.85', `is from before ${RULES_FROM} and would keep it on the old rules`]]) {
    const { file } = host([entry('cards', [`created: ${AFTER}`, `flow: ${flow}`])]);
    assert.deepEqual(stampDrift(file).map((one) => one.detail), [`intent cards has flow "${flow}", which ${why}: ${PUT}`]);
    assert.equal(checked(file).code, 1);
  }
});

test('a stamp of another version than the installed one passes, since a host installs again while an intent waits', () => {
  for (const flow of ['0.1.86', '0.1.88', '0.2.0']) {
    assert.deepEqual(stampDrift(host([entry('cards', [`created: ${AFTER}`, `flow: ${flow}`])], lockOf(RECORDED, '0.1.87')).file), [], flow);
  }
});

test('the stamp and the date are read in every spelling a ledger holds', () => {
  for (const created of [`"${AFTER}"`, `${AFTER} # planned by hand`, '2026-03-10T10:30:00+01:00', '2026-03-12 08:00']) {
    assert.deepEqual(stampDrift(host([entry('cards', [`created: ${created}`])]).file).map((one) => one.detail), [ADD('cards')], created);
  }
  assert.deepEqual(stampDrift(host([entry('cards', ['created: 2026-03-10T09:30:00+01:00'])]).file), [], 'half past eight where the lock counts');

  const crlf = (fields) => {
    const made = host([entry('cards', fields)]);
    writeFile(made.file, fs.readFileSync(made.file, 'utf8').replace(/\n/g, '\r\n'), 'utf8');
    return made;
  };
  assert.deepEqual(stampDrift(crlf([`created: ${AFTER}`]).file).map((one) => one.detail), [ADD('cards')]);
  const stamped = crlf([`created: ${AFTER}`, 'flow: 0.1.86']);
  assert.deepEqual(stampDrift(stamped.file), []);
  assert.equal(lib.readLedger(stamped.root).intents[0].rules, '0.1.86');
});

test('a stamp deeper in an entry, in its note or under an item, is none of the intent', () => {
  const { root, file } = host([`${entry('cards', [`created: ${AFTER}`, 'comment: |', '  flow: 0.1.86']).trimEnd()}\n        flow: 0.1.86\n`]);
  assert.deepEqual(stampDrift(file).map((one) => one.detail), [ADD('cards')]);
  assert.equal(lib.readLedger(root).intents[0].rules, 'old');
});

// --- the version a host installed --------------------------------------------------

test('the line names the three numbers of the installed version, and the first of the new rules where those are lower', () => {
  for (const [version, stamp] of [['0.1.86', '0.1.86'], ['0.1.91', '0.1.91'], ['0.1.91-dev.3', '0.1.91'], ['0.1.80-dev.12', '0.1.86'], ['0.1.85', '0.1.86'],
    ['unknown', '0.1.86'], [undefined, '0.1.86']]) {
    const { root, file } = host([entry('cards', [`created: ${AFTER}`])], lockOf(RECORDED, version));
    assert.equal(installedVersion(root), stamp, version);
    assert.deepEqual(stampDrift(file).map((one) => one.detail), [ADD('cards', stamp)], version);
  }
  assert.equal(installedVersion(host([], lockOf({ triage: CUTOVER }, '0.1.85')).root), '0.1.85', 'a lock without the moment says what it installed');
  assert.equal(installedVersion(host([], null).root), null);
});

/** A host in git, and a worktree of it, each with the lock it is given. */
function linked(primaryLock, ownLock) {
  const { root } = host([entry('cards', [`created: ${AFTER}`])], null);
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd: root, stdio: 'ignore' });
  git('init', '-q', '-b', 'main');
  git('config', 'maintenance.auto', 'false');
  git('add', '-A');
  git('commit', '-qm', 'init');
  const tree = path.join(tempDir('inferno-rules-tree-'), 'run');
  git('worktree', 'add', '-q', '-b', 'run', tree);
  if (primaryLock) put(root, LOCK, primaryLock);
  if (ownLock) put(tree, LOCK, ownLock);
  return { root, tree, file: path.join(tree, '.specs-inferno', 'state.yaml') };
}

test('a worktree reads the lock of the primary checkout first, and its own where that one records no moment', () => {
  const newer = '2026-03-12T00:00:00.000Z';
  const both = linked(lockOf(RECORDED, '0.1.90'), lockOf({ flow: newer }, '0.1.88'));
  assert.equal(flowRuleSince(both.file), Date.parse(CUTOVER));
  assert.deepEqual(stampDrift(both.file).map((one) => one.detail), [ADD('cards', '0.1.90')]);

  const own = linked(lockOf({ triage: CUTOVER }, '0.1.85'), lockOf(RECORDED, '0.1.88'));
  assert.equal(flowRuleSince(own.file), Date.parse(CUTOVER));
  assert.deepEqual(stampDrift(own.file).map((one) => one.detail), [ADD('cards', '0.1.88')], 'the version comes from the lock that holds the moment');
  assert.equal(flowRuleSince(linked(null, null).file), null);
});

// --- the other writers -------------------------------------------------------------

test('every writer of the ledger leaves the stamp as the planner wrote it', () => {
  const STAMP = '    flow: 0.1.86 # planned under it';
  const NOW = '2026-04-02T12:00:00Z';
  const { root, file } = host([entry('cards', ['created: 2026-04-01', STAMP.trim()], { items: ['store', 'page', 'later'] })]);
  put(root, '.specs-inferno/intents/cards/reviews/store.yaml', 'item: store\nverdict: clean\nfiles: [src/store.ts]\nfindings: []\n');
  const stamps = (at = file) => fs.readFileSync(at, 'utf8').split('\n').filter((line) => /flow:/.test(line));
  const call = (name, options = {}) => {
    const result = writer[name]({ file, intent: 'cards', now: NOW, ...options });
    assert.equal(result.changed, true, name);
    assert.deepEqual(stamps(), [STAMP], name);
  };
  const reviewed = (item) => call('reviewItem', { item, verdict: 'clean', files_hash: 'a'.repeat(64), tier: 'cheap', commit: 'abc1234' });

  call('blockIntent', { reason: 'waits on the paper of the cards' });
  call('unblockIntent');
  call('claimIntent', { run: 'inferno-intent/cards-20260402T120000Z' });
  call('unclaimIntent');
  call('claimIntent', { run: 'inferno-intent/cards-20260402T120000Z' });
  call('rewireItem', { item: 'page', depends_on: 'store', reason: 'the page reads the store' });
  call('deferItem', { item: 'later', reason: 'waits for the next season' });
  for (const item of ['store', 'page']) {
    reviewed(item);
    call('completeItem', { item, proof: 'abc1234' });
  }
  call('closeIntent');
  assert.equal(writer.archiveIntent({ file, intent: 'cards', now: NOW }).changed, true);
  assert.deepEqual([stamps(), stamps(path.join(root, '.specs-inferno/archive/state.yaml'))], [[], [STAMP]]);
});
