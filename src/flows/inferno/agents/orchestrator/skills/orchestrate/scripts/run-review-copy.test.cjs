'use strict';

// Every dispatch of a reviewer names a copy of the tree that the runner made: a detached worktree at
// the end of the range, beside the intent tree, with worktree.bootstrap run in it. The reviewer reads,
// breaks and runs there, so a line it breaks by hand never lands under a check that runs on the intent
// tree, which stands in the dispatch's `write` line alone. A copy is known by the note the runner left
// in its git dir, never by its name: another intent's tree and its copies may start with the same one.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { CONFIG, INTENT_TREE, git, repo, run, worktree, write } = require('./review-fixture.cjs');
const { copyPath, removeCopies, reviewerCopy } = require('./run-review-copy.cjs');
const { CAUGHT_ONE, REVIEW: ANSWERED, mutantRepo, proposal, record, withMutants } = require('./run-review-mutants-fixture.cjs');
const { writeFile } = require('./test-write.cjs');

const shown = (result) => result.out + result.err;
const REVIEW = '.specs-inferno/intents/alpha/reviews/a-one.yaml';
const QUALITY = '.specs-inferno/intents/alpha/reviews/quality/a-one.yaml';
const CLEAN = 'item: a-one\nverdict: clean\nfiles: [src/a.ts]\n';
const LENSES = ['contract', 'quality'];

/** An intent worktree with a-one committed, on a host whose bootstrap is `bootstrap` and that names its real-app helpers. */
function host(bootstrap = ['echo installed >> ../installs; echo yes > installed.txt']) {
  const list = bootstrap.map((command) => `    - ${JSON.stringify(command)}\n`).join('');
  const f = repo({ config: `${CONFIG}worktree:\n  bootstrap:\n${list}real_app:\n  paths: ["e2e/**"]\n`, files: { '.gitignore': 'installed.txt\n' } });
  const tree = worktree(f, INTENT_TREE);
  write(tree, 'src/a.ts', 'export const a = 2;\n');
  git(tree, ['commit', '-qam', 'a-one built']);
  const review = (...args) => run(f, ['review', '--item', 'a-one', '--tree', tree, ...args]);
  const installs = () => fs.readFileSync(path.join(path.dirname(f.root), 'installs'), 'utf8').split('\n').filter(Boolean).length;
  return { f, tree, review, installs, copies: LENSES.map((lens) => copyPath(tree, `a-one-${lens}`)) };
}

const detached = (tree) => git(tree, ['worktree', 'list', '--porcelain']).split('\n\n').filter((entry) => /^detached$/m.test(entry)).map((entry) => /^worktree (.*)$/m.exec(entry)[1]);

test('the first dispatch of an item names one copy per lens at the range\'s end, bootstrapped, and the live tree in the write lines alone; the record removes both', () => {
  const { f, tree, review, installs, copies } = host();
  const dispatch = review();
  assert.equal(dispatch.code, 3, shown(dispatch));
  const lines = dispatch.out.split('\n');
  assert.deepEqual(lines.filter((line) => line.startsWith('  copy ')).map((line) => /^ {2}copy (\S+): read, break and run in this folder alone; /.exec(line)[1]), copies);
  assert.deepEqual(detached(tree).sort(), [...copies].sort());
  for (const copy of copies) {
    assert.equal(path.dirname(copy), path.dirname(tree), 'beside the intent tree, so on its filesystem');
    assert.equal(git(copy, ['rev-parse', 'HEAD']), git(tree, ['rev-parse', 'HEAD']));
    assert.equal(fs.readFileSync(path.join(copy, 'installed.txt'), 'utf8'), 'yes\n');
  }
  assert.equal(installs(), 2);
  const named = lines.filter((line) => line.startsWith('  ') && new RegExp(`${tree}(?!-review-)`).test(line));
  assert.deepEqual(named, [`  write ${path.join(tree, REVIEW)}`, `  write ${path.join(tree, QUALITY)}`]);
  assert.match(dispatch.out, new RegExp(`^ {2}real-app .* --tree ${copies[0]}$`, 'm'), 'the check of the dispatch reads the copy');

  const other = reviewerCopy(tree, {}, 'a-two-contract').dir;
  for (const rel of [REVIEW, QUALITY]) write(tree, rel, CLEAN);
  const recorded = review('--reviewer', 'rev-1', '--quality-reviewer', 'rev-q');
  assert.equal(recorded.code, 0, shown(recorded));
  assert.deepEqual(detached(tree), [other], 'another reviewer still reads in its own');
  for (const copy of copies) assert.ok(!fs.existsSync(copy));
  assert.equal(git(f.root, ['status', '--porcelain']), '');
});

