'use strict';

// What a test still does refuses no answer for a test that is put back (run-test-lost.cjs, run-test-under.cjs), though it says or does it in another
// way: behind something new that ends nothing, in a loop, in another file, or by a name whose value shows. Each way is held on both sides: where the
// step is done it is neither refused nor told, where that does not show it is told by its place, and where it is surely lost the answer is refused
// still.

const assert = require('node:assert/strict');
const test = require('node:test');

const { JS, answeredOver } = require('./run-test-changes-fixture.cjs');

const [HELP, SEND, NEW] = ['web/helpers.js', "await clicks(page, 'Send all');", 'web/desk.test.js'];
const over = (head, ...rows) => [`${head} => {`, ...rows.map((row) => `  ${row}`), '});'];
const runs = (title, ...rows) => over(`test('${title}', async ()`, ...rows);
const made = (head, ...rows) => [`async function ${head} {`, ...rows.map((row) => `  ${row}`), '}'];
const OPENS = ['const page = await launch({ shop: name });', 'await page.goto(`/desk/${name}`);', 'return { page };'];
const harness = (opens = OPENS, more = []) => [...made('opens(name)', ...opens), ...made('clicks(page, label)', "await page.locator('button', { hasText: label }).click();"), ...more, 'module.exports = { clicks, does, opens, sends };'];
const HEAD = ["const { clicks, does, opens, sends } = require('./helpers');"];
const OPEN = ["const { page } = await opens('answers');", "await clicks(page, 'Questions');"];
const OWN = ["const { page } = await opens('buyer');", "await clicks(page, 'Ask');"];

/** A harness with a function whose second step is the same whatever it is given, and with `guard` before that. */
const DOES = (...guard) => harness(OPENS, made('does(page, field)', ...guard, 'await page.locator(field).click();', READY));
const READY = "await page.waitForSelector('.ready');";
/**
 * An item whose running test did `was`, or ran as `stands` says, and does `now`, or runs as `all` says, with `rows` under the skip that the base has,
 * where a test beside it is gone, so that its line is held. `before` stands above the tests at the start and `top` now, `help` is the harness now, and
 * `files` are others now, those of `stood` also at the item's start.
 */
const item = ({ was = [...OPEN, SEND], stands = runs('sells', ...was), now = was, all = runs('sells', ...now), rows = [...OWN, SEND], before = [], top = [], help = harness(), began = harness(), files = {}, stood = {} }) => {
  const own = (some, helper, more) => ({ [HELP]: helper, ...more, [JS]: some });
  const then = (some) => own([...HEAD, ...some], began, stood);
  return { main: then(over("test.skip('the Dutch list', async ()", ...OWN)), start: then([...before, ...stands, ...runs('counts', 'counts(9);', 'lends(9);')]), now: own([...HEAD, ...top, ...all, ...over("test.skip('the Dutch list', async ()", ...rows)], help, { ...stood, ...files }) };
};
/** What an answer for it is told with, each place as its row and its step, or for one that is refused the place where the lost step stands. */
const said = (one) => {
  const { off, guarded: [line] } = answeredOver(one, [[`${JS}: the Dutch list`, 'held side by side']]);
  const rowAt = (file, at) => one.now[file][at - 1].trim();
  const refused = off.find(({ unanswered }) => unanswered);
  if (refused) return refused.unanswered.replace(/^.* stands under that very skip at (.+?):(\d+), .*$/, (_, file, at) => `refused: ${rowAt(file, Number(at))}`);
  return (line.answer.may ?? []).map(({ at }) => rowAt(at.file, at.line));
};
const [REFUSED, TOLD] = [`refused: ${SEND}`, [SEND]];
/** Where the step stands behind something, what its helper does stands there as well. */
const BOTH = [SEND, "await page.locator('button', { hasText: label }).click();"];
const behind = (...rows) => ({ now: [...OPEN, ...rows, SEND] });
const loop = (head, more = {}) => ({ now: [...OPEN, `${head} {`, `  ${SEND}`, '}'], ...more });
const says = (step, more = {}) => ({ now: [...OPEN, step], ...more });
const WORDS = { 'web/words.json': ['{ "all": "Send all", "one": "Send one" }'] };
const labels = (step, rows) => says(step, { top: ["const { LABELS } = require('./labels');"], files: { 'web/labels.js': [...rows, 'module.exports = { LABELS };'] } });
const ALL = (what) => `const LABELS = { all: 'Send ${what}' };`;
const TAKES = ["const { LABELS } = require('./labels');"];
const asks = (...rows) => ({ now: [...OPEN, ...rows], top: made('asks(page)', SEND) });
const arrow = (name) => [`const ${name} = async () => {`, `  ${SEND}`, '};'];
const worked = (...rows) => over('test(`${AREA} sells`, async ()', ...rows);
const SOFT = "await page.getByRole('button', { name: 'Send all' }).click();";
const moved = (file, title, ...rows) => ({ all: [], files: { [file]: [...HEAD, "describe('answers', () => {", ...runs(title, ...rows), '});'] } });

