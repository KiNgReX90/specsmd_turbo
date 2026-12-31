'use strict';

// Which file of the tree an import names (`filesBy` of run-test-states.cjs): the one that stands at its path, whatever has its bare name
// elsewhere, and none for a package, whose last name is often one of a file as well. And which files take something of another, by all that
// a line says: one grep of the tree tells the same of it as one for each file.

const assert = require('node:assert/strict');
const test = require('node:test');

const { JS, answeredOver, committed, git } = require('./run-test-changes-fixture.cjs');
const { statesOver } = require('./run-test-states.cjs');

/** Reads a tree that holds `files`, a list of paths or each with its text, for an item that changed `changed`. */
function reading(files, changed = []) {
  committed(Array.isArray(files) ? Object.fromEntries(files.map((file) => [file, `// ${file}\n`])) : files);
  return statesOver({ at: () => ({ whole: false }), git, files: changed, every: [] });
}

// Each bare name stands in more than one folder, as code and as data.
const TREE = ['app/list.js', 'app/list.json', 'app/view.ts', 'app/desk/index.js', 'app/desk.test.js', 'app/till/list.js', 'app/cart.view.ts',
  'data/list.json', 'data/view.json', 'data/desk.json', 'data/cart.view.json', 'data/index.js', 'src/lib/list.js', 'src/lib/desk/index.ts', 'src/lib/Shop.svelte', 'data/Shop.json', 'src/data/till.js', 'index.js', 'data/only.json',
  'old/app/list.js', 'src/shop/list.js', 'data/sums.total.js', 'data/box/index.js', 'app/shelf.svelte.ts', 'data/box.v2/index.js'];
for (const [what, spec, found, by = 'app/cart.test.js'] of [
  ['beside it', './list', ['app/list.js', 'app/list.json']],
  ['beside it, with its ending', './list.js', ['app/list.js']],
  ['beside it, with the ending of data', './list.json', ['app/list.json']],
  ['beside it, with the ending it is built to', './view.js', ['app/view.ts']],
  ['beside it, with a point in its name', './cart.view', ['app/cart.view.ts']],
  ['in a folder beside it', './till/list', ['app/till/list.js']],
  ['above it', '../list', ['app/list.js', 'app/list.json'], 'app/till/cart.test.js'],
  ['above it, with its ending', '../list.js', ['app/list.js'], 'app/till/cart.test.js'],
  ['in a folder beside the one above it', '../data/view', ['data/view.json']],
  ['beside it, by one of its two endings', './shelf.svelte', ['app/shelf.svelte.ts']],
  ['as the index of a folder', './desk', ['app/desk/index.js']],
  ['as the index of a folder, by its name', './desk/index.js', ['app/desk/index.js']],
  ['as the index of its own folder', '.', ['data/index.js'], 'data/cart.test.js'],
  ['as the index of the folder above it', '..', ['index.js'], 'data/cart.test.js'],
  ['by a name for a folder', '$lib/list', ['src/lib/list.js']],
  ['by a name for a folder, as the index of one', '$lib/desk', ['src/lib/desk/index.ts']],
  ['by a name for a folder, with its ending', '$lib/Shop.svelte', ['src/lib/Shop.svelte']],
  ['by a sign for a folder', '@/lib/list', ['src/lib/list.js']],
  ['by another sign for a folder', '~/lib/list.js', ['src/lib/list.js']],
  ['by a sign for a folder of the package', '#lib/list', ['src/lib/list.js']],
  ['by a name for a folder that goes by another, with one in it', '$app/shop/list', ['src/shop/list.js']],
  ['by a name of the host for a folder that goes by another', '@shop/data/till', ['src/data/till.js']],
]) test(`an import names the file at its path and none of that name elsewhere: ${what}`, () => {
  assert.deepEqual(reading(TREE).filesBy(spec, by), found);
});

for (const [what, spec, found] of [
  ['beside it', './only', ['data/only.json']], ['by a name for a folder', '$lib/only', ['data/only.json']], ['by a name of the host for a file', '@only', ['data/only.json']],
  ['with an ending', './only.json', ['data/only.json']], ['with a point in its name', './sums.total', ['data/sums.total.js']], ['of a folder', './box', ['data/box/index.js']],
  ['by a path from the root', 'app/till/list', ['app/list.js', 'app/list.json', 'app/till/list.js', 'data/list.json', 'old/app/list.js', 'src/lib/list.js', 'src/shop/list.js']],
  ['by the path of a folder alone', './desk/', ['app/desk/index.js', 'data/desk.json', 'src/lib/desk/index.ts']], ['by a path from the root, of a folder', 'shop/desk', ['app/desk/index.js', 'data/desk.json', 'src/lib/desk/index.ts']],
  ['by a folder above that of an index', './data', ['data/box.v2/index.js', 'data/box/index.js', 'data/index.js']], ['of a folder with a point in its name', './box.v2', ['data/box.v2/index.js', 'data/box/index.js']],
  ['by one of its two names', './shelf', []], ['of no file', './none', []], ['of no file, by a name for a folder', '$lib/none', []],
]) test(`an import that no file stands at goes by its bare name: ${what}`, () => {
  assert.deepEqual(reading(TREE).filesBy(spec, 'app/cart.test.js'), found);
});