test('a dispatch printed again takes the copy it made, put back to HEAD as committed, and pays the bootstrap once', () => {
  const { tree, review, installs, copies } = host();
  assert.equal(review().code, 3);
  write(copies[0], 'src/a.ts', 'broken by hand\n');
  write(copies[0], 'scratch.txt', 'left behind\n');
  write(tree, 'src/a.ts', 'export const a = 3;\n');
  git(tree, ['commit', '-qam', 'a correction']);
  assert.equal(review().code, 3);
  assert.equal(git(copies[0], ['rev-parse', 'HEAD']), git(tree, ['rev-parse', 'HEAD']));
  assert.equal(fs.readFileSync(path.join(copies[0], 'src/a.ts'), 'utf8'), 'export const a = 3;\n');
  assert.equal(git(copies[0], ['status', '--porcelain']), '');
  assert.equal(installs(), 2);
});

test('a copy that cannot be made, or whose bootstrap fails, stops no review: its line says so', () => {
  const failing = host(['cp "$(git rev-parse --git-dir)/inferno-review-copy.json" installed.txt; exit 4']);
  const dispatch = failing.review();
  assert.equal(dispatch.code, 3, shown(dispatch));
  assert.match(dispatch.out, new RegExp(`^ {2}copy ${failing.copies[0]}: read, break and run in this folder alone, though its worktree\\.bootstrap failed -> \\S+\\.log; `, 'm'));

  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(failing.copies[0], 'installed.txt'), 'utf8')), { tree: fs.realpathSync(failing.tree) },
    'known as this tree\'s from before its bootstrap, and whole only after it, so one that was killed in it is put back');

  const taken = host();
  write(taken.copies[0], 'mine.txt', 'a folder of somebody else\n');
  const none = taken.review();
  assert.equal(none.code, 3, shown(none));
  assert.match(none.out, new RegExp(`^ {2}copy none: ${taken.copies[0]} exists and is no copy of this tree\\. Read here, and break and run nothing in this tree: `, 'm'));
  assert.match(none.out, new RegExp(`^ {2}real-app .* --tree ${taken.tree}$`, 'm'));
  assert.match(none.out, new RegExp(`^ {2}before you run a test: node \\S+ review --item a-one --green --tree ${taken.tree} prints `, 'm'));
  assert.equal(fs.readFileSync(path.join(taken.copies[0], 'mine.txt'), 'utf8'), 'a folder of somebody else\n');
});

test('a host whose git recurses into submodules gets its copies, checked out or not, and at the next HEAD again', () => {
  for (const init of [false, true]) {
    const { f, tree, review, copies } = host();
    const lib = path.join(path.dirname(f.root), 'lib');
    fs.mkdirSync(lib);
    git(lib, ['init', '-q', '-b', 'main']);
    write(lib, 'l.txt', 'l\n');
    git(lib, ['add', '-A']);
    git(lib, ['-c', 'user.name=X', '-c', 'user.email=x@example.com', 'commit', '-qm', 'lib']);
    git(tree, ['-c', 'protocol.file.allow=always', 'submodule', 'add', '-q', lib, 'vendor/lib']);
    git(tree, ['commit', '-qm', 'vendored']);
    if (!init) git(tree, ['submodule', 'deinit', '-q', '-f', 'vendor/lib']);
    git(f.root, ['config', 'submodule.recurse', 'true']);
    for (const round of ['first', 'second']) {
      const sent = review();
      assert.equal(sent.code, 3, shown(sent));
      assert.ok(!sent.out.includes('copy none'), `${round}, checked out ${init}: ${sent.out}`);
      for (const copy of copies) assert.equal(git(copy, ['rev-parse', 'HEAD']), git(tree, ['rev-parse', 'HEAD']));
      write(tree, 'src/a.ts', `export const a = '${round}';\n`);
      git(tree, ['commit', '-qm', round, 'src/a.ts']);
    }
  }
});