/** The harness with a function that sends what the name `what` stands for, below the row `top`. */
const sent = (top, what) => [top, ...harness(OPENS, made('sends(page)', `await clicks(page, ${what});`))];

for (const [what, one, expected = []] of [
  // Nothing by itself.
  ['a list that began with nothing in it', { was: ['const rows = [];', ...OPEN], now: OPEN, rows: ['const seen = [];', ...OWN] }],
  ['an object that did', { was: ['const rows = {};', ...OPEN], now: OPEN, rows: ['const seen = {};', ...OWN] }],
  ['a count', { was: ['let count = 0;', ...OPEN], now: OPEN, rows: ['let at = 0;', ...OWN] }],
  // Only by the name of its call, which the base's own test makes there as well: `kind` may be 'buyer'.
  ['a list of names that is handed back', { was: ['const { page } = await opens(kind);'], now: ['const { page } = await lands(kind);'], rows: ["const { page } = await opens('buyer');"] }, ["const { page } = await opens('buyer');"]],
  ['that only sets a time', { was: ['test.setTimeout(60000);', ...OPEN], now: OPEN, rows: ['test.setTimeout(60000);', ...OWN] }],
  ['that waits for a time', { was: [...OPEN, 'await page.waitForTimeout(500);'], now: OPEN, rows: [...OWN, 'await page.waitForTimeout(500);'] }],
  ['that says how many checks there are', { was: ['expect.assertions(1);', ...OPEN], now: OPEN, rows: ['expect.assertions(1);', ...OWN] }, ['expect.assertions(1);']],
  ['that takes a thing apart', { was: [...OPEN, 'const { rows, card } = page;'], now: OPEN, rows: [...OWN, 'const { rows, card } = page;'] }, ['const { rows, card } = page;']],
  // What a helper does whatever it is given.
  ['of a helper that is given another value there', { began: DOES(), help: DOES(), was: [...OPEN, "await does(page, 'title');"], now: OPEN, rows: [...OWN, "await does(page, 'question');"] }, ["await does(page, 'question');", 'await page.locator(field).click();', READY]],
  ['of a helper that is given the same there', { began: DOES(), help: DOES(), was: [...OPEN, "await does(page, 'title');"], now: OPEN, rows: [...OWN, "await does(page, 'title');"] }, "refused: await does(page, 'title');"],
  ['of a helper behind something new that both stand behind', { began: DOES(), help: DOES("if (page.busy) return;"), was: [...OPEN, "await does(page, 'title');"], rows: [...OWN, "await does(page, 'question');"] }],
  ['of a helper behind a new value that it is given there alone', { began: DOES(), help: DOES("if (field === 'title') return;"), was: [...OPEN, "await does(page, 'title');"], rows: [...OWN, "await does(page, 'question');"] }, [READY]],
  ['of a helper that has it no more, by itself', { began: DOES(), help: harness(OPENS, made('does(page, field)', 'await page.locator(field).click();')), was: [...OPEN, "await does(page, 'title');"], rows: [...OWN, READY] }, `refused: ${READY}`],
  // What ends something else.
  ['behind a request that is ended', behind("await page.route('**/ads', (route) => route.abort());")],
  ['behind a wait that ends something later', behind('const stop = new AbortController();', 'setTimeout(() => stop.abort(), 5000);')],
  ['behind a tour that is skipped', behind('await tour.skip();')],
  ['behind what asks for all that is pending', behind('expect(await pending(page)).toBe(0);')],
  ['behind a function of its file that skips something', { ...behind('await skipsAds(page);', 'skipsAds(page);'), top: made('skipsAds(page)', "page.press('Escape');") }],
  ['behind a function that skips something and shows no more', behind('skipsAds(page);'), BOTH],
  ['behind a request that its harness ends', { rows: [...OWN, "await opens('answers');"], help: harness([OPENS[0], "await page.route('**/ads', (route) => route.abort());", ...OPENS.slice(1)]) }],
  ['behind a guard that fails its test', behind("if (!page) throw new Error('no page');"), BOTH],
  ['behind a skip of what shows no more', behind('tc.skip();'), BOTH],
  ['behind a skip by the runner', behind('test.skip();'), REFUSED],
  ['behind a skip in a step of the runner', behind("await test.step('skips', async () => test.skip());"), REFUSED],
  ['behind a skip by a name of the runner', behind('skip();'), REFUSED],
  ['behind the end of its process', behind('process.exit(0);'), REFUSED],
  ['behind what fails its test', behind("throw new Error('later');"), REFUSED],
  // Around the call of the function that does it.
  ['by a function whose error goes no further', asks('await asks(page).catch(() => {});'), REFUSED],
  ['by a function whose error is taken by the second of two', asks('await asks(page).then(() => {}, () => {});'), REFUSED],
  ['by one of all whose errors go no further', asks('await Promise.all([asks(page)]).catch(() => {});'), REFUSED],
  ['by a function whose error is thrown again', asks("await asks(page).catch((error) => { throw new Error('no answer', { cause: error }); });")],
  ['by a function that is called where something is so', asks('page.wide && (await asks(page));'), REFUSED],
  ['by a function that is called where something is so in a condition', asks('if (page.high) await asks(page); else await asks(page);'), REFUSED],
  ['by a function in one arm of a choice', asks('await (page.wide ? asks(page) : null);'), REFUSED],
  ['by a function that races', asks('await Promise.race([page.waitForTimeout(1), asks(page)]);'), REFUSED],
  ['by a function of which nobody asks how it ended', asks('await Promise.allSettled([asks(page)]);'), REFUSED],
  ['by a function that is called when a page closes', asks("page.once('close', () => asks(page));"), BOTH],
  ['by a function that is handed on for that', asks("page.once('close', asks);"), BOTH],
  ['by a function that is handed to a step of the runner', asks("await test.step('asks', asks);")],
  ['by a function in a step of the runner', asks("await test.step('asks', () => asks(page));")],
  ['by a function among all that is waited for', asks('await Promise.all([page.wide || page.high, asks(page)]);')],
  ['by a function that a condition asks', asks('if (await asks(page)) page.close();')],
  ['by a function before what is so or not', asks('(await asks(page)) || page.close();')],
  ['by a function that is called twice, once where something is so', asks('page.wide && (await asks(page));', 'await asks(page);')],
  ['by a function that its test makes', { now: [...OPEN, ...arrow('asks'), 'await asks();'] }],
  ['by a function that its test makes and never calls', { now: [...OPEN, ...arrow('asks')] }, REFUSED],
  ['by a function that its test makes and calls where something is so', { now: [...OPEN, ...arrow('asks'), 'if (page.wide) await asks();'] }, REFUSED],
  // The same around the step itself.
  ['of which nobody asks how it ended', says("await Promise.allSettled([clicks(page, 'Send all')]);"), REFUSED],
  ['that races', says("await Promise.race([clicks(page, 'Send all'), page.waitForTimeout(1)]);"), REFUSED],
  ['that is one of any', says("await Promise.any([page.waitForTimeout(1), clicks(page, 'Send all')]);"), REFUSED],
  ['that is one of all', says("await Promise.all([clicks(page, 'Send all'), page.waitForTimeout(1)]);")],
  ['that is done where nothing else is', says("if (page.wide) page.close(); else await clicks(page, 'Send all');"), REFUSED],
  ['in what fails no more, that is said in other words there', { now: [...OPEN, 'try {', `  ${SEND}`, '} catch {}'], rows: [...OWN, SOFT] }, [SOFT]],
  ['that another test does since', { all: [...runs('sells', ...OPEN), ...runs('adds', "const { page } = await opens('all');", SEND)] }, TOLD],
  // Loops.
  ['in a loop that counts', loop('for (let at = 0; at < 2; at += 1)')],
  ['in a loop that counts to nothing', loop('for (let at = 2; at < 2; at += 1)'), REFUSED],
  ['in a loop that counts to what does not show', loop('for (let at = 0; at < many; at += 1)'), BOTH],
  ['in a loop that counts the rows of a list', loop('for (let at = 0; at < NAMES.length; at += 1)', { top: ["const NAMES = ['one', 'two'];"] })],
  ['in a loop over a list with another in it', loop("for (const name of [...NAMES, 'three'])", { top: ["const NAMES = ['one', 'two'];"] })],
  ['in a loop over what another list says alone', loop('for (const name of [...names()])'), BOTH],
  ['in a loop over the entries of a list', loop("for (const [at, name] of ['one', 'two'].entries())")],
  ['in a loop over what a function gives', loop('for (const name of names())', { top: ["const names = () => ['one', 'two'];"] }), BOTH],
  ['in a loop over a list of an object', loop('for (const size of config.sizes)', { top: ['const config = { sizes: [1, 2] };'] })],
  ['in a loop over a list by its name with nothing in it', loop('for (const name of NAMES)', { top: ['const NAMES = [];'] }), REFUSED],
  ['in a table of the names in a file of data', { top: ["const { ROWS } = require('./rows');"], all: over("test.each(ROWS)('sells %s', async (name)", ...OPEN, SEND), files: { ...WORDS, 'web/rows.js': ["const WORDS = require('./words.json');", 'const ROWS = Object.keys(WORDS);', 'module.exports = { ROWS };'] } }],
  ['for each label of a list', { was: [...OPEN, SEND, "await clicks(page, 'Send one');"], now: [...OPEN, "await Promise.all(['Send all', 'Send one'].map((label) => clicks(page, label)));"] }],
  ['for each label of a list that has it no more', { now: [...OPEN, "await Promise.all(['Send one'].map((label) => clicks(page, label)));"] }, REFUSED],
  // Another file.
  ['in another test file, in a group', moved(NEW, 'sells', ...OPEN, SEND)],
  ['in another test file, by another title', moved(NEW, 'sells the answers', ...OPEN, SEND)],
  ['in another test file, in a test with no plain title', { stands: worked(...OPEN, SEND), all: [], files: { [NEW]: [...HEAD, ...worked(...OPEN, SEND)] } }],
  ['in a loop that does not show, by another title', { all: ['for (const what of lands()) {', ...over('test(`sells ${what}`, async ()', ...OPEN, SEND), '}'] }, BOTH],
  ['left out by another title', { all: runs('sells two', ...OPEN) }, REFUSED],
  ['left out where such a test moved', { stands: worked(...OPEN, SEND), all: [], files: { [NEW]: [...HEAD, ...worked(...OPEN, 'await opens(kind);')] } }, REFUSED],
  ['left out where its test moved to another file', moved(NEW, 'sells the answers', ...OPEN, 'await opens(kind);'), REFUSED],
  ['in a test of another file that stood there', { ...moved(NEW, 'lends', ...OPEN, SEND), stood: { [NEW]: moved(NEW, 'lends', ...OPEN, SEND).files[NEW] } }, REFUSED],
  ['in a new test of another file beside what it does still', { now: OPEN, files: moved(NEW, 'sends', "const { page } = await opens('all');", SEND).files }, BOTH],
  ['in a hook of a file that a runner may be told of', { now: OPEN, files: { 'web/setup.js': [...HEAD, ...over('beforeEach(async ()', SEND)] } }, BOTH],
  ['in a test that moved from a third file', { now: OPEN, stood: { 'web/till.test.js': [...HEAD, ...runs('lends', SEND)] }, files: { 'web/till.test.js': [''], [NEW]: [...HEAD, ...runs('lends', SEND)] } }, REFUSED],
  // A value by its name.
  ['by a label of an object', says('await clicks(page, LABELS.all);', { top: ["const LABELS = { all: 'Send all' };"] })],
  ['by a label of an object in another file', labels('await clicks(page, LABELS.all);', ["const LABELS = Object.freeze({ all: 'Send all' });"])],
  ['by a label of an object in another', labels("await clicks(page, LABELS.send['all']);", ["const ALL = 'Send all';", 'const LABELS = { send: { all: ALL } };'])],
  ['by a label that another file hands on with all of its own', says('await clicks(page, ALL);', { top: ["import { ALL } from './words';"], files: { 'web/words.js': ["export * from './labels';"], 'web/labels.js': ["export const ALL = 'Send all';"] } })],
  ['by a label that is given another text', labels('await clicks(page, LABELS.all);', ["const LABELS = { all: 'Send all' };", "LABELS.all = 'Send one';"]), TOLD],
  ['by a label whose text is another now', { was: [...OPEN, 'await clicks(page, LABELS.all);'], before: [ALL('all')], top: [ALL('one')] }, REFUSED],
  ['by a label of another file whose text is another now', { was: [...OPEN, 'await clicks(page, LABELS.all);'], before: TAKES, top: TAKES, stood: { 'web/labels.js': [ALL('all'), 'module.exports = { LABELS };'] }, files: { 'web/labels.js': [ALL('one'), 'module.exports = { LABELS };'] } }, REFUSED],
  ['by another label of that object', labels('await clicks(page, LABELS.one);', ["const LABELS = { all: 'Send all', one: 'Send one' };"]), REFUSED],
  ['by a label of a file of data', says('await clicks(page, WORDS.all);', { top: ["const WORDS = require('./words.json');"], files: WORDS })],
  ['by what a function makes of a word', says("await clicks(page, t('all'));", { top: ["const { t } = require('./words');"], files: { 'web/words.js': ['const t = (key) => WORDS[key];', 'module.exports = { t };'] } }), TOLD],
  ['with an option more', says("await clicks(page, 'Send all', { force: true });"), TOLD],
  ['on the page of a desk', says("await clicks(desk.page, 'Send all');"), TOLD],
  ['by what its function is given by itself', says('await sends(page);', { help: harness(OPENS, made("sends(page, label = 'Send all')", 'await clicks(page, label);')) })],
  ['by what its function is given by itself, where it is given another', says("await sends(page, 'Send one');", { help: harness(OPENS, made("sends(page, label = 'Send all')", 'await clicks(page, label);')) }), REFUSED],
  ['by what its function is given by itself in an object', says('await sends(page, { late: true });', { help: harness(OPENS, made("sends(page, { label = 'Send all', late } = {})", 'await clicks(page, label);')) })],
  ['by a method that nothing calls', { now: [...OPEN, 'const desk = {', '  async asks() {', `    ${SEND}`, '  },', '};'] }, REFUSED],
  ['by a method that its test calls', { now: [...OPEN, 'const desk = {', '  async asks() {', `    ${SEND}`, '  },', '};', 'await desk.asks();'] }],
  // A text with a value in it.
  ['by a text that its function works out', says("await sends(page, 'all');", { help: harness(OPENS, made('sends(page, what)', 'await clicks(page, `Send ${what}`);')) })],
  ['by such a text of another value', says("await sends(page, 'one');", { help: harness(OPENS, made('sends(page, what)', 'await clicks(page, `Send ${what}`);')) }), REFUSED],
  ['by a text that a loop works out', { was: [...OPEN, SEND, "await clicks(page, 'Send one');"], now: [...OPEN, "for (const what of ['all', 'one']) await clicks(page, `Send ${what}`);"] }],
  ['by a text with a field of a row in it', { now: [...OPEN, "for (const row of [{ what: 'all' }]) await clicks(page, `Send ${row.what}`);"] }],
  ['by a helper in the same words, where what its file gives a name in it is another text now', { was: [...OPEN, 'await sends(page);'], began: sent("const WHAT = 'Send all';", 'WHAT'), help: sent("const WHAT = 'Send one';", 'WHAT') }, REFUSED],
]) test(`${typeof expected === 'string' ? 'an answer is refused' : expected.length > 0 ? 'an answer is told' : 'an answer is taken'} for a step ${what}`, () => {
  assert.deepEqual(said(item(one)), expected);
});

