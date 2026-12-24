'use strict';

// What an item's own check says and its command does not do (run-check-form.cjs). A finding here stops
// the frontier of a plan, so each rule stands beside the real lines it has to let through, and a line
// the reader cannot know for certain is one it says nothing about. What a host sees of it:
// run-plan-lint-check.test.cjs and run-item-check-lost.test.cjs.

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { handedOn, lostPaths, skippedFiles } = require('./run-check-form.cjs');
const { tempDir } = require('./test-temp.cjs');
const { writeFile } = require('./test-write.cjs');

const git = (root, ...args) => execFileSync('git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test', ...args], { cwd: root, stdio: 'ignore' });

/** The Acme Shop's tree, committed: a deleted module, one git ignores, an empty file and one git does not track beside the rest. */
const TREE = (() => {
  const root = tempDir('inferno-check-form-');
  const write = (file, body) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFile(path.join(root, file), body);
  };
  for (const file of ['src/store.ts', 'src/cards/list.ts', 'src/gone.ts', 'src/a b.ts', 'test/store.test.ts', 'site/pages/home.md']) write(file, 'export {};\n');
  write('src/empty.ts', '');
  write('.gitignore', 'dist\n');
  git(root, 'init', '-q', '-b', 'main');
  git(root, 'add', '-A');
  git(root, 'commit', '-qm', 'shop');
  git(root, 'branch', 'release');
  fs.rmSync(path.join(root, 'src/gone.ts'));
  write('dist/store.js', 'exports.x = 1;\n');
  write('src/fresh.ts', 'export {};\n');
  return root;
})();
test.after(() => fs.rmSync(TREE, { recursive: true, force: true }));

test('prose behind an npm script is what the script is handed', () => {
  for (const [check, script, words] of [
    ['npm run lint exits 0', 'lint', 'exits 0'],
    ['npm run lint:dashes exits 0 and git grep OldName src answers nothing', 'lint:dashes', 'exits 0 and git grep OldName src answers nothing'],
    ['test -d src && npm run -s lint is green', 'lint', 'is green'],
    ['npm --prefix site run build passes', 'build', 'passes'],
    ['npm -C site run build passes', 'build', 'passes'],
    ['npm run build -w packages/cards passes', 'build', 'passes'],
    // An option npm does not know is npm's own all the same, and the word behind it the script's.
    ['npm run test --grep balance', 'test', 'balance'],
    ['npm run build --workspace=packages/cards passes', 'build', 'passes'],
    ['npm run-script lint test/store.test.ts passes', 'lint', 'test/store.test.ts passes'],
    ['CI=1 npm test shows 0 fail', 'test', 'shows 0 fail'],
    ['npm t passes.', 'test', 'passes.'],
    ['cd site && npm run build "prints nothing"', 'build', 'prints nothing'],
    ['test "$(npm run -s count cards | wc -l)" -eq 0', 'count', 'cards'],
  ]) assert.deepEqual(handedOn(TREE, check), { script, words }, check);
});

test('an npm script with its arguments, and a line the reader cannot tell, is handed no prose', () => {
  for (const check of [
    'npm run lint', 'npm test', 'npm ci', 'npm run', 'npm exec eslint src', 'npm run -s lint && node a.mjs', '! npm run lint | grep -q warning', 'npm run lint; echo exits 0',
    'npm run test -- balance', 'npm run test -- --grep balance', 'npm test -- shows 0 fail', 'npm run lint # exits 0', 'npm run lint 2>&1 >/dev/null',
    // A path is an argument with a -- or without: npm hands both on.
    'npm run test test/store.test.ts', 'npm run lint src', 'npm run test test/new.test.ts ./src', "npm run lint 'src/**/*.ts'",
    // The options of npm itself, with the word one of them takes.
    'npm --prefix site run build', 'npm run build --prefix site', 'npm -C site run build', 'npm run build -w cards', 'npm run build --workspace cards --if-present',
    'npm run test --workspaces', 'npm --silent run lint', 'npm run --loglevel silent lint', 'npm run lint --fix',
    // Another runner, a wrapper of the host, a string another shell runs, a variable and a substitution.
    'pnpm run lint exits', 'yarn lint exits', 'tools/remote.sh npm run lint exits 0', "bash -c 'npm run lint exits 0'", 'echo npm run lint exits 0',
    'npm run lint $FILES', 'npm run lint "$FOLDER" cards', 'npm run lint $(git diff --name-only)', 'npm run lint "exits 0', '',
  ]) assert.equal(handedOn(TREE, check), null, check);
});

