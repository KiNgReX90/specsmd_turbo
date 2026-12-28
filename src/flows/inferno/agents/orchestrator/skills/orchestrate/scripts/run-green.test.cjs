'use strict';

// A review dispatch prints one `green` line, with its log, for each integrate command its range
// reaches whose proof holds on the very commit it reads, so the reviewer reads in that log what a suite
// has proven and runs none of it again. `review --green` prints the same lines as they stand later, for
// a suite that passed beside the review, and it writes nothing. The intent review's are in
// run-intent-review.test.cjs.

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { fixture } = require('./run-attribution-fixture.cjs');
const { git, killedMutate, repo, run } = require('./review-fixture.cjs');
const { writeFile } = require('./test-write.cjs');
const { copyPath } = require('./run-review-copy.cjs');
const { greenLines } = require('./run-green.cjs');
const { commitReads } = require('./run-green-fixture.cjs');
const lib = require('./run-lib.cjs');

const RUN = path.join(__dirname, 'run.cjs');
const CONFIG = '.specs-inferno/config.yaml';
/** One command per file it reads, each scoped to that file, and one that reads the whole tree. */
const [ONE, TWO, SIBLING, WHOLE] = ['grep -c exports a.cjs', 'grep -c exports a2.cjs', 'grep -c exports b.cjs', 'grep -c other other.cjs'];
const HOST = `delivery:\n  base_branch: main\nverification:\n  integrate:\n${[ONE, TWO, SIBLING, WHOLE].map((command) => `    - ${command}\n`).join('')}` +
  `  finalize_scopes:\n    "${ONE}": ["a.cjs"]\n    "${TWO}": ["a2.cjs"]\n    "${SIBLING}": ["b.cjs"]\n`;

/** Items a and b under `config`, the files of a built and committed, with no verify-item proof. */
function built(t, config = HOST) {
  const f = fixture(t, { a: ['a.cjs', 'a2.cjs'], b: ['b.cjs'] });
  f.write(CONFIG, config);
  f.land(CONFIG);
  const id = f.start('--item', 'a');
  f.write('a.cjs', 'module.exports = 2;\n');
  f.write('a2.cjs', 'module.exports = 2;\n');
  f.accepted(id, ['a.cjs', 'a2.cjs']);
  f.land('a.cjs', 'a2.cjs');
  const review = (...args) => f.human('review', '--item', 'a', '--tree', f.root, ...args);
  const integrate = (...args) => {
    const result = f.human('integrate', '--tree', f.root, ...args);
    assert.equal(result.code, 0, result.out);
    return result.out;
  };
  /** The green lines of one lens's dispatch, or of a `review --green`, each as its command and its log. */
  const greens = (out, lens = '') => {
    const lines = out.split('\n');
    const at = lens ? lines.findIndex((line) => line.startsWith(`dispatch ${lens} `)) : 0;
    const end = lens ? lines.findIndex((line, index) => index > at && line.startsWith('  write ')) : lines.length;
    return lines.slice(at, end).filter((line) => line.startsWith('  green ')).map((line) => /^ {2}green (.+) (\/\S+\.log)$/.exec(line).slice(1));
  };
  const both = (out) => ['specsmd-inferno-reviewer', 'specsmd-inferno-reviewer-quality'].map((lens) => greens(out, lens).map(([command]) => command));
  const now = (...args) => f.human('review', '--item', 'a', '--green', '--tree', f.root, ...args);
  const commands = (result) => {
    assert.equal(result.code, 0, result.out);
    return greens(result.out).map(([command]) => command);
  };
  return { ...f, review, integrate, greens, both, now, commands };
}

/** The proof on file of `command`, and where it is. */
function proofOf(f, command) {
  const greens = path.join(f.cache, fs.readdirSync(f.cache, { recursive: true }).find((name) => name.endsWith('green-commands')));
  const file = fs.readdirSync(greens).map((name) => path.join(greens, name)).find((one) => JSON.parse(fs.readFileSync(one, 'utf8')).command === command);
  return { file, record: JSON.parse(fs.readFileSync(file, 'utf8')) };
}

test('after a green integrate both lenses print one green line per command their range reaches, with its log', (t) => {
  const f = built(t);
  const before = f.review();
  assert.equal(before.code, 3, before.out);
  assert.deepEqual(f.both(before.out), [[], []]);
  assert.deepEqual(before.out.split('\n').filter((line) => line.startsWith('  before you run a test: ')), ['a-contract', 'a-quality'].map((copy) =>
    `  before you run a test: node ${RUN} review --item a --green --tree ${copyPath(f.root, copy)} prints the green lines as they stand by then`));

  f.integrate();
  const { out } = f.review();
  assert.deepEqual(f.both(out), [[ONE, TWO, WHOLE], [ONE, TWO, WHOLE]], 'the command of a file the range leaves alone is not named');
  for (const [, log] of f.greens(out, 'specsmd-inferno-reviewer')) assert.match(fs.readFileSync(log, 'utf8'), /^1$/m);
  assert.doesNotMatch(out, /before you run a test/, 'every command has its line');
  const { green, quality } = f.call('review', '--item', 'a', '--tree', f.root).data;
  assert.deepEqual(green, f.greens(out, 'specsmd-inferno-reviewer').map(([command, log]) => ({ command, log })));
  assert.deepEqual(quality.green, green);
});