test('a page that is opened for another desk is not the one that a test opened no more', () => {
  const rows = [...OWN, "await opens('seller');"];
  assert.deepEqual(said(item({ now: ["const { page } = await lands('answers');", ...OPEN.slice(1), SEND], rows })), ["await opens('seller');"]);
  assert.deepEqual(said(item({ now: ["const { page } = await lands('answers');", ...OPEN.slice(1), SEND], rows: [...OWN, "await page.goto('/desk/answers');"] })), "refused: await page.goto('/desk/answers');");
});

test('a test that runs on behind a hook that says another value is not told as gone, and is refused where the skip says what the hook did', () => {
  const [PLAIN, SKIP] = [over("test('plain', ()", 'plain();'), (row) => over("test.skip('the Dutch list', ()", row)];
  const [sells, counts] = [over("test('sells', ()", 'opens(shop);', 'waits(1);'), over("test('counts', ()", 'counts(9);', 'lends(9);')];
  const hook = (value, ...tests) => over("describe('desk', ()", `beforeEach(() => { lands(${value}); });`, ...tests.flat());
  const answered = (row, wrap = (...rows) => rows) => answeredOver({ main: [...PLAIN, ...SKIP('read();')], start: [...PLAIN, ...hook(1, sells, counts)], now: [...PLAIN, ...wrap(...hook(2, sells)), ...SKIP(row)] }, [[`${JS}: the Dutch list`, 'held side by side']]);
  const { off, guarded: [line] } = answered('reads(desk);');
  assert.deepEqual([off, line.answer.gone.map(({ title, by }) => [title, by]), line.answer.rest], [[], [['counts', 'half']], 1]);
  assert.match(answered('lands(1);').off[0].unanswered, /^"lands \( 1 \)" of "sells" stands under that very skip at /);
  // Where nothing runs in its place any more, it is told by that step.
  assert.deepEqual(answered('reads(desk);', (...rows) => ['if (till) {', ...rows, '}']).guarded[0].answer.gone.map(({ title, step }) => [title, step]), [['counts', undefined], ['sells', 'lands ( 1 )']]);
});

