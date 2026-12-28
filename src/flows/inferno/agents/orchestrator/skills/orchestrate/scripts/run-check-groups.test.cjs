'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const lib = require('./run-lib.cjs');
const { checkRounds } = require('./run-check-session.cjs');
const {
  branchFile, calls, commit, configOf, git, host, proven, refuse, run, started, step, steps, wrapped, write,
} = require('./run-check-groups-fixture.cjs');

// Integrate and the gate ran their commands one after another in one host session, so a run took the
// sum of its suites where two of them could run side by side: one integrate of a compiled group and a
// scripted group took 19 to 24 minutes where the longer of the two took 12. `verification.groups`
// names the commands that belong together, and each group runs beside the others, in a host session of
// its own, each command with its own proof, keyed as without the key.

const integrate = (f, ...args) => run(f, 'integrate', '--tree', f.tree, ...args);
const gate = (f, ...args) => run(f, 'gate', '--tree', f.tree, ...args);
const verdictLines = (result) => result.out.split('\n').filter((line) => /^(PASS|GREEN|FAIL|SKIP|NO VERDICT) /.test(line)).map((line) => line.replace(/ \d+s /, ' ').replace(/ (->|\().*/, ''));
const [ONE, TWO, THREE, FOUR] = [step('one', 'meet', 'two'), step('two', 'meet', 'one'), step('three', 'meet', 'four'), step('four', 'meet', 'three')];
/** Two groups whose commands stand between each other in the list. */
const PAIRS = { rust: [ONE, THREE], node: [TWO, FOUR] };
const LISTED = [ONE, TWO, THREE, FOUR];

for (const [name, call, key] of [['an integrate', integrate, 'integrate'], ['a gate', gate, 'finalize']]) {
  test(`${name} runs its groups side by side, each command with its own proof, and prints them in the config's order`, (t) => {
    const f = host(t, { [key]: LISTED, groups: PAIRS });
    const result = call(f);
    assert.equal(result.code, 0, result.out + result.err);
    assert.deepEqual(verdictLines(result), LISTED.map((command) => `PASS ${command}`));
    assert.deepEqual(proven(f), [...LISTED].sort());

    // The proofs are keyed as without the key: the same step without it reads all four green and runs nothing.
    write(f.tree, '.specs-inferno/config.yaml', configOf({ [key]: LISTED }));
    commit(f.tree, 'no groups');
    const again = call(f);
    assert.equal(again.code, 0, again.out + again.err);
    assert.deepEqual(verdictLines(again), LISTED.map((command) => `GREEN ${command}`));
    assert.equal(started(f).length, 4);
  });

  test(`${name} opens one session per group, each command and the close with its group's name, after the plain commands' own`, (t) => {
    const plain = wrapped(step('plain'));
    const [a, b, c] = [wrapped(ONE), wrapped(TWO), wrapped(step('last'))];
    const f = host(t, { [key]: [a, plain, b, c], groups: { rust: [a], node: [b, c] }, session: true });
    const result = call(f);
    assert.equal(result.code, 0, result.out + result.err);
    const logged = calls(f);
    assert.deepEqual(logged.filter((entry) => entry.group === null).map((entry) => entry.mode), ['open', 'run', 'close']);
    assert.ok(logged.slice(0, 3).every((entry) => entry.group === null), 'the plain session closed before a group opened its own');
    assert.deepEqual(logged.filter((entry) => entry.group === 'rust').map((entry) => entry.mode), ['open', 'run', 'close']);
    assert.deepEqual(logged.filter((entry) => entry.group === 'node').map((entry) => entry.mode), ['open', 'run', 'run', 'close']);
    assert.equal(new Set(logged.map((entry) => entry.session)).size, 3);
    for (const group of [null, 'rust', 'node']) assert.equal(new Set(logged.filter((entry) => entry.group === group).map((entry) => entry.session)).size, 1);
    assert.deepEqual(fs.readdirSync(branchFile(f, 'check-sessions')), [], 'no session is left recorded open');
  });
}

test('without the key one session runs every command in list order and no command reads a group', (t) => {
  const commands = [wrapped(step('one')), step('here'), wrapped(step('two'))];
  const f = host(t, { integrate: commands, session: true });
  const result = integrate(f);
  assert.equal(result.code, 0, result.out + result.err);
  assert.deepEqual(started(f), ['one', 'here', 'two']);
  assert.deepEqual(calls(f).map((entry) => [entry.mode, entry.group]), [['open', null], ['run', null], ['run', null], ['close', null]]);
});

test('a command no group names runs to its end before the first command of either group starts, wherever the list has it', (t) => {
  const f = host(t, { integrate: [ONE, step('install'), TWO, step('check')], groups: { rust: [ONE], node: [TWO] } });
  const result = integrate(f);
  assert.equal(result.code, 0, result.out + result.err);
  assert.deepEqual(steps(f).slice(0, 4).map((entry) => `${entry.name} ${entry.at}`), ['install start', 'install end', 'check start', 'check end']);
});

test('integrate: a red of a plain command and a red in a group are named in one result, and everything else ran and keeps its proof', (t) => {
  const lint = step('lint', 'red', 'lint');
  const red = step('one', 'red', 'two');
  const after = step('after');
  const f = host(t, { integrate: [lint, red, TWO, after], groups: { rust: [red, after], node: [TWO] } });
  const result = integrate(f);
  assert.equal(result.code, 2, result.out + result.err);
  assert.deepEqual(verdictLines(result), [`FAIL ${lint}`, `FAIL ${red}`, `PASS ${TWO}`, `PASS ${after}`]);
  assert.match(result.out, /one found a mistake/);
  assert.match(result.out, /2 of 4 integrate command\(s\) failed; send every failure above to the builder in one correction\./);
  assert.deepEqual(proven(f), [TWO, after].sort());
  assert.deepEqual(JSON.parse(fs.readFileSync(branchFile(f, 'gate-verdict.json'), 'utf8')).reds.map((entry) => entry.command), [lint, red]);
});

test('a gate starts no group after a red of a plain command', (t) => {
  const f = host(t, { finalize: [ONE, step('install', 'red', 'install'), TWO], groups: { rust: [ONE], node: [TWO] } });
  const result = gate(f);
  assert.equal(result.code, 2, result.out + result.err);
  assert.deepEqual(verdictLines(result), [`FAIL ${step('install', 'red', 'install')}`]);
  assert.deepEqual(started(f), ['install']);
});

test('a gate: a red stops its own group at once, and the other after the command it runs, whose proof stands', (t) => {
  const red = step('one', 'red', 'two');
  // It goes on until the red's process has written its end, and then some, so the group beside it is still at work.
  const slow = 'node step.cjs two ok && until grep -q \'"name":"one","at":"end"\' ../steps.log; do sleep 0.05; done; sleep 1.5';
  const f = host(t, { finalize: [red, step('three'), slow, step('four')], groups: { rust: [red, step('three')], node: [slow, step('four')] } });
  const result = gate(f);
  assert.equal(result.code, 2, result.out + result.err);
  assert.deepEqual(verdictLines(result), [`FAIL ${red}`, `PASS ${slow}`]);
  assert.deepEqual(started(f).sort(), ['one', 'two']);
  assert.deepEqual(proven(f), [slow]);
});

test('a gate whose groups are both red writes both into its verdict, and the next gate on that code names both', (t) => {
  const [red, other] = [step('one', 'red', 'two'), step('two', 'red', 'one')];
  const f = host(t, { finalize: [red, other], groups: { rust: [red], node: [other] } });
  const result = gate(f);
  assert.equal(result.code, 2, result.out + result.err);
  assert.deepEqual(verdictLines(result), [`FAIL ${red}`, `FAIL ${other}`]);
  assert.deepEqual(JSON.parse(fs.readFileSync(branchFile(f, 'gate-verdict.json'), 'utf8')).reds.map((entry) => entry.command), [red, other]);
  assert.match(gate(f).out, new RegExp(`no --cause on a rerun of the red ${red}, ${other} on unchanged code`));
});

for (const [name, call, key] of [['integrate', integrate, 'integrate'], ['the gate', gate, 'finalize']]) {
  test(`${name}: a file one group writes inside another's scope ends the step as moved, with no proof for the command that read it`, (t) => {
    const reader = 'node step.cjs reader hold';
    const writer = 'node step.cjs writer write src/a.txt reader';
    const f = host(t, { [key]: [reader, writer], groups: { rust: [reader], node: [writer] }, scopes: { [reader]: ['src/**'], [writer]: ['docs/**'] } });
    const result = call(f);
    assert.equal(result.code, 2, result.out + result.err);
    assert.match(result.out, new RegExp(`^FAIL \\d+s ${reader} -> `, 'm'));
    assert.deepEqual(proven(f), [writer]);
    const log = fs.readFileSync(/^FAIL .* -> (\S+)/m.exec(result.out)[1], 'utf8');
    assert.match(log, /^written while the command ran: src\/a\.txt$/m);
    assert.match(log, /^group node of this step ran beside it: a command that writes what another group reads belongs before the groups, so leave it out of verification\.groups$/m);
    assert.doesNotMatch(log, /running in the tree then/, 'the step does not name itself as another step');
    assert.match(result.out, key === 'finalize' ? /^the code changed while the gate ran\. Re-run the gate\.$/m : /run integrate again before you send /);
    // A moved run is no verdict, so it is no red a later step would run again.
    assert.ok(!fs.existsSync(branchFile(f, 'gate-verdict.json')));
  });
}

test('a refusal inside a group is the step\'s own, once every group ended, and the reds beside it are named', (t) => {
  const breaks = 'cp bad.yaml .specs-inferno/config.yaml';
  const red = step('one', 'red', 'one');
  const f = host(t, { integrate: [breaks, red], groups: { rust: [breaks], node: [red] } });
  write(f.tree, 'bad.yaml', 'verification:\n  merge_slot: maybe\n');
  commit(f.tree, 'a config no step reads');
  const result = integrate(f);
  assert.equal(result.code, 2, result.out + result.err);
  assert.match(result.err, new RegExp(`^ERROR \\[BAD_CONFIG\\] .*; ${red} failed beside it -> \\S+/1\\.log$`, 'm'));
  assert.ok(!fs.existsSync(branchFile(f, 'gate-verdict.json')));
});

test('a write in a group\'s scope after its last command moves the step at its end', (t) => {
  const reader = step('reader');
  const writer = step('writer', 'late', 'src/a.txt', 'reader');
  const f = host(t, { integrate: [reader, writer], groups: { rust: [reader], node: [writer] }, scopes: { [reader]: ['src/**'], [writer]: ['docs/**'] } });
  const result = integrate(f);
  assert.equal(result.code, 2, result.out + result.err);
  assert.match(result.out, /the code changed while integrate ran\. Re-run integrate\./);
});

test('a scoped command the landing never touched is skipped in its place, and a group of only such commands starts nothing', (t) => {
  const [skipped, other] = [step('skipped'), step('other')];
  const f = host(t, { integrate: [skipped, ONE, other, TWO], groups: { rust: [skipped, other], node: [ONE], docs: [TWO] }, scopes: { [skipped]: ['lib/**'], [other]: ['lib/**'] } });
  const result = integrate(f);
  assert.equal(result.code, 0, result.out + result.err);
  assert.deepEqual(verdictLines(result), [`SKIP ${skipped}`, `PASS ${ONE}`, `SKIP ${other}`, `PASS ${TWO}`]);
  assert.deepEqual(started(f).sort(), ['one', 'two']);
  const kept = fs.readdirSync(branchFile(f, '.'), { recursive: true }).map((file) => path.basename(file)).filter((file) => /^\d-\w+\.json$/.test(file));
  assert.deepEqual(kept.sort(), ['0-node.json', '1-docs.json'], 'no process is started for the group with nothing to run');
});

const BROWSER = (command) => `  integrate_e2e:\n    full: ${command}\n    full_when: ["src/**"]\n    map: {}\n`;

test('the browser step runs once every group passed, in a session of its own with no group, and not at all beside a red', (t) => {
  const browser = wrapped(step('browser'));
  const commands = [wrapped(ONE), wrapped(TWO)];
  const groups = { rust: [commands[0]], node: [commands[1]] };
  const f = host(t, { integrate: commands, groups, session: true, extra: BROWSER(browser) });
  const result = integrate(f);
  assert.equal(result.code, 0, result.out + result.err);
  assert.deepEqual(verdictLines(result), [...commands, browser].map((command) => `PASS ${command}`));
  assert.deepEqual(calls(f).slice(-3).map((entry) => [entry.mode, entry.group]), [['open', null], ['run', null], ['close', null]]);
  assert.equal(started(f).at(-1), 'browser');

  const red = step('one', 'red', 'two');
  const g = host(t, { integrate: [red, TWO], groups: { rust: [red], node: [TWO] }, extra: BROWSER(step('browser')) });
  assert.equal(integrate(g).code, 2);
  assert.ok(!started(g).includes('browser'));
});

const REFUSED = "  refused: '^the wrapper refused$'\n";

test('a check the wrapper refused runs once more in a fresh session of its own group, and the other group opens one', (t) => {
  const commands = [wrapped(ONE), wrapped(TWO)];
  const f = host(t, { integrate: commands, groups: { rust: [commands[0]], node: [commands[1]] }, session: true, extra: REFUSED });
  refuse(f, 'open', 'rust', 1);
  const result = integrate(f);
  assert.equal(result.code, 0, result.out + result.err);
  assert.deepEqual(verdictLines(result), commands.map((command) => `PASS ${command}`));
  const opens = calls(f).filter((entry) => entry.mode === 'open');
  assert.deepEqual(opens.map((entry) => entry.group).sort(), ['node', 'rust', 'rust']);
  assert.equal(new Set(opens.map((entry) => entry.session)).size, 3);
});

for (const [name, call, key] of [['integrate', integrate, 'integrate'], ['the gate', gate, 'finalize']]) {
  test(`${name}: a check its group's wrapper refused twice is no verdict, and the other group's proof stands`, (t) => {
    const commands = [wrapped(step('one')), wrapped(step('two'))];
    const f = host(t, { [key]: commands, groups: { rust: [commands[0]], node: [commands[1]] }, session: true, extra: REFUSED });
    refuse(f, 'open', 'rust', 2);
    const result = call(f);
    assert.equal(result.code, 5, result.out + result.err);
    assert.deepEqual(verdictLines(result), [`NO VERDICT ${commands[0]}`, `PASS ${commands[1]}`]);
    assert.match(result.out, /1 of 2 (integrate|finalize) check\(s\) got no verdict/);
    assert.deepEqual(proven(f), [commands[1]]);
  });
}

test('a gate: a refused check beside another group\'s red is not run again, and the gate ends red', (t) => {
  // The red waits for the other group's run, since one that ends before it leaves that check nothing to refuse.
  const red = `until grep -qs '"mode":"run"' ../calls.log; do sleep 0.05; done; ${step('red', 'red', 'red')}`;
  // The refusal waits for the red's end, so the second run would start after it.
  const slow = wrapped("until grep -q '\"name\":\"red\",\"at\":\"end\"' ../steps.log; do sleep 0.05; done; sleep 1.5; echo the wrapper refused; exit 3");
  const f = host(t, { finalize: [red, slow], groups: { rust: [red], node: [slow] }, session: true, extra: REFUSED });
  const result = gate(f);
  assert.equal(result.code, 2, result.out + result.err);
  assert.equal(calls(f).filter((entry) => entry.mode === 'run').length, 1);
  assert.equal(calls(f).filter((entry) => entry.mode === 'close').length, 1);
});

test('a stop that lands between a refusal and its second run keeps the refusal, and runs nothing more', (t) => {
  const f = host(t, { integrate: [ONE] });
  let [halted, ran, rounds] = [false, 0, 0];
  const { value, refused } = checkRounds(f.tree, lib.readConfig(f.tree), f.dir, (check) => {
    rounds += 1;
    // The other group ends red while this one opens the session of its second round.
    halted = rounds > 1;
    return check('one', () => {
      ran += 1;
      return { command: ONE, result: 'refused' };
    });
  }, { group: 'rust', halted: () => halted });
  assert.deepEqual([rounds, ran, value && value.result, refused.length], [2, 1, 'refused', 1]);
});

test('a session a group\'s close left open says so beside the result', (t) => {
  const commands = [wrapped(ONE), wrapped(TWO)];
  const f = host(t, { integrate: commands, groups: { rust: [commands[0]], node: [commands[1]] }, session: true });
  refuse(f, 'close', 'node', 1);
  const result = integrate(f);
  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, /the close of the host session failed \(exit 3 -> \S+-close\.log\); close it on the host/);
});

