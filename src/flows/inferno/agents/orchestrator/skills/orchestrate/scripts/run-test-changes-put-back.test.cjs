'use strict';

// A test a sibling took out and the item puts back, skipped as the base holds it (run-test-put-back.cjs): the base has
// that skip on that test, so the item mutes nothing. A skip on a test that ran at the item's start, or that the base
// runs, stays a switch-off, whatever the base says of another test of that title.

const assert = require('node:assert/strict');
const test = require('node:test');

const { fixture } = require('./run-attribution-fixture.cjs');
const { build, commit } = require('./run-sibling-fixture.cjs');
const { baseTips } = require('./run-test-put-back.cjs');
const { JS, asked, committed, lines, told } = require('./run-test-changes-fixture.cjs');

const OFF = 'const OFF = !dutch();';
const PLAIN = "test('plain', () => { plain(); });";
const LATER = "test('later', () => { later(); });";
const LIVE = "test('the Dutch list', () => { read(); });";
const HAND = "test.skip('the Dutch list', () => { read(); });";
const GUARD = "test('the Dutch list', { skip: OFF }, () => { read(); });";
/** A call over several lines, `rows` in its function. */
const over = (head, ...rows) => [`${head} => {`, ...rows.map((row) => `  ${row}`), '});'];
const DUTCH = (...rows) => over("describe.skip('Dutch', ()", "it('reads', () => { read(); });", ...rows);
const GUARDED = (...rows) => over("describe('Dutch', { skip: OFF }, ()", "it('reads', () => { read(); });", ...rows);
const ENGLISH = over("describe('English', ()", "it('reads', () => { one(); });");
const FAR = Array.from({ length: 20 }, (_, n) => `const price${n} = ${n};`);
/** The base and what the item leaves with a line more that a fold brought since, which makes a guard of the base one it held. */
const folded = ({ main, main2 = [...main, LATER], start, now }) => ({ main, main2, start, now: [...now, LATER] });
/** A test the base skips, put back with steps of the item's own, beside a live one that the item gives another name and these `rows`. */
const OTHER = HAND.replace('read()', 'settle(); reads(desk)');
const renamed = (rows) => ({ main: [PLAIN, HAND], start: [...over("test('sells', ()", 'opens(shop);', 'sells(one);', 'waits(1);'), PLAIN], now: [...over("test('sells two', ()", ...rows), PLAIN, OTHER] });
/** A helper that holds no test, though it makes an object of a title and of words behind it. */
const FINDS = ['function found(title) {', "  const at = new RegExp('^test', 'm');", '  return at.exec(title);', '}'];
const FORMS = {
  'a computed option': ["test('the Dutch list', { skip: OFF }, () => { read(); });"],
  'a literal option': ["test('the Dutch list', { skip: 'run by hand' }, () => { read(); });"],
  'test.skip': ["test.skip('the Dutch list', () => { read(); });"],
  'a guard in the body': ["test('the Dutch list', (t) => {", "  if (OFF) return t.skip('no Dutch');", '  read();', '});'],
  skipIf: ["test.skipIf(OFF)('the Dutch list', () => { read(); });"],
  'a conditional callee': ["(OFF ? test.skip : test)('the Dutch list', () => { read(); });"],
  'a skip on a line of its own': ['test(', "  'the Dutch list',", '  {', '    skip: OFF,', '  },', '  () => { read(); },', ');'],
  'a literal on a line of its own': ["test('the Dutch list', {", "  skip: 'run by hand',", '}, () => {', '  read();', '});'],
  'a const that makes the test': ['const dutchTest = test.skipIf(OFF);', "dutchTest('the Dutch list', () => { read(); });"],
  'a const that always skips': ['const later = test.skip;', "later('the Dutch list', () => { read(); });"],
  'a const with its options': ['const BY_HAND = { skip: true };', "test('the Dutch list', BY_HAND, () => { read(); });"],
  'a crossed name': ["xit('the Dutch list', () => { read(); });"],
  'a table of its own': ["test.skip.each([1, 2])('the Dutch list', (page) => { read(page); });"],
  'a group': ["describe.skip('the Dutch list', () => {", '  beforeEach(open);', "  it('reads', () => { read(); });", '});'],
  'a guarded group': ["describe('the Dutch list', { skip: OFF }, () => {", "  it('reads', () => { read(); });", '});'],
  'a subtest': ["test('lists', async (t) => {", "  await t.test('the Dutch list', { skip: OFF }, () => { read(); });", '});'],
  'a todo': ["test.todo('the Dutch list');"],
};

/** What the reader says when main holds `main`, and after a fold `main2`, and the item finds `start` and leaves `now`, each the rows of one file, or of more by their path. */
function read({ main, main2 = null, start, now }) {
  const files = (held) => (Array.isArray(held) ? { [JS]: lines(...held) } : Object.fromEntries(Object.entries(held).map(([file, rows]) => [file, lines(...rows)])));
  const [held, tip, from] = [main, main2 || main, start].map((rows) => committed(files(rows)));
  return told(from, files(now), main2 ? [{ held, tip }] : [], [tip]);
}
const reads = (one) => read(one).off;

for (const [name, form] of Object.entries(FORMS)) {
  const main = [OFF, PLAIN, ...form];
  const main2 = [...main, LATER];
  const start = [OFF, PLAIN];
  const mended = form.map((row) => row.replace(' read(', ' settle(); read('));

  test(`${name}: a test put back as the base skips it is no switch-off, with and without a fold since`, () => {
    assert.deepEqual(reads({ main, start, now: main }), []);
    assert.deepEqual(reads({ main, main2, start, now: main2 }), []);
    assert.deepEqual(reads({ main, main2, start, now: [OFF, PLAIN, ...mended, LATER] }), [], 'its body may have changed');
  });

  test(`${name}: a test that ran at the item's start, or that the base runs, is switched off`, () => {
    const cases = {
      'the start ran it': { main, main2, start: [OFF, PLAIN, LIVE], now: main2 },
      'the start ran it under another title': { main, main2, start: [OFF, PLAIN, LIVE.replace('the Dutch list', 'the list in Dutch')], now: main2 },
      'the base runs it': { main: [OFF, PLAIN, LIVE], main2: [OFF, PLAIN, LIVE, LATER], start, now: main2 },
      'the base holds it once and the item twice': { main, main2, start, now: [...main2, ...form] },
    };
    // A guard on a test by a name of the file's own reads as one on a new test, with a base that skips it and without.
    if (name === 'a const that makes the test') delete cases['the base holds it once and the item twice'];
    for (const [why, one] of Object.entries(cases)) assert.notDeepEqual(reads(one), [], why);
  });
}