test('a test whose function is given by a name or by a call runs on behind a hook that says another value', () => {
  const hook = (value, ...tests) => ['function sells() { opens(shop); }', ...over("describe('desk', ()", `beforeEach(() => { lands(${value}); });`, ...tests.flat())];
  const skip = (row) => over("test.skip('the Dutch list', ()", row);
  for (const one of ["test('sells', sells);", "test('sells', sells(1));", "test('sells', wraps(() => { opens(1); }));"]) {
    const answered = (row) => answeredOver({ main: skip('read();'), start: [...hook(1, one, over("test('counts', ()", 'counts(9);', 'lends(9);'))], now: [...skip(row), ...hook(2, one)] }, [[`${JS}: the Dutch list`, 'held side by side']]);
    const { off, guarded: [line] } = answered('reads(desk);');
    assert.deepEqual([off, line.answer.gone.map(({ title }) => title), line.answer.rest], [[], ['counts'], 1], one);
    assert.match(answered('lands(1);').off[0].unanswered, /^"lands \( 1 \)" of "sells" stands under that very skip at /, one);
  }
});

test('a step of a helper that says the same in two commits is told by what its file takes in each', () => {
  const HANDS = { 'web/hands.js': [...made('presses(page, label)', 'page.press(label);'), ...made('waits(page, label)', 'page.waits(label);'), 'module.exports = { presses, waits };'] };
  /** The harness with a function that sends all by what it takes of another file by that `name`. */
  const sends = (name) => ({ ...HANDS, [HELP]: [`const { ${name}: does } = require('./hands');`, ...harness(OPENS, made('sends(page)', "await does(page, 'Send all');"))] });
  const own = (name, rows, skip = []) => ({ ...sends(name), [JS]: [...HEAD, ...runs('sells', ...OPEN, ...rows), ...skip] });
  const skip = (...rows) => over("test.skip('the Dutch list', async ()", ...OWN, ...rows);
  const answered = (...names) => {
    const [first, ...others] = names.map((name, at) => own(name, ['await sends(page);'], [...runs('counts', 'counts(9);', 'lends(9);'), ...runs(`late ${at}`, 'late(1);')]));
    const now = own('waits', [], ["const { presses } = require('./hands');", ...skip("await presses(page, 'Send all');")]);
    const { guarded } = answeredOver({ main: own('waits', [], skip()), start: first, since: others.map((files) => [files]), now }, [[`${JS}: the Dutch list`, 'held side by side']]);
    return (guarded[0].answer.may ?? []).filter(({ at }) => at.file === JS).map(({ step, tests }) => [step, ...tests.map(({ title }) => title)]);
  };
  const LOST = ["presses ( page , 'Send all' )", 'sells'];
  assert.deepEqual([['waits'], ['presses'], ['waits', 'presses'], ['presses', 'waits']].map((names) => answered(...names)), [[], [LOST], [LOST], [LOST]]);
});