test('the intent review gets a copy too, its record removes it, and teardown removes every copy the tree still has', () => {
  const { f, tree, review } = host();
  write(tree, '.specs-inferno/intents/alpha/scan.yaml', 'lines: []\n');
  git(tree, ['add', '-A']);
  git(tree, ['commit', '-qm', 'the scan']);
  const copy = copyPath(tree, 'intent');
  const dispatch = run(f, ['review', '--tree', tree]);
  assert.equal(dispatch.code, 3, shown(dispatch));
  assert.match(dispatch.out, new RegExp(`^ {2}copy ${copy}: `, 'm'));
  assert.match(dispatch.out, new RegExp(`^ {2}write ${tree}/\\.specs-inferno/intents/alpha/review\\.yaml$`, 'm'));
  assert.deepEqual(detached(tree), [copy]);
  write(tree, '.specs-inferno/intents/alpha/review.yaml', 'verdict: clean\n');
  const recorded = run(f, ['review', '--tree', tree, '--reviewer', 'rev-1']);
  assert.equal(recorded.code, 0, shown(recorded));
  assert.deepEqual(detached(tree), []);

  // A dispatch whose review was never recorded leaves its copies to the end of the worktree.
  assert.equal(review().code, 3);
  assert.equal(detached(tree).length, 2);
  git(f.root, ['merge', '-q', `inferno-intent/${INTENT_TREE}`]);
  const state = path.join(f.root, '.specs-inferno/state.yaml');
  writeFile(state, fs.readFileSync(state, 'utf8').replace('status: in_progress', 'status: completed'));
  const down = run(f, ['teardown', '--tree', tree]);
  assert.equal(down.code, 0, shown(down));
  assert.deepEqual(git(f.root, ['worktree', 'list', '--porcelain']).match(/^worktree .*$/gm), [`worktree ${f.root}`]);
});

/** Two intents of one repository whose trees' names start alike, each on its branch, and what git lists of the second. */
function alike() {
  const f = repo();
  const [tree, sibling] = ['billing', 'billing-review-page'].map((name) => worktree(f, name));
  const listed = () => git(f.root, ['worktree', 'list', '--porcelain']).split('\n').filter((line) => line.startsWith('worktree ')).map((line) => line.slice(9));
  return { f, tree, sibling, listed };
}

test('the end of a tree removes the copies made for it alone: a sibling whose name starts alike keeps its copies and its own detached tree', () => {
  const { f, tree, sibling, listed } = alike();
  assert.deepEqual(removeCopies(tree), [], 'a tree on its branch is an intent\'s, and nothing is said of it');
  const own = reviewerCopy(tree, {}, 'a-one-contract').dir;
  const theirs = reviewerCopy(sibling, {}, 'a-one-contract').dir;
  write(theirs, 'src/a.ts', 'broken by its reviewer\n');
  // A rebase that stopped halfway leaves the sibling's tree detached, with work nobody committed.
  git(sibling, ['checkout', '-q', '--detach']);
  write(sibling, 'src/new.ts', 'work\n');
  // A copy from before the note, or a worktree somebody made by hand under such a name.
  const unknown = copyPath(tree, 'a-two-contract');
  git(tree, ['worktree', 'add', '-q', '--detach', unknown]);
  // Half a note, and a worktree git is still making, read as none.
  writeFile(path.join(git(unknown, ['rev-parse', '--absolute-git-dir']), 'inferno-review-copy.json'), '{"tree":');
  fs.mkdirSync(path.join(f.root, '.git/worktrees/half'));
  const left = (dir) => `left ${dir}: a detached worktree under the name of a reviewer's copy, and nothing in it says it is one of ${tree}. When it is nobody's, remove it with git worktree remove ${dir}`;

  assert.deepEqual(removeCopies(tree, ['a-one-contract', 'a-two-contract']), [left(unknown)], 'a record leaves it too');
  assert.ok(!fs.existsSync(own));
  // One was moved by hand and the folder of the other is gone: both are still this tree's.
  assert.equal(reviewerCopy(tree, {}, 'a-one-contract').dir, own);
  git(tree, ['worktree', 'move', own, path.join(path.dirname(tree), 'moved')]);
  fs.rmSync(reviewerCopy(tree, {}, 'a-three-contract').dir, { recursive: true });
  assert.deepEqual(removeCopies(tree).sort(), [left(unknown), left(sibling)].sort(), 'and nothing is said of a copy that is known to be another\'s');
  assert.deepEqual(listed().slice(1).sort(), [tree, sibling, theirs, unknown].sort());
  assert.equal(fs.readFileSync(path.join(sibling, 'src/new.ts'), 'utf8'), 'work\n');
  assert.equal(fs.readFileSync(path.join(theirs, 'src/a.ts'), 'utf8'), 'broken by its reviewer\n');
});