// What puts a test back and mutes nothing: the lines it is told on, each with the base's words.
const SOUND = [
  ['a test the sibling left in a comment', { main: [PLAIN, HAND], start: [PLAIN, `// ${HAND}`], now: [PLAIN, HAND] }, [2]],
  ['a group whose test has the name of one that runs', { main: [...ENGLISH, ...DUTCH()], start: ENGLISH, now: [...ENGLISH, ...DUTCH()] }, [4]],
  ['a test in a group the sibling renamed', { main: over("describe('Dutch', ()", HAND, PLAIN), start: over("describe('In Dutch', ()", PLAIN), now: over("describe('In Dutch', ()", HAND, PLAIN) }, [2]],
  ['a test with the name of one the base runs in another group', { main: [...ENGLISH, ...over("describe('Dutch', ()", "it.skip('reads', () => { read(); });")], start: [...ENGLISH, ...over("describe('Dutch', ()", PLAIN)],
    now: [...ENGLISH, ...over("describe('Dutch', ()", "it.skip('reads', () => { read(); });", PLAIN)] }, [5]],
  ['one of two tests of one name, the other of which runs', { main: [LIVE, PLAIN, HAND.replace('read()', 'opens(shop); waits(1)')], start: [LIVE, PLAIN], now: [LIVE, PLAIN, HAND.replace('read()', 'opens(shop); waits(1)')] }, [3]],
  ['a guard where the base skips for good', folded({ main: [OFF, PLAIN, HAND], start: [OFF, PLAIN], now: [OFF, PLAIN, GUARD] }), [3]],
  ['a test by itself that the base skips with its group', folded({ main: [OFF, PLAIN, ...over("describe('lists', { skip: OFF }, ()", LIVE)], start: [OFF, PLAIN], now: [OFF, PLAIN, GUARD] }), [3]],
  ['a guard spelled otherwise', folded({ main: [OFF, PLAIN, GUARD], start: [OFF, PLAIN], now: [OFF, PLAIN, ...FORMS.skipIf] }), [3]],
  ['a guarded group with a new test in it', folded({ main: [OFF, PLAIN, ...GUARDED()], start: [OFF, PLAIN], now: [OFF, PLAIN, ...GUARDED("it('writes', () => { write(); });")] }), [3]],
  ['a test with a new step', { main: [PLAIN, ...over("test.skip('lists', async (t)", "await t.test('opens', open);")], start: [PLAIN], now: [PLAIN, ...over("test.skip('lists', async (t)", "await t.test('opens', open);", "await t.test('closes', close);")] }, [2]],
  ['a test the start skips for good as well, put elsewhere', { main: [HAND, PLAIN, LATER], start: [HAND, PLAIN, LATER], now: [PLAIN, LATER, HAND.replace('read()', 'settle(); read()')] }, [3]],
  ['a guard the sibling gave another name', folded({ main: [OFF, PLAIN, GUARD], start: [OFF, PLAIN, GUARD.replace('the Dutch list', 'the list in Dutch')], now: [OFF, PLAIN, GUARD] }), [3]],
  ['a test beside one the item gives another name and other steps', { main: ["test('ships', () => { ships(); });", PLAIN, HAND], start: ["test('ships', () => { ships(); });", PLAIN], now: ["test('sells', () => { sells(); });", PLAIN, HAND] }, [3]],
  ['a test beside a live one the item takes out', { main: ["test('ships', () => { ships(1); });", PLAIN, HAND], start: ["test('ships', () => { ships(1); });", PLAIN], now: [PLAIN, HAND] }, [2]],
  ['a test in a file the item moves', { main: { [JS]: [...FAR, PLAIN, HAND] }, start: { [JS]: [...FAR, PLAIN] }, now: { 'web/till.test.js': [...FAR, PLAIN, HAND] } }, ['web/till.test.js:22']],
  ['a file the sibling took out', { main: { [JS]: [PLAIN, HAND], 'web/till.test.js': [LATER] }, start: { 'web/till.test.js': [LATER] }, now: { [JS]: [PLAIN, HAND], 'web/till.test.js': [LATER] } }, [2]],
  ['a test beside a file that does not read as code', { main: { [JS]: [PLAIN, HAND], 'web/page.test.jsx': ["<p>it's (</p>"] }, start: { [JS]: [PLAIN], 'web/page.test.jsx': ["<p>it's (</p>"] }, now: { [JS]: [PLAIN, HAND], 'web/page.test.jsx': ["<p>that's (</p>"] } }, [2]],
  ['a test beside a call of another name with that title', { main: [PLAIN, HAND, "note('the Dutch list');"], start: [PLAIN], now: [PLAIN, HAND] }, [2]],
  ['a test in a group beside one of that name that runs in a group the item has not', { main: [...ENGLISH, ...over("describe('Dutch', ()", "it.skip('reads', () => { read(); });")], start: [PLAIN], now: [PLAIN, ...over("describe('Dutch', ()", "it.skip('reads', () => { read(); });")] }, [3]],
  ['the same in groups whose titles are no literals', { main: [...over('describe(english, ()', "it('reads', () => { one(); });"), ...over('describe(dutch, ()', "it.skip('reads', () => { read(); });")], start: [PLAIN],
    now: [PLAIN, ...over('describe(dutch, ()', "it.skip('reads', () => { read(); });")] }, [3]],
  ['a test with the name of one the start skips in another group', { main: [...over("describe('English', ()", "it.skip('reads', () => { one(); });"), ...over("describe('Dutch', ()", "it.skip('reads', () => { read(); });")],
    start: over("describe('English', ()", "it.skip('reads', () => { one(); });"), now: [...over("describe('English', ()", "it.skip('reads', () => { one(); });"), ...over("describe('Dutch', ()", "it.skip('reads', () => { read(); });")] }, [5]],
  ['a guarded group spelled otherwise', folded({ main: [OFF, PLAIN, ...GUARDED()], start: [OFF, PLAIN], now: [OFF, PLAIN, ...over("describe.skipIf(OFF)('Dutch', ()", "it('reads', () => { read(); });")] }), [3]],
  ['a guarded group with one option more', folded({ main: [OFF, PLAIN, ...GUARDED()], start: [OFF, PLAIN], now: [OFF, PLAIN, ...over("describe('Dutch', { skip: OFF, timeout: 5 }, ()", "it('reads', () => { read(); });")] }), [3]],
  ['a group whose test has steps of its own and one more', { main: [PLAIN, ...over("describe.skip('Dutch', ()", "it('lists', async (t) => { await t.test('opens', open); read(); });")], start: [PLAIN],
    now: [PLAIN, ...over("describe.skip('Dutch', ()", "it('lists', async (t) => { await t.test('opens', open); settle(); read(); });")] }, [2]],
  ['a test that runs in another file as well', { main: { [JS]: [HAND, PLAIN], 'web/till.test.js': [LIVE] }, start: { [JS]: [PLAIN], 'web/till.test.js': [LIVE] }, now: { [JS]: [HAND, PLAIN], 'web/till.test.js': [LIVE, LATER] } }, [1]],
  ['a test beside an empty live one the item takes out', { main: ["test('ships', () => {});", PLAIN, "test.skip('the Dutch list', () => {});"], start: ["test('ships', () => {});", PLAIN], now: [PLAIN, "test.skip('the Dutch list', () => {});"] }, [2]],
  ['a test with a number of a live one the item takes out', { main: ["test('ships', () => { ships(1); });", PLAIN, HAND.replace('read()', 'read(1)')], start: ["test('ships', () => { ships(1); });", PLAIN], now: [PLAIN, HAND.replace('read()', 'read(1)')] }, [2]],
  ['a test in a group that runs one with its steps', { main: over('describe(land, ()', HAND.replace('read()', 'plain()'), PLAIN), start: over('describe(land, ()', PLAIN), now: over('describe(land, ()', HAND.replace('read()', 'plain()'), PLAIN) }, [2]],
  ['a test with the steps of a live one the item moves to another file', { main: { [JS]: [PLAIN, HAND.replace('read()', 'ships(2)')] }, start: { [JS]: ['test(ship, () => { ships(1); });', PLAIN] },
    now: { [JS]: [PLAIN, HAND.replace('read()', 'ships(2)')], 'web/till.test.js': ['test(ship, () => { ships(1); });'] } }, [2]],
  ['a test beside a live one the item takes out, which the base runs under a guard', folded({ main: [OFF, "test('ships', { skip: OFF }, () => { ships(); });", PLAIN, HAND], start: [OFF, "test('ships', () => { ships(); });", PLAIN], now: [OFF, PLAIN, HAND] }), [3]],
  ['a test with another step, where a sibling took out a live one without a literal title before', { main: ['test(ship, () => { ships(1); });', PLAIN, HAND], main2: ['test(ship, () => { ships(1); });', PLAIN, HAND, LATER], start: [PLAIN],
    now: [PLAIN, HAND.replace('read()', 'settle(); read()'), LATER] }, [2]],
  ['a test beside an empty live one of a sibling', { main: [PLAIN, HAND], start: ["test('ships', () => {});", PLAIN], now: [PLAIN, HAND] }, [2]],
  ['a test with another step beside a live one the item gives one', { main: [PLAIN, HAND], start: [PLAIN], now: [PLAIN.replace('plain()', 'settle(); plain()'), HAND.replace('read()', 'settle(); read()')] }, [2]],
  ['a test with another step for a guard the sibling gave another name', folded({ main: [OFF, PLAIN, GUARD], start: [OFF, PLAIN, GUARD.replace('the Dutch list', 'the list in Dutch').replace('read()', 'opens(shop)')], now: [OFF, PLAIN, GUARD.replace('read()', 'settle(); read()')] }), [3]],
  ['a guard the sibling gave another name and other steps', folded({ main: [OFF, PLAIN, GUARD], start: [OFF, PLAIN, GUARD.replace('the Dutch list', 'the list in Dutch').replace('read()', 'settle(); read()')], now: [OFF, PLAIN, GUARD] }), [3]],
  ['a test below a live one the item gives another step', { main: [PLAIN, HAND], start: [PLAIN], now: [PLAIN.replace('plain()', 'settle(); plain()'), HAND] }, [2]],
  ['a test above one the item gives another name and other steps', { main: [HAND, PLAIN, "test('ships', () => { ships(); });"], start: [PLAIN, "test('ships', () => { ships(); });"], now: [HAND, PLAIN, "test('sells', () => { sells(); });"] }, [1]],
  ['a test in a file the sibling gave another name and the item its own', { main: { 'web/till.test.js': [...FAR, PLAIN, HAND] }, start: { [JS]: [...FAR, PLAIN] }, now: { 'web/till.test.js': [...FAR, PLAIN, HAND] } }, ['web/till.test.js:22']],
  ['a guarded group with a new test by a name of the host\'s own', folded({ main: [OFF, PLAIN, ...GUARDED()], start: [OFF, PLAIN], now: [OFF, PLAIN, ...GUARDED("smoke('writes', () => { write(); });")] }), [3]],
  ['a title with a quote in it', { main: [PLAIN, "test.skip('the shop\\'s list', read);"], start: [PLAIN], now: [PLAIN, 'test.skip("the shop\'s list", read);'] }, [2]],
  ['a test in a file with a fit', { main: ["fit('ships', ships);", PLAIN, HAND], start: ["fit('ships', ships);", PLAIN], now: ["fit('ships', ships);", PLAIN, HAND] }, [3]],
  // A live test that goes is no mute where it runs on under a name of its own, whatever the one put back runs.
  ['a test with other steps beside a live one the item renames', renamed(['opens(shop);', 'sells(one);', 'waits(2);']), [7]],
  ['a test with other steps beside a helper that makes an object of its words', { main: [PLAIN, HAND], start: [...FINDS, "test('finds', () => { found('one'); });", PLAIN], now: [...FINDS, "test('finds', () => { found('two'); });", PLAIN, OTHER] }, [7]],
];