test('a git grep on a path that holds no file finds nothing there, whatever stands around it', () => {
  for (const [check, ...lost] of [
    ['git grep -nE "OldName|OlderName" -- src test prints nothing', 'prints', 'nothing'],
    ['! git grep -n OldName -- src/typo', 'src/typo'],
    ['! git grep -qn OldName src/typo', 'src/typo'],
    ['! git grep -n -e OldName src/typo', 'src/typo'],
    ['! git grep -neOldName -- src/typo', 'src/typo'],
    ['! git grep -nf words.txt -- src/typo', 'src/typo'],
    ['test $(git grep -n OldName -- src/typo | wc -l) -eq 0', 'src/typo'],
    ['test "$(git grep -h OldName -- src/typo | wc -l)" = 0', 'src/typo'],
    ['[ -z "`git grep -l OldName -- src/typo`" ]', 'src/typo'],
    ["npm run lint && ! git grep -nE 'Old|Name && x' -- src src/typo ':!src/cards'", 'src/typo'],
    ['if git grep -q OldName -- src/typo; then exit 1; fi', 'src/typo'],
    ['(! git grep -q OldName -- src/typo) && node a.mjs', 'src/typo'],
    ['! git grep -n -A 2 --max-count 3 --threads=2 -C1 OldName -- src/typo 2>/dev/null', 'src/typo'],
    ['! git grep -O OldName -- src/typo', 'src/typo'],
    ['! git grep \\( -e Old -e Name \\) -- src src/typo', 'src/typo'],
    ["! git grep -n OldName -- 'src/*.vue' src/typo/*.ts ':(glob)src/*.vue'", 'src/*.vue', 'src/typo/*.ts', ':(glob)src/*.vue'],
    ['! git grep --untracked -n OldName -- :/lib ./src/typo/', ':/lib', './src/typo/'],
    // Gone from the tree and not from the index, and one git ignores: neither is read.
    ['! git grep -n OldName -- src/gone.ts', 'src/gone.ts'],
    ['! git grep --untracked -n exports -- dist', 'dist'],
    ['! git grep -n OldName -- src/typo && ! git grep -n Name -- src/typo src/none', 'src/typo', 'src/none'],
    ['git grep -q . -- src/typo && ! git grep -n OldName -- src/typo', 'src/typo'],
  ]) assert.deepEqual(lostPaths(TREE, check), lost, check);
});

test('a git grep whose paths hold files, or one the reader cannot tell, has lost no path', () => {
  for (const check of [
    '! git grep -n OldName -- src test', '! git grep -qn OldName src', '! git grep -n OldName', "git grep -c -- '--dot' -- src/store.ts", 'git grep -- OldName src',
    "! git grep -n -e Old -e Name -- 'src/*.ts' ':!src/cards.ts' ':(exclude)src/none'", 'test $(git grep -h -A 2 OldName src 2>/dev/null | wc -l) -eq 0',
    "! git grep -n OldName -- src ':!*'", "! git grep -n OldName -- 'src/a b.ts' src/a\\ b.ts :/src . ./src/ src/empty.ts src/fresh.ts", "! git grep -n OldName -- ':(top,glob)src/**/*.ts' 's?c/st*'",
    '! git grep -nm 1 OldName -- src', '! git grep -n3 OldName -- src', '! git grep -Oless OldName -- src',
    // A revision, the index and ignored files are not the tree's, and an option behind the pattern is no path.
    '! git grep -n OldName HEAD~1 -- src/gone.ts', '! git grep -n OldName release', '! git grep -n OldName HEAD lib', '! git grep --cached OldName -- src/typo',
    '! git grep --no-index -n OldName -- dist/none', '! git grep --recurse-submodules -n OldName -- vendor/x', '! git grep OldName -n -- src', '! git grep OldName src/typo -n',
    // A variable, a brace, a substitution, another folder and another git.
    '! git grep -n OldName -- $WHERE src/typo', '! git grep -n "$NAME" -- src/typo', '! git grep -n OldName -- src/{store,typo}.ts', '! git grep -n OldName -- $(cat paths) typo',
    'cd site && ! git grep -n OldName -- pages', '(cd site; ! git grep -n OldName -- pages)', 'pushd site && ! git grep -n OldName -- pages', '! git -C site grep -n OldName -- pages',
    'GIT_DIR=../x/.git git grep -n OldName -- typo', '! git grep -n OldName -- ../shared', "! git grep -n OldName -- ':(attr:text)typo'", "! git grep -n OldName -- 'src/[xy].ts'",
    // A wrapper of the host, a string, a plain grep, and a line bash could not read.
    'tools/remote.sh git grep -n OldName -- typo', "bash -c '! git grep -n OldName -- typo'", 'ls | xargs git grep -n OldName -- typo', 'echo git grep OldName -- typo',
    '! grep -rn OldName typo', "! git grep -n 'OldName -- typo", 'node --test typo', 'git log -- src typo', '',
    // A path the check itself asks test about.
    'test ! -e src/typo && ! git grep -n OldName -- src/typo src', '[ ! -d src/typo/ ] || ! git grep -n OldName -- ./src/typo', 'if [[ -d src/typo ]]; then ! git grep -q OldName -- src/typo; fi',
  ]) assert.deepEqual(lostPaths(TREE, check), [], check);
});

