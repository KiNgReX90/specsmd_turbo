'use strict';
// A host whose integrate and finalize commands `verification.groups` runs side by side
// (run-check-groups.cjs). Each command is `node step.cjs <name> <act>`, which logs one line when it
// starts and one when it ends to steps.log beside the tree: `ok` ends at once, `meet <other>` ends
// once <other> has started too and fails when it never does, so two of them pass only side by side,
// `hold` waits for the go file beside the tree, `red <other>` fails once <other> has started, `write <file> <other>`
// writes there once <other> has started and lets it go, `late <file> <other>` writes there once <other> has ended and its
// process has read the tree, and `daemon` waits as hold does and logs each SIGTERM it shrugs off.
// `node wrap.cjs direct <command...>` is the host's wrapper: its session modes log INFERNO_GROUP and
// INFERNO_SESSION to calls.log, and one refuses while a file refuse-<mode>-<group> beside the tree has a count left.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawn, spawnSync } = require('node:child_process');

const { reviewBefore } = require('./review-fixture.cjs');
const { tempDir } = require('./test-temp.cjs');
const { writeFile } = require('./test-write.cjs');

const RUN = path.join(__dirname, 'run.cjs');
const BRANCH = 'inferno-intent/demo-00000000T000000Z';

// It only appends, which always changes the length git compares.
const STEP = String.raw`'use strict';
const fs = require('fs');
const [name, act, ...rest] = process.argv.slice(2);
const beside = (file) => '../' + file;
const log = (at) => { if (fs.existsSync('step.cjs')) fs.appendFileSync(beside('steps.log'), JSON.stringify({ name, at, pid: process.pid }) + '\n'); };
const seen = (other, at = 'start') => fs.existsSync(beside('steps.log')) && fs.readFileSync(beside('steps.log'), 'utf8').includes(JSON.stringify({ name: other, at }).slice(0, -1));
const pass = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const until = (done, tries = 1200) => { for (let i = 0; i < tries && !done() && fs.existsSync('step.cjs'); i += 1) pass(25); return done(); };
if (act === 'daemon') process.on('SIGTERM', () => log('term'));
log('start');
let code = 0;
if (act === 'meet') code = until(() => seen(rest[0])) ? 0 : 1;
if (act === 'red') { until(() => seen(rest[0])); console.log(name + ' found a mistake'); code = 1; }
if (act === 'hold') until(() => fs.existsSync(beside('go')), 4800);
if (act === 'write') { until(() => seen(rest[1])); fs.appendFileSync(rest[0], name + '\n'); fs.appendFileSync(beside('go'), ''); }
if (act === 'late') { until(() => seen(rest[1], 'end')); pass(1500); fs.appendFileSync(rest[0], name + '\n'); }
if (act === 'daemon') { const timer = setInterval(() => { if (!fs.existsSync('step.cjs') || fs.existsSync(beside('go'))) clearInterval(timer); }, 50); } else { log('end'); process.exit(code); }
`;

const WRAP = String.raw`'use strict';
const fs = require('fs');
const { spawnSync } = require('child_process');
const [mode] = process.argv.slice(2);
const group = process.env.INFERNO_GROUP === undefined ? null : process.env.INFERNO_GROUP;
fs.appendFileSync('../calls.log', JSON.stringify({ mode, group, session: process.env.INFERNO_SESSION, test: mode === 'run' ? process.env.INFERNO_TEST : undefined }) + '\n');
const left = '../refuse-' + mode + '-' + group;
if (fs.existsSync(left) && fs.statSync(left).size > 0) {
  fs.truncateSync(left, fs.statSync(left).size - 1);
  console.log('the wrapper refused');
  process.exit(3);
}
if (mode === 'run') process.exit(spawnSync('bash', ['-c', process.env.INFERNO_TEST], { stdio: 'inherit' }).status);
`;

const SESSION = "  session:\n    match: '^node wrap\\.cjs direct '\n    open: node wrap.cjs open\n    run: node wrap.cjs run\n    close: node wrap.cjs close\n";
const step = (name, ...act) => `node step.cjs ${[name, ...(act.length > 0 ? act : ['ok'])].join(' ')}`;
const wrapped = (command) => `node wrap.cjs direct ${command}`;
const list = (values, indent) => values.map((value) => `${indent}- ${value}\n`).join('');

/** A config with the lists, `groups` as a map of commands, `scopes` as finalize_scopes, and `extra` raw lines under verification. */
function configOf({ integrate = [], finalize = ['true'], groups = null, scopes = {}, session = false, extra = '' } = {}) {
  const scoped = Object.entries(scopes);
  return `delivery:\n  base_branch: main\nverification:\n  finalize:\n${list(finalize, '    ')}` +
    (integrate.length > 0 ? `  integrate:\n${list(integrate, '    ')}` : '') +
    (groups ? `  groups:\n${Object.entries(groups).map(([name, commands]) => `    ${name}:\n${list(commands, '      ')}`).join('')}` : '') +
    (scoped.length > 0 ? `  finalize_scopes:\n${scoped.map(([command, globs]) => `    "${command}": ${JSON.stringify(globs)}\n`).join('')}` : '') +
    (session ? SESSION : '') + extra;
}