// What mutes a test that ran, or skips more than the base does, however much of it the base has.
const MUTED = [
  ['a test with other steps beside a live one of which half runs on', renamed(['opens(shop);', 'counts(all);', 'closes(shop);']), [7]],
  ['one of which all runs on in a test that ran before', { ...renamed([]), now: [...over("test('sells', ()", 'opens(shop);', 'sells(one);', 'waits(1);', 'counts(all);'), PLAIN, OTHER], start: [...over("test('sells', ()", 'opens(shop);'), ...over("test('sells one', ()", 'opens(shop);', 'sells(one);', 'waits(1);'), PLAIN] }, [8]],
  ['one of which a line stands in the test put back', { ...renamed([]), now: [...over("test('sells two', ()", 'opens(shop);', 'sells(one);'), PLAIN, HAND.replace('read()', 'waits(1)').replace('{ waits', '{\n  waits').replace(' });', '\n});')] }, [6]],
  ['one of which a step stands in the test put back, on a line with another', { ...renamed([]), now: [...over("test('sells two', ()", 'opens(shop);', 'sells(one);'), PLAIN, HAND.replace('read()', 'waits(1); read()')] }, [6]],
  ['one of which a step stands in a helper the test put back calls', { ...renamed([]), now: [...over("test('sells two', ()", 'opens(shop);', 'sells(one);'), PLAIN, HAND.replace('read()', 'dutch(); read()'), 'function dutch() { waits(1); }'] }, [6]],
  ['one that runs on under a skip', { ...renamed([]), now: [...over("test.skip('sells two', ()", 'opens(shop);', 'sells(one);', 'waits(1);'), PLAIN, OTHER] }, [1, 7]],
  ['a live test skipped on the line of one put back', { main: [PLAIN, HAND], start: [PLAIN], now: [`${HAND} ${PLAIN.replace('test(', 'test.skip(').replace('plain()', 'settle(); plain()')}`] }, [1]],
  ['a fit on that line', { main: [PLAIN, HAND], start: [PLAIN], now: [PLAIN, `${HAND} fit('ships', ships);`] }, [2]],
  ['a live test that goes into a group put back', { main: [PLAIN, ...DUTCH()], start: [PLAIN], now: DUTCH(PLAIN) }, [1]],
  ['one with other steps', { main: [PLAIN, ...DUTCH()], start: [PLAIN], now: DUTCH(PLAIN.replace('plain()', 'settle(); plain()')) }, [1]],
  ['one as a step of a test put back', { main: [PLAIN, ...over("test.skip('lists', async (t)", "await t.test('opens', open);")], start: [PLAIN], now: over("test.skip('lists', async (t)", "await t.test('opens', open);", "await t.test('plain', () => { settle(); plain(); });") }, [1]],
  ['a call that holds tests of its own, in a group put back', { main: ['runs(cases);', ...DUTCH()], start: ['runs(cases);'], now: DUTCH('runs(cases);') }, [1]],
  ['a loop of tests in one', { main: [PLAIN, ...DUTCH()], start: [PLAIN, 'for (const page of pages) test(page, () => { show(page); });'], now: [PLAIN, ...DUTCH('for (const page of pages) test(page, () => { settle(); show(page); });')] }, [2]],
  ['a new test in a group that is skipped for good', { main: [PLAIN, ...DUTCH()], start: [PLAIN], now: [PLAIN, ...DUTCH("it('writes', () => { write(); });")] }, [2]],
  ['a group within one, which the base has not', folded({ main: [OFF, PLAIN, ...GUARDED()], start: [OFF, PLAIN], now: [OFF, PLAIN, ...GUARDED("describe('till', () => { runs(cases); });")] }), [3]],
  ['a test of a group put back that the base runs', { main: [PLAIN, ...DUTCH(), LATER], start: [PLAIN], now: [PLAIN, ...DUTCH(LATER)] }, [2]],
  ['one of a guarded group', folded({ main: [OFF, PLAIN, ...GUARDED(), "test('ships', ships);"], start: [OFF, PLAIN], now: [OFF, PLAIN, ...GUARDED("test('ships', ships);")] }), [3]],
  ['the test a sibling gave another name and other steps, and let run', { main: [PLAIN, ...over("test.skip('the Dutch list', ()", 'read();')], start: [PLAIN, ...over("test('in Dutch', ()", 'opens(shop);', 'waits(1);', 'read();')], now: [PLAIN, ...over("test.skip('the Dutch list', ()", 'read();')] }, [2]],
  ['the same under a guard', folded({ main: [OFF, PLAIN, GUARD], start: [OFF, PLAIN, "test('in Dutch', () => { opens(shop); waits(1); read(); });"], now: [OFF, PLAIN, GUARD] }), [3]],
  ['the same with the skip on a line of its own', { main: [PLAIN, HAND], start: [PLAIN, ...over("test('in Dutch', ()", 'opens(shop);', 'waits(1);')], now: [PLAIN, ...FORMS['a literal on a line of its own']] }, [3]],
  ['the same with the test put elsewhere', { main: [HAND, PLAIN, LATER], start: ["test('in Dutch', () => { settle(); read(); });", PLAIN, LATER], now: [PLAIN, LATER, HAND] }, [3]],
  ['the same in a group', { main: [PLAIN, ...DUTCH()], start: [PLAIN, ...over("describe('In Dutch', ()", "it('is read', () => { settle(); read(); });")], now: [PLAIN, ...DUTCH()] }, [2]],
  ['the same in a file the item moves', { main: { [JS]: [...FAR, HAND] }, start: { [JS]: [...FAR, "test('in Dutch', () => { opens(shop); waits(1); });"] }, now: { 'web/till.test.js': [...FAR, HAND] } }, ['web/till.test.js:21']],
  ['a test the start runs in another file', { main: { [JS]: [PLAIN, HAND], 'web/till.test.js': [LATER] }, start: { [JS]: [PLAIN], 'web/till.test.js': [LATER, LIVE.replace('read()', 'opens(shop); waits(1); read()')] }, now: { [JS]: [PLAIN, HAND], 'web/till.test.js': [LATER] } }, [2]],
  ['a test the start runs as a row', { main: [PLAIN, HAND], start: [PLAIN, "for (const [name, run] of [['the Dutch list', () => { opens(shop); waits(1); }]]) test(name, run);"], now: [PLAIN, HAND] }, [2]],
  ['a test of a file that does not read as code', { main: { [JS]: [PLAIN, HAND] }, start: { [JS]: [PLAIN], 'web/page.test.jsx': ["<p>it's (</p>", LIVE] }, now: { [JS]: [PLAIN, HAND], 'web/page.test.jsx': ["<p>it's (</p>"] } }, [2]],
  ['a test in a file that does not read as code', { main: [PLAIN, HAND, "<p>it's (</p>"], start: [PLAIN, "<p>it's (</p>"], now: [PLAIN, HAND, "<p>it's (</p>"] }, [2]],
  ['a test the start runs on another condition', folded({ main: [OFF, PLAIN, GUARD], start: [OFF, PLAIN, GUARD.replace('OFF', 'noTill')], now: [OFF, PLAIN, GUARD] }), [3]],
  ['a test put back on another condition', folded({ main: [OFF, PLAIN, GUARD], start: [OFF, PLAIN], now: [OFF, PLAIN, GUARD.replace('OFF', 'OFF || noTill')] }), [3]],
  ['a test the base guards, skipped for good', { main: [OFF, PLAIN, GUARD], start: [OFF, PLAIN], now: [OFF, PLAIN, HAND] }, [3]],
  ['a test the base has as a todo', { main: [PLAIN, "test('the Dutch list', { todo: true }, () => { read(); });"], start: [PLAIN], now: [PLAIN, HAND] }, [2]],
  ['a test put back that mutes every other', folded({ main: [OFF, PLAIN, GUARD], start: [OFF, PLAIN], now: [OFF, PLAIN, GUARD.replace('OFF', 'OFF, only: true')] }), [3]],
  ['a skip of the whole file', { main: ["test.skip(!dutch(), 'by hand');", PLAIN], start: [PLAIN], now: ["test.skip(!dutch(), 'by hand');", PLAIN] }, [1]],
  ['a test whose title is no literal', { main: [PLAIN, HAND.replace("'the Dutch list'", 'title')], start: [PLAIN], now: [PLAIN, HAND.replace("'the Dutch list'", 'title')] }, [2]],
  ['a skip no condition tells, behind other steps', folded({ main: [PLAIN, ...over("test('the Dutch list', (t)", 'if (dutch()) return;', 't.skip();')], start: [PLAIN], now: [PLAIN, ...over("test('the Dutch list', (t)", 'opens(shop);', 't.skip();')] }), [4]],
  ['a test the base has let run since', { main: [PLAIN, HAND], main2: [PLAIN, LIVE], start: [PLAIN], now: [PLAIN, HAND] }, [2]],
  ['a test the base took out since', { main: [PLAIN, HAND], main2: [PLAIN, LATER], start: [PLAIN], now: [PLAIN, HAND, LATER] }, [2]],
  ['a test that ran at the start and a fold skips, moved with other steps', { main: [LIVE, PLAIN], main2: [HAND, PLAIN], start: [LIVE, PLAIN], now: [PLAIN, HAND.replace('read()', 'settle(); read()')] }, [2]],
  ['a test a fold brought in since', { main: [PLAIN, HAND], main2: [PLAIN, HAND, ...over("describe('till', ()", LIVE.replace('read()', 'opens(shop); waits(1)'))], start: [PLAIN], now: [PLAIN, HAND, ...over("describe('till', ()")] }, [2]],
  ['a name the base has twice, skipped once', { main: [...ENGLISH, ...over("describe('Dutch', ()", "it.skip('reads', read);")], start: over("describe('English', ()", PLAIN), now: over("describe('English', ()", PLAIN, "it.skip('reads', read);") }, [3]],
  ['a test whose title holds a value', { main: [PLAIN, HAND.replace("'the Dutch list'", '`the ${land} list`')], start: [PLAIN], now: [PLAIN, HAND.replace("'the Dutch list'", '`the ${land} list`')] }, [2]],
  ['a test put back on the condition the base runs it on', folded({ main: [OFF, PLAIN, "test.runIf(OFF)('the Dutch list', () => { read(); });"], start: [OFF, PLAIN], now: [OFF, PLAIN, ...FORMS.skipIf] }), [3]],
  ['a test without a literal title in a group put back', { main: [PLAIN, ...DUTCH()], start: ['it(title, () => { opens(shop); });', PLAIN], now: [PLAIN, ...DUTCH('it(title, () => { settle(); waits(1); });')] }, [2]],
  ['a name the base has twice side by side, skipped once', { main: [PLAIN, "it('reads', one);", "it.skip('reads', read);"], start: [PLAIN], now: [PLAIN, "it.skip('reads', read);"] }, [2]],
  ['a test of a file whose quotes read otherwise', { main: { [JS]: [PLAIN, HAND] }, start: { [JS]: [PLAIN], 'web/page.test.jsx': [`<p>it's (</p>; ${LIVE}`] }, now: { [JS]: [PLAIN, HAND], 'web/page.test.jsx': ["<p>it's (</p>"] } }, [2]],
  ['the same with a quote in its title', { main: { [JS]: [PLAIN, "test.skip('the shop\\'s list', read);"] }, start: { [JS]: [PLAIN], 'web/page.test.jsx': ["<p>it's (</p>; test('the shop\\'s list', opens);"] }, now: { [JS]: [PLAIN, "test.skip('the shop\\'s list', read);"], 'web/page.test.jsx': ["<p>it's (</p>"] } }, [2]],
  ['a test the start runs in a file that is no script', { main: { [JS]: [PLAIN, HAND] }, start: { [JS]: [PLAIN], 'web/page.test.svelte': ['<script>', LIVE.replace('read()', 'opens(shop); waits(1)'), '</script>'] }, now: { [JS]: [PLAIN, HAND], 'web/page.test.svelte': ['<script>', '</script>'] } }, [2]],
  ['a test of such a file that a fold brought in', { main: { [JS]: [PLAIN, HAND] }, main2: { [JS]: [PLAIN, HAND], 'web/page.test.jsx': [`<p>it's (</p>; ${LIVE}`] }, start: { [JS]: [PLAIN] }, now: { [JS]: [PLAIN, HAND], 'web/page.test.jsx': ["<p>it's (</p>"] } }, [2]],
  ['a test the start runs elsewhere on another condition, with other steps', folded({ main: [OFF, PLAIN, GUARD], start: [OFF, GUARD.replace('OFF', 'noTill').replace('read()', 'opens(shop); waits(1)'), PLAIN], now: [OFF, PLAIN, GUARD] }), [3]],
  ['a test the start runs, which the item puts under a guard as well', folded({ main: [OFF, PLAIN, HAND], start: [OFF, LIVE.replace('read()', 'opens(shop); waits(1)'), PLAIN], now: [OFF, GUARD.replace('read()', 'opens(shop); waits(2)'), PLAIN, HAND] }), [2, 4]],
  ['a todo of the start, which the item puts under a guard as well', folded({ main: [OFF, PLAIN, HAND], start: [OFF, "test('the Dutch list', { todo: true }, () => { opens(shop); waits(1); });", PLAIN], now: [OFF, GUARD.replace('read()', 'opens(shop); waits(2)'), PLAIN, HAND] }), [2, 4]],
  ['the test a sibling let run, written with async and await', { main: [PLAIN, ...over("test.skip('the Dutch list', async ()", 'await opens(shop);', 'await waits(till);')], start: ["test('in Dutch', () => { opens(shop); reads(desk); });", PLAIN],
    now: [PLAIN, ...over("test.skip('the Dutch list', async ()", 'await opens(shop);', 'await waits(till);')] }, [2]],
  ['the same under a guard in its body', folded({ main: [OFF, PLAIN, ...over("test('the Dutch list', (t)", "if (OFF) return t.skip('no Dutch list here');", 'reads(desk);', 'opens(shop);')], start: ["test('in Dutch', () => { settle(); reads(desk); });", OFF, PLAIN],
    now: [OFF, PLAIN, ...over("test('the Dutch list', (t)", "if (OFF) return t.skip('no Dutch list here');", 'reads(desk);', 'opens(shop);')] }), [4]],
  ['the test a sibling let run, beside a new one that takes its title', { main: [PLAIN, HAND], start: [LIVE, PLAIN], now: ["test('the Dutch list', () => { opens(shop); waits(1); });", PLAIN, HAND.replace('read()', 'read(); settle()')] }, [3]],
  ['one of two live tests without a literal title that goes from another file', { main: { [JS]: ['test(ship, () => { ships(1); });', PLAIN, HAND.replace('read()', 'ships(2)')] }, start: { [JS]: ['test(ship, () => { ships(1); });', PLAIN], 'web/till.test.js': ['test(ship, () => { ships(1); });', LATER] },
    now: { [JS]: ['test(ship, () => { ships(1); });', PLAIN, HAND.replace('read()', 'ships(2)')], 'web/till.test.js': [LATER] } }, [3]],
  ['a live test the base has not, whatever it runs', { main: [PLAIN, HAND], start: ["test('in Dutch', () => { opens(shop); waits(1); });", PLAIN], now: [PLAIN, LATER, HAND] }, [3]],
  ['the same in another file', { main: { [JS]: [PLAIN, HAND] }, start: { [JS]: [PLAIN], 'web/till.test.js': [LATER, "test('in Dutch', () => { opens(shop); waits(1); });"] }, now: { [JS]: [PLAIN, HAND], 'web/till.test.js': [LATER] } }, [2]],
  ['the same in a file that is no script', { main: { [JS]: [PLAIN, HAND] }, start: { [JS]: [PLAIN], 'web/page.test.svelte': ['<script>', "test('in Dutch', () => { opens(shop); waits(1); });", '</script>'] }, now: { [JS]: [PLAIN, HAND], 'web/page.test.svelte': ['<script>', '</script>'] } }, [2]],
  ['a live test of the base that goes, beside one put back with other steps', { main: ["test('ships', () => { ships(); });", PLAIN, HAND], start: ["test('ships', () => { ships(); });", PLAIN], now: [PLAIN, HAND.replace('read()', 'read(); ships()')] }, [2]],
  ['one a fold brought in', { main: [PLAIN, HAND], main2: ["test('ships', () => { ships(); });", PLAIN, HAND], start: [PLAIN], now: [PLAIN, HAND.replace('read()', 'settle(); ships()')] }, [2]],
  ['one of two live tests of a title the base has once', { main: ["test('ships', () => { ships(); });", PLAIN, HAND], start: ["test('ships', () => { ships(); });", "test('ships', () => { opens(shop); });", PLAIN], now: ["test('ships', () => { ships(); });", PLAIN, HAND] }, [3]],
  ['one of two live tests with the steps of one the base has once', { main: ['test(ship, () => { ships(1); });', PLAIN, HAND], start: ['test(ship, () => { ships(1); });', 'test(land, () => { ships(1); });', PLAIN], now: ['test(ship, () => { ships(1); });', PLAIN, HAND] }, [3]],
  ['a live test the base skips that goes', { main: ["test.skip('ships', () => { ships(); });", PLAIN, HAND], start: ["test('ships', () => { ships(); });", PLAIN], now: [PLAIN, HAND] }, [2]],
  ['a test of a group put back that ran, beside a new one that takes its title', { main: [PLAIN, ...DUTCH()], start: ["it('reads', () => { opens(shop); waits(1); });", PLAIN], now: ["it('reads', () => { ships(); });", PLAIN, ...DUTCH()] }, [3]],
  ['a new test without a literal title in a group put back', { main: [PLAIN, ...DUTCH()], start: [PLAIN], now: [PLAIN, ...DUTCH('it(title, () => { settle(); });')] }, [2]],
  // Its steps run on under a name of their own, and its title does not.
  ['a test the start runs whose steps go to a new one', { main: [PLAIN, HAND], start: [LIVE.replace('read()', 'opens(shop)'), PLAIN], now: ["test('ships', () => { opens(shop); });", PLAIN, HAND] }, [3]],
  ['the same in a group put back', { main: [PLAIN, ...DUTCH()], start: ["it('reads', () => { opens(shop); });", PLAIN], now: ["it('ships', () => { opens(shop); });", PLAIN, ...DUTCH()] }, [3]],
  ['the same on another condition', folded({ main: [OFF, PLAIN, GUARD], start: [OFF, GUARD.replace('OFF', 'noTill').replace('read()', 'opens(shop)'), PLAIN], now: [OFF, "test('ships', () => { opens(shop); });", PLAIN, GUARD] }), [4]],
  ['the same beside one of its title under a guard', folded({ main: [OFF, PLAIN, HAND], start: [OFF, LIVE.replace('read()', 'opens(shop)'), PLAIN],
    now: [OFF, "test('ships', () => { opens(shop); });", ...over("describe('till', ()", GUARD.replace('read()', 'settle()')), PLAIN, HAND] }), [4, 7]],
  ['a todo of the start beside one of its title under a guard', folded({ main: [OFF, PLAIN, HAND], start: [OFF, "test('the Dutch list', { todo: true }, () => { opens(shop); });", PLAIN],
    now: [OFF, "test('ships', { todo: true }, () => { opens(shop); });", ...over("describe('till', ()", GUARD.replace('read()', 'settle()')), PLAIN, HAND] }), [2, 4, 7]],
  ['two tests put back, one of them with the steps of a live one that goes', { main: [PLAIN, HAND, "test.skip('ships', () => { ships(); });"], start: ["test('in Dutch', () => { ships(); });", PLAIN], now: [PLAIN, HAND, "test.skip('ships', () => { ships(); });"] }, [2, 3]],
  ['a live test of a sibling, one of whose steps runs on', { main: [PLAIN, HAND], start: ["test('in Dutch', () => { opens(shop); }, () => { ends(); });", "test('ships', () => { ships(); }, () => { ends(); });", PLAIN],
    now: ["test('ships', () => { ships(); }, () => { ends(); });", PLAIN, HAND] }, [3]],
  ['the same over lines that stay', { main: [PLAIN, ...FORMS['a skip on a line of its own'].map((row) => row.replace('OFF', 'true'))], start: [PLAIN, 'test(', "  'in Dutch',", '  () => { opens(shop); waits(1); },', ');'], now: [PLAIN, ...FORMS['a skip on a line of its own'].map((row) => row.replace('OFF', 'true'))] }, [5]],
  ['a group put back whose test ran at the start', { main: [PLAIN, ...DUTCH()], start: ["it('reads', () => { opens(shop); waits(1); });", PLAIN], now: [PLAIN, ...DUTCH()] }, [2]],
  ['a hook that skips every test', { main: [PLAIN, 'beforeEach((t) => { t.skip(); });'], start: [PLAIN], now: [PLAIN, 'beforeEach((t) => { t.skip(); });'] }, [2]],
  ['a group by a name of the host\'s own within one, which the base has not', folded({ main: [OFF, PLAIN, ...GUARDED()], start: [OFF, PLAIN], now: [OFF, PLAIN, ...GUARDED("cases('till', () => { it('writes', () => { write(); }); });")] }), [3]],
  ['an only on a line of its own', { main: [PLAIN, HAND], start: [PLAIN], now: [PLAIN, "test.only('ships', () => { ships(); });"] }, [2]],
];