test('a path something may still make is not lost, by the folder, the file or the glob that makes it', () => {
  const lost = (specs, ...coming) => lostPaths(TREE, `! git grep --untracked -n OldName -- ${specs}`, coming);
  for (const [specs, coming] of [
    ['src/new', 'src/new/card.ts'], ['src/new/card.ts', 'src/new/'], ['src/new/card.ts', 'src/new/**'], ['src/new', 'src/**/*.ts'], [':/src/new.ts', './src/new.ts'],
    ["'src/*.vue'", 'src/new/card.vue'], ["'src/new/*.vue'", 'src/new'], ["'src/new/*.vue'", 'src/**'], ["'src/*.vue'", 'src/new/**'], ["':(glob)src/new/*.ts'", 'src/new/*.ts'], ['src/new/*.ts', 'src/new/card.ts'],
  ]) assert.deepEqual(lost(specs, coming), [], `${specs} by ${coming}`);
  for (const [specs, coming, path] of [
    ['src/typo', 'src/new/card.ts', 'src/typo'], ["'src/*.vue'", 'src/new/card.ts', 'src/*.vue'], ["'lib/*.ts'", 'src/new/*.ts', 'lib/*.ts'], ["'src/new-cards/*.ts'", 'src/new', 'src/new-cards/*.ts'],
  ]) assert.deepEqual(lost(specs, coming), [path], `${specs} by ${coming}`);
});

test('a tree git cannot read loses no path', () => {
  const bare = tempDir('inferno-check-form-bare-');
  assert.deepEqual(lostPaths(bare, '! git grep -n OldName -- typo'), []);
  fs.rmSync(bare, { recursive: true, force: true });
});

const ADDS = ['src/new/card.ts'];

test('a git grep without --untracked skips a file the item adds where its paths cover it', () => {
  for (const check of [
    '! git grep -n OldName -- src test', '! git grep -n OldName src', '! git grep -n OldName', "! git grep -n OldName -- ':!test'", '! git grep -n OldName -- .', '! git grep -n OldName -- :/',
    'git grep -q NewName -- src/new/card.ts', 'git grep -q NewName -- src', "! git grep -n OldName -- 'src/*.ts'", "! git grep -n OldName -- ':(glob)src/**/*.ts'", '! git grep -n OldName -- src/new/*.ts',
    'test $(git grep -l OldName -- src | wc -l) -eq 3', 'git grep --untracked -q NewName -- src && ! git grep -n OldName -- src/new', "! git grep -n OldName -- src ':!src/cards'",
    // A guard over the new file alone is red until the commit, and a count of any line is no guard.
    'git grep -q . -- src/new && ! git grep --untracked -n OldName -- src/new', "test $(git grep -l '' -- src | wc -l) -eq 4", 'git grep -q -e . -e OldName -- src',
    '! git grep -n OldName -- src --untracked',
  ]) assert.deepEqual(skippedFiles(TREE, check, ADDS), ADDS, check);
  assert.deepEqual(skippedFiles(TREE, '! git grep -n OldName -- src', ['src/new/', 'test/new.test.ts', './src/new.ts']), ['src/new/', './src/new.ts'], 'as the item writes them');
});

test('a git grep that reads new files, or whose paths leave them out, skips none', () => {
  for (const check of [
    '! git grep --untracked -n OldName -- src', '! git grep -n --untracked OldName', '! git grep -n OldName -- test src/store.ts', "! git grep -n OldName -- src ':!src/new'",
    "! git grep -n OldName -- src ':(exclude)*.ts'", "! git grep -n OldName -- ':!src'", "! git grep -n OldName -- ':(glob)src/*.ts'", '! git grep -n OldName -- src/*.ts', '! git grep -n OldName -- src/new/car', "! git grep -n OldName -- 'src/*.vue'",
    "! git grep -n OldName -- src :!src/n*", '! git grep --max-depth 0 -n OldName -- src', '! git grep --max-depth=0 -n OldName -- src',
    // A guard that asks whether a path holds a line at all answers the same without the new file.
    'git grep -q . -- src && ! git grep --untracked -n OldName -- src', "git grep --quiet '' && ! git grep --untracked -n OldName", 'git grep -nq ^ src',
    // Not the tree's files, or not known.
    '! git grep -n OldName HEAD -- src', '! git grep -n OldName release src', '! git grep --cached OldName -- src', '! git grep $FLAGS -n OldName -- src', 'cd src && ! git grep -n OldName',
    '! git -C src grep -n OldName', 'tools/remote.sh git grep -n OldName -- src', '! grep -rn OldName src', 'git grep', 'git status',
  ]) assert.deepEqual(skippedFiles(TREE, check, ADDS), [], check);
  assert.deepEqual(skippedFiles(TREE, '! git grep -n OldName -- src', []), []);
});
