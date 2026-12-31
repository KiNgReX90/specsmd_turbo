'use strict';

// What an answer for a test put back looks up (run-test-followed.cjs, run-test-done.cjs and run-test-states.cjs) is found once and counts for its limit, so
// that it ends with an answer or with a refusal. A harness that an index hands on is asked for each name that is said by then wherever a file takes it as a
// whole, and a tree of thousands of files for each path. How often is told by a count, since a clock tells nothing on a busy machine.

const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');

const followed = require('./run-test-followed.cjs');
const { followedOver } = followed;
const asked = { names: 0, files: 0, most: null };
// A name is looked for in a file by what that makes. Where `most` is set, that is the limit, and only what is looked up counts for it.
followed.followedOver = (states, near) => followedOver({
  ...states, ...(asked.most !== null && { load: { most: asked.most } }),
  ownAt: (...one) => {
    asked.names += 1;
    return states.ownAt(...one);
  },
}, near);
// A path is held against a file by the last name of that, among others.
const { basename } = path.posix;
path.posix.basename = (...one) => {
  asked.files += 1;
  return basename(...one);
};

const { JS, answeredOver } = require('./run-test-changes-fixture.cjs');
const { FIRST, OWN, PAGES, changed, partOf, tree } = require('./run-test-index-fixture.cjs');
const { statesOver } = require('./run-test-states.cjs');
const { saidIn } = require('./run-test-tokens.cjs');

const made = tree();

test('an answer over a harness that an index hands on, in a tree of 7,000 files, looks a name up once in a file and a path among the files of its name', () => {
  Object.assign(asked, { names: 0, files: 0 });
  const { off, guarded: [{ answer: { gone, may, rest } }] } = made.answered();
  // It was 1,455,796 and 647,284 where nothing was kept and each path was held against each file.
  assert.ok(asked.names < 60000, `${asked.names} times a name was looked for in a file`);
  assert.ok(asked.files < 15000, `${asked.files} times a file was held against a path`);
  assert.deepEqual([off, gone.length, may.length, rest], [[], 4, 25, 1]);
});

test('a step of the harness that went to a part of it which the test put back alone calls is told by its place there, three files behind an index', () => {
  const [oldest, total] = ['tests/support/desk/oldest.cjs', "await page.getByText('Total').count();"];
  const part = partOf(20);
  const { off, guarded: [{ answer }], lineOf } = made.answered((rows) => ({
    [oldest]: changed(rows(oldest), total, () => []), [part]: [...rows(part), 'export async function sums(page) {', `  ${total}`, '}'],
    [FIRST]: changed(rows(FIRST), OWN[1], (row) => [row, '  await desk.sums(page);']),
  }));
  const told = answer.may.filter(({ at }) => at.file === part && at.line === lineOf(part, total));
  // Each of three tests on 39 pages did it.
  assert.deepEqual([off, told.length, told[0].tests.length], [[], 1, 3 * PAGES]);
});

/** What a step that says the tokens `said` leads to in the tree of `files`, a path to its rows, asked of each of the files `by` in turn. */
const leads = (files, asks, load = {}) => {
  const git = ([what, , place]) => (what === 'ls-files' ? Object.keys(files).join('\0') : what === 'cat-file' ? files[place.slice(3)].join('\n') : '');
  const { leadsTo } = followedOver({ ...statesOver({ at: () => ({ whole: false }), git, files: [], every: [] }), load }, []);
  return asks.map(([by, ...said]) => leadsTo('', by, { ...saidIn(said), said, gives: [], waits: [], key: said.join(' ') }));
};
const RING = {
  'kit/one.js': ["export * from './two';", "export * from './land';"], 'kit/two.js': ["export * from './one';", "export * from './sail';"],
  'kit/land.js': ['export function land() { waits(1); }'], 'kit/sail.js': ['export function sail() { waits(2); }'],
  'by-one.js': ["import * as kit from './kit/one';"], 'by-two.js': ["import * as kit from './kit/two';"],
};
const RINGS = ['by-one.js', 'by-two.js'].flatMap((by) => ['land', 'sail'].map((name) => ({ ask: [by, 'kit', '.', name, '(', ')'], found: [[`kit/${name}.js`, name]] })));
const turns = (some) => (some.length < 2 ? [some] : some.flatMap((one, at) => turns(some.toSpliced(at, 1)).map((rest) => [one, ...rest])));
test('two files that hand on each other both find a name of what either hands on beside that, in whatever order they are asked', () => {
  for (const some of turns(RINGS)) assert.deepEqual(leads(RING, some.map(({ ask }) => ask)), some.map(({ found }) => found));
});