test('a step is told by the value that a file of the product gave a name in it in each commit', () => {
  const own = (what, rows, skip) => ({ [HELP]: harness(), 'src/labels.js': [`const LABEL = 'Send ${what}';`, ...made(`sends${what}()`, `sends('${what}');`), 'module.exports = { LABEL };'], 'src/shop.js': ["const { LABEL } = require('./labels');", 'exports.shop = () => LABEL;'],
    [JS]: [...HEAD, "const { LABEL } = require('../src/labels');", ...runs('sells', ...OPEN, ...rows), ...skip] });
  const skip = (...rows) => over("test.skip('the Dutch list', async ()", ...OWN, ...rows);
  const answered = (...values) => {
    const [first, ...others] = values.map((what, at) => {
      const files = own(what, ['await clicks(page, LABEL);'], []);
      return { ...files, [JS]: [...files[JS], ...runs('counts', 'counts(9);', 'lends(9);'), `// Commit ${at}.`] };
    });
    return answeredOver({ main: own('all', [], skip()), start: first, since: others.map((files) => [files]), now: own('none', [], skip(SEND)) }, [[`${JS}: the Dutch list`, 'held side by side']]).off.length;
  };
  assert.deepEqual([['none'], ['all'], ['none', 'all'], ['all', 'none']].map((values) => answered(...values)), [0, 1, 1, 1]);
});