test('the journal holds each check of each group on the line of the call', (t) => {
  const f = host(t, { integrate: [step('plain'), ONE, TWO], groups: { rust: [ONE], node: [TWO] } });
  assert.equal(integrate(f).code, 0);
  const dir = path.join(f.cache, 'specsmd-inferno', 'app', 'journal');
  const entries = fs.readdirSync(dir).flatMap((name) => fs.readFileSync(path.join(dir, name), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line)));
  const calls = entries.filter((entry) => entry.event === 'call');
  assert.equal(calls.length, 1, 'a group writes no line of its own');
  assert.deepEqual(calls[0].checks.map((check) => [check.command, check.exit]), [[step('plain'), 0], [ONE, 0], [TWO, 0]]);
});

test('an uncommitted file a group\'s command reads is refused before any group starts', (t) => {
  const f = host(t, { integrate: [ONE, TWO], groups: { rust: [ONE], node: [TWO] } });
  write(f.tree, 'src/a.txt', 'an edit\n');
  const result = integrate(f);
  assert.equal(result.code, 2, result.out + result.err);
  assert.match(result.err, /DIRTY/);
  assert.deepEqual(started(f), []);
});

test('verification.groups this runner cannot use is refused with the key and the file, and a --config file inherits a usable one', (t) => {
  const lists = { integrate: [ONE, TWO], finalize: [THREE] };
  const f = host(t, { ...lists, groups: { rust: [ONE] } });
  const refused = (block, said) => {
    write(f.dir, 'bad.yaml', `${configOf(lists)}${block}`);
    assert.throws(() => lib.readConfig(f.tree, path.join(f.dir, 'bad.yaml')), (error) =>
      error.code === 'BAD_CONFIG' && said.test(error.message) && error.message.includes(path.join(f.dir, 'bad.yaml')));
  };
  const shape = /^verification\.groups in \S+ must be a map from a group's name/;
  for (const block of ['  groups:\n', '  groups: on\n', `  groups: ["${ONE}"]\n`, `  groups:\n    rust: ${ONE}\n`, '  groups:\n    rust: []\n', '  groups:\n    rust: [" "]\n', `  groups:\n    "a b": ["${ONE}"]\n`]) {
    refused(block, shape);
  }
  refused(`  groups:\n    rust: ["${ONE}"]\n    node: ["${TWO}", "${ONE}"]\n`, new RegExp(`^verification\\.groups in \\S+ names "${ONE}" twice, in rust and in node: a command belongs to one group\\.$`));
  refused(`  groups:\n    rust: ["${ONE}", "${ONE}"]\n`, /twice, in rust and in rust/);
  refused('  groups:\n    rust: ["echo other"]\n', /^verification\.groups "echo other" in \S+ names no command in verification\.finalize or verification\.integrate: list one verbatim or remove it\.$/);
  // One group may hold commands of both lists.
  write(f.dir, 'both.yaml', `${configOf(lists)}  groups:\n    rust: ["${ONE}", "${THREE}"]\n`);
  assert.deepEqual(lib.readConfig(f.tree, path.join(f.dir, 'both.yaml')).verification.groups, { rust: [ONE, THREE] });
  // Inherited, a group may name a command the file does not run; its own block wins.
  write(f.dir, 'other.yaml', 'verification:\n  integrate:\n    - echo other\n');
  assert.deepEqual(lib.readConfig(f.tree, path.join(f.dir, 'other.yaml')).verification.groups, { rust: [ONE] });
  write(f.dir, 'own.yaml', 'verification:\n  integrate:\n    - echo other\n  groups:\n    mine: ["echo other"]\n');
  assert.deepEqual(lib.readConfig(f.tree, path.join(f.dir, 'own.yaml')).verification.groups, { mine: ['echo other'] });
});