test('an import names a file that the item took out, which a state before it holds', () => {
  assert.deepEqual(reading(TREE, ['app/gone.js']).filesBy('./gone', 'app/cart.test.js'), ['app/gone.js']);
});

const ASKS = { dependencies: { list: '^1.0.0', '@acme/view': '~2.1.0' }, devDependencies: { till: '3.0.0' }, peerDependencies: { shop: '*' }, optionalDependencies: { desk: 'latest' } };
const NAMED = ['app/list.js', 'app/view.js', 'app/till.js', 'app/shop.js', 'app/desk.js', 'app/fs.js', 'app/server.js'];
const packed = (asks, files = NAMED, at = 'package.json') => ({ ...Object.fromEntries(files.map((file) => [file, `// ${file}\n`])), [at]: typeof asks === 'string' ? asks : JSON.stringify(asks) });
for (const [what, spec, at] of [
  ['', 'list'], [', by a path into it', 'list/server'], [' with a scope', '@acme/view'], [' with a scope, by a path into it', '@acme/view/server'], [' that only the build asks for', 'till'],
  [' that a host brings', 'shop'], [' that may be left out', 'desk'], [' of a folder of the tree', 'list', 'app/package.json'], [' of node', 'node:fs'], [' of node, by a path into it', 'node:fs/server'],
]) test(`a package names no file of the tree${what}`, () => {
  const { filesBy } = reading(packed(ASKS, NAMED, at));
  assert.deepEqual(filesBy(spec, 'app/cart.test.js'), []);
  // The file of that name is still the one at its path.
  assert.deepEqual(filesBy('./list', 'app/cart.test.js'), ['app/list.js']);
});

test('a package that a folder of the tree holds and that no package.json names there goes by its bare name', () => {
  for (const range of ['workspace:^', 'file:./app', 'link:./app']) assert.deepEqual(reading(packed({ dependencies: { list: range } })).filesBy('list', 'app/cart.test.js'), ['app/list.js'], range);
});

test('a name that no package has is one for a file of the tree, also where a package.json cannot be read', () => {
  assert.deepEqual(reading(packed(ASKS)).filesBy('@server', 'app/cart.test.js'), ['app/server.js']);
  assert.deepEqual(reading(packed('{ "dependencies": { "server": "1.0.0", }', NAMED)).filesBy('server', 'app/cart.test.js'), ['app/server.js']);
});

// A package of the tree itself, which a workspace asks for by a star, by a version or by a word for one of its own.
const KIT = ['packages/kit/src/index.js', 'packages/kit/src/desk.js', 'packages/kit/lists.js', 'packages/till/index.ts', 'app/kit.js', 'app/desk.js', 'app/till.js', 'app/lists.js', 'app/testkit.js', 'app/list.js'];
const workspace = (range, own = {}, more = []) => ({ ...packed({ workspaces: ['packages/*'], devDependencies: { '@acme/testkit': range, till: range, list: '^1.0.0' } }, [...KIT, ...more]),
  ...(range.startsWith('workspace:') && { 'pnpm-workspace.yaml': 'packages:\n  - "packages/*"\n' }), 'packages/kit/package.json': JSON.stringify({ name: '@acme/testkit', ...own }), 'packages/till/package.json': '{ "name": "till" }' });
