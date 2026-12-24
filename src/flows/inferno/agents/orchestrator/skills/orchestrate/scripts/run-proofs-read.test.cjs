'use strict';

// A green is filed under the bytes its command read. A command that runs here reads the tree while
// it runs, so a path of its scope written meanwhile makes its green `moved`, its bytes back or not:
// a hash before and after says nothing of a line broken and put back between them. The commands
// below write the tree themselves, which is what a builder, a reviewer or a mutant does beside one,
// at a moment no test has to wait for. The checks of a host session: run-unread-bytes.test.cjs.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { hostTree, commit, run, write } = require('./run-check-session-fixture.cjs');
const { writeFile } = require('./test-write.cjs');
const lib = require('./run-lib.cjs');
const proofs = require('./run-proofs.cjs');
const { movedPaths, readTree } = require('./run-tree-read.cjs');

/** A host whose finalize list is `commands`, with `more` under verification, and the runner's cache as this process's. */
function host(t, commands, more = '') {
  const list = commands.map((command) => `    - ${JSON.stringify(command)}\n`).join('');
  const f = hostTree(t, `delivery:\n  base_branch: main\nverification:\n  finalize:\n${list}${more}`);
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = f.cache;
  t.after(() => {
    if (before === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = before;
  });
  return f;
}

/** Run `command` as a step does, in this process: its result, its log, and whether the tree holds a proof of it now. */
function once(f, command) {
  const config = lib.readConfig(f.tree);
  const log = path.join(f.dir, 'command.log');
  fs.rmSync(log, { force: true });
  const result = proofs.runCommand(f.tree, config, undefined, command, log);
  const proven = proofs.readProof(proofs.commandProof(f.tree, config, undefined, command)) !== null;
  return { ...result, text: fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '', proven };
}

const seenIn = (f) => fs.readFileSync(path.join(f.dir, 'seen'), 'utf8');
const BREAK = 'echo broken > src/input.txt; cp src/input.txt ../seen; echo one > src/input.txt';

test('a command whose input is broken and put back while it runs is moved, names the path and files no proof', (t) => {
  const f = host(t, [BREAK]);
  const ran = once(f, BREAK);
  assert.equal(seenIn(f), 'broken\n', 'the command read the broken bytes');
  assert.equal(fs.readFileSync(path.join(f.tree, 'src/input.txt'), 'utf8'), 'one\n', 'and the tree holds the clean ones again');
  assert.deepEqual([ran.result, ran.moved, ran.proven], ['fail', true, false]);
  assert.match(ran.text, /^written while the command ran: src\/input\.txt$/m);
  assert.match(ran.text, /^verification inputs changed while the command ran\. Run it again\.$/m);
});

test('a file renamed away and back is moved too, though its bytes, its inode and its modification time are what they were', (t) => {
  const swap = 'mv src/input.txt ../kept; echo broken > src/input.txt; cp src/input.txt ../seen; mv ../kept src/input.txt';
  const f = host(t, [swap]);
  const file = path.join(f.tree, 'src/input.txt');
  const was = fs.statSync(file, { bigint: true });
  const ran = once(f, swap);
  const is = fs.statSync(file, { bigint: true });
  assert.deepEqual([is.ino, is.mtimeNs], [was.ino, was.mtimeNs], 'neither tells that the command read another file');
  assert.equal(seenIn(f), 'broken\n');
  assert.deepEqual([ran.result, ran.moved, ran.proven], ['fail', true, false]);
  assert.match(ran.text, /^written while the command ran: src\/input\.txt$/m);
});

test('a write outside the command\'s scope, into a path git ignores or into the ledger moves nothing', (t) => {
  const command = `${BREAK}; touch out.log; echo note > .specs-inferno/note.txt; true docs`;
  const f = host(t, [command], `  finalize_scopes:\n    ${JSON.stringify(command)}: ["docs/**"]\n`);
  write(f.tree, 'docs/a.md', 'a\n');
  assert.deepEqual([once(f, command).result, once(f, command).result], ['pass', 'green']);
  const whole = 'touch out.log; echo note > .specs-inferno/note.txt';
  write(f.tree, '.gitignore', 'out.log\n');
  assert.equal(once(f, whole).result, 'pass', 'an unscoped command reads neither');
});

test('a folder that is a repository of its own is read by its HEAD, so a command that writes inside it keeps its green', (t) => {
  const command = 'touch lib/made; rm lib/made';
  const f = host(t, [command]);
  const { execFileSync } = require('node:child_process');
  const git = (...args) => execFileSync('git', args, { cwd: path.join(f.tree, 'lib'), stdio: 'ignore' });
  write(f.tree, 'lib/a.txt', 'a\n');
  for (const args of [['init', '-q'], ['add', '-A'], ['-c', 'user.email=t@example.com', '-c', 'user.name=T', 'commit', '-qm', 'its own']]) git(...args);
  assert.deepEqual([once(f, command).result, once(f, command).result], ['pass', 'green']);
});

test('a command listed under verification.rewrites may write that path with the bytes it holds, and is moved when it writes others', (t) => {
  const same = 'cat src/input.txt > ../kept; cat ../kept > src/input.txt';
  const f = host(t, [same]);
  const unlisted = once(f, same);
  assert.deepEqual([unlisted.result, unlisted.moved, unlisted.proven], ['fail', true, false]);
  assert.ok(unlisted.text.includes(`written with the bytes it held: src/input.txt; when a check does that itself on every run, list the path under verification.rewrites "${same}"\n`), unlisted.text);

  const other = 'echo two > src/input.txt';
  const listed = host(t, [same, other], `  rewrites:\n    ${JSON.stringify(same)}: ["src/*.txt"]\n    ${JSON.stringify(other)}: ["src/*.txt"]\n`);
  assert.deepEqual([once(listed, same).result, once(listed, same).result], ['pass', 'green']);
  const wrote = once(listed, other);
  assert.deepEqual([wrote.result, wrote.moved, wrote.proven], ['fail', true, false]);
  assert.match(wrote.text, /^written while the command ran: src\/input\.txt$/m);
  assert.doesNotMatch(wrote.text, /with the bytes it held/, 'other bytes are no rewrite');
});

test('the line names ten paths and counts the rest', (t) => {
  const command = 'for i in 01 02 03 04 05 06 07 08 09 10 11 12; do echo $i > made-$i; done';
  const f = host(t, [command]);
  assert.match(once(f, command).text, /^written while the command ran: made-01, .*, made-10 and 2 more$/m);
});

test('a reading compares each path by its content and by when it was written, within the scope asked for', (t) => {
  const f = host(t, ['true']);
  write(f.tree, 'docs/a.md', 'a\n');
  const before = readTree(f.tree);
  assert.deepEqual(movedPaths(before, readTree(f.tree)), [], 'a still tree moved nothing');
  write(f.tree, 'docs/a.md', 'a\n');
  write(f.tree, 'src/new.txt', 'new\n');
  fs.rmSync(path.join(f.tree, 'src/input.txt'));
  const after = readTree(f.tree);
  assert.deepEqual(movedPaths(before, after), ['docs/a.md', 'src/input.txt', 'src/new.txt']);
  assert.deepEqual(movedPaths(before, after, ['docs/**']), ['docs/a.md']);
  assert.deepEqual(movedPaths(before, after, (file) => file.endsWith('.txt')), ['src/input.txt', 'src/new.txt']);
  assert.deepEqual(movedPaths(before, after, null, ['docs/**', 'src/**']), ['src/input.txt', 'src/new.txt'], 'a rewrite is one with the same bytes only');
});

test('a proof record from before a proof was of the bytes its command read is not read: green owes it, and the next gate runs the command once', (t) => {
  const command = 'echo ran >> ../ran';
  const f = host(t, [command]);
  const ran = () => fs.readFileSync(path.join(f.dir, 'ran'), 'utf8').split('\n').filter(Boolean).length;
  assert.equal(run(f, ['gate']).code, 0);
  assert.equal(run(f, ['green']).code, 0);
  const { file } = proofs.commandProof(f.tree, lib.readConfig(f.tree), undefined, command);
  const { read, ...older } = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(read, 2);
  writeFile(file, `${JSON.stringify(older)}\n`);
  assert.equal(run(f, ['green']).code, 3);
  assert.match(run(f, ['gate']).out, /^PASS /m);
  assert.match(run(f, ['gate']).out, /^GREEN /m);
  assert.equal(ran(), 2, 'one run per record that could not be read');
});

test('a command whose inputs hold still while the config that scopes it changes is moved, and names the config', (t) => {
  const command = "sed -i 's#docs/[*][*]#docs/*.md#' .specs-inferno/config.yaml; true docs";
  const f = host(t, [command], `  finalize_scopes:\n    ${JSON.stringify(command)}: ["docs/**"]\n`);
  const ran = once(f, command);
  assert.deepEqual([ran.result, ran.moved, ran.proven], ['fail', true, false]);
  assert.match(ran.text, /^written while the command ran: the config, or the merge base it reads$/m);
});

test('a check of a host session that is red on the copy its open made revokes the proof of those bytes', (t) => {
  const f = host(t, ['true']);
  const proofNow = () => proofs.commandProof(f.tree, lib.readConfig(f.tree), undefined, 'true');
  assert.equal(once(f, 'true').result, 'pass');
  const opened = proofNow();
  const reading = readTree(f.tree);
  write(f.tree, 'src/input.txt', 'edited after the open\n');
  const shell = Object.assign((command, cwd, log) => lib.runShell('false', cwd, log), { copyOf: () => ({ before: reading, after: reading }) });
  const ran = proofs.runCommand(f.tree, lib.readConfig(f.tree), undefined, 'true', path.join(f.dir, 'red.log'), false, shell);
  assert.equal(ran.result, 'fail');
  assert.equal(proofs.readProof(opened), null);
});

test('the hash of a scope, of none, of an exact list, with skip and at a ref is what it was, since reviews are recorded under it', (t) => {
  const f = host(t, ['true']);
  for (const file of ['remote.cjs', '.specs-inferno/config.yaml']) fs.rmSync(path.join(f.tree, file));
  write(f.tree, 'outside.txt', 'outside\n');
  write(f.tree, '.specs-inferno/state.yaml', 'ledger\n');
  write(f.tree, '.specs-inferno/standards/rules.md', 'a rule\n');
  commit(f.tree);
  write(f.tree, 'src/input.txt', 'two\n');
  write(f.tree, 'src/new.txt', 'new\n');
  const reading = readTree(f.tree);
  // Taken with the function as it was before it read a tree through run-tree-read.cjs.
  for (const [scope, options, hash] of [
    [['src/**'], {}, '44493424a6ffd82c3245e020c846a3124b687621fabeb59daf773c0e78149015'],
    [undefined, {}, 'f8226a3ca9923f28935ad109ad7d64c634fd656131fbf7734ece17e5bf270f66'],
    [['outside.txt', 'src/new.txt'], { exact: true }, '60a1eaf2ede3b36dbebcf18d77b7d2dcb753c2c7ea48208332dfe7770cd6aab1'],
    [['outside.txt', 'src/new.txt', '.specs-inferno/state.yaml'], { exact: true }, null],
    [null, { skip: (file) => file === 'outside.txt' }, '7c85881dbad29a29a87ee6591fe567a4614910b66fd161fddbd9711772a5985c'],
    [['src/**'], { ref: 'HEAD' }, 'b8da6d9adf3d0dac0d3e03e2b450f9bc48c4fa9071803870a793f4b8fb0691d6'],
  ]) {
    if (hash) assert.equal(proofs.scopeHash(f.tree, scope, options), hash);
    if (!options.ref) assert.equal(proofs.scopeHash(f.tree, scope, { ...options, reading }), proofs.scopeHash(f.tree, scope, options), 'a reading hashes as the tree it read');
  }
  const ledger = proofs.scopeHash(f.tree, ['.specs-inferno/state.yaml', 'outside.txt'], { exact: true });
  write(f.tree, '.specs-inferno/state.yaml', 'moved\n');
  assert.equal(proofs.scopeHash(f.tree, ['.specs-inferno/state.yaml', 'outside.txt'], { exact: true }), ledger, 'an exact list leaves the ledger out');
});

test('verification.rewrites is a map to globs, a --config file inherits it, and the example documents it as this runner reads it', (t) => {
  const f = host(t, ['true'], '  rewrites:\n    "npm install": ["package-lock.json"]\n');
  const other = path.join(f.dir, 'other.yaml');
  write(f.dir, 'other.yaml', 'verification:\n  finalize:\n    - echo other\n');
  assert.deepEqual(lib.readConfig(f.tree, other).verification.rewrites, { 'npm install': ['package-lock.json'] });
  write(f.dir, 'other.yaml', 'verification:\n  finalize:\n    - echo other\n  rewrites:\n    "echo other": ["a"]\n');
  assert.deepEqual(lib.readConfig(f.tree, other).verification.rewrites, { 'echo other': ['a'] });
  for (const bad of ['  rewrites: ["package-lock.json"]\n', '  rewrites:\n    "npm install": package-lock.json\n', '  rewrites:\n    "npm install": [" "]\n', '  rewrites: on\n']) {
    write(f.dir, 'other.yaml', `verification:\n  finalize:\n    - echo other\n${bad}`);
    assert.throws(() => lib.readConfig(f.tree, other), (error) => error.code === 'BAD_CONFIG' && error.message.includes(other) &&
      /verification\.rewrites in \S+ must be a map from a command, a lane or an item's check to a list of path globs, none blank/.test(error.message));
  }

  const example = fs.readFileSync(path.join(__dirname, '../../../config.example.yaml'), 'utf8');
  const at = example.indexOf('\n  # rewrites:');
  assert.ok(at > example.indexOf('\nverification:') && at < example.indexOf('\ndoubles:'), 'the lines sit in the verification block');
  const block = example.slice(at + 1).split('\n').slice(0, 2).map((line) => line.replace(/^ {2}# /, '  ').replace(/\s+# .*$/, '')).join('\n');
  write(f.dir, 'other.yaml', `verification:\n${block}\n`);
  assert.deepEqual(lib.readConfig(f.tree, other).verification.rewrites, { 'npm install': ['package-lock.json'] });
});