for (const [what, rows, said, found] of [
  ['by its name', ["export { land } from './sea';"], 'land ( )', [['kit/index.js', 'land']]],
  ['by another name', ["export { land as sail } from './sea';"], 'sail ( )', [['kit/index.js', 'sail']]],
  ['by a field of what it exports', ['exports.moor = () => { waits(2); };'], 'moor ( )', [['kit/index.js', 'exports moor']]],
  ['by default, beside a name', ['export default () => { waits(3); };', 'export function land() { waits(1); }'], 'default ( kit . land )', [['kit/index.js', ''], ['kit/index.js', 'land']]],
]) test(`what a file that is taken as a whole hands on ${what} is found there`, () => {
  const files = { 'kit/sea.js': ['export function land() { waits(1); }'], 'kit/index.js': rows, 'by.js': ["import * as kit from './kit';"] };
  assert.deepEqual(leads(files, [['by.js', 'kit', '.', ...said.split(' ')]]), [found]);
});

const over = (head, ...rows) => [`${head} => {`, ...rows.map((row) => `  ${row}`), '});'];
const PLAIN = "test('plain', () => { plain(); });";
/** What comes of an answer where the test put back says `rows` and the kit holds `files`. */
const answered = (files, ...rows) => {
  const [takes, back] = ["import * as how from './kit';", (...some) => over("test.skip('the Dutch list', async ()", ...some)];
  return answeredOver({ main: { [JS]: [PLAIN, ...back('read();')] }, start: { [JS]: [takes, ...over("test('sells', ()", 'begins(9);', 'sells(8);', 'waits(1);'), PLAIN, ...over("test('counts', ()", 'counts(9);', 'lends(9);')], ...files },
    now: { [JS]: [takes, ...over("test('sells', ()", 'begins(9);', 'sells(8);'), PLAIN, ...back('read();', ...rows)], ...files } }, [[`${JS}: the Dutch list`, 'held side by side']]);
};
/** A kit whose parts say its fields by a name for all of it, which one of them hands on. */
const kit = (sail) => ({
  'web/kit/index.js': ["export * from './one';", "export * from './two';"], 'web/kit/one.js': ["import { all } from './two';", 'export function land() { all.sail(); }'],
  'web/kit/two.js': ["import * as all from '.';", 'export { all };', `export function sail() { ${sail} }`],
});
test('a harness whose parts take all of it by a name that one of them hands on is read to its end', () => {
  const { off, guarded: [{ answer }] } = answered(kit('waits(1);'), 'how.land();');
  assert.deepEqual([off, answer.gone.map(({ title, step, at }) => [title, step, at])], [[], [['counts', undefined, undefined], ['sells', 'waits ( 1 )', { file: 'web/kit/two.js', line: 3 }]]]);
});