test('the groups lines the config example documents read as the key this runner takes', (t) => {
  const example = fs.readFileSync(path.join(__dirname, '../../../config.example.yaml'), 'utf8');
  const at = example.indexOf('\n  # groups:');
  assert.ok(at > 0 && at < example.indexOf('\ndoubles:'), 'the groups lines sit in the verification block');
  const all = example.slice(at + 1).split('\n');
  const block = all.slice(0, all.findIndex((line, index) => index > 0 && !line.startsWith('  #   ')))
    .map((line) => line.replace(/^ {2}# /, '  ').replace(/\s+# .*$/, '')).join('\n');
  const f = host(t, `verification:\n  finalize:\n    - npm run check\n    - cargo test --workspace\n    - npm run test:e2e\n${block}\n`);
  assert.deepEqual(lib.readConfig(f.tree).verification.groups, { rust: ['cargo test --workspace'], node: ['npm run test:e2e'] });
});

test('a fold of the base is done before the groups start, and each group reads the folded tree', (t) => {
  const reads = (name) => `node step.cjs ${name} ok && grep -q folded docs/base.txt`;
  const commands = [reads('one'), reads('two')];
  const f = host(t, { integrate: commands, groups: { rust: [commands[0]], node: [commands[1]] } });
  git(f.tree, 'checkout', '-q', 'main');
  write(f.tree, 'docs/base.txt', 'folded\n');
  commit(f.tree, 'the base moved');
  git(f.tree, 'checkout', '-q', '-');
  const result = integrate(f);
  assert.equal(result.code, 0, result.out + result.err);
  assert.match(result.out, /^folded main into /m);
});
