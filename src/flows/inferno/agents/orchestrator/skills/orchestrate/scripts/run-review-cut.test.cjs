'use strict';

/**
 * How the change of a large item is measured and cut over its readers (run-review-cut.cjs): the lines of the change and a tenth
 * of the words of the spec over `review.reader_lines`, files that import each other with one reader, and no file with two.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const lib = require('./run-lib.cjs');
const { readLedger } = lib;
const { CONFIG, INTENT_TREE, RULED, STATE, git, repo, worktree, write } = require('./review-fixture.cjs');
const { tempDir } = require('./test-temp.cjs');
const { reviewReaderLines } = require('./run-config-gates.cjs');
const { changedIn, cutFiles, readersFor } = require('./run-review-cut.cjs');

/** A folder that holds `files`, each by its path and text, and what cutFiles makes of them, each `lines` long unless `sizes` says so. */
function cut(files, count, { lines = 100, sizes = {} } = {}) {
  const tree = tempDir('inferno-cut-');
  for (const [file, text] of Object.entries(files)) write(tree, file, text);
  return cutFiles(tree, Object.keys(files).map((file) => ({ file, lines: sizes[file] ?? lines })), count);
}

test('files that take nothing of each other are spread, each to one reader', () => {
  const files = Object.fromEntries(['cart', 'mail', 'menu', 'stock'].map((name) => [`src/${name}.ts`, `export const ${name} = 1;\n`]));
  const parts = cut(files, 2);
  assert.equal(parts.length, 2);
  assert.deepEqual(parts.flat().sort(), Object.keys(files).sort(), 'none is left out and none is read twice');
  assert.deepEqual(parts.map((part) => part.length), [2, 2]);
  assert.deepEqual(cut(files, 1), [Object.keys(files)]);
});

/** Per language: the file that imports, its import, and the file it names. */
const IMPORTS = [
  ['src/page.ts', "import { cart } from './cart';", 'src/cart.ts'],
  ['src/page.ts', "import { cart } from './cart.js';", 'src/cart.ts'],
  ['src/page.ts', "export * from '../lib/cart';", 'lib/cart/index.ts'],
  ['src/page.cjs', "const cart = require('./cart.cjs');", 'src/cart.cjs'],
  ['src/page.ts', "const cart = await import('@/shop/cart');", 'src/shop/cart.ts'],
  ['src/page.css', '@import "./cart.css";', 'src/cart.css'],
  ['shop/page.py', 'from shop.cart import Cart', 'shop/cart.py'],
  ['shop/page.py', 'from shop import cart', 'shop/cart.py'],
  ['shop/page.py', 'from .cart import Cart', 'shop/cart.py'],
  ['app/src/main/java/shop/Page.java', 'import shop.stock.Cart;', 'app/src/main/java/shop/stock/Cart.java'],
  ['src/main.rs', 'mod cart;', 'src/cart.rs'],
  ['src/page.rs', 'use crate::stock::cart::Cart;', 'src/stock/cart.rs'],
  ['cmd/page.go', 'import (\n\t"acme.example/shop/internal/cart"\n)', 'internal/cart/cart.go'],
  ['src/page.c', '#include "cart.h"', 'src/cart.h'],
  ['lib/page.rb', "require_relative 'cart'", 'lib/cart.rb'],
];
for (const [by, line, file] of IMPORTS) {
  test(`${by} stays with ${file} over ${JSON.stringify(line)}`, () => {
    const files = { 'docs/a.md': 'a\n', [by]: `${line}\n`, 'docs/b.md': 'b\n', [file]: 'x\n' };
    const parts = cut(files, 2);
    assert.equal(parts.length, 2);
    assert.ok(parts.some((part) => part.includes(by) && part.includes(file)), JSON.stringify(parts));
  });
}

test('a test stays with the file it is named for where its language needs no import', () => {
  for (const [file, its] of [['shop/src/main/java/shop/Cart.java', 'shop/src/test/java/shop/CartTest.java'], ['shop/cart.go', 'shop/cart_test.go']]) {
    const parts = cut({ [file]: 'x\n', 'docs/a.md': 'a\n', 'docs/b.md': 'b\n', [its]: 'x\n' }, 2);
    assert.ok(parts.some((part) => part.includes(file) && part.includes(its)), JSON.stringify(parts));
  }
});

test('a name two files share is no import, and neither is a word in a text', () => {
  const files = { 'src/page.ts': "// see ./cart\nimport x from 'cart-tools';\nconst a = 'cart';\n", 'src/cart.ts': 'x\n' };
  assert.equal(cut(files, 2).length, 2);
});