test('a step that one test says in another way, and that enough of its file still say, is told by its place and is not refused', () => {
  const LOOKS = "const seen = await looks('stock');";
  const other = (at, row = LOOKS) => runs(`other ${at}`, row, `counts(seen, ${at});`);
  const swapped = (still, gone = 0) => {
    const [kept, more] = [Array.from({ length: still }, (_, at) => other(at)), Array.from({ length: gone }, (_, at) => still + at)];
    const now = [...runs('sells', "const seen = await looksAt('stock');", 'counts(seen, 9);'), ...kept.flat(), ...more.flatMap((at) => other(at, "const seen = await looksAt('stock');"))];
    return item({ stands: [...runs('sells', LOOKS, 'counts(seen, 9);'), ...kept.flat(), ...more.flatMap((at) => other(at))], all: now, rows: [...OWN, LOOKS] });
  };
  const [refused, told] = [`refused: ${LOOKS}`, [LOOKS]];
  assert.deepEqual([[0], [1], [2], [3], [2, 1], [2, 2], [3, 2]].map((given) => said(swapped(...given))), [refused, refused, told, told, told, refused, told]);
  // The place is told with each test that says it no more, and with no other.
  const { guarded: [{ answer }] } = answeredOver(swapped(2, 1), [[`${JS}: the Dutch list`, 'held side by side']]);
  assert.deepEqual(answer.may.map(({ tests }) => tests.map(({ title }) => title)), [['sells', 'other 2']]);
});