const RANGES = ['workspace:*', 'workspace:^', '*', '^1.0.0'];
for (const [what, spec, found, own, more] of [
  ['by its name, whatever its folder is called', '@acme/testkit', ['packages/kit/src/index.js']], ['by its name without a scope', 'till', ['packages/till/index.ts']],
  ['by a path into it', '@acme/testkit/lists', ['packages/kit/lists.js']], ['by a path into its code', '@acme/testkit/desk.js', ['packages/kit/src/desk.js']],
  ['by what it says is its main file', '@acme/testkit', ['packages/kit/lists.js'], { main: 'lists.js' }], ['by what it says is its main file, built from another', '@acme/testkit', ['packages/kit/lib/main.ts'], { main: './lib/main.js' }, ['packages/kit/lib/main.ts']],
  ['by its code, where the main file is no file of the tree', '@acme/testkit', ['packages/kit/src/index.js'], { main: './dist/index.js' }],
  ['by the one file it hands on', '@acme/testkit', ['packages/kit/lists.js'], { exports: './lists.js', main: './dist/index.js' }],
  ['by what it hands on under a condition', '@acme/testkit', ['packages/kit/lists.js', 'packages/kit/src/desk.js'], { exports: { import: './lists.js', require: { node: './src/desk.js' } } }],
  ['by what it hands on for itself', '@acme/testkit', ['packages/kit/lists.js'], { exports: { '.': { types: './dist/lists.d.ts', default: './lists.js' }, './sums': './src/desk.js' } }],
  ['by what it hands on under a path', '@acme/testkit/sums', ['packages/kit/src/desk.js'], { exports: { '.': './lists.js', './sums': ['./src/desk.js'] } }],
  ['by what it hands on under any path', '@acme/testkit/sums/desk', ['packages/kit/src/desk.js'], { exports: { './lists/*': './lists.js', './sums/*': './src/*.js' } }],
  ['by a path into it, beside what it hands on for itself', '@acme/testkit/lists', ['packages/kit/lists.js'], { exports: './src/desk.js', main: './src/desk.js' }],
  ['by what its main file is built from', '@acme/testkit', ['packages/kit/src/desk.js'], { main: './dist/desk.js' }],
  ['by what it hands on under a path is built from', '@acme/testkit/sums', ['packages/kit/src/desk.js'], { exports: { './sums': { import: './dist/desk.mjs' } } }],
]) test(`a package that is a folder of the tree names its files ${what}`, () => {
  for (const range of RANGES) assert.deepEqual(reading(workspace(range, own, more)).filesBy(spec, 'app/cart.test.js'), found, range);
});

test('a package that is a folder of the tree and shows no file of that names those of its bare name', () => {
  for (const range of RANGES) assert.deepEqual(reading({ ...workspace(range), 'packages/till/package.json': '{ "name": "list" }' }).filesBy('list/sums', 'app/cart.test.js'), [], range);
  for (const range of RANGES) assert.deepEqual(reading({ ...workspace(range), 'packages/till/package.json': '{ "name": "till" }' }).filesBy('till/list', 'app/cart.test.js'), ['app/list.js'], range);
});

test('what a package of the tree hands on is the product\'s where that takes it by its name, and is there for the tests where they alone do', () => {
  const tree = (by) => ({ ...workspace('*'), 'app/run.js': by, 'app/cart.test.js': "import { land } from '@acme/testkit';\nimport till from 'till';\n" });
  const own = (by) => ((states) => ['packages/kit/src/index.js', 'packages/till/index.ts'].filter(states.isProduct))(reading(tree(by)));
  assert.deepEqual([own('run();\n'), own("import { land } from '@acme/testkit';\n"), own('const till = require("till");\n')], [[], ['packages/kit/src/index.js'], ['packages/till/index.ts']]);
});

test('a package from elsewhere names no file beside one that is a folder of the tree', () => {
  assert.deepEqual(reading(workspace('*')).filesBy('list', 'app/cart.test.js'), []);
});

test('an answer is refused for a check that is moved into a package of the tree, by whatever that is asked for', () => {
  const [PLAIN, TAKES] = ["test('plain', () => { plain(); });", "import { land } from '@acme/testkit';"];
  const back = (...rows) => ["test.skip('the Dutch list', async () => {", ...rows.map((row) => `  ${row}`), '});'];
  for (const range of RANGES) {
    const kit = { 'package.json': [JSON.stringify({ workspaces: ['packages/*'], devDependencies: { '@acme/testkit': range } })], 'packages/kit/package.json': ['{ "name": "@acme/testkit" }'] };
    const { off, guarded } = answeredOver({ main: { [JS]: [PLAIN, ...back('read();')], ...kit }, start: { [JS]: ["test('sells', () => {", '  sells(8);', '  waits(1);', '});', PLAIN, "test('counts', () => { counts(9); lends(9); });"], ...kit },
      now: { [JS]: [TAKES, "test('sells', () => {", '  sells(8);', '});', PLAIN, ...back('land();')], ...kit, 'packages/kit/src/index.js': ['export const land = () => waits(1);'] } }, [[`${JS}: the Dutch list`, 'held side by side']]);
    assert.deepEqual([off.map(({ unanswered }) => unanswered), guarded], [['"waits ( 1 )" of "sells" stands under that very skip at packages/kit/src/index.js:1, and not in the base\'s own test'], []], range);
  }
});

/** Which of `lines`, each in a file of its own that is the product's, say `./part-<n>` for a line that says it as PART: by a file each that a test takes as well. */
function sayingPart(lines) {
  const named = (at) => `part-${String(at).padStart(3, '0')}`;
  const files = Object.fromEntries(lines.flatMap((line, at) => [[`web/${named(at)}.js`, 'export {};\n'], [`web/run-${at}.js`, `${line.replaceAll('PART', named(at))}\n`]]));
  const { isProduct } = reading({ ...files, 'web/all.test.js': lines.map((_, at) => `import './${named(at)}';\n`).join('') });
  return lines.filter((_, at) => isProduct(`web/${named(at)}.js`));
}