test('files that import each other past one share go to one reader whole, and what is left is not spread thinner than a share', () => {
  const files = {
    'src/a.ts': "import './b';\n", 'src/b.ts': "import './c';\n", 'src/c.ts': 'x\n', 'docs/one.md': 'x\n', 'docs/two.md': 'x\n',
  };
  const parts = cut(files, 3, { sizes: { 'src/a.ts': 900, 'src/b.ts': 900, 'src/c.ts': 300, 'docs/one.md': 200, 'docs/two.md': 250 } });
  assert.deepEqual(parts, [['src/a.ts', 'src/b.ts', 'src/c.ts'], ['docs/one.md', 'docs/two.md']]);
});

test('a change of thousands of files, and a file a program wrote, are cut in seconds', () => {
  const tree = tempDir('inferno-cut-');
  const files = Array.from({ length: 3000 }, (_, at) => ({ file: `src/m${at % 40}/f${at}.ts`, lines: 20 }));
  const imports = (at) => Array.from({ length: 20 }, (_, n) => `import { a${n} } from '@app/m${(at + n) % 40}/x${n}';\n`).join('');
  files.forEach(({ file }, at) => write(tree, file, imports(at)));
  const odd = { blank: '\n'.repeat(60000), spaces: `import ${' '.repeat(60000)}x`, coded: `"${'QUJD/'.repeat(60000)}",\n` };
  for (const [name, text] of Object.entries(odd)) write(tree, `odd/${name}.ts`, text);
  const all = [...files, ...Object.keys(odd).map((name) => ({ file: `odd/${name}.ts`, lines: 20 }))];
  const from = Date.now();
  const parts = cutFiles(tree, all, 4);
  const took = Date.now() - from;
  assert.equal(new Set(parts.flat()).size, all.length);
  assert.ok(took < 10000, `${took} ms`);
});

test('what is left under half a share gets no reader of its own, and goes to the one with the least', () => {
  const files = { 'src/index.ts': 'x\n', 'src/cart.ts': 'x\n', 'src/mail.ts': 'x\n' };
  assert.deepEqual(cut(files, 3, { sizes: { 'src/index.ts': 1, 'src/cart.ts': 720, 'src/mail.ts': 700 } }), [['src/index.ts', 'src/mail.ts'], ['src/cart.ts']]);
  assert.deepEqual(cut({ 'src/index.ts': 'x\n', 'src/cart.ts': 'x\n' }, 2, { sizes: { 'src/index.ts': 1, 'src/cart.ts': 720 } }), [['src/index.ts', 'src/cart.ts']]);
});

test('one group is one part, whatever it weighs, and the parts stand in the order of their files', () => {
  assert.deepEqual(cut({ 'src/a.ts': "import './b';\n", 'src/b.ts': 'x\n' }, 4, { lines: 5000 }), [['src/a.ts', 'src/b.ts']]);
  const files = { 'src/a.ts': 'x\n', 'src/b.ts': 'x\n', 'src/c.ts': 'x\n' };
  assert.deepEqual(cut(files, 3, { sizes: { 'src/a.ts': 200, 'src/b.ts': 300, 'src/c.ts': 310 } }).map((part) => part[0]), ['src/a.ts', 'src/b.ts', 'src/c.ts']);
});

/** An item of an intent of `state` that changed `files`, each by the number of its lines, over a spec of `words` words. */
function item({ state = RULED, files = {}, words = 300, config = {} } = {}) {
  const fixture = repo({ state, editable: ['src/**'] });
  const tree = worktree(fixture, INTENT_TREE);
  const spec = '.specs-inferno/intents/alpha/work-items/a-one.md';
  const kept = fs.readFileSync(path.join(tree, spec), 'utf8');
  const more = 'word '.repeat(words - kept.trim().split(/\s+/).length).trim();
  write(tree, spec, kept.replace('## Execution Manifest', () => `${more}\n\n## Execution Manifest`));
  git(tree, ['commit', '-qam', 'the spec']);
  const from = git(tree, ['rev-parse', 'HEAD']);
  for (const [file, lines] of Object.entries(files)) write(tree, file, 'x\n'.repeat(lines));
  git(tree, ['add', '-A']);
  git(tree, ['commit', '-qm', 'built', '--allow-empty']);
  const [intent] = readLedger(tree).intents;
  return { tree, context: { intent, item: intent.items[0], config }, span: { start: from, paths: ['src/**'] } };
}
const readers = (options) => {
  const { tree, context, span } = item(options);
  return readersFor(tree, context, span);
};
const limit = (lines) => ({ review: { reader_lines: lines } });

