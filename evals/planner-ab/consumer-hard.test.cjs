'use strict';

// The hard pair of the planner A/B eval: `--hard` names it, and its consumer is what a run needs.
// It plants at one fixed commit, its own tests and simulator are green in the planted tree and
// leave nothing behind, its two guidance files say the same, and its configs name its commands.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const { CONSUMER, HARD_CONSUMER, HARD_STATEMENT, S, SRC, STATEMENT } = require('./paths.cjs');
const { CONFIG, plantConsumer } = require('./run.cjs');
const { tempDir } = require(path.join(S, 'test-temp.cjs'));

const CLI = path.join(__dirname, 'planner-ab.cjs');
/** The commit the shop was planted at in every earlier result. */
const SHOP_COMMIT = 'ad42d6f9f1e38964d200efd065a2b4262be719f7';

const read = (...parts) => fs.readFileSync(path.join(...parts), 'utf8');

function dry(args) {
  const out = path.join(tempDir('planner-ab-hard-'), 'out');
  const result = spawnSync(process.execPath, [CLI, 'run', '--dry', '--source', SRC, '--b', SRC, '--hosts', 'claude', '--out', out, ...args], { encoding: 'utf8' });
  return { code: result.status, out: result.stdout.replaceAll(out, 'OUT'), err: result.stderr };
}

test('--hard plans the hard statement on the hard consumer, as naming both does', () => {
  const hard = dry(['--hard']);
  assert.equal(hard.code, 0, hard.err);
  assert.match(hard.out, new RegExp(`^consumer ${HARD_CONSUMER} at [0-9a-f]{40}$`, 'm'));
  assert.ok(hard.out.includes(`\nstatement ${HARD_STATEMENT}\n`));
  assert.ok(hard.out.includes(` < ${HARD_STATEMENT}\n`));
  assert.equal(dry(['--consumer', HARD_CONSUMER, '--statement', HARD_STATEMENT]).out, hard.out);
});

test('--hard beside a consumer or a statement is refused', () => {
  for (const args of [['--hard', '--consumer', CONSUMER], ['--statement', STATEMENT, '--hard']]) {
    const result = dry(args);
    assert.equal(result.code, 2);
    assert.match(result.err, /--hard names its own consumer and statement/);
  }
});

test('without --hard the shop is planned, at the commit of every earlier result', () => {
  const result = dry([]);
  assert.ok(result.out.includes(`consumer ${CONSUMER} at ${SHOP_COMMIT}\nstatement ${STATEMENT}\n`), result.out + result.err);
});

test('the hard consumer plants at one commit, and is green there without leaving a trace', () => {
  const root = tempDir('planner-ab-hard-');
  const tree = path.join(root, 'tree');
  assert.equal(plantConsumer(HARD_CONSUMER, tree), plantConsumer(HARD_CONSUMER, path.join(root, 'again')));
  const temp = path.join(root, 'temp');
  fs.mkdirSync(temp);
  // Without NODE_TEST_CONTEXT its test run is one of its own, not a part of this one.
  const env = { ...process.env, TMPDIR: temp, NODE_TEST_CONTEXT: undefined };
  for (const command of [['test'], ['run', 'sim']]) {
    const result = spawnSync('npm', command, { cwd: tree, env, encoding: 'utf8' });
    assert.equal(result.status, 0, `npm ${command.join(' ')}:\n${result.stdout}${result.stderr}`);
  }
  const status = spawnSync('git', ['status', '--porcelain', '--ignored'], { cwd: tree, encoding: 'utf8' });
  assert.equal(status.stdout, '');
  assert.deepEqual(fs.readdirSync(temp).filter((name) => name.startsWith('quillhaven')), []);
});

test('the guidance for Claude and for other agents says the same', () => {
  const [claude, agents] = ['CLAUDE.md', 'AGENTS.md'].map((name) => read(HARD_CONSUMER, name));
  const rules = (text) => text.slice(text.indexOf('\n## '));
  assert.ok(rules(claude).length > 1000);
  assert.equal(rules(claude), rules(agents));
});

test('both host configs differ from those of the shop in their names and commands alone', () => {
  const { scripts } = JSON.parse(read(HARD_CONSUMER, 'package.json'));
  assert.deepEqual(Object.keys(scripts), ['test', 'sim']);
  for (const file of Object.values(CONFIG)) {
    const shop = read(CONSUMER, file).replace('Acme Shop', 'Quillhaven Basin').replaceAll('    - npm test\n', '    - npm test\n    - npm run sim\n');
    assert.equal(read(HARD_CONSUMER, file), shop);
  }
  const ledger = (consumer) => read(consumer, '.specs-inferno', 'state.yaml').replace(/^ {2}(name|description): .*$/gm, '  $1');
  assert.equal(ledger(HARD_CONSUMER), ledger(CONSUMER));
});