for (const [what, files] of [
  ['by `require`', { 'web/kit/index.js': ["const { land } = require('./hall');", 'const lands = () => { land(1); };', 'module.exports = { land, lands };'], 'web/kit/hall.js': ["const { land } = require('../kit');", 'module.exports = { land };'] }],
  ['by `export from`', { 'web/kit/index.js': ["export { land } from './hall';", "import { land } from './hall';", 'export function lands() { land(1); }'], 'web/kit/hall.js': ["export { land } from '../kit';"] }],
  ['each as a whole', { 'web/kit/index.js': ["import * as hall from './hall';", 'export { hall };', 'export function lands() { hall.kit.land(1); }'], 'web/kit/hall.js': ["import * as kit from '../kit';", 'export { kit };'] }],
]) test(`a name that two files hand to each other, ${what}, is followed to its end`, () => {
  const tests = (name, ...more) => over(`test('${name}', ()`, `begins('${name}');`, 'how.lands();', `ends('${name}');`, ...more);
  const now = [PLAIN, ...over("test.skip('the Dutch list', async ()", 'read();', 'how.lands();')];
  const { off, guarded: [{ answer } = {}] } = answeredOver({ main: { [JS]: [PLAIN, ...over("test.skip('the Dutch list', async ()", 'read();')] },
    start: { [JS]: ["import * as how from './kit';", ...tests('sells', 'land(1);'), ...tests('lends', 'land(1);'), PLAIN, ...over("test('counts', ()", 'counts(9);')], ...files },
    now: { [JS]: ["import * as how from './kit';", ...tests('sells'), ...tests('lends'), ...now], ...files } }, [[`${JS}: the Dutch list`, 'held side by side']]);
  assert.deepEqual([off, answer?.gone.map(({ title, step }) => [title, step])], [[], [['counts', undefined], ['sells', 'land ( 1 )'], ['lends', 'land ( 1 )']]]);
});

test('a page that a harness hands on as a whole by a word of the language is followed for its methods', () => {
  const files = { 'web/support/index.js': ["export * as new from './page';"], 'web/support/page.js': ['export function fill() { waits(1); }'], 'web/kit/index.js': ["export * from '../support';"] };
  const { off } = answered(files, 'how.new.fill();');
  assert.deepEqual(off.map(({ unanswered }) => unanswered), [`"waits ( 1 )" of "sells" stands under that very skip at web/support/page.js:1, and not in the base's own test`]);
});

test('a page that a harness hands on by a name for all of it is asked again for a method that a later step says', () => {
  const files = {
    'web/support/index.js': ["import * as kit from './all';", 'export { kit };'], 'web/support/all.js': ["import * as desk from './desk';", 'export { desk };'],
    'web/support/desk.js': ["export { pages } from './pages';", "export { begin } from './begin';"], 'web/support/pages.js': ["import * as pages from './page';", 'export { pages };'],
    'web/support/page.js': ['export function opens() { goto(1); }', 'export function sail() { waits(1); }'], 'web/support/begin.js': ['export function begin(pages) { pages.sail(); }'],
  };
  const [takes, opens, begins] = ["import { kit } from './support';", 'kit.desk.pages.opens();', 'kit.desk.begin(kit.desk.pages);'];
  const sells = (...rows) => over("test('sells', ()", opens, ...rows, 'other();');
  const skipped = (...rows) => over("test.skip('the Dutch list', async ()", 'read();', ...rows);
  const { off } = answeredOver({ main: { [JS]: [PLAIN, ...skipped()] }, start: { [JS]: [takes, ...sells(begins), PLAIN, ...over("test('counts', ()", 'counts(9);')], ...files },
    now: { [JS]: [takes, ...sells(), PLAIN, ...skipped('waits(1);')], ...files } }, [[`${JS}: the Dutch list`, 'held side by side']]);
  assert.deepEqual(off.map(({ unanswered }) => unanswered), [`"waits ( 1 )" of "sells" stands under that very skip at ${JS}:9, and not in the base's own test`]);
});

test('an answer that is past its limit by what it looks up alone is refused as too large', () => {
  const files = kit('reads(1);');
  asked.most = 1000;
  assert.deepEqual(answered(files, 'how.land();').off, []);
  asked.most = 1;
  const [{ unanswered }] = answered(files, 'how.land();').off;
  asked.most = null;
  assert.equal(unanswered, 'its files are too large to judge within 40 million, so what stands under that skip cannot be told');
});
