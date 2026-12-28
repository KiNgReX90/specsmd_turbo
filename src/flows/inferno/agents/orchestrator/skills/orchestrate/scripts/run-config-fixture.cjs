'use strict';

/**
 * Shared fixture of the run-config suites: a tree on an intent run branch with the repo config and a run config, whose
 * commands each log the name of the config they stand in, so a test reads which one a step ran.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const RUN = path.join(__dirname, 'run.cjs');
const { tempDir } = require('./test-temp.cjs');
const { writeFile } = require('./test-write.cjs');
const host = require('./review-fixture.cjs');

// An intent run branch, the only kind of branch that keeps a run config.
const BRANCH = 'inferno-intent/demo-00000000T000000Z';
const DEFAULT = '.specs-inferno/config.yaml';
const RUN_CONFIG = '.specs-inferno/config.run.yaml';

/** A host config whose finalize and integrate commands name the config they came from. */
function config(name) {
  return `delivery:\n  base_branch: main\nverification:\n  finalize:\n    - node proof.cjs ${name}-final\n` +
    `  integrate:\n    - node proof.cjs ${name}-integrate\n`;
}

function write(tree, file, body) {
  fs.mkdirSync(path.dirname(path.join(tree, file)), { recursive: true });
  writeFile(path.join(tree, file), body);
}

function git(tree, ...args) {
  return execFileSync('git', args, { cwd: tree, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

/** A tree on the run branch with the repo config and a run config, each command logging its name to `.runs`. */
function fixture(t) {
  const dir = tempDir('inferno-run-config-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const tree = path.join(dir, 'app');
  fs.mkdirSync(tree);
  git(tree, 'init', '-q', '-b', 'main');
  git(tree, 'config', 'user.email', 'test@example.com');
  git(tree, 'config', 'user.name', 'Test');
  write(tree, '.gitignore', '.runs\n');
  write(tree, 'src/input.txt', 'one\n');
  write(tree, DEFAULT, config('repo'));
  write(tree, RUN_CONFIG, config('run'));
  write(tree, 'proof.cjs', "require('node:fs').appendFileSync('.runs', process.argv[2] + '\\n');\n");
  git(tree, 'add', '-A');
  git(tree, 'commit', '-qm', 'fixture');
  git(tree, 'checkout', '-qb', BRANCH);
  return { dir, tree, cache: path.join(dir, 'cache') };
}

/** One call of the runner in the fixture's tree, or from `cwd`. */
function runFrom(cwd, f, ...args) {
  host.reviewBefore(args, f.tree);
  // CLAUDE_BUILD_WRAPPED is claude-build's nested-call marker: a fake command runs as is and never queues on the machine-wide build lock.
  const result = spawnSync(process.execPath, [RUN, ...args], {
    cwd, encoding: 'utf8', env: { ...process.env, CLAUDE_BUILD_WRAPPED: '1', XDG_CACHE_HOME: f.cache },
  });
  return { code: result.status, out: result.stdout, err: result.stderr };
}

const run = (f, ...args) => runFrom(f.tree, f, ...args);

/** The names the config commands logged, in the order they ran. */
function ran(f) {
  const file = path.join(f.tree, '.runs');
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim().split('\n') : [];
}

function passed(result) {
  assert.equal(result.code, 0, result.out + result.err);
}

/** A committed source change, so a command proven on the old tree runs again instead of reusing its proof. */
function edit(f) {
  fs.appendFileSync(path.join(f.tree, 'src/input.txt'), 'more\n');
  git(f.tree, 'commit', '-qam', 'edit');
}

/** The record file the runner writes for the branch, read under the fixture's cache dir. */
function recordIn(f, branch) {
  const saved = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  try {
    return require('./run-config-record.cjs').recordFile(f.tree, branch);
  } finally {
    if (saved === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = saved;
  }
}

module.exports = { BRANCH, DEFAULT, RUN, RUN_CONFIG, config, edit, fixture, git, passed, ran, recordIn, run, runFrom, write };