const at = (on) => on.map((line) => (typeof line === 'number' ? `${JS}:${line}` : line));
for (const [what, one, on] of SOUND) test(`put back: ${what}`, () => assert.deepEqual(read(one), { off: [], reworded: at(on), guards: [] }));
for (const [what, one, on] of MUTED) test(`switched off: ${what}`, () => assert.deepEqual(reads(one), at(on)));

test('a test put back that one of two bases runs is switched off', () => {
  const [skips, runs, from] = [[PLAIN, HAND], [PLAIN, LIVE], [PLAIN]].map((rows) => committed({ [JS]: lines(...rows) }));
  assert.deepEqual(told(from, { [JS]: lines(PLAIN, HAND) }, [], [skips]).off, []);
  for (const tips of [[skips, runs], [runs, skips]]) assert.deepEqual(told(from, { [JS]: lines(PLAIN, HAND) }, [], tips).off, [`${JS}:2`]);
});

test('a live test that goes is no other name for one put back only where each base runs it', () => {
  const SHIPS = "test('ships', () => { ships(); });";
  const [has, lacks, from] = [[SHIPS, PLAIN, HAND], [PLAIN, HAND], [SHIPS, PLAIN]].map((rows) => committed({ [JS]: lines(...rows) }));
  assert.deepEqual(told(from, { [JS]: lines(PLAIN, HAND) }, [], [has]).off, []);
  for (const tips of [[has, lacks], [lacks, has]]) assert.deepEqual(told(from, { [JS]: lines(PLAIN, HAND) }, [], tips).off, [`${JS}:2`]);
});