const SAID = [
  "/* It doesn't read/write */ export { x } from './PART.js'", "/* It doesn't/won't */ import './PART';", "/*don't/do*/import'./PART';", '/*5"/6*/import"./PART.js";', "const a = `it's/one`+'./PART';", 'const a="`x/y`"+"./PART";',
  "import a from'a';/**/import b from'./PART';", "const a='b'/2/c['./PART'];", 'x("a")</b>+y("@/PART")', "import'./one';/*/two*/import'./PART';/*/three*/import'./four';", "require('./PART')/'./five'", "x('$lib/a/PART.ts')", "x('PART/b','#PART')",
];
const UNSAID = ["import './PART-b';", "import 'PART';", "import './PART/b';", "import './PART.b.js';", 'import `./PART`;', './PART.js"', "x('./PART ')", "// see ./PART.js, it's/there'"];
test('a file takes something of another whatever its line says before that', () => {
  assert.deepEqual(sayingPart([...SAID, ...UNSAID]), SAID);
});

for (const spec of ['./pages', './pages/index', './pages/index.js']) test(`a page object that tests alone take by an index is there for them, taken as ${spec}`, () => {
  const [INDEX, PAGE] = ['web/pages/index.js', 'web/pages/cart-page.js'];
  const pages = { [INDEX]: "export { CartPage } from './cart-page.js';\n", [PAGE]: 'export class CartPage {}\n', 'web/cart.test.js': `// It's a page. */ '\nimport { CartPage } from '${spec}';\n` };
  const own = (more = {}) => [INDEX, PAGE].filter(reading({ ...pages, ...more }).isProduct);
  assert.deepEqual(own(), []);
  // It is the product's where that takes it so.
  assert.deepEqual(own({ 'web/run.js': `import { CartPage } from '${spec}';\n` }), [INDEX, PAGE]);
  // An index of another folder is another file.
  if (spec !== './pages') assert.deepEqual(own({ 'app/run.js': `import { CartPage } from '${spec}';\n`, 'app/pages/index.js': 'export {};\n' }), []);
});

test('the index that a package hands on is where its product begins, also where tests alone take it by its path', () => {
  const files = ['src/index.js', 'src/till.js'];
  for (const own of [{ main: './src/index.js' }, { exports: { '.': './dist/index.js' } }]) {
    const { isProduct } = reading({ 'package.json': JSON.stringify({ name: 'till', ...own }), 'src/index.js': "export { till } from './till.js';\n", 'src/till.js': 'export const till = 1;\n', 'web/till.test.js': "import { till } from '../src/index.js';\n" });
    assert.deepEqual(files.filter(isProduct), files);
  }
});

test('a file that says its own path takes nothing of itself', () => {
  const { isProduct } = reading({ 'web/part.js': "/** `import { x } from './part'` */\n", 'web/box/index.js': "/** `import { x } from './box'` */\n", 'web/all.test.js': "import './part';\nimport './box';\n" });
  assert.deepEqual(['web/part.js', 'web/box/index.js'].filter(isProduct), []);
});

test('one grep of the tree tells the same of a line as one for each file, whatever stands in it', () => {
  const PIECES = ["'", '"', "'", '"', '`', '/', './', '@', '#', ' ', 'PART', './PART', "'./PART'", '"@/PART.js"', 'PART.js', 'x', ';', '/**/', "doesn't", 'a/b', "''"];
  let seed = 7;
  const next = (most) => { seed = (seed * 48271) % 2147483647; return seed % most; };
  const lines = [...new Set(Array.from({ length: 400 }, () => Array.from({ length: 3 + next(8) }, () => PIECES[next(PIECES.length)]).join('')))];
  const says = lines.filter((line) => /['"][^'"]*[/@~#]PART(?:\.[a-z]+)?['"]/.test(line));
  assert.ok(says.length > 60 && says.length < lines.length - 60, `${says.length} of ${lines.length}`);
  assert.deepEqual(sayingPart(lines), says);
});

test('a file that tests alone take is there for them, also by a name that has a sign for a folder in it, or a quote', () => {
  const NAMES = ['my@card', 'my~card', 'my#card', "it's"];
  const { isProduct } = reading({ ...Object.fromEntries(NAMES.map((name) => [`web/${name}.js`, 'export {};\n'])), 'web/all.test.js': NAMES.map((name) => `import "./${name}";\n`).join('') });
  assert.deepEqual(NAMES.filter((name) => isProduct(`web/${name}.js`)), []);
});