test('a copy somebody checked a branch out in is no longer the runner\'s to remove or to put back', () => {
  const { tree } = alike();
  const { dir } = reviewerCopy(tree, {}, 'a-one-contract');
  git(dir, ['checkout', '-q', '-b', 'kept-by-hand']);
  write(dir, 'src/a.ts', 'kept\n');
  assert.deepEqual(removeCopies(tree), [`left the reviewer's copy ${dir}: it stands on branch kept-by-hand. When it is nobody's, remove it with git worktree remove ${dir}`]);
  assert.equal(reviewerCopy(tree, {}, 'a-one-contract').dir, null);
  assert.equal(fs.readFileSync(path.join(dir, 'src/a.ts'), 'utf8'), 'kept\n');
});

test('a dispatch takes no folder and no registration that is not its own copy, a detached one and a sibling\'s whose folder is away included', () => {
  const { tree, sibling, listed } = alike();
  const refused = (name) => {
    const { dir, line } = reviewerCopy(tree, {}, name);
    assert.equal(dir, null, line);
    assert.ok(line.startsWith(`  copy none: ${copyPath(tree, name)} exists and is no copy of this tree. Read here, `), line);
  };
  // The two names meet: `billing` + `page-review-a-one-contract` and `billing-review-page` + `a-one-contract`.
  const theirs = reviewerCopy(sibling, {}, 'a-one-contract').dir;
  write(theirs, 'src/a.ts', 'broken by its reviewer\n');
  refused('page-review-a-one-contract');
  assert.equal(fs.readFileSync(path.join(theirs, 'src/a.ts'), 'utf8'), 'broken by its reviewer\n');

  // The sibling's own tree stands at the path of a copy, on its branch, then detached, then with its folder away.
  write(sibling, 'src/new.ts', 'work\n');
  refused('page');
  git(sibling, ['checkout', '-q', '--detach']);
  refused('page');
  const away = `${sibling}.away`;
  fs.renameSync(sibling, away);
  refused('page');
  // A copy elsewhere is made all the same, and forgets nobody whose folder is away.
  const { dir } = reviewerCopy(tree, {}, 'a-one-contract');
  assert.equal(git(dir, ['rev-parse', 'HEAD']), git(tree, ['rev-parse', 'HEAD']));
  fs.renameSync(away, sibling);
  assert.equal(git(sibling, ['status', '--porcelain']), '?? src/new.ts');

  // Its own copy whose folder is gone is made again; a folder somebody put there since is theirs.
  fs.rmSync(dir, { recursive: true });
  assert.equal(reviewerCopy(tree, {}, 'a-one-contract').dir, dir);
  assert.equal(git(dir, ['status', '--porcelain']), '');
  assert.equal(listed().filter((one) => one === dir).length, 1);
  fs.rmSync(dir, { recursive: true });
  write(dir, 'mine.txt', 'a folder of somebody else\n');
  refused('a-one-contract');
  assert.equal(fs.readFileSync(path.join(dir, 'mine.txt'), 'utf8'), 'a folder of somebody else\n');
});