test('a commit in the scope of a command takes its line away and leaves the others', (t) => {
  const f = built(t);
  f.integrate();
  f.write('a2.cjs', 'module.exports = 3;\n');
  f.land('a2.cjs');
  const { out } = f.review();
  assert.deepEqual(f.both(out), [[ONE], [ONE]]);
  assert.match(out, /^ {2}before you run a test: /m);
});

test('one print reads what is proven once for both lenses, and by the commit it stands on', (t) => {
  const f = built(t);
  f.integrate();
  let printed;
  assert.equal(commitReads(() => { printed = f.review(); }), 1);
  assert.deepEqual(f.both(printed.out), [[ONE, TWO, WHOLE], [ONE, TWO, WHOLE]]);

  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  t.after(() => {
    if (before === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = before;
  });
  const [config, seen, from] = [lib.readConfig(f.root), new Map(), f.git('rev-parse', 'HEAD~1')];
  const told = () => greenLines(f.root, config, from, f.root, 'a', seen).green.map(({ command }) => command);
  assert.equal(commitReads(() => assert.deepEqual(told(), [ONE, TWO, WHOLE])), 1);
  fs.rmSync(proofOf(f, TWO).record.log);
  assert.equal(commitReads(() => assert.deepEqual(told(), [ONE, TWO, WHOLE])), 0, 'one print says one thing of a command');
  assert.deepEqual(greenLines(f.root, config, from, f.root, 'a').green.map(({ command }) => command), [ONE, WHOLE], 'and the next one asks again');
  f.write('a2.cjs', 'module.exports = 3;\n');
  f.land('a2.cjs');
  assert.deepEqual(told(), [ONE], 'a commit that landed while the print was made is another one');
});

test('a proof whose log is gone, or that names none as the released flow wrote it, prints no line', (t) => {
  const f = built(t);
  f.integrate();
  fs.rmSync(proofOf(f, ONE).record.log);
  const { file, record } = proofOf(f, TWO);
  const { log, ...old } = record;
  assert.ok(fs.existsSync(log));
  writeFile(file, `${JSON.stringify(old)}\n`);
  assert.deepEqual(f.both(f.review().out), [[WHOLE], [WHOLE]]);
  assert.match(f.integrate(), new RegExp(`^GREEN .*${TWO}`, 'm'), 'integrate takes that proof as before');
});

test('a proof counts under the config the call selected alone', (t) => {
  const f = built(t);
  f.write('.specs-inferno/config.other.yaml', HOST);
  f.land('.specs-inferno/config.other.yaml');
  f.integrate();
  const other = ['--config', '.specs-inferno/config.other.yaml'];
  const { out } = f.review(...other);
  assert.deepEqual(f.both(out), [[], []]);
  assert.match(out, / review --item a --green --tree \S+ --config \.specs-inferno\/config\.other\.yaml prints the green lines /);
  f.integrate(...other);
  assert.deepEqual(f.both(f.review(...other).out), [[ONE, TWO, WHOLE], [ONE, TWO, WHOLE]]);
});

test('a green that came on a rerun names the red before it, with its log and its cause', (t) => {
  const marker = (f) => path.join(path.dirname(f.root), 'answers');
  const f = built(t, HOST.replace(WHOLE, 'test -f ../answers'));
  const red = f.human('integrate', '--tree', f.root);
  assert.equal(red.code, 2, red.out);
  writeFile(marker(f), 'the machine answers\n');
  f.integrate('--cause', 'the machine was away', '--by', 'orchestrator');
  const { out } = f.review();
  const [, log] = /^ {2}green test -f \.\.\/answers \S+\n {2}rerun test -f \.\.\/answers: red on the same code in (\S+), cause by orchestrator: "the machine was away"$/m.exec(out) || [];
  assert.ok(log && red.out.includes(log), out);
  assert.equal(out.split('\n').filter((line) => line.startsWith('  rerun ')).length, 2, 'once per lens, and for no other command');
  assert.deepEqual(f.call('review', '--item', 'a', '--tree', f.root).data.green.at(-1).rerun, { log, by: 'orchestrator', cause: 'the machine was away' });
});

test('review --green prints the lines as they stand by then, changes no file and records nothing', (t) => {
  const f = built(t);
  f.review();
  assert.equal(f.now().out, '', 'nothing is proven yet');
  f.integrate();
  const state = () => {
    const files = fs.readdirSync(f.cache, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile() && !/journal/.test(entry.parentPath || entry.path));
    return [f.git('rev-parse', 'HEAD'), f.git('status', '--porcelain'),
      ...files.map((entry) => path.join(entry.parentPath || entry.path, entry.name)).sort().map((file) => `${file} ${createHash('sha256').update(fs.readFileSync(file)).digest('hex')}`)];
  };
  const before = state();
  const told = f.now();
  assert.deepEqual(f.commands(told), [ONE, TWO, WHOLE]);
  assert.equal(told.out.trimEnd().split('\n').length, 3, 'and nothing else');
  const copy = copyPath(f.root, 'a-contract');
  git(copy, ['checkout', '-q', '--detach', 'HEAD~1']);
  assert.equal(f.human('review', '--item', 'a', '--green', '--tree', copy).out, told.out, 'asked from the copy it answers for the dispatch, wherever that copy stands');
  assert.deepEqual(f.call('review', '--item', 'a', '--green', '--tree', f.root).data, { green: f.greens(told.out).map(([command, log]) => ({ command, log })) });
  assert.deepEqual(state(), before);
});

test('review --green reads the commit its dispatch ended at, whatever is written or lands in the tree after it', (t) => {
  const f = built(t);
  f.integrate();
  f.review();
  f.write('a.cjs', 'module.exports = 9;\n');
  assert.deepEqual(f.commands(f.now()), [ONE, TWO, WHOLE], 'an edit beside the review is in no copy of it');
  f.land('a.cjs');
  assert.deepEqual(f.commands(f.now()), [ONE, TWO, WHOLE], 'and neither is a commit');
  f.review();
  assert.deepEqual(f.commands(f.now()), [TWO], 'a dispatch of the newer commit reads that one');
  f.write('a.cjs', 'module.exports = 10;\n');
  f.land('a.cjs');
  f.integrate();
  assert.deepEqual(f.commands(f.now()), [TWO], 'a suite green on newer bytes is no proof of those under review');
});

test('a command that reads the merge base is held to the one of the commit under review', (t) => {
  const f = built(t, HOST.replace('verification:\n', `verification:\n  base_scoped: ["${ONE}"]\n`));
  f.integrate();
  f.review();
  f.moveBase('notes.md', 'the base moved\n');
  f.git('merge', '-q', '--no-edit', 'main');
  assert.deepEqual(f.commands(f.now()), [ONE, TWO, WHOLE]);
  f.review();
  assert.deepEqual(f.commands(f.now()), [TWO], 'the fold moved the base this one reads, and the whole tree');
});

test('with no dispatch on record review --green names every command proven on HEAD', (t) => {
  const f = built(t);
  f.integrate();
  const landed = () => f.commands(f.human('review', '--item', 'b', '--green', '--tree', f.root));
  assert.deepEqual(landed(), [ONE, TWO, WHOLE], 'the command of b.cjs did not run: nothing of its scope changed');
  f.write('b.cjs', 'module.exports = 2;\n');
  f.land('b.cjs');
  f.integrate();
  assert.deepEqual(landed(), [ONE, TWO, SIBLING, WHOLE]);
});

test('review --green takes no flag of a record or a job, and an item no ledger holds is refused', (t) => {
  const f = built(t);
  for (const extra of [['--reviewer', 'rev-1'], ['--quality-reviewer', 'rev-q'], ['--rerun', 'survivors'], ['--detach'], ['--wait'], ['--job']]) {
    const refused = f.now(...extra);
    assert.equal(refused.code, 1, refused.out);
    assert.match(refused.out, /ERROR \[BAD_ARGS\] --green prints what is proven and records nothing/, extra.join(' '));
  }
  const unknown = f.human('review', '--item', 'nobody', '--green', '--tree', f.root);
  assert.equal(unknown.code, 2, unknown.out);
  assert.match(unknown.out, /ERROR \[ITEM_NOT_FOUND\] .*nobody/);
});

test('review --green leaves the mutant of another run where it is', async () => {
  const f = repo();
  await killedMutate(f, f.root);
  const planted = fs.readFileSync(path.join(f.root, 'src/a.ts'), 'utf8');
  assert.notEqual(planted, git(f.root, ['show', 'HEAD:src/a.ts']) + '\n');
  const asked = run(f, ['review', '--item', 'a-one', '--green', '--tree', f.root]);
  assert.equal(asked.code, 0, asked.out + asked.err);
  assert.equal(fs.readFileSync(path.join(f.root, 'src/a.ts'), 'utf8'), planted);
});