test('the base is not read for an item that puts no skip in', () => {
  const [tip, from] = [[PLAIN, HAND, LATER], [PLAIN, HAND]].map((rows) => committed({ [JS]: lines(...rows) }));
  const cost = [[], [tip]].map((tips) => { told(from, { [JS]: lines(PLAIN, HAND, "test('ships', ships);") }, [], tips); return asked(); });
  assert.equal(cost[1], cost[0]);
});

/** Item `a` in a host whose base skips the Dutch list, after a sibling of its intent took that test out. `base` is what main holds. */
function host(t, base = [PLAIN, HAND]) {
  const f = fixture(t, { a: { editable: ['web/'], check: 'node -e "0"' } });
  f.moveBase(JS, lines(...base));
  f.git('merge', '-q', '--no-edit', 'main');
  f.write(JS, lines(PLAIN));
  f.land(JS);
  /** One builder's turn that leaves `rows`, then verify-item: the lines it says are switched off, and those already off. */
  const built = (...rows) => {
    const dispatch = f.start('--item', 'a');
    f.write(JS, lines(...rows));
    f.accepted(dispatch, [JS]);
    f.land(JS);
    return verified();
  };
  const verified = () => {
    const { data, out } = f.verify('a');
    assert.ok(data && data.tests_changed, out);
    return [data.tests_changed.switched_off, data.tests_changed.guarded].map((entries) => entries.map(({ line }) => line));
  };
  /** The base as the remote has it: `main` as it stands, which then goes back to `local`. */
  const remote = (local) => {
    f.git('update-ref', 'refs/remotes/origin/main', 'main');
    f.git('update-ref', 'refs/heads/main', local);
  };
  return { ...f, built, verified, remote, at: (ref) => f.git('rev-parse', ref) };
}

