'use strict';

// What an answer for a test that is put back is held against (run-test-lost.cjs, run-test-under.cjs): a step that a test lost and that surely
// stands under that very skip refuses the answer, one there that only may be it is told by its place, `may`, and a step that a test still does,
// itself or through a function, behind nothing new, is neither. Each item has a test that is gone, `counts`, so that its line is held. What a host
// may do by mistake is in run-test-mutes.test.cjs, and here are the ways beside those.

const assert = require('node:assert/strict');
const test = require('node:test');

const { JS, answeredOver } = require('./run-test-changes-fixture.cjs');

const HELP = 'web/helpers.js';
const over = (head, ...rows) => [`${head} => {`, ...rows.map((row) => `  ${row}`), '});'];
const runs = (title, ...rows) => over(`test('${title}', ()`, ...rows);
const back = (...rows) => over("test.skip('the Dutch list', ()", ...rows);
const PLAIN = "test('plain', () => { plain(); });";
const GONE = runs('counts', 'counts(9);', 'lends(9);');
const TAKES = "const { dutch } = require('./helpers');";
const answered = (item) => answeredOver(item, [[`${JS}: the Dutch list`, 'held side by side']]);

/** An item whose test `was` at its start is `now`, with the `rows` under the skip that `main` has: `head` stands before all, and `help` is the helper file, then and now. */
const item = ({ was, now, rows, main = ['read();'], head = [], help = [null, null] }) => {
  const files = (some, helper) => ({ [JS]: [...head, ...some], ...(helper && { [HELP]: helper }) });
  return { main: files([PLAIN, ...back(...main)], help[0]), start: files([PLAIN, ...was, ...GONE], help[0]), now: files([PLAIN, ...now, ...back(...rows)], help[1]) };
};
/** Where the lost step stands for which the answer is refused, `<file>:<line> <step> of <test>`, or nothing. */
const standsAt = (one) => answered(one).off.map(({ unanswered = '' }) => unanswered.replace(/^"(.*)" of "(.*?)" stands under that very skip at (\S+), .*$/, '$3 $1 of $2'));
/** The places that the answer is told with, or null where it is refused. */
const mayOf = (one) => {
  const { off, guarded: [line] } = answered(one);
  return off.length > 0 ? null : (line.answer.may ?? []).map(({ at, step }) => `${at.file}:${at.line} ${step}`);
};

const SELLS = ['opens(shop);', 'sells(one);'];
const LAST = [...SELLS, 'waits(1);'];
for (const [what, one, place] of [
  ['a step that stands in a new block now', item({ was: runs('sells', ...LAST), now: runs('sells', ...SELLS, 'if (till) {', '  waits(1);', '}'), rows: ['read();', 'waits(1);'] }), `${JS}:11 waits ( 1 ) of sells`],
  ['a step below a return that asks nothing', item({ was: runs('sells', ...LAST), now: runs('sells', 'opens(shop);', 'sells(one);', 'return;', 'waits(1);'), rows: ['read();', 'waits(1);'] }), `${JS}:10 waits ( 1 ) of sells`],
  ['a second language of a loop, left to the test put back', item({
    was: runs('sells', "for (const how of ['en', 'nl']) opens(how);"), now: runs('sells', "for (const how of ['en']) opens(how);"), rows: ['read();', "opens('nl');"] }), `${JS}:7 opens ( 'nl' ) of sells`],
  ['a value that a list of another file has no more', item({
    was: runs('sells', 'for (const how of HOWS) opens(how);'), now: runs('sells', 'for (const how of HOWS) opens(how);'), rows: ['read();', "opens('nl');"], head: ["const { HOWS } = require('./helpers');"],
    help: [["const HOWS = ['en', 'nl'];", 'module.exports = { HOWS };'], ["const HOWS = ['en'];", 'module.exports = { HOWS };']] }), `${JS}:8 opens ( 'nl' ) of sells`],
  ['a step that a harness function does no more on the page of its desk', item({
    was: runs('sells', ...SELLS, 'dutch(desk.page);'), now: runs('sells', ...SELLS, 'dutch(desk.page);'), rows: ['read();', "finds(page, 'Till');"], head: [TAKES],
    help: [['function dutch(page) {', '  lists(page);', "  finds(page, 'Till');", '}', 'module.exports = { dutch };'], ['function dutch(page) {', '  lists(page);', '}', 'module.exports = { dutch };']] }), `${JS}:10 finds ( desk . page , 'Till' ) of sells`],
  ['a step on the page of a desk, on that page by its own name', item({
    was: runs('sells', ...SELLS, "finds(desk.page, 'Till');"), now: runs('sells', ...SELLS), rows: ['const { page } = desk;', "finds(page, 'Till');"] }), `${JS}:8 finds ( desk . page , 'Till' ) of sells`],
  ['a step of a harness function that is told with what it is given', item({
    was: runs('sells', ...SELLS, "dutch(shop, 'Till');"), now: runs('sells', ...SELLS), rows: ['read();', "finds(shop, 'Till');"], head: [TAKES],
    help: [['function dutch(page, what) {', '  finds(page, what);', '}', 'module.exports = { dutch };'], ['function dutch(page, what) {', '  finds(page, what);', '}', 'module.exports = { dutch };']] }), `${JS}:9 finds ( shop , 'Till' ) of sells`],
]) test(`an answer is refused where the test put back holds ${what}`, () => {
  assert.deepEqual(standsAt(one), [place]);
});