test('of tests by one title those that say a step still are counted, and not one for each that did', () => {
  const LOOKS = "const seen = await looks('stock');";
  const twins = (...rows) => rows.flatMap((row) => runs('sells', row, 'counts(seen, 9);'));
  const answered = (...rows) => said(item({ stands: twins(...rows.map(() => LOOKS)), all: twins(...rows), rows: [...OWN, LOOKS] }));
  const OTHER = "const seen = await looksAt('stock');";
  assert.deepEqual([answered(OTHER, LOOKS), answered(OTHER, OTHER, LOOKS), answered(OTHER, LOOKS, LOOKS)], [`refused: ${LOOKS}`, `refused: ${LOOKS}`, [LOOKS]]);
});

test('a step that enough of its file still say is refused where they may not say it now, and where the test that said it runs on under another title', () => {
  const LOOKS = "const seen = await looks('stock');";
  const others = (...guard) => [0, 1, 2].flatMap((at) => runs(`other ${at}`, ...guard, LOOKS, `counts(seen, ${at});`));
  const sells = (title, row) => runs(title, row, 'counts(seen, 9);', 'pays(9);', 'lands(9);');
  const answered = (...all) => said(item({ stands: [...sells('sells', LOOKS), ...others()], all: all.flat(), rows: [...OWN, LOOKS] }));
  const swapped = (title) => sells(title, "const seen = await looksAt('stock');");
  assert.deepEqual(answered(swapped('sells'), others()), [LOOKS]);
  const looped = [0, 1, 2].flatMap((at) => runs(`other ${at}`, 'for (const row of lists(9)) {', LOOKS, `counts(seen, ${at});`, '}'));
  const muted = others().map((row) => row.replace(/^test\(/, 'test.skip('));
  for (const all of [[swapped('sells'), others('if (till.closed) return;')], [swapped('sells'), looped], [swapped('sells'), muted], [swapped('sells two'), others()]]) assert.equal(answered(...all), `refused: ${LOOKS}`);
});