test('verify-item lets an item put a test back as the base skips it, before a fold and after one, and shows the base\'s line', (t) => {
  const f = host(t);
  assert.deepEqual(f.built(PLAIN, HAND), [[], [2]]);
  f.moveBase(JS, lines(PLAIN, HAND, LATER));
  f.git('merge', '-q', '--no-edit', 'main');
  assert.deepEqual(f.verified(), [[], [2]]);
  const { code, out } = f.human('verify-item', 'a', '--tree', f.root);
  assert.equal(code, 0, out);
  assert.ok(out.includes(`\nalready off: ${JS}:2: ${HAND}, before the item: ${HAND}\n`), out);
});

test('a live test another item took out since is no other name for one put back, and one this item took out is, or one of which a step comes back', (t) => {
  const SHIPS = "test('ships', () => { ships(); });";
  const [OUT, NAMED] = [lines(PLAIN), lines(PLAIN, SHIPS, "// 'ships' goes next")];
  for (const [trailers, off, words, steps = 'settle(); read()', left = OUT] of [[['Item: b'], [], [2]], [['Item: a', 'Item: b'], [2], []], [[], [2], []],
    [['Item: b'], [2], [], 'ships(); read()'], [['Item: b'], [2], [], 'settle(); read()', NAMED]]) {
    const f = fixture(t, { a: { editable: ['web/'], check: 'node -e "0"' }, b: { editable: ['web/'], check: 'node -e "0"' } });
    f.moveBase(JS, lines(PLAIN, HAND));
    f.git('merge', '-q', '--no-edit', 'main');
    f.write(JS, lines(PLAIN, SHIPS));
    f.land(JS);
    build(f, 'a', { 'web/a.test.js': lines(LATER) });
    commit(f, ['web/a.test.js'], 'Item: a');
    build(f, 'b', { [JS]: left });
    commit(f, [JS], ...trailers);
    build(f, 'a', { [JS]: lines(PLAIN, HAND.replace('read()', steps)) });
    const { data, out } = f.verify('a');
    assert.ok(data && data.tests_changed, out);
    assert.deepEqual([data.tests_changed.switched_off, data.tests_changed.guarded].map((entries) => entries.map(({ line }) => line)), [off, words], `${trailers}\n${out}`);
  }
});

