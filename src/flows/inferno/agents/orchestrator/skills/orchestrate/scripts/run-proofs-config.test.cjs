'use strict';

// A path under .specs-inferno/ is in no proof, so a record's commit reruns no check. A check that
// reads such a path, as a parity test of the host's two configs does, names it in its own
// finalize_scopes entry with a glob that starts with .specs-inferno/, and is then keyed by it: a
// commit of the config alone that breaks the check runs it, where it used to read the green before.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { commit, configOf, hostTree, run, write } = require('./run-check-session-fixture.cjs');
const dirt = require('./run-dirt.cjs');
const lib = require('./run-lib.cjs');
const proofs = require('./run-proofs.cjs');
const { movedPaths, readTree, takes } = require('./run-tree-read.cjs');
const { reads, scopeOf } = dirt;

const PARITY = 'node scripts/parity.cjs';
const BLIND = 'node scripts/blind.cjs';
const WHOLE = 'echo whole';
const CONFIG = '.specs-inferno/config.yaml';
const CODEX = '.specs-inferno/config.codex.yaml';
const STATE = '.specs-inferno/state.yaml';
// A leading slash ties a glob to the root, and the ledger stands there: it names the config as the bare path does.
const NAMED = ['scripts/**', CONFIG, `/${CODEX}`];
/** Holds both host configs equal, as a host's parity test does; the scoped twin reads neither. */
const PARITY_JS = "const fs = require('fs');\nconst read = (name) => fs.readFileSync(`.specs-inferno/${name}`, 'utf8');\n" +
  "process.exit(read('config.yaml') === read('config.codex.yaml') ? 0 : 1);\n";