test('a print that repeats a pending lens is the same dispatch and leaves the copy as its reviewer has it, and names what puts it back; the first for a new HEAD puts it back', () => {
  const { tree, review, installs, copies } = host();
  const head = git(tree, ['rev-parse', 'HEAD']);
  const first = review();
  assert.equal(first.code, 3);
  const [contract, quality] = copies;
  // The reviewer may look at another commit in its own copy.
  git(quality, ['checkout', '-q', '--detach', 'HEAD~1']);
  write(quality, 'src/a.ts', 'broken by hand\n');
  write(quality, 'probe.test.ts', 'a probe\n');
  write(tree, REVIEW, CLEAN);
  const waiting = review('--reviewer', 'rev-1', '--quality-reviewer', 'rev-q');
  assert.equal(waiting.code, 3, shown(waiting));
  const line = `\n  copy ${quality}: read, break and run in this folder alone; the tree in the write line takes your review file and nothing else; ` +
    `to clear what a reviewer before you left there, run git checkout -qf --detach ${head} && git clean -fdq\n`;
  assert.ok(first.out.includes(line), first.out);
  assert.ok(waiting.out.includes(line), waiting.out);
  assert.equal(fs.readFileSync(path.join(quality, 'src/a.ts'), 'utf8'), 'broken by hand\n');
  assert.ok(fs.existsSync(path.join(quality, 'probe.test.ts')));
  assert.ok(fs.existsSync(contract));
  assert.equal(installs(), 2);
  git(quality, ['checkout', '-qf', '--detach', head]);
  git(quality, ['clean', '-fdq']);
  assert.equal(git(quality, ['status', '--porcelain']), '');

  // A folder that is gone holds nobody's work, and the same HEAD gets it whole.
  fs.rmSync(quality, { recursive: true });
  assert.equal(review('--reviewer', 'rev-1', '--quality-reviewer', 'rev-q').code, 3);
  assert.equal(fs.readFileSync(path.join(quality, 'src/a.ts'), 'utf8'), 'export const a = 2;\n');
  assert.equal(installs(), 3);

  write(quality, 'src/a.ts', 'broken by hand\n');
  git(tree, ['commit', '-q', '--allow-empty', '-m', 'a sibling lands']);
  const moved = review('--reviewer', 'rev-1', '--quality-reviewer', 'rev-q');
  assert.equal(moved.code, 3, shown(moved));
  assert.equal(fs.readFileSync(path.join(quality, 'src/a.ts'), 'utf8'), 'export const a = 2;\n');
});

test('a copy whose bootstrap failed runs it again at the next print, and keeps what its reviewer wrote', () => {
  const { tree, review, copies } = host(['[ -f ../network ] && echo yes > installed.txt']);
  assert.equal(review().out.match(/worktree\.bootstrap failed/g).length, 2);
  write(copies[0], 'src/a.ts', 'broken by hand\n');
  write(path.dirname(tree), 'network', 'up\n');
  const again = review();
  assert.equal(again.code, 3, shown(again));
  assert.doesNotMatch(again.out, /worktree\.bootstrap/);
  assert.equal(fs.readFileSync(path.join(copies[0], 'installed.txt'), 'utf8'), 'yes\n');
  assert.equal(fs.readFileSync(path.join(copies[0], 'src/a.ts'), 'utf8'), 'broken by hand\n');
});

test('a record that lets the reviewer answer a criterion now keeps its copy, and the record of the answer removes it', () => {
  const f = mutantRepo();
  const tree = worktree(f, INTENT_TREE);
  write(tree, 'checks/one.expect', 'src/a.ts a = 1\nsrc/a.ts export\n');
  git(tree, ['commit', '-qam', 'a-one']);
  assert.equal(run(f, ['review', '--item', 'a-one', '--tree', tree]).code, 3);
  const two = (expect) => proposal(2, { line: 2, find: 'a2 = 2', replace: 'a2 = 8', expect });
  write(tree, ANSWERED, withMutants(CAUGHT_ONE, two('checks/none.expect')));
  write(tree, QUALITY, CLEAN);
  const asked = record(f, ['--quality-reviewer', 'rev-q'], tree);
  assert.equal(asked.code, 0, shown(asked));
  const file = path.join(tree, ANSWERED);
  assert.ok(asked.out.includes(`\nthe reviewer that wrote this file may answer criterion 2 now: another line or another test under mutants in ${file}, or `), asked.out);
  assert.deepEqual(detached(tree), [copyPath(tree, 'a-one-contract')], 'the quality reviewer is done');

  write(tree, ANSWERED, fs.readFileSync(file, 'utf8').replace(/mutants:\n/, `mutants:\n${two('checks/a2.expect')}`));
  const answered = record(f, [], tree);
  assert.equal(answered.code, 0, shown(answered));
  assert.match(answered.out, /mutants: 1 ran, 1 caught/);
  assert.deepEqual(detached(tree), []);
});