function git(tree, ...args) {
  return execFileSync('git', args, { cwd: tree, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function write(tree, rel, body) {
  fs.mkdirSync(path.dirname(path.join(tree, rel)), { recursive: true });
  writeFile(path.join(tree, rel), body);
}

function commit(tree, message = 'fixture') {
  git(tree, 'add', '-A');
  git(tree, 'commit', '-qm', message);
}

/** A committed host tree on an intent branch whose one own commit moved src/a.txt and docs/a.txt; `config` is a text or what configOf takes. */
function host(t, config) {
  const dir = tempDir('inferno-groups-');
  const tree = path.join(dir, 'app');
  const f = { dir, tree, cache: path.join(dir, 'cache') };
  // The tree goes first: every command here ends once it is gone, whatever a failed test left running.
  t.after(() => {
    writeFile(path.join(dir, 'go'), '');
    fs.rmSync(tree, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  });
  fs.mkdirSync(tree);
  git(tree, 'init', '-q', '-b', 'main');
  git(tree, 'config', 'user.email', 'test@example.com');
  git(tree, 'config', 'user.name', 'Test');
  write(tree, 'src/a.txt', 'one\n');
  write(tree, 'docs/a.txt', 'one\n');
  write(tree, 'step.cjs', STEP);
  write(tree, 'wrap.cjs', WRAP);
  write(tree, '.specs-inferno/config.yaml', typeof config === 'string' ? config : configOf(config));
  commit(tree);
  git(tree, 'checkout', '-qb', BRANCH);
  write(tree, 'src/a.txt', 'two\n');
  write(tree, 'docs/a.txt', 'two\n');
  commit(tree, 'the work');
  return f;
}

// CLAUDE_BUILD_WRAPPED is claude-build's nested-call marker: a fake command runs as is and never queues on the machine-wide build lock.
const envOf = (f) => {
  const env = { ...process.env, CLAUDE_BUILD_WRAPPED: '1', XDG_CACHE_HOME: f.cache };
  // A host may run this suite in a group of its own.
  delete env.INFERNO_GROUP;
  return env;
};

function run(f, ...args) {
  reviewBefore(args, f.tree);
  const result = spawnSync(process.execPath, [RUN, ...args], { cwd: f.tree, encoding: 'utf8', env: envOf(f) });
  return { code: result.status, out: result.stdout || '', err: result.stderr || '' };
}

/** Start `run.cjs <args>` as the leader of a process group of its own, to signal it mid run. */
function start(f, ...args) {
  reviewBefore(args, f.tree);
  const child = spawn(process.execPath, [RUN, ...args], { cwd: f.tree, env: envOf(f), stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  let out = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (text) => { out += text; });
  const ended = new Promise((resolve) => child.on('exit', (code, signal) => resolve({ code, signal, out })));
  return { child, ended };
}

const lines = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line)) : []);
/** What the commands logged: `[{ name, at, pid }]`, in the order it happened. */
const steps = (f) => lines(path.join(f.dir, 'steps.log'));
const started = (f) => steps(f).filter((entry) => entry.at === 'start').map((entry) => entry.name);
/** What the wrapper logged: `[{ mode, group, session, test }]`. */
const calls = (f) => lines(path.join(f.dir, 'calls.log'));
/** Let the wrapper refuse `mode` in `group` for its next `times` calls; without a group, the plain commands' session. */
const refuse = (f, mode, group, times) => writeFile(path.join(f.dir, `refuse-${mode}-${group}`), 'x'.repeat(times));

/** The commands that have a proof under the cache. */
function proven(f) {
  const dir = path.join(f.cache, 'specsmd-inferno', 'app', 'green-commands');
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter((name) => !name.startsWith('.')).map((name) => JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')).command).sort() : [];
}

/** A file of the branch's cache folder. */
const branchFile = (f, name) => path.join(f.cache, 'specsmd-inferno', 'app', BRANCH, name);

async function until(done) {
  for (let i = 0; i < 1200 && !done(); i += 1) await new Promise((resolve) => setTimeout(resolve, 25));
  return done();
}

/** Whether a process lives: one that ended and waits to be read by its parent does not. */
function lives(pid) {
  try {
    const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
    return !['Z', 'X'].includes(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[0]);
  } catch (error) {
    if (fs.existsSync('/proc/self/stat')) return false;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

module.exports = {
  BRANCH, branchFile, calls, commit, configOf, git, host, lives, proven, refuse, run, start, started, step, steps, until, wrapped, write,
};