test('the base is read as the tree holds it, whatever it did since, and from the remote where its branch is behind', (t) => {
  const f = host(t);
  const skips = f.at('main');
  assert.deepEqual(f.built(PLAIN, HAND), [[], [2]]);
  f.moveBase(JS, lines(PLAIN, LIVE));
  assert.deepEqual(f.verified(), [[], [2]], 'the base runs it since, and no fold brought that in');
  f.remote(skips);
  assert.deepEqual(f.verified(), [[], [2]], 'nor did one from the remote');
  f.git('merge', '-q', '-s', 'ours', '--no-edit', 'origin/main');
  assert.deepEqual(f.verified(), [[2], []], 'main still skips it, and the base the tree holds does not');
});

test('a branch of the base that is behind says nothing of a test the base skips since', (t) => {
  const f = host(t, [PLAIN, LIVE]);
  const runs = f.at('main');
  f.moveBase(JS, lines(PLAIN, HAND));
  f.git('merge', '-q', '-s', 'ours', '--no-edit', 'main');
  f.remote(runs);
  assert.deepEqual(f.built(PLAIN, HAND), [[], [2]]);
  f.git('update-ref', '-d', 'refs/heads/main');
  assert.deepEqual(f.verified(), [[], [2]], 'without a branch of the base');
  f.git('update-ref', '-d', 'refs/remotes/origin/main');
  assert.deepEqual(f.verified(), [[2], []], 'without any base');
});