/** A host whose integrate and finalize lists hold the parity check, a check scoped beside the ledger and one with no scope. */
function host(t, scopes = { [PARITY]: NAMED, [BLIND]: ['scripts/**', '**/*.yaml'] }) {
  const commands = [PARITY, BLIND, WHOLE];
  const body = configOf({ finalize: commands, integrate: commands, session: false, scopes });
  const f = hostTree(t, body);
  write(f.tree, 'scripts/parity.cjs', PARITY_JS);
  write(f.tree, 'scripts/blind.cjs', '');
  write(f.tree, CODEX, body);
  write(f.tree, STATE, 'intents: []\n');
  commit(f.tree);
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  t.after(() => {
    if (before === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = before;
  });
  return { ...f, body };
}

const keys = (f) => [PARITY, BLIND, WHOLE].map((command) => proofs.commandProof(f.tree, lib.readConfig(f.tree), undefined, command).file);
const passed = (result) => assert.equal(result.code, 0, result.out + result.err);

/** Commit `file` with `text` after what it holds. */
function grow(f, file, text) {
  write(f.tree, file, `${fs.readFileSync(path.join(f.tree, file), 'utf8')}${text}`);
  commit(f.tree, `only ${file}`);
}

test('a commit of a config alone moves the key of the command whose scope names it, and of no other', (t) => {
  const f = host(t);
  const [parity, blind, whole] = keys(f);
  grow(f, CODEX, '# one more line\n');
  const after = keys(f);
  assert.notEqual(after[0], parity);
  assert.deepEqual(after.slice(1), [blind, whole], 'a glob that starts elsewhere takes no ledger path, and no scope takes none');

  // A record's commit moves no key: no scope names it.
  grow(f, STATE, '# a record\n');
  write(f.tree, '.specs-inferno/intents/demo/brief.md', 'a brief\n');
  commit(f.tree, 'an intent file');
  assert.deepEqual(keys(f), after);
});

for (const step of ['integrate', 'gate']) {
  test(`${step} runs the check again after a commit of the config alone, and is red when it fails`, (t) => {
    const f = host(t);
    passed(run(f, [step]));
    const still = run(f, [step]);
    passed(still);
    assert.match(still.out, /^GREEN \d+s node scripts\/parity\.cjs /m);

    grow(f, CODEX, '# config.yaml carries no such line\n');
    const red = run(f, [step]);
    assert.equal(red.code, 2, red.out + red.err);
    assert.match(red.out, /^FAIL \d+s node scripts\/parity\.cjs -> /m);
    if (step === 'gate') assert.equal(run(f, ['green']).code, 3, 'ship reads the same key');

    grow(f, CONFIG, '# config.yaml carries no such line\n');
    const fixed = run(f, [step]);
    passed(fixed);
    assert.match(fixed.out, /^PASS \d+s node scripts\/parity\.cjs$/m);
    assert.match(fixed.out, /^GREEN \d+s node scripts\/blind\.cjs /m);
    assert.match(fixed.out, /^GREEN \d+s echo whole /m);
    assert.doesNotMatch(fixed.out, /rerun|RERUN/, 'the fix of the config is a new run, not the red one again on unchanged code');
  });
}

test('an uncommitted config stops an integrate whose check names it, also beside a check with no scope', (t) => {
  const f = host(t);
  write(f.tree, CONFIG, `${f.body}# not committed\n`);
  const refused = run(f, ['integrate']);
  assert.equal(refused.code, 2, refused.out + refused.err);
  assert.match(refused.err, /^ERROR \[DIRTY\] refusing to integrate over uncommitted files a check this landing runs reads: \.specs-inferno\/config\.yaml\./m);

  const other = host(t, { [BLIND]: ['scripts/**', '**/*.yaml'] });
  write(other.tree, CODEX, `${other.body}# not committed\n`);
  assert.doesNotMatch(run(other, ['integrate']).err, /DIRTY/);
});

test('a config written while the check that names it runs voids its green, and a record written then does not', (t) => {
  const f = host(t);
  const config = lib.readConfig(f.tree);
  const once = (script) => {
    write(f.tree, 'scripts/parity.cjs', script);
    commit(f.tree, 'the check');
    const log = path.join(f.dir, 'command.log');
    fs.rmSync(log, { force: true });
    const result = proofs.runCommand(f.tree, config, undefined, PARITY, log);
    return { result: result.result, moved: result.moved, text: fs.readFileSync(log, 'utf8') };
  };
  const wrote = once(`require('fs').appendFileSync(${JSON.stringify(CODEX)}, '# late\\n');\n`);
  assert.deepEqual([wrote.result, wrote.moved], ['fail', true]);
  assert.match(wrote.text, /^written while the command ran: \.specs-inferno\/config\.codex\.yaml$/m);
  commit(f.tree, 'what the check wrote');
  assert.equal(once(`require('fs').appendFileSync(${JSON.stringify(STATE)}, '# late\\n');\n`).result, 'pass');
});

test('one predicate says what a scope takes: a reading holds the ledger paths a command or a lane names, and no scope reads one it does not name', (t) => {
  for (const [scope, file, want] of [
    [[CONFIG], CONFIG, true],
    [['.specs-inferno/*.yaml'], CODEX, true],
    [['**'], CONFIG, false],
    [['*.yaml'], CONFIG, false],
    [['**/config.yaml'], CONFIG, false],
    [['src/**', CONFIG], CODEX, false],
    [['src/**', CONFIG], 'src/a.ts', true],
    [null, CONFIG, false],
    [null, 'src/a.ts', true],
  ]) {
    assert.equal(takes(scope, file), want, `${JSON.stringify(scope)} ${file}`);
    assert.equal(reads(scope, file), want, 'an uncommitted file is read by the same rule');
  }
  // Checks together read what each reads: one with no scope adds every path outside the ledger, and takes no name away.
  const union = scopeOf([['docs/**', CONFIG], null]);
  assert.deepEqual([CONFIG, CODEX, 'src/a.ts', '.gitignore'].map((file) => reads(union, file)), [true, false, true, true]);
  assert.equal(scopeOf([['docs/**'], null]), null);

  const f = host(t);
  const lane = { verification: { smoke: { command: 'true', scope: ['src/**', STATE] } } };
  const held = (config) => [...readTree(f.tree, config).entries.keys()].filter(lib.inLedger).sort();
  assert.deepEqual(held(lib.readConfig(f.tree)), [CODEX, CONFIG]);
  assert.deepEqual(held(lane), [STATE]);
  assert.deepEqual(held({}), []);
  assert.deepEqual(held(undefined), []);

  const config = lib.readConfig(f.tree);
  const before = readTree(f.tree, config);
  grow(f, CODEX, '# moved\n');
  const after = readTree(f.tree, config);
  assert.deepEqual(movedPaths(before, after, NAMED), [CODEX]);
  assert.deepEqual(movedPaths(before, after, null), [], 'a check with no scope never sees a ledger path move');
  assert.equal(proofs.scopeHash(f.tree, NAMED, { reading: after }), proofs.scopeHash(f.tree, NAMED), 'a reading hashes as the tree it read');
  assert.equal(proofs.scopeHash(f.tree, null, { reading: after }), proofs.scopeHash(f.tree, null));
});