test('a step that a helper does only for an option is told where its test gives that no more', () => {
  const help = ['function dutch(page, { late }) {', '  lists(page);', '  if (late) waits(1);', '}', 'module.exports = { dutch };'];
  const by = (now) => item({ was: runs('sells', ...SELLS, 'dutch(shop, { late: true });'), now: runs('sells', ...SELLS, now), rows: ['read();', 'waits(1);'], head: [TAKES], help: [help, help] });
  assert.deepEqual([by('dutch(shop, { late: true });'), by('dutch(shop, { late: false });'), by('dutch(shop, {});')].map(mayOf), [[], [`${JS}:10 waits ( 1 )`], [`${JS}:10 waits ( 1 )`]]);
});

test('an answer is refused where a file behind the helper of a test lost a step, though the test and its helper read as they did', () => {
  const NEAR = 'web/ready.js';
  const files = (rows, near) => ({ [JS]: [TAKES, ...rows], [HELP]: ["const { ready } = require('./ready');", 'function dutch(page) { ready(page); }', 'module.exports = { dutch };'], [NEAR]: ['function ready(page) {', ...near, '}', 'module.exports = { ready };'] });
  const [all, less] = [['  lists(page);', '  waits(1);'], ['  lists(page);']];
  const sells = runs('sells', ...SELLS, 'dutch(shop);');
  const one = {
    main: files([PLAIN, ...back('read();')], all), start: files([PLAIN, ...GONE], less),
    since: [[files([PLAIN, ...sells], all), 'Item: a'], [files([PLAIN, ...sells, ...runs('lists', 'lists(shop);')], less), 'Item: a']], now: files([PLAIN, ...sells, ...back('read();', 'waits(1);')], less),
  };
  assert.deepEqual(standsAt(one), [`${JS}:10 waits ( 1 ) of sells`]);
});

test('the test put back is no mute of itself where the harness says in other words what the base says too', () => {
  const by = (...rows) => runs('the Dutch list', "test.skip(true, 'why');", ...rows);
  const help = (step) => ({ [HELP]: ['function dutch(page) {', `  ${step}`, '}', 'module.exports = { dutch };'] });
  const files = (sells, rows, step) => ({ [JS]: [TAKES, ...runs('sells', ...sells), ...rows], ...help(step) });
  const one = (sells, now) => ({ main: files(sells, by('dutch(shop);'), 'lists(1);'), start: files(sells, GONE, 'lists(1);'), since: [[files(sells, runs('the Dutch list', 'dutch(shop);', 'waits(1);'), 'lists(2);'), 'Item: a']], now: files(sells, by(...now), 'lists(2);') });
  assert.deepEqual(mayOf(one(['dutch(desk);'], ['dutch(shop);'])), []);
  assert.deepEqual(standsAt(one(['dutch(desk);'], ['dutch(shop);', 'waits(1);'])), [`${JS}:8 waits ( 1 ) of the Dutch list`]);
  assert.deepEqual(mayOf(one(['sells(one);'], ['dutch(shop);'])), [`${HELP}:2 lists ( 2 )`], 'no running test does what the helper says since');
});

const STILL = ['read();', 'waits(1);'];
for (const [what, one] of [
  ['a step that the test says in another place', item({ was: runs('sells', ...LAST), now: runs('sells', 'waits(1);', ...SELLS), rows: STILL })],
  ['a step that the test does through a helper that is given it', item({
    was: runs('sells', ...LAST), now: runs('sells', ...SELLS, 'dutch(1);'), rows: STILL, head: [TAKES], help: [null, ['function dutch(much) { waits(much); }', 'module.exports = { dutch };']] })],
  ['a step below the same return as before', item({ was: runs('sells', ...SELLS, 'if (till) return;', 'waits(1);'), now: runs('sells', 'opens(shop);', 'if (till) return;', 'waits(1);'), rows: STILL })],
  ['a step of a loop that its test does once for each', item({ was: runs('sells', "opens('en');", "opens('nl');"), now: runs('sells', "for (const how of ['en', 'nl']) opens(how);"), rows: ['read();', "opens('nl');"] })],
]) test(`an answer is taken, and nothing is told, where the test put back holds ${what}`, () => {
  assert.deepEqual(mayOf(one), []);
});