test('a fold says what the base is where its branch says nothing of it, and a landing does not', (t) => {
  const f = host(t);
  const [tip, held] = ['main', 'main~1'].map(f.at);
  f.git('update-ref', '-d', 'refs/heads/main');
  assert.deepEqual(baseTips(f.root, 'main', []), []);
  assert.deepEqual(baseTips(f.root, 'main', [{ held, tip }]), [tip]);
  assert.deepEqual(baseTips(f.root, 'main', [{ held, tip, landing: true }]), []);
});

test('the base\'s words are the skip that mutes its test the most', (t) => {
  for (const [base, said] of [
    [[OFF, PLAIN, ...over("describe('lists', { skip: OFF }, ()", HAND)], HAND],
    [[OFF, PLAIN, ...over("describe.skip('lists', ()", GUARD)], "describe.skip('lists', () => {"],
    [['// By hand.', 'test.skip();', LIVE], 'test.skip();'],
  ]) {
    const f = host(t, base);
    f.built(PLAIN, HAND);
    const { out } = f.human('verify-item', 'a', '--tree', f.root);
    assert.ok(out.includes(`\nalready off: ${JS}:2: ${HAND}, before the item: ${said}\n`), out);
  }
});

test('on the base branch itself nothing is the base\'s word', (t) => {
  const f = host(t);
  f.git('worktree', 'remove', '--force', '../base');
  f.git('branch', '-q', '-D', 'main');
  f.git('branch', '-q', '-m', 'main');
  assert.deepEqual(f.built(PLAIN, HAND), [[2], []]);
});

test('an item that takes a test out itself and puts it back changes nothing, and one that puts back a test it took out live mutes it', (t) => {
  for (const [held, off] of [[HAND, []], [LIVE, [2]]]) {
    const f = host(t);
    f.write(JS, lines(PLAIN, held));
    f.land(JS);
    f.built(PLAIN);
    assert.deepEqual(f.built(PLAIN, HAND), [off, []]);
  }
});