test('the lines of the change and a tenth of the words of the spec are divided by the limit, rounded up, for at most four readers', () => {
  assert.equal(readers({ files: { 'src/new.ts': 400 }, words: 1000, config: limit('500') }), 1, '400 and 100 are 500');
  assert.equal(readers({ files: { 'src/new.ts': 410 }, words: 1000, config: limit('500') }), 2);
  assert.equal(readers({ files: { 'src/new.ts': 1390 }, words: 1000, config: limit('500') }), 3);
  assert.equal(readers({ files: { 'src/new.ts': 9000 }, words: 1000, config: limit('500') }), 4);
  assert.equal(readers({ words: 1000, config: limit('500') }), 1, 'a change of nothing has its reader too');
});

test('without the key the limit is 500 lines, and an intent of before the rule keeps one reader', () => {
  assert.equal(readers({ files: { 'src/new.ts': 400 }, words: 1000 }), 1);
  assert.equal(readers({ files: { 'src/new.ts': 600 }, words: 1000 }), 2);
  assert.equal(readers({ state: STATE, files: { 'src/new.ts': 9000 }, words: 1000, config: limit('200') }), 1);
});

test('only the files of the span count, and what it took away counts as it was', () => {
  const { tree, context, span } = item({ files: { 'src/new.ts': 300, 'docs/new.md': 5000 }, words: 300, config: limit('400') });
  assert.equal(readersFor(tree, context, span), 1);
  git(tree, ['rm', '-q', 'src/new.ts']);
  write(tree, 'src/other.ts', 'y\n'.repeat(100));
  git(tree, ['add', '-A']);
  git(tree, ['commit', '-qm', 'moved']);
  assert.equal(readersFor(tree, context, { ...span, start: git(tree, ['rev-parse', 'HEAD~1']) }), 2, '300 away and 100 new, beside the spec');
});

test('where a fold a hand resolved is all there is to read, its lines count and not those of the span', () => {
  const { tree, context, span } = item({ files: { 'src/new.ts': 9000 }, words: 300, config: limit('200') });
  git(tree, ['checkout', '-q', '-b', 'side', 'HEAD~1']);
  write(tree, 'src/b.ts', 'export const b = 3;\n');
  git(tree, ['commit', '-qam', 'side']);
  git(tree, ['checkout', '-q', '-']);
  write(tree, 'src/b.ts', 'export const b = 4;\n');
  git(tree, ['commit', '-qam', 'ours']);
  assert.throws(() => git(tree, ['merge', '-q', 'side']));
  write(tree, 'src/b.ts', 'export const b = 7;\n');
  git(tree, ['add', '-A']);
  git(tree, ['commit', '-qm', 'folded']);
  const hand = [{ sha: git(tree, ['rev-parse', '--short', 'HEAD']), files: ['src/b.ts'] }];
  assert.equal(readersFor(tree, context, span), 4);
  assert.equal(readersFor(tree, { ...context, hand }, span), 1);
  const [{ file, lines }, ...others] = changedIn(tree, { ...context, hand }, span);
  assert.deepEqual([file, lines > 1, others], ['src/b.ts', true, []], 'the line that stands and the ones that went');
});

test('review.reader_lines is one whole number from 200 to 10000, and a --config file inherits it', () => {
  const dir = tempDir('inferno-cut-key-');
  const config = (name, value) => {
    write(dir, name, `${CONFIG.replace('review:\n', `review:\n${value === null ? '' : `  reader_lines: ${value}\n`}`)}`);
    return path.join(dir, name);
  };
  for (const value of ['199', '10001', 'many', '4.5', '-500', '[500]', '"500 lines"']) {
    assert.throws(() => lib.readConfig(dir, config('bad.yaml', value)), (error) => {
      assert.equal(error.code, 'BAD_CONFIG', value);
      assert.match(error.message, /review\.reader_lines in \S*bad\.yaml must be a whole number from 200 to 10000: "reader_lines: 500" under review:/);
      return true;
    }, value);
  }
  for (const value of ['200', '10000', '"800"']) assert.equal(reviewReaderLines(lib.readConfig(dir, config('good.yaml', value))), Number(value.replaceAll('"', '')));
  assert.equal(reviewReaderLines(lib.readConfig(dir, config('none.yaml', null))), 500);

  const fixture = repo({ config: CONFIG.replace('review:\n', 'review:\n  reader_lines: 900\n') });
  write(fixture.root, '.specs-inferno/config.codex.yaml', 'models:\n  strong: other\n');
  assert.equal(reviewReaderLines(lib.readConfig(fixture.root, '.specs-inferno/config.codex.yaml')), 900);
  write(fixture.root, '.specs-inferno/config.codex.yaml', 'models:\n  strong: other\nreview:\n  reader_lines: 300\n');
  assert.equal(reviewReaderLines(lib.readConfig(fixture.root, '.specs-inferno/config.codex.yaml')), 300, 'its own stands');
});
